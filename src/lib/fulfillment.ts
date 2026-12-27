import {
  getApplication,
  getApplicationBySession,
  updateApplication,
  type Application,
} from "./applications";
import { fulfillSetupSession } from "./stripe";

export async function markSetupComplete(sessionId: string): Promise<Application> {
  const result = await fulfillSetupSession(sessionId);
  const application =
    (await getApplication(result.applicationId)) ||
    (await getApplicationBySession(sessionId));
  if (!application) {
    throw new Error("Application not found for this Checkout session");
  }
  if (application.status === "approved" || application.status === "declined") {
    return application;
  }
  if (!result.complete) {
    throw new Error("Payment method setup is not complete yet.");
  }
  const updated = await updateApplication(application.id, {
    status: "pending_review",
    stripe_customer_id: result.customerId,
    stripe_checkout_session_id: sessionId,
    stripe_setup_intent_id: result.setupIntentId,
    stripe_payment_method_id: result.paymentMethodId,
    payment_method_type: result.paymentMethodType,
    payment_method_summary: result.paymentMethodSummary,
    payment_setup_at: application.payment_setup_at ?? new Date().toISOString(),
  });
  if (!updated) throw new Error("Unable to update application");
  return updated;
}
