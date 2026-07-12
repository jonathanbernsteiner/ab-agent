import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import SetupNotice from "@/components/SetupNotice";
import SettingsClient from "@/components/SettingsClient";
import { getSession } from "@/lib/auth/server";
import { listMembers } from "@/lib/auth/team";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  if (!config.isConfigured()) return <SetupNotice />;
  const session = await getSession();
  if (!session) redirect("/login");

  const members = await listMembers(session.company.id);

  return (
    <SettingsClient
      profile={{
        name: session.profile.name,
        email: session.email,
        role: session.profile.role,
      }}
      company={{
        name: session.company.name,
        intakeEmail: session.company.intake_email,
        overdueDays: session.company.overdue_days,
        level2Days: session.company.level2_days,
      }}
      members={members}
      isOwner={session.profile.role === "owner"}
    />
  );
}
