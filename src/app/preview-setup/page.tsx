import { Suspense } from "react";
import { PreviewSetup } from "@/components/PreviewSetup";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";

export default function PreviewSetupPage() {
  return (
    <>
      <SiteHeader />
      <main className="shell">
        <Suspense fallback={<div className="confirm">Loading preview setup…</div>}>
          <PreviewSetup />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
