import { sql } from "./db";

export const CLUB_INBOXES = ["club@bookend.vc", "bookclub@club.bookend.vc"] as const;

export type MemberEmail = {
  resend_email_id: string;
  recipient_email: string;
  subject: string | null;
  from_email: string | null;
  status: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  opened_at: string | null;
  open_count: number;
  clicked_at: string | null;
  last_event: string | null;
  updated_at: string;
};

export type InboundEmail = {
  resend_email_id: string;
  from_email: string;
  from_name: string | null;
  to_emails: string;
  subject: string | null;
  text_body: string | null;
  html_body: string | null;
  received_at: string | null;
  source: string | null;
  thread_id: string | null;
};

function asIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function normalizeEmail(value: string): string {
  const trimmed = value.trim().toLowerCase();
  const angled = trimmed.match(/<([^>]+)>/);
  return (angled?.[1] ?? trimmed).trim().toLowerCase();
}

export function parseMailbox(value: string): { email: string; name: string | null } {
  const trimmed = value.trim();
  const angled = trimmed.match(/^(.*)<([^>]+)>$/);
  if (!angled) return { email: normalizeEmail(trimmed), name: null };
  const name = angled[1].replaceAll('"', "").trim();
  return { email: normalizeEmail(angled[2]), name: name || null };
}

export function isClubInbox(addresses: string[]): boolean {
  const normalized = addresses.map(normalizeEmail);
  return CLUB_INBOXES.some((inbox) => normalized.includes(inbox));
}

export function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function mapMemberEmail(row: Record<string, unknown>): MemberEmail {
  return {
    resend_email_id: String(row.resend_email_id),
    recipient_email: String(row.recipient_email),
    subject: row.subject ? String(row.subject) : null,
    from_email: row.from_email ? String(row.from_email) : null,
    status: row.status ? String(row.status) : null,
    sent_at: asIso(row.sent_at),
    delivered_at: asIso(row.delivered_at),
    opened_at: asIso(row.opened_at),
    open_count: Number(row.open_count ?? 0),
    clicked_at: asIso(row.clicked_at),
    last_event: row.last_event ? String(row.last_event) : null,
    updated_at: asIso(row.updated_at) ?? new Date().toISOString(),
  };
}

function mapInbound(row: Record<string, unknown>): InboundEmail {
  return {
    resend_email_id: String(row.resend_email_id),
    from_email: String(row.from_email),
    from_name: row.from_name ? String(row.from_name) : null,
    to_emails: String(row.to_emails),
    subject: row.subject ? String(row.subject) : null,
    text_body: row.text_body ? String(row.text_body) : null,
    html_body: row.html_body ? String(row.html_body) : null,
    received_at: asIso(row.received_at),
    source: row.source ? String(row.source) : null,
    thread_id: row.thread_id ? String(row.thread_id) : null,
  };
}

export async function upsertMemberEmail(input: {
  resendEmailId: string;
  recipientEmail: string;
  subject?: string | null;
  fromEmail?: string | null;
  status?: string | null;
  sentAt?: string | null;
  deliveredAt?: string | null;
  openedAt?: string | null;
  openCount?: number | null;
  clickedAt?: string | null;
  lastEvent?: string | null;
}): Promise<void> {
  const recipient = normalizeEmail(input.recipientEmail);
  if (!recipient || !input.resendEmailId) return;
  await sql(
    `insert into member_emails (
      resend_email_id, recipient_email, subject, from_email, status, sent_at,
      delivered_at, opened_at, open_count, clicked_at, last_event, updated_at
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())
    on conflict (resend_email_id) do update set
      recipient_email = excluded.recipient_email,
      subject = coalesce(excluded.subject, member_emails.subject),
      from_email = coalesce(excluded.from_email, member_emails.from_email),
      status = coalesce(excluded.status, member_emails.status),
      sent_at = coalesce(excluded.sent_at, member_emails.sent_at),
      delivered_at = coalesce(excluded.delivered_at, member_emails.delivered_at),
      opened_at = coalesce(excluded.opened_at, member_emails.opened_at),
      open_count = greatest(member_emails.open_count, coalesce(excluded.open_count, 0)),
      clicked_at = coalesce(excluded.clicked_at, member_emails.clicked_at),
      last_event = coalesce(excluded.last_event, member_emails.last_event),
      updated_at = now()`,
    [
      input.resendEmailId,
      recipient,
      input.subject ?? null,
      input.fromEmail ?? null,
      input.status ?? null,
      input.sentAt ?? null,
      input.deliveredAt ?? null,
      input.openedAt ?? null,
      input.openCount ?? 0,
      input.clickedAt ?? null,
      input.lastEvent ?? null,
    ],
  );
}

export async function recordEmailEvent(input: {
  resendEmailId: string;
  recipientEmail?: string | null;
  subject?: string | null;
  fromEmail?: string | null;
  event: string;
  occurredAt: string;
}): Promise<void> {
  const existing = await sql<Record<string, unknown>>(
    "select * from member_emails where resend_email_id = $1",
    [input.resendEmailId],
  );
  const current = existing[0] ? mapMemberEmail(existing[0]) : null;
  const recipient = normalizeEmail(input.recipientEmail || current?.recipient_email || "");
  if (!recipient) return;

  const opened = input.event === "opened" || input.event === "clicked";
  await upsertMemberEmail({
    resendEmailId: input.resendEmailId,
    recipientEmail: recipient,
    subject: input.subject ?? current?.subject,
    fromEmail: input.fromEmail ?? current?.from_email,
    status: input.event,
    sentAt: current?.sent_at ?? input.occurredAt,
    deliveredAt:
      input.event === "delivered" ? input.occurredAt : current?.delivered_at,
    openedAt: opened ? current?.opened_at ?? input.occurredAt : current?.opened_at,
    openCount: opened ? (current?.open_count ?? 0) + 1 : current?.open_count ?? 0,
    clickedAt: input.event === "clicked" ? input.occurredAt : current?.clicked_at,
    lastEvent: input.event,
  });
}

export async function upsertInboundEmail(input: {
  resendEmailId: string;
  fromEmail: string;
  fromName?: string | null;
  toEmails: string[];
  subject?: string | null;
  textBody?: string | null;
  htmlBody?: string | null;
  receivedAt?: string | null;
  rawJson?: string | null;
  source?: "resend" | "gmail";
  threadId?: string | null;
}): Promise<"inserted" | "updated" | "skipped"> {
  const fromEmail = normalizeEmail(input.fromEmail);
  if (!fromEmail || !input.resendEmailId) return "skipped";
  const existing = await sql<{ resend_email_id: string }>(
    "select resend_email_id from inbound_emails where resend_email_id = $1",
    [input.resendEmailId],
  );
  const textBody =
    input.textBody?.trim() ||
    (input.htmlBody ? stripHtml(input.htmlBody) : null);
  await sql(
    `insert into inbound_emails (
      resend_email_id, from_email, from_name, to_emails, subject, text_body,
      html_body, received_at, raw_json, source, thread_id, updated_at
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())
    on conflict (resend_email_id) do update set
      from_email = excluded.from_email,
      from_name = coalesce(excluded.from_name, inbound_emails.from_name),
      to_emails = excluded.to_emails,
      subject = coalesce(excluded.subject, inbound_emails.subject),
      text_body = coalesce(excluded.text_body, inbound_emails.text_body),
      html_body = coalesce(excluded.html_body, inbound_emails.html_body),
      received_at = coalesce(excluded.received_at, inbound_emails.received_at),
      raw_json = coalesce(excluded.raw_json, inbound_emails.raw_json),
      source = coalesce(excluded.source, inbound_emails.source),
      thread_id = coalesce(excluded.thread_id, inbound_emails.thread_id),
      updated_at = now()`,
    [
      input.resendEmailId,
      fromEmail,
      input.fromName ?? null,
      input.toEmails.map(normalizeEmail).filter(Boolean).join(", "),
      input.subject ?? null,
      textBody,
      input.htmlBody ?? null,
      input.receivedAt ?? null,
      input.rawJson ?? null,
      input.source ?? "resend",
      input.threadId ?? null,
    ],
  );
  return existing.length > 0 ? "updated" : "inserted";
}

export async function listMemberEmails(recipientEmail: string): Promise<MemberEmail[]> {
  const rows = await sql<Record<string, unknown>>(
    "select * from member_emails where recipient_email = $1 order by sent_at desc nulls last, updated_at desc",
    [normalizeEmail(recipientEmail)],
  );
  return rows.map(mapMemberEmail);
}

export async function listInboundFrom(fromEmail: string): Promise<InboundEmail[]> {
  const rows = await sql<Record<string, unknown>>(
    "select * from inbound_emails where lower(from_email) = $1 order by received_at desc nulls last",
    [normalizeEmail(fromEmail)],
  );
  return rows.map(mapInbound);
}

export async function listAllMemberEmails(): Promise<MemberEmail[]> {
  const rows = await sql<Record<string, unknown>>(
    "select * from member_emails order by sent_at desc nulls last",
  );
  return rows.map(mapMemberEmail);
}

export async function listAllInboundEmails(): Promise<InboundEmail[]> {
  const rows = await sql<Record<string, unknown>>(
    "select * from inbound_emails order by received_at desc nulls last",
  );
  return rows.map(mapInbound);
}

export async function getMailSyncStamp(): Promise<string | null> {
  const rows = await sql<{ value: string }>(
    "select value from app_kv where key = $1",
    ["member_mail_synced_at"],
  );
  return rows[0]?.value ?? null;
}

export async function setMailSyncStamp(value: string): Promise<void> {
  await sql(
    `insert into app_kv (key, value, updated_at) values ($1, $2, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    ["member_mail_synced_at", value],
  );
}
