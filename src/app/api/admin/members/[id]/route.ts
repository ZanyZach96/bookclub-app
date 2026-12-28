import { requireAdminApi } from "@/lib/auth";
import { json } from "@/lib/http";
import { ensurePreviewMemberMail, getMemberDetail } from "@/lib/members";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  await ensurePreviewMemberMail();
  const { id } = await context.params;
  const member = await getMemberDetail(id);
  if (!member) return json({ error: "Member not found." }, 404);
  return json({ member });
}
