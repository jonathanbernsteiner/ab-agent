import { getExportRows, recordExportRun } from "@/lib/store";
import { buildExportCsv } from "@/lib/sap/export";
import { todayIso } from "@/lib/dates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Evening export: one CSV row per confirmed PO position (auto + approved).
export async function GET() {
  const rows = await getExportRows();
  const csv = buildExportCsv(rows);
  const filename = `sap-import-${todayIso()}.csv`;
  await recordExportRun(filename, rows);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
