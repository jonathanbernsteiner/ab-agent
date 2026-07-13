import { redirect } from "next/navigation";

// Purchase Orders merged into the unified Matching workspace (All orders lens).
export default function PurchaseOrdersRedirect() {
  redirect("/matching?tab=all");
}
