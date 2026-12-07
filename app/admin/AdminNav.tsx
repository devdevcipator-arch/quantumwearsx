"use client";

import Link from "next/link";

/** Right side of the admin header: section links and log out. */
export default function AdminNav({ active }: { active: "products" | "inquiries" }) {
  return (
    <nav className="admin-nav" aria-label="Admin sections">
      <Link
        href="/admin/products"
        className={`admin-nav-link ${active === "products" ? "active" : ""}`}
        aria-current={active === "products" ? "page" : undefined}
      >
        Products
      </Link>
      <Link
        href="/admin/inquiries"
        className={`admin-nav-link ${active === "inquiries" ? "active" : ""}`}
        aria-current={active === "inquiries" ? "page" : undefined}
      >
        Inquiries
      </Link>
      <button
        type="button"
        className="admin-logout-button"
        onClick={async () => {
          await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
          window.location.href = "/admin/login";
        }}
      >
        Log out
      </button>
    </nav>
  );
}
