import { config } from "@/lib/config";
import { getPoLineItems } from "@/lib/views";
import SetupNotice from "@/components/SetupNotice";
import PoTableClient from "@/components/PoTableClient";

export const dynamic = "force-dynamic";

export default async function PurchaseOrdersPage() {
  if (!config.isConfigured()) return <SetupNotice />;
  const rows = await getPoLineItems();
  return <PoTableClient rows={rows} />;
}
