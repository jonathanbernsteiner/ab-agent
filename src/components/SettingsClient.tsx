"use client";

import { useEffect, useState } from "react";
import { Loader2, Check, Copy } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";

interface DeadlinesResponse {
  overdue_days: number;
  level2_days: number;
  intakeEmail: string;
}

export default function SettingsClient() {
  const [data, setData] = useState<DeadlinesResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/settings/deadlines").then((r) => r.json()).then(setData).catch(() => {});
  }, []);

  async function save() {
    if (!data) return;
    setSaving(true);
    setSaved(false);
    try {
      await fetch("/api/settings/deadlines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overdue_days: data.overdue_days, level2_days: data.level2_days }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ padding: 32, maxWidth: 620 }}>
      <h2 style={{ fontSize: 22, fontWeight: 700, margin: 0, marginBottom: 20 }}>Settings</h2>

      {!data ? (
        <Loader2 className="animate-spin" style={{ color: "var(--primary)" }} />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Deadlines */}
          <Panel style={{ padding: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0, marginBottom: 4 }}>Deadlines</h3>
            <p style={{ fontSize: 13, color: "#64748B", marginTop: 0, marginBottom: 16 }}>
              When a purchase order gets no confirmation, how long to wait before it becomes overdue.
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
              <span style={{ fontSize: 14 }}>Overdue after</span>
              <input type="number" min={0} value={data.overdue_days} onChange={(e) => setData({ ...data, overdue_days: Number(e.target.value) })} style={numInput} />
              <span style={{ fontSize: 14, color: "#64748B" }}>business days</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 14 }}>Second reminder after another</span>
              <input type="number" min={0} value={data.level2_days} onChange={(e) => setData({ ...data, level2_days: Number(e.target.value) })} style={numInput} />
              <span style={{ fontSize: 14, color: "#64748B" }}>business days</span>
            </div>
            <div style={{ marginTop: 16 }}>
              <Button size="sm" onClick={save} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : saved ? <Check /> : null}
                {saved ? "Saved" : "Save"}
              </Button>
            </div>
          </Panel>

          {/* Intake */}
          <Panel style={{ padding: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0, marginBottom: 4 }}>Intake</h3>
            <p style={{ fontSize: 13, color: "#64748B", marginTop: 0, marginBottom: 14 }}>
              Suppliers forward order confirmations to this address; they appear in the Inbox automatically.
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <code style={{ flex: 1, padding: "9px 12px", background: "#F1F5F9", borderRadius: 8, fontSize: 13.5, color: "#0F172A" }}>{data.intakeEmail}</code>
              <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(data.intakeEmail); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
                {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}

const numInput: React.CSSProperties = { width: 64, padding: "7px 10px", border: "1px solid #E2E8F0", borderRadius: 8, fontSize: 14, textAlign: "center" };
