import { Suspense } from "react";
import { ApplicationForm } from "@/components/ApplicationForm";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { isPreviewMode } from "@/lib/mode";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const preview = isPreviewMode();
  return (
    <>
      <SiteHeader />
      <main className="shell">
        <section className="hero">
          <h1 className="display">BOOKCLUB®</h1>
          <div className="hero-copy">
            <p>
              A members-only community for investors who want complete control over
              their investments, and a direct line to the people building the
              companies. Applications are reviewed personally. Your card or bank
              account is saved securely and charged only if membership is approved.
            </p>
            <div className="price-block">
              <strong>$25,000 / year</strong>
              <p>Billed only upon approval</p>
            </div>
          </div>
        </section>
        <Suspense fallback={<div className="form-panel">Loading application…</div>}>
          <ApplicationForm preview={preview} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
