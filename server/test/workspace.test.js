import test from "node:test";
import assert from "node:assert/strict";
import {
  savePrefs,
  getPrefs,
  saveCase,
  listCases,
  saveSnippet,
  logQuery,
  rateQuery,
  workspaceStats,
} from "../src/workspace/workspaceStore.js";
import { listScenarios, getScenario } from "../src/workspace/scenarios.js";

const userId = "test-user-workspace";

test("workspace prefs and cases", () => {
  savePrefs(userId, { defaultAgent: "istinaf" });
  assert.equal(getPrefs(userId).defaultAgent, "istinaf");

  saveCase(userId, { name: "Test Dosya", caseInfo: { esasNo: "2024/1", mahkeme: "Ankara" } });
  const cases = listCases(userId);
  assert.ok(cases.length >= 1);
  assert.equal(cases[0].caseInfo.esasNo, "2024/1");
});

test("snippets and feedback", () => {
  saveSnippet(userId, { title: "Süre sorusu", agent: "mevzuat", message: "HMK 345 süresi?" });
  const qid = logQuery(userId, { agent: "mevzuat", query: "test sorgu" });
  rateQuery(userId, qid, 1);
  const stats = workspaceStats(userId);
  assert.ok(stats.queries >= 1);
  assert.ok(stats.helpful >= 1);
});

test("scenarios library", () => {
  const all = listScenarios();
  assert.ok(all.length >= 5);
  assert.ok(all[0].manualMinutes && all[0].lawaiMinutes);
  assert.ok(getScenario("istinaf-dilekce"));
});
