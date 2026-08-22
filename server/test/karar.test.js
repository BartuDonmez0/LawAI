import test from "node:test";
import assert from "node:assert/strict";
import { KARAR_TOPICS, getKararTopic, listKararTopics } from "../src/ingest/kararCatalog.js";
import { toKararMarkdown, kararCorpusStats } from "../src/ingest/kararFetcher.js";
import { searchEmsalKarar, getEmsalKararContent } from "../src/ingest/bedestenClient.js";

test("karar catalog has practice-area topics", () => {
  assert.ok(KARAR_TOPICS.length >= 5);
  for (const t of KARAR_TOPICS) {
    assert.ok(t.id && t.title && t.birimAdi && t.phrases?.length);
  }
  assert.ok(getKararTopic("istinaf"));
  assert.equal(getKararTopic("does-not-exist"), null);
  assert.ok(listKararTopics().every((t) => !t.phrases));
});

test("karar markdown has required frontmatter + body", () => {
  const md = toKararMarkdown({
    topic: getKararTopic("bosanma"),
    entry: {
      documentId: "12345",
      birimAdi: "YARGITAY 2. HUKUK DAİRESİ",
      esasNo: "2023/100",
      kararNo: "2023/900",
      kararTarihi: "2023-05-01",
    },
    plainText: "Taraflar arasındaki boşanma davasının yapılan muhakemesi sonunda...",
  });

  assert.match(md, /^---/);
  assert.match(md, /category: Karar/);
  assert.match(md, /id: karar-12345/);
  assert.match(md, /birimAdi: YARGITAY 2\. HUKUK DAİRESİ/);
  assert.match(md, /esasNo: 2023\/100/);
  assert.match(md, /Taraflar arasındaki boşanma/);
});

test("karar markdown survives missing entry fields", () => {
  const md = toKararMarkdown({
    topic: getKararTopic("icra-itiraz"),
    entry: { documentId: "999" },
    plainText: "Kısa metin ama 200 karakterden uzun olacak şekilde tekrar tekrar yazılmış bir örnek karar metni parçası burada yer almaktadır ve testin geçmesi için yeterli uzunlukta olması gerekmektedir, bu yüzden biraz daha ekliyoruz.",
  });
  assert.match(md, /id: karar-999/);
  assert.doesNotMatch(md, /undefined/);
});

test("karar corpus stats shape", () => {
  const stats = kararCorpusStats();
  assert.ok(typeof stats.kararlar === "number");
  assert.ok(typeof stats.topics === "number");
  assert.ok(stats.manifest);
});

test("searchEmsalKarar posts to /emsal-karar/searchDocuments with wrapped body", async () => {
  const originalFetch = global.fetch;
  let capturedUrl, capturedBody;
  global.fetch = async (url, opts) => {
    capturedUrl = url;
    capturedBody = JSON.parse(opts.body);
    return {
      ok: true,
      status: 200,
      headers: new Map(),
      json: async () => ({
        metadata: { FMTY: "SUCCESS" },
        data: { emsalKararList: [{ documentId: "abc", birimAdi: "YARGITAYKARARI" }] },
      }),
    };
  };

  try {
    const results = await searchEmsalKarar({ phrase: "test ifadesi", birimAdi: "YARGITAYKARARI" });
    assert.equal(capturedUrl, "https://bedesten.adalet.gov.tr/emsal-karar/searchDocuments");
    assert.equal(capturedBody.applicationName, "UyapMevzuat");
    assert.equal(capturedBody.data.phrase, "test ifadesi");
    assert.equal(capturedBody.data.birimAdi, "YARGITAYKARARI");
    assert.equal(results.length, 1);
    assert.equal(results[0].documentId, "abc");
  } finally {
    global.fetch = originalFetch;
  }
});

test("getEmsalKararContent posts to /emsal-karar/getDocumentContent", async () => {
  const originalFetch = global.fetch;
  let capturedUrl, capturedBody;
  global.fetch = async (url, opts) => {
    capturedUrl = url;
    capturedBody = JSON.parse(opts.body);
    return {
      ok: true,
      status: 200,
      headers: new Map(),
      json: async () => ({
        metadata: { FMTY: "SUCCESS" },
        data: { content: Buffer.from("<p>karar metni</p>").toString("base64"), mimeType: "text/html" },
      }),
    };
  };

  try {
    const { raw, mimeType } = await getEmsalKararContent("doc-1");
    assert.equal(capturedUrl, "https://bedesten.adalet.gov.tr/emsal-karar/getDocumentContent");
    assert.equal(capturedBody.data.documentId, "doc-1");
    assert.equal(mimeType, "text/html");
    assert.equal(Buffer.from(raw, "base64").toString("utf-8"), "<p>karar metni</p>");
  } finally {
    global.fetch = originalFetch;
  }
});
