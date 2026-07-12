"use client";

import { usePathname } from "next/navigation";
import { navItems } from "@/lib/navigation";

// Fixed 56px top bar: page title on the left, avatar on the right.
export default function TopBar() {
  const pathname = usePathname();

  const pageTitle =
    navItems.find(
      (n) => pathname === n.path || pathname?.startsWith(n.path + "/"),
    )?.label ?? "AB Agent";

  return (
    <header
      style={{
        position: "fixed",
        top: 0,
        left: 56,
        right: 0,
        height: 56,
        zIndex: 50,
        backgroundColor: "#FFFFFF",
        borderBottom: "1px solid #E2E8F0",
        display: "flex",
        alignItems: "center",
        padding: "0 24px",
      }}
    >
      <h1
        style={{
          fontSize: 18,
          fontWeight: 600,
          color: "#0F172A",
          margin: 0,
          whiteSpace: "nowrap",
        }}
      >
        {pageTitle}
      </h1>

      <div
        style={{
          marginLeft: "auto",
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <span style={{ fontSize: 13, color: "#64748B" }}>Günther</span>
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: "50%",
            backgroundColor: "#E2E8F0",
            color: "#64748B",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          G
        </div>
      </div>
    </header>
  );
}
