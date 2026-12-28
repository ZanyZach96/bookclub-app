import Link from "next/link";

export function AdminNav({ current }: { current: "applications" | "members" }) {
  return (
    <nav className="admin-subnav" aria-label="Admin">
      <Link
        href="/admin"
        className={current === "applications" ? "active" : undefined}
      >
        Applications
      </Link>
      <Link
        href="/admin/members"
        className={current === "members" ? "active" : undefined}
      >
        Members
      </Link>
    </nav>
  );
}
