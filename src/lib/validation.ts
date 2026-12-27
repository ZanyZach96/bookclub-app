import {
  CHECK_SIZES,
  ROUND_OPTIONS,
  SECTOR_OPTIONS,
} from "./investor-profile";

export type ApplicationInput = {
  fullName: string;
  email: string;
  phone: string;
  linkedinOrWebsite: string;
  roleOrganization: string;
  referral: string;
  accreditedConfirmed: boolean;
  note: string;
  companyWebsite: string;
  averageCheckSize: string;
  preferredRounds: string[];
  preferredSectors: string[];
  preferredSectorsOther: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max);
}

function cleanList(value: unknown, allowed: readonly string[]): string[] {
  const source = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const unique: string[] = [];
  for (const item of source) {
    const cleaned = clean(item, 80);
    if (allowed.includes(cleaned) && !unique.includes(cleaned)) unique.push(cleaned);
  }
  return unique;
}

export function parseApplicationInput(body: unknown):
  | { ok: true; data: ApplicationInput }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Please complete the application form." };
  }
  const raw = body as Record<string, unknown>;
  const data: ApplicationInput = {
    fullName: clean(raw.fullName, 120),
    email: clean(raw.email, 200).toLowerCase(),
    phone: clean(raw.phone, 40),
    linkedinOrWebsite: clean(raw.linkedinOrWebsite, 300),
    roleOrganization: clean(raw.roleOrganization, 200),
    referral: clean(raw.referral, 300),
    accreditedConfirmed: raw.accreditedConfirmed === true,
    note: clean(raw.note, 2000),
    companyWebsite: clean(raw.companyWebsite, 200),
    averageCheckSize: clean(raw.averageCheckSize, 40),
    preferredRounds: cleanList(raw.preferredRounds, ROUND_OPTIONS),
    preferredSectors: cleanList(raw.preferredSectors, SECTOR_OPTIONS),
    preferredSectorsOther: clean(raw.preferredSectorsOther, 200),
  };

  if (data.companyWebsite) {
    return { ok: false, error: "Unable to submit this application." };
  }
  if (data.fullName.length < 2) {
    return { ok: false, error: "Please enter your full name." };
  }
  if (!EMAIL_RE.test(data.email)) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  if (data.linkedinOrWebsite.length < 3) {
    return { ok: false, error: "Please enter a LinkedIn profile or website." };
  }
  if (data.roleOrganization.length < 2) {
    return { ok: false, error: "Please enter your role, organization, or fund." };
  }
  if (!CHECK_SIZES.includes(data.averageCheckSize as (typeof CHECK_SIZES)[number])) {
    return { ok: false, error: "Please select your average check size." };
  }
  if (data.preferredRounds.length === 0) {
    return { ok: false, error: "Please select at least one preferred round or stage." };
  }
  if (data.preferredSectors.length === 0) {
    return { ok: false, error: "Please select at least one preferred sector." };
  }
  if (
    data.preferredSectors.includes("Other / specify") &&
    data.preferredSectorsOther.length < 2
  ) {
    return { ok: false, error: "Please specify the other sector." };
  }
  if (!data.preferredSectors.includes("Other / specify")) {
    data.preferredSectorsOther = "";
  }
  if (!data.accreditedConfirmed) {
    return {
      ok: false,
      error: "Please confirm that you are an accredited investor or qualified purchaser.",
    };
  }
  return { ok: true, data };
}

export function publicHttpUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}
