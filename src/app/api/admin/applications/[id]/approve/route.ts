import { getApplication, updateApplication } from "@/lib/applications";
import { requireAdminApi } from "@/lib/auth";
import { sendWelcomeEmail } from "@/lib/email";
import { isBrowserWriteAllowed, json } from "@/lib/http";
import { isPreviewMode } from "@/lib/mode";
import { createMembershipSubscription } from "@/lib/stripe";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isBrowserWriteAllowed(request)) {
    return json({ error: "Unable to approve this application." }, 403);
  }
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id } = await context.params;
  const application = await getApplication(id);
  if (!application) return json({ error: "Application not found." }, 404);
  if (application.status === "approved") {
    return json({ ok: true, application });
  }
  if (application.status !== "pending_review") {
    return json({ error: "Only applications pending review can be approved." }, 409);
  }
  if (!application.payment_method_summary) {
    return json({ error: "This application does not have a saved payment method." }, 409);
  }

  try {
    let subscriptionId = `preview_sub_${application.id.slice(0, 8)}`;
    let chargeStatus = "simulated";

    if (!isPreviewMode()) {
      const result = await createMembershipSubscription({ application });
      subscriptionId = result.subscriptionId;
      chargeStatus = result.chargeStatus;
    }

    const updated = await updateApplication(application.id, {
      status: "approved",
      stripe_subscription_id: subscriptionId,
      charge_status: chargeStatus,
      approved_at: new Date().toISOString(),
    });

    if (updated) {
      void sendWelcomeEmail(updated).catch(() => {
        console.error("Welcome email failed");
      });
    }

    return json({ ok: true, application: updated });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to approve and charge this application.";
    return json({ error: message }, 502);
  }
}
