"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth/server";
import {
  addMember,
  removeMember,
  updateCompany,
  updateProfileName,
  type Member,
} from "@/lib/auth/team";
import { runWithCompany } from "@/lib/tenant";
import { saveDeadlines } from "@/lib/settings";

export interface ActionResult {
  ok?: boolean;
  error?: string;
}

export async function updateProfileAction(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { error: "Nicht angemeldet." };
  await updateProfileName(session.userId, String(form.get("name") ?? ""));
  revalidatePath("/settings");
  return { ok: true };
}

export async function updateCompanyAction(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { error: "Nicht angemeldet." };
  if (session.profile.role !== "owner") return { error: "Nur der Inhaber darf die Firma bearbeiten." };
  await updateCompany(session.company.id, {
    name: String(form.get("name") ?? session.company.name),
    intake_email: String(form.get("intake_email") ?? ""),
  });
  const overdue = Number(form.get("overdue_days"));
  const level2 = Number(form.get("level2_days"));
  if (Number.isFinite(overdue) && Number.isFinite(level2)) {
    await runWithCompany(session.company.id, () =>
      saveDeadlines({ overdue_days: overdue, level2_days: level2 }),
    );
  }
  revalidatePath("/settings");
  return { ok: true };
}

export async function addMemberAction(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { error: "Nicht angemeldet." };
  if (session.profile.role !== "owner") return { error: "Nur der Inhaber darf Nutzer hinzufügen." };
  const res = await addMember({
    companyId: session.company.id,
    email: String(form.get("email") ?? ""),
    password: String(form.get("password") ?? ""),
    name: String(form.get("name") ?? ""),
  });
  if (res.error) return { error: res.error };
  revalidatePath("/settings");
  return { ok: true };
}

export async function removeMemberAction(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { error: "Nicht angemeldet." };
  if (session.profile.role !== "owner") return { error: "Nur der Inhaber darf Nutzer entfernen." };
  const userId = String(form.get("userId") ?? "");
  if (userId === session.userId) return { error: "Du kannst dich nicht selbst entfernen." };
  const res = await removeMember(session.company.id, userId);
  if (res.error) return { error: res.error };
  revalidatePath("/settings");
  return { ok: true };
}

export type { Member };
