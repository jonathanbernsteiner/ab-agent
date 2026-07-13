import "server-only";
import { getSupabase, signedDocumentUrl } from "@/lib/supabase";
import { getCompanyId } from "@/lib/tenant";
import { todayIso, formatEn } from "@/lib/dates";
import { getAcceptedKeys } from "@/lib/store";
import { getAwaiting, getDigest } from "@/lib/readmodel";
import { findingsSummaryEn, findingLabelEn } from "@/lib/findings";
import type { Finding, PositionResult } from "@/lib/types";

export type InboxStatus = "match" | "deviation" | "overdue" | "no_po" | "done";
export type InboxTab = "all" | "deviations" | "overdue" | "done";

export interface InboxRow {
  id: string;
  entryType: "ab" | "po";
  entryId: string; // abId or poNumber
  abNumber: string | null;
  poNumber: string | null;
  supplier: string | null;
  status: InboxStatus;
  keyFindings: string;
  ageDays: number;
  urgency: number;
  tabs: InboxTab[];
  bulk: "accept" | "snooze_resolve" | null;
}

export interface InboxData {
  rows: InboxRow[];
  counts: Record<InboxTab, number>;
  digest: Awaited<ReturnType<typeof getDigest>>;
  digestCount: number;
}

function daysSince(iso: string | null): number {
  if (!iso) return 0;
  const then = Date.parse(iso.slice(0, 10) + "T00:00:00Z");
  const now = Date.parse(todayIso() + "T00:00:00Z");
  return Math.max(0, Math.round((now - then) / 86400000));
}

export async function getInbox(): Promise<InboxData> {
  const sb = getSupabase();
  const cid = getCompanyId();

  // Every read the inbox needs is independent — fire them concurrently instead
  // of six sequential round-trips.
  const [accepted, absRes, matchesRes, awaiting, digest] = await Promise.all([
    getAcceptedKeys(),
    sb
      .from("abs")
      .select("id, ab_number, supplier, po_number, doc_kind, received_at")
      .eq("company_id", cid)
      .order("received_at", { ascending: false }),
    sb
      .from("matches")
      .select("ab_id, po_number, overall_bucket, positions")
      .eq("company_id", cid),
    getAwaiting(),
    getDigest(),
  ]);
  const abs = absRes.data;
  const matchesData = matchesRes.data;
  const matchByAb = new Map<string, { bucket: string; positions: PositionResult[]; po_number: string | null }>();
  for (const m of matchesData ?? []) {
    matchByAb.set(m.ab_id as string, {
      bucket: m.overall_bucket as string,
      positions: (m.positions as PositionResult[]) ?? [],
      po_number: m.po_number as string | null,
    });
  }

  const rows: InboxRow[] = [];

  for (const ab of abs ?? []) {
    const age = daysSince(ab.received_at as string);
    const base = {
      id: ab.id as string,
      entryType: "ab" as const,
      entryId: ab.id as string,
      abNumber: ab.ab_number as string | null,
      poNumber: ab.po_number as string | null,
      supplier: ab.supplier as string | null,
      ageDays: age,
    };

    if (ab.doc_kind !== "ab") {
      rows.push({ ...base, status: "no_po", keyFindings: "Not an order confirmation — no PO", urgency: 400 + age, tabs: ["all"], bulk: null });
      continue;
    }

    const match = matchByAb.get(ab.id as string);
    if (!match) {
      rows.push({ ...base, status: "no_po", keyFindings: "Awaiting match", urgency: 300 + age, tabs: ["all"], bulk: null });
      continue;
    }

    if (match.bucket === "match") {
      rows.push({ ...base, status: "done", keyFindings: "Auto-confirmed", urgency: age, tabs: ["all", "done"], bulk: null });
    } else if (match.bucket === "no_po") {
      rows.push({ ...base, status: "no_po", keyFindings: "PO not in current SAP list", urgency: 420 + age, tabs: ["all"], bulk: null });
    } else {
      // deviation
      const unresolved = match.positions.filter(
        (p) => p.bucket === "deviation" && !accepted.has(`${match.po_number}|${p.position}`) && !accepted.has(`${match.po_number}|*`),
      );
      if (unresolved.length === 0) {
        rows.push({ ...base, status: "done", keyFindings: "Resolved", urgency: age, tabs: ["all", "done"], bulk: null });
      } else {
        const allFindings = unresolved.flatMap((p) => p.findings);
        rows.push({
          ...base,
          status: "deviation",
          keyFindings: findingsSummaryEn(allFindings),
          urgency: 600 + age,
          tabs: ["all", "deviations"],
          bulk: "accept",
        });
      }
    }
  }

  // Overdue POs (no confirmation).
  for (const o of awaiting.overdue) {
    rows.push({
      id: `po:${o.poNumber}`,
      entryType: "po",
      entryId: o.poNumber,
      abNumber: null,
      poNumber: o.poNumber,
      supplier: o.supplier,
      status: "overdue",
      keyFindings: `No confirmation for ${o.businessDaysWaiting} business days`,
      ageDays: o.businessDaysWaiting,
      urgency: 1000 + o.businessDaysWaiting * 10 + (o.level === 2 ? 500 : 0),
      tabs: ["all", "overdue"],
      bulk: "snooze_resolve",
    });
  }

  rows.sort((a, b) => b.urgency - a.urgency);

  const counts: Record<InboxTab, number> = {
    all: rows.length,
    deviations: rows.filter((r) => r.tabs.includes("deviations")).length,
    overdue: rows.filter((r) => r.tabs.includes("overdue")).length,
    done: rows.filter((r) => r.tabs.includes("done")).length,
  };

  return { rows, counts, digest, digestCount: digest.length };
}

// ── Purchase Orders: one row per PO line item ───────────────────────────────

export type PoLineStatus =
  | "open"
  | "awaiting confirmation"
  | "confirmed"
  | "deviation"
  | "overdue";

export interface PoLineItemRow {
  poNumber: string;
  position: number;
  supplier: string | null;
  article: string | null;
  orderedQty: number | null;
  requestedDate: string | null;
  confirmedDate: string | null;
  status: PoLineStatus;
}

export async function getPoLineItems(): Promise<PoLineItemRow[]> {
  const sb = getSupabase();
  const cid = getCompanyId();
  const [posRes, accepted, matchesRes, awaiting] = await Promise.all([
    sb
      .from("pos")
      .select("po_number, position, supplier, article, ordered_qty, requested_date, confirmed_date, confirmed_source, status")
      .eq("company_id", cid)
      .neq("status", "archived")
      .order("po_number", { ascending: true })
      .order("position", { ascending: true }),
    getAcceptedKeys(),
    sb.from("matches").select("po_number, positions").eq("company_id", cid),
    getAwaiting(),
  ]);
  const pos = posRes.data;
  const matchPos = new Map<string, { bucket: string; confirmed_date: string | null }>();
  for (const m of matchesRes.data ?? []) {
    for (const p of (m.positions as PositionResult[]) ?? []) {
      if (p.position != null) matchPos.set(`${m.po_number}|${p.position}`, { bucket: p.bucket, confirmed_date: p.confirmed_date });
    }
  }
  const overdueSet = new Set(awaiting.overdue.map((o) => o.poNumber));

  const rows: PoLineItemRow[] = [];
  for (const line of pos ?? []) {
    const key = `${line.po_number}|${line.position}`;
    let status: PoLineStatus;
    let confirmedDate: string | null = line.confirmed_date as string | null;

    if (line.status === "confirmed" || line.status === "externally_changed") {
      status = "confirmed";
    } else {
      const m = matchPos.get(key);
      if (m?.bucket === "deviation" && !accepted.has(key) && !accepted.has(`${line.po_number}|*`)) {
        status = "deviation";
        confirmedDate = confirmedDate ?? m.confirmed_date;
      } else if (m && (m.bucket === "match" || accepted.has(key))) {
        status = "confirmed";
        confirmedDate = confirmedDate ?? m.confirmed_date;
      } else if (overdueSet.has(line.po_number as string)) {
        status = "overdue";
      } else {
        status = "awaiting confirmation";
      }
    }

    rows.push({
      poNumber: line.po_number as string,
      position: line.position as number,
      supplier: line.supplier as string | null,
      article: line.article as string | null,
      orderedQty: line.ordered_qty as number | null,
      requestedDate: line.requested_date as string | null,
      confirmedDate,
      status,
    });
  }
  return rows;
}

// ── The shared Drawer ───────────────────────────────────────────────────────

export interface DrawerLineItem {
  position: number | null;
  article: string | null;
  orderedQty: number | null;
  extractedQty: number | null;
  unitPrice: number | null;
  extractedPrice: number | null;
  requestedDate: string | null;
  confirmedDate: string | null;
  bucket: "match" | "deviation";
  resolved: boolean;
  findings: { label: string; raw: Finding }[];
}

export interface TimelineEvent {
  at: string;
  kind: string;
  label: string;
}

export interface DrawerData {
  entryType: "ab" | "po";
  poNumber: string | null;
  abId: string | null;
  supplier: string | null;
  abNumber: string | null;
  status: InboxStatus;
  context: "deviation" | "overdue" | "match" | "no_po" | "po";
  receivedAt: string | null;
  source: string | null;
  lineItems: DrawerLineItem[];
  overdue: {
    level: 1 | 2;
    businessDaysWaiting: number;
    snoozed: boolean;
    snoozeUntil: string | null;
    chaser: { subject: string; body: string };
  } | null;
  originalUrl: string | null;
  extraction: unknown;
  timeline: TimelineEvent[];
  crossLink: { abId: string | null; poNumber: string | null };
  supplierEmail: string | null; // sender of the AB email, if it came by email
  signature: { name: string | null; company: string | null };
}

export async function getDrawer(
  entry: { type: "ab"; id: string } | { type: "po"; poNumber: string },
  signature: { name: string | null; company: string | null } = { name: null, company: null },
): Promise<DrawerData | null> {
  const sb = getSupabase();
  const cid = getCompanyId();

  let abId: string | null = null;
  let poNumber: string | null = null;

  if (entry.type === "ab") {
    abId = entry.id;
    const { data: ab } = await sb.from("abs").select("po_number").eq("company_id", cid).eq("id", abId).limit(1).single();
    if (!ab) return null;
    poNumber = (ab?.po_number as string) ?? null;
  } else {
    poNumber = entry.poNumber;
    // latest AB for this PO, if any
    const { data: abList } = await sb
      .from("abs")
      .select("id, received_at")
      .eq("company_id", cid)
      .eq("po_number", poNumber)
      .eq("doc_kind", "ab")
      .order("received_at", { ascending: false })
      .limit(1);
    abId = abList && abList.length ? (abList[0].id as string) : null;
  }

  // Fetch the accepted-decisions set, the AB bundle, and the timeline all at
  // once — none depends on the others once abId/poNumber are known.
  const [accepted, abBundle, timeline] = await Promise.all([
    getAcceptedKeys(),
    loadAbBundle(sb, cid, abId),
    poNumber ? buildTimeline(poNumber) : Promise.resolve([] as TimelineEvent[]),
  ]);
  const { abRow, extraction, match, originalUrl } = abBundle;

  const lineItems: DrawerLineItem[] = (match?.positions ?? []).map((p) => {
    const resolved = p.bucket === "match" || accepted.has(`${poNumber}|${p.position}`) || accepted.has(`${poNumber}|*`);
    return {
      position: p.position,
      article: p.article,
      orderedQty: p.ordered_qty,
      extractedQty: p.extracted_qty,
      unitPrice: p.unit_price,
      extractedPrice: p.extracted_price,
      requestedDate: p.requested_date,
      confirmedDate: p.confirmed_date,
      bucket: p.bucket,
      resolved,
      findings: p.findings.map((f) => ({ label: findingLabelEn(f), raw: f })),
    };
  });

  // Overdue context (PO with no resolving AB).
  let overdue: DrawerData["overdue"] = null;
  let context: DrawerData["context"] = "po";
  if (match?.overall_bucket === "deviation" && lineItems.some((l) => !l.resolved)) context = "deviation";
  else if (match?.overall_bucket === "match") context = "match";
  else if (match?.overall_bucket === "no_po" || (abRow && abRow.doc_kind !== "ab")) context = "no_po";

  if (poNumber && !abId) {
    const awaiting = await getAwaiting(signature);
    const card = awaiting.overdue.find((o) => o.poNumber === poNumber);
    if (card) {
      context = "overdue";
      overdue = {
        level: card.level,
        businessDaysWaiting: card.businessDaysWaiting,
        snoozed: card.snoozed,
        snoozeUntil: card.snoozeUntil,
        chaser: card.chaser,
      };
    }
  }

  const status: InboxStatus =
    context === "overdue"
      ? "overdue"
      : context === "deviation"
        ? "deviation"
        : context === "match"
          ? "done"
          : context === "no_po"
            ? "no_po"
            : "done";

  return {
    entryType: entry.type,
    poNumber,
    abId,
    supplier: (abRow?.supplier as string) ?? null,
    abNumber: (abRow?.ab_number as string) ?? null,
    status,
    context,
    receivedAt: (abRow?.received_at as string) ?? null,
    source: (abRow?.source as string) ?? null,
    lineItems,
    overdue,
    originalUrl,
    extraction,
    timeline,
    crossLink: { abId, poNumber },
    supplierEmail:
      abRow?.source === "email"
        ? extractEmail((abRow?.source_meta as { from?: string } | null)?.from)
        : null,
    signature,
  };
}

function extractEmail(s: string | null | undefined): string | null {
  if (!s) return null;
  const m = s.match(/[^\s<>@,;]+@[^\s<>@,;]+/);
  return m ? m[0] : null;
}

// The AB row + its latest extraction + match + a signed original-document URL.
// The three table reads run concurrently.
async function loadAbBundle(
  sb: ReturnType<typeof getSupabase>,
  cid: string,
  abId: string | null,
): Promise<{
  abRow: Record<string, unknown> | null;
  extraction: unknown;
  match: { overall_bucket: string; positions: PositionResult[] } | null;
  originalUrl: string | null;
}> {
  if (!abId) return { abRow: null, extraction: null, match: null, originalUrl: null };
  const [abRes, exRes, mRes] = await Promise.all([
    sb.from("abs").select("*").eq("company_id", cid).eq("id", abId).limit(1).single(),
    sb.from("extractions").select("raw_output").eq("ab_id", abId).order("created_at", { ascending: false }).limit(1),
    sb.from("matches").select("overall_bucket, positions").eq("ab_id", abId).limit(1),
  ]);
  const abRow = (abRes.data as Record<string, unknown>) ?? null;
  const extraction = exRes.data && exRes.data.length ? exRes.data[0].raw_output : null;
  const match =
    mRes.data && mRes.data.length
      ? { overall_bucket: mRes.data[0].overall_bucket as string, positions: (mRes.data[0].positions as PositionResult[]) ?? [] }
      : null;
  const originalUrl = abRow?.storage_path ? await signedDocumentUrl(abRow.storage_path as string) : null;
  return { abRow, extraction, match, originalUrl };
}

async function buildTimeline(poNumber: string): Promise<TimelineEvent[]> {
  const sb = getSupabase();
  const cid = getCompanyId();
  const events: TimelineEvent[] = [];

  // Wave 1: the four po-keyed reads are independent — run them together.
  const [abRes, decRes, chRes, posRes] = await Promise.all([
    sb.from("abs").select("id, source, received_at").eq("company_id", cid).eq("po_number", poNumber),
    sb.from("decisions").select("created_at, kind, position, confirmed_date").eq("company_id", cid).eq("po_number", poNumber),
    sb.from("chasers").select("history").eq("company_id", cid).eq("po_number", poNumber),
    sb.from("pos").select("confirmed_source, status, updated_at, archived_at, confirmed_date").eq("company_id", cid).eq("po_number", poNumber),
  ]);
  const abList = abRes.data;
  const abIds = (abList ?? []).map((a) => a.id as string);
  for (const a of abList ?? []) {
    events.push({
      at: a.received_at as string,
      kind: "received",
      label: `Confirmation received via ${a.source === "email" ? "email" : "upload"}`,
    });
  }

  // Wave 2: extraction + match events need the ab ids from wave 1.
  if (abIds.length) {
    const [exs, ms] = await Promise.all([
      sb.from("extractions").select("created_at, model").in("ab_id", abIds),
      sb.from("matches").select("created_at, overall_bucket").in("ab_id", abIds),
    ]);
    for (const e of exs.data ?? []) events.push({ at: e.created_at as string, kind: "extraction", label: `Read by ${e.model}` });
    for (const m of ms.data ?? []) events.push({ at: m.created_at as string, kind: "match", label: `Match result: ${m.overall_bucket}` });
  }

  for (const d of decRes.data ?? []) {
    const verb = d.kind === "accept" ? "Accepted" : d.kind === "escalate" ? "Escalated" : "Pushback drafted";
    events.push({
      at: d.created_at as string,
      kind: "decision",
      label: `${verb}${d.position != null ? ` (item ${d.position})` : ""}`,
    });
  }

  for (const c of chRes.data ?? []) {
    for (const h of (c.history as { at: string; action: string }[]) ?? []) {
      events.push({ at: h.at, kind: "chaser", label: chaserLabel(h.action) });
    }
  }

  for (const p of posRes.data ?? []) {
    if (p.status === "confirmed" && p.confirmed_source === "sap") {
      events.push({ at: p.updated_at as string, kind: "import", label: `Confirmed via SAP import` });
    }
    if (p.status === "externally_changed") {
      events.push({ at: p.updated_at as string, kind: "import", label: `Externally changed in SAP` });
    }
    if (p.status === "archived" && p.archived_at) {
      events.push({ at: p.archived_at as string, kind: "import", label: `Closed in SAP (archived)` });
    }
  }

  events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return events;
}

function chaserLabel(action: string): string {
  if (action.startsWith("snooze")) return `Snoozed`;
  if (action === "marked_resolved") return "Marked resolved";
  if (action === "escalated_level2") return "Escalated to level 2";
  if (action === "auto_resolved_ab_received") return "Auto-resolved (confirmation received)";
  return action;
}

export { formatEn };
