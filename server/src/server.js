import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { config, ensureDataDirs } from "./config.js";
import { ChatEngine } from "./chatEngine.js";
import { authenticate, createUser, listUsers, userExists, updatePassword, findUserById } from "./auth/authStore.js";
import { signToken } from "./auth/jwt.js";
import { requireAuth, requireRole, userAcl } from "./auth/middleware.js";
import { rateLimit } from "./auth/rateLimit.js";
import { runAgent, runAgentStream } from "./agents/router.js";
import { parseFrontMatter, chunkText } from "./chunker.js";
import { fetchMevzuatFromInternet, loadManifest } from "./ingest/mevzuatFetcher.js";
import { ingestDocuments } from "./ingestLib.js";
import { createUdfBuffer, parseUdfText } from "./uyap/udf.js";
import { createRtfBuffer } from "./uyap/rtf.js";
import { createDocxBuffer, createOfficialDocx, parseDocxText } from "./export/docxWriter.js";
import { createPdfBuffer, createOfficialPdf } from "./export/pdfWriter.js";
import {
  buildIstinafPlainText,
  stripExportMarkdown,
} from "./export/dilekceBuilder.js";
import {
  buildPetitionPlainText,
  buildPetitionForExport,
  buildEditedPetitionDocument,
  buildEditedPetitionPlainText,
} from "./export/petitionBuilder.js";
import { detectPetitionType } from "./export/petitionTypes.js";
import { sanitizeFilename } from "./util/sanitizeFilename.js";
import { fetchEvrakFromInternet, evrakCorpusStats, loadEvrakManifest } from "./ingest/evrakFetcher.js";
import { listEvrakTypes } from "./ingest/evrakCatalog.js";
import { fetchKararlarFromBedesten, kararCorpusStats, loadKararManifest } from "./ingest/kararFetcher.js";
import { searchLocalEvrakCorpus } from "./brain/evrakRetriever.js";
import { gatherWebSources } from "./brain/webRetriever.js";
import {
  normalizeCaseInfo,
  caseInfoToPromptBlock,
  extractCaseFromText,
  applyCasePlaceholders,
  emptyCaseInfo,
} from "./uyap/caseInfo.js";
import {
  getPrefs,
  savePrefs,
  listCases,
  saveCase,
  deleteCase,
  listSnippets,
  saveSnippet,
  deleteSnippet,
  logQuery,
  rateQuery,
  recentQueries,
  workspaceStats,
  clearQueryLog,
} from "./workspace/workspaceStore.js";
import { listScenarios, getScenario } from "./workspace/scenarios.js";
import {
  saveDocumentVersion,
  listDocuments,
  listVersions,
  restoreVersion,
  deleteDocument,
} from "./workspace/documentStore.js";
import { BrainEngine } from "./brain/brainEngine.js";
import { brainCacheStats, clearBrainCache } from "./brain/decisionCache.js";
import { perfStats } from "./workspace/perfLog.js";

ensureDataDirs();
const app = express();
const engine = new ChatEngine();
const brain = new BrainEngine(engine);
let engineReady = false;
let lastStatus = { phase: "init", message: "Başlatılıyor..." };

app.use(express.json({ limit: "2mb" }));
app.use(express.static(config.publicDir));

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});

// İnternete açık çalışacaksa: brute-force/aşırı kullanım koruması.
// Reverse proxy (nginx/Caddy vb.) arkasındaysanız gerçek istemci IP'si için
// app.set("trust proxy", 1) ekleyin — aksi halde tüm istekler proxy IP'sinden görünür.
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 15, message: "Çok fazla giriş denemesi — 15 dakika sonra tekrar deneyin." });
const apiLimiter = rateLimit({ windowMs: 60 * 1000, max: 120, message: "Çok fazla istek — bir dakika sonra tekrar deneyin." });
app.use("/api/", apiLimiter);
app.use("/api/auth/login", loginLimiter);

// ── Auth ──
app.post("/api/auth/login", async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: "Kullanıcı adı ve şifre gerekli" });
  }
  const user = authenticate(username, password);
  if (!user) {
    return res.status(401).json({ error: "Geçersiz kullanıcı adı veya şifre" });
  }
  const token = await signToken({
    sub: user.id,
    username: user.username,
    role: user.role,
    tenantId: user.tenantId,
  });
  res.json({ token, user });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.put("/api/auth/password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: "currentPassword ve newPassword gerekli" });
  }
  if (String(newPassword).length < 8) {
    return res.status(400).json({ error: "Yeni şifre en az 8 karakter olmalı" });
  }
  const user = findUserById(req.user.id);
  if (!user || !authenticate(user.username, currentPassword)) {
    return res.status(401).json({ error: "Mevcut şifre yanlış" });
  }
  updatePassword(req.user.id, newPassword);
  res.json({ ok: true });
});

// ── Sync / status ──
app.get("/api/sync/status", requireAuth, (req, res) => {
  const acl = userAcl(req);
  res.json({
    modelReady: engineReady,
    mockMode: engine.mockMode,
    brainEnabled: brain.enabled,
    brainLiveWeb: brain.liveWeb,
    brainCache: brainCacheStats(req.user.tenantId),
    lastStatus,
    docCount: engine.getStore()?.count(acl) ?? 0,
    globalDocCount: engine.getStore()?.count() ?? 0,
  });
});

app.get("/api/docs", requireAuth, (req, res) => {
  const scope = req.query.scope === "global" ? "global" : "mine";
  const docs = engine.getStore().listDocs(userAcl(req), scope);
  res.json({ docs });
});

// ── Chat ──
app.post("/api/chat", requireAuth, async (req, res) => {
  if (!engineReady) return res.status(503).json({ error: "Motor henüz hazır değil" });
  const { message, history, agent, caseInfo, brain: useBrain } = req.body || {};
  if (!message) return res.status(400).json({ error: "message gerekli" });
  try {
    const acl = userAcl(req);
    let fullMessage = message;
    if (caseInfo && Object.values(caseInfo).some(Boolean)) {
      const block = caseInfoToPromptBlock(caseInfo);
      if (block) fullMessage = `${block}\n\n---\n\n${message}`;
    }

    const brainOn = useBrain !== false && brain.enabled;
    let result;

    if (brainOn) {
      result = await brain.think({
        message: fullMessage,
        rawMessage: message,
        history: history || [],
        acl,
        agent: agent || "",
        caseInfo,
        userId: req.user.id,
        tenantId: req.user.tenantId,
      });
    } else if (agent) {
      result = await runAgent(engine, agent, fullMessage, history || [], acl, caseInfo);
    } else {
      result = await engine.query(fullMessage, history || [], acl);
    }

    if (caseInfo && result.text && agent !== "istinaf" && !brainOn) {
      result.text = applyCasePlaceholders(result.text, caseInfo);
    }
    const queryId = logQuery(req.user.id, { agent: agent || "", query: message });
    res.json({ ...result, queryId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Sunucu hatası" });
  }
});

app.post("/api/chat/stream", requireAuth, async (req, res) => {
  if (!engineReady) return res.status(503).json({ error: "Motor henüz hazır değil" });
  const { message, history, agent } = req.body || {};
  if (!message) return res.status(400).json({ error: "message gerekli" });

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const acl = userAcl(req);
    const stream = agent
      ? runAgentStream(engine, agent, message, history || [], acl)
      : engine.queryStream(message, history || [], acl);

    for await (const chunk of stream) {
      res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    }
    res.write("data: [DONE]\n\n");
    res.end();
  } catch (err) {
    console.error(err);
    res.write(`data: ${JSON.stringify({ type: "error", data: "Sunucu hatası" })}\n\n`);
    res.end();
  }
});

app.post("/api/agent/run", requireAuth, async (req, res) => {
  const { agent, message, history } = req.body || {};
  if (!agent || !message) {
    return res.status(400).json({ error: "agent ve message gerekli" });
  }
  if (!["istinaf", "mevzuat", "genel", "dilekce"].includes(agent)) {
    return res.status(400).json({ error: "Geçersiz agent" });
  }
  try {
    const result =
      agent === "genel"
        ? await engine.query(message, history || [], userAcl(req))
        : await runAgent(engine, agent, message, history || [], userAcl(req));
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Sunucu hatası" });
  }
});

// ── Upload (tenant-private) ──
app.post("/api/upload", requireAuth, express.raw({ type: "*/*", limit: "2mb" }), (req, res) => {
  const filename = req.headers["x-filename"];
  if (!filename) return res.status(400).json({ error: "x-filename gerekli" });

  const safeName = path.basename(String(filename)).replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!safeName.endsWith(".md") && !safeName.endsWith(".txt")) {
    return res.status(400).json({ error: "Yalnızca .md veya .txt" });
  }

  const content = req.body.toString("utf-8");
  if (content.length < 10) return res.status(400).json({ error: "İçerik çok kısa" });

  const tenantDir = path.join(config.docsDir, "uploads", req.user.tenantId);
  fs.mkdirSync(tenantDir, { recursive: true });
  fs.writeFileSync(path.join(tenantDir, safeName), content, "utf-8");

  const { meta, body } = parseFrontMatter(content);
  const docId = meta.id || `upload-${crypto.randomUUID().slice(0, 8)}`;
  const store = engine.getStore();
  store.removeByDocId(docId);

  const chunks = chunkText(body, config.chunkSize, config.chunkOverlap);
  for (let i = 0; i < chunks.length; i++) {
    store.insert(docId, meta.title || safeName, meta.category || "Dava Evrakı", i, chunks[i], {
      visibility: "tenant",
      tenantId: req.user.tenantId,
      ownerUserId: req.user.id,
    });
  }

  res.json({ success: true, docId, chunks: chunks.length });
});

// ── Admin ──
app.get("/api/admin/users", requireAuth, requireRole("super-admin", "tenant-admin"), (_req, res) => {
  res.json({ users: listUsers() });
});

app.post("/api/admin/users", requireAuth, requireRole("super-admin"), async (req, res) => {
  const { username, password, role, tenantId, displayName } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: "username ve password gerekli" });
  }
  if (userExists(username)) {
    return res.status(409).json({ error: "Kullanıcı adı kullanımda" });
  }
  const user = createUser({
    id: `user-${crypto.randomUUID().slice(0, 8)}`,
    username,
    password,
    role: role || "avukat",
    tenantId: tenantId || config.defaultTenantId,
    displayName,
  });
  res.status(201).json({ user });
});

app.post("/api/admin/fetch-mevzuat", requireAuth, requireRole("super-admin"), async (req, res) => {
  const quick = !!req.body?.quick;
  try {
    const summary = await fetchMevzuatFromInternet({
      quick,
      onProgress: (msg) => console.log(`[Fetch] ${msg}`),
    });

    let ingest = null;
    if (summary.ok > 0 || summary.skipped > 0) {
      ingest = ingestDocuments({
        docsDir: config.docsDir,
        dbPath: config.dbPath,
        chunkSize: config.chunkSize,
        chunkOverlap: config.chunkOverlap,
      });
      if (engine.getStore()) {
        engine.getStore()._invalidateCache();
      }
    }

    res.json({ summary, ingest, manifest: loadManifest() });
  } catch (err) {
    console.error("[Fetch]", err);
    res.status(500).json({ error: err.message || "Fetch hatası" });
  }
});

app.get("/api/admin/fetch-status", requireAuth, requireRole("super-admin", "tenant-admin"), (_req, res) => {
  res.json({ manifest: loadManifest(), evrak: evrakCorpusStats(), karar: kararCorpusStats() });
});

app.get("/api/admin/dashboard", requireAuth, requireRole("super-admin", "tenant-admin"), (req, res) => {
  const scopeTenant = req.user.role === "super-admin" ? null : req.user.tenantId;
  res.json({
    modelReady: engineReady,
    mockMode: engine.mockMode,
    brainEnabled: brain.enabled,
    brainLiveWeb: brain.liveWeb,
    docCount: engine.getStore()?.count() ?? 0,
    byCategory: engine.getStore()?.categoryStats() ?? {},
    brainCache: brainCacheStats(scopeTenant || config.defaultTenantId),
    perf: perfStats(scopeTenant, { days: 7 }),
  });
});

app.post("/api/admin/fetch-karar", requireAuth, requireRole("super-admin"), async (req, res) => {
  const quick = !!req.body?.quick;
  try {
    const logs = [];
    const summary = await fetchKararlarFromBedesten({
      quick,
      onProgress: (msg) => {
        logs.push(msg);
        console.log(`[Fetch/Karar] ${msg}`);
      },
    });

    let ingest = null;
    if (summary.ok > 0) {
      ingest = ingestDocuments({
        docsDir: config.docsDir,
        dbPath: config.dbPath,
        chunkSize: config.chunkSize,
        chunkOverlap: config.chunkOverlap,
        quiet: true,
      });
      if (engine.getStore()) {
        engine.getStore()._invalidateCache();
      }
    }

    res.json({ summary, ingest, manifest: loadKararManifest(), logs });
  } catch (err) {
    console.error("[Fetch/Karar]", err);
    res.status(500).json({ error: err.message || "İçtihat fetch hatası" });
  }
});

app.get("/api/evrak/types", requireAuth, (_req, res) => {
  res.json({ types: listEvrakTypes(), stats: evrakCorpusStats() });
});

app.post("/api/admin/fetch-evrak", requireAuth, requireRole("super-admin"), async (req, res) => {
  try {
    const logs = [];
    const summary = await fetchEvrakFromInternet({
      onProgress: (msg) => logs.push(msg),
    });
    let ingest = null;
    if (summary.ok > 0 || summary.seeded?.length) {
      ingest = ingestDocuments({
        docsDir: config.docsDir,
        dbPath: config.dbPath,
        chunkSize: config.chunkSize,
        chunkOverlap: config.chunkOverlap,
        quiet: true,
      });
    }
    res.json({ summary, ingest, manifest: loadEvrakManifest(), logs });
  } catch (err) {
    res.status(500).json({ error: err.message || "Evrak fetch hatası" });
  }
});

// ── UYAP export / import (dosya aktarımı — otomasyon değil) ──
app.get("/api/uyap/case-template", requireAuth, (_req, res) => {
  res.json({
    version: 1,
    source: "lawai",
    ...emptyCaseInfo(),
    not: "UYAP Editör veya LawAI'den dışa aktarılan JSON dosyasını yükleyebilirsiniz.",
  });
});

app.post("/api/uyap/import", requireAuth, (req, res) => {
  try {
    const { format, data, case: casePayload } = req.body || {};

    if (format === "json" || casePayload) {
      const info = normalizeCaseInfo(casePayload || req.body);
      return res.json({ caseInfo: info, text: "" });
    }

    if (format === "udf") {
      if (!data) return res.status(400).json({ error: "UDF base64 verisi gerekli" });
      const buf = Buffer.from(data, "base64");
      const text = parseUdfText(buf);
      const caseInfo = extractCaseFromText(text);
      return res.json({ text, caseInfo });
    }

    if (format === "docx" || format === "word") {
      if (!data) return res.status(400).json({ error: "DOCX base64 verisi gerekli" });
      const buf = Buffer.from(data, "base64");
      const text = parseDocxText(buf);
      const caseInfo = extractCaseFromText(text);
      return res.json({ text, caseInfo });
    }

    res.status(400).json({ error: "format: json, udf veya docx gerekli" });
  } catch (err) {
    res.status(400).json({ error: err.message || "İçe aktarma hatası" });
  }
});

async function retrieveExportChunks(query, acl) {
  const q = String(query || "").trim();
  if (!q) return [];
  const store = engine.getStore();
  const local = store
    .search(q, Number(process.env.LAWAI_BRAIN_TOPK) || 8, acl)
    .filter((c) => (c.score ?? 0) >= config.minRetrievalScore);
  const web = await gatherWebSources(q, { liveWeb: false });
  const evrak = searchLocalEvrakCorpus(q, 4);
  return [...local, ...evrak, ...web];
}

function isPetitionExport(content, caseInfo, query, agent = "") {
  if (agent === "istinaf" || agent === "dilekce") return true;
  const c = normalizeCaseInfo(caseInfo || {});
  if (c.mahkeme || c.esasNo || c.muvekkil) return true;
  const q = String(query || content || "");
  return /istinaf|uzaklaştırma|icra|tutuklama|dilekçe|dilekce|BAŞVURU SEBEP|SONUÇ VE TALEP|AÇIKLAMALAR/i.test(q);
}

function resolveExportPetitionType(query, content, agent = "") {
  if (agent === "istinaf") return "istinaf";
  return detectPetitionType(String(query || content || ""), agent || "dilekce");
}

app.post("/api/uyap/export", requireAuth, async (req, res) => {
  try {
    const { content, format, caseInfo, filename, query, agent: exportAgent, edited } = req.body || {};
    if (!content) return res.status(400).json({ error: "content gerekli" });

    const acl = userAcl(req);
    const normalizedCase = normalizeCaseInfo(caseInfo || {});
    const base = sanitizeFilename(filename);
    const fmt = format || "udf";
    const ragQuery = String(query || content).slice(0, 400);
    const official = isPetitionExport(content, normalizedCase, ragQuery, exportAgent);
    const petitionType = resolveExportPetitionType(ragQuery, content, exportAgent);
    // Kullanıcı taslağı düzenlediyse (edited=true) RAG chunk'ından yeniden üretmek yerine
    // düzenlenmiş metni bölümlere ayırıp resmi şablona işleriz — bkz. editedPetitionParser.js
    const useEdited = official && edited === true;
    const chunks = official && !useEdited ? await retrieveExportChunks(ragQuery, acl) : [];

    let plain = stripExportMarkdown(applyCasePlaceholders(String(content), normalizedCase));
    if (useEdited) {
      plain = buildEditedPetitionPlainText(petitionType, normalizedCase, content);
    } else if (official) {
      plain = buildPetitionPlainText(petitionType, normalizedCase, chunks);
    }

    if (fmt === "docx" || fmt === "word") {
      const buf = useEdited
        ? createOfficialDocx(buildEditedPetitionDocument(petitionType, normalizedCase, content))
        : official
          ? createOfficialDocx(buildPetitionForExport(petitionType, normalizedCase, chunks))
          : createDocxBuffer(plain);
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", `attachment; filename="${base}.docx"`);
      return res.send(buf);
    }

    if (fmt === "pdf") {
      const buf = useEdited
        ? await createOfficialPdf(buildEditedPetitionDocument(petitionType, normalizedCase, content))
        : official
          ? await createOfficialPdf(buildPetitionForExport(petitionType, normalizedCase, chunks))
          : await createPdfBuffer(plain);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${base}.pdf"`);
      return res.send(buf);
    }

    if (fmt === "rtf") {
      const buf = createRtfBuffer(plain);
      res.setHeader("Content-Type", "application/rtf");
      res.setHeader("Content-Disposition", `attachment; filename="${base}.rtf"`);
      return res.send(buf);
    }

    const buf = createUdfBuffer(plain);
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${base}.udf"`);
    res.send(buf);
  } catch (err) {
    res.status(500).json({ error: err.message || "Dışa aktarma hatası" });
  }
});

// ── Workspace: kişisel öğrenme ve özelleştirme ──
app.get("/api/workspace", requireAuth, (req, res) => {
  res.json({
    prefs: getPrefs(req.user.id),
    stats: workspaceStats(req.user.id),
    cases: listCases(req.user.id),
    snippets: listSnippets(req.user.id),
    recent: recentQueries(req.user.id),
  });
});

app.put("/api/workspace/prefs", requireAuth, (req, res) => {
  res.json({ prefs: savePrefs(req.user.id, req.body || {}) });
});

app.get("/api/workspace/scenarios", requireAuth, (_req, res) => {
  res.json({ scenarios: listScenarios() });
});

app.get("/api/workspace/scenarios/:id", requireAuth, (req, res) => {
  const scenario = getScenario(req.params.id);
  if (!scenario) return res.status(404).json({ error: "Senaryo bulunamadı" });
  res.json({ scenario });
});

app.post("/api/workspace/cases", requireAuth, (req, res) => {
  const { name, caseInfo, id } = req.body || {};
  if (!name || !caseInfo) return res.status(400).json({ error: "name ve caseInfo gerekli" });
  try {
    res.status(201).json({ case: saveCase(req.user.id, { id, name, caseInfo: normalizeCaseInfo(caseInfo) }) });
  } catch (err) {
    res.status(403).json({ error: err.message || "Kaydetme hatası" });
  }
});

app.delete("/api/workspace/cases/:id", requireAuth, (req, res) => {
  deleteCase(req.user.id, req.params.id);
  res.json({ ok: true });
});

app.post("/api/workspace/snippets", requireAuth, (req, res) => {
  const { title, agent, message } = req.body || {};
  if (!title || !message) return res.status(400).json({ error: "title ve message gerekli" });
  res.status(201).json({ snippet: saveSnippet(req.user.id, { title, agent, message }) });
});

app.delete("/api/workspace/snippets/:id", requireAuth, (req, res) => {
  deleteSnippet(req.user.id, req.params.id);
  res.json({ ok: true });
});

app.post("/api/workspace/feedback", requireAuth, (req, res) => {
  const { queryId, rating } = req.body || {};
  if (!queryId || ![1, -1].includes(rating)) {
    return res.status(400).json({ error: "queryId ve rating (1|-1) gerekli" });
  }
  rateQuery(req.user.id, queryId, rating);
  res.json({ ok: true, stats: workspaceStats(req.user.id) });
});

app.delete("/api/workspace/history", requireAuth, (req, res) => {
  clearQueryLog(req.user.id);
  res.json({ ok: true });
});

// ── Taslaklar: sürüm kontrollü dilekçe editörü ──
app.get("/api/workspace/documents", requireAuth, (req, res) => {
  res.json({ documents: listDocuments(req.user.id) });
});

app.post("/api/workspace/documents", requireAuth, (req, res) => {
  const { documentId, caseId, petitionType, agent, title, content, label } = req.body || {};
  if (!content) return res.status(400).json({ error: "content gerekli" });
  try {
    const saved = saveDocumentVersion(req.user.id, { documentId, caseId, petitionType, agent, title, content, label });
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ error: err.message || "Kaydetme hatası" });
  }
});

app.get("/api/workspace/documents/:id/versions", requireAuth, (req, res) => {
  res.json({ versions: listVersions(req.user.id, req.params.id) });
});

app.post("/api/workspace/documents/:id/restore", requireAuth, (req, res) => {
  const { versionId } = req.body || {};
  if (!versionId) return res.status(400).json({ error: "versionId gerekli" });
  try {
    const saved = restoreVersion(req.user.id, req.params.id, versionId);
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: err.message || "Geri yükleme hatası" });
  }
});

app.delete("/api/workspace/documents/:id", requireAuth, (req, res) => {
  deleteDocument(req.user.id, req.params.id);
  res.json({ ok: true });
});

app.delete("/api/brain/cache", requireAuth, (req, res) => {
  clearBrainCache(req.user.tenantId);
  res.json({ ok: true, stats: brainCacheStats(req.user.tenantId) });
});

app.get("/api/health", (_req, res) => {
  res.json({ status: engineReady ? "ok" : "loading", ...lastStatus });
});

app.get("/api/status", (_req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.write(`data: ${JSON.stringify(lastStatus)}\n\n`);
  if (engineReady) {
    res.write(`data: ${JSON.stringify({ phase: "ready", message: "Hazır" })}\n\n`);
    res.end();
  } else {
    const interval = setInterval(() => {
      res.write(`data: ${JSON.stringify(lastStatus)}\n\n`);
      if (engineReady) {
        clearInterval(interval);
        res.end();
      }
    }, 1000);
    reqOnClose(_req, () => clearInterval(interval));
  }
});

function reqOnClose(req, fn) {
  req.on("close", fn);
}

app.get("*", (_req, res) => {
  res.sendFile(path.join(config.publicDir, "index.html"));
});

async function start() {
  console.log("=== LawAI Server ===\n");
  engine.onStatus((s) => {
    lastStatus = s;
  });

  app.listen(config.port, config.host, () => {
    console.log(`UI: http://${config.host === "0.0.0.0" ? "127.0.0.1" : config.host}:${config.port}`);
  });

  await engine.init();
  engineReady = true;
  lastStatus = { phase: "ready", message: "Hazır" };
  console.log("\nLawAI hazır.\n");

  if (authenticate("admin", "admin123")) {
    console.warn(
      "\n⚠️  UYARI: admin hesabı hâlâ varsayılan şifreyle (admin123) çalışıyor.\n" +
      "   Bu sunucu internete açık olarak yayınlanacaksa MUTLAKA şifreyi değiştirin\n" +
      "   (Admin panelinden veya yeni bir super-admin oluşturup eskisini pasifleştirerek).\n"
    );
  }
}

start().catch((err) => {
  console.error("Başlatma hatası:", err);
  process.exit(1);
});
