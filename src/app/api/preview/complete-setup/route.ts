import { getApplication, updateApplication } from "@/lib/applications";
import { json, isBrowserWriteAllowed } from "@/lib/http";
import { isPreviewMode } from "@/lib/mode";

export async function POST(request: Request) {
  if (!isPreviewMode()) {
    return json({ error: "Preview setup is only available before Stripe is configured." }, 403);
  }
  if (!isBrowserWriteAllowed(request)) {
    return json({ error: "Unable to complete preview setup." }, 403);
  }

  let body: { applicationId?: string; method?: string };
  try {
    body = (await request.json()) as { applicationId?: string; method?: string };
  } catch {
    return json({ error: "Missing application." }, 400);
  }

  const applicationId = body.applicationId?.trim() ?? "";
  const application = applicationId ? await getApplication(applicationId) : null;
  if (!application || application.is_sample) {
    return json({ error: "Application not found." }, 404);
  }
  if (application.status !== "awaiting_payment_setup" && application.status !== "pending_review") {
    return json({ error: "This application can no longer complete payment setup." }, 409);
  }

  const bank = body.method === "bank";
  const updated = await updateApplication(application.id, {
    status: "pending_review",
    stripe_customer_id: application.stripe_customer_id || `preview_cus_${application.id.slice(0, 8)}`,
    stripe_checkout_session_id:
      application.stripe_checkout_session_id || `preview_cs_${application.id.slice(0, 8)}`,
    stripe_setup_intent_id:
      application.stripe_setup_intent_id || `preview_seti_${application.id.slice(0, 8)}`,
    stripe_payment_method_id:
      application.stripe_payment_method_id || `preview_pm_${application.id.slice(0, 8)}`,
    payment_method_type: bank ? "us_bank_account" : "card",
    payment_method_summary: bank ? "Chase •••• 6789" : "Visa •••• 4242",
    payment_setup_at: new Date().toISOString(),
  });

  return json({
    ok: true,
    url: `/success?application_id=${encodeURIComponent(application.id)}`,
    paymentMethodSummary: updated?.payment_method_summary,
  });
}
