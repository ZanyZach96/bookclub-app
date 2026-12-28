export type AppMode = "preview" | "test" | "live";

export function getStripeSecretKey(): string {
  return process.env.STRIPE_SECRET_KEY?.trim() ?? "";
}

export function getStripePriceId(): string {
  return (
    process.env.STRIPE_PRICE_ID?.trim() || "price_1Ur4BO5zk5EuzKI9FympQ3tg"
  );
}

export function getAppMode(): AppMode {
  const key = getStripeSecretKey();
  if (!key) return "preview";
  if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) return "live";
  return "test";
}

export function isPreviewMode(): boolean {
  return getAppMode() === "preview";
}

export function isPublished(): boolean {
  return (
    (process.env.CURSOR_APP_ID?.trim() ?? "") !== "" ||
    (process.env.VERCEL?.trim() ?? "") !== "" ||
    process.env.NODE_ENV === "production"
  );
}

export function modeLabel(mode: AppMode = getAppMode()): string {
  if (mode === "preview") return "Preview Mode";
  if (mode === "live") return "Stripe Live Mode";
  return "Stripe Test Mode";
}

export function modeDetail(mode: AppMode = getAppMode()): string {
  if (mode === "preview") {
    return "No Stripe key is configured. Payment setup is simulated, sample applications are shown, and Approve does not create a real charge.";
  }
  if (mode === "live") {
    return "A live Stripe key is configured. Approve & Charge will bill $25,000 to the saved payment method.";
  }
  return "A Stripe test key is configured. Approve & Charge uses Stripe test mode and does not move real money.";
}
