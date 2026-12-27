import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { isPreviewMode } from "./mode";
import type { ApplicationInput } from "./validation";

export type ApplicationStatus =
  | "awaiting_payment_setup"
  | "pending_review"
  | "approved"
  | "declined";

export type Application = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  linkedin_or_website: string;
  role_organization: string;
  referral: string | null;
  accredited_confirmed: boolean;
  average_check_size: string | null;
  preferred_rounds: string | null;
  preferred_sectors: string | null;
  preferred_sectors_other: string | null;
  note: string | null;
  status: ApplicationStatus;
  stripe_customer_id: string | null;
  stripe_checkout_session_id: string | null;
  stripe_setup_intent_id: string | null;
  stripe_payment_method_id: string | null;
  payment_method_type: string | null;
  payment_method_summary: string | null;
  stripe_subscription_id: string | null;
  charge_status: string | null;
  is_sample: boolean;
  created_at: string;
  payment_setup_at: string | null;
  approved_at: string | null;
  declined_at: string | null;
  updated_at: string;
};

const SAMPLE_APPLICATIONS: Array<
  Omit<Application, "created_at" | "updated_at" | "payment_setup_at"> & {
    hoursAgo: number;
  }
> = [
  {
    id: "sample-amelia-hart",
    full_name: "Amelia Hart",
    email: "amelia.hart@example.com",
    phone: "+1 415 555 0148",
    linkedin_or_website: "https://www.linkedin.com/in/example-amelia-hart",
    role_organization: "Managing Partner, Northline Capital",
    referral: "Introduced by a current BookClub member",
    accredited_confirmed: true,
    average_check_size: "$100K–$250K",
    preferred_rounds: JSON.stringify(["Seed", "Series A"]),
    preferred_sectors: JSON.stringify(["Defense / Aerospace", "Hardware / Robotics"]),
    preferred_sectors_other: null,
    note: "I want a quieter room of operators and LPs who diligence in the open, and I can help founders with go-to-market in regulated industries.",
    status: "pending_review",
    stripe_customer_id: "preview_cus_amelia",
    stripe_checkout_session_id: "preview_cs_amelia",
    stripe_setup_intent_id: "preview_seti_amelia",
    stripe_payment_method_id: "preview_pm_amelia",
    payment_method_type: "card",
    payment_method_summary: "Visa •••• 4242",
    stripe_subscription_id: null,
    charge_status: null,
    is_sample: true,
    approved_at: null,
    declined_at: null,
    hoursAgo: 5,
  },
  {
    id: "sample-julian-okonkwo",
    full_name: "Julian Okonkwo",
    email: "julian.okonkwo@example.com",
    phone: "+1 212 555 0194",
    linkedin_or_website: "https://julianokonkwo.example.com",
    role_organization: "Principal, Harbor & Pine",
    referral: "Bookend Ventures briefing",
    accredited_confirmed: true,
    average_check_size: "$250K–$500K",
    preferred_rounds: JSON.stringify(["Series A", "Series B"]),
    preferred_sectors: JSON.stringify(["Fintech", "Enterprise / SaaS"]),
    preferred_sectors_other: null,
    note: "Looking for co-investors who will actually show up for portfolio companies after the wire clears.",
    status: "pending_review",
    stripe_customer_id: "preview_cus_julian",
    stripe_checkout_session_id: "preview_cs_julian",
    stripe_setup_intent_id: "preview_seti_julian",
    stripe_payment_method_id: "preview_pm_julian",
    payment_method_type: "us_bank_account",
    payment_method_summary: "Chase •••• 6789",
    stripe_subscription_id: null,
    charge_status: null,
    is_sample: true,
    approved_at: null,
    declined_at: null,
    hoursAgo: 18,
  },
  {
    id: "sample-priya-sen",
    full_name: "Priya Sen",
    email: "priya.sen@example.com",
    phone: null,
    linkedin_or_website: "https://www.linkedin.com/in/example-priya-sen",
    role_organization: "Family office, Sen Holdings",
    referral: "Heard about BookClub at a founder dinner",
    accredited_confirmed: true,
    average_check_size: "$1M+",
    preferred_rounds: JSON.stringify(["Series B", "Series C", "Series D+ / Growth"]),
    preferred_sectors: JSON.stringify(["AI / ML", "Healthcare / Bio"]),
    preferred_sectors_other: null,
    note: "I allocate to early deep-tech and want a membership that treats LPs as contributors.",
    status: "approved",
    stripe_customer_id: "preview_cus_priya",
    stripe_checkout_session_id: "preview_cs_priya",
    stripe_setup_intent_id: "preview_seti_priya",
    stripe_payment_method_id: "preview_pm_priya",
    payment_method_type: "card",
    payment_method_summary: "Mastercard •••• 4444",
    stripe_subscription_id: "preview_sub_priya",
    charge_status: "simulated",
    is_sample: true,
    approved_at: new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString(),
    declined_at: null,
    hoursAgo: 40,
  },
  {
    id: "sample-noah-ellison",
    full_name: "Noah Ellison",
    email: "noah.ellison@example.com",
    phone: "+1 650 555 0112",
    linkedin_or_website: "https://www.linkedin.com/in/example-noah-ellison",
    role_organization: "Independent investor",
    referral: null,
    accredited_confirmed: true,
    average_check_size: "$25K–$50K",
    preferred_rounds: JSON.stringify(["Pre-Seed", "Seed"]),
    preferred_sectors: JSON.stringify(["Consumer", "Other / specify"]),
    preferred_sectors_other: "Climate software",
    note: "Exploring membership after a conversation with a portfolio founder.",
    status: "declined",
    stripe_customer_id: "preview_cus_noah",
    stripe_checkout_session_id: "preview_cs_noah",
    stripe_setup_intent_id: "preview_seti_noah",
    stripe_payment_method_id: "preview_pm_noah",
    payment_method_type: "card",
    payment_method_summary: "Visa •••• 1881",
    stripe_subscription_id: null,
    charge_status: "none",
    is_sample: true,
    approved_at: null,
    declined_at: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
    hoursAgo: 52,
  },
];

function asIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function mapRow(row: Record<string, unknown>): Application {
  return {
    id: String(row.id),
    full_name: String(row.full_name),
    email: String(row.email),
    phone: row.phone ? String(row.phone) : null,
    linkedin_or_website: String(row.linkedin_or_website),
    role_organization: String(row.role_organization),
    referral: row.referral ? String(row.referral) : null,
    accredited_confirmed: Boolean(row.accredited_confirmed),
    average_check_size: row.average_check_size ? String(row.average_check_size) : null,
    preferred_rounds: row.preferred_rounds ? String(row.preferred_rounds) : null,
    preferred_sectors: row.preferred_sectors ? String(row.preferred_sectors) : null,
    preferred_sectors_other: row.preferred_sectors_other
      ? String(row.preferred_sectors_other)
      : null,
    note: row.note ? String(row.note) : null,
    status: row.status as ApplicationStatus,
    stripe_customer_id: row.stripe_customer_id ? String(row.stripe_customer_id) : null,
    stripe_checkout_session_id: row.stripe_checkout_session_id
      ? String(row.stripe_checkout_session_id)
      : null,
    stripe_setup_intent_id: row.stripe_setup_intent_id
      ? String(row.stripe_setup_intent_id)
      : null,
    stripe_payment_method_id: row.stripe_payment_method_id
      ? String(row.stripe_payment_method_id)
      : null,
    payment_method_type: row.payment_method_type ? String(row.payment_method_type) : null,
    payment_method_summary: row.payment_method_summary
      ? String(row.payment_method_summary)
      : null,
    stripe_subscription_id: row.stripe_subscription_id
      ? String(row.stripe_subscription_id)
      : null,
    charge_status: row.charge_status ? String(row.charge_status) : null,
    is_sample: Boolean(row.is_sample),
    created_at: asIso(row.created_at) ?? new Date().toISOString(),
    payment_setup_at: asIso(row.payment_setup_at),
    approved_at: asIso(row.approved_at),
    declined_at: asIso(row.declined_at),
    updated_at: asIso(row.updated_at) ?? new Date().toISOString(),
  };
}

export async function ensurePreviewSamples(): Promise<void> {
  if (!isPreviewMode()) return;
  const existing = await sql<{ id: string }>(
    "select id from applications where is_sample = true limit 1",
  );
  if (existing.length > 0) {
    await backfillSampleProfiles();
    return;
  }

  for (const sample of SAMPLE_APPLICATIONS) {
    const created = new Date(Date.now() - sample.hoursAgo * 60 * 60 * 1000).toISOString();
    await sql(
      `insert into applications (
        id, full_name, email, phone, linkedin_or_website, role_organization, referral,
        accredited_confirmed, average_check_size, preferred_rounds, preferred_sectors,
        preferred_sectors_other, note, status, stripe_customer_id, stripe_checkout_session_id,
        stripe_setup_intent_id, stripe_payment_method_id, payment_method_type,
        payment_method_summary, stripe_subscription_id, charge_status, is_sample,
        created_at, payment_setup_at, approved_at, declined_at, updated_at
      ) values (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,true,$23,$23,$24,$25,$23
      ) on conflict (id) do nothing`,
      [
        sample.id,
        sample.full_name,
        sample.email,
        sample.phone,
        sample.linkedin_or_website,
        sample.role_organization,
        sample.referral,
        sample.accredited_confirmed,
        sample.average_check_size,
        sample.preferred_rounds,
        sample.preferred_sectors,
        sample.preferred_sectors_other,
        sample.note,
        sample.status,
        sample.stripe_customer_id,
        sample.stripe_checkout_session_id,
        sample.stripe_setup_intent_id,
        sample.stripe_payment_method_id,
        sample.payment_method_type,
        sample.payment_method_summary,
        sample.stripe_subscription_id,
        sample.charge_status,
        created,
        sample.approved_at,
        sample.declined_at,
      ],
    );
  }
}

async function backfillSampleProfiles(): Promise<void> {
  for (const sample of SAMPLE_APPLICATIONS) {
    await sql(
      `update applications set
        average_check_size = coalesce(average_check_size, $2),
        preferred_rounds = coalesce(preferred_rounds, $3),
        preferred_sectors = coalesce(preferred_sectors, $4),
        preferred_sectors_other = coalesce(preferred_sectors_other, $5),
        updated_at = now()
      where id = $1 and is_sample = true`,
      [
        sample.id,
        sample.average_check_size,
        sample.preferred_rounds,
        sample.preferred_sectors,
        sample.preferred_sectors_other,
      ],
    );
  }
}

export async function createApplication(input: ApplicationInput): Promise<Application> {
  const id = randomUUID();
  const rows = await sql<Record<string, unknown>>(
    `insert into applications (
      id, full_name, email, phone, linkedin_or_website, role_organization, referral,
      accredited_confirmed, average_check_size, preferred_rounds, preferred_sectors,
      preferred_sectors_other, note, status
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'awaiting_payment_setup')
    returning *`,
    [
      id,
      input.fullName,
      input.email,
      input.phone || null,
      input.linkedinOrWebsite,
      input.roleOrganization,
      input.referral || null,
      input.accreditedConfirmed,
      input.averageCheckSize,
      JSON.stringify(input.preferredRounds),
      JSON.stringify(input.preferredSectors),
      input.preferredSectorsOther || null,
      input.note || null,
    ],
  );
  return mapRow(rows[0]);
}

export async function getApplication(id: string): Promise<Application | null> {
  const rows = await sql<Record<string, unknown>>(
    "select * from applications where id = $1",
    [id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function getApplicationBySession(
  sessionId: string,
): Promise<Application | null> {
  const rows = await sql<Record<string, unknown>>(
    "select * from applications where stripe_checkout_session_id = $1",
    [sessionId],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function listApplications(): Promise<Application[]> {
  await ensurePreviewSamples();
  const preview = isPreviewMode();
  const rows = await sql<Record<string, unknown>>(
    preview
      ? "select * from applications order by created_at desc"
      : "select * from applications where is_sample = false order by created_at desc",
  );
  return rows.map(mapRow);
}

export async function updateApplication(
  id: string,
  patch: Partial<{
    status: ApplicationStatus;
    stripe_customer_id: string | null;
    stripe_checkout_session_id: string | null;
    stripe_setup_intent_id: string | null;
    stripe_payment_method_id: string | null;
    payment_method_type: string | null;
    payment_method_summary: string | null;
    stripe_subscription_id: string | null;
    charge_status: string | null;
    payment_setup_at: string | null;
    approved_at: string | null;
    declined_at: string | null;
  }>,
): Promise<Application | null> {
  const current = await getApplication(id);
  if (!current) return null;
  const next = { ...current, ...patch };
  const rows = await sql<Record<string, unknown>>(
    `update applications set
      status = $2,
      stripe_customer_id = $3,
      stripe_checkout_session_id = $4,
      stripe_setup_intent_id = $5,
      stripe_payment_method_id = $6,
      payment_method_type = $7,
      payment_method_summary = $8,
      stripe_subscription_id = $9,
      charge_status = $10,
      payment_setup_at = $11,
      approved_at = $12,
      declined_at = $13,
      updated_at = now()
    where id = $1
    returning *`,
    [
      id,
      next.status,
      next.stripe_customer_id,
      next.stripe_checkout_session_id,
      next.stripe_setup_intent_id,
      next.stripe_payment_method_id,
      next.payment_method_type,
      next.payment_method_summary,
      next.stripe_subscription_id,
      next.charge_status,
      next.payment_setup_at,
      next.approved_at,
      next.declined_at,
    ],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export function summarizeCounts(applications: Application[]) {
  return {
    awaitingPaymentSetup: applications.filter((a) => a.status === "awaiting_payment_setup")
      .length,
    pendingReview: applications.filter((a) => a.status === "pending_review").length,
    approved: applications.filter((a) => a.status === "approved").length,
    declined: applications.filter((a) => a.status === "declined").length,
  };
}
