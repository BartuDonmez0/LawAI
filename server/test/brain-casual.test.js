import test from "node:test";
import assert from "node:assert/strict";
import { BrainEngine } from "../src/brain/brainEngine.js";

// Sahte ChatEngine — gerçek VectorStore/Foundry gerekmeden brainEngine.think() akışını test eder.
function makeFakeEngine() {
  return {
    mockMode: true,
    getStore() {
      return { search: () => [] };
    },
  };
}

test("casual message does NOT generate a petition even when agent=dilekce is selected", async () => {
  const brain = new BrainEngine(makeFakeEngine());
  const result = await brain.think({
    message: "nasılsın",
    rawMessage: "nasılsın",
    history: [],
    acl: null,
    agent: "dilekce",
    caseInfo: {},
    userId: "u1",
    tenantId: "t1",
  });

  assert.doesNotMatch(result.text, /SAYIN HAKİMLİĞİ/i);
  assert.doesNotMatch(result.text, /SONUÇ VE TALEP/i);
  assert.equal(result.brain.skipped, true);
});

test("casual message does NOT generate a petition when agent=istinaf is selected", async () => {
  const brain = new BrainEngine(makeFakeEngine());
  const result = await brain.think({
    message: "merhaba",
    rawMessage: "merhaba",
    history: [],
    acl: null,
    agent: "istinaf",
    caseInfo: {},
    userId: "u1",
    tenantId: "t1",
  });

  assert.doesNotMatch(result.text, /BÖLGE ADLİYE MAHKEMESİ/i);
  assert.equal(result.brain.skipped, true);
});

test("real drafting request in dilekce mode still generates a petition", async () => {
  const brain = new BrainEngine(makeFakeEngine());
  const result = await brain.think({
    message: "kira tahliye dilekçesi hazırla",
    rawMessage: "kira tahliye dilekçesi hazırla",
    history: [],
    acl: null,
    agent: "dilekce",
    caseInfo: { mahkeme: "Test Mahkemesi" },
    userId: "u1",
    tenantId: "t1",
  });

  assert.match(result.text, /SAYIN HAKİMLİĞİ/i);
});
