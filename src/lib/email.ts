import { Resend } from "resend";
import type { Application } from "./applications";

export async function sendWelcomeEmail(application: Application): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const from = process.env.RESEND_FROM_EMAIL?.trim() ?? "";
  const replyTo =
    process.env.RESEND_REPLY_TO?.trim() || "club@bookend.vc";
  if (!apiKey || !from) return;

  const resend = new Resend(apiKey);
  const { data, error } = await resend.emails.send(
    {
      from,
      to: [application.email],
      replyTo,
      subject: "Welcome to BookClub",
      html: `
        <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1a1210; line-height: 1.6;">
          <p>Dear ${escapeHtml(application.full_name)},</p>
          <p>Your BookClub membership has been approved. Welcome.</p>
          <p>Your annual membership of $25,000 has been charged to the payment method on file. Our team will follow up directly with next steps.</p>
          <p>Bookend Ventures<br/>BookClub®</p>
        </div>
      `,
    },
    { idempotencyKey: `welcome-email/${application.id}` },
  );
  if (error) {
    console.error("Welcome email failed:", error.message);
    return;
  }
  if (data?.id) {
    const { upsertMemberEmail } = await import("./member-mail");
    await upsertMemberEmail({
      resendEmailId: data.id,
      recipientEmail: application.email,
      subject: "Welcome to BookClub",
      fromEmail: from,
      status: "sent",
      sentAt: new Date().toISOString(),
      lastEvent: "sent",
    });
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
