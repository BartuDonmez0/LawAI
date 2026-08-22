function escapeRtf(text) {
  return String(text || "")
    .replace(/\\/g, "\\\\")
    .replace(/{/g, "\\{")
    .replace(/}/g, "\\}")
    .replace(/\n/g, "\\par\n");
}

export function createRtfBuffer(text) {
  const body = escapeRtf(text);
  return Buffer.from(
    `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0\\fnil\\fcharset162 Times New Roman;}}\\f0\\fs24\n${body}\n}`,
    "utf-8"
  );
}
