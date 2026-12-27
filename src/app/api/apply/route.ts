import { createApplication, updateApplication } from "@/lib/applications";
import { json, clientIp, isBrowserWriteAllowed } from "@/lib/http";
import { isPreviewMode } from "@/lib/mode";
import { getPublicOrigin, isSafeCheckoutRedirect } from "@/lib/origin";
import { hitRateLimit } from "@/lib/rate-limit";
import { createSetupCheckout } from "@/lib/stripe";
import { parseApplicationInput } from "@/lib/validation";

export async function POST(request: Request) {
  if (!isBrowserWriteAllowed(request)) {
    return json({ error: "Unable to submit this application." }, 403);
  }

  const ip = clientIp(request);
  if (await hitRateLimit(`apply:${ip}`, 12, 60 * 60 * 1000)) {
    return json({ error: "Too many applications from this network. Please try again later." }, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Please complete the application form." }, 400);
  }

  const parsed = parseApplicationInput(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  if (await hitRateLimit(`apply-email:${parsed.data.email}`, 6, 60 * 60 * 1000)) {
    return json({ error: "Too many applications for this email. Please try again later." }, 429);
  }

  const application = await createApplication(parsed.data);

  if (isPreviewMode()) {
    return json({
      applicationId: application.id,
      url: `/preview-setup?application_id=${encodeURIComponent(application.id)}`,
      preview: true,
    });
  }

  try {
    const checkout = await createSetupCheckout({
      application,
      origin: getPublicOrigin(request),
    });
    await updateApplication(application.id, {
      stripe_customer_id: checkout.customerId,
      stripe_checkout_session_id: checkout.sessionId,
    });
    if (!isSafeCheckoutRedirect(checkout.url)) {
      return json({ error: "Unable to start payment setup." }, 502);
    }
    return json({ applicationId: application.id, url: checkout.url, preview: false });
  } catch {
    console.error("Stripe setup checkout failed");
    return json(
      {
        error:
          "Your application was saved, but payment setup could not be started. Please try again.",
      },
      502,
    );
  }
}
