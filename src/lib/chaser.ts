import { formatDe, addBusinessDays, todayIso } from "@/lib/dates";
import type { Finding, PoLine } from "@/lib/types";

export interface EmailDraft {
  to: string; // recipient email, empty if unknown (user fills in)
  subject: string;
  body: string;
}

export interface Signature {
  name?: string | null;
  company?: string | null;
}

// A signed-off closing. Uses the logged-in user's name + company (from Settings),
// falling back to a neutral "Einkauf" when no name is set.
function signOff(sig?: Signature): string {
  const name = sig?.name?.trim();
  const company = sig?.company?.trim();
  const who = name || "Einkauf";
  return company ? `${who}\n${company}` : who;
}

// ── Overdue chaser (Nachfass) — German, editable before sending ─────────────

// Level 1: friendly reminder. Level 2: firm, with a deadline.
export function buildChaser(
  po: Pick<PoLine, "po_number" | "supplier" | "article" | "requested_date" | "po_date">,
  level: 1 | 2,
  sig?: Signature,
  to = "",
): EmailDraft {
  const anrede = po.supplier ? `Sehr geehrte Damen und Herren bei ${po.supplier},` : "Sehr geehrte Damen und Herren,";
  const bestellung = `unsere Bestellung ${po.po_number}${po.po_date ? ` vom ${formatDe(po.po_date)}` : ""}`;
  const artikel = po.article ? ` (Artikel ${po.article})` : "";

  if (level === 1) {
    return {
      to,
      subject: `Auftragsbestätigung ausstehend – Bestellung ${po.po_number}`,
      body: `${anrede}

zu ${bestellung}${artikel} liegt uns bisher keine Auftragsbestätigung vor.

Bitte senden Sie uns die Auftragsbestätigung mit dem bestätigten Liefertermin${po.requested_date ? ` (gewünscht: ${formatDe(po.requested_date)})` : ""} zu.

Vielen Dank und freundliche Grüße
${signOff(sig)}`,
    };
  }

  const frist = addBusinessDays(todayIso(), 3);
  return {
    to,
    subject: `2. Erinnerung / Frist – Auftragsbestätigung Bestellung ${po.po_number}`,
    body: `${anrede}

trotz unserer Erinnerung haben wir zu ${bestellung}${artikel} weiterhin keine Auftragsbestätigung erhalten.

Wir benötigen die Auftragsbestätigung mit verbindlichem Liefertermin bis spätestens ${formatDe(frist)}. Sollte bis dahin keine Rückmeldung erfolgen, behalten wir uns weitere Schritte vor.

Freundliche Grüße
${signOff(sig)}`,
  };
}

// ── Pushback on a deviation — references the concrete deltas ─────────────────

export function buildPushback(
  po: Pick<PoLine, "po_number" | "supplier" | "requested_date">,
  findings: Finding[],
  sig?: Signature,
  to = "",
): EmailDraft {
  const anrede = po.supplier ? `Sehr geehrte Damen und Herren bei ${po.supplier},` : "Sehr geehrte Damen und Herren,";
  const punkte = findings.map((f) => `- ${f.human}`).join("\n");

  return {
    to,
    subject: `Rückfrage zur Auftragsbestätigung – Bestellung ${po.po_number}`,
    body: `${anrede}

vielen Dank für Ihre Auftragsbestätigung zu Bestellung ${po.po_number}. Bei der Prüfung sind uns folgende Abweichungen zu unserer Bestellung aufgefallen:

${punkte}

Bitte bestätigen Sie uns${po.requested_date ? ` den ursprünglich gewünschten Liefertermin ${formatDe(po.requested_date)} bzw.` : ""} klären Sie die oben genannten Punkte kurzfristig mit uns.

Freundliche Grüße
${signOff(sig)}`,
  };
}
