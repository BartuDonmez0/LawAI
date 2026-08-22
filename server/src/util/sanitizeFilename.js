/** Content-Disposition başlığına ve dosya sistemine güvenli, yol geçişi (../) içermeyen dosya adı */
export function sanitizeFilename(name, fallback = "lawai-dilekce") {
  return String(name || fallback).replace(/[^a-zA-Z0-9._-]/g, "_");
}
