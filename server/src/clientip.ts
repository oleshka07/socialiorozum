// Адреса клієнта для лімітів спроб. nginx перед застосунком ставить X-Real-IP сам (перезаписує те, що
// надіслав клієнт), а X-Forwarded-For наш конфіг не чіпає - туди клієнт пише що завгодно, тож ліміт за ним
// нічого не обмежує. Заголовку віримо лише від проксі поруч (loopback чи мережа Docker).
import { isIP } from "node:net";

const LOCAL = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd])/i;
const bare = (a: unknown) => String(a ?? "").trim().replace(/^::ffff:/i, "");

export function clientIp(req: { headers: Record<string, any>; raw?: { socket?: { remoteAddress?: string } }; socket?: { remoteAddress?: string } }): string {
  const peer = bare(req.raw?.socket?.remoteAddress ?? req.socket?.remoteAddress);
  const real = bare(req.headers["x-real-ip"]);
  return LOCAL.test(peer) && isIP(real) ? real : peer || "?";
}
