import { requireAdminApi } from "@/lib/auth";
import { clientIp, isBrowserWriteAllowed, json } from "@/lib/http";
import { ensurePreviewMemberMail, listMembers } from "@/lib/members";
import { hitRateLimit } from "@/lib/rate-limit";
import { syncMemberMail } from "@/lib/resend-sync";

export async function POST(request: Request) {
  if (!isBrowserWriteAllowed(request)) {
    return json({ error: "Unable to sync members." }, 403);
  }
  const denied = await requireAdminApi();
  if (denied) return denied;
  if (await hitRateLimit(`admin-members-sync:${clientIp(request)}`, 8, 10 * 60 * 1000)) {
    return json({ error: "Please wait before syncing again." }, 429);
  }

  await ensurePreviewMemberMail();
  const sync = await syncMemberMail({ force: true });
  const payload = await listMembers();
  return json({
    ...payload,
    sync: {
      configured: sync.configured,
      warning: sync.warning,
      syncedAt: sync.syncedAt,
      sentSynced: sync.sentSynced,
      inboundSynced: sync.inboundSynced,
    },
  });
}
