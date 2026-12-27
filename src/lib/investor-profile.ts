export const CHECK_SIZES = [
  "< $25K",
  "$25K–$50K",
  "$50K–$100K",
  "$100K–$250K",
  "$250K–$500K",
  "$500K–$1M",
  "$1M+",
] as const;

export const ROUND_OPTIONS = [
  "Pre-Seed",
  "Seed",
  "Series A",
  "Series B",
  "Series C",
  "Series D+ / Growth",
] as const;

export const SECTOR_OPTIONS = [
  "AI / ML",
  "Defense / Aerospace",
  "Fintech",
  "Consumer",
  "Enterprise / SaaS",
  "Healthcare / Bio",
  "Energy / Climate",
  "Hardware / Robotics",
  "Crypto / Web3",
  "Sector Agnostic",
  "Other / specify",
] as const;

export type CheckSize = (typeof CHECK_SIZES)[number];
export type RoundOption = (typeof ROUND_OPTIONS)[number];
export type SectorOption = (typeof SECTOR_OPTIONS)[number];

export function parseStoredList(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string" && item.trim() !== "");
    }
  } catch {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export function formatProfileList(
  values: string[],
  other?: string | null,
): string {
  const labels = values.map((value) =>
    value === "Other / specify" && other ? `Other: ${other}` : value,
  );
  return labels.length > 0 ? labels.join(", ") : "—";
}
