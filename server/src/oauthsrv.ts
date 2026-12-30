// 🔑 Holos як OAuth-сервер для конектора: Muse (Meta), ChatGPT, Claude та інші MCP-клієнти.
//
// НАВІЩО. Адреса з токеном (/mcp/<64 hex>) працює там, де клієнт приймає голий URL (Claude). Muse
// натомість підключається з хмари Meta через OAuth: питає в сервера, де входити, реєструє себе сам і
// відправляє людину на сторінку входу. Доки цих адрес не було (404), додати Holos у Muse не виходило.
//
// ЯК. Стандартний набір специфікації MCP: RFC 9728 (/.well-known/oauth-protected-resource), RFC 8414
// (/.well-known/oauth-authorization-server), RFC 7591 (самореєстрація клієнта), код + PKCE S256.
// Клієнти публічні, секрету нема: захист тримається на PKCE, точному збігу redirect_uri й згоді людини.
//
// БЕЗПЕКА. Зареєструватись може будь-хто, тож назві клієнта вірити не можна: сторінка згоди показує
// ДОМЕН, куди піде доступ. У базі лише sha256 кодів і токенів. Код і оновлення - одноразові.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { q, one } from "./db.js";

export const OAUTH_SCOPE = "mcp";
export const ACCESS_TTL_S = 24 * 3600;      // відкликання діє одразу (токен щоразу звіряється з базою)
const REFRESH_DAYS = 90;
const CODE_TTL_S = 300;
/** Клієнт міг не отримати відповідь і повторити оновлення - у цьому вікні це не крадіжка токена. */
export const REFRESH_GRACE_S = 120;

const sha = (s: string): string => createHash("sha256").update(s).digest("hex");
const secret = (prefix: string): string => prefix + randomBytes(32).toString("base64url");
export const isAccessToken = (t: unknown): boolean => typeof t === "string" && /^hat_[A-Za-z0-9_-]{43}$/.test(t);

export class OAuthError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}

// ---------------------------------------------------------------------------
// ЧИСТЕ (юніти - test/oauthsrv.test.mjs)
// ---------------------------------------------------------------------------
const trimBase = (b: string): string => b.replace(/\/$/, "");
export const resourceUrl = (base: string): string => `${trimBase(base)}/mcp`;

export const protectedResourceMeta = (base: string) => ({
  resource: resourceUrl(base),
  authorization_servers: [trimBase(base)],
  scopes_supported: [OAUTH_SCOPE],
  bearer_methods_supported: ["header"],
  resource_name: "Holos by Rozum",
});

export const authServerMeta = (base: string) => {
  const b = trimBase(base);
  return {
    issuer: b,
    authorization_endpoint: `${b}/oauth/authorize`,
    token_endpoint: `${b}/oauth/token`,
    registration_endpoint: `${b}/oauth/register`,
    scopes_supported: [OAUTH_SCOPE],
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"],
    code_challenge_methods_supported: ["S256"],
    authorization_response_iss_parameter_supported: true,
  };
};

/** Заголовок 401: саме з нього клієнт дізнається, де входити. */
export const wwwAuthenticate = (base: string, hadToken: boolean): string =>
  `Bearer realm="holos", ${hadToken ? 'error="invalid_token", ' : ""}resource_metadata="${trimBase(base)}/.well-known/oauth-protected-resource/mcp", scope="${OAUTH_SCOPE}"`;

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const APP_SCHEMES = new Set(["cursor:", "vscode:", "vscode-insiders:", "windsurf:"]);

/** Куди дозволено повертати код: https, локальний застосунок (http на loopback) або відомий редактор. */
export function redirectOk(raw: unknown): boolean {
  if (typeof raw !== "string" || !raw || raw.length > 1000 || raw.includes("#") || /[\s\\]/.test(raw)) return false;
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.username || u.password) return false;
  if (u.protocol === "https:") return !!u.hostname;
  if (u.protocol === "http:") return LOOPBACK.has(u.hostname);
  return APP_SCHEMES.has(u.protocol);
}

/** Точний збіг; лише для loopback порт може бути інший (RFC 8252: застосунок бере вільний). */
export function redirectMatches(registered: string[], got: string): boolean {
  if (!redirectOk(got)) return false;
  if (registered.includes(got)) return true;
  const g = new URL(got);
  if (g.protocol !== "http:") return false;
  return registered.some((r) => {
    const u = new URL(r);
    return u.protocol === "http:" && u.hostname === g.hostname && u.pathname === g.pathname && u.search === g.search;
  });
}

const KNOWN: Record<string, string> = {
  "agent.meta.ai": "Muse (Meta)", "claude.ai": "Claude", "claude.com": "Claude", "chatgpt.com": "ChatGPT",
};
/** Домен отримувача й назва сервісу, якщо це один із відомих (назву від самого клієнта не беремо на віру). */
export function redirectTarget(uri: string): { host: string; known: string } {
  const u = new URL(uri);
  if (u.protocol === "http:") return { host: "застосунок на цьому комп'ютері", known: "" };
  if (u.protocol !== "https:") return { host: `застосунок ${u.protocol.slice(0, -1)}`, known: "" };
  return { host: u.host, known: Object.hasOwn(KNOWN, u.host) ? KNOWN[u.host] : "" };
}

export function pkceOk(verifier: unknown, challenge: string): boolean {
  if (typeof verifier !== "string" || !/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  const a = Buffer.from(createHash("sha256").update(verifier).digest("base64url")), b = Buffer.from(challenge);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Ресурс, для якого просять токен (RFC 8707): лише наш /mcp. Не названо - теж він. */
export function resourceOk(raw: unknown, base: string): boolean {
  if (raw === undefined || raw === null || raw === "") return true;
  if (typeof raw !== "string") return false;
  try {
    const u = new URL(raw), b = new URL(base);
    return u.origin === b.origin && (u.pathname === "/" || u.pathname === "/mcp" || u.pathname.startsWith("/mcp/"));
  } catch { return false; }
}

/** Куди повернути людину після входу - лише на нашу сторінку згоди, ніколи на чужу адресу. */
export const safeNext = (raw: unknown): string =>
  typeof raw === "string" && raw.length < 3500 && /^\/oauth\/authorize\?[\x21-\x7e]+$/.test(raw) ? raw : "";

export function redirectWith(uri: string, params: Record<string, string | undefined>): string {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  return u.toString();
}

const cleanName = (raw: unknown): string =>
  String(typeof raw === "string" ? raw : "").replace(/[\p{C}<>]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);

// ---------------------------------------------------------------------------
// КЛІЄНТИ
// ---------------------------------------------------------------------------
export type OAuthClient = { id: string; name: string; redirect_uris: string[] };

export async function registerClient(body: any): Promise<Record<string, unknown>> {
  const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris : [];
  if (!uris.length || uris.length > 10 || !uris.every(redirectOk))
    throw new OAuthError("invalid_redirect_uri", "redirect_uris: 1-10 https URLs (http only for localhost)");
  // реєстрація відкрита, тож ті, ким так ніхто й не скористався, прибираємо
  await q(`delete from oauth_client c where c.created_at < now() - interval '90 days'
             and not exists (select 1 from oauth_grant g where g.client_id = c.id)`);
  const id = "holos_" + randomBytes(16).toString("hex");
  const name = cleanName(body?.client_name) || redirectTarget(uris[0]).host;
  await q(`insert into oauth_client(id, name, redirect_uris) values($1,$2,$3)`, [id, name, JSON.stringify(uris)]);
  return {
    client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: name, redirect_uris: uris,
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"],
    token_endpoint_auth_method: "none", scope: OAUTH_SCOPE,
  };
}

export type AuthRequest = { client: OAuthClient; redirectUri: string; challenge: string; state: string };

/**
 * Перевірка запиту на вхід. Помилка з `redirect` - повертаємо клієнту; без нього (невідомий клієнт чи
 * чужа адреса повернення) - показуємо людині: редирект на неперевірену адресу був би дірою.
 */
export async function checkAuthRequest(p: Record<string, any>, base: string): Promise<{ ok: AuthRequest } | { error: string; redirect?: string }> {
  const client = typeof p.client_id === "string"
    ? await one<OAuthClient>(`select id, name, redirect_uris from oauth_client where id=$1`, [p.client_id]) : null;
  if (!client) return { error: "Holos не знає цього застосунку. Видали конектор у сервісі, з якого ти прийшов, і додай його заново." };
  const uri = typeof p.redirect_uri === "string" ? p.redirect_uri : "";
  if (!redirectMatches(client.redirect_uris, uri))
    return { error: "Адреса повернення не збігається з тією, яку застосунок зареєстрував. Видали конектор і додай його заново." };
  const state = typeof p.state === "string" ? p.state : "";
  const back = (error: string, d: string) => ({ error: d, redirect: redirectWith(uri, { error, error_description: d, state, iss: trimBase(base) }) });
  if (p.response_type !== "code") return back("unsupported_response_type", "response_type must be code");
  if (p.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(String(p.code_challenge ?? "")))
    return back("invalid_request", "PKCE with S256 is required");
  if (!resourceOk(p.resource, base)) return back("invalid_target", "unknown resource");
  return { ok: { client, redirectUri: uri, challenge: String(p.code_challenge), state } };
}

export async function issueCode(r: AuthRequest, userId: string, wsId: string | null): Promise<string> {
  const code = secret("hac_");
  await q(`delete from oauth_code where expires_at < now()`);
  await q(`insert into oauth_code(code_hash, client_id, user_id, workspace_id, redirect_uri, challenge, expires_at)
           values($1,$2,$3,$4,$5,$6, now() + make_interval(secs => $7))`,
    [sha(code), r.client.id, userId, wsId, r.redirectUri, r.challenge, CODE_TTL_S]);
  return code;
}

// ---------------------------------------------------------------------------
// ТОКЕНИ
// ---------------------------------------------------------------------------
async function issueTokens(grantId: string) {
  const access = secret("hat_"), refresh = secret("hrt_");
  await q(`delete from oauth_token where grant_id=$1 and expires_at < now()`, [grantId]);
  await q(`insert into oauth_token(token_hash, grant_id, kind, expires_at) values
             ($1,$3,'access', now() + make_interval(secs => $4)), ($2,$3,'refresh', now() + make_interval(days => $5))`,
    [sha(access), sha(refresh), grantId, ACCESS_TTL_S, REFRESH_DAYS]);
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: OAUTH_SCOPE };
}

export async function tokenEndpoint(b: any, base: string) {
  const clientId = String(b?.client_id ?? "");
  if (!resourceOk(b?.resource, base)) throw new OAuthError("invalid_target", "unknown resource");
  if (b?.grant_type === "authorization_code") {
    // видаляємо одразу: код діє один раз, навіть якщо два запити прийшли водночас
    const c = await one<{ client_id: string; user_id: string; workspace_id: string | null; redirect_uri: string; challenge: string; live: boolean }>(
      `delete from oauth_code where code_hash=$1
       returning client_id, user_id, workspace_id, redirect_uri, challenge, expires_at > now() as live`, [sha(String(b.code ?? ""))]);
    if (!c || !c.live || c.client_id !== clientId || c.redirect_uri !== String(b.redirect_uri ?? "") || !pkceOk(b.code_verifier, c.challenge))
      throw new OAuthError("invalid_grant", "authorization code is invalid, expired or already used");
    // повторне підключення того самого застосунку замінює попереднє
    await q(`delete from oauth_grant where client_id=$1 and user_id=$2`, [c.client_id, c.user_id]);
    const g = await one<{ id: string }>(
      `insert into oauth_grant(client_id, user_id, active_workspace_id, redirect_uri) values($1,$2,$3,$4) returning id`,
      [c.client_id, c.user_id, c.workspace_id, c.redirect_uri]);
    return issueTokens(g!.id);
  }
  if (b?.grant_type === "refresh_token") {
    const t = await one<{ grant_id: string; used_s: number | null; live: boolean }>(
      `select t.grant_id, extract(epoch from now() - t.used_at)::float8 as used_s, t.expires_at > now() as live
         from oauth_token t join oauth_grant g on g.id=t.grant_id join app_user u on u.id=g.user_id
        where t.token_hash=$1 and t.kind='refresh' and g.client_id=$2 and u.deleted_at is null`,
      [sha(String(b.refresh_token ?? "")), clientId]);
    if (!t || !t.live) throw new OAuthError("invalid_grant", "refresh token is invalid or expired");
    if (t.used_s !== null && t.used_s > REFRESH_GRACE_S) {
      // давно використаний токен прийшов знову - його хтось скопіював: гасимо все підключення
      await q(`delete from oauth_grant where id=$1`, [t.grant_id]);
      throw new OAuthError("invalid_grant", "refresh token was already used");
    }
    await q(`update oauth_token set used_at=coalesce(used_at, now()) where token_hash=$1`, [sha(String(b.refresh_token))]);
    return issueTokens(t.grant_id);
  }
  throw new OAuthError("unsupported_grant_type", "use authorization_code or refresh_token");
}

/** Чий це токен доступу: підключення й людина (кабінет і роль далі рахує mcp.ts, як і для адреси з токеном). */
export const grantByAccess = (token: string) =>
  one<{ id: string }>(`select g.id from oauth_token t join oauth_grant g on g.id=t.grant_id
                        where t.token_hash=$1 and t.kind='access' and t.expires_at > now()`, [sha(token)]);

// ---------------------------------------------------------------------------
// КАБІНЕТ: що підключено
// ---------------------------------------------------------------------------
export async function connectedApps(userId: string) {
  const rows = await q<{ id: string; name: string; redirect_uri: string; created_at: string; last_used_at: string | null }>(
    `select g.id, c.name, g.redirect_uri, g.created_at, g.last_used_at
       from oauth_grant g join oauth_client c on c.id=g.client_id where g.user_id=$1 order by g.created_at desc`, [userId]);
  return rows.map((r) => {
    const t = redirectTarget(r.redirect_uri);
    return { id: r.id, name: t.known || r.name, host: t.host, createdAt: r.created_at, lastUsed: r.last_used_at };
  });
}
export const revokeApp = async (userId: string, id: string): Promise<boolean> =>
  (await q(`delete from oauth_grant where id=$1 and user_id=$2 returning id`, [id, userId])).length > 0;

// ---------------------------------------------------------------------------
// СТОРІНКА ЗГОДИ
// ---------------------------------------------------------------------------
const esc = (s: unknown): string => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const page = (title: string, body: string): string => `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#FFF8F5;color:#190D14;font:15px/1.55 Inter,-apple-system,Segoe UI,Roboto,sans-serif}.c{width:100%;max-width:440px;background:#fff;border:1px solid #F0D7DF;border-radius:20px;padding:28px;box-shadow:0 20px 60px rgba(80,0,36,.12)}h1{font-size:22px;line-height:1.25;margin:0 0 12px;overflow-wrap:anywhere}p{margin:0 0 12px;overflow-wrap:anywhere}ul{margin:0 0 14px;padding-left:20px}.m{color:#6E5A64;font-size:13.5px}.w{background:#FFF1D6;border:1px solid #F0CF8A;border-radius:12px;padding:10px 12px;font-size:13.5px}.b{display:flex;gap:10px;margin-top:18px}button{flex:1;font:inherit;font-weight:650;padding:13px;border-radius:12px;cursor:pointer;border:1px solid #E6C9D3;background:#fff;color:#190D14}button.p{background:#C20F57;border-color:#C20F57;color:#fff}button:disabled{opacity:.5}#e{color:#B42318;margin-top:12px;font-size:14px}</style></head><body><main class="c">${body}</main></body></html>`;

export const errorPage = (msg: string): string => page("Не вдалося підключити", `<h1>Не вдалося підключити</h1><p>${esc(msg)}</p>`);

export function consentPage(r: AuthRequest, email: string): string {
  const t = redirectTarget(r.redirectUri);
  const who = t.known || r.client.name;
  return page(`Підключити ${who}`, `<h1>Підключити ${esc(who)} до Holos?</h1>
<p>Ти ввійшов як <b>${esc(email)}</b>. Доступ отримає: <b>${esc(t.host)}</b>.</p>
<p>Сервіс зможе від твого імені, в межах твоєї ролі, в усіх твоїх брендах:</p>
<ul><li>читати бренд, матеріали, пости, коментарі й статистику;</li><li>створювати, змінювати й видаляти чернетки;</li><li>планувати й публікувати пости, відповідати на коментарі.</li></ul>
${t.known ? "" : `<p class="w">Holos не знає цього сервісу, а назву «${esc(r.client.name)}» він вказав сам. Дозволяй, лише якщо ти щойно почав підключення саме звідти.</p>`}
<p class="m">Відключити можна будь-коли: Інструменти → Підключення до AI-сервісів.</p>
<div class="b"><button id="no">Скасувати</button><button id="yes" class="p">Дозволити</button></div><div id="e" role="alert"></div>
<script>
const go=async(allow)=>{const b=[...document.querySelectorAll('button')];b.forEach(x=>x.disabled=true);
try{const r=await fetch('/oauth/authorize'+location.search,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({allow})});
const j=await r.json().catch(()=>({}));if(!r.ok||!j.redirect)throw new Error(j.error||'Не вдалося, спробуй ще раз');location.href=j.redirect;}
catch(e){document.getElementById('e').textContent=e.message;b.forEach(x=>x.disabled=false);}};
document.getElementById('yes').onclick=()=>go(true);document.getElementById('no').onclick=()=>go(false);
</script>`);
}
