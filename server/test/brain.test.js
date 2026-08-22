import test from "node:test";
import assert from "node:assert/strict";
import { hashBrainQuery, saveBrainCache, getBrainCache, brainCacheStats } from "../src/brain/decisionCache.js";
import { searchLocalInternetCorpus } from "../src/brain/webRetriever.js";

test("brain cache hit", () => {
  const hash = hashBrainQuery("HMK 345 istinaf süresi", "mevzuat");
  saveBrainCache({
    queryHash: hash,
    tenantId: "t1",
    userId: "u1",
    agent: "mevzuat",
    query: "HMK 345 istinaf süresi",
    decisionText: "2 hafta",
    localSources: [{ docId: "HMK-345", title: "HMK", score: 0.5 }],
    webSources: [],
    meta: {},
  });
  const hit = getBrainCache({ queryHash: hash, tenantId: "t1", agent: "mevzuat" });
  assert.ok(hit);
  assert.equal(hit.text, "2 hafta");
  assert.equal(hit.cached, true);
  assert.ok(brainCacheStats("t1").entries >= 1);
});

test("local internet corpus search", () => {
  const hits = searchLocalInternetCorpus("istinaf süresi HMK 345", 2);
  assert.ok(Array.isArray(hits));
});
