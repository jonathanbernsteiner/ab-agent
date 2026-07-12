import { config } from "@/lib/config";
import { getInbox } from "@/lib/views";
import SetupNotice from "@/components/SetupNotice";
import InboxClient from "@/components/InboxClient";

export const dynamic = "force-dynamic";

export default async function InboxPage() {
  if (!config.isConfigured()) return <SetupNotice />;
  const data = await getInbox();
  return <InboxClient data={data} intakeEmail={config.intakeEmail()} />;
}
