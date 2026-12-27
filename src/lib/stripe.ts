import Stripe from "stripe";
import { getStripePriceId, getStripeSecretKey, isPreviewMode } from "./mode";
import type { Application } from "./applications";
import { formatProfileList, parseStoredList } from "./investor-profile";

let client: Stripe | null = null;

export function getStripe(): Stripe {
  const key = getStripeSecretKey();
  if (!key) {
    throw new Error("Stripe is not configured");
  }
  client ??= new Stripe(key);
  return client;
}

export function summarizePaymentMethod(method: Stripe.PaymentMethod): {
  type: string;
  summary: string;
} {
  if (method.type === "card" && method.card) {
    const brand = method.card.brand
      ? method.card.brand.charAt(0).toUpperCase() + method.card.brand.slice(1)
      : "Card";
    return { type: "card", summary: `${brand} •••• ${method.card.last4}` };
  }
  if (method.type === "us_bank_account" && method.us_bank_account) {
    const bank = method.us_bank_account.bank_name || "Bank account";
    return {
      type: "us_bank_account",
      summary: `${bank} •••• ${method.us_bank_account.last4}`,
    };
  }
  return { type: method.type, summary: method.type.replaceAll("_", " ") };
}

function isPaymentMethodConfigError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  return (
    message.includes("us_bank_account") ||
    message.includes("payment method") ||
    message.includes("allowed_payment_method_types")
  );
}

export async function createSetupCheckout(options: {
  application: Application;
  origin: string;
}): Promise<{ customerId: string; sessionId: string; url: string }> {
  const stripe = getStripe();
  const customer = await stripe.customers.create({
    name: options.application.full_name,
    email: options.application.email,
    phone: options.application.phone || undefined,
    metadata: {
      application_id: options.application.id,
      product: "bookclub_membership",
      average_check_size: options.application.average_check_size || "",
      preferred_rounds: formatProfileList(
        parseStoredList(options.application.preferred_rounds),
      ).slice(0, 500),
      preferred_sectors: formatProfileList(
        parseStoredList(options.application.preferred_sectors),
        options.application.preferred_sectors_other,
      ).slice(0, 500),
    },
  });

  const suffix = Math.random().toString(36).slice(2, 10);
  const base = {
    mode: "setup" as const,
    currency: "usd",
    customer: customer.id,
    client_reference_id: options.application.id,
    success_url: `${options.origin}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${options.origin}/?canceled=1`,
    metadata: { application_id: options.application.id },
    setup_intent_data: {
      metadata: { application_id: options.application.id },
    },
    integration_identifier: `bookclub-setup-${suffix}`,
  };

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create({
      ...base,
      allowed_payment_method_types: ["card", "us_bank_account"],
    });
  } catch (error) {
    if (!isPaymentMethodConfigError(error)) throw error;
    session = await stripe.checkout.sessions.create({
      ...base,
      allowed_payment_method_types: ["card"],
    });
  }

  if (!session.url) {
    throw new Error("Stripe did not return a Checkout URL");
  }

  return { customerId: customer.id, sessionId: session.id, url: session.url };
}

export async function fulfillSetupSession(sessionId: string): Promise<{
  applicationId: string;
  customerId: string;
  setupIntentId: string | null;
  paymentMethodId: string | null;
  paymentMethodType: string | null;
  paymentMethodSummary: string | null;
  complete: boolean;
}> {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["setup_intent", "setup_intent.payment_method"],
  });

  if (session.mode !== "setup") {
    throw new Error("Checkout session is not a setup session");
  }

  const applicationId =
    session.metadata?.application_id || session.client_reference_id || "";
  if (!applicationId) {
    throw new Error("Checkout session is missing an application reference");
  }

  const customerId =
    typeof session.customer === "string" ? session.customer : session.customer?.id;
  if (!customerId) {
    throw new Error("Checkout session is missing a customer");
  }

  const setupIntent =
    typeof session.setup_intent === "string"
      ? await stripe.setupIntents.retrieve(session.setup_intent, {
          expand: ["payment_method"],
        })
      : session.setup_intent;

  const paymentMethodValue = setupIntent?.payment_method;
  const paymentMethod =
    typeof paymentMethodValue === "string"
      ? await stripe.paymentMethods.retrieve(paymentMethodValue)
      : paymentMethodValue;

  const complete =
    session.status === "complete" &&
    (setupIntent?.status === "succeeded" || setupIntent?.status === "processing");

  if (paymentMethod?.id) {
    try {
      await stripe.paymentMethods.attach(paymentMethod.id, { customer: customerId });
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (!message.includes("already been attached")) throw error;
    }
    await stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: paymentMethod.id },
    });
  }

  const summary = paymentMethod ? summarizePaymentMethod(paymentMethod) : null;

  return {
    applicationId,
    customerId,
    setupIntentId: setupIntent?.id ?? null,
    paymentMethodId: paymentMethod?.id ?? null,
    paymentMethodType: summary?.type ?? null,
    paymentMethodSummary: summary?.summary ?? null,
    complete: Boolean(complete && paymentMethod?.id),
  };
}

export async function createMembershipSubscription(options: {
  application: Application;
}): Promise<{ subscriptionId: string; chargeStatus: string }> {
  if (!options.application.stripe_customer_id || !options.application.stripe_payment_method_id) {
    throw new Error("This application does not have a saved payment method.");
  }
  const stripe = getStripe();
  const subscription = await stripe.subscriptions.create(
    {
      customer: options.application.stripe_customer_id,
      items: [{ price: getStripePriceId() }],
      default_payment_method: options.application.stripe_payment_method_id,
      collection_method: "charge_automatically",
      payment_behavior: "allow_incomplete",
      metadata: {
        application_id: options.application.id,
        product: "bookclub_membership",
      },
      expand: ["latest_invoice"],
    },
    { idempotencyKey: `bookclub-approve-${options.application.id}` },
  );

  const invoice =
    typeof subscription.latest_invoice === "object" && subscription.latest_invoice
      ? subscription.latest_invoice
      : null;
  const invoiceStatus = invoice?.status ?? null;
  const subscriptionStatus = subscription.status;

  if (subscriptionStatus === "incomplete_expired" || invoiceStatus === "void") {
    throw new Error("The membership charge could not be completed.");
  }

  if (subscriptionStatus === "incomplete" && invoiceStatus !== "paid") {
    const paymentState = invoice && "payments" in invoice ? "open" : invoiceStatus;
    if (paymentState === "open" || invoiceStatus === "open") {
      // ACH and other delayed methods can leave the first invoice open while payment processes.
      if (options.application.payment_method_type === "us_bank_account") {
        return { subscriptionId: subscription.id, chargeStatus: "processing" };
      }
    }
    if (subscriptionStatus === "incomplete") {
      throw new Error(
        "Stripe could not complete the $25,000 charge. The application was left pending review.",
      );
    }
  }

  return {
    subscriptionId: subscription.id,
    chargeStatus: invoiceStatus === "paid" || subscriptionStatus === "active" ? "paid" : "processing",
  };
}

export async function detachPaymentMethod(paymentMethodId: string): Promise<void> {
  if (isPreviewMode() || paymentMethodId.startsWith("preview_")) return;
  const stripe = getStripe();
  try {
    await stripe.paymentMethods.detach(paymentMethodId);
  } catch {
    // Detach is hygiene only; decline still succeeds if Stripe already removed the method.
  }
}

export function stripeCustomerUrl(customerId: string, live: boolean): string {
  if (customerId.startsWith("preview_")) return "";
  return live
    ? `https://dashboard.stripe.com/customers/${customerId}`
    : `https://dashboard.stripe.com/test/customers/${customerId}`;
}
