import { MembersApp } from "@/components/MembersApp";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { adminPasswordConfigured, readAdminSession } from "@/lib/auth";
import { ensurePreviewMemberMail, listMembers } from "@/lib/members";
import { getMailSyncStamp } from "@/lib/member-mail";
import { getAppMode, modeDetail, modeLabel } from "@/lib/mode";
import { syncMemberMail } from "@/lib/resend-sync";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const authenticated = await readAdminSession();
  const mode = getAppMode();
  let initialData = null;
  if (authenticated) {
    await ensurePreviewMemberMail();
    const sync = await syncMemberMail();
    const payload = await listMembers();
    initialData = {
      ...payload,
      sync: {
        configured: sync.configured,
        warning: sync.warning,
        syncedAt: sync.syncedAt ?? (await getMailSyncStamp()),
      },
    };
  }

  return (
    <>
      <SiteHeader />
      <main className="shell">
        <MembersApp
          initialSession={{
            authenticated,
            adminConfigured: adminPasswordConfigured(),
            mode,
            label: modeLabel(mode),
            detail: modeDetail(mode),
          }}
          initialData={initialData}
        />
      </main>
      <SiteFooter />
    </>
  );
}
