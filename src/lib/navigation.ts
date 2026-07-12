// Sidebar navigation. `icon` must match a key in the iconMap in Sidebar.tsx.

export interface NavItem {
  key: string;
  label: string;
  path: string;
  icon: string;
}

export const navItems: NavItem[] = [
  { key: "overview", label: "Overview", path: "/overview", icon: "LayoutDashboard" },
  { key: "inbox", label: "Inbox", path: "/inbox", icon: "Inbox" },
  { key: "purchase-orders", label: "Purchase Orders", path: "/purchase-orders", icon: "Package" },
  { key: "import-export", label: "Import / Export", path: "/import-export", icon: "ArrowLeftRight" },
  { key: "settings", label: "Settings", path: "/settings", icon: "Settings" },
];
