import assert from "node:assert/strict";
import test from "node:test";
import type { Letter } from "../src/features/prototype/model";
import {
  letterCategoryTags,
  summarizeAvailableCategories,
  summarizePostmanMine,
} from "../src/features/postman/summary";

function letterWithStatus(status: Letter["status"]): Letter {
  return { id: `L-${status}`, status } as Letter;
}

test("summarizePostmanMine counts toWrite and completed accurately", () => {
  const result = summarizePostmanMine([
    letterWithStatus("claimed"),
    letterWithStatus("assignment_pending"),
    letterWithStatus("revision"),
    letterWithStatus("review"),
    letterWithStatus("review"),
    letterWithStatus("shipping"),
  ]);

  assert.deepEqual(result, {
    total: 6,
    toWrite: 3,
    completed: 3,
  });
});

test("summarizePostmanMine returns all zeros for an empty list", () => {
  assert.deepEqual(summarizePostmanMine([]), {
    total: 0,
    toWrite: 0,
    completed: 0,
  });
});

test("summarizeAvailableCategories returns only categories with at least 1 letter in standard order plus custom staff labels", () => {
  const letters = [
    {
      id: "L-1",
      category: "진로 및 취업",
      keywords: ["진로 및 취업", "감정 및 마음건강"],
    },
    {
      id: "L-2",
      category: "학교",
      keywords: ["학교"],
    },
    {
      id: "L-3",
      category: "기타",
      keywords: ["진로 및 취업", "군입대 고민"],
    },
  ] as unknown as Letter[];

  assert.deepEqual(letterCategoryTags(letters[1]), ["학업 및 학교생활"]);
  assert.deepEqual(summarizeAvailableCategories(letters), [
    { name: "학업 및 학교생활", count: 1 },
    { name: "진로 및 취업", count: 2 },
    { name: "감정 및 마음건강", count: 1 },
    { name: "군입대 고민", count: 1 },
  ]);
  assert.deepEqual(summarizeAvailableCategories([]), []);
});
