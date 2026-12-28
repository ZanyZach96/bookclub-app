import { markSetupComplete } from "@/lib/fulfillment";
import { getStripe } from "@/lib/stripe";
import { isPreviewMode } from "@/lib/mode";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (isPreviewMode()) {
    return new Response("Stripe is not configured", { status: 503 });
  }

  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  if (!secret) {
    return new Response("Webhook secret is not configured", { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return new Response("Missing signature", { status: 400 });
  }

  const payload = await request.text();
  let event;
  try {
    event = getStripe().webhooks.constructEvent(payload, signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      if (session.mode === "setup" && session.id) {
        await markSetupComplete(session.id);
      }
    }
  } catch {
    return new Response("Webhook handler failed", { status: 500 });
  }

  return new Response("ok", { status: 200 });
}
