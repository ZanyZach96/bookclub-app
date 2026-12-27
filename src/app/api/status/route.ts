import { json } from "@/lib/http";
import { getAppMode, modeDetail, modeLabel } from "@/lib/mode";
import { adminPasswordConfigured } from "@/lib/auth";

export async function GET() {
  const mode = getAppMode();
  return json({
    mode,
    label: modeLabel(mode),
    detail: modeDetail(mode),
    adminConfigured: adminPasswordConfigured(),
  });
}
