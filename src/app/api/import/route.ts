import { NextResponse } from "next/server";
import { decodeCsv, parseSapCsv } from "@/lib/sap/import";
import { getActiveMapping } from "@/lib/settings";
import { runImport } from "@/lib/store";
import { rateLimit, clientKey } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const rl = rateLimit(clientKey(req, "import"), 30);
  if (!rl.ok) {
    return NextResponse.json({ error: "Zu viele Anfragen." }, { status: 429 });
  }

  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Keine Datei übermittelt." }, { status: 400 });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mapping = await getActiveMapping();
    const text = decodeCsv(bytes, mapping.encoding);
    const parsed = parseSapCsv(text, mapping);

    if (parsed.rows.length === 0) {
      return NextResponse.json(
        { error: "Keine Bestellzeilen erkannt.", warnings: parsed.warnings },
        { status: 422 },
      );
    }

    const summary = await runImport(parsed.rows, file.name, mapping.mapping);
    return NextResponse.json({ ok: true, ...summary, warnings: parsed.warnings });
  } catch (err) {
    console.error("[import]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Import fehlgeschlagen." },
      { status: 500 },
    );
  }
}
