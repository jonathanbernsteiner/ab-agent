"use client";

import { useCallback, useEffect, useState } from "react";
import {
  X, Check, Copy, ArrowUpRight, Mail, AlarmClock, CheckCheck,
  ExternalLink, ChevronDown, Loader2, FileText, Package,
} from "lucide-react";
import { StatusPill } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { buildPushback } from "@/lib/chaser";
import { formatEn } from "@/lib/dates";
import type { DrawerData } from "@/lib/views";

export type DrawerEntry = { type: "ab"; id: string } | { type: "po"; id: string };

export default function Drawer({
  entry,
  onClose,
  onChanged,
  onNavigate,
}: {
  entry: DrawerEntry | null;
  onClose: () => void;
  onChanged: () => void;
  onNavigate: (e: DrawerEntry) => void;
}) {
  const [data, setData] = useState<DrawerData | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!entry) return;
    setLoading(true);
    try {
      const q = entry.type === "ab" ? `ab=${entry.id}` : `po=${encodeURIComponent(entry.id)}`;
      const res = await fetch(`/api/drawer?${q}`);
      setData(res.ok ? await res.json() : null);
    } finally {
      setLoading(false);
    }
  }, [entry]);

  useEffect(() => {
    // Fetch drawer data whenever the selected entry changes (external sync).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (entry) load();
    else setData(null);
  }, [entry, load]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (entry) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entry, onClose]);

  if (!entry) return null;

  async function refresh() {
    await load();
    onChanged();
  }

  return (
    <>
      <div
        onClick={onClose}
        style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.35)", zIndex: 60 }}
      />
      <aside
        style={{
          position: "fixed", top: 0, right: 0, bottom: 0, width: "min(560px, 94vw)",
          background: "#FFFFFF", zIndex: 61, boxShadow: "-8px 0 24px rgba(0,0,0,0.12)",
          display: "flex", flexDirection: "column",
        }}
      >
        {loading && !data ? (
          <div style={{ padding: 40, textAlign: "center" }}>
            <Loader2 className="animate-spin" style={{ color: "var(--primary)", margin: "0 auto" }} />
          </div>
        ) : data ? (
          <DrawerBody data={data} onClose={onClose} refresh={refresh} onNavigate={onNavigate} />
        ) : (
          <div style={{ padding: 40 }}>Nicht gefunden.</div>
        )}
      </aside>
    </>
  );
}

function DrawerBody({
  data, onClose, refresh, onNavigate,
}: {
  data: DrawerData;
  onClose: () => void;
  refresh: () => Promise<void>;
  onNavigate: (e: DrawerEntry) => void;
}) {
  const [showExtraction, setShowExtraction] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const unresolved = data.lineItems.filter((l) => !l.resolved && l.bucket === "deviation");
  const requested = data.lineItems.find((l) => l.requestedDate)?.requestedDate ?? null;

  async function post(url: string, body: unknown, tag: string) {
    setBusy(tag);
    try {
      await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  async function copy(text: string, tag: string) {
    await navigator.clipboard.writeText(text);
    setCopied(tag);
    setTimeout(() => setCopied(null), 2000);
  }

  function pushbackText(): string {
    const findings = unresolved.flatMap((l) => l.findings.map((f) => f.raw));
    const d = buildPushback(
      { po_number: data.poNumber ?? "", supplier: data.supplier, requested_date: requested },
      findings,
    );
    return `Betreff: ${d.subject}\n\n${d.body}`;
  }

  return (
    <>
      {/* Header */}
      <div style={{ padding: "18px 22px", borderBottom: "1px solid #EEF1F6" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <StatusPill status={data.status} />
              <span style={{ fontSize: 16, fontWeight: 700 }}>{data.supplier ?? "Unknown supplier"}</span>
            </div>
            <div style={{ fontSize: 12.5, color: "#64748B", marginTop: 5 }}>
              {data.poNumber ? `PO ${data.poNumber}` : "No PO"}
              {data.abNumber ? ` · Confirmation ${data.abNumber}` : ""}
              {data.receivedAt ? ` · received ${formatEn(data.receivedAt.slice(0, 10), true)}` : ""}
            </div>
          </div>
          <button aria-label="Close" onClick={onClose} style={{ background: "transparent", border: "none", cursor: "pointer", color: "#64748B" }}>
            <X size={18} />
          </button>
        </div>

        {/* Cross-links */}
        <div style={{ display: "flex", gap: 16, marginTop: 10 }}>
          {data.entryType === "ab" && data.poNumber && (
            <button onClick={() => onNavigate({ type: "po", id: data.poNumber! })} style={linkBtn}>
              <Package size={13} /> belongs to PO {data.poNumber} →
            </button>
          )}
          {data.entryType === "po" && data.abId && (
            <button onClick={() => onNavigate({ type: "ab", id: data.abId! })} style={linkBtn}>
              <FileText size={13} /> view confirmation →
            </button>
          )}
          {data.originalUrl && (
            <a href={data.originalUrl} target="_blank" rel="noreferrer" style={{ ...linkBtn, textDecoration: "none" }}>
              <ExternalLink size={13} /> original document
            </a>
          )}
        </div>
      </div>

      {/* Scroll body */}
      <div style={{ flex: 1, overflow: "auto", padding: "18px 22px" }}>
        {data.context === "no_po" && (
          <div style={{ padding: 14, borderRadius: 8, background: "var(--warn-bg)", color: "#92400E", fontSize: 13.5, marginBottom: 18 }}>
            No purchase-order number matched — is this an order confirmation? The document is stored but not linked to a PO.
          </div>
        )}

        {/* Line items */}
        {data.lineItems.length > 0 && (
          <div style={{ marginBottom: 22 }}>
            <SectionTitle>Line items</SectionTitle>
            {unresolved.length > 1 && (
              <div style={{ margin: "8px 0 12px" }}>
                <Button size="sm" onClick={() => post("/api/decisions", { abId: data.abId, kind: "accept_all" }, "accept_all")} disabled={busy !== null}>
                  {busy === "accept_all" ? <Loader2 className="animate-spin" /> : <Check />} Accept all ({unresolved.length})
                </Button>
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {data.lineItems.map((l, i) => (
                <div key={i} style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>
                      Item {l.position}{l.article ? ` · ${l.article}` : ""}
                    </span>
                    <StatusPill status={l.resolved ? "confirmed" : l.bucket === "deviation" ? "deviation" : "match"} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8, marginTop: 10, fontSize: 12, color: "#334155" }}>
                    <KV k="Qty (PO / AB)" v={`${l.orderedQty ?? "–"} / ${l.extractedQty ?? "–"}`} />
                    <KV k="Price (PO / AB)" v={`${money(l.unitPrice)} / ${money(l.extractedPrice)}`} />
                    <KV k="Requested" v={formatEn(l.requestedDate)} />
                    <KV k="Confirmed" v={formatEn(l.confirmedDate)} />
                  </div>
                  {l.findings.length > 0 && (
                    <ul style={{ margin: "10px 0 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 3 }}>
                      {l.findings.map((f, j) => (
                        <li key={j} style={{ fontSize: 13, color: l.resolved ? "#64748B" : "var(--warn)" }}>• {f.label}</li>
                      ))}
                    </ul>
                  )}
                  {!l.resolved && l.bucket === "deviation" && (
                    <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                      <Button size="sm" onClick={() => post("/api/decisions", { poNumber: data.poNumber, position: l.position, abId: data.abId, kind: "accept", confirmedDate: l.confirmedDate, confirmedQty: l.extractedQty, confirmedPrice: l.extractedPrice }, `accept-${l.position}`)} disabled={busy !== null}>
                        {busy === `accept-${l.position}` ? <Loader2 className="animate-spin" /> : <Check />} Accept
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => post("/api/decisions", { poNumber: data.poNumber, position: l.position, abId: data.abId, kind: "escalate" }, `esc-${l.position}`)} disabled={busy !== null}>
                        {busy === `esc-${l.position}` ? <Loader2 className="animate-spin" /> : <ArrowUpRight />} Escalate
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {unresolved.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <Button size="sm" variant="outline" onClick={() => copy(pushbackText(), "pushback")}>
                  {copied === "pushback" ? <Check /> : <Copy />} {copied === "pushback" ? "Copied" : "Copy pushback email"}
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Overdue chaser */}
        {data.overdue && (
          <OverdueBlock data={data} post={post} copy={copy} copied={copied} busy={busy} />
        )}

        {/* Show extraction */}
        {data.extraction != null && (
          <div style={{ marginBottom: 22 }}>
            <button onClick={() => setShowExtraction((s) => !s)} style={{ ...linkBtn, fontSize: 13, fontWeight: 600, color: "#0F172A" }}>
              <ChevronDown size={14} style={{ transform: showExtraction ? "rotate(180deg)" : "none", transition: "transform .15s" }} /> Show extraction
            </button>
            {showExtraction && (
              <pre style={preStyle}>{JSON.stringify(data.extraction, null, 2)}</pre>
            )}
          </div>
        )}

        {/* Timeline */}
        <div>
          <SectionTitle>Timeline</SectionTitle>
          <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
            {data.timeline.map((t, i) => (
              <li key={i} style={{ display: "flex", gap: 10, padding: "6px 0", fontSize: 13 }}>
                <span style={{ color: "#94A3B8", minWidth: 96, fontSize: 12 }}>{formatEn(t.at.slice(0, 10), true)}</span>
                <span style={{ color: "#334155" }}>{t.label}</span>
              </li>
            ))}
            {data.timeline.length === 0 && <li style={{ fontSize: 13, color: "#94A3B8" }}>No events yet.</li>}
          </ul>
        </div>
      </div>
    </>
  );
}

function OverdueBlock({
  data, post, copy, copied, busy,
}: {
  data: DrawerData;
  post: (url: string, body: unknown, tag: string) => Promise<void>;
  copy: (text: string, tag: string) => Promise<void>;
  copied: string | null;
  busy: string | null;
}) {
  const [subject, setSubject] = useState(data.overdue!.chaser.subject);
  const [body, setBody] = useState(data.overdue!.chaser.body);
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const mailto = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <div style={{ marginBottom: 22 }}>
      <SectionTitle>
        Chaser draft {data.overdue!.level === 2 && <span style={{ color: "var(--overdue)" }}>· level 2 (with deadline)</span>}
      </SectionTitle>
      <input value={subject} onChange={(e) => setSubject(e.target.value)} style={{ ...inputStyle, marginTop: 8, fontWeight: 600 }} />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={9} style={{ ...inputStyle, marginTop: 8, resize: "vertical", fontFamily: "var(--font-jetbrains-mono), monospace", fontSize: 12.5 }} />
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", position: "relative" }}>
        <Button size="sm" onClick={() => copy(`Betreff: ${subject}\n\n${body}`, "chaser")}>
          {copied === "chaser" ? <Check /> : <Copy />} {copied === "chaser" ? "Copied" : "Copy email"}
        </Button>
        <Button size="sm" variant="outline" asChild><a href={mailto}><Mail /> Open in mail client</a></Button>
        <div style={{ position: "relative" }}>
          <Button size="sm" variant="outline" onClick={() => setSnoozeOpen((s) => !s)} disabled={busy !== null}>
            <AlarmClock /> Snooze <ChevronDown size={13} />
          </Button>
          {snoozeOpen && (
            <div style={{ position: "absolute", top: "100%", left: 0, marginTop: 4, background: "#fff", border: "1px solid #E2E8F0", borderRadius: 8, boxShadow: "0 4px 16px rgba(0,0,0,0.1)", zIndex: 5, minWidth: 140 }}>
              {[1, 2, 5].map((d) => (
                <button key={d} onClick={() => { setSnoozeOpen(false); post("/api/chasers", { poNumber: data.poNumber, action: "snooze", days: d }, "snooze"); }} style={menuItem}>
                  {d} day{d > 1 ? "s" : ""}
                </button>
              ))}
              <label style={{ ...menuItem, display: "block", cursor: "default" }}>
                Custom date
                <input type="date" onChange={(e) => { if (e.target.value) { setSnoozeOpen(false); post("/api/chasers", { poNumber: data.poNumber, action: "snooze", until: e.target.value }, "snooze"); } }} style={{ ...inputStyle, marginTop: 4 }} />
              </label>
            </div>
          )}
        </div>
        <Button size="sm" variant="ghost" onClick={() => post("/api/chasers", { poNumber: data.poNumber, action: "resolve" }, "resolve")} disabled={busy !== null}>
          {busy === "resolve" ? <Loader2 className="animate-spin" /> : <CheckCheck />} Resolve
        </Button>
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 12, fontWeight: 700, color: "#94A3B8", textTransform: "uppercase", letterSpacing: 0.6 }}>{children}</div>;
}
function KV({ k, v }: { k: string; v: string }) {
  return <div><div style={{ color: "#94A3B8", fontSize: 11 }}>{k}</div><div style={{ fontWeight: 600 }}>{v}</div></div>;
}
function money(n: number | null): string {
  return n == null ? "–" : n.toFixed(2);
}

const linkBtn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 5, background: "transparent", border: "none", cursor: "pointer", color: "var(--primary)", fontSize: 12.5, padding: 0 };
const inputStyle: React.CSSProperties = { width: "100%", padding: "8px 10px", border: "1px solid #E2E8F0", borderRadius: 8, fontSize: 13.5, color: "#0F172A", background: "#FFFFFF" };
const preStyle: React.CSSProperties = { marginTop: 10, padding: 14, background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8, fontSize: 12, fontFamily: "var(--font-jetbrains-mono), monospace", whiteSpace: "pre-wrap", color: "#334155", maxHeight: 320, overflow: "auto" };
const menuItem: React.CSSProperties = { display: "block", width: "100%", textAlign: "left", padding: "8px 12px", background: "transparent", border: "none", cursor: "pointer", fontSize: 13, color: "#334155" };
