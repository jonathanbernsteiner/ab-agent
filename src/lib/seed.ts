import "server-only";
import { getSupabase, ensureBucket } from "@/lib/supabase";
import { buildPoCsvBytes, buildSampleDocs } from "@/lib/samples";
import { decodeCsv, parseSapCsv } from "@/lib/sap/import";
import { getActiveMapping } from "@/lib/settings";
import { runImport } from "@/lib/store";
import { ingestDocument } from "@/lib/pipeline";
import { DEFAULT_MAPPING } from "@/lib/sap/mapping";

const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

// Wipe business tables for a clean demo re-seed. This is an explicit maintenance
// operation (guarded by SEED_TOKEN) — distinct from the app's runtime rule that
// business records are never deleted.
export async function resetAll(): Promise<void> {
  const sb = getSupabase();
  const tables = [
    "matches",
    "extractions",
    "decisions",
    "chasers",
    "abs",
    "pos",
    "import_runs",
  ];
  for (const t of tables) {
    await sb.from(t).delete().neq("id", ZERO_UUID);
  }
}

export interface SeedResult {
  import: Awaited<ReturnType<typeof runImport>>;
  documents: {
    filename: string;
    docKind: string;
    bucket: string | null;
    poNumber: string | null;
    findings: number;
  }[];
}

// Seed the pre-visit demo state using the REAL pipeline (no fixtures):
//   1. ensure the default column mapping exists
//   2. import the sample SAP PO list
//   3. run genuine extraction over the three sample ABs
export async function seedDemo(): Promise<SeedResult> {
  const sb = getSupabase();
  await ensureBucket();

  // Ensure a default mapping row exists so Settings has something to show.
  const { data: mappingRows } = await sb
    .from("column_mappings")
    .select("id")
    .limit(1);
  if (!mappingRows || mappingRows.length === 0) {
    await sb.from("column_mappings").insert({
      name: "default",
      delimiter: DEFAULT_MAPPING.delimiter,
      decimal_sep: DEFAULT_MAPPING.decimal_sep,
      date_format: DEFAULT_MAPPING.date_format,
      encoding: DEFAULT_MAPPING.encoding,
      mapping: DEFAULT_MAPPING.mapping,
      is_active: true,
    });
  }

  // 2) Import the SAP PO list.
  const mapping = await getActiveMapping();
  const csvBytes = buildPoCsvBytes();
  const text = decodeCsv(csvBytes, mapping.encoding);
  const parsed = parseSapCsv(text, mapping);
  const importSummary = await runImport(parsed.rows, "SAP_Bestellungen.csv", mapping.mapping);

  // 3) Run the real extraction pipeline over the three sample ABs.
  const docs = await buildSampleDocs();
  const abDocs = docs.filter((d) => d.isAb);
  const documents: SeedResult["documents"] = [];
  for (const d of abDocs) {
    const result = await ingestDocument({
      bytes: d.bytes,
      filename: d.filename,
      mimeType: "application/pdf",
      source: "upload",
      sourceMeta: { seeded: true, sample: d.key },
    });
    documents.push({
      filename: d.filename,
      docKind: result.docKind,
      bucket: result.bucket,
      poNumber: result.poNumber,
      findings: result.match?.positions.reduce((s, p) => s + p.findings.length, 0) ?? 0,
    });
  }

  return { import: importSummary, documents };
}
