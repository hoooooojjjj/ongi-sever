import {
  categories,
  normalizeCategoryLabel,
  type Letter,
} from "../prototype/model";

export interface PostmanMineSummary {
  total: number;
  toWrite: number;
  completed: number;
}

export interface PostmanCategoryCount {
  name: string;
  count: number;
}

export function letterCategoryTags(letter: Letter): string[] {
  const raw = letter.keywords?.length ? letter.keywords : [letter.category];
  const tags: string[] = [];
  for (const item of raw) {
    const normalized = normalizeCategoryLabel(item);
    if (normalized && !tags.includes(normalized)) tags.push(normalized);
  }
  return tags.length ? tags : ["기타"];
}

export function summarizeAvailableCategories(
  letters: Letter[],
): PostmanCategoryCount[] {
  const counts = new Map<string, number>();
  for (const letter of letters) {
    for (const tag of letterCategoryTags(letter)) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  const ordered: PostmanCategoryCount[] = [];
  for (const std of categories) {
    const count = counts.get(std) ?? 0;
    if (count > 0) {
      ordered.push({ name: std, count });
      counts.delete(std);
    }
  }
  const extras = [...counts.entries()]
    .filter(([, count]) => count > 0)
    .sort(([a], [b]) => a.localeCompare(b, "ko"))
    .map(([name, count]) => ({ name, count }));
  return [...ordered, ...extras];
}

export function summarizePostmanMine(letters: Letter[]): PostmanMineSummary {
  let toWrite = 0;
  let completed = 0;

  for (const letter of letters) {
    if (
      letter.status === "revision" ||
      letter.status === "claimed" ||
      letter.status === "assignment_pending"
    ) {
      toWrite += 1;
    } else if (letter.status === "review" || letter.status === "shipping") {
      completed += 1;
    }
  }

  return {
    total: letters.length,
    toWrite,
    completed,
  };
}
