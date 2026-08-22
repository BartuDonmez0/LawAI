import test from "node:test";
import assert from "node:assert/strict";
import { htmlToText } from "../src/ingest/htmlToText.js";

test("htmlToText strips tags", () => {
  const text = htmlToText("<p>MADDE 361 – <b>İstinaf</b> süresi 2 haftadır.</p>");
  assert.match(text, /MADDE 361/);
  assert.match(text, /2 haftadır/);
  assert.doesNotMatch(text, /<p>/);
});
