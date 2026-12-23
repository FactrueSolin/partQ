import test from "node:test";
import assert from "node:assert/strict";
import { cardTitle, shareUrl, categoryName, levelName } from "../lib/cards.ts";

const Q = (overrides = {}) => ({
  id: 1,
  category: "party",
  level: 1,
  question: "",
  topic: "",
  added_at: "2026-12-23",
  updated_at: "",
  ...overrides,
});

test("cardTitle：剥离全角/半角括号注释", () => {
  assert.equal(cardTitle(Q({ question: "你会选谁？（认真回答）" })), "你会选谁？");
  assert.equal(cardTitle(Q({ question: "abc(注释)def" })), "abcdef");
});

test("cardTitle：剥空时回退题干原文", () => {
  assert.equal(cardTitle(Q({ question: "（全是注释）" })), "（全是注释）");
});

test("cardTitle：超 30 字（码点）截断加省略号", () => {
  assert.equal(cardTitle(Q({ question: "a".repeat(31) })), "a".repeat(30) + "…");
  assert.equal(cardTitle(Q({ question: "a".repeat(30) })), "a".repeat(30));
});

test("shareUrl：updated_at 非空时附加 ?v=", () => {
  assert.equal(shareUrl(Q({ id: 17 }), "https://example.cn"), "https://example.cn/q/17");
  assert.equal(
    shareUrl(Q({ id: 17, updated_at: "2026-12-24" }), "https://example.cn"),
    "https://example.cn/q/17?v=2026-12-24",
  );
});

test("categoryName / levelName 显示名映射", () => {
  assert.equal(categoryName("party"), "聚会");
  assert.equal(categoryName("couple"), "情侣");
  assert.equal(categoryName("bros"), "兄弟");
  assert.equal(categoryName("xxx"), "未知");
  assert.equal(levelName(1), "初级");
  assert.equal(levelName(2), "中级");
  assert.equal(levelName(3), "高级");
  assert.equal(levelName(9), "未知");
});
