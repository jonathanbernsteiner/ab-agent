import { NextResponse } from "next/server";
import { getDeadlines, saveDeadlines, type Deadlines } from "@/lib/settings";
import { config } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const deadlines = await getDeadlines();
  return NextResponse.json({ ...deadlines, intakeEmail: config.intakeEmail() });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<Deadlines>;
    if (typeof body.overdue_days !== "number" || typeof body.level2_days !== "number") {
      return NextResponse.json({ error: "overdue_days and level2_days required." }, { status: 400 });
    }
    await saveDeadlines({ overdue_days: body.overdue_days, level2_days: body.level2_days });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[settings/deadlines]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error." },
      { status: 500 },
    );
  }
}
