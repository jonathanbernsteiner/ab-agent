import { config } from "@/lib/config";
import SetupNotice from "@/components/SetupNotice";
import SettingsClient from "@/components/SettingsClient";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  if (!config.isConfigured()) return <SetupNotice />;
  return <SettingsClient />;
}
