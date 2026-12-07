import assert from "node:assert/strict";
import test from "node:test";
import {
  browserPostmanId,
  isAnonymousPostmanId,
  postmanLabel,
} from "../src/features/prototype/postman-identity";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

test("each browser keeps a stable and separate anonymous postman owner", () => {
  const first = memoryStorage();
  const second = memoryStorage();
  const firstId = browserPostmanId("", first);
  const secondId = browserPostmanId("", second);
  assert.ok(isAnonymousPostmanId(firstId));
  assert.notEqual(firstId, secondId);
  assert.equal(browserPostmanId("", first), firstId);
  assert.equal(browserPostmanId(firstId, second), firstId);
  assert.equal(postmanLabel(firstId), "익명 우체부");
});

test("existing demo owner remains linked to its claims without exposing its name", () => {
  const storage = memoryStorage();
  assert.equal(browserPostmanId("시연 우체부 가", storage), "시연 우체부 가");
  assert.equal(postmanLabel("시연 우체부 가"), "익명 우체부");
  assert.equal(postmanLabel("시연 직원"), "시연 직원");
});
