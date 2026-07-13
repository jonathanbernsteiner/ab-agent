"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Upload, FileWarning } from "lucide-react";
import { StatusPill } from "@/components/ui/panel";
import Drawer, { type DrawerEntry } from "@/components/Drawer";
import { formatEn } from "@/lib/dates";
import type { MatchingData, MatchTab } from "@/lib/views";

const TABS: { key: MatchTab; label: string }[] = [
  { key: "inbox", label: "Inbox" },
  { key: "all", label: "All orders" },
  { key: "done", label: "Done" },
];

export default function MatchingClient({
  data,
  initialTab = "inbox",
}: {
  data: MatchingData;
  initialTab?: MatchTab;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<MatchTab>(initialTab);
  const [q, setQ] = useState("");
  const [supplier, setSupplier] = useState("");
  const [entry, setEntry] = useState<DrawerEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const suppliers = useMemo(
    () => Array.from(new Set(data.rows.map((r) => r.supplier).filter(Boolean))) as string[],
    [data.rows],
  );

  const rows = data.rows.filter((r) => {
    if (!r.tabs.includes(tab)) return false;
    if (supplier && r.supplier !== supplier) return false;
    if (q) {
      const hay = `${r.poNumber} ${r.article ?? ""} ${r.supplier ?? ""}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  function refresh() {
    router.refresh();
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
            Every PO line and its confirmation in one place.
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
            {t.label} <span style={{ color: "#94A3B8" }}>{data.counts[t.key]}</span>
          </button>
        ))}
      </div>

      {/* Unmatched documents — an AB whose PO isn't in SAP yet. Auto-rematches on
          the next import; shown so it isn't invisible in the meantime. */}
      {tab === "inbox" && data.unmatchedDocs.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#94A3B8", marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
            <FileWarning size={13} /> Waiting for their PO ({data.unmatchedDocs.length}) — auto-matches on next import
          </div>
          <div style={{ border: "1px solid #E2E8F0", borderRadius: 8, overflow: "hidden" }}>
            {data.unmatchedDocs.map((d) => (
              <div
                key={d.abId}
                onClick={() => setEntry({ type: "ab", id: d.abId })}
                style={{ display: "flex", gap: 12, padding: "10px 12px", borderTop: "1px solid #EEF1F6", cursor: "pointer", fontSize: 13.5 }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#F8FAFC")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <span style={{ fontWeight: 600 }}>{d.abNumber ?? "Confirmation"}</span>
                <span style={{ color: "#64748B" }}>PO {d.poNumber ?? "?"} — not in current SAP list</span>
                <span style={{ marginLeft: "auto", color: "#94A3B8" }}>{d.supplier ?? ""}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div style={{ display: "flex", gap: 10, margin: "14px 0", flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #E2E8F0", borderRadius: 8, padding: "6px 10px", background: "#fff", flex: 1, minWidth: 220 }}>
          <Search size={14} style={{ color: "#94A3B8" }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search PO, part, supplier…" style={{ border: "none", outline: "none", fontSize: 13.5, flex: 1, background: "transparent" }} />
        </div>
        <select value={supplier} onChange={(e) => setSupplier(e.target.value)} style={select}>
          <option value="">All suppliers</option>
          {suppliers.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Table */}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "#94A3B8", fontSize: 12 }}>
              <th style={th}>PO / Item</th>
              <th style={th}>Supplier</th>
              <th style={th}>Part</th>
              <th style={{ ...th, textAlign: "right" }}>Qty</th>
              <th style={th}>Requested</th>
              <th style={th}>Confirmed</th>
              <th style={th}>Status</th>
              <th style={th}>Key findings</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const alert = r.status === "to_review" || r.status === "overdue" || r.status === "externally_changed";
              const qty = r.confirmedQty != null && r.confirmedQty !== r.orderedQty
                ? `${r.confirmedQty} / ${r.orderedQty ?? "—"}`
                : (r.orderedQty ?? "—");
              return (
                <tr
                  key={`${r.poNumber}-${r.position}`}
                  onClick={() => setEntry({ type: "po", id: r.poNumber })}
                  style={{ borderTop: "1px solid #EEF1F6", cursor: "pointer" }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "#F8FAFC")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <td style={{ ...td, fontWeight: 600 }}>
                    {r.poNumber}<span style={{ color: "#94A3B8", fontWeight: 400 }}> · {r.position}</span>
                  </td>
                  <td style={td}>{r.supplier ?? "—"}</td>
                  <td style={td}>{r.article ?? "—"}</td>
                  <td style={{ ...td, textAlign: "right" }}>{qty}</td>
                  <td style={td}>{formatEn(r.requestedDate)}</td>
                  <td style={td}>{formatEn(r.confirmedDate)}</td>
                  <td style={td}><StatusPill status={r.status} /></td>
                  <td style={{ ...td, color: alert ? "#0F172A" : "#64748B" }}>{r.keyFindings}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div style={{ padding: 48, textAlign: "center", color: "#94A3B8", fontSize: 14 }}>
            {tab === "inbox" ? "All clear — nothing needs you." : "No orders."}
          </div>
        )}
      </div>

      <Drawer entry={entry} onClose={() => setEntry(null)} onChanged={refresh} onNavigate={(e) => setEntry(e)} />
    </div>
  );
}

const th: React.CSSProperties = { padding: "8px 10px", fontWeight: 600 };
const td: React.CSSProperties = { padding: "12px 10px", verticalAlign: "middle" };
const select: React.CSSProperties = { border: "1px solid #E2E8F0", borderRadius: 8, padding: "7px 10px", fontSize: 13.5, background: "#fff", color: "#0F172A" };
