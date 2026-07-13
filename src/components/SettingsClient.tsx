"use client";

import { useActionState, useState } from "react";
import { User, Building2, Users, Table2, Check, Loader2, Trash2, Plug, Mail, Inbox } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import MappingEditor from "@/components/MappingEditor";
import {
  updateProfileAction,
  updateCompanyAction,
  addMemberAction,
  removeMemberAction,
  type ActionResult,
  type Member,
} from "@/lib/auth/settings-actions";

export interface IntegrationProps {
  intakeEmail: string;
  providers: { id: string; label: string; connectable: boolean }[];
  accounts: {
    id: string;
    provider: string;
    externalEmail: string | null;
    status: string;
    lastPolledAt: string | null;
    lastError: string | null;
  }[];
  activity: {
    id: string;
    provider: string;
    from: string | null;
    subject: string | null;
    decision: string;
    reason: string | null;
    confidence: string | null;
    abId: string | null;
    createdAt: string;
  }[];
  stats: { total: number; ingested: number; skipped: number };
}

interface Props {
  profile: { name: string | null; email: string | null; role: string };
  company: { name: string; intakeEmail: string | null; overdueDays: number; level2Days: number };
  members: Member[];
  isOwner: boolean;
  integration: IntegrationProps;
}

type Section = "profile" | "company" | "team" | "integrations" | "mapping";

const SECTIONS: { key: Section; label: string; icon: React.ReactNode }[] = [
  { key: "profile", label: "Profile", icon: <User size={16} /> },
  { key: "company", label: "Company", icon: <Building2 size={16} /> },
  { key: "team", label: "Team", icon: <Users size={16} /> },
  { key: "integrations", label: "Integrations", icon: <Plug size={16} /> },
  { key: "mapping", label: "SAP mapping", icon: <Table2 size={16} /> },
];

export default function SettingsClient({ profile, company, members, isOwner, integration }: Props) {
  const [section, setSection] = useState<Section>("profile");

  return (
    <div style={{ display: "flex", minHeight: "calc(100vh - 56px)" }}>
      {/* section rail */}
      <nav style={{ width: 220, borderRight: "1px solid #E2E8F0", background: "#F5F5F5", padding: "20px 10px" }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: "#94A3B8", letterSpacing: 1, textTransform: "uppercase", padding: "0 8px 10px" }}>
          Settings
        </div>
        {SECTIONS.map((s) => (
          <button
            key={s.key}
            onClick={() => setSection(s.key)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              width: "100%",
              padding: "9px 10px",
              marginBottom: 2,
              borderRadius: 8,
              border: "none",
              cursor: "pointer",
              fontSize: 14,
              textAlign: "left",
              color: section === s.key ? "#0F172A" : "#64748B",
              background: section === s.key ? "#FFFFFF" : "transparent",
              borderLeft: section === s.key ? "2px solid #3D38FF" : "2px solid transparent",
              fontWeight: section === s.key ? 600 : 500,
              boxShadow: section === s.key ? "0 1px 3px rgba(15,23,42,0.06)" : "none",
            }}
          >
            {s.icon}
            {s.label}
          </button>
        ))}
      </nav>

      <div style={{ flex: 1, padding: 32, maxWidth: 720 }}>
        {section === "profile" && <ProfileSection profile={profile} />}
        {section === "company" && <CompanySection company={company} isOwner={isOwner} />}
        {section === "team" && <TeamSection members={members} isOwner={isOwner} />}
        {section === "integrations" && <IntegrationsSection integration={integration} isOwner={isOwner} />}
        {section === "mapping" && (
          <>
            <h2 style={h2}>SAP column mapping</h2>
            <p style={sub}>Map your SAP export&apos;s column headers to AB Agent&apos;s fields.</p>
            <MappingEditor />
          </>
        )}
      </div>
    </div>
  );
}

function ProfileSection({ profile }: { profile: Props["profile"] }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(updateProfileAction, {});
  return (
    <>
      <h2 style={h2}>Your profile</h2>
      <p style={sub}>This name appears on decisions and in the top bar.</p>
      <Panel style={{ padding: 20, maxWidth: 460 }}>
        <form action={action}>
          <label style={label}>Name</label>
          <input name="name" defaultValue={profile.name ?? ""} style={input} />
          <label style={label}>Email</label>
          <input value={profile.email ?? ""} disabled style={{ ...input, background: "#F1F5F9", color: "#64748B" }} />
          <div style={{ marginTop: 8, fontSize: 12, color: "#94A3B8" }}>Role: {profile.role}</div>
          <div style={{ marginTop: 16 }}>
            <SaveButton pending={pending} ok={state.ok} />
          </div>
        </form>
      </Panel>
    </>
  );
}

function CompanySection({ company, isOwner }: { company: Props["company"]; isOwner: boolean }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(updateCompanyAction, {});
  return (
    <>
      <h2 style={h2}>Company</h2>
      <p style={sub}>Company details, intake address, and overdue deadlines.</p>
      <Panel style={{ padding: 20, maxWidth: 520 }}>
        <form action={action}>
          <label style={label}>Company name</label>
          <input name="name" defaultValue={company.name} disabled={!isOwner} style={input} />

          <label style={label}>Intake email (suppliers forward confirmations here)</label>
          <input name="intake_email" defaultValue={company.intakeEmail ?? ""} disabled={!isOwner} style={{ ...input, fontFamily: "var(--font-jetbrains-mono, monospace)" }} />

          <div style={{ display: "flex", gap: 16, marginTop: 4 }}>
            <div style={{ flex: 1 }}>
              <label style={label}>Overdue after (business days)</label>
              <input name="overdue_days" type="number" min={0} defaultValue={company.overdueDays} disabled={!isOwner} style={input} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={label}>2nd reminder after (more days)</label>
              <input name="level2_days" type="number" min={0} defaultValue={company.level2Days} disabled={!isOwner} style={input} />
            </div>
          </div>

          {state.error && <p style={err}>{state.error}</p>}
          {isOwner ? (
            <div style={{ marginTop: 16 }}>
              <SaveButton pending={pending} ok={state.ok} />
            </div>
          ) : (
            <p style={{ ...sub, marginTop: 14 }}>Only the owner can change company settings.</p>
          )}
        </form>
      </Panel>
    </>
  );
}

function TeamSection({ members, isOwner }: { members: Member[]; isOwner: boolean }) {
  const [addState, addAction, adding] = useActionState<ActionResult, FormData>(addMemberAction, {});
  const [rmState, rmAction] = useActionState<ActionResult, FormData>(removeMemberAction, {});
  return (
    <>
      <h2 style={h2}>Team</h2>
      <p style={sub}>People in your company who can use AB Agent.</p>

      <Panel style={{ padding: 0, maxWidth: 560, overflow: "hidden" }}>
        {members.map((m, i) => (
          <div
            key={m.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "12px 16px",
              borderTop: i === 0 ? "none" : "1px solid #EEF1F6",
            }}
          >
            <div style={{ width: 30, height: 30, borderRadius: "50%", background: "#3D38FF", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 600 }}>
              {(m.name || m.email || "?").charAt(0).toUpperCase()}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 500, color: "#0F172A" }}>{m.name || m.email}</div>
              <div style={{ fontSize: 12, color: "#94A3B8" }}>{m.email}</div>
            </div>
            <span style={{ fontSize: 11, fontWeight: 600, color: m.role === "owner" ? "#3D38FF" : "#94A3B8", textTransform: "uppercase" }}>{m.role}</span>
            {isOwner && m.role !== "owner" && (
              <form action={rmAction}>
                <input type="hidden" name="userId" value={m.id} />
                <button type="submit" title="Remove" style={{ border: "none", background: "transparent", cursor: "pointer", color: "#DC2626", display: "flex" }}>
                  <Trash2 size={16} />
                </button>
              </form>
            )}
          </div>
        ))}
      </Panel>
      {rmState.error && <p style={err}>{rmState.error}</p>}

      {isOwner && (
        <Panel style={{ padding: 20, maxWidth: 560, marginTop: 18 }}>
          <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0, marginBottom: 12 }}>Add a teammate</h3>
          <form action={addAction}>
            <div style={{ display: "flex", gap: 12 }}>
              <div style={{ flex: 1 }}>
                <label style={label}>Name</label>
                <input name="name" style={input} />
              </div>
              <div style={{ flex: 1 }}>
                <label style={label}>Email</label>
                <input name="email" type="email" required style={input} />
              </div>
            </div>
            <label style={label}>Temporary password (min. 8 chars)</label>
            <input name="password" type="text" required minLength={8} style={input} placeholder="They can change it later" />
            {addState.error && <p style={err}>{addState.error}</p>}
            <div style={{ marginTop: 14 }}>
              <Button size="sm" disabled={adding}>
                {adding ? <Loader2 className="animate-spin" size={15} /> : null} Add teammate
              </Button>
            </div>
          </form>
        </Panel>
      )}
    </>
  );
}

function IntegrationsSection({ integration, isOwner }: { integration: IntegrationProps; isOwner: boolean }) {
  const { intakeEmail, providers, accounts, activity, stats } = integration;
  const connected = accounts.filter((a) => a.status === "connected");

  return (
    <>
      <h2 style={h2}>Integrations</h2>
      <p style={sub}>
        Connect a mailbox and AB Agent reads every incoming email the moment it arrives, decides whether
        it&apos;s an order confirmation, and only runs the full extraction on the ones that are —
        everything else is skipped and logged.
      </p>

      {/* Email connection */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "6px 0 12px" }}>
        <Mail size={16} color="#3D38FF" />
        <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>Email</h3>
      </div>

      {connected.length > 0 ? (
        <Panel style={{ padding: 0, maxWidth: 620, overflow: "hidden", marginBottom: 16 }}>
          {connected.map((a, i) => (
            <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderTop: i === 0 ? "none" : "1px solid #EEF1F6" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 500, color: "#0F172A" }}>{a.externalEmail ?? a.provider}</div>
                <div style={{ fontSize: 12, color: "#94A3B8" }}>
                  {a.provider} · last read {a.lastPolledAt ? new Date(a.lastPolledAt).toLocaleString() : "—"}
                </div>
              </div>
              <span style={badge("#16A34A", "#DCFCE7")}>Connected</span>
            </div>
          ))}
        </Panel>
      ) : (
        <Panel style={{ padding: 20, maxWidth: 620, marginBottom: 16 }}>
          <div style={{ fontSize: 13, color: "#64748B", marginBottom: 14 }}>
            No mailbox connected yet. When connected, delivery is <strong>event-triggered</strong> — each
            new email is read in real time, not on a schedule.
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {providers.map((p) => (
              <div key={p.id} style={{ flex: "1 1 220px", border: "1px solid #E2E8F0", borderRadius: 10, padding: 14 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: "#0F172A", marginBottom: 8 }}>{p.label}</div>
                <Button size="sm" disabled title={p.connectable ? undefined : "Coming soon"}>
                  Connect
                </Button>
                {!p.connectable && <span style={{ ...badge("#64748B", "#F1F5F9"), marginLeft: 8 }}>On the roadmap</span>}
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* Works today: forwarding */}
      <Panel style={{ padding: 16, maxWidth: 620, marginBottom: 26, background: "#F8FAFF", borderColor: "#E0E7FF" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <Inbox size={15} color="#3D38FF" />
          <strong style={{ fontSize: 13, color: "#0F172A" }}>Works today — forward confirmations here</strong>
        </div>
        <div style={{ fontSize: 13, color: "#475569", marginBottom: 8 }}>
          Until a mailbox is connected, have suppliers (or a mail rule) forward ABs to your intake address.
          They run through the exact same pipeline.
        </div>
        <code style={{ fontFamily: "var(--font-jetbrains-mono, monospace)", fontSize: 13, background: "#fff", border: "1px solid #E2E8F0", borderRadius: 6, padding: "6px 10px", display: "inline-block", color: "#0F172A" }}>
          {intakeEmail}
        </code>
      </Panel>

      {/* Activity log */}
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", maxWidth: 620, marginBottom: 10 }}>
        <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>Recent mail activity</h3>
        <span style={{ fontSize: 12, color: "#94A3B8" }}>
          {stats.total} scanned · {stats.ingested} processed · {stats.skipped} skipped
        </span>
      </div>

      {activity.length === 0 ? (
        <Panel style={{ padding: 24, maxWidth: 620, textAlign: "center", color: "#94A3B8", fontSize: 13 }}>
          No mail scanned yet. Once a mailbox is connected, every message it reads — and whether it was
          processed or skipped — appears here.
        </Panel>
      ) : (
        <Panel style={{ padding: 0, maxWidth: 620, overflow: "hidden" }}>
          {activity.map((e, i) => (
            <div key={e.id} style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "11px 16px", borderTop: i === 0 ? "none" : "1px solid #EEF1F6" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: "#0F172A", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {e.subject || "(no subject)"}
                </div>
                <div style={{ fontSize: 12, color: "#94A3B8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {e.from || "unknown sender"}{e.reason ? ` — ${e.reason}` : ""}
                </div>
              </div>
              <DecisionBadge decision={e.decision} />
            </div>
          ))}
        </Panel>
      )}
      {!isOwner && <p style={{ ...sub, marginTop: 14 }}>Only the owner can connect a mailbox.</p>}
    </>
  );
}

function DecisionBadge({ decision }: { decision: string }) {
  if (decision === "ingested") return <span style={badge("#16A34A", "#DCFCE7")}>Processed</span>;
  if (decision === "error") return <span style={badge("#DC2626", "#FEE2E2")}>Error</span>;
  return <span style={badge("#64748B", "#F1F5F9")}>Skipped</span>;
}

function badge(color: string, bg: string): React.CSSProperties {
  return { fontSize: 11, fontWeight: 600, color, background: bg, borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap" };
}

function SaveButton({ pending, ok }: { pending: boolean; ok?: boolean }) {
  return (
    <Button size="sm" disabled={pending}>
      {pending ? <Loader2 className="animate-spin" size={15} /> : ok ? <Check size={15} /> : null}
      {ok ? "Saved" : "Save"}
    </Button>
  );
}

const h2: React.CSSProperties = { fontSize: 22, fontWeight: 700, margin: 0, marginBottom: 6 };
const sub: React.CSSProperties = { fontSize: 13, color: "#64748B", marginTop: 0, marginBottom: 18 };
const label: React.CSSProperties = { display: "block", fontSize: 12, fontWeight: 600, color: "#64748B", margin: "12px 0 6px" };
const input: React.CSSProperties = { width: "100%", padding: "9px 11px", border: "1px solid #E2E8F0", borderRadius: 8, fontSize: 14, color: "#0F172A", boxSizing: "border-box" };
const err: React.CSSProperties = { fontSize: 13, color: "#DC2626", marginTop: 12, marginBottom: 0 };
