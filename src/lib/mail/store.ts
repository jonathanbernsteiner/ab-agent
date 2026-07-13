import "server-only";
import { getSupabase } from "@/lib/supabase";
import { getCompanyId } from "@/lib/tenant";
import { paginate } from "@/lib/store";
import type { MailAccount, MailMessage, MailProviderId } from "./types";

// The decision persisted on a mail_event. Mirrors TriageDecision but "ingest"
// becomes past-tense "ingested" (it happened) and adds "error".
export type MailEventDecision =
  | "ingested"
  | "skipped_prefilter"
  | "skipped_classifier"
  | "error";

// Persistence for the mailbox integration: connected accounts + the per-message
// audit log. Everything is company-scoped via getCompanyId(), same as store.ts.

// ── Accounts ────────────────────────────────────────────────────────────────

interface AccountRow {
  id: string;
  company_id: string;
  provider: string;
  external_email: string | null;
  status: string;
  cursor: string | null;
  access_token: string | null;
  refresh_token: string | null;
  token_expires_at: string | null;
  last_polled_at: string | null;
  last_error: string | null;
}

function toAccount(r: AccountRow): MailAccount {
  return {
    id: r.id,
    companyId: r.company_id,
    provider: r.provider as MailProviderId,
    externalEmail: r.external_email,
    status: r.status as MailAccount["status"],
    cursor: r.cursor,
    accessToken: r.access_token,
    refreshToken: r.refresh_token,
    tokenExpiresAt: r.token_expires_at,
    lastPolledAt: r.last_polled_at,
    lastError: r.last_error,
  };
}

// All mailbox accounts for the current company (any status) — drives the
// Settings → Integrations panel.
export async function getMailAccounts(): Promise<MailAccount[]> {
  const sb = getSupabase();
  const { data } = await sb
    .from("mail_accounts")
    .select("*")
    .eq("company_id", getCompanyId())
    .order("created_at", { ascending: true });
  return ((data as AccountRow[]) ?? []).map(toAccount);
}

// Accounts the poll loop should actually fetch from (connected + real provider).
export async function getConnectedAccounts(): Promise<MailAccount[]> {
  return (await getMailAccounts()).filter(
    (a) => a.status === "connected" && a.provider !== "manual",
  );
}

// System-level (cross-tenant). The poll cron has no single company context, so
// this deliberately bypasses the getCompanyId scope to find every connected
// mailbox across all tenants; the cron then re-enters each account's company via
// runWithCompany before touching any company-scoped data.
export async function getAllConnectedAccounts(): Promise<MailAccount[]> {
  const sb = getSupabase();
  const { data } = await sb
    .from("mail_accounts")
    .select("*")
    .eq("status", "connected")
    .neq("provider", "manual");
  return ((data as AccountRow[]) ?? []).map(toAccount);
}

// System-level (cross-tenant) lookup by id. Used by the push endpoint, which is
// told "account X changed" and needs the account (and its company) to poll it.
export async function getAccountById(id: string): Promise<MailAccount | null> {
  const sb = getSupabase();
  const { data } = await sb.from("mail_accounts").select("*").eq("id", id).limit(1);
  return data && data.length ? toAccount(data[0] as AccountRow) : null;
}

// Persist the provider sync cursor + poll timestamp after a successful poll.
export async function advanceCursor(
  accountId: string,
  cursor: string | null,
): Promise<void> {
  const sb = getSupabase();
  await sb
    .from("mail_accounts")
    .update({
      cursor,
      last_polled_at: new Date().toISOString(),
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", accountId)
    .eq("company_id", getCompanyId());
}

export async function recordAccountError(accountId: string, message: string): Promise<void> {
  const sb = getSupabase();
  await sb
    .from("mail_accounts")
    .update({
      status: "error",
      last_error: message,
      last_polled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", accountId)
    .eq("company_id", getCompanyId());
}

// ── Events (audit log + idempotency) ────────────────────────────────────────

// Has this provider message already been processed for this company? Guards the
// loop against re-processing on overlapping polls (upstream of content-hash
// dedupe in the pipeline).
export async function wasMessageSeen(
  provider: MailProviderId,
  externalMessageId: string,
): Promise<boolean> {
  const sb = getSupabase();
  const { data } = await sb
    .from("mail_events")
    .select("id")
    .eq("company_id", getCompanyId())
    .eq("provider", provider)
    .eq("external_message_id", externalMessageId)
    .limit(1);
  return !!(data && data.length);
}

export interface RecordEventArgs {
  accountId: string | null;
  provider: MailProviderId;
  message: MailMessage;
  decision: MailEventDecision;
  reason: string;
  confidence?: "high" | "medium" | "low" | null;
  abId?: string | null;
}

// Best-effort: the audit log is observability, not a source of truth, so a failed
// insert (e.g. the unique-index collision when the same message is logged twice)
// must never break ingestion. A 23505 collision simply means "already logged".
export async function recordMailEvent(args: RecordEventArgs): Promise<void> {
  const sb = getSupabase();
  try {
    const { error } = await sb.from("mail_events").insert({
      company_id: getCompanyId(),
      account_id: args.accountId,
      provider: args.provider,
      external_message_id: args.message.externalId,
      from_addr: args.message.from,
      subject: args.message.subject,
      decision: args.decision,
      reason: args.reason,
      classifier_confidence: args.confidence ?? null,
      ab_id: args.abId ?? null,
    });
    if (error && (error as { code?: string }).code !== "23505") {
      console.error("[mail_events] insert failed", error);
    }
  } catch (err) {
    console.error("[mail_events] insert threw", err);
  }
}

// ── Activity (Settings → Integrations) ──────────────────────────────────────

export interface MailActivityRow {
  id: string;
  provider: string;
  from: string | null;
  subject: string | null;
  decision: string;
  reason: string | null;
  confidence: string | null;
  abId: string | null;
  createdAt: string;
}

export async function getMailActivity(limit = 25): Promise<MailActivityRow[]> {
  const sb = getSupabase();
  const { data } = await sb
    .from("mail_events")
    .select(
      "id, provider, from_addr, subject, decision, reason, classifier_confidence, ab_id, created_at",
    )
    .eq("company_id", getCompanyId())
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []).map((r) => ({
    id: r.id,
    provider: r.provider,
    from: r.from_addr,
    subject: r.subject,
    decision: r.decision,
    reason: r.reason,
    confidence: r.classifier_confidence,
    abId: r.ab_id,
    createdAt: String(r.created_at),
  }));
}

// Rollup counts for the panel header ("scanned N · ingested M · skipped K").
export interface MailStats {
  total: number;
  ingested: number;
  skipped: number;
}

export async function getMailStats(): Promise<MailStats> {
  const sb = getSupabase();
  const rows = await paginate<{ decision: string }>(() =>
    sb.from("mail_events").select("decision").eq("company_id", getCompanyId()),
  );
  let ingested = 0;
  let skipped = 0;
  for (const r of rows) {
    if (r.decision === "ingested") ingested++;
    else if (r.decision.startsWith("skipped")) skipped++;
  }
  return { total: rows.length, ingested, skipped };
}
