import { config } from "@/lib/config";
import { getExportRows, getImportHistory, getExportHistory } from "@/lib/store";
import SetupNotice from "@/components/SetupNotice";
import ImportExportClient from "@/components/ImportExportClient";

export const dynamic = "force-dynamic";

export default async function ImportExportPage() {
  if (!config.isConfigured()) return <SetupNotice />;
  const [exportRows, importHistory, exportHistory] = await Promise.all([
    getExportRows(),
    getImportHistory(),
    getExportHistory(),
  ]);
  return (
    <ImportExportClient
      exportRows={exportRows}
      importHistory={importHistory}
      exportHistory={exportHistory}
    />
  );
}
