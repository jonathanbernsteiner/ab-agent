import Sidebar from "./Sidebar";
import TopBar from "./TopBar";

// Wraps every page: fixed 56px icon rail on the left, fixed 56px top bar,
// content offset to clear both. Imported once in app/layout.tsx.
export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Sidebar />
      <TopBar />
      <main style={{ marginLeft: 56, paddingTop: 56 }} className="min-h-screen">
        {children}
      </main>
    </>
  );
}
