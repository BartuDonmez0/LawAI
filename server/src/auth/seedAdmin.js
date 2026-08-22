import Database from "better-sqlite3";
import { config, ensureDataDirs } from "../config.js";
import {
  createUser,
  ensureTenant,
  findUserByUsername,
  userExists,
} from "./authStore.js";

ensureDataDirs();
ensureTenant(config.defaultTenantId, "Varsayılan Büro");

if (!userExists("admin")) {
  createUser({
    id: "user-admin",
    username: "admin",
    password: "admin123",
    role: "super-admin",
    tenantId: config.defaultTenantId,
    displayName: "Sistem Yöneticisi",
  });
  console.log("Admin oluşturuldu: admin / admin123");
} else {
  console.log("Admin zaten mevcut.");
}

if (!userExists("avukat")) {
  createUser({
    id: "user-demo",
    username: "avukat",
    password: "avukat123",
    role: "avukat",
    tenantId: config.defaultTenantId,
    displayName: "Avukat",
  });
  console.log("Avukat hesabı oluşturuldu: avukat / avukat123");
}

// Eski demo etiketini güncelle
const db = new Database(config.usersDbPath);
db.prepare("UPDATE users SET display_name = ? WHERE username = ? AND display_name = ?").run(
  "Avukat",
  "avukat",
  "Demo Avukat"
);
