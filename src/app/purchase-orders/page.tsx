import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { getPoLineItems } from "@/lib/views";
import { sessionCompanyId } from "@/lib/auth/guard";
import { runWithCompany } from "@/lib/tenant";
import SetupNotice from "@/components/SetupNotice";
import PoTableClient from "@/components/PoTableClient";

export const dynamic = "force-dynamic";

export default async function PurchaseOrdersPage() {
  if (!config.isConfigured()) return <SetupNotice />;
  const companyId = await sessionCompanyId();
  if (!companyId) redirect("/login");
  const rows = await runWithCompany(companyId, () => getPoLineItems());
  return <PoTableClient rows={rows} />;
}
