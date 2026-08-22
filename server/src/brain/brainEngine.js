import { REFUSAL_TEXT, DILEKCE_PROMPT, KARAR_PROMPT } from "../prompts/tr-legal.js";
import { buildIstinafMarkdown, sanitizeLegalText } from "../export/dilekceBuilder.js";
import { buildPetitionMarkdown } from "../export/petitionBuilder.js";
import { detectPetitionType, isPetitionAgent } from "../export/petitionTypes.js";
import { matchEvrakTypeFromCorpus } from "./evrakRetriever.js";
import { hashBrainQuery, getBrainCache, saveBrainCache } from "./decisionCache.js";
import { gatherWebSources } from "./webRetriever.js";
import { config } from "../config.js";
import { classifyQuery, casualReply, isTemplateChunk } from "../intent/queryIntent.js";
import { logPerf } from "../workspace/perfLog.js";

const BRAIN_PROMPT = `Sen LawAI Beyin modülüsün — yerel RAG + internet mevzuat karşılaştırması yaparsın.

Girdi: LOCAL SOURCES ve WEB SOURCES.
Görev:
1. Her iki kaynağı karşılaştır; çelişki varsa belirt (resmi mevzuat metni öncelikli).
2. Yalnızca verilen kaynaklara dayan; uydurma yapma.
3. Kısa Özet, Karşılaştırma, Nihai sonuç, Dayanak listesi ver.
4. Kaynak yetersizse yalnızca: Bu bilgi yerel bilgi tabanında bulunmamaktadır.`;

function mapSources(chunks, origin = "local") {
  return (chunks || []).map((c) => ({
    title: c.title,
    category: c.category || origin,
    docId: c.doc_id || c.docId,
    score: Math.round((c.score ?? 0) * 100) / 100,
    origin: c.origin || origin,
  }));
}

function buildContextBlock(label, items) {
  if (!items?.length) return `${label}:\n(kaynak yok)\n`;
  return (
    `${label}:\n` +
    items
      .map(
        (c, i) =>
          `[${i + 1}] ${c.title || c.doc_id || c.docId} (skor=${(c.score ?? 0).toFixed(2)})\n${(c.content || "").slice(0, 500)}`
      )
      .join("\n\n")
  );
}

function filterUsefulChunks(chunks) {
  const withoutTemplates = (chunks || []).filter((c) => !isTemplateChunk(c));
  return withoutTemplates.length ? withoutTemplates : chunks || [];
}

function resolvePetitionType(rawMessage, agent, evrakChunks, mevzuatChunks) {
  if (agent === "istinaf") return "istinaf";
  const merged = [...(evrakChunks || []), ...(mevzuatChunks || [])];
  const fromCorpus = matchEvrakTypeFromCorpus(rawMessage, evrakChunks || []);
  const fromQuery = detectPetitionType(rawMessage, agent);
  if (fromQuery !== "genel-hukuk") return fromQuery;
  return fromCorpus !== "genel-hukuk" ? fromCorpus : fromQuery;
}

function buildPetitionReply(typeId, caseInfo, chunks) {
  return buildPetitionMarkdown(typeId, caseInfo, chunks);
}

function mockBrainSynthesis(rawMessage, localChunks, webChunks, agent, caseInfo) {
  const intent = classifyQuery(rawMessage);
  const local = filterUsefulChunks(localChunks);
  const web = webChunks || [];
  const evrakChunks = webChunks.filter((c) => c.origin?.includes("evrak") || c.category === "Evrak");
  const mevzuatWeb = webChunks.filter((c) => !evrakChunks.includes(c));
  const merged = [...local, ...webChunks];

  if (intent.casual && !isPetitionAgent(agent) && agent !== "mevzuat") {
    return { text: casualReply(rawMessage, caseInfo), sources: [] };
  }

  if (!merged.length) {
    return { text: REFUSAL_TEXT, sources: [] };
  }

  const petitionType = resolvePetitionType(rawMessage, agent, evrakChunks, mevzuatWeb);
  // "başvuru" gibi genel isimler kaldırıldı: "istinaf başvuru süresi NEDİR?" gibi bilgi
  // sorularının yanlışlıkla tam dilekçe taslağı üretmesine yol açıyordu. Artık yalnızca
  // açık bir üretim talebi (dilekçe/hazırla/taslak/oluştur) varsa dilekçe modu tetiklenir.
  if (agent === "istinaf" || agent === "dilekce" || (intent.istinaf && /dilekçe|dilekce|hazırla|taslak|oluştur/i.test(rawMessage))) {
    const text = buildPetitionReply(petitionType, caseInfo, merged);
    return {
      text,
      sources: [...mapSources(local, "local"), ...mapSources(webChunks, "web")],
      petitionType,
    };
  }

  const top = local.slice(0, 3);
  const refs = top.map((c) => c.title || c.doc_id || c.docId).filter(Boolean);
  const detail = top
    .map((c, i) => {
      const snippet = sanitizeLegalText(c.content || "").slice(0, 320);
      return `${i + 1}. **${c.title || c.doc_id}**: ${snippet}`;
    })
    .join("\n\n");

  const webNote =
    web.length > 0
      ? web.length === 1
        ? "İnternet mevzuat kaydı eşleşti."
        : `${web.length} internet mevzuat kaydı eşleşti.`
      : "Yalnızca yerel kaynak kullanıldı.";

  const text = `## Özet
${sanitizeLegalText(rawMessage).slice(0, 160)} — yerel bilgi tabanı taraması tamamlandı.

## Detay
${detail}

## Kaynak
${refs.join(", ") || "—"} · ${webNote}

*Mock mod — gerçek sentez için \`LAWAI_MOCK_LLM=0\` ve Qwen/Foundry modeli kullanın.*`;

  return {
    text,
    sources: [...mapSources(local, "local"), ...mapSources(web, "web")],
  };
}

export class BrainEngine {
  constructor(chatEngine) {
    this.engine = chatEngine;
    this.enabled = process.env.LAWAI_BRAIN !== "0";
    this.liveWeb = process.env.LAWAI_BRAIN_LIVE === "1";
    this.topK = Number(process.env.LAWAI_BRAIN_TOPK) || 8;
  }

  async think({ message, rawMessage, history, acl, agent, caseInfo, userId, tenantId }) {
    const started = Date.now();
    const userText = rawMessage || message;
    const intent = classifyQuery(userText);
    const queryHash = hashBrainQuery(userText, agent || "");

    // Önceki sürümde yalnızca agent seçili değilken (Genel modda) samimi mesaj kısayolu
    // çalışıyordu — "Dilekçe (otomatik)" modu açıkken "nasılsın" gibi bir mesaj bile tam
    // dilekçe taslağı üretiyordu. Seçili mod ne olursa olsun samimi mesaj önceliklidir.
    if (intent.casual) {
      logPerf({ tenantId, agent, latencyMs: Date.now() - started, cached: false, localHits: 0, webHits: 0, ok: true });
      return {
        text: casualReply(userText, caseInfo),
        sources: [],
        brain: { cached: false, localHits: 0, webHits: 0, skipped: true, latencyMs: Date.now() - started },
      };
    }

    if (this.enabled) {
      const cached = getBrainCache({ queryHash, tenantId, agent: agent || "" });
      if (cached) {
        logPerf({
          tenantId,
          agent,
          latencyMs: Date.now() - started,
          cached: true,
          localHits: cached.localSources.length,
          webHits: cached.webSources.length,
          ok: true,
        });
        return {
          text: cached.text,
          sources: [...cached.localSources, ...cached.webSources],
          brain: {
            cached: true,
            cacheId: cached.id,
            hitCount: cached.hitCount,
            localHits: cached.localSources.length,
            webHits: cached.webSources.length,
            latencyMs: Date.now() - started,
          },
        };
      }
    }

    const store = this.engine.getStore();
    const localChunks = filterUsefulChunks(
      store.search(message, this.topK, acl).filter((c) => (c.score ?? 0) >= config.minRetrievalScore)
    );

    const webChunks = await gatherWebSources(message, { liveWeb: this.liveWeb });

    let result;
    if (this.engine.mockMode) {
      result = mockBrainSynthesis(userText, localChunks, webChunks, agent, caseInfo);
    } else {
      result = await this._llmSynthesize(message, history, localChunks, webChunks, agent, caseInfo, userText);
    }

    if (result.text === REFUSAL_TEXT) {
      logPerf({ tenantId, agent, latencyMs: Date.now() - started, cached: false, localHits: 0, webHits: webChunks.length, ok: false });
      return {
        ...result,
        brain: { cached: false, localHits: 0, webHits: webChunks.length, latencyMs: Date.now() - started },
      };
    }

    const localSources = mapSources(localChunks, "local");
    const webSources = mapSources(webChunks, "web");

    if (this.enabled && tenantId && userId) {
      saveBrainCache({
        queryHash,
        tenantId,
        userId,
        agent: agent || "",
        query: userText,
        decisionText: result.text,
        localSources,
        webSources,
        meta: { liveWeb: this.liveWeb, latencyMs: Date.now() - started },
      });
    }

    logPerf({
      tenantId,
      agent,
      latencyMs: Date.now() - started,
      cached: false,
      localHits: localSources.length,
      webHits: webSources.length,
      ok: true,
    });

    return {
      text: result.text,
      sources: result.sources || [...localSources, ...webSources],
      brain: {
        cached: false,
        localHits: localSources.length,
        webHits: webSources.length,
        liveWeb: this.liveWeb,
        latencyMs: Date.now() - started,
      },
    };
  }

  async _llmSynthesize(message, history, localChunks, webChunks, agent, caseInfo, rawMessage) {
    const merged = [...filterUsefulChunks(localChunks), ...(webChunks || [])];
    if (!merged.length) {
      return { text: REFUSAL_TEXT, sources: [] };
    }

    const evrakChunks = webChunks.filter((c) => c.origin?.includes("evrak") || c.category === "Evrak");
    const petitionType = resolvePetitionType(rawMessage || message, agent, evrakChunks, webChunks);
    const wantsDraft =
      classifyQuery(rawMessage || message).istinaf && /dilekçe|dilekce|hazırla|taslak|oluştur/i.test(rawMessage || message);

    if (isPetitionAgent(agent) || agent === "dilekce" || wantsDraft) {
      return {
        text: buildPetitionReply(petitionType, caseInfo, merged),
        sources: [...mapSources(localChunks, "local"), ...mapSources(webChunks, "web")],
      };
    }

    const extra =
      agent === "istinaf"
        ? "\nİstinaf dilekçesi formatında yanıt ver."
        : agent === "dilekce"
          ? `\n${DILEKCE_PROMPT}`
          : agent === "mevzuat"
            ? "\nMevzuat odaklı yanıt ver."
            : agent === "karar"
              ? `\n${KARAR_PROMPT}`
              : "";

    const context = `${buildContextBlock("LOCAL SOURCES", localChunks)}\n\n${buildContextBlock("WEB SOURCES", webChunks)}`;

    const messages = [
      { role: "system", content: `${BRAIN_PROMPT}${extra}` },
      { role: "system", content: context },
      ...(history || []),
      { role: "user", content: message },
    ];

    this.engine.chatClient.settings.maxTokens = config.maxTokens;
    const response = await this.engine.chatClient.completeChat(messages);

    return {
      text: response.choices[0].message.content,
      sources: [...mapSources(localChunks, "local"), ...mapSources(webChunks, "web")],
    };
  }
}
