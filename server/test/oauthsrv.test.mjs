// 🔑 OAuth конектора (Muse, ChatGPT…): чисті правила. Помилка тут - або сервіс не підключиться зовсім
// (Muse бачить не ті адреси), або код доступу піде не туди.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  redirectOk, redirectMatches, redirectTarget, pkceOk, resourceOk, safeNext, redirectWith,
  protectedResourceMeta, authServerMeta, wwwAuthenticate, isAccessToken, consentPage,
} from "../dist/oauthsrv.js";

const BASE = "https://holos.rozum.one";
const MUSE = "https://agent.meta.ai/api/hatch/oauth/callback";

test("метадані: адреси абсолютні, ресурс - /mcp, PKCE S256 і самореєстрація названі", () => {
  const r = protectedResourceMeta(BASE + "/"), a = authServerMeta(BASE + "/");
  assert.equal(r.resource, BASE + "/mcp");
  assert.deepEqual(r.authorization_servers, [a.issuer]);
  assert.equal(a.registration_endpoint, BASE + "/oauth/register");
  assert.deepEqual(a.code_challenge_methods_supported, ["S256"]);
  assert.match(wwwAuthenticate(BASE, false), /resource_metadata="https:\/\/holos\.rozum\.one\/\.well-known\/oauth-protected-resource\/mcp"/);
  assert.ok(!wwwAuthenticate(BASE, false).includes("invalid_token"));
  assert.ok(wwwAuthenticate(BASE, true).includes('error="invalid_token"'));
});

test("redirectOk: https, loopback і відомі редактори; решта - ні", () => {
  for (const ok of [MUSE, "https://claude.ai/api/mcp/auth_callback", "http://localhost:3118/callback", "http://127.0.0.1/cb", "cursor://anysphere.cursor-mcp/oauth/callback"])
    assert.equal(redirectOk(ok), true, ok);
  for (const bad of ["http://evil.com/cb", "javascript:alert(1)", "data:text/html,x", "https://a@evil.com/", MUSE + "#x", "https://evil.com\\@agent.meta.ai/", "", null, 5, "myapp://cb"])
    assert.equal(redirectOk(bad), false, String(bad));
});

test("redirectMatches: точний збіг, порт вільний лише на loopback", () => {
  assert.equal(redirectMatches([MUSE], MUSE), true);
  assert.equal(redirectMatches([MUSE], MUSE + "/x"), false);
  assert.equal(redirectMatches([MUSE], MUSE + "?a=1"), false);
  assert.equal(redirectMatches(["https://a.com/cb"], "https://a.com:444/cb"), false);
  assert.equal(redirectMatches(["http://127.0.0.1:1/cb"], "http://127.0.0.1:2/cb"), true);
  assert.equal(redirectMatches(["http://127.0.0.1:1/cb"], "http://127.0.0.1:2/other"), false);
});

test("redirectTarget: відомий лише точний домен", () => {
  assert.equal(redirectTarget(MUSE).known, "Muse (Meta)");
  assert.equal(redirectTarget("https://agent.meta.ai.evil.com/").known, "");
  assert.equal(redirectTarget("https://constructor/").known, "");
});

test("pkceOk: лише правильний verifier", () => {
  const v = "a".repeat(43), c = createHash("sha256").update(v).digest("base64url");
  assert.equal(pkceOk(v, c), true);
  assert.equal(pkceOk("b".repeat(43), c), false);
  assert.equal(pkceOk("short", c), false);
  assert.equal(pkceOk(undefined, c), false);
});

test("resourceOk: свій /mcp або не названо", () => {
  for (const ok of [undefined, "", BASE, BASE + "/", BASE + "/mcp"]) assert.equal(resourceOk(ok, BASE), true, String(ok));
  for (const bad of ["https://evil.com/mcp", BASE + "/api", "x", ["a"]]) assert.equal(resourceOk(bad, BASE), false, String(bad));
});

test("safeNext: після входу - лише на свою сторінку згоди", () => {
  assert.equal(safeNext("/oauth/authorize?client_id=x&state=y"), "/oauth/authorize?client_id=x&state=y");
  for (const bad of ["//evil.com", "https://evil.com", "/app", "/oauth/authorize", "/oauth/authorize?a\r\nb", undefined]) assert.equal(safeNext(bad), "");
});

test("redirectWith: параметри клієнта лишаються, порожні не додаються", () => {
  assert.equal(redirectWith("https://a.com/cb?k=1", { code: "c d", state: "" }), "https://a.com/cb?k=1&code=c+d");
});

test("isAccessToken: формат до запиту в базу", () => {
  assert.equal(isAccessToken("hat_" + "a".repeat(43)), true);
  for (const bad of ["hrt_" + "a".repeat(43), "hat_", "a".repeat(64), null]) assert.equal(isAccessToken(bad), false);
});

test("сторінка згоди: чужа назва екранована, про невідомий сервіс попереджаємо", () => {
  const mk = (uri, name) => consentPage({ client: { id: "x", name, redirect_uris: [uri] }, redirectUri: uri, challenge: "", state: "" }, "a@b.c");
  const bad = mk("https://evil.com/cb", '<img src=x onerror="1">');
  assert.ok(!bad.includes("<img") && bad.includes("evil.com") && bad.includes('class="w"'));
  const muse = mk(MUSE, "Claude");
  assert.ok(muse.includes("Muse (Meta)") && muse.includes("agent.meta.ai") && !muse.includes('class="w"'));
});
