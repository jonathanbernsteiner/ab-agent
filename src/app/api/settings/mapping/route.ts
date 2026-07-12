import { NextResponse } from "next/server";
import { getActiveMapping, saveMapping } from "@/lib/settings";
import type { ColumnMapping } from "@/lib/sap/mapping";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const mapping = await getActiveMapping();
  return NextResponse.json(mapping);
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ColumnMapping;
    if (!body.mapping || typeof body.mapping !== "object") {
      return NextResponse.json({ error: "mapping erforderlich." }, { status: 400 });
    }
    await saveMapping(body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[settings/mapping]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fehler." },
      { status: 500 },
    );
  }
}
