import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="site-header shell">
      <Link href="/" className="wordmark" aria-label="BookClub">
        <img
          className="brand-logo"
          src="/brand/bookclub-logo-red.svg"
          alt="BookClub"
          width={1715}
          height={446}
        />
      </Link>
      <div className="header-meta">Bookend Ventures</div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell">
        Membership is billed only upon approval. BookClub membership alone does not
        constitute an offer to invest in any fund or SPV.
      </div>
    </footer>
  );
}
