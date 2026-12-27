import { adminPasswordConfigured, readAdminSession } from "@/lib/auth";
import { json } from "@/lib/http";
import { getAppMode, modeDetail, modeLabel } from "@/lib/mode";

export async function GET() {
  const mode = getAppMode();
  return json({
    authenticated: await readAdminSession(),
    adminConfigured: adminPasswordConfigured(),
    mode,
    label: modeLabel(mode),
    detail: modeDetail(mode),
  });
}
