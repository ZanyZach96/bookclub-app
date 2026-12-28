import { Resend } from "resend";
import { isClubInbox, parseMailbox, recordEmailEvent, upsertInboundEmail } from "@/lib/member-mail";
import { fetchInboundEmail } from "@/lib/resend-sync";

export const runtime = "nodejs";

type ResendEvent = {
  type?: string;
  created_at?: string;
  data?: {
    email_id?: string;
    created_at?: string;
    from?: string;
    to?: string[];
    received_for?: string[];
    subject?: string;
  };
};

export async function POST(request: Request) {
  const payload = await request.text();
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim() ?? "";
  let event: ResendEvent;

  if (secret) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY?.trim() || "re_webhook");
      event = resend.webhooks.verify({
        payload,
        headers: {
          id: request.headers.get("svix-id") || "",
          timestamp: request.headers.get("svix-timestamp") || "",
          signature: request.headers.get("svix-signature") || "",
        },
        webhookSecret: secret,
      }) as ResendEvent;
    } catch {
      return new Response("Invalid signature", { status: 400 });
    }
  } else {
    try {
      event = JSON.parse(payload) as ResendEvent;
    } catch {
      return new Response("Invalid payload", { status: 400 });
    }
  }

  const type = event.type ?? "";
  const data = event.data ?? {};
  const occurredAt = event.created_at || data.created_at || new Date().toISOString();

  try {
    if (type === "email.received") {
      const emailId = data.email_id ?? "";
      if (emailId) {
        await fetchInboundEmail(emailId);
        const recipients = [...(data.to ?? []), ...(data.received_for ?? [])];
        if (isClubInbox(recipients) || recipients.length === 0) {
          const from = parseMailbox(data.from || "");
          if (from.email) {
            await upsertInboundEmail({
              resendEmailId: emailId,
              fromEmail: from.email,
              fromName: from.name,
              toEmails: recipients,
              subject: data.subject,
              receivedAt: occurredAt,
            });
          }
        }
      }
    } else if (
      type === "email.sent" ||
      type === "email.delivered" ||
      type === "email.opened" ||
      type === "email.clicked" ||
      type === "email.bounced" ||
      type === "email.complained"
    ) {
      const emailId = data.email_id ?? "";
      const recipients = data.to ?? [];
      const lastEvent = type.replace("email.", "");
      for (const recipient of recipients) {
        await recordEmailEvent({
          resendEmailId: recipients.length > 1 ? `${emailId}:${recipient}` : emailId,
          recipientEmail: recipient,
          subject: data.subject,
          fromEmail: data.from,
          event: lastEvent,
          occurredAt,
        });
      }
    }
  } catch {
    return new Response("Webhook handler failed", { status: 500 });
  }

  return new Response("ok", { status: 200 });
}
