"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { StatusPill } from "@/components/ui/panel";
import Drawer, { type DrawerEntry } from "@/components/Drawer";
import { formatEn } from "@/lib/dates";
import type { PoLineItemRow } from "@/lib/views";

const STATUSES = ["open", "awaiting confirmation", "confirmed", "deviation", "overdue"];

export default function PoTableClient({ rows }: { rows: PoLineItemRow[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [supplier, setSupplier] = useState("");
  const [entry, setEntry] = useState<DrawerEntry | null>(null);

  const suppliers = useMemo(
    () => Array.from(new Set(rows.map((r) => r.supplier).filter(Boolean))) as string[],
    [rows],
  );

  const filtered = rows.filter((r) => {
    if (status && r.status !== status) return false;
    if (supplier && r.supplier !== supplier) return false;
    if (q) {
      const hay = `${r.poNumber} ${r.article ?? ""} ${r.supplier ?? ""}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div style={{ padding: 32, maxWidth: 1120 }}>
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Purchase Orders</h2>
        <p style={{ color: "#64748B", fontSize: 14, marginTop: 4 }}>One row per PO line item — always the post-import truth.</p>
      </div>

      {/* Toolbar */}
      <div style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #E2E8F0", borderRadius: 8, padding: "6px 10px", background: "#fff", flex: 1, minWidth: 200 }}>
          <Search size={14} style={{ color: "#94A3B8" }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search PO, part, supplier…" style={{ border: "none", outline: "none", fontSize: 13.5, flex: 1, background: "transparent" }} />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={select}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
        <select value={supplier} onChange={(e) => setSupplier(e.target.value)} style={select}>
          <option value="">All suppliers</option>
          {suppliers.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "#94A3B8", fontSize: 12 }}>
              <th style={th}>PO</th><th style={th}>Item</th><th style={th}>Supplier</th>
              <th style={th}>Part</th><th style={{ ...th, textAlign: "right" }}>Qty</th>
              <th style={th}>Requested</th><th style={th}>Confirmed</th><th style={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr
                key={`${r.poNumber}-${r.position}`}
                onClick={() => setEntry({ type: "po", id: r.poNumber })}
                style={{ borderTop: "1px solid #EEF1F6", cursor: "pointer" }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#F8FAFC")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <td style={{ ...td, fontWeight: 600 }}>{r.poNumber}</td>
                <td style={td}>{r.position}</td>
                <td style={td}>{r.supplier ?? "—"}</td>
                <td style={td}>{r.article ?? "—"}</td>
                <td style={{ ...td, textAlign: "right" }}>{r.orderedQty ?? "—"}</td>
                <td style={td}>{formatEn(r.requestedDate)}</td>
                <td style={td}>{formatEn(r.confirmedDate)}</td>
                <td style={td}><StatusPill status={r.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div style={{ padding: 48, textAlign: "center", color: "#94A3B8", fontSize: 14 }}>No line items.</div>
        )}
      </div>

      <Drawer entry={entry} onClose={() => setEntry(null)} onChanged={() => router.refresh()} onNavigate={(e) => setEntry(e)} />
    </div>
  );
}

function label(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const th: React.CSSProperties = { padding: "8px 10px", fontWeight: 600 };
const td: React.CSSProperties = { padding: "11px 10px" };
const select: React.CSSProperties = { border: "1px solid #E2E8F0", borderRadius: 8, padding: "7px 10px", fontSize: 13.5, background: "#fff", color: "#0F172A" };
