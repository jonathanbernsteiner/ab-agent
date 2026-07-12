import Link from "next/link";
import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { getOverview } from "@/lib/readmodel";
import { getImportHistory, getExportHistory, type HistoryRow } from "@/lib/store";
import { sessionCompanyId } from "@/lib/auth/guard";
import { runWithCompany } from "@/lib/tenant";
import { Card } from "@/components/ui/card";
import SetupNotice from "@/components/SetupNotice";

export const dynamic = "force-dynamic";

const STAT_CARDS = [
  { key: "matched", label: "Matched", accent: false, href: "/inbox?tab=done" },
  { key: "deviations", label: "Deviations", accent: true, href: "/inbox?tab=deviations" },
  { key: "overdue", label: "Overdue", accent: true, href: "/inbox?tab=overdue" },
  { key: "pending", label: "Pending", accent: false, href: "/purchase-orders" },
  { key: "exportReady", label: "Export-ready", accent: false, href: "/import-export" },
] as const;

type Activity = HistoryRow & { kind: "import" | "export" };

// "just now" / "3h ago" / "Jul 12" — a light relative label for the feed.
function relativeDate(iso: string): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return iso;
  const diffMs = Date.now() - then;
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  const d = new Date(then);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

function countsSummary(a: Activity): string {
  return Object.entries(a.counts)
    .map(([k, v]) => `${v} ${k}`)
    .join(" · ");
}

export default async function OverviewPage() {
  if (!config.isConfigured()) return <SetupNotice />;
  const companyId = await sessionCompanyId();
  if (!companyId) redirect("/login");

  let overview: Awaited<ReturnType<typeof getOverview>>;
  let activity: Activity[];
  try {
    const [ov, imports, exports] = await runWithCompany(companyId, () =>
      Promise.all([getOverview(), getImportHistory(5), getExportHistory(5)]),
    );
    overview = ov;
    activity = [
      ...imports.map((r): Activity => ({ ...r, kind: "import" })),
      ...exports.map((r): Activity => ({ ...r, kind: "export" })),
    ]
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .slice(0, 8);
  } catch {
    return <SetupNotice />;
  }

  return (
    <div style={{ padding: 32, maxWidth: 1080 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: "#0F172A", margin: 0 }}>
        Overview
      </h1>
      <p style={{ color: "#64748B", fontSize: 14, marginTop: 6 }}>
        Where every purchase order stands today.
      </p>

      {/* Stat cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 16,
          marginTop: 24,
        }}
      >
        {STAT_CARDS.map((c) => (
          <Link key={c.key} href={c.href} style={{ textDecoration: "none" }}>
            <Card style={{ padding: 20, gap: 6, cursor: "pointer", transition: "box-shadow .15s" }}>
              <span
                style={{
                  fontSize: 32,
                  fontWeight: 700,
                  lineHeight: 1.1,
                  color: c.accent && overview[c.key] > 0 ? "var(--primary)" : "#0F172A",
                }}
              >
                {overview[c.key]}
              </span>
              <span style={{ fontSize: 13, fontWeight: 500, color: "#64748B" }}>
                {c.label}
              </span>
            </Card>
          </Link>
        ))}
      </div>

      {/* Recent activity */}
      <h2 style={{ fontSize: 15, fontWeight: 700, color: "#0F172A", marginTop: 36, marginBottom: 12 }}>
        Recent activity
      </h2>
      <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
        {activity.length === 0 ? (
          <div style={{ padding: 32, textAlign: "center", color: "#94A3B8", fontSize: 14 }}>
            No imports or exports yet.
          </div>
        ) : (
          activity.map((a, i) => (
            <div
              key={`${a.kind}-${a.id}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 20px",
                borderTop: i === 0 ? "none" : "1px solid #EEF1F6",
                fontSize: 13.5,
              }}
            >
              <span
                style={{
                  flexShrink: 0,
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: 0.4,
                  color: a.kind === "import" ? "var(--primary)" : "#0F172A",
                  width: 56,
                }}
              >
                {a.kind}
              </span>
              <span style={{ fontWeight: 600, color: "#0F172A" }}>
                {a.filename ?? "—"}
              </span>
              <span style={{ color: "#64748B" }}>{countsSummary(a)}</span>
              <span style={{ marginLeft: "auto", color: "#94A3B8" }}>
                {relativeDate(a.created_at)}
              </span>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
