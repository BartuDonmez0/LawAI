import Database from "better-sqlite3";
import crypto from "crypto";
import { config, ensureDataDirs } from "../config.js";

const SALT_LEN = 16;
const KEY_LEN = 64;

function hashPassword(password) {
  const salt = crypto.randomBytes(SALT_LEN);
  const hash = crypto.scryptSync(password, salt, KEY_LEN);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

function verifyPassword(password, stored) {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const salt = Buffer.from(saltHex, "hex");
  const hash = crypto.scryptSync(password, salt, KEY_LEN);
  return crypto.timingSafeEqual(hash, Buffer.from(hashHex, "hex"));
}

let db;

function getDb() {
  if (db) return db;
  ensureDataDirs();
  db = new Database(config.usersDbPath);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'avukat',
      tenant_id TEXT NOT NULL,
      display_name TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id)
    );
  `);
  return db;
}

export function ensureTenant(id, name) {
  const d = getDb();
  d.prepare(
    "INSERT OR IGNORE INTO tenants (id, name) VALUES (?, ?)"
  ).run(id, name);
}

export function createUser({ id, username, password, role, tenantId, displayName }) {
  ensureTenant(tenantId, tenantId);
  const d = getDb();
  d.prepare(`
    INSERT INTO users (id, username, password_hash, role, tenant_id, display_name)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, username, hashPassword(password), role, tenantId, displayName || username);
  return findUserByUsername(username);
}

export function findUserByUsername(username) {
  const d = getDb();
  return d.prepare("SELECT * FROM users WHERE username = ? AND active = 1").get(username);
}

export function findUserById(id) {
  const d = getDb();
  return d.prepare("SELECT * FROM users WHERE id = ? AND active = 1").get(id);
}

export function authenticate(username, password) {
  const user = findUserByUsername(username);
  if (!user) return null;
  if (!verifyPassword(password, user.password_hash)) return null;
  return sanitizeUser(user);
}

export function listUsers() {
  const d = getDb();
  return d.prepare(`
    SELECT id, username, role, tenant_id, display_name, active, created_at
    FROM users ORDER BY created_at DESC
  `).all();
}

export function sanitizeUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    tenantId: user.tenant_id,
    displayName: user.display_name,
  };
}

export function userExists(username) {
  return !!findUserByUsername(username);
}

export function updatePassword(userId, newPassword) {
  const d = getDb();
  d.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(newPassword), userId);
}
