"use client";

import { useActionState } from "react";
import { Loader2, Trash2, Star } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import {
  addContactAction,
  deleteContactAction,
  setDefaultContactAction,
  type ActionResult,
} from "@/lib/auth/settings-actions";

export interface ContactRow {
  id: string;
  supplier: string;
  name: string | null;
  email: string;
  isDefault: boolean;
  source: string; // 'inbound' (from their email) | 'outbound' (you wrote them) | 'manual'
}

// Human labels for how a contact entered the book.
const CONTACT_SOURCE: Record<string, string> = {
  inbound: "from their email",
  outbound: "you wrote them",
  manual: "added by hand",
};

export default function ContactsClient({ contacts }: { contacts: ContactRow[] }) {
  const [addState, addAction, adding] = useActionState<ActionResult, FormData>(addContactAction, {});
  const [, deleteAction] = useActionState<ActionResult, FormData>(deleteContactAction, {});
  const [, defaultAction] = useActionState<ActionResult, FormData>(setDefaultContactAction, {});

  // Group by supplier for display (the list arrives sorted by supplier).
  const groups: { supplier: string; rows: ContactRow[] }[] = [];
  for (const c of contacts) {
    const last = groups[groups.length - 1];
    if (last && last.supplier === c.supplier) last.rows.push(c);
    else groups.push({ supplier: c.supplier, rows: [c] });
  }

  return (
    <div style={{ padding: 32, maxWidth: 720 }}>
      <h2 style={h2}>Supplier contacts</h2>
      <p style={sub}>
        Who to email at each supplier. AB Agent learns these by itself — the sender of every incoming
        confirmation and every address you send a chaser or pushback to is saved here. The default
        (starred) address prefills the To: field of reminders.
      </p>

      {groups.length === 0 ? (
        <Panel style={{ padding: 20, maxWidth: 620, fontSize: 13.5, color: "#64748B" }}>
          No contacts yet. They appear automatically once confirmations arrive by email — or add one below.
        </Panel>
      ) : (
        <Panel style={{ padding: 0, maxWidth: 620, overflow: "hidden" }}>
          {groups.map((g) => (
            <div key={g.supplier} style={{ borderTop: "1px solid #EEF1F6" }}>
              <div style={{ padding: "10px 16px 2px", fontSize: 13, fontWeight: 700, color: "#0F172A" }}>{g.supplier}</div>
              {g.rows.map((c) => (
                <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 16px" }}>
                  <form action={defaultAction} style={{ display: "flex" }}>
                    <input type="hidden" name="id" value={c.id} />
                    <button
                      type="submit"
                      title={c.isDefault ? "Default contact" : "Make default"}
                      disabled={c.isDefault}
                      style={{ border: "none", background: "transparent", cursor: c.isDefault ? "default" : "pointer", display: "flex", color: c.isDefault ? "#F59E0B" : "#CBD5E1" }}
                    >
                      <Star size={15} fill={c.isDefault ? "#F59E0B" : "none"} />
                    </button>
                  </form>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13.5, color: "#0F172A" }}>
                      {c.name ? `${c.name} · ` : ""}
                      {c.email}
                    </div>
                    <div style={{ fontSize: 11.5, color: "#94A3B8" }}>{CONTACT_SOURCE[c.source] ?? c.source}</div>
                  </div>
                  <form action={deleteAction}>
                    <input type="hidden" name="id" value={c.id} />
                    <button type="submit" title="Remove" style={{ border: "none", background: "transparent", cursor: "pointer", color: "#DC2626", display: "flex" }}>
                      <Trash2 size={15} />
                    </button>
                  </form>
                </div>
              ))}
            </div>
          ))}
        </Panel>
      )}

      <Panel style={{ padding: 20, maxWidth: 620, marginTop: 18 }}>
        <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0, marginBottom: 12 }}>Add a contact</h3>
        <form action={addAction}>
          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ flex: 1.2 }}>
              <label style={label}>Supplier</label>
              <input name="supplier" required style={input} placeholder="Gusswerk Hartmann GmbH" />
            </div>
            <div style={{ flex: 1 }}>
              <label style={label}>Contact person (optional)</label>
              <input name="name" style={input} />
            </div>
          </div>
          <label style={label}>Email</label>
          <input name="email" type="email" required style={input} placeholder="orders@supplier.de" />
          {addState.error && <p style={err}>{addState.error}</p>}
          <div style={{ marginTop: 14 }}>
            <Button size="sm" disabled={adding}>
              {adding ? <Loader2 className="animate-spin" size={15} /> : null} Add contact
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}

const h2: React.CSSProperties = { fontSize: 22, fontWeight: 700, margin: 0, marginBottom: 6 };
const sub: React.CSSProperties = { fontSize: 13, color: "#64748B", marginTop: 0, marginBottom: 18 };
const label: React.CSSProperties = { display: "block", fontSize: 12, fontWeight: 600, color: "#64748B", margin: "12px 0 6px" };
const input: React.CSSProperties = { width: "100%", padding: "9px 11px", border: "1px solid #E2E8F0", borderRadius: 8, fontSize: 14, color: "#0F172A", boxSizing: "border-box" };
const err: React.CSSProperties = { fontSize: 13, color: "#DC2626", marginTop: 12, marginBottom: 0 };
