import { getApplication } from "@/lib/applications";
import { markSetupComplete } from "@/lib/fulfillment";
import { json } from "@/lib/http";
import { isPreviewMode } from "@/lib/mode";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id")?.trim() ?? "";
  const applicationId = url.searchParams.get("application_id")?.trim() ?? "";

  if (isPreviewMode()) {
    if (!applicationId) {
      return json({ error: "Missing application." }, 400);
    }
    const application = await getApplication(applicationId);
    if (!application || application.is_sample) {
      return json({ error: "Application not found." }, 404);
    }
    if (application.status === "awaiting_payment_setup") {
      return json({ error: "Payment setup is not complete yet." }, 409);
    }
    return json({
      ok: true,
      status: application.status,
      paymentMethodSummary: application.payment_method_summary,
    });
  }

  if (!sessionId || !sessionId.startsWith("cs_")) {
    return json({ error: "Missing Checkout session." }, 400);
  }

  try {
    const application = await markSetupComplete(sessionId);
    return json({
      ok: true,
      status: application.status,
      paymentMethodSummary: application.payment_method_summary,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to verify payment setup.";
    const status = message.includes("not complete") ? 409 : 400;
    return json({ error: "Unable to verify payment setup." }, status);
  }
}
