import { Suspense } from "react";
import { SuccessConfirm } from "@/components/SuccessConfirm";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";

export default function SuccessPage() {
  return (
    <>
      <SiteHeader />
      <main className="shell">
        <Suspense fallback={<div className="confirm">Confirming your application…</div>}>
          <SuccessConfirm />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
