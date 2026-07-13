import "server-only";
import type { MailProvider, MailProviderId } from "./types";

// Provider registry. This is the OAuth seam: today only stubs exist, so the loop
// has nothing to fetch and the UI shows the providers as "on the roadmap". To
// connect a real mailbox later you implement listNewMessages() for one entry
// (Gmail history.list / Microsoft Graph delta) and flip `connectable` to true —
// nothing downstream of the provider changes.

const NOT_CONNECTED = (label: string) =>
  new Error(
    `${label} is not connected yet. Implement its listNewMessages() (OAuth + ` +
      `history/delta fetch) and set connectable=true in src/lib/mail/providers.ts.`,
  );

// Gmail: OAuth via Google Cloud (restricted gmail.readonly scope → security
// review), then users.history.list against the account cursor (historyId).
const gmail: MailProvider = {
  id: "gmail",
  label: "Gmail",
  connectable: false,
  async listNewMessages() {
    throw NOT_CONNECTED("Gmail");
  },
};

// Microsoft 365 / Outlook: OAuth via Entra, then a Graph delta query on the
// mailbox (or a change subscription); cursor is the deltaLink.
const microsoft: MailProvider = {
  id: "microsoft",
  label: "Outlook / Microsoft 365",
  connectable: false,
  async listNewMessages() {
    throw NOT_CONNECTED("Outlook / Microsoft 365");
  },
};

// The "manual" provider represents the forward-to-intake webhook path. It never
// polls — messages arrive push-style at /api/inbound — so listNewMessages is a
// no-op. It exists so webhook events share the same mail_events audit log.
const manual: MailProvider = {
  id: "manual",
  label: "Forwarded email",
  connectable: true,
  async listNewMessages() {
    return { messages: [], cursor: null };
  },
};

const REGISTRY: Record<MailProviderId, MailProvider> = { gmail, microsoft, manual };

// Test seam: inject a fetching provider so the poll loop is exercisable offline
// (no OAuth), mirroring __setTestSupabaseClient / __setTestClassifier.
const testProviders = new Map<MailProviderId, MailProvider>();
export function __setTestProvider(id: MailProviderId, provider: MailProvider | null): void {
  if (provider) testProviders.set(id, provider);
  else testProviders.delete(id);
}

export function getProvider(id: MailProviderId): MailProvider {
  return testProviders.get(id) ?? REGISTRY[id];
}

export function allProviders(): MailProvider[] {
  return Object.values(REGISTRY);
}

// Providers a user can actually connect a mailbox with today (drives the UI).
export function connectableProviders(): MailProvider[] {
  return allProviders().filter((p) => p.connectable && p.id !== "manual");
}
