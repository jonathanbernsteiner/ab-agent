import { NextResponse } from "next/server";
import { ingestDocument } from "@/lib/pipeline";
import { config, MAX_UPLOAD_BYTES } from "@/lib/config";
import type { IngestResult } from "@/lib/pipeline";
import { resolveCompanyByIntake } from "@/lib/auth/guard";
import { runWithCompany } from "@/lib/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Inbound email webhook (Resend / Postmark shape). Attachments are extracted as
// PDFs; a body-only email is extracted from its text. Same pipeline as upload,
// so replies that contain the AB close the loop automatically.
interface InboundAttachment {
  filename?: string;
  contentType?: string;
  content?: string; // base64
  contentBase64?: string; // Postmark uses "Content"
}

interface InboundPayload {
  from?: string;
  From?: string;
  subject?: string;
  Subject?: string;
  text?: string;
  TextBody?: string;
  html?: string;
  HtmlBody?: string;
  to?: string;
  To?: string;
  recipient?: string;
  OriginalRecipient?: string;
  attachments?: InboundAttachment[];
  Attachments?: Array<{ Name?: string; ContentType?: string; Content?: string }>;
}

export async function POST(req: Request) {
  const secret = config.inboundSecret();
  // Fail closed: this webhook runs a paid LLM extraction per call and writes
  // rows. If no INBOUND_WEBHOOK_SECRET is configured, disable it rather than
  // leave an open, unauthenticated cost/injection surface on a public deploy.
  if (!secret) {
    return NextResponse.json(
      { error: "Inbound webhook is disabled. Set INBOUND_WEBHOOK_SECRET to enable it." },
      { status: 403 },
    );
  }
  const url = new URL(req.url);
  const provided = url.searchParams.get("secret") || req.headers.get("x-webhook-secret");
  if (provided !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: InboundPayload;
  try {
    payload = (await req.json()) as InboundPayload;
  } catch {
    return NextResponse.json({ error: "Ungültiges JSON." }, { status: 400 });
  }

  const from = payload.from ?? payload.From ?? null;
  const subject = payload.subject ?? payload.Subject ?? null;
  const text = payload.text ?? payload.TextBody ?? stripHtml(payload.html ?? payload.HtmlBody);

  // Normalize attachments across providers.
  const attachments: { filename: string; contentType: string; base64: string }[] = [];
  for (const a of payload.attachments ?? []) {
    const b64 = a.content ?? a.contentBase64;
    if (b64) attachments.push({ filename: a.filename ?? "anhang.pdf", contentType: a.contentType ?? "application/pdf", base64: b64 });
  }
  for (const a of payload.Attachments ?? []) {
    if (a.Content) attachments.push({ filename: a.Name ?? "anhang.pdf", contentType: a.ContentType ?? "application/pdf", base64: a.Content });
  }

  const pdfAttachments = attachments.filter(
    (a) => a.contentType.includes("pdf") || a.filename.toLowerCase().endsWith(".pdf"),
  );

  // Route the email to a tenant by its recipient (intake) address.
  const companyId = await resolveCompanyByIntake([
    payload.to,
    payload.To,
    payload.recipient,
    payload.OriginalRecipient,
  ]);
  if (!companyId) {
    return NextResponse.json(
      { error: "Kein Postfach für diese Empfängeradresse gefunden." },
      { status: 404 },
    );
  }

  const sourceMeta = { from, subject };
  const results: IngestResult[] = [];

  try {
    const outcome = await runWithCompany(companyId, async () => {
      if (pdfAttachments.length > 0) {
        for (const a of pdfAttachments) {
          const bytes = Buffer.from(a.base64, "base64");
          if (bytes.byteLength > MAX_UPLOAD_BYTES) continue;
          results.push(
            await ingestDocument({
              bytes: new Uint8Array(bytes),
              filename: a.filename,
              mimeType: a.contentType,
              source: "email",
              sourceMeta,
            }),
          );
        }
        return null;
      } else if (text && text.trim()) {
        results.push(
          await ingestDocument({
            bodyText: `${subject ? subject + "\n\n" : ""}${text}`,
            filename: null,
            source: "email",
            sourceMeta,
          }),
        );
        return null;
      }
      return "empty";
    });

    if (outcome === "empty") {
      return NextResponse.json({ ok: true, skipped: "Leere E-Mail ohne Anhang." });
    }
    return NextResponse.json({ ok: true, results });
  } catch (err) {
    console.error("[inbound]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verarbeitung fehlgeschlagen." },
      { status: 500 },
    );
  }
}

function stripHtml(html?: string): string {
  if (!html) return "";
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
