import test from "node:test";
import assert from "node:assert/strict";
import { termFrequency, cosineSimilarity, chunkText } from "../src/chunker.js";

test("chunkText splits long text", () => {
  const words = Array.from({ length: 100 }, (_, i) => `kelime${i}`);
  const chunks = chunkText(words.join(" "), 30, 5);
  assert.ok(chunks.length > 1);
});

test("termFrequency handles Turkish", () => {
  const tf = termFrequency("HMK istinaf süresi iki haftadır");
  assert.ok(tf.has("hmk") || tf.has("istinaf"));
});

test("cosineSimilarity ranks related text higher", () => {
  const a = termFrequency("HMK istinaf süresi iki hafta");
  const b = termFrequency("istinaf süresi HMK iki haftadır");
  const c = termFrequency("trafik cezası park ihlali");
  assert.ok(cosineSimilarity(a, b) > cosineSimilarity(a, c));
});
