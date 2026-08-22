import { zipStore, zipReadEntry } from "./zipMinimal.js";

function sanitizeCdata(text) {
  return String(text || "").replace(/\r\n/g, "\n").replace(/\]\]>/g, "]] >");
}

function buildContentXml(text) {
  const body = sanitizeCdata(text);
  const lines = body.split("\n");
  let offset = 0;
  const elements = [];

  for (const line of lines) {
    const len = line.length;
    elements.push(
      `<paragraph Alignment="0" LeftIndent="0.0" RightIndent="0.0" LineSpacing="1.15" SpaceAfter="0.0">` +
        `<content startOffset="${offset}" length="${len}" Family="Times New Roman" Size="12" Bold="false" Italic="false" Underline="false"/>` +
        `</paragraph>`
    );
    offset += len + 1;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<template format_id="1.8">
<content><![CDATA[${body}]]></content>
<properties>
  <pageFormat mediaSizeName="1" leftMargin="70.866142" rightMargin="70.866142" topMargin="70.866142" bottomMargin="70.866142"/>
</properties>
<elements>
${elements.join("\n")}
</elements>
</template>`;
}

export function createUdfBuffer(text) {
  const xml = buildContentXml(text);
  return zipStore([{ name: "content.xml", data: xml }]);
}

export function parseUdfText(buffer) {
  const entry = zipReadEntry(buffer, "content.xml");
  if (!entry) throw new Error("content.xml bulunamadı — geçerli UDF değil");

  const xml = entry.toString("utf-8");
  const cdata = xml.match(/<content><!\[CDATA\[([\s\S]*?)\]\]><\/content>/i);
  if (cdata) return cdata[1];

  const plain = xml.match(/<content>([\s\S]*?)<\/content>/i);
  if (plain) return plain[1].replace(/<[^>]+>/g, "").trim();

  return xml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
