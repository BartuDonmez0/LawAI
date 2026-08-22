/**
 * Basit, bağımlılıksız bellek-içi sabit pencere (fixed window) hız sınırlayıcı.
 * İnternete açık çalışacak tek-instance bir Node sunucusu için yeterli; çok sunuculu
 * (yatay ölçekli) bir dağıtımda Redis tabanlı bir çözüme geçilmeli.
 */
export function rateLimit({ windowMs, max, message }) {
  const hits = new Map(); // ip -> { count, resetAt }

  setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(ip);
    }
  }, Math.min(windowMs, 60000)).unref();

  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const now = Date.now();
    let entry = hits.get(ip);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(ip, entry);
    }

    entry.count += 1;

    if (entry.count > max) {
      const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({ error: message || "Çok fazla istek — lütfen biraz sonra tekrar deneyin." });
    }

    next();
  };
}
