import { getApplication, updateApplication } from "@/lib/applications";
import { requireAdminApi } from "@/lib/auth";
import { isBrowserWriteAllowed, json } from "@/lib/http";
import { detachPaymentMethod } from "@/lib/stripe";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isBrowserWriteAllowed(request)) {
    return json({ error: "Unable to decline this application." }, 403);
  }
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id } = await context.params;
  const application = await getApplication(id);
  if (!application) return json({ error: "Application not found." }, 404);
  if (application.status === "declined") {
    return json({ ok: true, application });
  }
  if (application.status === "approved") {
    return json({ error: "Approved memberships cannot be declined from this screen." }, 409);
  }

  if (application.stripe_payment_method_id) {
    await detachPaymentMethod(application.stripe_payment_method_id);
  }

  const updated = await updateApplication(application.id, {
    status: "declined",
    charge_status: "none",
    declined_at: new Date().toISOString(),
  });

  return json({ ok: true, application: updated });
}
