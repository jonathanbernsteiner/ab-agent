// Central env access. Import from here so a missing var fails loudly in one place.
// server-only: these accessors read secrets (service-role key, API key). The
// guard throws at build time if this module is ever pulled into a client bundle.
import "server-only";

function required(name: string): string {
  const v = process.env[name];
  if (!v) {
    throw new Error(
      `Missing required environment variable ${name}. Copy .env.local.example to .env.local and fill it in.`,
    );
  }
  return v;
}

// Extraction model. This is a code-level choice, not per-environment config or a
// secret — so it lives here, not in .env.local. Change it in one place.
export const ANTHROPIC_MODEL = "claude-opus-4-8";

export const config = {
  anthropic: {
    apiKey: () => required("ANTHROPIC_API_KEY"),
    model: () => ANTHROPIC_MODEL,
  },
  supabase: {
    url: () => required("NEXT_PUBLIC_SUPABASE_URL"),
    serviceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY"),
    bucket: () => process.env.SUPABASE_STORAGE_BUCKET || "ab-documents",
  },
  inboundSecret: () => process.env.INBOUND_WEBHOOK_SECRET || "",
  seedToken: () => process.env.SEED_TOKEN || "",
  // Read-only intake address shown in the UI (where suppliers forward ABs).
  intakeEmail: () => process.env.INTAKE_EMAIL || "ab-intake@example.com",
  // True once the minimum secrets are present. Pages use this to show a setup
  // notice instead of throwing before the environment is wired up.
  isConfigured: () =>
    !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !!process.env.SUPABASE_SERVICE_ROLE_KEY &&
    !!process.env.ANTHROPIC_API_KEY,
};

// Upload guardrails.
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB per file
