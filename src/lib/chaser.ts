import { formatDe, addBusinessDays, todayIso } from "@/lib/dates";
import type { Finding, PoLine } from "@/lib/types";

export interface EmailDraft {
  subject: string;
  body: string;
}

// ── Overdue chaser (Nachfass) — German, editable before copying ─────────────

// Level 1: friendly reminder. Level 2: firm, with a deadline.
export function buildChaser(
  po: Pick<PoLine, "po_number" | "supplier" | "article" | "requested_date" | "po_date">,
  level: 1 | 2,
): EmailDraft {
  const anrede = po.supplier ? `Sehr geehrte Damen und Herren bei ${po.supplier},` : "Sehr geehrte Damen und Herren,";
  const bestellung = `unsere Bestellung ${po.po_number}${po.po_date ? ` vom ${formatDe(po.po_date)}` : ""}`;
  const artikel = po.article ? ` (Artikel ${po.article})` : "";

  if (level === 1) {
    return {
      subject: `Auftragsbestätigung ausstehend – Bestellung ${po.po_number}`,
      body: `${anrede}

zu ${bestellung}${artikel} liegt uns bisher keine Auftragsbestätigung vor.

Bitte senden Sie uns die Auftragsbestätigung mit dem bestätigten Liefertermin${po.requested_date ? ` (gewünscht: ${formatDe(po.requested_date)})` : ""} zu.

Vielen Dank und freundliche Grüße
Günther – Einkauf`,
    };
  }

  const frist = addBusinessDays(todayIso(), 3);
  return {
    subject: `2. Erinnerung / Frist – Auftragsbestätigung Bestellung ${po.po_number}`,
    body: `${anrede}

trotz unserer Erinnerung haben wir zu ${bestellung}${artikel} weiterhin keine Auftragsbestätigung erhalten.

Wir benötigen die Auftragsbestätigung mit verbindlichem Liefertermin bis spätestens ${formatDe(frist)}. Sollte bis dahin keine Rückmeldung erfolgen, behalten wir uns weitere Schritte vor.

Freundliche Grüße
Günther – Einkauf`,
  };
}

// ── Pushback on a deviation — references the concrete deltas ─────────────────

export function buildPushback(
  po: Pick<PoLine, "po_number" | "supplier" | "requested_date">,
  findings: Finding[],
): EmailDraft {
  const anrede = po.supplier ? `Sehr geehrte Damen und Herren bei ${po.supplier},` : "Sehr geehrte Damen und Herren,";
  const punkte = findings.map((f) => `- ${f.human}`).join("\n");

  return {
    subject: `Rückfrage zur Auftragsbestätigung – Bestellung ${po.po_number}`,
    body: `${anrede}

vielen Dank für Ihre Auftragsbestätigung zu Bestellung ${po.po_number}. Bei der Prüfung sind uns folgende Abweichungen zu unserer Bestellung aufgefallen:

${punkte}

Bitte bestätigen Sie uns${po.requested_date ? ` den ursprünglich gewünschten Liefertermin ${formatDe(po.requested_date)} bzw.` : ""} klären Sie die oben genannten Punkte kurzfristig mit uns.

Freundliche Grüße
Günther – Einkauf`,
  };
}
