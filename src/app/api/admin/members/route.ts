import { requireAdminApi } from "@/lib/auth";
import { json } from "@/lib/http";
import { ensurePreviewMemberMail, listMembers } from "@/lib/members";
import { getMailSyncStamp } from "@/lib/member-mail";
import { syncMemberMail } from "@/lib/resend-sync";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  await ensurePreviewMemberMail();
  const sync = await syncMemberMail();
  const payload = await listMembers();
  return json({
    ...payload,
    sync: {
      configured: sync.configured,
      warning: sync.warning,
      syncedAt: sync.syncedAt ?? (await getMailSyncStamp()),
    },
  });
}
