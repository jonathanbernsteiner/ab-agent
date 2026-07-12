import { NextResponse } from "next/server";
import { upsertChaser } from "@/lib/store";
import { addBusinessDays, todayIso } from "@/lib/dates";
import { sessionCompanyId } from "@/lib/auth/guard";
import { runWithCompany } from "@/lib/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Overdue chaser actions: snooze N days, mark resolved, or bump to level 2.
interface Body {
  poNumber?: string;
  position?: number | null;
  action?: "snooze" | "resolve" | "escalate";
  days?: number;
  until?: string; // custom snooze date (ISO yyyy-mm-dd)
}

export async function POST(req: Request) {
  const companyId = await sessionCompanyId();
  if (!companyId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return runWithCompany(companyId, async () => {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Ungültiges JSON." }, { status: 400 });
  }
  if (!body.poNumber || !body.action) {
    return NextResponse.json({ error: "poNumber und action erforderlich." }, { status: 400 });
  }

  try {
    if (body.action === "snooze") {
      const until =
        body.until && /^\d{4}-\d{2}-\d{2}$/.test(body.until)
          ? body.until
          : addBusinessDays(todayIso(), body.days ?? 2);
      await upsertChaser({
        poNumber: body.poNumber,
        position: body.position ?? null,
        status: "snoozed",
        snoozeUntil: until,
        action: body.until ? `snooze_until_${until}` : `snooze_${body.days ?? 2}d`,
      });
    } else if (body.action === "resolve") {
      await upsertChaser({
        poNumber: body.poNumber,
        position: body.position ?? null,
        status: "resolved",
        action: "marked_resolved",
      });
    } else if (body.action === "escalate") {
      await upsertChaser({
        poNumber: body.poNumber,
        position: body.position ?? null,
        level: 2,
        status: "open",
        action: "escalated_level2",
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[chasers]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fehler." },
      { status: 500 },
    );
  }
  });
}
