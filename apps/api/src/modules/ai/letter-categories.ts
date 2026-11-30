export const STANDARD_LETTER_CATEGORIES = [
  "학업 및 학교생활",
  "진로 및 취업",
  "직장 및 사회생활",
  "건강",
  "가족",
  "연애 및 이별",
  "친구 및 대인관계",
  "감정 및 마음건강",
  "경제 및 생활",
  "상실·애도",
  "기타",
] as const;

export type StandardLetterCategory =
  (typeof STANDARD_LETTER_CATEGORIES)[number];

const STANDARD_SET: ReadonlySet<string> = new Set(STANDARD_LETTER_CATEGORIES);

const LEGACY_CATEGORY_MAP: Record<string, StandardLetterCategory> = {
  학교: "학업 및 학교생활",
  학업: "학업 및 학교생활",
  진로: "진로 및 취업",
  취업: "진로 및 취업",
  직장: "직장 및 사회생활",
  사회생활: "직장 및 사회생활",
  건강: "건강",
  가족: "가족",
  연애: "연애 및 이별",
  이별: "연애 및 이별",
  관계: "친구 및 대인관계",
  인간관계: "친구 및 대인관계",
  대인관계: "친구 및 대인관계",
  친구: "친구 및 대인관계",
  감정: "감정 및 마음건강",
  마음건강: "감정 및 마음건강",
  경제: "경제 및 생활",
  생활: "경제 및 생활",
  상실: "상실·애도",
  애도: "상실·애도",
  "상실 및 애도": "상실·애도",
  "상실/애도": "상실·애도",
  기타: "기타",
};

export function normalizeSingleLetterCategory(
  value?: string | null,
): StandardLetterCategory | null {
  const cleaned = (value ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  if (STANDARD_SET.has(cleaned)) return cleaned as StandardLetterCategory;
  if (cleaned in LEGACY_CATEGORY_MAP) return LEGACY_CATEGORY_MAP[cleaned];
  return null;
}

export function normalizeLetterCategories(
  raw?: readonly string[] | null,
  fallbackToEtc = true,
  maxItems = 3,
): StandardLetterCategory[] {
  const normalized: StandardLetterCategory[] = [];
  for (const item of raw ?? []) {
    const mapped = normalizeSingleLetterCategory(item);
    if (mapped && !normalized.includes(mapped)) {
      normalized.push(mapped);
    }
  }
  const specific = normalized.filter((c) => c !== "기타");
  if (specific.length > 0) return specific.slice(0, maxItems);
  if (normalized.includes("기타") || fallbackToEtc) return ["기타"];
  return [];
}
