import { AdminApp } from "@/components/AdminApp";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { listApplications, summarizeCounts } from "@/lib/applications";
import { adminPasswordConfigured, readAdminSession } from "@/lib/auth";
import { storageWarning } from "@/lib/db";
import { getAppMode, modeDetail, modeLabel } from "@/lib/mode";
import { stripeCustomerUrl } from "@/lib/stripe";
import { publicHttpUrl } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const authenticated = await readAdminSession();
  const mode = getAppMode();
  let applications: Awaited<ReturnType<typeof listApplications>> = [];
  if (authenticated) {
    try {
      applications = await listApplications();
    } catch {
      applications = [];
    }
  }
  const live = mode === "live";

  return (
    <>
      <SiteHeader />
      <main className="shell">
        <AdminApp
          initialSession={{
            authenticated,
            adminConfigured: adminPasswordConfigured(),
            mode,
            label: modeLabel(mode),
            detail: modeDetail(mode),
          }}
          storageWarning={storageWarning()}
          initialData={
            authenticated
              ? {
                  counts: summarizeCounts(applications),
                  applications: applications.map((application) => ({
                    ...application,
                    profileUrl: publicHttpUrl(application.linkedin_or_website),
                    stripeCustomerUrl: application.stripe_customer_id
                      ? stripeCustomerUrl(application.stripe_customer_id, live)
                      : "",
                  })),
                }
              : null
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}
