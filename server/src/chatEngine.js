import { FoundryLocalManager } from "foundry-local-sdk";
import { VectorStore } from "./vectorStore.js";
import { config } from "./config.js";
import { SYSTEM_PROMPT, REFUSAL_TEXT } from "./prompts/tr-legal.js";
import { buildIstinafMarkdown } from "./export/dilekceBuilder.js";
import { buildPetitionMarkdown } from "./export/petitionBuilder.js";
import { detectPetitionType } from "./export/petitionTypes.js";

export class ChatEngine {
  constructor() {
    this.chatClient = null;
    this.model = null;
    this.store = null;
    this.modelAlias = null;
    this.mockMode = process.env.LAWAI_MOCK_LLM === "1";
    this._statusCallback = null;
  }

  onStatus(callback) {
    this._statusCallback = callback;
  }

  _emitStatus(phase, message, progress) {
    const status = { phase, message, ...(progress !== undefined && { progress }) };
    console.log(`[ChatEngine] ${message}`);
    if (this._statusCallback) this._statusCallback(status);
  }

  async init() {
    this.store = new VectorStore(config.dbPath);

    if (this.mockMode) {
      this._emitStatus("ready", "Mock LLM modu — Foundry Local atlandı.");
      return;
    }

    this._emitStatus("init", "Foundry Local başlatılıyor...");
    const manager = FoundryLocalManager.create({ appName: "lawai-server" });
    this.model = await manager.catalog.getModel(config.model);
    this.modelAlias = this.model.alias;
    this._emitStatus("variant", `Model: ${this.modelAlias}`);

    if (!this.model.isCached) {
      this._emitStatus("download", `İndiriliyor: ${this.modelAlias}...`, 0);
      await this.model.download((progress) => {
        this._emitStatus("download", `İndiriliyor: ${Math.round(progress * 100)}%`, progress);
      });
    }

    this._emitStatus("loading", "Model belleğe yükleniyor...");
    await this.model.load();
    this.chatClient = this.model.createChatClient();
    this.chatClient.settings.temperature = config.temperature;
    this._emitStatus("ready", `Hazır: ${this.modelAlias}`);
  }

  getStore() {
    return this.store;
  }

  retrieve(query, acl) {
    const chunks = this.store.search(query, config.topK, acl);
    return chunks.filter((c) => (c.score ?? 0) >= config.minRetrievalScore);
  }

  _mapSources(chunks) {
    return chunks.map((c) => ({
      title: c.title,
      category: c.category,
      docId: c.doc_id,
      score: Math.round(c.score * 100) / 100,
    }));
  }

  _buildContext(chunks) {
    if (chunks.length === 0) {
      return "İLGİLİ BELGE BULUNAMADI. Reddet.";
    }
    return chunks
      .map(
        (c, i) =>
          `--- Belge ${i + 1}: ${c.title} [${c.category}] id=${c.doc_id} skor=${(c.score ?? 0).toFixed(2)} ---\n${c.content}`
      )
      .join("\n\n");
  }

  _mockAnswer(chunks, userMessage) {
    const refs = chunks.map((c) => c.title).join(", ");
    const detail = (chunks[0]?.content?.slice(0, 500) || "").trim();
    return `## Özet\nSoru, yerel bilgi tabanındaki kaynaklara göre yanıtlanmıştır.\n\n## Detay\n${detail}\n\n## Kaynak\n${refs}\n\n*Mock mod — Foundry Local kapalı.*`;
  }

  async query(userMessage, history = [], acl = null, extraSystem = "", options = {}) {
    const chunks = this.retrieve(userMessage, acl);
    if (chunks.length === 0) {
      return { text: REFUSAL_TEXT, sources: [] };
    }

    const context = this._buildContext(chunks);
    if (this.mockMode) {
      if (options.agent === "istinaf") {
        return {
          text: buildIstinafMarkdown(options.caseInfo, chunks),
          sources: this._mapSources(chunks),
        };
      }
      if (options.agent === "dilekce") {
        const typeId = detectPetitionType(userMessage, "dilekce");
        return {
          text: buildPetitionMarkdown(typeId, options.caseInfo, chunks),
          sources: this._mapSources(chunks),
        };
      }
      return { text: this._mockAnswer(chunks, userMessage), sources: this._mapSources(chunks) };
    }

    const messages = [
      { role: "system", content: SYSTEM_PROMPT + (extraSystem ? `\n\n${extraSystem}` : "") },
      { role: "system", content: `Retrieved context:\n\n${context}` },
      ...history,
      { role: "user", content: userMessage },
    ];

    this.chatClient.settings.maxTokens = config.maxTokens;
    const response = await this.chatClient.completeChat(messages);
    return {
      text: response.choices[0].message.content,
      sources: this._mapSources(chunks),
    };
  }

  async *queryStream(userMessage, history = [], acl = null, extraSystem = "", options = {}) {
    const chunks = this.retrieve(userMessage, acl);
    yield { type: "sources", data: this._mapSources(chunks) };

    if (chunks.length === 0) {
      yield { type: "text", data: REFUSAL_TEXT };
      return;
    }

    if (this.mockMode) {
      const text =
        options.agent === "istinaf"
          ? buildIstinafMarkdown(options.caseInfo, chunks)
          : options.agent === "dilekce"
            ? buildPetitionMarkdown(detectPetitionType(userMessage, "dilekce"), options.caseInfo, chunks)
            : this._mockAnswer(chunks, userMessage);
      yield { type: "text", data: text };
      return;
    }

    const context = this._buildContext(chunks);
    const messages = [
      { role: "system", content: SYSTEM_PROMPT + (extraSystem ? `\n\n${extraSystem}` : "") },
      { role: "system", content: `Retrieved context:\n\n${context}` },
      ...history,
      { role: "user", content: userMessage },
    ];

    this.chatClient.settings.maxTokens = config.maxTokens;
    const textChunks = [];
    let resolve;
    let done = false;

    const streamPromise = this.chatClient
      .completeStreamingChat(messages, (chunk) => {
        textChunks.push(chunk);
        if (resolve) {
          resolve();
          resolve = null;
        }
      })
      .then(() => {
        done = true;
        if (resolve) {
          resolve();
          resolve = null;
        }
      });

    while (!done || textChunks.length > 0) {
      if (textChunks.length === 0 && !done) {
        await new Promise((r) => {
          resolve = r;
        });
      }
      while (textChunks.length > 0) {
        const chunk = textChunks.shift();
        const content = chunk.choices?.[0]?.delta?.content;
        if (content) yield { type: "text", data: content };
      }
    }

    await streamPromise;
  }

  close() {
    if (this.model) this.model.unload().catch(() => {});
    if (this.store) this.store.close();
  }
}
