import type Stripe from "stripe";
import { listApplications, type Application } from "./applications";
import {
  listAllInboundEmails,
  listAllMemberEmails,
  listInboundFrom,
  listMemberEmails,
  normalizeEmail,
  stripHtml,
  type InboundEmail,
  type MemberEmail,
} from "./member-mail";
import { getStripePriceId, isPreviewMode } from "./mode";
import { getStripe } from "./stripe";

const ACTIVE_STATUSES = new Set(["active", "trialing", "past_due"]);

export type MemberSummary = {
  id: string;
  name: string;
  email: string;
  roleOrganization: string;
  status: string;
  statusLabel: string;
  emailsReceived: number;
  emailsOpened: number;
  joinedAt: string | null;
  nextBillingAt: string | null;
  nextBillingLabel: string;
  replyCount: number;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  isSample: boolean;
};

export type MemberDetail = MemberSummary & {
  emails: Array<MemberEmail & { opened: boolean }>;
  responses: Array<InboundEmail & { body: string }>;
};

export type MembersPayload = {
  kpis: {
    activeMembers: number;
    emailsSent: number;
    averageOpenRate: number;
    inboundReplies: number;
  };
  members: MemberSummary[];
};

function unixToIso(value: number | null | undefined): string | null {
  if (!value) return null;
  return new Date(value * 1000).toISOString();
}

function addYear(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  return date.toISOString();
}

export function billingCountdown(iso: string | null, canceling: boolean): string {
  if (!iso) return "Not scheduled";
  const end = new Date(iso);
  if (Number.isNaN(end.getTime())) return "Not scheduled";
  const formatted = end.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  if (canceling) return `Cancels on ${formatted}`;
  const days = Math.ceil((end.getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return `Due ${formatted}`;
  if (days === 1) return `Tomorrow · ${formatted}`;
  return `In ${days} days · ${formatted}`;
}

function statusLabel(status: string, canceling: boolean): string {
  if (canceling) return "Canceling at period end";
  if (status === "past_due") return "Past Due";
  if (status === "trialing") return "Trialing";
  if (status === "active") return "Active";
  return status.replaceAll("_", " ");
}

function customerIdOf(subscription: Stripe.Subscription): string | null {
  return typeof subscription.customer === "string"
    ? subscription.customer
    : subscription.customer?.id ?? null;
}

function customerOf(
  subscription: Stripe.Subscription,
): Stripe.Customer | null {
  if (!subscription.customer || typeof subscription.customer === "string") {
    return null;
  }
  if ("deleted" in subscription.customer && subscription.customer.deleted) {
    return null;
  }
  return subscription.customer as Stripe.Customer;
}

function periodEnd(subscription: Stripe.Subscription): string | null {
  const itemEnd = subscription.items.data[0]?.current_period_end;
  return unixToIso(itemEnd ?? null);
}

function isBookClubSubscription(subscription: Stripe.Subscription): boolean {
  const priceId = getStripePriceId();
  const matchesPrice = subscription.items.data.some(
    (item) => item.price?.id === priceId,
  );
  const matchesProduct = subscription.metadata?.product === "bookclub_membership";
  return matchesPrice || matchesProduct;
}

async function listStripeMembers(): Promise<
  Array<{
    email: string;
    name: string;
    roleOrganization: string;
    status: string;
    canceling: boolean;
    joinedAt: string | null;
    nextBillingAt: string | null;
    customerId: string | null;
    subscriptionId: string;
  }>
> {
  if (isPreviewMode()) return [];
  const stripe = getStripe();
  const members: Array<{
    email: string;
    name: string;
    roleOrganization: string;
    status: string;
    canceling: boolean;
    joinedAt: string | null;
    nextBillingAt: string | null;
    customerId: string | null;
    subscriptionId: string;
  }> = [];

  for (const status of ["active", "trialing", "past_due"] as const) {
    let startingAfter: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const list = await stripe.subscriptions.list({
        status,
        limit: 100,
        expand: ["data.customer"],
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });
      for (const subscription of list.data) {
        if (!ACTIVE_STATUSES.has(subscription.status)) continue;
        if (!isBookClubSubscription(subscription)) continue;
        const customer = customerOf(subscription);
        const email = normalizeEmail(customer?.email || "");
        if (!email) continue;
        members.push({
          email,
          name: customer?.name?.trim() || email,
          roleOrganization:
            customer?.metadata?.role_organization ||
            customer?.metadata?.organization ||
            "",
          status: subscription.status,
          canceling: Boolean(subscription.cancel_at_period_end),
          joinedAt: unixToIso(subscription.start_date || subscription.created),
          nextBillingAt: periodEnd(subscription),
          customerId: customerIdOf(subscription),
          subscriptionId: subscription.id,
        });
      }
      if (!list.has_more || list.data.length === 0) break;
      startingAfter = list.data[list.data.length - 1]?.id;
      if (!startingAfter) break;
    }
  }
  return members;
}

function localMembers(applications: Application[]) {
  return applications.filter((application) => application.status === "approved");
}

export async function listMembers(): Promise<MembersPayload> {
  const applications = await listApplications();
  const approved = localMembers(applications);
  const emails = await listAllMemberEmails();
  const inbound = await listAllInboundEmails();

  const byEmail = new Map<string, MemberSummary>();
  const byCustomer = new Map<string, string>();

  const upsert = (member: MemberSummary) => {
    const email = normalizeEmail(member.email);
    const existingEmail = byEmail.get(email);
    const existingCustomer = member.stripeCustomerId
      ? byCustomer.get(member.stripeCustomerId)
      : undefined;
    const current = existingEmail || (existingCustomer ? byEmail.get(existingCustomer) : undefined);
    const next: MemberSummary = current
      ? {
          ...current,
          ...member,
          name: member.name || current.name,
          roleOrganization: member.roleOrganization || current.roleOrganization,
          joinedAt: member.joinedAt || current.joinedAt,
          nextBillingAt: member.nextBillingAt || current.nextBillingAt,
          stripeCustomerId: member.stripeCustomerId || current.stripeCustomerId,
          stripeSubscriptionId:
            member.stripeSubscriptionId || current.stripeSubscriptionId,
          isSample: current.isSample && member.isSample,
        }
      : { ...member, email };
    byEmail.set(email, next);
    if (next.stripeCustomerId) byCustomer.set(next.stripeCustomerId, email);
  };

  for (const application of approved) {
    const joinedAt = application.approved_at;
    upsert({
      id: encodeURIComponent(normalizeEmail(application.email)),
      name: application.full_name,
      email: application.email,
      roleOrganization: application.role_organization,
      status: "active",
      statusLabel: application.charge_status === "processing" ? "Payment processing" : "Active",
      emailsReceived: 0,
      emailsOpened: 0,
      joinedAt,
      nextBillingAt: addYear(joinedAt),
      nextBillingLabel: billingCountdown(addYear(joinedAt), false),
      replyCount: 0,
      stripeCustomerId: application.stripe_customer_id,
      stripeSubscriptionId: application.stripe_subscription_id,
      isSample: application.is_sample,
    });
  }

  try {
    const stripeMembers = await listStripeMembers();
    for (const member of stripeMembers) {
      upsert({
        id: encodeURIComponent(member.email),
        name: member.name,
        email: member.email,
        roleOrganization: member.roleOrganization,
        status: member.status,
        statusLabel: statusLabel(member.status, member.canceling),
        emailsReceived: 0,
        emailsOpened: 0,
        joinedAt: member.joinedAt,
        nextBillingAt: member.nextBillingAt,
        nextBillingLabel: billingCountdown(member.nextBillingAt, member.canceling),
        replyCount: 0,
        stripeCustomerId: member.customerId,
        stripeSubscriptionId: member.subscriptionId,
        isSample: false,
      });
    }
  } catch {
    // Local approved members still render if Stripe is unavailable.
  }

  const members = [...byEmail.values()].map((member) => {
    const received = emails.filter(
      (email) => email.recipient_email === normalizeEmail(member.email),
    );
    const replies = inbound.filter(
      (email) => normalizeEmail(email.from_email) === normalizeEmail(member.email),
    );
    return {
      ...member,
      emailsReceived: received.length,
      emailsOpened: received.filter((email) => email.open_count > 0 || email.opened_at)
        .length,
      replyCount: replies.length,
      nextBillingLabel: member.nextBillingLabel,
    };
  });

  members.sort((a, b) => a.name.localeCompare(b.name));

  const emailsSent = members.reduce((sum, member) => sum + member.emailsReceived, 0);
  const emailsOpened = members.reduce((sum, member) => sum + member.emailsOpened, 0);
  const inboundReplies = members.reduce((sum, member) => sum + member.replyCount, 0);

  return {
    kpis: {
      activeMembers: members.length,
      emailsSent,
      averageOpenRate: emailsSent === 0 ? 0 : Math.round((emailsOpened / emailsSent) * 100),
      inboundReplies,
    },
    members,
  };
}

export async function getMemberDetail(id: string): Promise<MemberDetail | null> {
  const email = normalizeEmail(decodeURIComponent(id));
  const { members } = await listMembers();
  const member = members.find((item) => normalizeEmail(item.email) === email);
  if (!member) return null;
  const emails = (await listMemberEmails(member.email)).map((item) => ({
    ...item,
    opened: item.open_count > 0 || Boolean(item.opened_at),
  }));
  const responses = (await listInboundFrom(member.email)).map((item) => ({
    ...item,
    body: item.text_body || (item.html_body ? stripHtml(item.html_body) : ""),
  }));
  return { ...member, emails, responses };
}

export async function ensurePreviewMemberMail(): Promise<void> {
  if (!isPreviewMode()) return;
  const existing = await listMemberEmails("priya.sen@example.com");
  if (existing.length > 0) return;
  const sentAt = new Date(Date.now() - 1000 * 60 * 60 * 20).toISOString();
  const openedAt = new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString();
  const { upsertMemberEmail, upsertInboundEmail } = await import("./member-mail");
  await upsertMemberEmail({
    resendEmailId: "preview_welcome_priya",
    recipientEmail: "priya.sen@example.com",
    subject: "Welcome to BookClub",
    fromEmail: "BookClub <club@bookend.vc>",
    status: "opened",
    sentAt,
    deliveredAt: sentAt,
    openedAt,
    openCount: 2,
    lastEvent: "opened",
  });
  await upsertMemberEmail({
    resendEmailId: "preview_briefing_priya",
    recipientEmail: "priya.sen@example.com",
    subject: "BookClub member briefing",
    fromEmail: "BookClub <club@bookend.vc>",
    status: "delivered",
    sentAt: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
    deliveredAt: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
    lastEvent: "delivered",
  });
  await upsertInboundEmail({
    resendEmailId: "preview_reply_priya",
    fromEmail: "priya.sen@example.com",
    fromName: "Priya Sen",
    toEmails: ["club@bookend.vc"],
    subject: "Re: Welcome to BookClub",
    textBody:
      "Thank you. I am glad to be in the room and happy to help founders with healthcare diligence.",
    receivedAt: new Date(Date.now() - 1000 * 60 * 60 * 16).toISOString(),
  });
}
