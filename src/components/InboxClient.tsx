"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { UploadCloud, Copy, Check, ChevronDown, Loader2, Play } from "lucide-react";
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

interface Sample { doc: string; filename: string; title: string; supplier: string; poNumber: string | null; isAb: boolean }

export default function InboxClient({ data, intakeEmail }: { data: InboxData; intakeEmail: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<InboxTab>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [entry, setEntry] = useState<DrawerEntry | null>(null);
  const [processing, setProcessing] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const rows = data.rows.filter((r) => r.tabs.includes(tab));

  function refresh() {
    setSelected(new Set());
    router.refresh();
  }

  async function upload(files: File[]) {
    if (files.length === 0) return;
    setProcessing(files.map((f) => f.name));
    setBusy(true);
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append("file", f));
      await fetch("/api/upload", { method: "POST", body: fd });
    } finally {
      setBusy(false);
      setProcessing([]);
      router.refresh();
    }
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
      <DropZoneStrip intakeEmail={intakeEmail} onFiles={upload} busy={busy} />
      <SamplesRow onProcess={upload} />
      <DigestStrip data={data} onOpen={(id) => setEntry({ type: "ab", id })} />

      {/* Tabs */}
      <div style={{ display: "flex", gap: 4, borderBottom: "1px solid #E2E8F0", marginTop: 18 }}>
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
            {processing.map((name) => (
              <tr key={`p-${name}`} style={{ borderTop: "1px solid #EEF1F6" }}>
                <td style={td}></td>
                <td style={td}>{name}</td>
                <td style={td}>—</td>
                <td style={td}><ProcessingLabel /></td>
                <td style={td} colSpan={2}></td>
              </tr>
            ))}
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
        {rows.length === 0 && processing.length === 0 && (
          <div style={{ padding: 48, textAlign: "center", color: "#94A3B8", fontSize: 14 }}>
            All clear — no open decisions.
          </div>
        )}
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

function DropZoneStrip({ intakeEmail, onFiles, busy }: { intakeEmail: string; onFiles: (f: File[]) => void; busy: boolean }) {
  const [drag, setDrag] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles(Array.from(e.dataTransfer.files)); }}
      style={{
        display: "flex", alignItems: "center", gap: 12,
        padding: drag ? "26px 16px" : "12px 16px",
        border: `2px dashed ${drag ? "var(--primary)" : "#CBD5E1"}`,
        background: drag ? "var(--accent)" : "#FFFFFF",
        borderRadius: 12, transition: "all .15s", fontSize: 13.5,
      }}
    >
      {busy ? <Loader2 className="animate-spin" size={18} style={{ color: "var(--primary)" }} /> : <UploadCloud size={18} style={{ color: "var(--primary)" }} />}
      <span style={{ color: "#334155" }}>
        Drop order confirmation here · or email to{" "}
        <strong>{intakeEmail}</strong>
      </span>
      <input ref={inputRef} type="file" accept=".pdf,application/pdf" multiple style={{ display: "none" }} onChange={(e) => onFiles(Array.from(e.target.files ?? []))} />
      <button onClick={() => inputRef.current?.click()} style={{ ...ghostBtn }}>browse</button>
      <button
        onClick={() => { navigator.clipboard.writeText(intakeEmail); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
        style={{ marginLeft: "auto", ...ghostBtn, display: "inline-flex", alignItems: "center", gap: 5 }}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy address"}
      </button>
    </div>
  );
}

function SamplesRow({ onProcess }: { onProcess: (f: File[]) => void }) {
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  useEffect(() => { fetch("/api/samples").then((r) => r.json()).then((d) => setSamples(d.documents)).catch(() => {}); }, []);
  if (!samples) return null;
  async function run(s: Sample) {
    setLoading(s.doc);
    try {
      const res = await fetch(`/api/samples?doc=${s.doc}`);
      const blob = await res.blob();
      onProcess([new File([blob], s.filename, { type: "application/pdf" })]);
    } finally { setLoading(null); }
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, fontSize: 12.5, color: "#94A3B8", flexWrap: "wrap" }}>
      <span>New here? Try a sample:</span>
      {samples.map((s) => (
        <button key={s.doc} onClick={() => run(s)} disabled={loading !== null} style={{ ...ghostBtn, display: "inline-flex", alignItems: "center", gap: 4 }}>
          {loading === s.doc ? <Loader2 className="animate-spin" size={12} /> : <Play size={12} />} {s.supplier}
        </button>
      ))}
      <a href="/api/samples?doc=po" download style={{ ...ghostBtn, textDecoration: "none" }}>Sample SAP list ↓</a>
    </div>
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

function ProcessingLabel() {
  const stages = ["Reading", "Extracting", "Matching"];
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % stages.length), 900);
    return () => clearInterval(t);
  }, [stages.length]);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--primary)", fontSize: 12.5 }}>
      <Loader2 className="animate-spin" size={13} /> {stages[i]}…
    </span>
  );
}

const th: React.CSSProperties = { padding: "8px 10px", fontWeight: 600 };
const td: React.CSSProperties = { padding: "12px 10px", verticalAlign: "middle" };
const ghostBtn: React.CSSProperties = { background: "transparent", border: "none", cursor: "pointer", color: "var(--primary)", fontSize: 12.5, padding: 0, textDecoration: "underline" };
