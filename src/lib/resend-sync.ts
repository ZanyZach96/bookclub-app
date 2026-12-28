import { Resend } from "resend";
import {
  CLUB_INBOXES,
  getMailSyncStamp,
  isClubInbox,
  parseMailbox,
  setMailSyncStamp,
  upsertInboundEmail,
  upsertMemberEmail,
} from "./member-mail";

const PAGE_LIMIT = 100;
const MAX_PAGES = 8;
const AUTO_SYNC_MS = 5 * 60 * 1000;

export type MailSyncResult = {
  configured: boolean;
  sentSynced: number;
  inboundSynced: number;
  warning: string | null;
  syncedAt: string | null;
};

function getResend(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  if (!apiKey) return null;
  return new Resend(apiKey);
}

function eventStatus(lastEvent: string | null | undefined): string {
  return lastEvent?.trim() || "sent";
}

async function syncSentEmails(resend: Resend): Promise<number> {
  let synced = 0;
  let after: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await resend.emails.list({
      limit: PAGE_LIMIT,
      ...(after ? { after } : {}),
    });
    if (error) throw new Error(error.message);
    const rows = data?.data ?? [];
    for (const email of rows) {
      const recipients = email.to ?? [];
      const lastEvent = email.last_event ?? "sent";
      const opened = lastEvent === "opened" || lastEvent === "clicked";
      for (const recipient of recipients) {
        await upsertMemberEmail({
          resendEmailId: recipients.length > 1 ? `${email.id}:${recipient}` : email.id,
          recipientEmail: recipient,
          subject: email.subject,
          fromEmail: email.from,
          status: eventStatus(lastEvent),
          sentAt: email.created_at,
          deliveredAt:
            lastEvent === "delivered" || opened ? email.created_at : null,
          openedAt: opened ? email.created_at : null,
          openCount: opened ? 1 : 0,
          clickedAt: lastEvent === "clicked" ? email.created_at : null,
          lastEvent,
        });
        synced += 1;
      }
    }
    if (!data?.has_more || rows.length === 0) break;
    after = rows[rows.length - 1]?.id;
    if (!after) break;
  }
  return synced;
}

async function syncInboundEmails(resend: Resend): Promise<{
  count: number;
  warning: string | null;
}> {
  let synced = 0;
  let after: string | undefined;
  try {
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const { data, error } = await resend.emails.receiving.list({
        limit: PAGE_LIMIT,
        to: [...CLUB_INBOXES],
        ...(after ? { after } : {}),
      });
      if (error) {
        return {
          count: synced,
          warning:
            "Resend receiving is unavailable for this API key. Inbound replies will appear after receiving is enabled.",
        };
      }
      const rows = data?.data ?? [];
      for (const email of rows) {
        const recipients = [...(email.to ?? []), ...(email.received_for ?? [])];
        if (!isClubInbox(recipients) && recipients.length > 0) continue;
        const detail = await resend.emails.receiving.get(email.id);
        const full = detail.data;
        const from = parseMailbox(full?.from || email.from);
        await upsertInboundEmail({
          resendEmailId: email.id,
          fromEmail: from.email,
          fromName: from.name,
          toEmails: recipients.length > 0 ? recipients : [...CLUB_INBOXES],
          subject: full?.subject || email.subject,
          textBody: full?.text ?? null,
          htmlBody: full?.html ?? null,
          receivedAt: full?.created_at || email.created_at,
          rawJson: JSON.stringify({
            id: email.id,
            from: email.from,
            to: email.to,
            subject: email.subject,
            created_at: email.created_at,
          }),
        });
        synced += 1;
      }
      if (!data?.has_more || rows.length === 0) break;
      after = rows[rows.length - 1]?.id;
      if (!after) break;
    }
    return { count: synced, warning: null };
  } catch {
    return {
      count: synced,
      warning:
        "Resend receiving could not be synced. Sent-mail history is still available.",
    };
  }
}

export async function syncMemberMail(options?: {
  force?: boolean;
}): Promise<MailSyncResult> {
  const resend = getResend();
  if (!resend) {
    return {
      configured: false,
      sentSynced: 0,
      inboundSynced: 0,
      warning: null,
      syncedAt: await getMailSyncStamp(),
    };
  }

  const last = await getMailSyncStamp();
  if (!options?.force && last) {
    const age = Date.now() - new Date(last).getTime();
    if (Number.isFinite(age) && age >= 0 && age < AUTO_SYNC_MS) {
      return {
        configured: true,
        sentSynced: 0,
        inboundSynced: 0,
        warning: null,
        syncedAt: last,
      };
    }
  }

  let sentSynced = 0;
  let inboundSynced = 0;
  let warning: string | null = null;
  try {
    sentSynced = await syncSentEmails(resend);
  } catch {
    warning = "Resend sent-mail sync failed. Showing stored email history.";
  }
  const inbound = await syncInboundEmails(resend);
  inboundSynced = inbound.count;
  warning = warning || inbound.warning;

  const syncedAt = new Date().toISOString();
  await setMailSyncStamp(syncedAt);
  return {
    configured: true,
    sentSynced,
    inboundSynced,
    warning,
    syncedAt,
  };
}

export async function fetchInboundEmail(emailId: string): Promise<void> {
  const resend = getResend();
  if (!resend) return;
  const { data, error } = await resend.emails.receiving.get(emailId);
  if (error || !data) return;
  const recipients = [...(data.to ?? []), ...(data.received_for ?? [])];
  if (!isClubInbox(recipients) && recipients.length > 0) return;
  const from = parseMailbox(data.from);
  await upsertInboundEmail({
    resendEmailId: data.id,
    fromEmail: from.email,
    fromName: from.name,
    toEmails: recipients.length > 0 ? recipients : [...CLUB_INBOXES],
    subject: data.subject,
    textBody: data.text,
    htmlBody: data.html,
    receivedAt: data.created_at,
    rawJson: JSON.stringify({
      id: data.id,
      from: data.from,
      to: data.to,
      subject: data.subject,
      created_at: data.created_at,
    }),
  });
}
