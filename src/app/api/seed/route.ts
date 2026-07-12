import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { seedDemo, resetAll } from "@/lib/seed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// POST /api/seed?token=...&reset=1
// Guarded by SEED_TOKEN. `reset=1` wipes business tables first, then seeds the
// demo state by running the real extraction pipeline over the sample documents.
export async function POST(req: Request) {
  const token = config.seedToken();
  const url = new URL(req.url);
  if (token && url.searchParams.get("token") !== token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    if (url.searchParams.get("reset") === "1") {
      await resetAll();
    }
    const result = await seedDemo();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[seed]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Seed fehlgeschlagen." },
      { status: 500 },
    );
  }
}
