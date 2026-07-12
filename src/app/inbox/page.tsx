import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { getInbox } from "@/lib/views";
import { getRecentActivity } from "@/lib/readmodel";
import { getSession } from "@/lib/auth/server";
import { runWithCompany } from "@/lib/tenant";
import SetupNotice from "@/components/SetupNotice";
import InboxClient from "@/components/InboxClient";

export const dynamic = "force-dynamic";

const TABS = ["all", "deviations", "overdue", "done"] as const;
type Tab = (typeof TABS)[number];

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  if (!config.isConfigured()) return <SetupNotice />;
  const session = await getSession();
  if (!session) redirect("/login");
  const { tab } = await searchParams;
  const initialTab: Tab = TABS.includes(tab as Tab) ? (tab as Tab) : "all";
  const [data, activity] = await runWithCompany(session.company.id, () =>
    Promise.all([getInbox(), getRecentActivity()]),
  );
  return (
    <InboxClient
      data={data}
      intakeEmail={session.company.intake_email ?? config.intakeEmail()}
      activity={activity}
      initialTab={initialTab}
    />
  );
}
