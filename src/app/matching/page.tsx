import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { getMatching, type MatchTab } from "@/lib/views";
import { getSession } from "@/lib/auth/server";
import { runWithCompany } from "@/lib/tenant";
import SetupNotice from "@/components/SetupNotice";
import MatchingClient from "@/components/MatchingClient";

export const dynamic = "force-dynamic";

const TABS = ["inbox", "all", "done"] as const;

export default async function MatchingPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  if (!config.isConfigured()) return <SetupNotice />;
  const session = await getSession();
  if (!session) redirect("/login");
  const { tab } = await searchParams;
  const initialTab: MatchTab = (TABS as readonly string[]).includes(tab ?? "")
    ? (tab as MatchTab)
    : "inbox";
  const data = await runWithCompany(session.company.id, () => getMatching());
  return <MatchingClient data={data} initialTab={initialTab} />;
}
