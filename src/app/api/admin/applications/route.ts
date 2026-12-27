import { listApplications, summarizeCounts } from "@/lib/applications";
import { requireAdminApi } from "@/lib/auth";
import { json } from "@/lib/http";
import { getAppMode } from "@/lib/mode";
import { stripeCustomerUrl } from "@/lib/stripe";
import { publicHttpUrl } from "@/lib/validation";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const applications = await listApplications();
  const live = getAppMode() === "live";
  return json({
    counts: summarizeCounts(applications),
    applications: applications.map((application) => ({
      ...application,
      profileUrl: publicHttpUrl(application.linkedin_or_website),
      stripeCustomerUrl: application.stripe_customer_id
        ? stripeCustomerUrl(application.stripe_customer_id, live)
        : "",
    })),
  });
}
