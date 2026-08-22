import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";
import crypto from "crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "..");

/**
 * JWT_SECRET env verilmezse sabit bir varsayılan kullanmak (eski davranış) JWT'lerin
 * herkes tarafından sahtecilik yapılabilir olmasına yol açardı — bunun yerine ilk
 * çalıştırmada rastgele bir secret üretip data/jwt-secret.key'e kalıcı olarak yazarız.
 */
function resolveJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const secretPath = path.join(ROOT, "data", "jwt-secret.key");
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, "utf-8").trim();
      if (existing) return existing;
    }
    const dir = path.dirname(secretPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    return generated;
  } catch (err) {
    console.warn("[Config] JWT secret dosyası yazılamadı — bellek-içi geçici secret kullanılıyor (yeniden başlatmada oturumlar geçersiz olur):", err.message);
    return crypto.randomBytes(32).toString("hex");
  }
}

export const config = {
  model: process.env.LAWAI_MODEL || "qwen2.5-7b-instruct",
  temperature: 0.1,
  maxTokens: 1024,
  docsDir: path.join(ROOT, "docs"),
  // Testler (npm test → NODE_ENV=test) gerçek rag.db/users.db yerine ayrı dosyalar kullanır;
  // aksi halde her `npm test` çalıştırması admin panelindeki gerçek kullanıcı listesini kirletir.
  dbPath: path.join(ROOT, "data", process.env.NODE_ENV === "test" ? "test-rag.db" : "rag.db"),
  usersDbPath: path.join(ROOT, "data", process.env.NODE_ENV === "test" ? "test-users.db" : "users.db"),
  chunkSize: 220,
  chunkOverlap: 30,
  topK: 4,
  minRetrievalScore: 0.1,
  port: Number(process.env.PORT) || 3000,
  host: process.env.HOST || "0.0.0.0",
  publicDir: path.join(ROOT, "public"),
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: "8h",
  defaultTenantId: "tenant-default",
  brainEnabled: process.env.LAWAI_BRAIN !== "0",
  brainLiveWeb: process.env.LAWAI_BRAIN_LIVE === "1",
  brainTopK: Number(process.env.LAWAI_BRAIN_TOPK) || 8,
};

export function ensureDataDirs() {
  for (const dir of [path.join(ROOT, "data"), config.docsDir]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }
}
