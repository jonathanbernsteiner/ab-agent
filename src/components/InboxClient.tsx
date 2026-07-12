"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { Panel, StatusPill } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import Drawer, { type DrawerEntry } from "@/components/Drawer";
import { formatEn } from "@/lib/dates";
import type { InboxData, InboxTab } from "@/lib/views";

const TABS: { key: InboxTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "deviations", label: "Deviations" },
  { key: "overdue", label: "Overdue" },
  { key: "done", label: "Done" },
];

interface ActivityRow { at: string; kind: string; label: string }

export default function InboxClient({
  data,
  activity,
  initialTab = "all",
}: {
  data: InboxData;
  intakeEmail: string;
  activity: ActivityRow[];
  initialTab?: InboxTab;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<InboxTab>(initialTab);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [entry, setEntry] = useState<DrawerEntry | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = data.rows.filter((r) => r.tabs.includes(tab));

  function refresh() {
    setSelected(new Set());
    router.refresh();
  }

  const selectedRows = rows.filter((r) => selected.has(r.id));
  const allAccept = selectedRows.length > 1 && selectedRows.every((r) => r.bulk === "accept");
  const allOverdue = selectedRows.length > 1 && selectedRows.every((r) => r.bulk === "snooze_resolve");

  async function bulkAccept() {
    setBusy(true);
    try {
      for (const r of selectedRows) {
        await fetch("/api/decisions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ abId: r.entryId, kind: "accept_all" }) });
      }
    } finally {
      setBusy(false);
      refresh();
    }
  }
  async function bulkChaser(action: "snooze" | "resolve") {
    setBusy(true);
    try {
      for (const r of selectedRows) {
        await fetch("/api/chasers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ poNumber: r.poNumber, action, days: 2 }) });
      }
    } finally {
      setBusy(false);
      refresh();
    }
  }

  return (
    <div style={{ padding: 32, maxWidth: 1080 }}>
      <DigestStrip data={data} onOpen={(id) => setEntry({ type: "ab", id })} />

      <div style={{ display: "flex", gap: 18, alignItems: "flex-start", flexWrap: "wrap", marginTop: 18 }}>
        <div style={{ flex: "1 1 560px", minWidth: 0 }}>
          {/* Tabs */}
          <div style={{ display: "flex", gap: 4, borderBottom: "1px solid #E2E8F0" }}>
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => { setSelected(new Set()); setTab(t.key); }}
                style={{
                  padding: "10px 14px", background: "transparent", border: "none", cursor: "pointer",
                  fontSize: 14, fontWeight: tab === t.key ? 700 : 500,
                  color: tab === t.key ? "#0F172A" : "#64748B",
                  borderBottom: tab === t.key ? "2px solid var(--primary)" : "2px solid transparent",
                  marginBottom: -1,
                }}
              >
                {t.label} <span style={{ color: "#94A3B8" }}>{data.counts[t.key]}</span>
              </button>
            ))}
          </div>

          {/* Bulk bar */}
          {selectedRows.length > 1 && (allAccept || allOverdue) && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: "var(--accent)", borderRadius: 8, marginTop: 12 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{selectedRows.length} selected</span>
              {allAccept && <Button size="sm" onClick={bulkAccept} disabled={busy}><Check /> Accept</Button>}
              {allOverdue && <>
                <Button size="sm" variant="outline" onClick={() => bulkChaser("snooze")} disabled={busy}>Snooze 2 days</Button>
                <Button size="sm" variant="ghost" onClick={() => bulkChaser("resolve")} disabled={busy}>Resolve</Button>
              </>}
            </div>
          )}

          {/* Table */}
          <div style={{ marginTop: 14, overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "#94A3B8", fontSize: 12 }}>
                  <th style={{ ...th, width: 30 }}></th>
                  <th style={th}>AB / PO</th>
                  <th style={th}>Supplier</th>
                  <th style={th}>Status</th>
                  <th style={th}>Key findings</th>
                  <th style={{ ...th, textAlign: "right" }}>Age</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setEntry({ type: r.entryType, id: r.entryId })}
                    style={{ borderTop: "1px solid #EEF1F6", cursor: "pointer" }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "#F8FAFC")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <td style={td} onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected.has(r.id)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.target.checked) next.add(r.id); else next.delete(r.id);
                          setSelected(next);
                        }}
                      />
                    </td>
                    <td style={{ ...td, fontWeight: 600 }}>{r.abNumber ?? r.poNumber ?? "—"}{r.poNumber && r.abNumber ? <span style={{ color: "#94A3B8", fontWeight: 400 }}> · PO {r.poNumber}</span> : null}</td>
                    <td style={td}>{r.supplier ?? "—"}</td>
                    <td style={td}><StatusPill status={r.status} /></td>
                    <td style={{ ...td, color: r.status === "deviation" || r.status === "overdue" ? "#0F172A" : "#64748B" }}>{r.keyFindings}</td>
                    <td style={{ ...td, textAlign: "right", color: "#94A3B8" }}>{r.ageDays}d</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <div style={{ padding: 48, textAlign: "center", color: "#94A3B8", fontSize: 14 }}>
                All clear — no open decisions.
              </div>
            )}
          </div>
        </div>

        {/* Recent activity */}
        <div style={{ flex: "0 1 300px", minWidth: 260 }}>
          <RecentActivity activity={activity} />
        </div>
      </div>

      <Drawer
        entry={entry}
        onClose={() => setEntry(null)}
        onChanged={refresh}
        onNavigate={(e) => setEntry(e)}
      />
    </div>
  );
}

const ACTIVITY_DOTS: Record<string, string> = {
  received: "#3D38FF",
  decision: "#16A34A",
  chaser: "#F59E0B",
  import: "#64748B",
  export: "#0EA5E9",
};

function RecentActivity({ activity }: { activity: ActivityRow[] }) {
  return (
    <Panel style={{ padding: 20 }}>
      <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0, marginBottom: 12, color: "#0F172A" }}>Recent activity</h3>
      {activity.length === 0 ? (
        <div style={{ fontSize: 13, color: "#94A3B8" }}>No activity yet.</div>
      ) : (
        <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 12 }}>
          {activity.map((a, i) => (
            <li key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <span style={{ width: 7, height: 7, borderRadius: 999, marginTop: 5, flexShrink: 0, backgroundColor: ACTIVITY_DOTS[a.kind] ?? "#94A3B8" }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, color: "#334155", lineHeight: 1.35 }}>{a.label}</div>
                <div style={{ fontSize: 11.5, color: "#94A3B8", marginTop: 2 }}>{new Date(a.at).toLocaleDateString()}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function DigestStrip({ data, onOpen }: { data: InboxData; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: 10 }}>
      <button onClick={() => setOpen((o) => !o)} style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "transparent", border: "none", cursor: "pointer", fontSize: 13.5, color: "#334155", padding: "6px 0" }}>
        <ChevronDown size={15} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .15s", color: "#94A3B8" }} />
        Processed automatically today: <strong>{data.digestCount}</strong>{" "}
        <Check size={14} style={{ color: "var(--ok)" }} />
      </button>
      {open && data.digest.length > 0 && (
        <Panel style={{ padding: 0, overflow: "hidden", marginTop: 4 }}>
          {data.digest.map((d, i) => (
            <button key={d.abId} onClick={() => onOpen(d.abId)} style={{ display: "flex", width: "100%", textAlign: "left", justifyContent: "space-between", gap: 12, padding: "10px 16px", borderTop: i === 0 ? "none" : "1px solid #EEF1F6", background: "transparent", border: "none", cursor: "pointer", fontSize: 13 }}>
              <span>{d.supplier ?? "—"} · PO {d.poNumber}</span>
              <span style={{ color: "#64748B" }}>{d.confirmedDates.map((x) => formatEn(x)).join(", ")}</span>
            </button>
          ))}
        </Panel>
      )}
    </div>
  );
}

const th: React.CSSProperties = { padding: "8px 10px", fontWeight: 600 };
const td: React.CSSProperties = { padding: "12px 10px", verticalAlign: "middle" };
