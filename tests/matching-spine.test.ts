import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { matchAb } from "@/lib/matching";
import { extractionFromRaw } from "@/lib/extraction/extract";
import {
  runImport,
  persistAb,
  recomputePo,
  recordDecision,
  getActivePoLines,
  confirmedPositions,
} from "@/lib/store";
import { getMatching } from "@/lib/views";
import { installFakeDb } from "./helpers/harness";
import type { PoLine } from "@/lib/types";

// Exercises the materialized line-grain "Matching" spine end-to-end WITHOUT the
// LLM: raw AB payloads are matched with the real matcher, persisted, and folded
// onto the spine by recomputePo — the same functions the pipeline calls.

function line(o: Partial<PoLine> & { po_number: string; position: number }): PoLine {
  return {
    po_number: o.po_number,
    position: o.position,
    article: o.article ?? `ART-${o.position}`,
    article_desc: "Teil",
    ordered_qty: o.ordered_qty ?? 100,
    unit_price: o.unit_price ?? 10,
    currency: "EUR",
    requested_date: o.requested_date ?? "2026-08-01",
    po_date: o.po_date ?? "2026-07-11",
    supplier: o.supplier ?? "ACME",
    confirmed_date: o.confirmed_date ?? null,
  } as PoLine;
}

let hashSeq = 0;
function rawAb(o: {
  po: string;
  ab?: string;
  positions: { position: number; quantity?: number; unit_price?: number; date: string | null }[];
}) {
  return {
    is_order_confirmation: true,
    language: "de",
    ab_number: o.ab ?? "AB-1",
    supplier: "ACME",
    po_number: o.po,
    positions: o.positions.map((p) => ({
      position: p.position,
      article: `ART-${p.position}`,
      quantity: p.quantity ?? 100,
      unit_price: p.unit_price ?? 10,
      currency: "EUR",
      confirmed_delivery_date: p.date,
      partial_deliveries: [],
      notes: null,
    })),
    global_notes: [],
    confidence: "high",
  };
}

// Simulate one AB ingest the way pipeline.ingestDocument does (minus the model).
async function ingest(raw: ReturnType<typeof rawAb>) {
  const extraction = extractionFromRaw(raw);
  const poLines = await getActivePoLines(extraction.po_number!);
  const match = matchAb(extraction, poLines, confirmedPositions(poLines));
  const docKind = extraction.is_order_confirmation && extraction.po_number ? "ab" : "not_ab";
  const abId = await persistAb({
    contentHash: `hash-${++hashSeq}`,
    source: "upload",
    abNumber: extraction.ab_number,
    supplier: extraction.supplier,
    poNumber: extraction.po_number,
    docKind,
    model: "test",
    rawOutput: raw,
    transcript: "",
    match,
  });
  if (match.overall_bucket !== "no_po") await recomputePo(extraction.po_number!);
  return { abId, match };
}

function rowFor(data: Awaited<ReturnType<typeof getMatching>>, po: string, pos: number) {
  return data.rows.find((r) => r.poNumber === po && r.position === pos)!;
}

beforeEach(() => {
  installFakeDb();
});

test("a clean confirmation makes the line 'confirmed' and puts it in Done, not Inbox", async () => {
  await runImport([line({ po_number: "4500000001", position: 10 })], "d1.csv", {});
  await ingest(rawAb({ po: "4500000001", positions: [{ position: 10, date: "2026-07-20" }] }));

  const m = await getMatching();
  const r = rowFor(m, "4500000001", 10);
  assert.equal(r.status, "confirmed");
  assert.equal(r.confirmedDate, "2026-07-20");
  assert.ok(r.tabs.includes("done"));
  assert.ok(!r.tabs.includes("inbox"), "a clean confirmation needs no human");
});

test("a deviating confirmation makes the line 'to_review' and surfaces it in Inbox", async () => {
  await runImport([line({ po_number: "4500000002", position: 10, requested_date: "2026-08-01" })], "d1.csv", {});
  // Confirmed a week later than requested → date_later deviation.
  await ingest(rawAb({ po: "4500000002", positions: [{ position: 10, date: "2026-08-08" }] }));

  const m = await getMatching();
  const r = rowFor(m, "4500000002", 10);
  assert.equal(r.status, "to_review");
  assert.ok(r.tabs.includes("inbox"));
  assert.match(r.keyFindings ?? "", /Date/);
});

test("accepting a deviation moves the line from to_review to confirmed (leaves Inbox)", async () => {
  await runImport([line({ po_number: "4500000003", position: 10, requested_date: "2026-08-01" })], "d1.csv", {});
  await ingest(rawAb({ po: "4500000003", positions: [{ position: 10, date: "2026-08-08" }] }));
  await recordDecision({
    poNumber: "4500000003",
    position: 10,
    abId: null,
    kind: "accept",
    confirmedDate: "2026-08-08",
    confirmedQty: 100,
    confirmedPrice: 10,
  });

  const r = rowFor(await getMatching(), "4500000003", 10);
  assert.equal(r.status, "confirmed");
  assert.ok(!r.tabs.includes("inbox"));
});

test("an AB whose PO isn't imported yet stays in the unmatched queue, then auto-rematches on import", async () => {
  // AB arrives first — its PO is not in SAP yet.
  await ingest(rawAb({ po: "4500000004", positions: [{ position: 10, date: "2026-08-08" }] }));

  let m = await getMatching();
  assert.equal(m.unmatchedDocs.length, 1, "unmatched AB sits in the document queue");
  assert.equal(m.unmatchedDocs[0].poNumber, "4500000004");
  assert.ok(!m.rows.some((r) => r.poNumber === "4500000004"), "no spine line yet");

  // The PO is imported — no human step; runImport re-matches the waiting AB.
  await runImport([line({ po_number: "4500000004", position: 10, requested_date: "2026-08-01" })], "d2.csv", {});

  m = await getMatching();
  assert.equal(m.unmatchedDocs.length, 0, "the AB left the unmatched queue");
  const r = rowFor(m, "4500000004", 10);
  assert.equal(r.status, "to_review", "late confirmation folded onto the freshly-imported line");
  assert.equal(r.confirmedDate, "2026-08-08");
});

test("a new AB for an already-confirmed line supersedes it back to to_review", async () => {
  await runImport([line({ po_number: "4500000005", position: 10, requested_date: "2026-08-10" })], "d1.csv", {});
  // First AB: on time → clean → confirmed.
  await ingest(rawAb({ po: "4500000005", ab: "AB-1", positions: [{ position: 10, date: "2026-08-05" }] }));
  assert.equal(rowFor(await getMatching(), "4500000005", 10).status, "confirmed");

  // Second AB for the same line → must re-enter review (superseded), not silently overwrite.
  await ingest(rawAb({ po: "4500000005", ab: "AB-2", positions: [{ position: 10, date: "2026-08-20" }] }));

  const r = rowFor(await getMatching(), "4500000005", 10);
  assert.equal(r.status, "to_review");
  assert.match(r.keyFindings ?? "", /Superseded/);
});
