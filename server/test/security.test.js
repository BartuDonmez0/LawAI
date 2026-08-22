import test from "node:test";
import assert from "node:assert/strict";
import { createUser, authenticate, findUserByUsername, updatePassword } from "../src/auth/authStore.js";
import { signToken, verifyToken } from "../src/auth/jwt.js";
import { saveCase, listCases } from "../src/workspace/workspaceStore.js";
import { saveDocumentVersion, listVersions } from "../src/workspace/documentStore.js";
import { config } from "../src/config.js";
import { sanitizeFilename } from "../src/util/sanitizeFilename.js";
import crypto from "crypto";

test("jwt secret is not the old hardcoded default", () => {
  assert.notEqual(config.jwtSecret, "lawai-dev-secret-change-in-production");
  assert.ok(config.jwtSecret.length >= 32);
});

test("password hashing salts differ for identical passwords", () => {
  const u1 = `sec-user-${crypto.randomUUID().slice(0, 6)}`;
  const u2 = `sec-user-${crypto.randomUUID().slice(0, 6)}`;
  createUser({ id: `id-${u1}`, username: u1, password: "ayniSifre123", role: "avukat", tenantId: "t1" });
  createUser({ id: `id-${u2}`, username: u2, password: "ayniSifre123", role: "avukat", tenantId: "t1" });
  const row1 = findUserByUsername(u1);
  const row2 = findUserByUsername(u2);
  assert.notEqual(row1.password_hash, row2.password_hash);

  assert.ok(authenticate(u1, "ayniSifre123"));
  assert.equal(authenticate(u1, "yanlisSifre"), null);
});

test("updatePassword changes the password and invalidates the old one", () => {
  const u = `pw-user-${crypto.randomUUID().slice(0, 6)}`;
  createUser({ id: `id-${u}`, username: u, password: "eskiSifre1", role: "avukat", tenantId: "t1" });
  assert.ok(authenticate(u, "eskiSifre1"));

  const row = findUserByUsername(u);
  updatePassword(row.id, "yeniSifre2");

  assert.equal(authenticate(u, "eskiSifre1"), null);
  assert.ok(authenticate(u, "yeniSifre2"));
});

test("jwt roundtrip + tampered token rejected", async () => {
  const token = await signToken({ sub: "user-1", username: "avukat", role: "avukat", tenantId: "t1" });
  const payload = await verifyToken(token);
  assert.equal(payload.sub, "user-1");

  const tampered = token.slice(0, -2) + (token.slice(-2) === "AA" ? "BB" : "AA");
  await assert.rejects(() => verifyToken(tampered));
});

test("saveCase: cannot overwrite another user's case by guessing/reusing its id (IDOR)", () => {
  const victim = "sec-victim";
  const attacker = "sec-attacker";
  const saved = saveCase(victim, { name: "Victim dosyası", caseInfo: { muvekkil: "Gizli Müvekkil" } });

  assert.throws(
    () => saveCase(attacker, { id: saved.id, name: "Ele geçirildi", caseInfo: { muvekkil: "Saldırgan verisi" } }),
    /erişim/i
  );

  const victimCases = listCases(victim);
  const still = victimCases.find((c) => c.id === saved.id);
  assert.equal(still.caseInfo.muvekkil, "Gizli Müvekkil");
});

test("saveCase: owner can still update their own case by id", () => {
  const owner = "sec-owner";
  const saved = saveCase(owner, { name: "v1", caseInfo: { muvekkil: "A" } });
  const updated = saveCase(owner, { id: saved.id, name: "v2", caseInfo: { muvekkil: "B" } });
  assert.equal(updated.id, saved.id);
  assert.equal(listCases(owner).find((c) => c.id === saved.id).name, "v2");
});

test("documentStore: cross-user version save is blocked (defense in depth, see documents.test.js)", () => {
  const a = saveDocumentVersion("sec-doc-a", { title: "A'nın taslağı", content: "gizli metin" });
  assert.throws(() => saveDocumentVersion("sec-doc-b", { documentId: a.documentId, content: "ele geçirme denemesi" }));
  assert.equal(listVersions("sec-doc-b", a.documentId).length, 0);
});

test("sql injection-shaped strings are stored literally, not executed", () => {
  const malicious = "Ali'; DROP TABLE saved_cases; --";
  const saved = saveCase("sec-injection-user", { name: malicious, caseInfo: { muvekkil: malicious } });
  const cases = listCases("sec-injection-user");
  assert.ok(cases.some((c) => c.name === malicious));
  // Tablo hâlâ ayakta ve sorgulanabilir olmalı
  assert.ok(Array.isArray(listCases("sec-injection-user")));
});

test("export filename sanitization strips path traversal characters", () => {
  assert.equal(sanitizeFilename("../../etc/passwd"), ".._.._etc_passwd");
  assert.doesNotMatch(sanitizeFilename("../../etc/passwd"), /\//);
  assert.equal(sanitizeFilename('evil";.udf'), "evil__.udf");
  assert.equal(sanitizeFilename(""), "lawai-dilekce");
});
