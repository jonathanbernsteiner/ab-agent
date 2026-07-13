"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Upload } from "lucide-react";
import { StatusPill } from "@/components/ui/panel";
import Drawer, { type DrawerEntry } from "@/components/Drawer";
import { formatEn } from "@/lib/dates";
import type { MatchingData, MatchTab, MatchQueue, PoCard } from "@/lib/views";

const TABS: { key: MatchTab; label: string }[] = [
  { key: "inbox", label: "Inbox" },
  { key: "orders", label: "All POs" },
];

// Inbox groups, in work order: decide first (blocks the export), then chase,
// then check.
const QUEUES: { key: MatchQueue; title: string; hint: string }[] = [
  { key: "decide", title: "Decide", hint: "deviation — accept or push back" },
  { key: "chase", title: "Chase", hint: "no confirmation — remind the supplier" },
  { key: "check", title: "Check", hint: "changed in SAP or stuck waiting for import" },
];

// Status filter on All POs. "done" is a group (confirmed + exported + closed) so
// the old Done tab's deep links keep working.
const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "All statuses" },
  { value: "awaiting", label: "Awaiting" },
  { value: "overdue", label: "Overdue" },
  { value: "to_review", label: "To review" },
  { value: "waiting_import", label: "Waiting for import" },
  { value: "externally_changed", label: "Changed in SAP" },
  { value: "confirmed", label: "Confirmed" },
  { value: "exported", label: "Exported" },
  { value: "archived", label: "Closed" },
  { value: "done", label: "Done (confirmed + exported + closed)" },
];

const PAGE = 50;

function matchesStatus(card: PoCard, status: string): boolean {
  if (!status) return true;
  if (status === "done") {
    return card.status === "confirmed" || card.status === "exported" || card.status === "archived";
  }
  return card.status === status;
}

export default function MatchingClient({
  data,
  initialTab = "inbox",
  initialStatus = "",
}: {
  data: MatchingData;
  initialTab?: MatchTab;
  initialStatus?: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<MatchTab>(initialTab);
  const [queue, setQueue] = useState<MatchQueue | "all">("all");
  const [q, setQ] = useState("");
  const [supplier, setSupplier] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [shown, setShown] = useState(PAGE);
  const [entry, setEntry] = useState<DrawerEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const suppliers = useMemo(
    () => Array.from(new Set(data.cards.map((c) => c.supplier).filter(Boolean))) as string[],
    [data.cards],
  );

  // All POs: every card through search + supplier + status.
  const orderCards = data.cards.filter((c) => {
    if (supplier && c.supplier !== supplier) return false;
    if (!matchesStatus(c, status)) return false;
    if (q) {
      const hay = `${c.poNumber} ${c.abNumber ?? ""} ${c.supplier ?? ""}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });
  const visibleOrders = orderCards.slice(0, shown);

  function refresh() {
    router.refresh();
  }

  function open(card: PoCard) {
    // waiting_import cards have no spine lines yet — open the AB document.
    if (card.status === "waiting_import" && card.abId) setEntry({ type: "ab", id: card.abId });
    else setEntry({ type: "po", id: card.poNumber });
  }

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setNote(null);
    try {
      const form = new FormData();
      for (const f of Array.from(files)) form.append("file", f);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setNote(json?.error ?? "Upload failed.");
      } else {
        const msgs = (json?.results ?? []).map((r: { message?: string; error?: string }) => r.error ?? r.message).filter(Boolean);
        setNote(msgs[0] ?? "Processed.");
      }
    } catch {
      setNote("Upload failed.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
      refresh();
    }
  }

  return (
    <div style={{ padding: 32, maxWidth: 1180 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 18 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Matching</h2>
          <p style={{ color: "#64748B", fontSize: 14, marginTop: 4 }}>
            Every PO and its confirmation in one place.
            {data.digestCount > 0 && <> {data.digestCount} auto-confirmed today.</>}
          </p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
          <label
            style={{
              display: "inline-flex", alignItems: "center", gap: 8, cursor: busy ? "default" : "pointer",
              border: "1px solid #E2E8F0", background: "#fff", borderRadius: 8, padding: "8px 12px",
              fontSize: 13.5, fontWeight: 600, color: "#0F172A", opacity: busy ? 0.6 : 1,
            }}
          >
            <Upload size={15} style={{ color: "var(--primary)" }} />
            {busy ? "Uploading…" : "Upload confirmation"}
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf"
              multiple
              disabled={busy}
              onChange={(e) => upload(e.target.files)}
              style={{ display: "none" }}
            />
          </label>
          {note && <span style={{ fontSize: 12, color: "#64748B", maxWidth: 320, textAlign: "right" }}>{note}</span>}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 4, borderBottom: "1px solid #E2E8F0" }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              padding: "10px 14px", background: "transparent", border: "none", cursor: "pointer",
              fontSize: 14, fontWeight: tab === t.key ? 700 : 500,
              color: tab === t.key ? "#0F172A" : "#64748B",
              borderBottom: tab === t.key ? "2px solid var(--primary)" : "2px solid transparent",
              marginBottom: -1,
            }}
          >
            {t.label} <span style={{ color: "#94A3B8" }}>{t.key === "inbox" ? data.counts.inbox : data.counts.all}</span>
          </button>
        ))}
      </div>

      {tab === "inbox" ? (
        <div style={{ marginTop: 14 }}>
          {/* Queue filter pills: All + non-empty queues, in work order. */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[{ key: "all" as MatchQueue | "all", title: "All", hint: null as string | null, count: data.counts.inbox }]
              .concat(
                QUEUES.map((qd) => ({
                  key: qd.key as MatchQueue | "all",
                  title: qd.title,
                  hint: qd.hint as string | null,
                  count: data.cards.filter((c) => c.queue === qd.key).length,
                })).filter((qd) => qd.count > 0),
              )
              .map((qd) => {
                const active = queue === qd.key;
                return (
                  <button
                    key={qd.key}
                    onClick={() => setQueue(qd.key)}
                    style={{
                      display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer",
                      border: active ? "1px solid var(--primary)" : "1px solid #E2E8F0",
                      background: active ? "#EEEDFF" : "#fff",
                      color: active ? "var(--primary)" : "#334155",
                      borderRadius: 999, padding: "6px 14px", fontSize: 13, fontWeight: 600,
                    }}
                  >
                    {qd.title}
                    <span style={{ fontWeight: 500, color: active ? "var(--primary)" : "#94A3B8" }}>{qd.count}</span>
                  </button>
                );
              })}
          </div>

          {(() => {
            const activeQueue = QUEUES.find((qd) => qd.key === queue);
            const queueRank = (c: PoCard) => QUEUES.findIndex((qd) => qd.key === c.queue);
            const cards = data.cards
              .filter((c) => (queue === "all" ? c.queue !== null : c.queue === queue))
              .sort((a, b) => queueRank(a) - queueRank(b));
            return (
              <>
                {activeQueue && cards.length > 0 && (
                  <div style={{ marginTop: 14, fontSize: 13, color: "#64748B" }}>{activeQueue.hint}</div>
                )}
                <CardTable cards={cards} onOpen={open} style={{ marginTop: activeQueue ? 6 : 14 }} />
                {cards.length === 0 && (
                  <div style={{ padding: 48, textAlign: "center", color: "#94A3B8", fontSize: 14 }}>
                    {data.counts.inbox === 0 ? "All clear — nothing needs you." : "Nothing in this queue."}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      ) : (
        <>
          {/* Toolbar (All POs only — the Inbox is short by definition) */}
          <div style={{ display: "flex", gap: 10, margin: "14px 0", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #E2E8F0", borderRadius: 8, padding: "6px 10px", background: "#fff", flex: 1, minWidth: 220 }}>
              <Search size={14} style={{ color: "#94A3B8" }} />
              <input
                value={q}
                onChange={(e) => { setQ(e.target.value); setShown(PAGE); }}
                placeholder="Search PO, confirmation, supplier…"
                style={{ border: "none", outline: "none", fontSize: 13.5, flex: 1, background: "transparent" }}
              />
            </div>
            <select value={status} onChange={(e) => { setStatus(e.target.value); setShown(PAGE); }} style={select}>
              {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select value={supplier} onChange={(e) => { setSupplier(e.target.value); setShown(PAGE); }} style={select}>
              <option value="">All suppliers</option>
              {suppliers.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <CardTable cards={visibleOrders} onOpen={open} />
          {orderCards.length === 0 && (
            <div style={{ padding: 48, textAlign: "center", color: "#94A3B8", fontSize: 14 }}>No POs.</div>
          )}
          {orderCards.length > shown && (
            <div style={{ textAlign: "center", marginTop: 14 }}>
              <button
                onClick={() => setShown((n) => n + PAGE)}
                style={{ border: "1px solid #E2E8F0", background: "#fff", borderRadius: 8, padding: "8px 16px", fontSize: 13.5, fontWeight: 600, color: "#0F172A", cursor: "pointer" }}
              >
                Show more ({orderCards.length - shown} remaining)
              </button>
            </div>
          )}
        </>
      )}

      <Drawer entry={entry} onClose={() => setEntry(null)} onChanged={refresh} onNavigate={(e) => setEntry(e)} />
    </div>
  );
}

// One row per PO. Line detail (parts, quantities, prices) lives in the drawer.
function CardTable({
  cards,
  onOpen,
  style,
}: {
  cards: PoCard[];
  onOpen: (c: PoCard) => void;
  style?: React.CSSProperties;
}) {
  if (cards.length === 0) return null;
  return (
    <div style={{ overflowX: "auto", ...style }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
        <thead>
          <tr style={{ textAlign: "left", color: "#94A3B8", fontSize: 12 }}>
            <th style={th}>PO</th>
            <th style={th}>Supplier</th>
            <th style={{ ...th, textAlign: "right" }}>Lines</th>
            <th style={th}>Requested</th>
            <th style={th}>Confirmed</th>
            <th style={th}>Status</th>
            <th style={th}>Key findings</th>
          </tr>
        </thead>
        <tbody>
          {cards.map((c) => {
            const alert = c.queue !== null;
            return (
              <tr
                key={`${c.poNumber}-${c.abId ?? "po"}`}
                onClick={() => onOpen(c)}
                style={{ borderTop: "1px solid #EEF1F6", cursor: "pointer" }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#F8FAFC")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <td style={{ ...td, fontWeight: 600 }}>
                  {c.poNumber}
                  {c.abNumber && <span style={{ color: "#94A3B8", fontWeight: 400 }}> · {c.abNumber}</span>}
                </td>
                <td style={td}>{c.supplier ?? "—"}</td>
                <td style={{ ...td, textAlign: "right" }}>
                  {c.lineCount > 0
                    ? c.deviatingCount > 0
                      ? `${c.deviatingCount} / ${c.lineCount}`
                      : c.lineCount
                    : "—"}
                </td>
                <td style={td}>{formatEn(c.requestedDate)}</td>
                <td style={td}>{formatEn(c.confirmedDate)}</td>
                <td style={td}><StatusPill status={c.status} /></td>
                <td style={{ ...td, color: alert ? "#0F172A" : "#64748B" }}>{c.keyFindings}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const th: React.CSSProperties = { padding: "8px 10px", fontWeight: 600 };
const td: React.CSSProperties = { padding: "12px 10px", verticalAlign: "middle" };
const select: React.CSSProperties = { border: "1px solid #E2E8F0", borderRadius: 8, padding: "7px 10px", fontSize: 13.5, background: "#fff", color: "#0F172A" };
