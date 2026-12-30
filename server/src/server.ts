import Fastify from "fastify";
import cors from "@fastify/cors";
import fstatic from "@fastify/static";
import multipart from "@fastify/multipart";
import cookie from "@fastify/cookie";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync } from "node:fs";
import { createHash, createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { env } from "./env.js";
import { q, one } from "./db.js";
import { executeStep, STEP_ORDER, StepKey, DEFAULT_PROMPTS, deriveVoice, deriveBrandFromText, generateStrategy, adaptForChannels, generatePostsOnePass, buildLitePrompt, rewritePost, generateChannelPlan, atomizePost, extractIdeasFromText, ideaMode, matchPlanSlots, buildLiteSkeleton, suggestHashtags, directorVerdict, aiAudit, deAiFix, storytellingVerdict, normFormat, FORMATS, suggestHooks, suggestHeadline, reelsScript, sliceToReels, publishQuestions, suggestDevelopment, suggestLeadMagnets, buildLeadMagnet, topPatterns, generateThreadsTakes, repeatVariant, expandTake, threadsStarterPack, threadsNicheReview, DEFAULT_MAIN_MODEL, PLAN_MAX_PPW, buildTopicFuel } from "./pipeline.js";
import { startReelJob, parseReelScript } from "./reelvideo.js";
import * as tg from "./telegram.js";
import * as threads from "./threads.js";
import { tgLink, fbLink, liLink } from "./permalink.js";
import { verifyInitData } from "./tgauth.js";
import { createBotDraft, publishNow, connectedNets, schedule as tgSchedule, aiRewrite as tgRewrite, zonedToUtc } from "./tgcompose.js";
import * as linkedin from "./linkedin.js";
import * as youtube from "./youtube.js";
import * as tiktok from "./tiktok.js";
import * as meta from "./meta.js";
import * as fireflies from "./fireflies.js";
import * as grain from "./grain.js";
import * as meetgeek from "./meetgeek.js";
const TRANSCRIBERS: Record<string, { listTranscripts: (k: string) => Promise<any[]>; getTranscript: (k: string, id: string) => Promise<{ title: string; text: string }> }> = { fireflies, grain, meetgeek };
const transMod = (p?: string | null) => TRANSCRIBERS[p || "fireflies"] || fireflies;
import * as auth from "./auth.js";
import { clientIp } from "./clientip.js";
import { sendVerifyEmail, sendResetEmail, sendDeletionScheduledEmail, sendEmailChangedNotice, sendEmailChangeConfirm } from "./email.js";
import { logEvent } from "./log.js";
import { startAutopost } from "./autopost.js";
import { startRssPoller, pullFeed } from "./rss-poller.js";
import { resolveSource } from "./rss-resolver.js";
import { MEDIA_DIR, saveMedia, saveMediaFile, deleteMediaFile, deleteMediaAsset, convertAllHeif, fixLegacyVideos, getThumb, sniffKind } from "./media.js";
import { putChunk, ChunkError, CHUNK_MAX, headerFileName } from "./chunks.js";
import { normalizeMeeting, saveMeeting } from "./meetings.js";
import { spendStatus, SpendCapError, CAPS } from "./spend.js";
import { spreadTimes, topicAngles } from "./textkind.js";
import { startJob, getJob, getJobByKey, jobView, markLostJobs } from "./jobs.js";
import { startMontage, MONTAGE_MAX_CLIPS, montageStyle, brandEndText, setReelCover, MontageError, startPostSubtitles } from "./montage.js";
import { normSubLang, SUB_LANG_ORDER, SUB_LANGS, SUB_NETS, langCode } from "./montage-plan.js";
import { tgStoryView, useBizForBrand, dropBizFromBrand, tgStoryReady, brandBiz, bizLabel } from "./tgstory.js";
import { relayView, addRelay, dropRelay, setRelayIdeas, onRelayUpdate, relaySecret, startChatIdeas, chatIdeasNow } from "./tgrelay.js";
import { waReady } from "./wastatus.js";
import { styleSubLangs } from "./sublang.js";
import { spreadText, normTransition, normMood, normTemplate, normSubPreset, normSubPos, normHex, normMontageStyle, TEMPLATES, TEMPLATE_ORDER, templatePlan, SUB_PRESETS, SUB_ORDER } from "./montage-plan.js";
import { ttsReady, musicReady } from "./tts.js";
import { readdir, stat, statfs } from "node:fs/promises";
import { startMeetingPull, testPull, pullOnce } from "./meetings-pull.js";
import { startGdrivePoller, pullGdriveFolder } from "./gdrive-poller.js";
import * as gdrive from "./gdrive.js";
import { publishPostToChannels, alreadySentNetworks, startReelPublishJob, reelSentNetworks, closeSlotsIfDone, enabledNets, beginShutdown, publishesInFlight, unschedulePost, afterAiRewrite, isPublishingNow, PUB_NETS } from "./publisher.js";
import { ttCreator, canDirect, startTikTokWatch } from "./vidpub.js";
import { startLifecycleWorker } from "./lifecycle.js";
import { LIB_HIDDEN, libraryItems, libraryStats, archiveDays, setArchiveDays, archiveSweepWorkspace, setArchived, setTitle, diskSpace } from "./medialib.js";
import { cleanTitle } from "./medialib-plan.js";
import { startDigest } from "./digest.js";
import { startCommentNotify, notifyOn, setNotify } from "./tgcomments.js";
import { startAlerts, alertsView, saveAlertSettings, sendTestAlert, sendDigest, resolveAlert, runProbes, probeBuddy, backupSpace } from "./alerts.js";
import { BACKUPS_MAX_BYTES, DISK_FREE_MIN_BYTES } from "./alerts-plan.js";
import { botBrands, setBotBrand, homeIfLost } from "./tgbrand.js";
import { moveMtSession } from "./tgmontage.js";
import { startMetrics, networkBenchmarks, collectWorkspace, analyticsFor, bestTimesFor, bestTimeAuto } from "./metrics.js";
import { slotNets, freeAt, scheduleConflicts, describeConflicts } from "./schedule.js";
import { briefMismatch, brandTextOf } from "./textkind.js";
import { startDiary } from "./diary.js";
import { startThreadsAuto } from "./threads-auto.js";
import { startComments, commentStates, queueMissingComments, processDue as processDueComments, COMMENT_NETS } from "./comments.js";
import { collectInbox, replyToComment, skipComment, isInboxNet, inboxDrafts, INBOX_NETS, type InboxNet } from "./inbox.js";
import { cleanAlt } from "./igextras.js";
import { BRAND, legacyHosts, legacyRedirect } from "./brand.js";
import { getSettingText, getSetting, setSetting } from "./settings.js";
import { runAbTest, modelCatalog, abSpend } from "./abtest.js";
import { contextReview, contextIssueCount, suggestFieldFix } from "./context-check.js";
import { generateImageForPost, imageProviders, imageCosts, overlayForPost, attachCroppedImage, stockPhotoOptions, attachStockPhoto, appendCroppedSlide } from "./images.js";
import { secretStatuses, setSecret, clearSecret, refreshSecrets } from "./secrets.js";
import { kieCatalog, kieCredits, kieReady } from "./kie.js";
import { initTelegramBot, createConnectLink, handleUpdate, botEnabled, botUsername, registerOwnBotWebhook, sharedBotDmWorks, sharedDmState, foreignHookOf, hookSecret, sameSecret, ownBotToken, refreshOwnBotWebhooks, initHookBase, sharedHookKind, looksLikeBotToken, switchSharedBot, loadFormerShared, isFormerShared, formerBotName, sharedTokens, liveSharedTokens } from "./tgbot.js";
import { chat } from "./openrouter.js";
import { threadsToken, threadsAccounts, saveThreadsLogin, setMainThreads, removeThreadsAccount, metaPages, saveMetaLogin, addMetaPage, setMainPage, removeMetaPage, accountChoices, postsUsingAccount, metaAccountForRow, threadsAccountForRow,
  mainAccountIds, telegramTargets, isAccNet, postAccounts } from "./accounts.js";
import { timesFor } from "./besttime.js";
import { normEg } from "./evergreen-plan.js";
import { linkSettings, saveLinkSettings, bioOf, saveBio, renderBio, resolveShort, countClick, linkStats, shortFor, shortUrl } from "./links.js";
import { isBot } from "./linkutil.js";
import { evergreenView, saveEgSettings, addEvergreen, removeEvergreen, forceEvergreen, makeRepeat, evergreenRunFor, startEvergreen } from "./evergreen.js";
import { OAuthError, protectedResourceMeta, authServerMeta, wwwAuthenticate, registerClient, checkAuthRequest, issueCode, tokenEndpoint, connectedApps, revokeApp, consentPage, errorPage, safeNext, redirectWith, resourceUrl } from "./oauthsrv.js";
import { handleBody, wantsSse, sseEncode, resolveToken, mcpTokenFor, issueMcpToken, revokeMcpToken, mcpUrl, mcpLastUsed, TOOLS as MCP_TOOLS } from "./mcp.js";
import { listWorkspaces, isMember, members as wsMembers, revokeAccess, setTitle as wsSetTitle, addMember, deleteBrand, workspaceTitle } from "./workspaces.js";
import { postMediaList, mediaCounts, setPostMediaOrder, setPostVideo, appendPostMedia, removePostMedia, promoteIfCoverless, healCoverless, SlideError, MAX_SLIDES, altToOriginal } from "./slides.js";
import { renderCarousel, CAROUSEL_THEMES } from "./carousel.js";
import { uploadLinkState, takeUploadSlot, markUploaded, refundUploadSlot, uploadPageHtml, uploadResultText, uploadScript, uploadUrl, UPLOAD_FILE_MAX, UPLOAD_TEXT, type UploadResult } from "./uploadlink.js";
import { CLI_MODELS, cliAllowedFor, cliHealth, forgetCliAllowed, cliCooldown } from "./claudecli.js";
import { sttChoice, sttAvailable } from "./stt.js";
import { oauthWhy, oauthFailQuery } from "./oauthwhy.js";
import { renderLanding, robotsTxt, sitemapXml, llmsTxt, SITEMAP_PAGES, type LandingEnv } from "./landing.js";
import { initSeo, startIndexNow, indexNowKeyPath, indexNowKey, sitemapDates, seoView } from "./seo.js";
import { routeCap, tgRouteCap, can, deniedText, normRole, ROLE_LABEL, ROLE_ICON, ROLE_HINT, ASSIGNABLE, maskEmail, type Role, type Cap } from "./roles.js";
import { runAs, actorId, mayAutoApprove, type Actor } from "./actor.js";
import { teamOf, addToTeam, resendInvite, cancelInvite, changeRole, leaveBrand, acceptInvitesByEmail, acceptInviteToken, inviteInfo, isInviteToken, notifyReviewResult, roleIn, authorEditBlock, submitForReview, approvedNotice } from "./team.js";

// ============================================================================
// ЗМІСТ ФАЙЛУ (186 роутів; шукай за банером «===== НАЗВА =====» або шляхом роуту)
//   гейти/хуки:  BETA_PIN, onSend, preHandler auth (≈ рядок 60-140)
//   AUTH+ACCOUNT: /api/auth/*, /api/account/* (register/login/lifecycle)
//   SETTINGS/PROMPTS: /api/settings, /api/prompts
//   SOURCES/MEDIA: /api/sources/*, /api/media/* (+bulk-delete)
//   POSTS: CRUD, review, regenerate, adapt, hooks, ai-audit, image*, repeat, expand-thread
//   THREADS: takes, starter-pack, niche-review, comments (реплай-коуч)
//   ANALYTICS: benchmarks, top-patterns, threads
//   RUNS/PIPELINE: /api/runs/* (PRO-кишка)
//   INTEGRATIONS: telegram → meta → threads → linkedin → youtube → tiktok → gdrive (OAuth-мости)
//   PLAN/MATERIALS/IDEAS: /api/plan/*, /api/materials/*, /api/ideas/*
//   SCHEDULE/PUBLISH: /api/schedule/*, /api/posts/:id/publish-all, /api/published
//   MCP: /mcp[/:token] (Claude як клієнт) + /api/integrations/mcp*
//   WEBHOOKS/PAGES: /api/webhooks/*, статичні сторінки, listen + старт воркерів
// TODO(рефакторинг, окрема сесія): фізичний розріз на src/routes/* по одному
// модулю за раз із деплоєм після кожного (інтеграції перемішані з post-роутами -
// різати треба уважно, не механічно).
// ============================================================================
const __dirname = dirname(fileURLToPath(import.meta.url));
const app = Fastify({ logger: true, trustProxy: true });
await app.register(cors, { origin: env.appBaseUrl, credentials: true });
await app.register(cookie, { secret: env.sessionSecret });
await app.register(fstatic, {
  root: join(__dirname, "..", "public"), prefix: "/",
  // Cache-Control ставимо самі (свій заголовок send інакше перезаписав би наш): шрифти не міняються ніколи,
  // картинки сайту при зміні отримують нову назву - хай браузер тримає їх; решта - як і було (max-age=0)
  cacheControl: false,
  setHeaders: (res: any, filePath: string) => {
    const cc = /[\\/]fonts[\\/]/.test(filePath) ? "public, max-age=31536000, immutable"
      : /[\\/]images[\\/]/.test(filePath) ? "public, max-age=2592000"
      : /[\\/](favicon[^\\/]*|apple-touch-icon\.png|site\.webmanifest)$/.test(filePath) ? "public, max-age=604800"
      : "public, max-age=0";
    res.setHeader("Cache-Control", cc);
  },
});

// медіа-сховище: файли на диску (Docker-volume), віддаємо публічно за /media/<uuid>.<ext>
await app.register(multipart, { limits: { fileSize: 60 * 1024 * 1024, files: 10 } }); // 60МБ: b-roll відео для рілсів (фото й так менші)
await app.register(fstatic, { root: MEDIA_DIR, prefix: "/media/", decorateReply: false });
// мініатюри (sharp + диск-кеш) - щоб сітки не вантажили повні зображення; публічно, як і /media
app.get("/thumb/:name", async (req: any, reply) => {
  const buf = await getThumb(String(req.params.name));
  if (!buf) return reply.code(404).send();
  reply.header("Cache-Control", "public, max-age=604800");
  reply.type("image/jpeg");
  return reply.send(buf);
});

// зберігаємо сирий JSON-боді (для HMAC-перевірки вебхуків), парсинг лишаємо як був
app.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body, done) => {
  (_req as any).rawBody = body;
  if (!body) return done(null, {});
  try { done(null, JSON.parse(body as string)); } catch (e) { done(e as Error, undefined); }
});

// ⬆ шматок великого файлу (заливка частинами) - сирі байти, а не multipart: curl шле його як
// --data-binary, браузер - Blob-зрізом файлу. Ліміт - один шматок, а не весь файл.
app.addContentTypeParser("application/octet-stream", { parseAs: "buffer", bodyLimit: CHUNK_MAX + 64 * 1024 }, (_req, body, done) => done(null, body));

// HTML-сторінки не кешуємо браузером - щоб після деплою одразу бачити свіжий app.html
// 🔎 Кабінет, вхід і Mini App пошуковикам не потрібні: окрім мета-тега, кажемо це й заголовком - robots.txt
// їх більше не закриває (інакше закрита адреса, на яку ведуть кнопки лендингу, могла б потрапити в індекс
// голим посиланням). Бета (PIN) - уся, з будь-якої адреси.
const NOINDEX_PAGES = new Set(["/app", "/login", "/register", "/forgot", "/reset", "/tgapp"]);
app.addHook("onSend", async (req: any, reply, payload) => {
  const u = (req.raw.url || "").split("?")[0];
  if (["/", "/app", "/B", "/b", "/login", "/register", "/forgot", "/reset"].includes(u))
    reply.header("Cache-Control", "no-cache, must-revalidate");
  if (env.beta.pin || NOINDEX_PAGES.has(u)) reply.header("X-Robots-Tag", "noindex, nofollow");
  return payload;
});

// базові security-заголовки
app.addHook("onRequest", async (req: any, reply) => {
  // Mini App у веб-версії Telegram (web.telegram.org) відкривається у фреймі: для неї замість
  // «нікому» - «лише Telegram», інакше там був би порожній екран
  if ((req.raw.url || "").split("?")[0] === "/tgapp") reply.header("Content-Security-Policy", "frame-ancestors https://web.telegram.org https://*.telegram.org");
  else reply.header("X-Frame-Options", "DENY");
  reply.header("X-Content-Type-Options", "nosniff");
  reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
  reply.header("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
});

// 🔎 Файл ключа IndexNow (seo.ts): /<ключ>.txt з самим ключем - так пошуковик переконується, що повідомлення
// від власника сайту. Ключ відомий після старту; на беті (і доки його нема) - звичайний 404.
app.addHook("onRequest", async (req: any, reply) => {
  const p = indexNowKeyPath();
  if (!p || (req.method !== "GET" && req.method !== "HEAD")) return;
  if ((req.raw.url || "").split("?")[0] === p) return reply.type("text/plain; charset=utf-8").header("Cache-Control", "public, max-age=3600").send(indexNowKey());
});

// простий in-memory rate-limit (додаток одноінстансний). Адреса клієнта - clientip.ts, не req.ip
const rlHits = new Map<string, { n: number; t: number; w: number }>();
setInterval(() => { const now = Date.now(); for (const [k, h] of rlHits) if (now - h.t > h.w) rlHits.delete(k); }, 10 * 60000).unref();
function rateLimited(key: string, max: number, windowMs = 60000): boolean {
  const now = Date.now();
  const h = rlHits.get(key);
  if (!h || now - h.t > windowMs) { rlHits.set(key, { n: 1, t: now, w: windowMs }); return false; }
  h.n++;
  return h.n > max;
}

// 🏷 Переїзд на нову адресу (socialio.rozum.one → APP_BASE_URL): сторінки зі старої адреси
// перекидаються на нову, а вебхуки, конектори Claude, медіа й Mini App працюють там як і раніше -
// на них уже посилаються зовнішні сервіси, чати й опубліковані пости. Стоїть ДО PIN-гейта беті.
const LEGACY = legacyHosts(env.appBaseUrl, process.env.LEGACY_HOSTS);
if (LEGACY.size) {
  app.addHook("onRequest", async (req: any, reply) => {
    const to = legacyRedirect({ host: req.headers.host, method: req.method, url: req.raw.url, baseUrl: env.appBaseUrl, legacy: LEGACY });
    if (to) return reply.redirect(to, 301);
  });
}

// ---- БЕТА: PIN-гейт (env BETA_PIN; на проді не заданий - блок неактивний). ----
// Відкриті без PIN: /health, вебхуки (Telegram/Fireflies шлють POST без кукі) і /media/
// (Telegram/Meta ТЯГНУТЬ картинку по URL при публікації - PIN зламав би фото-пости).
// Після PIN людина лишається на тій самій адресі: посилання з листа-запрошення (/invite/<токен>) чи
// на конкретний пост інакше губилось би (раніше після PIN завжди відкривався /app).
if (env.beta.pin) {
  const PIN_COOKIE = "beta_ok";
  const pinToken = createHash("sha256").update(env.beta.pin + env.sessionSecret).digest("hex").slice(0, 32);
  const pinPage = `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${BRAND} BETA</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#101014;color:#eee;font-family:system-ui,sans-serif}.c{text-align:center;padding:24px}.b{display:inline-block;background:#e67e22;color:#fff;font-weight:800;font-size:12px;padding:3px 12px;border-radius:20px;letter-spacing:.08em;margin-bottom:14px}input{font-size:22px;letter-spacing:.4em;text-align:center;width:170px;padding:10px;border-radius:12px;border:1px solid #333;background:#1a1a20;color:#fff;outline:none}button{display:block;margin:14px auto 0;padding:10px 26px;border-radius:12px;border:0;background:#7c5cff;color:#fff;font-weight:700;font-size:14px;cursor:pointer}#e{color:#ff6b6b;font-size:13px;min-height:18px;margin-top:10px}</style></head>
<body><div class="c"><div class="b">BETA</div><h3 style="margin:0 0 16px;font-weight:600">Тестове середовище ${BRAND}</h3>
<input id="p" type="password" inputmode="numeric" maxlength="8" placeholder="PIN" autofocus>
<button onclick="go()">Увійти</button><div id="e"></div></div>
<script>function go(){fetch('/beta-pin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:document.getElementById('p').value})}).then(r=>{if(r.ok)location.href=(location.pathname==='/'?'/app':location.href);else document.getElementById('e').textContent='Невірний PIN';});}
document.getElementById('p').addEventListener('keydown',e=>{if(e.key==='Enter')go();});</script></body></html>`;
  app.addHook("onRequest", async (req: any, reply) => {
    const url = (req.raw.url || "").split("?")[0];
    // `/thumb/` тут разом із `/media/`: прев'ю в Mini App інакше отримало б PIN-сторінку замість
    // картинки, а нової експозиції в ньому нема - це та сама картинка, лише менша
    if (url === "/health" || url === "/beta-pin" || url === "/favicon.svg" || url === "/robots.txt" || url.startsWith("/api/webhooks/") || url.startsWith("/media/") || url.startsWith("/thumb/")) return;
    // Mini App живе всередині Telegram - PIN там ввести ніде, а захист у нього свій (підпис initData)
    if (url === "/tgapp" || url.startsWith("/api/tg/")) return;
    // MCP: клієнт - сервер Claude, кукі й PIN там взяти ніде; доступ дає токен у самій адресі
    if (url === "/mcp" || url.startsWith("/mcp/")) return;
    // 🔑 OAuth конектора: ці адреси питає сервер Muse/ChatGPT. Сторінка згоди (/oauth/authorize) - за PIN
    if (url.startsWith("/.well-known/oauth-") || url === "/oauth/register" || url === "/oauth/token") return;
    // 🔗 короткі посилання й сторінка в біо - для аудиторії в мережах: у неї PIN нема
    if (url.startsWith("/s/") || url.startsWith("/@")) return;
    if (req.cookies?.[PIN_COOKIE] === pinToken) return;
    if (url.startsWith("/api/")) return reply.code(401).send({ error: "beta: потрібен PIN" });
    return reply.type("text/html").send(pinPage);
  });
  app.post("/beta-pin", async (req: any, reply) => {
    if (rateLimited("betapin:" + clientIp(req), 10)) return reply.code(429).send({ error: "Забагато спроб - зачекай хвилину" });
    // порівняння за сталий час (хеші однакової довжини), щоб PIN не вгадувався по часу відповіді
    const got = createHash("sha256").update(String((req.body as any)?.pin ?? "").trim()).digest();
    if (!timingSafeEqual(got, createHash("sha256").update(env.beta.pin).digest())) return reply.code(401).send({ error: "невірний PIN" });
    reply.setCookie(PIN_COOKIE, pinToken, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return { ok: true };
  });
}

const COOKIE = "sid";
const cookieOpts = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 30 };
// 🔑 людина прийшла підключити Muse чи інший сервіс, а входу нема: після входу (пароль, Google, лист
// підтвердження) повертаємо її на сторінку згоди, а не в кабінет
const NEXT_COOKIE = "login_next";
function takeNext(req: any, reply: any): string {
  const next = safeNext(req.cookies?.[NEXT_COOKIE]);
  if (req.cookies?.[NEXT_COOKIE]) reply.clearCookie(NEXT_COOKIE, { path: "/" });
  return next;
}
const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

// ---- захист API: усе під /api/, крім /api/auth/*, потребує сесії + підтвердженої пошти ----
// 👥 І ролі в бренді (roles.ts): що можна - за шаблоном маршруту, в одному місці на всі 300+ роутів.
// Чого нема в переліку ролей, те, що змінює, лишається лише для «Повного доступу» - забутий роут
// закритий, а не відкритий. Автор, крім того, змінює лише незатверджені чернетки, що ще не вийшли.
// Хук callback-стилем: обробник маршруту виконується ВСЕРЕДИНІ runAs, тож код глибше (вставка поста,
// монтаж, фонова джоба) знає, хто діє (actor.ts) - і пише автора поста, і не затверджує сам пост автора.
app.addHook("preHandler", (req: any, reply, done) => {
  guardApi(req, reply).then((who) => {
    if (reply.sent) return;              // відмову вже надіслано
    if (!who) return done();             // поза захищеним /api/ - як і було
    runAs(who, () => done());
  }, (e) => done(e));
});
async function guardApi(req: any, reply: any): Promise<Actor | null> {
  const url = (req.raw.url || "").split("?")[0];
  if (!url.startsWith("/api/")) return null;
  if (url.startsWith("/api/auth/")) return null;
  if (url.startsWith("/api/webhooks/")) return null;
  const tpl = req.routeOptions?.url as string | undefined;
  if (url.startsWith("/api/tg/")) {
    // Mini App: перевірка не кукою, а підписом initData (tgauth.ts) - тут, один раз на запит
    const u = await tgUser(req);
    if (!u) { reply.code(401).send({ error: "Відкрий застосунок кнопкою в боті (підпис Telegram недійсний або кабінет не підключено)" }); return null; }
    const cap = tgRouteCap(req.method, tpl);
    if (!can(u.role, cap)) { reply.code(403).send({ error: deniedText(u.role, cap), code: "role" }); return null; }
    const pid = req.params?.postId;
    if (u.role === "author" && cap === "draft" && pid) {
      const why = await authorBlock(u.ws, pid, u.userId, req.method === "DELETE" && tpl === "/api/tg/post/:postId");
      if (why) { reply.code(403).send({ error: why, code: "role" }); return null; }
    }
    req.tgu = u;
    auth.touchWorkspaceActive(u.ws); // Mini App - теж робота в кабінеті (інакше прибиральник вважав би людину неактивною)
    return { userId: u.userId, role: u.role };
  }
  const user = await auth.userBySession(req.cookies?.[COOKIE]);
  if (!user) { reply.code(401).send({ error: "Не авторизовано" }); return null; }
  if (!user.email_verified) { reply.code(403).send({ error: "Пошта не підтверджена" }); return null; }
  req.user = user;
  auth.touchActive(user.id).catch(() => {}); // оновлення активності (throttled усередині), не блокує запит
  const role = normRole(user.role);
  const cap = routeCap(req.method, tpl, req.params);
  if (!can(role, cap)) { reply.code(403).send({ error: deniedText(role, cap), code: "role", role, need: cap }); return null; }
  const pid = req.params?.postId;
  if (role === "author" && cap === "draft" && pid) {
    const why = await authorBlock(user.workspace_id, pid, user.id, req.method === "DELETE" && tpl === "/api/posts/:postId");
    if (why) { reply.code(403).send({ error: why, code: "role", role }); return null; }
  }
  return { userId: user.id, role };
}
const authorBlock = authorEditBlock;

// володіння run/post у межах workspace юзера
const cancelRun = new Set<string>();
async function runOwned(runId: string, ws: string) {
  return !!(await one(
    `select 1 from pipeline_run r join source s on s.id=r.source_id where r.id=$1 and s.workspace_id=$2`,
    [runId, ws]
  ));
}

app.get("/health", async () => ({ ok: true }));

// ---- Глобальний обробник помилок ----
// Дві речі, які інакше доходили до людини сирими: (1) стеля витрат - людське повідомлення і код 402,
// щоб клієнт відрізняв «ліміт» від «зламалось»; (2) невалідний uuid у будь-якому :id давав 500 з
// текстом Postgres «invalid input syntax for type uuid» (9/9 перевірених роутів) - це і витік
// внутрішньої інформації, і шум у логах. Тепер 22P02 = «не знайдено», а решта збоїв БД - 500 без
// деталей запиту (деталь лишається в серверному лозі).
app.setErrorHandler((err: any, req: any, reply) => {
  if (err instanceof SpendCapError || err?.code === "spend_cap") return reply.code(402).send({ error: err.message, code: "spend_cap" });
  if (err?.code === "22P02") return reply.code(404).send({ error: "не знайдено" });
  if (err?.validation) return reply.code(400).send({ error: err.message });
  const status = Number(err?.statusCode) || 500;
  if (status >= 500) {
    req.log.error({ err, url: req.raw?.url }, "unhandled");
    // у журнал подій (і звідти - сповіщення адміну, якщо повторюється): шаблон маршруту, а не сира
    // адреса - у ній буває токен конектора (/mcp/<токен>) чи посилання заливки
    logEvent("error", "http", `${req.method} ${req.routeOptions?.url || "?"}: ${String(err?.message || err).slice(0, 300)}`, null, req.user?.id).catch(() => {});
    return reply.code(status).send({ error: "Внутрішня помилка сервера - спробуй ще раз, ми вже бачимо її в журналі" });
  }
  return reply.code(status).send({ error: err?.message || "помилка" });
});

// ===================== AUTH =====================
app.post("/api/auth/register", async (req: any, reply) => {
  if (rateLimited("reg:" + clientIp(req), 10)) return reply.code(429).send({ error: "Забагато спроб. Спробуйте за хвилину." });
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  if (!emailOk(email)) return reply.code(400).send({ error: "Некоректний email" });
  if (password.length < 8) return reply.code(400).send({ error: "Пароль мінімум 8 символів" });
  if (await auth.userByEmail(email)) return reply.code(409).send({ error: "Такий email вже зареєстрований" });
  const user = await auth.createUser(email, password);
  await logEvent("info", "register", `новий акаунт: ${email}`, null, user.id);
  // 👥 реєстрація з листа-запрошення: посилання прийшло саме в цю скриньку - пошту вважаємо
  // перевіреною (окремий лист підтвердження був би зайвим колом), і людина одразу в бренді
  const inv = isInviteToken(req.body?.invite) ? await acceptInviteToken(req.body.invite, user.id, email) : null;
  if (inv?.ok) {
    await auth.markVerified(user.id);
    await acceptInvitesByEmail(user.id, email);
    reply.setCookie(COOKIE, await auth.createSession(user.id, inv.accepted.workspace_id), cookieOpts);
    return { ok: true, loggedIn: true, next: takeNext(req, reply), brand: inv.accepted.title };
  }
  const token = await auth.createEmailToken(user.id, "verify");
  try { await sendVerifyEmail(email, `${env.appBaseUrl}/api/auth/verify?token=${token}`); }
  catch (e: any) { await logEvent("error", "email", `verify-лист НЕ надіслано (${email}): ${e.message}`, null, user.id); }
  return { ok: true, message: "Перевірте пошту й підтвердіть акаунт." };
});

app.get("/api/auth/verify", async (req: any, reply) => {
  const token = String(req.query?.token ?? "");
  const userId = await auth.consumeEmailToken(token, "verify");
  if (!userId) return reply.redirect("/login?error=verify");
  await auth.markVerified(userId);
  // 👥 пошту щойно підтверджено - запрошення в бренди на неї стають доступом; людина одразу в останньому
  const em = (await one<{ email: string }>(`select email from app_user where id=$1`, [userId]))?.email || "";
  const acc = em ? await acceptInvitesByEmail(userId, em).catch(() => []) : [];
  const sid = await auth.createSession(userId, acc.length ? acc[acc.length - 1].workspace_id : null);
  reply.setCookie(COOKIE, sid, cookieOpts);
  return reply.redirect(takeNext(req, reply) || "/app");
});

app.post("/api/auth/login", async (req: any, reply) => {
  if (rateLimited("login:" + clientIp(req), 20)) return reply.code(429).send({ error: "Забагато спроб. Спробуйте за хвилину." });
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  const u = await auth.userByEmail(email);
  if (!u || !auth.verifyPassword(password, u.password_hash)) {
    // у журнал - лише схоже на пошту й коротке: сюди пише будь-хто без входу, а журнал читає адмінка
    const shown = /^[^\s@"'<>]{1,64}@[^\s@"'<>]{1,190}$/.test(email) ? email : `(не пошта, ${Math.min(email.length, 9999)} симв.)`;
    await logEvent("warn", "auth", `невдалий вхід: ${shown}`);
    return reply.code(401).send({ error: "Невірний email або пароль" });
  }
  if (!u.email_verified) return reply.code(403).send({ error: "Підтвердіть пошту (перевірте лист)" });
  if (u.deleted_at) { await auth.restoreAccount(u.id); await logEvent("info", "account", `відновлено акаунт при вході: ${email}`, null, u.id); }
  // 👥 вхід за посиланням із листа-запрошення: приймаємо САМЕ його (пошта збігається - лист прийшов у цю скриньку)
  const inv = isInviteToken(req.body?.invite) ? await acceptInviteToken(req.body.invite, u.id, email) : null;
  const sid = await auth.createSession(u.id, inv?.ok ? inv.accepted.workspace_id : null);
  reply.setCookie(COOKIE, sid, cookieOpts);
  return { ok: true, next: takeNext(req, reply), ...(inv?.ok ? { brand: inv.accepted.title } : inv ? { invite: inv.reason } : {}) };
});

app.post("/api/auth/logout", async (req: any, reply) => {
  const sid = req.cookies?.[COOKIE];
  if (sid) await auth.deleteSession(sid);
  reply.clearCookie(COOKIE, { path: "/" });
  return { ok: true };
});

app.get("/api/auth/me", async (req: any, reply) => {
  const user = await auth.userBySession(req.cookies?.[COOKIE]);
  if (!user) return reply.code(401).send({ error: "Не авторизовано" });
  return { email: user.email, emailVerified: user.email_verified };
});

app.post("/api/auth/request-reset", async (req: any, reply) => {
  if (rateLimited("reset:" + clientIp(req), 5)) return reply.code(429).send({ error: "Забагато спроб. Спробуйте за хвилину." });
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const u = await auth.userByEmail(email);
  if (u) {
    const token = await auth.createEmailToken(u.id, "reset");
    try { await sendResetEmail(email, `${env.appBaseUrl}/reset?token=${token}`); }
    catch (e: any) { await logEvent("error", "email", `reset-лист НЕ надіслано (${email}): ${e.message}`, null, u.id); }
  }
  // завжди ok - не розкриваємо, чи існує email
  return { ok: true, message: "Якщо такий email існує - ми надіслали лист для скидання." };
});

app.post("/api/auth/reset", async (req: any, reply) => {
  const token = String(req.body?.token ?? "");
  const password = String(req.body?.password ?? "");
  if (password.length < 8) return reply.code(400).send({ error: "Пароль мінімум 8 символів" });
  const userId = await auth.consumeEmailToken(token, "reset");
  if (!userId) return reply.code(400).send({ error: "Посилання недійсне або застаріле" });
  await auth.setPassword(userId, password);
  await auth.deleteUserSessions(userId);   // пароль скидають і тоді, коли в акаунті хтось чужий
  // Людина щойно довела, що володіє скринькою (лист скидання прийшов і токен спрацював) - це та сама
  // перевірка, що й лист підтвердження. Без цього рядка «загубив лист підтвердження → скинув пароль»
  // закінчувалось тим самим глухим кутом «Підтвердіть пошту» (відтворено в аудиті).
  await auth.markVerified(userId);
  return { ok: true };
});

// Надіслати лист підтвердження ще раз. Роуту не було ЗОВСІМ - і той, кому лист упав у спам,
// не міг ані увійти, ані зареєструватись знову (409), ані обійти через скидання пароля.
// Відповідь завжди однакова, щоб не розкривати, чи існує адреса; ліміт і по IP, і по адресі,
// щоб чужу скриньку не можна було завалити листами.
app.post("/api/auth/resend", async (req: any, reply) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  if (rateLimited("resend:" + clientIp(req), 5) || (email && rateLimited("resend:" + email, 3, 10 * 60000)))
    return reply.code(429).send({ error: "Забагато спроб. Зачекай кілька хвилин і спробуй ще раз." });
  const u = emailOk(email) ? await auth.userByEmail(email) : null;
  if (u && !u.email_verified) {
    const token = await auth.createEmailToken(u.id, "verify");
    try { await sendVerifyEmail(email, `${env.appBaseUrl}/api/auth/verify?token=${token}`); }
    catch (e: any) { await logEvent("error", "email", `resend-лист НЕ надіслано (${email}): ${e.message}`, null, u.id); }
  }
  return { ok: true, message: "Якщо адреса зареєстрована й ще не підтверджена - лист уже в дорозі. Перевір і папку «Спам»." };
});

// ===================== ACCOUNT (профіль, гігієна, видалення) =====================
app.get("/api/account", async (req: any) => {
  const u = await one<{ email: string; email_verified: boolean; created_at: string; has_pw: boolean }>(
    `select email, email_verified, created_at, (password_hash is not null) as has_pw from app_user where id=$1`, [req.user.id]);
  const m = await one<{ n: number; bytes: string }>(
    `select count(*)::int n, coalesce(sum(size),0)::bigint bytes from media_asset where workspace_id=$1`, [req.user.workspace_id]);
  return { email: u?.email, emailVerified: u?.email_verified, createdAt: u?.created_at, hasPassword: !!u?.has_pw,
    admin: env.adminEmails.includes(String(u?.email || "").toLowerCase()),
    media: { count: m?.n || 0, bytes: Number(m?.bytes || 0) } };
});

app.post("/api/account/password", async (req: any, reply) => {
  const cur = String(req.body?.currentPassword ?? "");
  const next = String(req.body?.newPassword ?? "");
  if (next.length < 8) return reply.code(400).send({ error: "Пароль мінімум 8 символів" });
  const u = await one<{ password_hash: string | null }>(`select password_hash from app_user where id=$1`, [req.user.id]);
  if (u?.password_hash && !auth.verifyPassword(cur, u.password_hash)) return reply.code(403).send({ error: "Поточний пароль невірний" });
  await auth.setPassword(req.user.id, next);
  await auth.deleteUserSessions(req.user.id, req.cookies?.[COOKIE]);   // решта пристроїв входить уже з новим
  await logEvent("info", "account", "пароль змінено", null, req.user.id);
  return { ok: true };
});

app.post("/api/account/email", async (req: any, reply) => {
  const newEmail = String(req.body?.email ?? "").trim().toLowerCase();
  const pw = String(req.body?.password ?? "");
  if (!emailOk(newEmail)) return reply.code(400).send({ error: "Некоректний email" });
  const u = await one<{ password_hash: string | null; email: string }>(`select password_hash, email from app_user where id=$1`, [req.user.id]);
  if (newEmail === u?.email) return reply.code(400).send({ error: "Це той самий email" });
  if (u?.password_hash && !auth.verifyPassword(pw, u.password_hash)) return reply.code(403).send({ error: "Пароль невірний" });
  if (await auth.userByEmail(newEmail)) return reply.code(409).send({ error: "Такий email вже зайнятий" });
  if (rateLimited("chmail:" + req.user.id, 5, 60 * 60000)) return reply.code(429).send({ error: "Забагато спроб. Спробуйте за годину." });
  // адреса міняється лише після переходу за посиланням із листа на НЕЇ; доти діє стара
  const token = await auth.createEmailChange(req.user.id, newEmail);
  try { await sendEmailChangeConfirm(newEmail, `${env.appBaseUrl}/api/auth/email-confirm?token=${token}`); }
  catch (e: any) {
    await logEvent("error", "email", `лист зміни пошти НЕ надіслано: ${e.message}`, null, req.user.id);
    return reply.code(502).send({ error: "Не вдалося надіслати лист на нову адресу. Перевір її й спробуй ще раз." });
  }
  return { ok: true, pending: true, email: u?.email };
});
app.get("/api/auth/email-confirm", async (req: any, reply) => {
  const r = await auth.confirmEmailChange(String(req.query?.token ?? ""));
  if (!r || r === "taken") return reply.redirect("/login?error=" + (r === "taken" ? "email_taken" : "verify"));
  try { await sendEmailChangedNotice(r.oldEmail, r.newEmail); } catch { /* лист не критичний */ }
  await logEvent("info", "account", `email змінено: ${r.oldEmail} -> ${r.newEmail}`, null, r.userId);
  return reply.redirect((await auth.userBySession(req.cookies?.[COOKIE])) ? "/app#/settings" : "/login?email=changed");
});

app.get("/api/account/export", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const [settings, rubrics, strategy, sources, posts, schedule, media] = await Promise.all([
    q(`select key, content from settings_block where workspace_id=$1`, [ws]),
    q(`select name, emoji, description, share, idx from rubric where workspace_id=$1 order by idx`, [ws]),
    one(`select data, status from strategy where workspace_id=$1`, [ws]),
    q(`select id, origin, title, transcript, created_at from source where workspace_id=$1 order by created_at`, [ws]),
    q(`select p.id, p.stage, p.review, p.content, p.channels, p.created_at from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where s.workspace_id=$1 order by p.created_at`, [ws]),
    q(`select ss.scheduled_at, ss.status, p.content from schedule_slot ss left join plan_item pi on pi.id=ss.plan_item_id join post p on p.id=coalesce(ss.post_id, pi.post_id) join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where s.workspace_id=$1`, [ws]),
    q(`select kind, mime, original_name, filename, size, created_at from media_asset where workspace_id=$1`, [ws]),
  ]);
  reply.header("Content-Disposition", `attachment; filename="holos-export.json"`);
  reply.type("application/json");
  return { exported_at: new Date().toISOString(), email: req.user.email, settings, rubrics, strategy, sources, posts, schedule, media };
});

app.post("/api/account/delete", async (req: any, reply) => {
  const confirm = String(req.body?.confirmEmail ?? "").trim().toLowerCase();
  if (confirm !== String(req.user.email).toLowerCase()) return reply.code(400).send({ error: "Введіть свій email для підтвердження" });
  await auth.softDeleteAccount(req.user.id);
  try { await sendDeletionScheduledEmail(req.user.email, `${env.appBaseUrl}/login`, 14); } catch { /* лист не критичний */ }
  await logEvent("info", "account", `акаунт заплановано до видалення: ${req.user.email}`, null, req.user.id);
  reply.clearCookie(COOKIE, { path: "/" });
  return { ok: true, message: "Акаунт заплановано до видалення через 14 днів. Передумаєш - просто увійди протягом цього часу, і все лишиться як було." };
});

// почати з чистого листа: стерти весь контент воркспейсу + повернути онбординг (підключення каналів лишаються)
app.post("/api/account/reset", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (String(req.body?.confirm ?? "").trim().toUpperCase() !== "RESET") return reply.code(400).send({ error: "Введіть RESET для підтвердження" });
  const media = await q<{ filename: string }>(`select filename from media_asset where workspace_id=$1`, [ws]);
  for (const m of media) await deleteMediaFile(m.filename);
  await q(`delete from source where workspace_id=$1`, [ws]);          // каскад: runs→posts/ideas/step_run/content_plan→plan_item→schedule_slot(+publish-логи)
  await q(`delete from media_asset where workspace_id=$1`, [ws]);
  await q(`delete from content_source where workspace_id=$1`, [ws]);  // RSS
  await q(`delete from strategy where workspace_id=$1`, [ws]);
  await q(`delete from rubric where workspace_id=$1`, [ws]);
  await q(`delete from prompt_template where workspace_id=$1`, [ws]);
  await q(`delete from settings_block where workspace_id=$1`, [ws]);  // бренд/мова/онбординг-прапор
  await q(`delete from llm_usage where workspace_id=$1`, [ws]);
  await auth.seedWorkspaceDefaults(ws);                                // дефолтні налаштування + рубрики
  await logEvent("info", "account", `чистий старт (reset воркспейсу): ${req.user.email}`, null, req.user.id);
  return { ok: true, message: "Готово - кабінет очищено. Зараз почнеться онбординг." };
});

// ---- 👥 запрошення в бренд: що за запрошення (сторінка входу/реєстрації показує його й підставляє пошту) ----
app.get("/api/auth/invite/:token", async (req: any, reply) => {
  if (rateLimited("invinfo:" + clientIp(req), 30)) return reply.code(429).send({ error: "Забагато запитів" });
  const i = await inviteInfo(req.params.token);
  if (!i) return reply.code(404).send({ error: "Запрошення не знайдено: посилання неповне або його вже замінили новим листом." });
  return { email: i.email, brand: i.brand, role: i.role, roleLabel: `${ROLE_ICON[i.role]} ${ROLE_LABEL[i.role]}`, roleHint: ROLE_HINT[i.role],
    by: i.by, expired: i.expired, accepted: i.accepted, hasAccount: !!(await auth.userByEmail(i.email)) };
});

// ---- Google OAuth (вхід через Google; обходить email-верифікацію) ----
const GOOGLE_REDIRECT = `${env.appBaseUrl}/api/auth/google/callback`;
const stateCookie = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge: 600 };

app.get("/api/auth/google", async (_req, reply) => {
  if (!env.google.clientId) return reply.redirect("/login?error=google_off");
  const state = auth.newToken();
  reply.setCookie("oauth_state", state, stateCookie);
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", env.google.clientId);
  u.searchParams.set("redirect_uri", GOOGLE_REDIRECT);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", "openid email profile");
  u.searchParams.set("state", state);
  u.searchParams.set("prompt", "select_account");
  return reply.redirect(u.toString());
});

app.get("/api/auth/google/callback", async (req: any, reply) => {
  const code = String(req.query?.code ?? "");
  const state = String(req.query?.state ?? "");
  if (!code || !state || state !== req.cookies?.oauth_state) return reply.redirect("/login?error=google");
  reply.clearCookie("oauth_state", { path: "/" });
  try {
    const tr = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, client_id: env.google.clientId, client_secret: env.google.clientSecret,
        redirect_uri: GOOGLE_REDIRECT, grant_type: "authorization_code",
      }),
    });
    const tok: any = await tr.json();
    if (!tr.ok || !tok.access_token) throw new Error("token exchange: " + JSON.stringify(tok).slice(0, 150));
    const ur = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tok.access_token}` },
    });
    const info: any = await ur.json();
    if (!info.email || info.email_verified === false) throw new Error("google не повернув підтверджений email");
    const user = await auth.findOrCreateGoogleUser(info.email, info.sub || "");
    // 👥 Google підтвердив пошту - запрошення в бренди на неї стають доступом
    const acc = await acceptInvitesByEmail(user.id, String(info.email).toLowerCase()).catch(() => []);
    reply.setCookie(COOKIE, await auth.createSession(user.id, acc.length ? acc[acc.length - 1].workspace_id : null), cookieOpts);
    await logEvent("info", "auth", `Google-вхід: ${info.email}`, null, user.id);
    return reply.redirect(takeNext(req, reply) || "/app");
  } catch (e: any) {
    await logEvent("error", "auth", "Google callback помилка: " + e.message);
    return reply.redirect("/login?error=google");
  }
});

// ---- адмін: журнал подій/помилок ----
app.get("/api/admin/logs", async (req: any, reply) => {
  if (!env.adminEmails.includes(String(req.user.email).toLowerCase()))
    return reply.code(403).send({ error: "Лише адміністратор" });
  const limit = Math.min(Number(req.query?.limit ?? 100), 500);
  return q(`select level, scope, message, meta, user_id, created_at
            from app_log order by created_at desc limit $1`, [limit]);
});

// ---- адмін: ключі провайдерів (замість правки .env по SSH) ----
// Ключі інфраструктурні (спільні на весь сервіс), тож і гейт адмінський. Значення НІКОЛИ не
// вертається клієнту - назовні їде `set`, джерело і останні 4 символи для впізнавання.
function adminOnly(req: any, reply: any): boolean {
  if (env.adminEmails.includes(String(req.user.email).toLowerCase())) return true;
  reply.code(403).send({ error: "Лише адміністратор" });
  return false;
}

app.get("/api/admin/keys", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  const keys = await secretStatuses();
  return { keys, kie: { ready: kieReady(), credits: kieReady() ? await kieCredits() : null } };
});

app.put("/api/admin/keys/:name", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  const name = String(req.params.name), value = String(req.body?.value ?? "").trim();
  try {
    // спільний бот: спершу питаємо сам Telegram - хибний токен вимкнув би бота всім одразу
    const force = req.body?.force === true;
    if (name === "TELEGRAM_BOT_TOKEN") {
      if (!looksLikeBotToken(value)) return reply.code(400).send({ error: "Це не схоже на токен бота - він виглядає як 123456789:AA… (@BotFather → /mybots → бот → API Token)" });
      let me: { username?: string };
      try { me = await tg.getMe(value); } catch { return reply.code(400).send({ error: "Telegram не прийняв цей токен - перевір, чи скопіювався повністю, або випусти новий у @BotFather" }); }
      // бот, чий вебхук веде на інший сервіс (прод ↔ бета), там і працює: поставити його тут - вимкнути його
      // там. Питаємо людину, а не мовчки забираємо; «забрати все одно» - force
      if (!force) {
        const away = await foreignHookOf(value).catch(() => "");
        if (away) return reply.code(409).send({ foreign: away, error: `Бот @${me.username || "?"} зараз працює на ${away}: туди веде його вебхук. Якщо поставити його тут, там він перестане відповідати. Для цього середовища краще окремий бот (@BotFather → /newbot). Забрати його сюди все одно?` });
      }
    }
    const prevBot = env.telegram.botToken; // попередній спільний бот стане «колишнім», а не зникне
    await setSecret(name, value, String(req.user.email));
    // у лог іде ЛИШЕ імʼя ключа - значення не пишемо нікуди
    await logEvent("info", "admin", `ключ ${name} оновлено з адмінки`);
    if (name === "TELEGRAM_BOT_TOKEN") { const bot = await switchSharedBot(prevBot, force); return { ok: true, bot, dm: sharedBotDmWorks(), why: sharedDmState().why }; }
    return { ok: true };
  } catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

app.delete("/api/admin/keys/:name", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  try {
    const prevBot = env.telegram.botToken;
    await clearSecret(String(req.params.name));
    await logEvent("info", "admin", `ключ ${req.params.name} прибрано з адмінки (діє значення з .env, якщо є)`);
    if (req.params.name === "TELEGRAM_BOT_TOKEN") { const bot = await switchSharedBot(prevBot); return { ok: true, bot, dm: sharedBotDmWorks(), why: sharedDmState().why }; }
    return { ok: true };
  } catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

// ---- адмін: витрати по кабінетах і стеля на окремий кабінет ----
app.get("/api/admin/spend", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  const rows = await q<any>(
    `select w.id, w.spend_cap_day, w.spend_cap_month, w.cli_enabled,
            (select string_agg(email, ', ') from app_user u where u.workspace_id=w.id) as emails,
            coalesce((select sum(cost) from llm_usage l where l.workspace_id=w.id and l.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'),0)::float as day,
            coalesce((select sum(cost) from llm_usage l where l.workspace_id=w.id and l.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'),0)::float as month,
            coalesce((select count(*) from llm_usage l where l.workspace_id=w.id and l.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'),0)::int as calls
       from workspace w order by month desc, day desc limit 100`);
  const cli = await cliHealth();
  const cd = cliCooldown();
  return { defaults: { day: CAPS.day, month: CAPS.month, callsPerMin: CAPS.callsPerMin }, workspaces: rows,
    cli: { ...cli, cooldown: cd.down ? cd.why : "" } };
});

// 🤖 Дозвіл на Claude через ПІДПИСКУ для конкретного кабінету. Тільки адмін і тільки поштучно:
// токен підписки належить людині, тож «увімкнути всім» тут не лише дорого за квотою, а й неправильно.
app.put("/api/admin/cli/:workspaceId", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  const on = req.body?.enabled === true || req.body?.enabled === "true";
  await q(`update workspace set cli_enabled=$2 where id=$1`, [req.params.workspaceId, on]);
  forgetCliAllowed(req.params.workspaceId);   // інакше рішення чекало б 60с кешу
  await logEvent("info", "admin", `Claude CLI для ${req.params.workspaceId}: ${on ? "увімкнено" : "вимкнено"}`);
  return { ok: true, enabled: on };
});

app.put("/api/admin/spend/:workspaceId", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  const norm = (v: any) => (v === null || v === "" || v === undefined) ? null : (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : undefined);
  const day = norm(req.body?.day), month = norm(req.body?.month);
  if (day === undefined || month === undefined) return reply.code(400).send({ error: "стеля - число ≥ 0 (0 = без обмеження) або порожньо (дефолт)" });
  await q(`update workspace set spend_cap_day=$2, spend_cap_month=$3 where id=$1`, [req.params.workspaceId, day, month]);
  await logEvent("info", "admin", `стеля витрат для ${req.params.workspaceId}: день ${day ?? "дефолт"}, місяць ${month ?? "дефолт"}`);
  return { ok: true };
});

// ---- адмін: стан сервісу за добу (моніторингу не було зовсім - дізнавались від користувачів) ----
app.get("/api/admin/health", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  const [errors, counts, spend, jobs] = await Promise.all([
    q<any>(`select level, scope, left(message,140) as message, count(*)::int as n from app_log
             where level in ('error','warn') and created_at > now() - interval '24 hours'
             group by level, scope, left(message,140) order by n desc, level limit 20`),
    one<any>(`select count(*) filter (where level='error')::int as errors, count(*) filter (where level='warn')::int as warns
                from app_log where created_at > now() - interval '24 hours'`),
    one<any>(`select coalesce(sum(cost),0)::float as usd from llm_usage where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'`),
    one<any>(`select count(*) filter (where status='running')::int as running,
                     count(*) filter (where status='idle' and updated_at > now() - interval '24 hours')::int as lost from job`),
  ]);
  // тека бекапів змонтована в контейнер лише для читання (compose: /opt/socialio-backups:/backups:ro)
  let lastBackup: string | null = null;
  try {
    const dir = process.env.BACKUP_DIR || "/backups";
    const files = (await readdir(dir)).filter((f) => f.endsWith(".dump")).sort();
    if (files.length) { const f = files[files.length - 1]; const st = await stat(join(dir, f)); lastBackup = `${f} (${Math.round(st.size / 1024)}K)`; }
  } catch { /* теки нема - покажемо «не видно» */ }
  // 💾 місце: скільки важить тека бекапів і скільки вільно на диску (ті самі пороги, що й у сповіщеннях)
  const [bk, disk] = await Promise.all([backupSpace().catch(() => null), statfs(MEDIA_DIR).catch(() => null)]);
  const space = {
    backups: bk ? { bytes: bk.bytes, files: bk.files, groups: bk.groups.slice(0, 6), limit: BACKUPS_MAX_BYTES } : null,
    disk: disk ? { free: Number(disk.bavail) * Number(disk.bsize), total: Number(disk.blocks) * Number(disk.bsize), min: DISK_FREE_MIN_BYTES } : null,
  };
  return { errorCount: counts?.errors || 0, warnCount: counts?.warns || 0, spendToday: spend?.usd || 0,
           runningJobs: jobs?.running || 0, lostJobs: jobs?.lost || 0, lastBackup, space, errors, seo: seoView() };
});

// ---- адмін: 🔔 сповіщення про збої (alerts.ts) ----
app.get("/api/admin/alerts", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  return alertsView();
});
app.put("/api/admin/alerts", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  try { const s = await saveAlertSettings(req.body || {}, String(req.user.email)); await logEvent("info", "admin", "налаштування сповіщень про збої змінено"); return { ok: true, settings: s }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});
app.post("/api/admin/alerts/test", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  const r = await sendTestAlert();
  if (!r.tg && !r.email) return reply.code(400).send({ error: "Не дійшло нікуди: " + (r.err || "немає каналу") });
  return { ok: true, ...r };
});
app.post("/api/admin/alerts/digest", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  const r = await sendDigest(true);
  return { ok: true, sent: r.sent, text: r.text };
});
// «🔄 Перевірити зараз»: усі проби одразу (баланси, бекап, диск, бот, сусідній сервер), не чекаючи 10 хв
app.post("/api/admin/alerts/probe", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  await Promise.all([runProbes(), probeBuddy()]);
  return alertsView();
});
app.post("/api/admin/alerts/:id/resolve", async (req: any, reply) => {
  if (!adminOnly(req, reply)) return;
  const r = await resolveAlert(String(req.params.id));
  return { ok: !!r, snoozed: r === "probe" };
});

// ---- скільки коштує одне зображення / одне відео ----
// Питання Олега було саме таким: перш ніж міняти провайдера картинок, треба бачити ціну.
// Наші три провайдери мають фіксовану ціну в коді, каталог kie тягнеться живим (ціни там міняються).
app.get("/api/pricing/media", async (req: any) => {
  const cat = req.query?.category === "video" ? "video" : "image";
  const models = await kieCatalog();   // публічний прайс - тягнеться і без ключа
  return {
    ours: cat === "image" ? imageCosts() : [],
    kie: models.filter((m) => m.category === cat).slice(0, 40),
    kieReady: kieReady(),
  };
});

// ===================== SETTINGS =====================
app.get("/api/settings", async (req: any) =>
  q(`select key, content from settings_block where workspace_id=$1`, [req.user.workspace_id]));

app.put("/api/settings/:key", async (req: any) => {
  const { key } = req.params;
  const { content } = req.body ?? {};
  await q(
    `insert into settings_block(workspace_id,key,content) values($1,$2,$3)
     on conflict (workspace_id,key) do update set content=excluded.content, updated_at=now()`,
    [req.user.workspace_id, key, content ?? ""]
  );
  return { ok: true };
});

// ===================== PROMPTS (модель + промпт на кожен крок) =====================
app.get("/api/prompts", async (req: any) => {
  const rows = await q<{ step_key: string; model: string; content: string }>(
    `select step_key, model, content from prompt_template where workspace_id=$1 and is_active=true`,
    [req.user.workspace_id]
  );
  const byStep = Object.fromEntries(rows.map((r) => [r.step_key, r]));
  return STEP_ORDER.map((step) =>
    byStep[step] ?? { step_key: step, model: DEFAULT_PROMPTS[step].model, content: DEFAULT_PROMPTS[step].content });
});

app.put("/api/prompts/:step", async (req: any, reply) => {
  const step = req.params.step;
  if (!STEP_ORDER.includes(step)) return reply.code(400).send({ error: "невідомий крок" });
  const model = String(req.body?.model ?? "").trim();
  const content = String(req.body?.content ?? "").trim();
  if (!model || !content) return reply.code(400).send({ error: "model і content обов'язкові" });
  const ws = req.user.workspace_id;
  await q(`update prompt_template set is_active=false where workspace_id=$1 and step_key=$2 and is_active=true`, [ws, step]);
  await q(`insert into prompt_template(workspace_id, step_key, model, content, is_active) values($1,$2,$3,$4,true)`, [ws, step, model, content]);
  return { ok: true };
});

// скинути промпт кроку до стандартного (деактивує збережені версії → фолбек на DEFAULT_PROMPTS)
app.delete("/api/prompts/:step", async (req: any, reply) => {
  const step = req.params.step;
  if (!STEP_ORDER.includes(step)) return reply.code(400).send({ error: "невідомий крок" });
  await q(`update prompt_template set is_active=false where workspace_id=$1 and step_key=$2`, [req.user.workspace_id, step]);
  return { ok: true };
});

// ===================== SOURCES + RUNS =====================
app.post("/api/sources", async (req: any, reply) => {
  const { transcript, title, origin } = req.body ?? {};
  // відмова - кодом 400: відповідь 200 з {error} кабінет читав як успіх («Матеріал додано ✓», а не збережено нічого)
  if (!String(transcript ?? "").trim()) return reply.code(400).send({ error: "Додай текст матеріалу" });
  if (String(transcript).length > 100000) return reply.code(400).send({ error: `Текст задовгий: ${String(transcript).length.toLocaleString("uk")} символів, а приймаємо до 100 000 - розбий його на кілька матеріалів` });
  const src = await one<{ id: string }>(
    `insert into source(workspace_id, origin, title, transcript) values($1,$2,$3,$4) returning id`,
    [req.user.workspace_id, origin ?? "manual", title ?? null, transcript]
  );
  const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src!.id]);
  return { sourceId: src!.id, runId: run!.id };
});

// згенерувати джерело-бриф із Бази бренду - для «миттєвих перших постів» без транскрипту
app.post("/api/generate/from-brand", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const rows = await q<{ key: string; content: string }>(`select key, content from settings_block where workspace_id=$1`, [ws]);
  const s: Record<string, string> = {}; for (const r of rows) s[r.key] = r.content || "";
  const rubs = await q<{ name: string; description: string }>(`select name, description from rubric where workspace_id=$1 order by idx`, [ws]);
  // Раніше захист пропускав, якщо є рубрики - а вони засіваються за замовчуванням, тож новачок
  // одним кліком палив виклик gpt-4o на порожньому бренді (спіймано аудитом).
  if (!(s.marketing_context || "").trim() && !(s.voice_examples || "").trim())
    return reply.code(400).send({ error: "Спершу розкажи про бренд: ніша й аудиторія або 3-5 своїх постів (Бренд → Голос)" });
  const brief = [
    s.marketing_context ? `Бренд і аудиторія:\n${s.marketing_context}` : "",
    s.tone_of_voice ? `Голос бренду:\n${s.tone_of_voice}` : "",
    s.content_strategy ? `Нотатки стратегії:\n${s.content_strategy}` : "",
    rubs.length ? `Рубрики контенту:\n${rubs.map((r) => `- ${r.name}${r.description ? `: ${r.description}` : ""}`).join("\n")}` : "",
    `Завдання: на основі цього бренду згенеруй ідеї та готові дописи для соцмереж. Пиши загальнокорисні пости в межах ніші, без вигаданих фактів про конкретні події.`,
  ].filter(Boolean).join("\n\n");
  const src = await one<{ id: string }>(`insert into source(workspace_id, origin, title, transcript) values($1,'brand','Згенеровано з Бази бренду',$2) returning id`, [ws, brief]);
  const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src!.id]);
  return { runId: run!.id };
});

// ✨ чорновий список болів клієнта з брифу/ніші (юзер редагує; НЕ зберігає сам - лише пропозиція)
// ⏳ ФОНОВІ AI-ДЖОБИ (спільний механізм). nginx рве проксі на 60 секундах, а один виклик головної
// моделі на промті в 25 тис. символів у це вікно не вкладається - людина отримувала 504 на роботі,
// яка НАСПРАВДІ виконувалась далі. Ту саму дірку ми вже закрили для публікації; тут вона
// повторилась на перевірці контексту, тож механізм зроблено спільним, а не ще однією латкою.
// Стан - у таблиці `job` (jobs.ts), робота - в процесі. Після рестарту клієнт бачить `idle` з
// причиною замість вічного спінера, а завершені прибираються lifecycle-воркером.
async function startAiJob(ws: string, work: () => Promise<any>): Promise<string> {
  return (await startJob("ai", null, ws, work)).id;
}

// 🎬 Монтаж із кабінету: обрані кліпи й фото медіатеки → сторіс чи рілс 9:16 із субтитрами (фоном,
// клієнт полить /api/jobs/:id). Текст - свій, зі звуку кліпів, з голосового чи AI з кадрів.
app.post("/api/montage", async (req: any, reply) => {
  const ws = req.user.workspace_id, b = req.body || {};
  const clips = (Array.isArray(b.clips) ? b.clips : []).slice(0, MONTAGE_MAX_CLIPS + 1)
    .map((c: any) => ({ id: String(c?.id || ""), from: c?.from ?? null, to: c?.to ?? null, seconds: c?.seconds ?? null, text: String(c?.text || "").slice(0, 600) || null }));
  if (!clips.length) return reply.code(400).send({ error: "обери хоча б один кліп" });
  if (clips.length > MONTAGE_MAX_CLIPS) return reply.code(400).send({ error: `до ${MONTAGE_MAX_CLIPS} кліпів за раз` });
  if (clips.some((c: any) => !/^[0-9a-f-]{36}$/i.test(c.id))) return reply.code(400).send({ error: "невідомий кліп" });
  let voice = ["none", "clips", "audio", "tts"].includes(b.voice) ? b.voice : "none";
  const format = b.format === "reel" ? "reel" : "story";
  // WhatsApp-статус у новий пост - лише коли для нього обрано мову субтитрів («Стиль відео»): бот потім пише людині
  const waLang = format === "story" && !!(await montageStyle(ws)).langs.whatsapp;
  const ai = b.aiText === "captions" || b.aiText === "voiceover" ? { mode: b.aiText as "captions" | "voiceover", hint: String(b.hint || "").slice(0, 500) } : null;
  // свій текст: є AI-голос - він його прочитає, нема - текст стає підписами по кліпах
  const own = String(b.ownText || "").trim().slice(0, 5000);
  let script = String(b.script || "").slice(0, 5000) || null;
  if (own) {
    if (ttsReady()) { voice = "tts"; script = own; }
    else { voice = "none"; spreadText(own, clips.length).forEach((t, i) => { clips[i].text = t || null; }); }
  }
  if ((voice === "tts" || ai?.mode === "voiceover") && !ttsReady()) return reply.code(400).send({ error: "AI-голос не підключено: адмін додає ключ ElevenLabs у Налаштування → Профіль → Ключі провайдерів" });
  const nets = Array.isArray(b.nets) ? b.nets.map(String).filter((n: string) => PUB_NETS.includes(n)) : [];
  // 🎬 v3: шаблон, гачок (true - AI, false - без, рядок - свій), фінальна картка, паузи, стиль субтитрів.
  // Не задане - з шаблону і стилю відео бренду (Бренд → Візуал → «🎬 Стиль відео»)
  const tri = (x: unknown, max: number) => (x === true || x === false ? x : typeof x === "string" && x.trim() ? x.trim().slice(0, max) : null);
  const bc = Number(b.beforeCount);
  const job = await startMontage(ws, {
    clips, voice: ai?.mode === "voiceover" ? "tts" : voice, audio: b.audio ? String(b.audio) : null,
    script, subtitles: ["karaoke", "lines", "none"].includes(b.subtitles) ? b.subtitles : null,
    keepSound: b.keepSound === false ? false : null, format, autoCaptions: b.autoCaptions === true,
    transition: b.transition ? normTransition(b.transition, "fade") : null, smart: b.smart === false ? false : null,
    music: b.music && /^[0-9a-f-]{36}$/i.test(String(b.music)) ? String(b.music) : null, musicMood: normMood(b.musicMood),
    template: normTemplate(b.template), hook: tri(b.hook, 120), endCard: tri(b.endCard, 200),
    cutPauses: typeof b.cutPauses === "boolean" ? b.cutPauses : null,
    subStyle: b.subStyle ? normSubPreset(b.subStyle) : null, subPos: b.subPos ? normSubPos(b.subPos) : null, color: normHex(b.color),
    beforeCount: Number.isFinite(bc) && bc > 0 ? bc : null,
    // 🔤 мови: якою говорять (інакше стиль бренду) і версії субтитрів (інакше мови мереж зі стилю)
    lang: normSubLang(b.speech), subLangs: Array.isArray(b.subLangs) ? b.subLangs.map(String).slice(0, 6) : null,
  }, { create: b.create === false ? null : { nets: nets.length ? nets : format === "story" ? (await connectedNets(ws, { story: true })).filter((n) => n !== "whatsapp" || waLang) : (await connectedNets(ws)).filter((n) => n === "instagram" || n === "facebook"), text: String(b.text || "").slice(0, 5000) }, aiText: ai });
  return { jobId: job.id };
});

// що доступно для монтажу на цьому сервері (кабінет вмикає/пояснює варіанти тексту)
app.get("/api/montage/caps", async (req: any) => {
  const ws = req.user.workspace_id;
  const stt = sttAvailable();
  const style = await montageStyle(ws);
  return { tts: ttsReady(), stt: stt.deepgram || stt.whisper, vision: !!(env.openai.apiKey || env.openrouter.apiKey || env.gemini.apiKey), music: musicReady(), maxClips: MONTAGE_MAX_CLIPS,
    templates: TEMPLATE_ORDER.map((id) => ({ id, ...TEMPLATES[id], mood: templatePlan(id).mood })),
    subStyles: SUB_ORDER.map((id) => ({ id, ...SUB_PRESETS[id] })),
    style, endPreview: await brandEndText(ws, style.endText),
    // 🔤 мови субтитрів: які є і мова контенту бренду (мова мовлення за замовчуванням)
    subLangs: SUB_LANG_ORDER.map((id) => ({ id, ...SUB_LANGS[id] })), subNets: SUB_NETS, brandLang: langCode(await getSettingText(ws, "output_language")) };
});
// 🔤 Субтитри на відео поста (своє відео без тексту): мовою, якою говорять, і версії мовами мереж (фонова робота)
app.post("/api/posts/:postId/subtitles", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const langs = Array.isArray(req.body?.subLangs) ? req.body.subLangs.map(String).slice(0, 6) : null;
  const job = await startPostSubtitles(ws, req.params.postId, langs);
  return { jobId: job.id };
});
// 📲 Сторіс у профілі Telegram (Telegram Business): стан, «використати мій профіль тут», відключити від бренду
app.get("/api/integrations/tgstory", async (req: any) => tgStoryView(req.user.workspace_id, req.user.id));
app.post("/api/integrations/tgstory/use", async (req: any, reply) => {
  try { const b = await useBizForBrand(req.user.workspace_id, req.user.id, String(req.body?.id || "")); return { ok: true, label: bizLabel(b) }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});
app.post("/api/integrations/tgstory/off", async (req: any) => { await dropBizFromBrand(req.user.workspace_id); return { ok: true }; });
// 🤖 Свій бот, що вже працює деінде (Telegram Business зайнятий ним): Holos тримає токен лише для сторіс,
// вебхук бота не чіпає - бот сам пересилає сюди підключення й (за бажанням) власні повідомлення людини.
// Адресу з секретом (для .env бота) бачить лише той, хто керує каналами.
app.get("/api/integrations/tgrelay", async (req: any) => ({ relay: await relayView(req.user.workspace_id, can(req.user.role, "manage")) }));
app.post("/api/integrations/tgrelay", async (req: any, reply) => {
  try { const r = await addRelay(req.user.workspace_id, req.user.id, String(req.body?.token || "")); return { ok: true, ...r, relay: await relayView(req.user.workspace_id, true) }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});
// on - «з моїх повідомлень», clients - «і питання клієнтів» (окремо; вимкнене стирає свою чергу)
app.post("/api/integrations/tgrelay/ideas", async (req: any) => {
  const b = req.body || {};
  const opts = { own: typeof b.on === "boolean" ? b.on : undefined, clients: typeof b.clients === "boolean" ? b.clients : undefined };
  await setRelayIdeas(req.user.workspace_id, opts);
  const said = [opts.own === undefined ? "" : `з власних повідомлень ${opts.own ? "увімкнено" : "вимкнено"}`,
    opts.clients === undefined ? "" : `з питань клієнтів ${opts.clients ? "увімкнено" : "вимкнено"}`].filter(Boolean).join(", ");
  if (said) await logEvent("info", "tgrelay", `ідеї: ${said}`, null, req.user.id);
  return { ok: true, relay: await relayView(req.user.workspace_id, true) };
});
app.post("/api/integrations/tgrelay/off", async (req: any) => { await dropRelay(req.user.workspace_id); return { ok: true }; });
app.post("/api/integrations/tgrelay/ideas-now", async (req: any, reply) => {
  try { const r = await chatIdeasNow(req.user.workspace_id); return { ok: true, notes: r.notes, ideas: r.ideas }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});
// 🎨 Стиль відео бренду: субтитри, колір, гачок, фінальна картка, вирізання пауз - типові для всіх монтажів
app.get("/api/montage/style", async (req: any) => {
  const ws = req.user.workspace_id, style = await montageStyle(ws);
  return { ...style, endPreview: await brandEndText(ws, style.endText) };
});
app.put("/api/montage/style", async (req: any) => {
  const ws = req.user.workspace_id, style = normMontageStyle(req.body);
  await setSetting(ws, "montage_style", style);
  return { ...style, endPreview: await brandEndText(ws, style.endText) };
});
// 🖼 Обкладинка Reels: { at: секунда відео } | { media: id фото } | { clear: true }
app.post("/api/posts/:postId/cover", async (req: any, reply) => {
  const b = req.body || {};
  const media = b.media && isUuid(String(b.media)) ? String(b.media) : null;
  const at = b.at != null && Number.isFinite(Number(b.at)) ? Number(b.at) : null;
  if (!b.clear && !media && at == null) return reply.code(400).send({ error: "обери кадр (at) чи фото (media)" });
  try {
    const c = await setReelCover(req.user.workspace_id, req.params.postId, b.clear ? null : { at, media });
    return { ok: true, cover: c ? { id: c.id, filename: c.filename } : null };
  } catch (e: any) {
    if (e instanceof MontageError) return reply.code(/не знайдено/.test(e.message) ? 404 : 400).send({ error: e.message });
    throw e;
  }
});

app.get("/api/jobs/:id", async (req: any, reply) => {
  const j = await getJob(req.params.id);
  if (!j) return { status: "idle" };
  if (j.workspace_id !== req.user.workspace_id) return reply.code(404).send({ error: "не знайдено" });
  return { status: j.status, result: j.result, error: j.error };
});

// 🩺 Перевірка контексту: що людина поклала в промт і чи не суперечить воно саме собі.
// Запобіжника від «сміття на вході» не було зовсім - порожнє чи самосуперечливе поле мовчки їхало
// в модель, і зрозуміти, чому пости слабкі, було неможливо навіть розробнику.
app.post("/api/brand/context-check", async (req: any) => {
  const ws = req.user.workspace_id;
  const deep = req.body?.deep !== false;
  // швидкий (детермінований) шар віддаємо ОДРАЗУ - він без моделі й займає мілісекунди;
  // джоба потрібна лише глибокому розбору
  if (!deep) return await contextReview(ws, false);
  return { jobId: await startAiJob(ws, () => contextReview(ws, true)) };
});

// Варіант виправлення ОДНОГО поля. Свідомо не «полагодь усе»: людина мусить бачити «було → стало»
// і зберегти сама - інакше сервіс тихо перепише бренд за неї.
app.post("/api/brand/context-fix", async (req: any) => {
  const ws = req.user.workspace_id;
  const key = String(req.body?.key || ""), problem = String(req.body?.problem || "");
  return { jobId: await startAiJob(ws, async () => ({ suggestion: await suggestFieldFix(ws, key, problem) })) };
});

app.post("/api/brand/suggest-pains", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  try {
    const rows = await q<{ key: string; content: string }>(`select key, content from settings_block where workspace_id=$1 and key in ('marketing_context','strategy_brief','brand_thesis','voice_examples')`, [ws]);
    const s: Record<string, string> = {}; for (const r of rows) s[r.key] = r.content || "";
    // опис бренду - першим; бриф - лише якщо він про цей самий бізнес (інакше болі вийшли б чужі)
    const brief = s.strategy_brief && !briefMismatch(s.strategy_brief, brandTextOf(s)) ? s.strategy_brief : "";
    const ctx = [s.marketing_context, brief].filter((x) => (x || "").trim()).join("\n\n").trim();
    if (!ctx) return reply.code(400).send({ error: "Спершу заповни Базу бренду (ніша й аудиторія)" });
    const raw = await chat(env.cheapModel,
      "Ти маркетолог-практик. Склади список з 8-10 РЕАЛЬНИХ болів ідеального клієнта цього бренду. Кожен рядок СТРОГО у форматі: «біль дослівно словами клієнта» → що бренд робить із цим → доказ/цифра (якщо з контексту невідомо - постав [доказ?]). Болі - конкретні й побутові, не абстракції. Мова - мова бренду. Поверни ЛИШЕ рядки списку, без вступу і нумерації.",
      `Бренд: ${ctx.slice(0, 2500)}${s.brand_thesis ? `\nТеза: ${s.brand_thesis}` : ""}`,
      { workspaceId: ws, step: "pains" });
    return { pains: raw.trim().slice(0, 3000) };
  } catch (e: any) { return reply.code(500).send({ error: e.message }); }
});

// «Написати про конкретну тему»: користувач задає НАПРЯМ, сервіс одразу генерує пости саме про це
// (закриває фідбек «не вистачає задати про що писати»). channels? - націлити пости на обрані мережі.
app.post("/api/generate/topic", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const topic = String(req.body?.topic || "").trim();
  if (!topic) return reply.code(400).send({ error: "Напиши, про що зробити пост" });
  const count = Math.max(1, Math.min(10, Number(req.body?.count) || 3));
  const nets: string[] = Array.isArray(req.body?.channels) ? req.body.channels.map((x: any) => String(x)).filter((x: string) => PLAN_NETS.includes(x)) : [];
  try {
    // матеріал = тема + паливо (матеріали зі стрічки, памʼять постів, біль) - інакше моделі нізвідки брати факти
    const src = await one<{ id: string }>(`insert into source(workspace_id, origin, title, transcript) values($1,'topic',$2,$3) returning id`,
      [ws, topic.slice(0, 200), await buildTopicFuel(ws, topic)]);
    const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src!.id]);
    // кожен пост - інший ТИП кута (спостереження / помилка / контр-теза / інструкція…), а не «кут N»
    const ideas = topicAngles(topic, count);
    await generatePostsOnePass(run!.id, count, ideas, undefined, { channels: nets });
    if (nets.length) {
      const patch = JSON.stringify(Object.fromEntries(nets.map((n) => [n, { on: true }])));
      await q(`update post set channels=coalesce(channels,'{}'::jsonb) || $2::jsonb where run_id=$1 and stage='final'`, [run!.id, patch]);
    }
    return { ok: true, runId: run!.id, count };
  } catch (e: any) { await logEvent("error", "gen_topic", e.message, null, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// ----- контент-джерела (RSS) -----
app.get("/api/sources/rss", async (req: any) =>
  q(`select id, url, title, kind, active, auto_run, last_pulled_at, last_error from content_source
     where workspace_id=$1 and kind in ('rss','instagram') order by created_at desc`, [req.user.workspace_id]));

// крок 1 флоу «Додати джерело»: резолв вводу (тема / посилання) у feed URL + прев'ю останніх постів.
// НІЧОГО не зберігає - юзер спочатку бачить «Знайдено: … ось останні пости» і підтверджує.
app.post("/api/sources/rss/resolve", async (req: any, reply) => {
  const t = String(req.body?.type ?? "rss");
  const type = (["news", "telegram", "threads", "instagram"].includes(t) ? t : "rss") as any;
  try { return { ok: true, ...(await resolveSource(type, String(req.body?.input ?? ""), req.body?.lang, req.user.workspace_id)) }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

app.post("/api/sources/rss", async (req: any, reply) => {
  const url = String(req.body?.url ?? "").trim();
  const kind = req.body?.kind === "instagram" ? "instagram" : "rss";
  if (kind === "instagram" ? !/^instagram:[A-Za-z0-9_.]{2,40}$/.test(url) : !/^https?:\/\//i.test(url))
    return reply.code(400).send({ error: "Вкажіть коректний URL стрічки (https://…)" });
  const autoRun = req.body?.autoRun === true;
  const title = String(req.body?.title ?? "").trim().slice(0, 200) || null;
  const r = await one<{ id: string }>(
    `insert into content_source(workspace_id, kind, url, title, auto_run) values($1,$2,$3,$4,$5) returning id`,
    [req.user.workspace_id, kind, url, title, autoRun]);
  return { ok: true, id: r!.id };
});

app.put("/api/sources/rss/:id", async (req: any, reply) => {
  const owned = await one(`select id from content_source where id=$1 and workspace_id=$2`, [req.params.id, req.user.workspace_id]);
  if (!owned) return reply.code(404).send({ error: "стрічку не знайдено" });
  const active = typeof req.body?.active === "boolean" ? req.body.active : null;
  const autoRun = typeof req.body?.autoRun === "boolean" ? req.body.autoRun : null;
  await q(`update content_source set active=coalesce($2,active), auto_run=coalesce($3,auto_run) where id=$1`,
    [req.params.id, active, autoRun]);
  return { ok: true };
});

app.delete("/api/sources/rss/:id", async (req: any, reply) => {
  const owned = await one(`select id from content_source where id=$1 and workspace_id=$2`, [req.params.id, req.user.workspace_id]);
  if (!owned) return reply.code(404).send({ error: "стрічку не знайдено" });
  await q(`delete from content_source where id=$1`, [req.params.id]);
  return { ok: true };
});

app.post("/api/sources/rss/:id/pull", async (req: any, reply) => {
  try { return { ok: true, created: await pullFeed(req.params.id, req.user.workspace_id) }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

// останні підтягнуті джерела (RSS/Fireflies/ручні) - щоб їх можна було відкрити в роботі
app.get("/api/sources/recent", async (req: any) =>
  q(`select s.id, s.title, s.origin, s.created_at, r.id as run_id,
            left(regexp_replace(coalesce(s.transcript,''), '\\s+', ' ', 'g'), 110) as excerpt
     from source s join pipeline_run r on r.source_id=s.id
     where s.workspace_id=$1 order by s.created_at desc limit 20`, [req.user.workspace_id]));

// ===================== МЕДІА-БІБЛІОТЕКА =====================
app.post("/api/media", async (req: any, reply) => {
  const saved: any[] = [];
  const failed: { name: string; error: string }[] = [];
  // ?source=broll - персональна відео-бібліотека для рілсів (вставки з автором у кадрі)
  const source = String(req.query?.source || "") === "broll" ? "broll" : "upload";
  // Кожен файл - окремо: раніше перший битий файл у пачці обривав весь запит, і хороші файли після
  // нього губились, а про вже збережені людина дізнавалась лише з помилки.
  try {
    for await (const part of req.files()) {
      try {
        const buf = await part.toBuffer();
        const m = await saveMedia(req.user.workspace_id, { buffer: buf, mime: part.mimetype || "application/octet-stream", name: part.filename, source, dedupe: true });
        if (source === "broll" && m.kind !== "video") { await q(`delete from media_asset where id=$1`, [m.id]); await deleteMediaFile(m.filename); throw new Error("для b-roll потрібне відео (mp4/mov)"); }
        saved.push({ id: m.id, kind: m.kind, url: `/media/${m.filename}`, dup: !!m.existed });
      } catch (e: any) { failed.push({ name: String(part.filename || ""), error: e.message }); }
    }
  } catch (e: any) {
    // ліміт файлів на запит (кабінет шле порціями по 10, тож це лише для сторонніх клієнтів) чи обірване
    // завантаження: те, що встигло, уже збережене
    failed.push({ name: "", error: /files limit/i.test(String(e.message)) ? "за один раз - до 10 файлів, решту надішли наступною порцією" : e.message });
  }
  if (!saved.length && failed.length) return reply.code(400).send({ error: failed.map((f) => (f.name ? `${f.name}: ` : "") + f.error).join("; "), failed });
  return { ok: true, saved, failed };
});

// ⬆ Заливка частинами: відео з телефона на 100-500 МБ одним запитом крізь nginx не пролазить (20 МБ
// на запит), тож кабінет ріже файл на шматки й шле по черзі. Стан - на диску (src/chunks.ts), тож
// деплой посеред заливки нічого не губить: сервер каже, з якого байта продовжити.
function chunkArgs(req: any) {
  const qy = req.query || {};
  return {
    uid: String(qy.uid || ""), size: Number(qy.size), offset: Number(qy.offset ?? 0),
    name: headerFileName(req.headers["x-file-name"]) || headerFileName(qy.name),
    body: Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0),
  };
}
app.put("/api/media/chunk", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const source = String(req.query?.source || "") === "broll" ? "broll" : "upload";
  const a = chunkArgs(req);
  try {
    const r = await putChunk(`ws:${ws}:${req.user.id}`, a.uid, a.name, a.size, a.offset, a.body,
      async (path) => {
        const m = await saveMediaFile(ws, path, { name: a.name, source, dedupe: true });
        if (source === "broll" && m.kind !== "video") {
          if (!m.existed) { await q(`delete from media_asset where id=$1`, [m.id]); await deleteMediaFile(m.filename); }
          throw new Error("для b-roll потрібне відео (mp4/mov)");
        }
        return m;
      });
    if (!r.done) return { ok: true, done: false, received: r.received, size: r.size };
    const m = r.result;
    return { ok: true, done: true, received: r.received, size: r.size, saved: { id: m.id, kind: m.kind, url: `/media/${m.filename}`, filename: m.filename, dup: !!m.existed } };
  } catch (e: any) {
    if (e instanceof ChunkError) return reply.code(e.status).send({ error: e.message, received: e.received ?? null });
    return reply.code(400).send({ error: e.message });
  }
});

// технічні копії (ig-safe: JPEG-версія для Instagram API) в бібліотеці не показуємо -
// вони дублювали кожне опубліковане фото і засмічували медіатеку. Так само обкладинки рілсів (cover):
// це кадр змонтованого відео, він живе в композері поста, а не серед фото автора
// Кропи під формат поста (crop) - теж копії: кожне прикріплення фото плодило б дубль у медіатеці.
// Відкладене в архів у виборі фото не показується (?archived=1 - і його).
app.get("/api/media", async (req: any) =>
  q(`select id, kind, mime, original_name, title, filename, size, source, created_at, duration, width, height from media_asset
     where workspace_id=$1 and source <> all($2::text[])${String(req.query?.archived || "") === "1" ? "" : " and archived_at is null"}
     order by created_at desc limit 200`, [req.user.workspace_id, LIB_HIDDEN]));

// 🖼 Сторінка «Медіатека»: кожен файл зі станом (вільний / у чернетці / у розкладі / вийшов), мережами,
// куди вже вийшов, постами, назвою й архівом + скільки місця займає. Фільтрує й шукає сам кабінет.
app.get("/api/media/library", async (req: any) => {
  const ws = req.user.workspace_id;
  const admin = env.adminEmails.includes(String(req.user.email || "").toLowerCase());
  const [items, stats, days] = await Promise.all([libraryItems(ws), libraryStats(ws), archiveDays(ws)]);
  return { items, stats, archiveDays: days, ...(admin ? { disk: await diskSpace() } : {}) };
});
app.put("/api/media/settings", async (req: any) => {
  const days = await setArchiveDays(req.user.workspace_id, req.body?.archive_days);
  const r = await archiveSweepWorkspace(req.user.workspace_id);   // нове правило - одразу, а не через 6 год
  return { ok: true, archiveDays: days, ...r };
});
// назва файлу: людина чи Claude називає фото «Фасад до ремонту», щоб потім знаходити його пошуком
app.put("/api/media/:id", async (req: any, reply) => {
  if (req.body?.title === undefined) return reply.code(400).send({ error: "нема що змінити - передай title" });
  const title = cleanTitle(req.body.title);
  if (!(await setTitle(req.user.workspace_id, req.params.id, title))) return reply.code(404).send({ error: "медіа не знайдено" });
  return { ok: true, title: title || null };
});
// 📦 відкласти в архів / повернути. Архів лише ховає файл зі списку й вибору фото: пости, публікації,
// статистика й повтори хітів не змінюються
app.post("/api/media/archive", async (req: any, reply) => {
  const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(String).filter((x: string) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 500);
  if (!ids.length) return reply.code(400).send({ error: "обери файли" });
  const archive = req.body?.archive !== false;
  return { ok: true, archive, changed: await setArchived(req.user.workspace_id, ids, archive) };
});

// 📸 alt-текст фото (опис для незрячих і пошуку): іде в Instagram (фото й кадри каруселі) і LinkedIn.
// Порожній рядок прибирає опис.
app.put("/api/media/:id/alt", async (req: any, reply) => {
  const alt = cleanAlt(req.body?.alt_text);
  const r = await one<{ id: string; kind: string }>(
    `update media_asset set alt_text=nullif($3,'') where id=$1 and workspace_id=$2 returning id, kind`, [req.params.id, req.user.workspace_id, alt]);
  if (!r) return reply.code(404).send({ error: "медіа не знайдено" });
  if (alt) await altToOriginal(r.id, alt);   // те саме фото наступного разу прийде вже з описом
  return { ok: true, alt_text: alt || null, ...(r.kind === "video" ? { note: "у відео alt-тексту мережі не приймають" } : {}) };
});

app.delete("/api/media/:id", async (req: any, reply) => {
  const m = await one<{ filename: string }>(`select filename from media_asset where id=$1 and workspace_id=$2`, [req.params.id, req.user.workspace_id]);
  if (!m) return reply.code(404).send({ error: "медіа не знайдено" });
  await deleteMediaAsset(req.params.id, m.filename);   // разом із мовними версіями відео
  await healCoverless(req.user.workspace_id); // стерли обкладинку каруселі - наступний кадр стає нею
  return { ok: true };
});

// масове видалення з медіатеки (виділення чекбоксами в UI); пости не ламаються - post.media_id
// має on delete set null (фото просто відкріпиться)
app.post("/api/media/bulk-delete", async (req: any, reply) => {
  const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(String).slice(0, 300);
  if (!ids.length) return reply.code(400).send({ error: "нема що видаляти" });
  const rows = await q<{ id: string; filename: string }>(
    `select id, filename from media_asset where workspace_id=$1 and id = any($2::uuid[])`, [req.user.workspace_id, ids]);
  for (const m of rows) await deleteMediaAsset(m.id, m.filename);
  await healCoverless(req.user.workspace_id);
  return { ok: true, deleted: rows.length };
});

// прикріпити/відкріпити медіа до поста; з aspect — обітнути під формат (кроп-копія стає image_base)
app.post("/api/posts/:postId/media", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const mediaId = req.body?.mediaId || null;
  if (mediaId && req.body?.aspect) {
    const c = req.body?.crop;
    const crop = (c && [c.x, c.y, c.w, c.h].every((v: any) => typeof v === "number" && isFinite(v)))
      ? { x: c.x, y: c.y, w: c.w, h: c.h } : undefined;
    try { const r = await attachCroppedImage(ws, req.params.postId, mediaId, req.body.aspect, crop); return { ok: true, filename: r.filename }; }
    catch (e: any) { return reply.code(400).send({ error: e.message }); }
  }
  if (mediaId && !(await one(`select id from media_asset where id=$1 and workspace_id=$2`, [mediaId, ws])))
    return reply.code(404).send({ error: "медіа не знайдено" });
  await q(`update post set media_id=$2 where id=$1`, [req.params.postId, mediaId]);
  // «Без фото» в каруселі = прибрати обкладинку: наступний кадр стає нею, решта лишається
  if (!mediaId) await promoteIfCoverless(ws, req.params.postId);
  return { ok: true };
});


// ===================== КОМПОЗЕР (мульти-мережевий постинг) =====================
// які мережі взагалі підключені (для чипів у композері)
app.get("/api/channels/status", async (req: any) => {
  const ws = req.user.workspace_id;
  const [tgc, th, mt, li, yt, tt] = await Promise.all([
    one<{ bot_token: string | null; channel_chat_id: string | null; group_chat_id: string | null }>(`select bot_token, channel_chat_id, group_chat_id from telegram_config where workspace_id=$1`, [ws]),
    one<{ access_token: string | null }>(`select access_token from threads_config where workspace_id=$1`, [ws]),
    one<{ page_token: string | null; ig_user_id: string | null }>(`select page_token, ig_user_id from meta_config where workspace_id=$1`, [ws]),
    one<{ access_token: string | null }>(`select access_token from linkedin_config where workspace_id=$1`, [ws]),
    one<{ access_token: string | null; channel_title: string | null }>(`select access_token, channel_title from youtube_config where workspace_id=$1`, [ws]),
    one<{ access_token: string | null; display_name: string | null; username: string | null; scopes: string | null }>(`select access_token, display_name, username, scopes from tiktok_config where workspace_id=$1`, [ws]),
  ]);
  // 👥 акаунти для вибору в композері (імена без токенів); Instagram є, якщо він є хоч в одної Сторінки
  const accounts = await accountChoices(ws);
  return {
    // До схвалення App Review OAuth Meta пройде лише для людей зі списку Testers. Поки META_PUBLIC
    // не задано, кабінет показує Instagram як «для тестерів», а онбординг починає з тексту -
    // інакше перший же екран пропонує стороннім дію, яка впаде.
    metaPublic: env.meta.publicAccess,
    telegram: !!(tgc && tgc.bot_token && (tgc.channel_chat_id || tgc.group_chat_id)),
    threads: !!(th && th.access_token),
    facebook: !!(mt && mt.page_token),
    instagram: !!(mt && mt.page_token && (mt.ig_user_id || accounts.instagram.length)),
    linkedin: !!(li && li.access_token),
    youtube: !!(yt && yt.access_token),
    tiktok: !!(tt && tt.access_token),
    // 📲 мережі сторіс: профіль Telegram (Telegram Business) і WhatsApp-статус (кадри шле бот людині)
    whatsapp: await waReady(ws),
    tgStory: await tgStoryReady(ws) ? { label: bizLabel(await brandBiz(ws)) } : null,
    // 🔤 мова субтитрів кожної мережі зі «Стилю відео» (композер показує, яка версія відео куди піде)
    sublangs: await styleSubLangs(ws),
    // 🎬 хто публікує в YouTube і TikTok (по одному акаунту на бренд) - для прев'ю й блоків у композері
    video: {
      youtube: yt ? { name: yt.channel_title || "YouTube" } : null,
      tiktok: tt ? { name: tt.display_name || "TikTok", username: tt.username || "", direct: canDirect(tt.scopes) } : null,
    },
    accounts,
  };
});

// повний стан поста для композера (текст, канали, фото)
app.get("/api/posts/:postId/full", async (req: any, reply) => {
  const p = await one(`select p.id, p.content, p.review, p.channels, p.headline, p.rubric, p.intent, p.format, p.image_prompt, p.slides_text, p.first_comment, (p.image_base is not null) as has_base, ma.filename as media_filename,
       (select c.filename from media_asset c where c.id=p.reel_cover) as cover_filename,
       p.review_note, p.submitted_at, (p.created_by = $3) as mine,
       (select email from app_user where id=p.created_by) as created_by_email,
       (select email from app_user where id=p.submitted_by) as submitted_by_email
     from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     left join media_asset ma on ma.id=p.media_id
     where p.id=$1 and s.workspace_id=$2`, [req.params.postId, req.user.workspace_id, req.user.id]);
  if (!p) return reply.code(404).send({ error: "пост не знайдено" });
  // 🖼 кадри поста (обкладинка першою) - для смужки кадрів і прев'ю каруселі; 🎬 відео - з тривалістю
  return { ...p, media: await mediaWithVariants(await postMediaList(p.id)) };
});

// ---- 🖼 КАРУСЕЛЬ: кадри поста ----
// alt_text - опис фото (композер показує «ALT ✓» на кадрі; без нього після повторного відкриття
// кадр виглядав би неописаним, хоч опис збережено)
const mediaOut = (m: { id: string; filename: string; kind: string; duration?: number | null; width?: number | null; height?: number | null; size?: number | null; alt_text?: string | null; sub_lang?: string | null }) =>
  ({ id: m.id, filename: m.filename, kind: m.kind, duration: m.duration ?? null, width: m.width ?? null, height: m.height ?? null, size: m.size ?? null, alt_text: m.alt_text ?? null, sub_lang: m.sub_lang ?? null });
// 🔤 кадри поста + їхні мовні версії (композер показує в прев'ю мережі саме ту версію, що туди піде)
async function mediaWithVariants(list: Awaited<ReturnType<typeof postMediaList>>) {
  const vids = list.filter((m) => m.kind === "video" && m.sub_lang).map((m) => m.id);
  const vars = vids.length ? await q<{ variant_of: string; sub_lang: string; filename: string; duration: number | null; size: number | null }>(
    `select variant_of, sub_lang, filename, duration, size from media_asset where variant_of = any($1::uuid[])`, [vids]) : [];
  return list.map((m) => {
    const v = vars.filter((x) => x.variant_of === m.id);
    return { ...mediaOut(m), ...(v.length ? { variants: Object.fromEntries(v.map((x) => [x.sub_lang, { filename: x.filename, duration: x.duration, size: x.size }])) } : {}) };
  });
}
const slidesOut = async (postId: string) => ({ ok: true, media: await mediaWithVariants(await postMediaList(postId)) });
const slideFail = (reply: any, e: any) => reply.code(e instanceof SlideError ? 400 : 500).send({ error: e?.message || "не вдалося" });
// додати кадр(и) з медіатеки в кінець (кроп-копія під пропорцію каруселі, оригінал лишається)
app.post("/api/posts/:postId/slides", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const ids: string[] = (Array.isArray(req.body?.mediaIds) ? req.body.mediaIds : [req.body?.mediaId]).map((x: any) => String(x || "")).filter(isUuid);
  if (!ids.length) return reply.code(400).send({ error: "обери фото" });
  const have = (await postMediaList(req.params.postId)).length;
  if (have + ids.length > MAX_SLIDES) return reply.code(400).send({ error: `У каруселі до ${MAX_SLIDES} кадрів - зараз ${have}, тож додати можна ще ${Math.max(0, MAX_SLIDES - have)}.` });
  try {
    for (const id of ids) {
      // відео не ріжемо (кадр сторіс-відео йде як є), фото - кроп-копія під пропорцію поста
      const k = await one<{ kind: string }>(`select kind from media_asset where id=$1 and workspace_id=$2`, [id, ws]);
      if (k?.kind === "video") await appendPostMedia(ws, req.params.postId, [id]);
      else await appendCroppedSlide(ws, req.params.postId, id, req.body?.aspect || undefined);
    }
    return await slidesOut(req.params.postId);
  } catch (e: any) { return slideFail(reply, e); }
});
// переставити й/або прибрати: ids = новий порядок ІСНУЮЧИХ кадрів (яких нема в списку - прибираються)
app.put("/api/posts/:postId/slides", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const cur = (await postMediaList(req.params.postId)).map((m) => m.id);
  const ids: string[] = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(String);
  if (ids.some((id) => !cur.includes(id))) return reply.code(400).send({ error: "у списку є кадр, якого в пості немає - онови сторінку" });
  try { await setPostMediaOrder(ws, req.params.postId, ids); return await slidesOut(req.params.postId); }
  catch (e: any) { return slideFail(reply, e); }
});
app.delete("/api/posts/:postId/slides/:mediaId", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  try { await removePostMedia(ws, req.params.postId, String(req.params.mediaId)); return await slidesOut(req.params.postId); }
  catch (e: any) { return slideFail(reply, e); }
});
// 🎬 відео поста: замінює всі фото/кадри (відео завжди окремим постом); mediaId=null - прибрати
app.put("/api/posts/:postId/video", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const id = String(req.body?.mediaId || "");
  try {
    if (!id) { await setPostMediaOrder(ws, req.params.postId, []); return await slidesOut(req.params.postId); }
    if (!isUuid(id)) return reply.code(400).send({ error: "обери відео" });
    await setPostVideo(ws, req.params.postId, id);
    return await slidesOut(req.params.postId);
  } catch (e: any) { return slideFail(reply, e); }
});
// зібрати кадри зі сценарію «Слайд N: …» (sharp, без моделі - безкоштовно)
app.post("/api/posts/:postId/carousel", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const theme = String(req.body?.theme || "");
  if (theme && !(CAROUSEL_THEMES as string[]).includes(theme)) return reply.code(400).send({ error: "невідома тема" });
  try {
    const r = await renderCarousel(ws, req.params.postId, { theme: theme || undefined, accent: String(req.body?.accent || "") });
    const p = await one<{ content: string; slides_text: string | null }>(`select content, slides_text from post where id=$1`, [req.params.postId]);
    return { ...r, content: p?.content, slides_text: p?.slides_text, ...(await slidesOut(req.params.postId)) };
  } catch (e: any) { return slideFail(reply, e); }
});

// зберегти вибір мереж + тексти
app.post("/api/posts/:postId/channels", async (req: any, reply) => {
  if (!(await postOwned(req.params.postId, req.user.workspace_id))) return reply.code(404).send({ error: "пост не знайдено" });
  const ch = req.body?.channels ?? {};
  await q(`update post set channels=$2 where id=$1`, [req.params.postId, JSON.stringify(ch)]);
  // без жодної мережі пост нікуди не вийде - у календарі він лише висів би порожнім
  const unscheduled = enabledNets(ch).length ? 0 : await unschedulePost(req.params.postId);
  return { ok: true, unscheduled };
});

// AI-адаптація під обрані мережі
app.post("/api/posts/:postId/adapt", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ content: string; channels: any; intent: string | null }>(
    `select p.content, p.channels, p.intent from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where p.id=$1 and s.workspace_id=$2`,
    [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  const channels: string[] = Array.isArray(req.body?.channels) ? req.body.channels : [];
  try {
    const variants = await adaptForChannels(ws, post.content, channels, post.intent || undefined);
    const cur = post.channels || {};
    // лише текст: решта налаштувань мережі (гілка Threads, нумерація) лишаються як були
    for (const ch of channels) cur[ch] = { ...(cur[ch] || {}), on: true, text: variants[ch] || (cur[ch] && cur[ch].text) || post.content };
    await q(`update post set channels=$2 where id=$1`, [req.params.postId, JSON.stringify(cur)]);
    return { ok: true, channels: cur };
  } catch (e: any) { await logEvent("error", "adapt", e.message, null, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// опублікувати в усі обрані мережі (через спільний publisher)
// 📣 ПУБЛІКАЦІЯ - ФОНОВА ДЖОБА, а не синхронний запит.
// Причина: пост їде в мережі ПОСЛІДОВНО, і кожна ланка може бути повільною - авто-адаптація тексту,
// polling контейнера в Instagram і Threads (вони обробляють медіа асинхронно, до 40с кожен), ретраї з
// бекофом, паузи між частинами гілки, дозапит permalink. У сумі це легко перевалює за хвилину, а
// nginx рве проксі-зʼєднання на 60с і віддає 504. Найгірше тут не сама помилка: публікація на сервері
// ПРОДОВЖУВАЛАСЬ і зазвичай успішно завершувалась, тож людина бачила «⚠ 504» на реально
// опублікованому пості. Тепер запит одразу вертає «почав», а клієнт полить статус.
type PubJob = { status: string; results?: any[]; message?: string; error?: string };
// (kind,key)=('publish',postId) - дедуп: подвійний клік не запускає другу публікацію
async function startPublishJob(ws: string, postId: string, work: () => Promise<Partial<PubJob>>): Promise<PubJob> {
  const j = await startJob("publish", postId, ws, work);
  return jobView(j) as PubJob;
}

app.post("/api/posts/:postId/publish-all", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const postId = req.params.postId;
  if (!(await postOwned(postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const job = await startPublishJob(ws, postId, async () => {
    const results = await publishPostToChannels(ws, postId);
    if (!results.length) throw new Error("Оберіть хоча б одну мережу");
    // Публікація один раз на мережу: гасимо запланований слот ЛИШЕ якщо не лишилось не надісланих мереж
    // (інакше слот має відпрацювати решту мереж пізніше). Так уникаємо і дубля, і скасування каналу.
    if (results.some((r) => r.status === "sent")) {
      // «Розвідник», режим «Питання»: 3 питання-продовження від аудиторії → Банк ідей
      one<{ content: string }>(`select content from post where id=$1`, [postId])
        .then((p) => p && publishQuestions(ws, p.content)).catch(() => {});
      await closeSlotsIfDone(postId, "опубліковано вручну (слот погашено)");
    }
    return { results };
  });
  return { started: true, status: job.status };
});

// Статус публікації. `idle` = джоби нема (процес перезапустився або запит прийшов надто пізно) -
// клієнт у цьому разі просто перечитує реальний стан поста через /publish-state, а не висить вічно.
app.get("/api/posts/:postId/publish-job", async (req: any, reply) => {
  if (!(await postOwned(req.params.postId, req.user.workspace_id))) return reply.code(404).send({ error: "пост не знайдено" });
  return jobView(await getJobByKey("publish", req.params.postId));
});

// 🔗 Посилання на опублікований пост по мережах. Для постів, опублікованих ДО появи колонки
// permalink, лінк збирається зі збережених id тут же (Telegram/Facebook/LinkedIn це дозволяють) і
// доліковується в БД, щоб наступного разу вже читався готовим. Threads/Instagram віддають permalink
// лише запитом - для старих рядків доганяємо його лениво, по одному посту на вимогу UI.
async function postPermalinks(ws: string, postId: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const [tg, th, mt, li, tgc] = await Promise.all([
    q<{ id: string; chat_id: string | null; message_id: string | null; permalink: string | null; target: string }>(
      `select id, chat_id, message_id::text as message_id, permalink, target from telegram_publish where post_id=$1 and status='sent'`, [postId]),
    q<{ id: string; media_id: string | null; permalink: string | null; account_id: string | null; account_name: string | null }>(
      `select id, media_id, permalink, account_id, account_name from threads_publish where post_id=$1 and status='sent'`, [postId]),
    q<{ id: string; channel: string; external_id: string | null; permalink: string | null; account_id: string | null; account_name: string | null }>(
      `select id, channel, external_id, permalink, account_id, account_name from meta_publish where post_id=$1 and status='sent'`, [postId]),
    q<{ id: string; external_id: string | null; permalink: string | null }>(
      `select id, external_id, permalink from linkedin_publish where post_id=$1 and status='sent'`, [postId]),
    one<{ channel_username: string | null; channel_chat_id: string | null }>(`select channel_username, channel_chat_id from telegram_config where workspace_id=$1`, [ws]),
  ]);
  // @назва чату для гарного лінка: основний канал - у telegram_config, додаткові - у telegram_chat
  const tgNames = tg.some((r) => !r.permalink)
    ? new Map((await q<{ chat_id: string; username: string | null }>(`select chat_id, username from telegram_chat where workspace_id=$1`, [ws])).map((x) => [x.chat_id, x.username]))
    : new Map<string, string | null>();
  const tgUser = (r: { chat_id: string | null; target: string }) =>
    r.target === "channel" || (r.chat_id && r.chat_id === tgc?.channel_chat_id) ? tgc?.channel_username : tgNames.get(r.chat_id || "") ?? null;
  // тип-юніон, а не string: імʼя таблиці підставляється в SQL, тож звужуємо його на рівні компілятора,
  // щоб тут ніколи не могло опинитись значення із запиту
  type PubTable = "telegram_publish" | "threads_publish" | "meta_publish" | "linkedin_publish";
  const heal = async (table: PubTable, id: string, url: string) => {
    await q(`update ${table} set permalink=$2 where id=$1`, [id, url]);
  };
  for (const r of tg) {
    let url = r.permalink || "";
    if (!url) { url = tgLink(r.chat_id || "", r.message_id, tgUser(r)); if (url) await heal("telegram_publish", r.id, url); }
    if (url && !out.telegram) out.telegram = url;
  }
  for (const r of mt) {
    let url = r.permalink || "";
    if (!url && r.channel === "facebook") { url = fbLink(r.external_id); if (url) await heal("meta_publish", r.id, url); }
    if (url && r.channel && !out[r.channel]) out[r.channel] = url;
  }
  for (const r of li) {
    let url = r.permalink || "";
    if (!url) { url = liLink(r.external_id); if (url) await heal("linkedin_publish", r.id, url); }
    if (url && !out.linkedin) out.linkedin = url;
  }
  // Threads: старі рядки без permalink - один запит на пост (не критично, якщо не вийде)
  for (const r of th) {
    let url = r.permalink || "";
    if (!url && r.media_id) {
      try {
        // посилання віддає лише акаунт, яким пост опубліковано
        const acc = await threadsAccountForRow(ws, r);
        if (acc.ok) { url = await threads.mediaPermalink(acc.acc.token, r.media_id); if (url) await heal("threads_publish", r.id, url); }
      } catch { /* лишиться без лінка */ }
    }
    if (url && !out.threads) out.threads = url;
  }
  // YouTube і TikTok: посилання пишеться при публікації (TikTok - коли закінчить обробку)
  const vids = await q<{ net: string; permalink: string }>(
    `select 'youtube'::text as net, permalink from youtube_publish where post_id=$1 and status='sent' and permalink is not null
     union all select 'tiktok', permalink from tiktok_publish where post_id=$1 and status='sent' and permalink is not null`, [postId]);
  for (const r of vids) if (!out[r.net]) out[r.net] = r.permalink;
  // Instagram зі старих рядків: permalink теж лише запитом
  for (const r of mt) {
    if (r.channel !== "instagram" || r.permalink || !r.external_id) continue;
    try {
      const acc = await metaAccountForRow(ws, "instagram", r);
      if (acc.ok) { const url = await meta.mediaPermalink(r.external_id, acc.acc.pageToken); if (url) { await heal("meta_publish", r.id, url); out.instagram = out.instagram || url; } }
    } catch { /* лишиться без лінка */ }
  }
  return out;
}

// 👥 Куди саме пост уже вийшов: мережа + акаунт (id і назва) + посилання на цю публікацію. Композер
// ставить ✓ на галочку саме цього акаунта, а решту обраних ще можна опублікувати. Рядки до галочок без
// акаунта - акаунт за замовчуванням (у Threads - за ніком із посилання).
// state: TikTok ще обробляє відео ('processing') чи відео лежить у чернетках TikTok ('draft');
// note: що людині варто знати про цю публікацію (YouTube залив приватним, TikTok не підтвердив)
type SentTo = { net: string; account: string; name: string | null; link: string | null; state?: string; note?: string; comment: { status: string; error: string | null; due_at: string | null } | null };
async function sentTo(ws: string, postId: string): Promise<SentTo[]> {
  const rows = await q<{ net: string; acc: string | null; name: string | null; link: string | null; state: string | null; note: string | null }>(
    `select 'telegram'::text as net, chat_id as acc, null::text as name, permalink as link, created_at, null::text as state, null::text as note from telegram_publish where post_id=$1 and status='sent'
     union all select 'threads', account_id, account_name, permalink, created_at, null, null from threads_publish where post_id=$1 and status='sent'
     union all select channel, account_id, account_name, permalink, created_at, null, null from meta_publish where post_id=$1 and status='sent'
     union all select 'linkedin', null, null, permalink, created_at, null, null from linkedin_publish where post_id=$1 and status='sent'
     union all select 'youtube', null, null, permalink, created_at, null,
            case when privacy='private' then 'YouTube залив відео приватним (до аудиту Holos у YouTube так з усіма відео через API)' end
       from youtube_publish where post_id=$1 and status='sent'
     union all select 'tiktok', null, null, permalink, created_at,
            case when status='processing' then 'processing' when mode='inbox' and permalink is null then 'draft' end, error
       from tiktok_publish where post_id=$1 and status in ('sent','processing')
     order by 5`, [postId]);
  const legacy = rows.some((r) => isAccNet(r.net) && !r.acc);
  const [mains, th, tgt, cms] = await Promise.all([legacy ? mainAccountIds(ws) : null, legacy ? threadsAccounts(ws) : [], telegramTargets(ws), commentStates(postId)]);
  return rows.map((r) => {
    let acc = r.acc;
    if (!acc && r.net === "threads" && r.name) acc = th.find((a) => "@" + a.username.toLowerCase() === r.name!.toLowerCase())?.userId || null;
    if (!acc && mains && isAccNet(r.net)) acc = mains[r.net] || null;
    const name = r.name || (r.net === "telegram" ? tgt.targets.find((t) => t.id === r.acc)?.name || null : null);
    // 💬 перший коментар саме під ЦІЄЮ публікацією (коментар живе за тим, як акаунт записано в рядку)
    const cs = cms.find((c) => c.network === r.net && c.account === (r.acc || ""));
    return { net: r.net, account: acc || "", name, link: r.link, ...(r.state ? { state: r.state } : {}), ...(r.note ? { note: r.note } : {}),
      comment: cs ? { status: cs.status, error: cs.error ?? null, due_at: cs.due_at ?? null } : null };
  });
}

// стан публікації поста: у які мережі вже відправлено (для композера — блокуємо повторну відправку)
app.get("/api/posts/:postId/publish-state", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const sent = await alreadySentNetworks(req.params.postId);
  const links = await postPermalinks(ws, req.params.postId); // заодно доліковує посилання старих рядків
  const to = await sentTo(ws, req.params.postId);
  return { sent, sentTo: to, links, comments: await commentStates(req.params.postId),
    // 👥 яким акаунтом пост вийшов у мережу (імʼя першого) - короткий підпис біля мережі
    accounts: Object.fromEntries(to.filter((a) => a.name && isAccNet(a.net)).reverse().map((a) => [a.net, a.name])) };
});

// 💬 «Надіслати коментар»: для мереж, куди пост уже вийшов, а першого коментаря ще нема (дописали
// після публікації, не було дозволу, збій). Ставимо в чергу й одразу надсилаємо у фоні - клієнт
// бачить результат через /publish-state (там comments), як і після публікації.
app.post("/api/posts/:postId/first-comment/send", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const r = await queueMissingComments(ws, req.params.postId);
  if (r.queued.length) void processDueComments(req.params.postId).catch(() => { /* стан видно в publish-state */ });
  return { ok: true, ...r };
});

// 🧵 Тейки для Threads: N коротких чернеток з Банку ідей/щоденника (кнопка в Студії;
// щоденну автопорцію вмикає threads_strategy.takes - воркер threads-auto)
app.post("/api/posts/threads-takes", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  try { const created = await generateThreadsTakes(ws, Number(req.body?.count || 5)); return { ok: true, created }; }
  catch (e: any) { await logEvent("error", "threads-takes", e.message, null, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// 🔁 «Повторити хіт»: дубль поста зі свіжим гачком + план на +48 год (тільки Threads за замовч.)
app.post("/api/posts/:postId/repeat", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ run_id: string; content: string; image_prompt: string | null; rubric: string | null; media_id: string | null; channels: any }>(
    `select p.run_id, p.content, p.image_prompt, p.rubric, p.media_id, p.channels from post p
       join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where p.id=$1 and s.workspace_id=$2`, [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try {
    const fresh = await repeatVariant(ws, post.content);
    const hours = Math.max(1, Math.min(168, Number(req.body?.hours) || 48));
    // дубль їде лише в Threads (там повтор іншій аудиторії - валідована практика; інші мережі дублікати не люблять)
    const np = await one<{ id: string }>(
      `insert into post(run_id, stage, content, image_prompt, rubric, media_id, channels, repeat_of, created_by, review)
       values($1,'final',$2,$3,$4,$5,$6::jsonb,$7,$8,'approved') returning id`,
      [post.run_id, fresh, post.image_prompt, post.rubric, post.media_id, JSON.stringify({ threads: { on: true } }), req.params.postId, actorId()]);
    const when = new Date(Date.now() + hours * 3600e3).toISOString();
    await q(`insert into schedule_slot(post_id, scheduled_at, status) values($1,$2,'planned')`, [np!.id, when]);
    return { ok: true, id: np!.id, scheduledAt: when };
  } catch (e: any) { await logEvent("error", "repeat", e.message, null, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// 🧵 «Розгорнути в гілку»: тейк-хіт → повний пост-чернетка з увімкненою гілкою Threads
app.post("/api/posts/:postId/expand-thread", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ run_id: string; content: string; rubric: string | null }>(
    `select p.run_id, p.content, p.rubric from post p
       join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where p.id=$1 and s.workspace_id=$2`, [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try {
    const full = await expandTake(ws, post.content);
    const np = await one<{ id: string }>(
      `insert into post(run_id, stage, content, rubric, channels, created_by) values($1,'final',$2,$3,$4::jsonb,$5) returning id`,
      [post.run_id, full, post.rubric, JSON.stringify({ threads: { on: true, thread: true } }), actorId()]);
    return { ok: true, id: np!.id };
  } catch (e: any) { await logEvent("error", "expand-thread", e.message, null, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// 🚀 Стартовий пакет Threads: біо-варіанти (копіювати руками) + 2 чернетки (знайомство + закріп)
app.post("/api/threads/starter-pack", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  try {
    const pack = await threadsStarterPack(ws);
    const src = await one<{ id: string }>(
      `insert into source(workspace_id, origin, title, transcript) values($1,'takes','🚀 Стартовий пакет Threads',$2) returning id`,
      [ws, pack.intro + "\n\n" + pack.pinned]);
    const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src!.id]);
    const intro = await one<{ id: string }>(`insert into post(run_id, stage, content, channels, created_by) values($1,'final',$2,$3::jsonb,$4) returning id`,
      [run!.id, pack.intro, JSON.stringify({ threads: { on: true } }), actorId()]);
    const pinned = await one<{ id: string }>(`insert into post(run_id, stage, content, channels, created_by) values($1,'final',$2,$3::jsonb,$4) returning id`,
      [run!.id, pack.pinned, JSON.stringify({ threads: { on: true } }), actorId()]);
    return { ok: true, bio: pack.bio, introId: intro!.id, pinnedId: pinned!.id };
  } catch (e: any) { await logEvent("error", "threads-starter", e.message, null, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// 🔍 Розбір ніші: формули з хітів Threads-джерел + власних топів; ідеї падають у Банк
app.post("/api/threads/niche-review", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  try { return { ok: true, ...(await threadsNicheReview(ws)) }; }
  catch (e: any) { await logEvent("error", "niche-review", e.message, null, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// 💬 Коментарі в одному місці (inbox.ts): свіжі коментарі людей під постами бренду в Instagram,
// Facebook і Threads + AI-чернетка відповіді на кожен. ?net=instagram|facebook|threads - лише одна
// мережа; ?countOnly=1 - дешевий лічильник для «Сьогодні» (без моделі); ?fresh=1 - не з 3-хв памʼяті.
async function inboxView(req: any, nets?: InboxNet[]) {
  const ws = req.user.workspace_id;
  const inbox = await collectInbox(ws, { nets, fresh: String(req.query?.fresh || "") === "1" });
  const counts = Object.fromEntries(INBOX_NETS.map((n) => [n, inbox.items.filter((x) => x.net === n).length]));
  if (String(req.query?.countOnly || "") === "1") return { count: inbox.items.length, counts, needs: inbox.needs, connected: inbox.connected };
  const items = inbox.items.slice(0, 30);
  // AI-чернетки відповідей коштують грошей і потрібні лише тим, хто відповідає (редактор і вище)
  const canReply = can(req.user.role, "publish");
  const drafts = canReply ? await inboxDrafts(ws, items) : {} as Record<string, string>;
  // назву акаунта показуємо, коли в мережі бренду їх кілька (інакше - шум)
  const multi = new Set(INBOX_NETS.filter((n) => (inbox.accounts[n] || 0) > 1));
  return {
    items: items.map((it) => ({ net: it.net, commentId: it.commentId, username: it.username, comment: it.comment, postTitle: it.postTitle, timestamp: it.timestamp,
      permalink: it.permalink, account: it.account, accountName: multi.has(it.net) ? it.accountName : "", draft: drafts[it.commentId] || "" })),
    counts, needs: inbox.needs, errors: inbox.errors, connected: inbox.connected, canReply,
    hint: inbox.connected.length ? "" : "Підключи Instagram, Facebook чи Threads - тут зʼявляться коментарі під твоїми постами.",
  };
}
app.get("/api/comments/inbox", async (req: any, reply) => {
  const net = String(req.query?.net || "");
  try { return await inboxView(req, isInboxNet(net) ? [net] : undefined); }
  catch (e: any) { await logEvent("error", "inbox", e.message, null, req.user.id); return reply.code(500).send({ error: e.message }); }
});
// відповісти від імені акаунта, під чиїм постом коментар (account - з /api/comments/inbox)
app.post("/api/comments/reply", async (req: any, reply) => {
  const net = String(req.body?.net || "");
  if (!isInboxNet(net)) return reply.code(400).send({ error: "невідома мережа" });
  try {
    const r = await replyToComment(req.user.workspace_id, net, String(req.body?.commentId || ""), String(req.body?.text || ""), typeof req.body?.account === "string" ? req.body.account : null);
    return { ok: true, ...r };
  } catch (e: any) {
    await logEvent("warn", "inbox", `${net}: відповідь на коментар не вийшла: ${e.message}`, null, req.user.id);
    return reply.code(400).send({ error: e.message + (net === "threads" && /permission|not authorized|OAuth/i.test(e.message) ? " (перепідключи Threads - нові дозволи діють після повторного підключення)" : "") });
  }
});
// 🔔 нові коментарі - в бот (tgcomments.ts): чи ввімкнено для бренду і чи є кому надсилати
app.get("/api/comments/notify", async (req: any) => {
  const ws = req.user.workspace_id;
  const bot = await one<{ n: number }>(`select count(*)::int n from tg_owner o where o.workspace_id=$1 or o.user_id in (select user_id from workspace_member where workspace_id=$1)`, [ws]);
  return { on: await notifyOn(ws), bot: (bot?.n || 0) > 0 };
});
app.put("/api/comments/notify", async (req: any) => {
  await setNotify(req.user.workspace_id, req.body?.on !== false);
  return { ok: true, on: await notifyOn(req.user.workspace_id) };
});
app.post("/api/comments/skip", async (req: any, reply) => {
  const net = String(req.body?.net || "");
  if (!isInboxNet(net)) return reply.code(400).send({ error: "невідома мережа" });
  try { await skipComment(req.user.workspace_id, net, String(req.body?.commentId || "")); return { ok: true }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});
// давні адреси реплай-коуча Threads (кабінет, відкритий до оновлення) - те саме, лише Threads
app.get("/api/threads/comments", async (req: any, reply) => {
  try {
    const v: any = await inboxView(req, ["threads"]);
    if (!v.connected?.length) return reply.code(400).send({ error: "Threads не підключено" });
    return v;
  } catch (e: any) { return reply.code(500).send({ error: e.message }); }
});
app.post("/api/threads/reply", async (req: any, reply) => {
  try {
    await replyToComment(req.user.workspace_id, "threads", String(req.body?.commentId || ""), String(req.body?.text || "").slice(0, 490), typeof req.body?.account === "string" && req.body.account ? req.body.account : null);
    return { ok: true };
  } catch (e: any) {
    await logEvent("error", "threads-reply", e.message, null, req.user.id);
    return reply.code(500).send({ error: e.message + (/permission|not authorized|OAuth/i.test(e.message) ? " (перепідключи Threads - нові дозволи діють після повторного підключення)" : "") });
  }
});

// AI-хештеги для поста (кнопка «# Хештеги» у композері)
app.post("/api/posts/:postId/hashtags", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ content: string }>(
    `select p.content from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where p.id=$1 and s.workspace_id=$2`,
    [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try { const hashtags = await suggestHashtags(ws, String(req.body?.text || post.content || "")); return { ok: true, hashtags }; }
  catch (e: any) { await logEvent("error", "hashtags", e.message, null, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// ПРОТОТИП (бета): сценарій Reels → готове відео. Старт фонової збірки + полінг статусу (nginx-таймаути не заважають).
app.post("/api/posts/:postId/reel-video", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ content: string; filename: string | null }>(
    `select p.content, ma.filename from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
       left join media_asset ma on ma.id=p.media_id
     where p.id=$1 and s.workspace_id=$2`, [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  if (!env.azure.speechKey) return reply.code(400).send({ error: "Потрібен AZURE_SPEECH_KEY у .env (Azure Speech, безкоштовний тариф F0) + перезапуск стека" });
  if (parseReelScript(post.content || "").length < 2) return reply.code(400).send({ error: "Це не сценарій Reels - спершу зроби «🎬 Сценарій Reels» на матеріалі" });
  const j = await getJobByKey("reel", req.params.postId);
  if (j?.status === "running") return { ok: true, status: "running" };
  await startReelJob(ws, req.params.postId, post.content, post.filename);
  return { ok: true, status: "running" };
});
app.get("/api/posts/:postId/reel-video", async (req: any, reply) => {
  if (!(await postOwned(req.params.postId, req.user.workspace_id))) return reply.code(404).send({ error: "пост не знайдено" });
  const j = await getJobByKey("reel", req.params.postId);
  if (j && j.status !== "idle") return jobView(j);
  // після рестарту (job=idle) або для іншої вкладки: готовий рілс лежить на пості
  const p = await one<{ reel_video: string | null }>(`select reel_video from post where id=$1`, [req.params.postId]);
  return p?.reel_video ? { status: "done", filename: p.reel_video } : { status: "none" };
});

// Публікація готового рілса: IG Reels / FB відео / YouTube Shorts / TikTok (чернетка).
// Фонова джоба (IG обробляє відео до ~3 хв): POST стартує, GET полить.
app.post("/api/posts/:postId/reel-publish", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const nets = (Array.isArray(req.body?.nets) ? req.body.nets : []).filter((n: any) => ["instagram", "facebook", "youtube", "tiktok"].includes(n));
  if (!nets.length) return reply.code(400).send({ error: "обери хоча б одну мережу" });
  const j = await getJobByKey("reel-pub", req.params.postId);
  if (j?.status === "running") return { ok: true, status: "running" };
  await startReelPublishJob(ws, req.params.postId, nets);
  return { ok: true, status: "running" };
});
app.get("/api/posts/:postId/reel-publish", async (req: any, reply) => {
  if (!(await postOwned(req.params.postId, req.user.workspace_id))) return reply.code(404).send({ error: "пост не знайдено" });
  const j = await getJobByKey("reel-pub", req.params.postId);
  const sent = await reelSentNetworks(req.params.postId);
  return j && j.status !== "idle" ? { ...jobView(j), sent } : { status: "none", sent };
});

// Стокові фото Pexels: 2-3 варіанти під тему поста → юзер обирає → кроп під формат + база для тексту
app.post("/api/posts/:postId/stock-photos", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ content: string }>(
    `select p.content from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where p.id=$1 and s.workspace_id=$2`, [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try { const photos = await stockPhotoOptions(ws, post.content, String(req.body?.aspect || "")); return { ok: true, photos }; }
  catch (e: any) { return reply.code(500).send({ error: e.message }); }
});
app.post("/api/posts/:postId/stock-photo", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const url = String(req.body?.url || "");
  if (!url) return reply.code(400).send({ error: "нема url фото" });
  try { const r = await attachStockPhoto(ws, req.params.postId, url, String(req.body?.aspect || "")); return { ok: true, filename: r.filename }; }
  catch (e: any) { return reply.code(500).send({ error: e.message }); }
});

// «Мультиплікатор», Продовження: 5 кутів розвитку теми поста → Банк ідей
app.post("/api/posts/:postId/develop", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ content: string }>(
    `select p.content from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where p.id=$1 and s.workspace_id=$2`,
    [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try {
    const ideas = await suggestDevelopment(ws, post.content || "");
    for (const it of ideas) await q(`insert into idea_bank(workspace_id, text, angle, origin) values($1,$2,$3,'ai')`, [ws, it.idea.slice(0, 500), it.angle.slice(0, 300) || "розвиток"]);
    return { ok: true, ideas };
  } catch (e: any) { return reply.code(500).send({ error: e.message }); }
});

// «Мультиплікатор», Нарізка: матеріал → серія постів одним кліком (тейки Розвідника → генерація)
app.post("/api/materials/:id/series", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const m = await one<{ id: string; transcript: string; origin: string }>(`select id, transcript, origin from source where id=$1 and workspace_id=$2`, [req.params.id, ws]);
  if (!m) return reply.code(404).send({ error: "матеріал не знайдено" });
  // два виклики моделі поспіль - за 60 с nginx не вкладаються: джоба, як і в решти довгих AI-дій
  // (раніше людина бачила «504: <html>…», робота тривала, а повтор давав другу серію)
  return { jobId: await startAiJob(ws, async () => {
    const takes = await extractIdeasFromText(ws, m.transcript, 6, undefined, ideaMode(m.origin));
    if (!takes.length) throw new Error("не вдалося витягнути тейки з матеріалу");
    const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [m.id]);
    // серія з АРКОМ: частини пов'язані і ведуть до пейофу, а не розсип постів на тему
    const n = takes.length;
    const count = await generatePostsOnePass(run!.id, n,
      takes.map((t, i) => t.idea + (t.angle ? ` Кут: ${t.angle}.` : "") + (t.hook ? ` Гачок: ${t.hook}` : "") +
        ` [Це частина ${i + 1} з ${n} звʼязаної серії: кожен пост самостійний, але наприкінці - місток-інтрига до наступної частини${i === n - 1 ? "; ЦЕ ФІНАЛ серії - пейофф: сильний висновок усього арка + головний CTA" : ""}.]`));
    return { ok: true, count };
  }) };
});

// «Магніт»: лід-магніти (генерація + збережений список)
app.post("/api/lead-magnets", async (req: any, reply) => {
  try { return { ok: true, magnets: await suggestLeadMagnets(req.user.workspace_id) }; }
  catch (e: any) { return reply.code(500).send({ error: e.message }); }
});
// «Магніт» крок 2: зібрати САМ магніт - готовий чекліст/гайд як чернетка в Студії
app.post("/api/lead-magnets/build", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const title = String(req.body?.title ?? "").trim();
  const what = String(req.body?.what ?? "").trim();
  if (!title) return reply.code(400).send({ error: "нема назви магніта" });
  try {
    const text = await buildLeadMagnet(ws, { title, what, keyword: String(req.body?.keyword ?? "") });
    const src = await one<{ id: string }>(`insert into source(workspace_id, origin, title, transcript) values($1,'idea',$2,$3) returning id`,
      [ws, `🧲 ${title}`.slice(0, 200), `Лід-магніт: ${title}. ${what}`.slice(0, 2000)]);
    const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src!.id]);
    const post = await one<{ id: string }>(`insert into post(run_id, stage, content, created_by) values($1,'final',$2,$3) returning id`, [run!.id, text, actorId()]);
    return { ok: true, postId: post!.id };
  } catch (e: any) { return reply.code(500).send({ error: e.message }); }
});
// «Магніт під ТЕМУ»: 🧲 на картці поста - магніти саме під цю тему (кеш не чіпає)
app.post("/api/posts/:postId/lead-magnet", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ content: string }>(
    `select p.content from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where p.id=$1 and s.workspace_id=$2`,
    [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try { return { ok: true, magnets: await suggestLeadMagnets(ws, post.content.slice(0, 800)) }; }
  catch (e: any) { return reply.code(500).send({ error: e.message }); }
});
app.get("/api/lead-magnets", async (req: any) => {
  const row = await one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key='lead_magnets'`, [req.user.workspace_id]);
  let magnets: any[] = []; try { magnets = JSON.parse(row?.content || "[]"); } catch { magnets = []; }
  return { magnets };
});

// «Коваль» (самонавчання голосу): правка юзера → постійне правило в tone_of_voice
// Бенчмарки ×N: медіана переглядів по мережі (норма) + множник кожного поста до неї
// ⚡ Екран «Сьогодні»: один виклик = стан дня (те саме, що ранковий дайджест бота, але живе в застосунку).
// Дешевий: лише БД-запити; коменти Threads фронт довантажує окремо (?countOnly=1).
app.get("/api/today", async (req: any) => {
  const ws = req.user.workspace_id;
  const tz = (await getSettingText(ws, "timezone")) || "Europe/Kyiv";
  const dayStr = (offset: number) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() - offset * 86400e3));
  const today = dayStr(0);
  const [slots, drafts, draftsCount, ideas, nextSlot, thConn, thDays, planCount, approvedCount, chanCount, failed, freshMat, pubYest, netToday] = await Promise.all([
    // що виходить/вийшло сьогодні (за таймзоною воркспейсу)
    q<any>(`select ss.id, ss.scheduled_at, ss.status, ss.result, coalesce(ss.channels, p.channels) as channels,
                   p.id as post_id, left(regexp_replace(p.content,'\\s+',' ','g'), 90) as title
              from schedule_slot ss join post p on p.id=ss.post_id
              join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
            where s.workspace_id=$1 and ss.scheduled_at is not null
              and to_char(ss.scheduled_at at time zone $2,'YYYY-MM-DD')=$3
            order by ss.scheduled_at`, [ws, tz, today]),
    // топ-3 чернетки на затвердження (найсвіжіші, ще не затверджені й не опубліковані)
    q<any>(`select p.id, left(regexp_replace(p.content,'\\s+',' ','g'), 120) as title, p.rubric
              from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
            where s.workspace_id=$1 and p.stage='final' and coalesce(p.review,'')not in('approved','archived')
              and not exists (select 1 from threads_publish tp where tp.post_id=p.id and tp.status='sent')
              and not exists (select 1 from telegram_publish tg2 where tg2.post_id=p.id and tg2.status='sent')
              and not exists (select 1 from meta_publish mp where mp.post_id=p.id and mp.status='sent')
            order by p.created_at desc limit 3`, [ws]),
    one<{ n: number }>(`select count(*)::int n from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
            where s.workspace_id=$1 and p.stage='final' and coalesce(p.review,'') not in ('approved','archived')`, [ws]),
    one<{ n: number }>(`select count(*)::int n from idea_bank where workspace_id=$1 and status='new'`, [ws]),
    one<{ id: string; theme: string; slot_date: string }>(
      `select id, theme, slot_date::text from plan_slot where workspace_id=$1 and slot_date >= $2 and status in ('empty','matched') order by slot_date limit 1`, [ws, today]),
    one<{ n: number }>(`select count(*)::int n from threads_config where workspace_id=$1 and access_token is not null`, [ws]),
    q<{ d: string }>(`select distinct to_char(tp.created_at at time zone $2,'YYYY-MM-DD') as d
              from threads_publish tp join post p on p.id=tp.post_id
              join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
            where s.workspace_id=$1 and tp.status='sent' and tp.created_at > now() - interval '60 days'`, [ws, tz]),
    // швидкий старт: чи є план, чи затверджений хоч один пост, чи підключений хоч один канал
    one<{ n: number }>(`select count(*)::int n from plan_slot where workspace_id=$1`, [ws]),
    one<{ n: number }>(`select count(*)::int n from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
            where s.workspace_id=$1 and p.review='approved'`, [ws]),
    one<{ n: number }>(
      `select ((exists(select 1 from telegram_config where workspace_id=$1 and bot_token is not null and (channel_chat_id is not null or group_chat_id is not null)))::int
             + (exists(select 1 from threads_config  where workspace_id=$1 and access_token is not null))::int
             + (exists(select 1 from meta_config     where workspace_id=$1 and page_token   is not null))::int
             + (exists(select 1 from linkedin_config where workspace_id=$1 and access_token is not null))::int) as n`, [ws]),
    // ⚠ збої публікацій за 48г - інакше ховаються в тултіпах календаря і юзер їх не бачить
    q<any>(`select ss.id, ss.scheduled_at, left(coalesce(ss.result,''), 160) as result, p.id as post_id,
                   left(regexp_replace(p.content,'\\s+',' ','g'), 80) as title
              from schedule_slot ss join post p on p.id=ss.post_id
              join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
            where s.workspace_id=$1 and ss.status='failed' and ss.scheduled_at > now() - interval '48 hours'
            order by ss.scheduled_at desc limit 5`, [ws]),
    // 📥 нові матеріали з джерел за 24г (без тумбстоунів) + найкраща AI-оцінка
    one<{ n: number; top: number | null }>(
      `select count(*)::int n, max(ai_score) as top from source
        where workspace_id=$1 and archived=false and origin='rss' and created_at > now() - interval '24 hours'`, [ws]),
    // ✈️ скільки публікацій реально вийшло вчора (за таймзоною) - замикання циклу «зробив → вийшло»
    one<{ n: number }>(
      `select count(*)::int n from post_published u join post p on p.id=u.post_id join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
        where s.workspace_id=$1 and to_char(u.created_at at time zone $2,'YYYY-MM-DD')=$3`, [ws, tz, dayStr(1)]),
    // 📡 funnel/канали-віджет «Сьогодні»: скільки пішло СЬОГОДНІ по кожній мережі окремо
    q<{ net: string; n: number }>(
      `select u.net, count(*)::int n from post_published u join post p on p.id=u.post_id join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
        where s.workspace_id=$1 and to_char(u.created_at at time zone $2,'YYYY-MM-DD')=$3 group by u.net`, [ws, tz, today]),
  ]);
  // стрік Threads: поспіль днів із публікацією (сьогодні ще без поста - стрік живий від учора)
  const set = new Set(thDays.map((x) => x.d));
  let streak = 0;
  for (let i = set.has(today) ? 0 : 1; i < 60; i++) { if (set.has(dayStr(i))) streak++; else break; }
  const netTodayMap: Record<string, number> = {};
  for (const r of netToday) netTodayMap[r.net] = r.n;
  // ♻️ повтори хітів найближчих 3 днів - людина бачить їх за добу й може скасувати чи поправити
  const egOn = normEg(await getSetting<unknown>(ws, "evergreen", {})).on;
  const egNext = await q<{ id: string; of: string; at: string; title: string; ch: any }>(
    `select p.id, p.repeat_of as of, ss.scheduled_at as at, left(regexp_replace(p.content,'\\s+',' ','g'), 90) as title, coalesce(ss.channels, p.channels) as ch
       from schedule_slot ss join post p on p.id=ss.post_id join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
      where s.workspace_id=$1 and ss.status='planned' and p.repeat_of is not null and ss.scheduled_at < now() + interval '3 days'
      order by ss.scheduled_at limit 5`, [ws]);
  return {
    date: today,
    evergreen: { on: egOn, next: egNext.map((x) => ({ id: x.id, of: x.of, at: x.at, title: x.title, nets: enabledNets(x.ch) })) },
    slots, drafts, draftsTotal: draftsCount?.n || 0, ideas: ideas?.n || 0,
    nextSlot: nextSlot || null,
    threads: (thConn?.n || 0) > 0 ? { streak, postedToday: set.has(today) } : null,
    quickstart: { channels: chanCount?.n || 0, plan: planCount?.n || 0, approved: approvedCount?.n || 0 },
    failed, freshMaterials: { count: freshMat?.n || 0, top: freshMat?.top ?? null }, publishedYesterday: pubYest?.n || 0,
    netToday: netTodayMap,
    publishedToday: Object.values(netTodayMap).reduce((a, b) => a + b, 0),
  };
});

// укр. відмінок числівника: 1 чернетка / 2 чернетки / 5 чернеток
function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}
// 🦉 Помічник-провідник (сова Rozum): «твій наступний крок». Обчислює стан воркспейсу і повертає
// пріоритезований список порад - кожна з ціллю (куди летіти) і дією (кнопка). Фронт логує показ/клік.
app.get("/api/guide/next", async (req: any) => {
  const ws = req.user.workspace_id;
  const off = await one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key='guide_off'`, [ws]);
  if (off?.content === "1") return { off: true, tips: [] };
  // 👥 поради сови - про налаштування бренду (канали, стратегія, план); людині без «Повного доступу»
  // вони лише показували б кнопки, які їй не відкриються
  if (!can(req.user.role, "manage")) return { tips: [] };
  const S: Record<string, string> = {};
  for (const r of await q<{ key: string; content: string }>(`select key, content from settings_block where workspace_id=$1`, [ws])) S[r.key] = (r.content || "").trim();
  const [chan, plan, drafts, approvedUnsched, noImg, src, thConn, thToday, ideas] = await Promise.all([
    one<{ n: number }>(
      `select ((exists(select 1 from telegram_config where workspace_id=$1 and bot_token is not null and (channel_chat_id is not null or group_chat_id is not null)))::int
             + (exists(select 1 from threads_config where workspace_id=$1 and access_token is not null))::int
             + (exists(select 1 from meta_config where workspace_id=$1 and page_token is not null))::int
             + (exists(select 1 from linkedin_config where workspace_id=$1 and access_token is not null))::int) as n`, [ws]),
    one<{ n: number }>(`select count(*)::int n from plan_slot where workspace_id=$1`, [ws]),
    // чернетки на затвердження (не затверджені, не опубліковані)
    one<{ n: number }>(`select count(*)::int n from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
       where s.workspace_id=$1 and p.stage='final' and coalesce(p.review,'')not in('approved','archived')
         and not exists(select 1 from telegram_publish t where t.post_id=p.id and t.status='sent')
         and not exists(select 1 from threads_publish t where t.post_id=p.id and t.status='sent')
         and not exists(select 1 from meta_publish t where t.post_id=p.id and t.status='sent')`, [ws]),
    // затверджені, але ще не в календарі й не опубліковані
    one<{ n: number }>(`select count(*)::int n from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
       where s.workspace_id=$1 and p.review='approved'
         and not exists(select 1 from schedule_slot ss where ss.post_id=p.id and ss.status in('planned','posting','posted'))
         and not exists(select 1 from telegram_publish t where t.post_id=p.id and t.status='sent')`, [ws]),
    // затверджені без зображення
    one<{ n: number }>(`select count(*)::int n from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
       where s.workspace_id=$1 and p.review='approved' and p.media_id is null`, [ws]),
    one<{ n: number }>(`select count(*)::int n from source where workspace_id=$1 and archived=false`, [ws]),
    one<{ n: number }>(`select count(*)::int n from threads_config where workspace_id=$1 and access_token is not null`, [ws]),
    one<{ n: number }>(`select count(*)::int n from threads_publish tp join post p on p.id=tp.post_id join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
       where s.workspace_id=$1 and tp.status='sent' and tp.created_at > now() - interval '20 hours'`, [ws]),
    one<{ n: number }>(`select count(*)::int n from idea_bank where workspace_id=$1 and status='new'`, [ws]),
  ]);
  type Tip = { id: string; text: string; emote: string; target: string; action?: { label: string; view?: string; tab?: string; do?: string } };
  const tips: Tip[] = [];
  // порядок = реальний воркфлоу; беремо перші незакриті кроки
  if (!S.marketing_context) tips.push({ id: "brand", text: "Почнемо з бренду - розкажи, чим займаєшся і для кого. Це контекст для кожного поста.", emote: "point", target: '.navitem[data-view="brand"]', action: { label: "Заповнити бренд", view: "brand" } });
  if ((chan?.n || 0) === 0) tips.push({ id: "channel", text: "Підключи хоч один канал публікації - інакше постам нікуди виходити.", emote: "point", target: "#avatar", action: { label: "Підключити канал", view: "settings", tab: "channels" } });
  if (!S.pain_points && !S.brand_thesis && S.marketing_context) tips.push({ id: "pains", text: "Заповни болі клієнта - і AI перестане «писати не про те», а бере теми з реального болю.", emote: "think", target: '.navitem[data-view="brand"]', action: { label: "Додати болі", view: "strategy" } });
  if ((plan?.n || 0) === 0) tips.push({ id: "plan", text: "Згенеруй контент-план - я розкладу теми на тижні вперед за твоєю стратегією.", emote: "point", target: '.navitem[data-view="publish"]', action: { label: "Створити план", view: "publish", tab: "plan" } });
  if ((src?.n || 0) === 0 && (plan?.n || 0) > 0) tips.push({ id: "source", text: "Додай джерело контенту (тема новин, Telegram-канал чи просто думку) - буде з чого робити пости.", emote: "point", target: "#genPostsBtn", action: { label: "Додати матеріал", do: "addmaterial" } });
  if ((drafts?.n || 0) > 0) tips.push({ id: "approve", text: `У тебе ${drafts!.n} ${plural(drafts!.n, "чернетка", "чернетки", "чернеток")} на затвердження - переглянь і затверди, щоб пости вийшли вчасно.`, emote: "happy", target: '.navitem[data-view="create"]', action: { label: `Переглянути (${drafts!.n})`, view: "create", tab: "posts" } });
  if ((approvedUnsched?.n || 0) > 0) tips.push({ id: "schedule", text: `${approvedUnsched!.n} затверджених ${plural(approvedUnsched!.n, "пост", "пости", "постів")} ще не в календарі. Додай їх - і публікація піде автоматично.`, emote: "point", target: '.navitem[data-view="publish"]', action: { label: "У календар", view: "publish", tab: "cal" } });
  if ((noImg?.n || 0) > 0) tips.push({ id: "image", text: `${noImg!.n} затверджених ${plural(noImg!.n, "пост", "пости", "постів")} без зображення - з картинкою охоплення помітно більше.`, emote: "think", target: '.navitem[data-view="create"]', action: { label: "До постів", view: "create", tab: "posts" } });
  if ((thConn?.n || 0) > 0 && (thToday?.n || 0) === 0) tips.push({ id: "takes", text: "Сьогодні ще нема поста в Threads. Зроблю 3 короткі тейки з Банку ідей - публікуєш у 1 тап.", emote: "point", target: '.navitem[data-view="create"]', action: { label: "3 тейки", do: "takes" } });
  if (!tips.length) tips.push({ id: "allgood", text: (ideas?.n || 0) > 0 ? `Все під контролем 🦉 У Банку ${ideas!.n} ${plural(ideas!.n, "ідея", "ідеї", "ідей")} - можу зробити з них пости.` : "Все під контролем 🦉 Гарна робота! Зазирни в Аналітику - подивись, що спрацювало.", emote: "sleep", target: '.navitem[data-view="today"]', action: (ideas?.n || 0) > 0 ? { label: "До ідей", view: "create", tab: "ideas" } : { label: "Аналітика", view: "analytics" } });
  return { off: false, tips: tips.slice(0, 4) };
});
app.post("/api/guide/log", async (req: any) => {
  const tip = String(req.body?.tip || "").slice(0, 60);
  const event = String(req.body?.event || "").slice(0, 20);
  if (tip && event) { try { await q(`insert into guide_log(workspace_id, tip, event) values($1,$2,$3)`, [req.user.workspace_id, tip, event]); } catch { /* лог не критичний */ } }
  if (event === "off") { try { await q(`insert into settings_block(workspace_id,key,content) values($1,'guide_off','1') on conflict (workspace_id,key) do update set content='1'`, [req.user.workspace_id]); } catch { /* ignore */ } }
  if (event === "on") { try { await q(`delete from settings_block where workspace_id=$1 and key='guide_off'`, [req.user.workspace_id]); } catch { /* ignore */ } }
  return { ok: true };
});

app.get("/api/analytics/benchmarks", async (req: any) => networkBenchmarks(req.user.workspace_id));

// 📈 Статистика постів: перегляди, взаємодії, розрізи «що працює», теплова карта часу, підписники.
// Сирі рядки - одним запитом (публікація × метрики мережі × ознаки поста), уся арифметика - у
// чистому analytics.ts. Беремо подвійний період: попередній потрібен для порівняння «до/після».
app.get("/api/analytics/posts", async (req: any) => {
  const days = [7, 30, 90, 180, 365].includes(Number(req.query?.days)) ? Number(req.query.days) : 90;
  // мережа або один акаунт мережі («threads:<id акаунта>», кілька акаунтів однієї мережі в бренді)
  const raw = String(req.query?.net ?? "");
  const net = ["all", "threads", "instagram", "facebook", "telegram", "linkedin", "youtube", "tiktok"].includes(raw)
    || /^(threads|instagram|facebook):[A-Za-z0-9_.:@-]{1,80}$/.test(raw) ? raw : "all";
  const ws = req.user.workspace_id;
  const [a, bt, auto] = await Promise.all([analyticsFor(ws, days, net), bestTimesFor(ws), bestTimeAuto(ws)]);
  // ⏰ найкращий час - завжди за пів року, незалежно від фільтра періоду (за 30 днів даних замало)
  return { ...a, best: bt.items, bestAuto: auto };
});

// ⏰ Найкращий час з власних даних: що саме ставить календар (Ритм каналів, композер).
// ?fresh=1 - перерахувати зараз, а не з 10-хв памʼяті.
app.get("/api/best-times", async (req: any) => {
  const ws = req.user.workspace_id;
  const [bt, auto, mains] = await Promise.all([bestTimesFor(ws, String(req.query?.fresh || "") === "1"), bestTimeAuto(ws), mainAccountIds(ws)]);
  // mains - щоб композер і «Ритм каналів» брали час так само, як календар: пост без вибору акаунта йде основним
  return { auto, tz: bt.tz, items: bt.items, mains };
});

// 🔗 Короткі посилання з UTM і лічильником + сторінка «посилання в біо» (links.ts). Перехід і сторінка -
// публічні (аудиторія в мережах не має ні входу, ні PIN); рахуємо лише людей: GET і не бот-прев'юшник.
const notFoundPage = (t: string) => `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${t}</title></head><body style="font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;color:#555"><div style="text-align:center"><p>${t}</p><p><a href="/">Holos</a></p></div></body></html>`;
app.get("/s/:code", async (req: any, reply) => {
  const url = await resolveShort(String(req.params.code || ""));
  if (!url) return reply.code(404).type("text/html").send(notFoundPage("Такого посилання нема"));
  if (req.method === "GET" && !isBot(req.headers["user-agent"])) await countClick(req.params.code).catch(() => { /* лічильник не важливіший за перехід */ });
  reply.header("cache-control", "no-store").header("x-robots-tag", "noindex");
  return reply.redirect(url, 302);
});
app.get("/@:slug", async (req: any, reply) => {
  const html = await renderBio(String(req.params.slug || ""), req.method === "GET" && !isBot(req.headers["user-agent"]));
  if (!html) return reply.code(404).type("text/html").send(notFoundPage("Такої сторінки нема"));
  reply.header("cache-control", "no-cache");
  return reply.type("text/html").send(html);
});
app.get("/api/links", async (req: any) => {
  const ws = req.user.workspace_id;
  const [settings, bio, stats] = await Promise.all([linkSettings(ws), bioOf(ws), linkStats(ws, Number(req.query?.days) || 30)]);
  return { settings, bio, stats };
});
app.put("/api/links/settings", async (req: any) => ({ ok: true, settings: await saveLinkSettings(req.user.workspace_id, req.body || {}) }));
app.put("/api/links/bio", async (req: any, reply) => {
  const r = await saveBio(req.user.workspace_id, req.body || {});
  return r.ok ? r : reply.code(400).send({ error: r.error });
});
app.post("/api/links/shorten", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const code = await shortFor(ws, String(req.body?.url || ""), { kind: "manual", title: req.body?.title || null,
    utm: (await linkSettings(ws)).utm ? { utm_source: String(req.body?.source || "holos").slice(0, 40), utm_medium: "social", utm_campaign: "holos" } : null });
  if (!code) return reply.code(400).send({ error: "Потрібна повна адреса з https://" });
  return { ok: true, code, short: shortUrl(code) };
});

// ♻️ Вічнозелена черга: бібліотека хітів, налаштування, найближчі повтори (evergreen.ts)
app.get("/api/evergreen", async (req: any) => evergreenView(req.user.workspace_id));
app.put("/api/evergreen/settings", async (req: any) => {
  const ws = req.user.workspace_id;
  const b = req.body || {};
  const patch: Record<string, unknown> = {};
  for (const k of ["on", "perWeek", "gapWeeks", "maxRepeats", "fresh", "autoAdd", "minMult"]) if (b[k] !== undefined) patch[k] = b[k];
  const settings = await saveEgSettings(ws, patch as any);
  // увімкнули - перший прохід одразу (у фоні: він може кликати модель; ?wait=1 - дочекатись)
  if (settings.on) { const run = evergreenRunFor(ws); if (String(req.query?.wait || "") === "1") await run; }
  return { ok: true, settings };
});
app.post("/api/evergreen/:postId", async (req: any, reply) => {
  const r = await addEvergreen(req.user.workspace_id, req.params.postId, "user");
  return r.ok ? r : reply.code(400).send({ error: r.error });
});
app.delete("/api/evergreen/:postId", async (req: any, reply) => {
  const ok = await removeEvergreen(req.user.workspace_id, req.params.postId);
  return ok ? { ok: true } : reply.code(404).send({ error: "цього поста нема у вічнозеленій черзі" });
});
app.post("/api/evergreen/:postId/force", async (req: any, reply) => {
  const ok = await forceEvergreen(req.user.workspace_id, req.params.postId);
  return ok ? { ok: true } : reply.code(404).send({ error: "цього поста нема у вічнозеленій черзі" });
});
// «Поставити повтор зараз»: найближчий добрий час (щонайменше за годину), без тижневого ліміту й паузи
app.post("/api/evergreen/:postId/repeat", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const add = await addEvergreen(ws, req.params.postId, "user");
  if (!add.ok) return reply.code(400).send({ error: add.error });
  const r = await makeRepeat(ws, add.postId, { manual: true, leadH: 1 });
  if (!r.ok) {
    if (r.off) await q(`update evergreen_item set status='off', note=$2 where post_id=$1`, [add.postId, r.why]);
    return reply.code(409).send({ error: r.why });
  }
  return r;
});

// «Оновити статистику зараз»: воркер ходить по метрики раз на 6 год, а людина, що щойно
// опублікувала пост, хоче бачити цифри сьогодні. Раз на 10 хвилин на кабінет - щоб не впертись у
// ліміти Graph API кнопкою.
const metricsRefreshAt = new Map<string, number>();
app.post("/api/analytics/refresh", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const last = metricsRefreshAt.get(ws) || 0;
  if (Date.now() - last < 10 * 60e3) {
    const running = await getJobByKey("metrics", ws);
    if (running?.status === "running") return { jobId: running.id };
    return reply.code(429).send({ error: `Статистику щойно оновлено - наступне оновлення за ${Math.ceil((10 * 60e3 - (Date.now() - last)) / 60e3)} хв.` });
  }
  metricsRefreshAt.set(ws, Date.now());
  const j = await startJob("metrics", ws, ws, () => collectWorkspace(ws, 1));
  return { jobId: j.id };
});

// 🧵 Розширена аналітика Threads: профіль за 7 днів (з дельтами до попередніх 7), підписники,
// таблиця останніх постів, інтервал постингу, стрік, демографія (якщо API віддає).
// Живі виклики Graph API → кеш 15 хв у settings_block (щоб не молотити API кожним відкриттям).
app.get("/api/analytics/threads", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const cfg = await one<{ access_token: string | null; threads_user_id: string | null; username: string | null }>(
    `select access_token, threads_user_id, username from threads_config where workspace_id=$1`, [ws]);
  if (!cfg?.access_token || !cfg.threads_user_id) return reply.code(400).send({ error: "Threads не підключено" });
  const cached = await one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key='threads_an_cache'`, [ws]);
  try { const c = JSON.parse(cached?.content || "{}"); if (c.ts && Date.now() - c.ts < 15 * 60e3 && c.data) return c.data; } catch { /* битий кеш - оновимо */ }
  const nowSec = Math.floor(Date.now() / 1000), week = 7 * 86400;
  const METRICS = ["views", "likes", "replies", "reposts", "quotes"];
  const data: any = { username: cfg.username || null, period: 7 };
  try { data.now = await threads.userInsights(cfg.access_token, cfg.threads_user_id, METRICS, nowSec - week, nowSec); } catch (e: any) { data.now = null; data.insightsError = String(e.message).slice(0, 200); }
  try { data.prev = data.now ? await threads.userInsights(cfg.access_token, cfg.threads_user_id, METRICS, nowSec - 2 * week, nowSec - week) : null; } catch { data.prev = null; }
  try { data.followers = (await threads.userInsights(cfg.access_token, cfg.threads_user_id, ["followers_count"])).followers_count ?? null; } catch { data.followers = null; }
  // демографія - best effort (потрібен threads_manage_insights і ≥100 підписників)
  data.demographics = {};
  for (const b of ["gender", "age", "country"] as const) {
    try { data.demographics[b] = await threads.followerDemographics(cfg.access_token, cfg.threads_user_id, b); } catch { /* без пермішена/замало підписників */ }
  }
  // останні пости з метриками (post_metric оновлює воркер кожні 6 год)
  data.posts = await q<any>(
    `select tp.post_id, tp.created_at, left(regexp_replace(p.content, '\\s+', ' ', 'g'), 90) as title,
            coalesce(pm.views,0) views, coalesce(pm.likes,0) likes, coalesce(pm.replies,0) replies,
            coalesce(pm.reposts,0) reposts, coalesce(pm.quotes,0) quotes
       from threads_publish tp join post p on p.id=tp.post_id
       join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
       left join post_metric pm on pm.post_id=tp.post_id and pm.network='threads' and pm.account=coalesce(tp.account_id,'')
     where s.workspace_id=$1 and tp.status='sent'
     order by tp.created_at desc limit 10`, [ws]);
  // інтервал постингу за 7 днів + к-сть постів
  const pubs = await q<{ created_at: string }>(
    `select tp.created_at from threads_publish tp join post p on p.id=tp.post_id
       join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where s.workspace_id=$1 and tp.status='sent' and tp.created_at > now() - interval '7 days'
     order by tp.created_at`, [ws]);
  data.postsCount = pubs.length;
  data.intervalH = pubs.length > 1
    ? Math.round((new Date(pubs[pubs.length - 1].created_at).getTime() - new Date(pubs[0].created_at).getTime()) / (pubs.length - 1) / 3600e3 * 10) / 10
    : null;
  // стрік: поспіль днів із ≥1 публікацією (за таймзоною воркспейсу), рахуючи від сьогодні/вчора
  const tzRow = await one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key='timezone'`, [ws]);
  const tz = tzRow?.content || "Europe/Kyiv";
  const days = await q<{ d: string }>(
    `select distinct to_char(tp.created_at at time zone $2, 'YYYY-MM-DD') as d
       from threads_publish tp join post p on p.id=tp.post_id
       join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where s.workspace_id=$1 and tp.status='sent' and tp.created_at > now() - interval '60 days'
     order by d desc`, [ws, tz]);
  const set = new Set(days.map((x) => x.d));
  const dayStr = (offset: number) => {
    const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
    return f.format(new Date(Date.now() - offset * 86400e3));
  };
  let streak = 0, start = set.has(dayStr(0)) ? 0 : 1; // сьогодні ще без поста - стрік живий від учора
  for (let i = start; i < 60; i++) { if (set.has(dayStr(i))) streak++; else break; }
  data.streak = streak;
  data.postedToday = set.has(dayStr(0));
  await q(`insert into settings_block(workspace_id, key, content) values($1,'threads_an_cache',$2)
           on conflict (workspace_id,key) do update set content=excluded.content, updated_at=now()`,
    [ws, JSON.stringify({ ts: Date.now(), data })]);
  return data;
});

// «Що спрацювало»: розбір топ-постів (×N ≥ 1.2) → повторювані патерни + готове правило голосу
app.post("/api/analytics/top-patterns", async (req: any, reply) => {
  try { return { ok: true, ...(await topPatterns(req.user.workspace_id)) }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

app.post("/api/voice-rules", async (req: any, reply) => {
  const rule = String(req.body?.rule ?? "").trim().slice(0, 200);
  if (!rule) return reply.code(400).send({ error: "порожнє правило" });
  const cur = await one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key='tone_of_voice'`, [req.user.workspace_id]);
  const content = (cur?.content || "").trim();
  if (content.length > 4000) return reply.code(400).send({ error: "Голос бренду вже завеликий - почисти його в Базі бренду, тоді додам нове правило" });
  const next = content ? `${content}\n- ${rule}` : `Правила голосу:\n- ${rule}`;
  await q(`insert into settings_block(workspace_id, key, content) values($1,'tone_of_voice',$2)
           on conflict (workspace_id,key) do update set content=excluded.content, updated_at=now()`, [req.user.workspace_id, next]);
  return { ok: true };
});

// «Хук-майстер»: 3 варіанти відкриття з кульмінації (точкова заміна першого рядка)
app.post("/api/posts/:postId/hooks", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ content: string }>(
    `select p.content from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where p.id=$1 and s.workspace_id=$2`,
    [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try { return { ok: true, ...(await suggestHooks(ws, String(req.body?.text || post.content || ""))) }; }
  catch (e: any) { return reply.code(500).send({ error: e.message }); }
});

// «Архітектор»: заголовок на картинку за принципом непересічення (не дублює текст поста)
app.post("/api/posts/:postId/headline", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ content: string }>(
    `select p.content from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where p.id=$1 and s.workspace_id=$2`,
    [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try { return { ok: true, headline: await suggestHeadline(ws, post.content || "") }; }
  catch (e: any) { return reply.code(500).send({ error: e.message }); }
});

// «Директор»: вердикт чи веде пост до головної цілі (дешева модель, on-demand)
app.post("/api/posts/:postId/director", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ content: string }>(
    `select p.content from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where p.id=$1 and s.workspace_id=$2`,
    [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try { return { ok: true, ...(await directorVerdict(ws, String(req.body?.text || post.content || ""))) }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

// «Антидетектор»: аудит AI-слідів без правки (діагностика)
app.post("/api/posts/:postId/ai-audit", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ content: string }>(
    `select p.content from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where p.id=$1 and s.workspace_id=$2`,
    [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try { return { ok: true, findings: await aiAudit(ws, String(req.body?.text || post.content || "")) }; }
  catch (e: any) { return reply.code(500).send({ error: e.message }); }
});

// «Сторителлінг-редактор»: оцінка поста як історії (12 прийомів) + до 5 правок «Було→Пропоную→Чому»
app.post("/api/posts/:postId/storytelling", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const post = await one<{ content: string }>(
    `select p.content from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where p.id=$1 and s.workspace_id=$2`,
    [req.params.postId, ws]);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try { return { ok: true, ...(await storytellingVerdict(ws, String(req.body?.text || post.content || ""))) }; }
  catch (e: any) { return reply.code(500).send({ error: e.message }); }
});

// ===================== GOOGLE DRIVE =====================
const GDRIVE_REDIRECT = `${env.appBaseUrl}/api/integrations/gdrive/callback`;

app.get("/api/integrations/gdrive", async (req: any) => {
  const c = await one<{ email: string | null; refresh_token: string | null }>(`select email, refresh_token from gdrive_config where workspace_id=$1`, [req.user.workspace_id]);
  return { configured: !!env.google.clientId, connected: !!(c && c.refresh_token), email: c?.email ?? "" };
});

app.get("/api/integrations/gdrive/connect", async (req: any, reply) => {
  if (!env.google.clientId) return reply.code(400).send({ error: "GOOGLE_CLIENT_ID не заданий на сервері" });
  const state = auth.newToken();
  reply.setCookie("gdrive_state", state, stateCookie);
  return reply.redirect(gdrive.authUrl(env.google.clientId, GDRIVE_REDIRECT, state));
});

app.get("/api/integrations/gdrive/callback", async (req: any, reply) => {
  const code = String(req.query?.code ?? ""); const state = String(req.query?.state ?? "");
  const oerr = String(req.query?.error ?? "");
  if (oerr) { await logEvent("error", "gdrive", `Google відмовив: ${oerr}`, null, req.user?.id); return reply.redirect("/app?gdrive=error"); }
  if (!code || !state || state !== req.cookies?.gdrive_state) return reply.redirect("/app?gdrive=error");
  reply.clearCookie("gdrive_state", { path: "/" });
  try {
    const t = await gdrive.exchangeCode(env.google.clientId, env.google.clientSecret, GDRIVE_REDIRECT, code);
    const email = await gdrive.getEmail(t.access_token).catch(() => "");
    const exp = new Date(Date.now() + (t.expires_in || 3600) * 1000).toISOString();
    await q(`insert into gdrive_config(workspace_id, access_token, refresh_token, token_expires_at, email, updated_at)
             values($1,$2,$3,$4,$5,now())
             on conflict (workspace_id) do update set access_token=excluded.access_token,
               refresh_token=coalesce(excluded.refresh_token, gdrive_config.refresh_token),
               token_expires_at=excluded.token_expires_at, email=excluded.email, updated_at=now()`,
      [req.user.workspace_id, t.access_token, t.refresh_token ?? null, exp, email]);
    await logEvent("info", "gdrive", `підключено ${email}`, null, req.user.id);
    return reply.redirect("/app?gdrive=ok");
  } catch (e: any) {
    await logEvent("error", "gdrive", "OAuth callback: " + e.message, null, req.user?.id);
    return reply.redirect("/app?gdrive=error");
  }
});

app.post("/api/integrations/gdrive/disconnect", async (req: any) => {
  await q(`delete from gdrive_config where workspace_id=$1`, [req.user.workspace_id]);
  return { ok: true };
});

// токен + ключі для Google Picker (фронт відкриває нативний вибір папки)
app.get("/api/integrations/gdrive/picker-token", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const c = await one<{ refresh_token: string | null }>(`select refresh_token from gdrive_config where workspace_id=$1`, [ws]);
  if (!c?.refresh_token) return reply.code(400).send({ error: "Спершу підключіть Google Drive" });
  if (!env.google.apiKey) return reply.code(400).send({ error: "GOOGLE_API_KEY не заданий на сервері" });
  try {
    const t = await gdrive.refresh(env.google.clientId, env.google.clientSecret, c.refresh_token);
    await q(`update gdrive_config set access_token=$2, token_expires_at=$3, updated_at=now() where workspace_id=$1`,
      [ws, t.access_token, new Date(Date.now() + (t.expires_in || 3600) * 1000).toISOString()]);
    return { token: t.access_token, apiKey: env.google.apiKey, appId: env.google.clientId.split("-")[0] || "" };
  } catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

app.get("/api/sources/gdrive", async (req: any) =>
  q(`select id, folder_id, name, active, last_pulled_at, last_error from gdrive_folder where workspace_id=$1 order by created_at desc`, [req.user.workspace_id]));

app.post("/api/sources/gdrive", async (req: any, reply) => {
  const folderId = String(req.body?.folderId ?? "").trim();
  if (!folderId) return reply.code(400).send({ error: "Оберіть папку через Google Picker" });
  const dup = await one<{ id: string }>(`select id from gdrive_folder where workspace_id=$1 and folder_id=$2`, [req.user.workspace_id, folderId]);
  if (dup) return { ok: true, id: dup.id, duplicate: true };
  const r = await one<{ id: string }>(`insert into gdrive_folder(workspace_id, folder_id, name) values($1,$2,$3) returning id`,
    [req.user.workspace_id, folderId, String(req.body?.name ?? "").slice(0, 120) || null]);
  return { ok: true, id: r!.id };
});

app.put("/api/sources/gdrive/:id", async (req: any, reply) => {
  const owned = await one(`select id from gdrive_folder where id=$1 and workspace_id=$2`, [req.params.id, req.user.workspace_id]);
  if (!owned) return reply.code(404).send({ error: "папку не знайдено" });
  const active = typeof req.body?.active === "boolean" ? req.body.active : null;
  await q(`update gdrive_folder set active=coalesce($2,active) where id=$1`, [req.params.id, active]);
  return { ok: true };
});

app.delete("/api/sources/gdrive/:id", async (req: any, reply) => {
  const owned = await one(`select id from gdrive_folder where id=$1 and workspace_id=$2`, [req.params.id, req.user.workspace_id]);
  if (!owned) return reply.code(404).send({ error: "папку не знайдено" });
  await q(`delete from gdrive_folder where id=$1`, [req.params.id]);
  return { ok: true };
});

app.post("/api/sources/gdrive/:id/pull", async (req: any, reply) => {
  try { return { ok: true, created: await pullGdriveFolder(req.params.id, req.user.workspace_id) }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

app.get("/api/runs/:id", async (req: any, reply) => {
  const { id } = req.params;
  if (!(await runOwned(id, req.user.workspace_id))) return reply.code(404).send({ error: "run не знайдено" });
  const run = await one(`select * from pipeline_run where id=$1`, [id]);
  const [steps, ideas, posts, plan, published, schedule] = await Promise.all([
    q(`select step_key,status,model,prompt_version,output,error,updated_at from step_run where run_id=$1`, [id]),
    q(`select id,idx,idea,angle,selected from idea where run_id=$1 order by idx`, [id]),
    q(`select p.id,p.stage,p.channel_type,p.content,p.review,p.media_id,p.channels, ma.filename as media_filename
       from post p left join media_asset ma on ma.id=p.media_id where p.run_id=$1 order by p.created_at`, [id]),
    q(`select pi.*, p.content as post_content from plan_item pi
        join content_plan cp on cp.id=pi.plan_id
        left join post p on p.id=pi.post_id
        where cp.run_id=$1`, [id]),
    q(`select tp.post_id, tp.target, tp.status, tp.message_id from telegram_publish tp
        join post p on p.id=tp.post_id where p.run_id=$1 and tp.status='sent'`, [id]),
    q(`select ss.id, ss.plan_item_id, ss.scheduled_at, ss.status from schedule_slot ss
        join plan_item pi on pi.id=ss.plan_item_id join content_plan cp on cp.id=pi.plan_id
        where cp.run_id=$1`, [id]),
  ]);
  const source = await one(`select s.title, left(s.transcript,280) as snippet, length(s.transcript) as len
                            from source s join pipeline_run r on r.source_id=s.id where r.id=$1`, [id]);
  return { run, source, steps, ideas, posts, plan, published, schedule };
});

app.post("/api/runs/:id/steps/:step/run", async (req: any, reply) => {
  const { id, step } = req.params;
  if (!STEP_ORDER.includes(step)) return reply.code(400).send({ error: "невідомий крок" });
  if (!(await runOwned(id, req.user.workspace_id))) return reply.code(404).send({ error: "run не знайдено" });
  const opts = { count: req.body?.count, rubrics: req.body?.rubrics };
  try { await executeStep(id, step as StepKey, opts); return { ok: true }; }
  catch (e: any) { await logEvent("error", "pipeline", `крок ${step}: ${e.message}`, { runId: id }, req.user.id); return reply.code(500).send({ error: e.message }); }
});

app.post("/api/runs/:id/run-from/:step", async (req: any, reply) => {
  const { id, step } = req.params;
  const idx = STEP_ORDER.indexOf(step);
  if (idx < 0) return reply.code(400).send({ error: "невідомий крок" });
  if (!(await runOwned(id, req.user.workspace_id))) return reply.code(404).send({ error: "run не знайдено" });
  const opts = { count: req.body?.count, rubrics: req.body?.rubrics };
  try {
    for (const s of STEP_ORDER.slice(idx)) {
      if (cancelRun.has(id)) { cancelRun.delete(id); break; }
      await executeStep(id, s as StepKey, s === "extract_ideas" ? opts : undefined);
    }
    cancelRun.delete(id);
    return { ok: true };
  } catch (e: any) { cancelRun.delete(id); await logEvent("error", "pipeline", `run-from ${step}: ${e.message}`, { runId: id }, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// Автопілот: повний прогін кишки (чернетки лишаються на підтвердження - банк-pending)
app.post("/api/runs/:id/autopilot", async (req: any, reply) => {
  const id = req.params.id;
  if (!(await runOwned(id, req.user.workspace_id))) return reply.code(404).send({ error: "run не знайдено" });
  try {
    for (const s of STEP_ORDER) { if (cancelRun.has(id)) { cancelRun.delete(id); break; } await executeStep(id, s as StepKey); }
    cancelRun.delete(id);
    await logEvent("info", "autopilot", "повний прогін", { runId: id }, req.user.id); return { ok: true };
  } catch (e: any) { cancelRun.delete(id); await logEvent("error", "autopilot", e.message, { runId: id }, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// LITE: одна генерація N готових постів (замість 6-крокової кишки) - дешево
app.post("/api/runs/:id/generate-lite", async (req: any, reply) => {
  const id = req.params.id; const ws = req.user.workspace_id;
  if (!(await runOwned(id, ws))) return reply.code(404).send({ error: "run не знайдено" });
  const body = req.body || {}, userId = req.user.id;
  // Джоба: пости + зображення (онбординг) у 60 с nginx не вкладаються - раніше на 504 онбординг
  // показував порожню Студію з «Готово - ось твої перші пости».
  return { jobId: await startAiJob(ws, async () => {
    try {
      const t0 = (await one<{ t: string }>(`select now()::text as t`))!.t;
      const count = await generatePostsOnePass(id, Number(body.count) || 6, Array.isArray(body.ideas) ? body.ideas : undefined);
      let images = 0;
      if (body.images) {
        // лише щойно створені пости: прогін міг уже мати пости (генерація тепер додає, а не замінює)
        const posts = await q<{ id: string }>(`select id from post where run_id=$1 and stage='final' and created_at >= $2::timestamptz`, [id, t0]);
        // онбординг шле provider:'gemini' (Nano Banana) для вау-ефекту перших зображень; без ключа - дефолтний провайдер
        const provider = ["openai", "fal", "gemini", "cloudflare"].includes(body.provider) ? body.provider : undefined;
        const res = await Promise.allSettled(posts.map((p) => generateImageForPost(ws, p.id, provider ? { provider } : undefined)));
        images = res.filter((r) => r.status === "fulfilled").length;
      }
      return { ok: true, count, images };
    } catch (e: any) { await logEvent("error", "lite", e.message, { runId: id }, userId); throw e; }
  }) };
});

// згенерувати ідеї (дешево) для блоку «💡 Ідеї → пости» у Студії
app.post("/api/runs/:id/ideas", async (req: any, reply) => {
  const id = req.params.id;
  if (!(await runOwned(id, req.user.workspace_id))) return reply.code(404).send({ error: "run не знайдено" });
  try {
    await executeStep(id, "extract_ideas", { count: Number(req.body?.count) || 6, rubrics: Array.isArray(req.body?.rubrics) ? req.body.rubrics : undefined });
    const ideas = await q<{ idea: string; angle: string }>(`select idea, angle from idea where run_id=$1 order by idx`, [id]);
    return { ok: true, ideas };
  } catch (e: any) { await logEvent("error", "ideas", e.message, { runId: id }, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// згенерувати зображення для одного поста (кнопка «🎨 Зображення»)
app.post("/api/posts/:postId/image", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  try { const filename = await generateImageForPost(ws, req.params.postId, { headline: req.body?.headline, aspect: req.body?.aspect, provider: req.body?.provider, prompt: req.body?.prompt }); return { ok: true, filename }; }
  catch (e: any) { await logEvent("error", "image", e.message, null, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// «Антидетектор» 2.0: точкове виправлення AI-слідів (2 проходи; решта тексту не рухається). НЕ зберігає - UI сам PUT-ає.
app.post("/api/posts/:postId/deai-fix", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const text = String(req.body?.text ?? "");
  if (!text.trim()) return reply.code(400).send({ error: "порожній текст" });
  try { return { ok: true, ...(await deAiFix(ws, text)) }; }
  catch (e: any) { return reply.code(500).send({ error: e.message }); }
});

// перенакласти текст на вже згенероване БАЗОВЕ зображення (дешево, без нової генерації)
app.post("/api/posts/:postId/image-text", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  try { const filename = await overlayForPost(ws, req.params.postId, String(req.body?.headline ?? ""), req.body?.overlay !== false, { position: req.body?.position, font: req.body?.font, bg: req.body?.bg, align: req.body?.align, upper: req.body?.upper === true, accent: req.body?.accent, kicker: req.body?.kicker, subtitle: req.body?.subtitle, size: req.body?.size }); return { ok: true, filename }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

// провайдер зображень: статус (які ключі є) + вибір
app.get("/api/integrations/images", async (req: any) => {
  const ws = req.user.workspace_id;
  const [prov, ov] = await Promise.all([
    one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key='image_provider'`, [ws]),
    one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key='image_overlay'`, [ws]),
  ]);
  return { provider: prov?.content || "openai", overlay: (ov?.content ?? "1") !== "0", available: imageProviders() };
});
app.post("/api/integrations/images", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (req.body?.provider !== undefined) {
    const p = String(req.body.provider);
    if (!["openai", "fal", "gemini", "cloudflare"].includes(p)) return reply.code(400).send({ error: "невідомий провайдер" });
    await q(`insert into settings_block(workspace_id,key,content) values($1,'image_provider',$2)
             on conflict (workspace_id,key) do update set content=excluded.content, updated_at=now()`, [ws, p]);
  }
  if (req.body?.overlay !== undefined) {
    await q(`insert into settings_block(workspace_id,key,content) values($1,'image_overlay',$2)
             on conflict (workspace_id,key) do update set content=excluded.content, updated_at=now()`, [ws, req.body.overlay ? "1" : "0"]);
  }
  return { ok: true };
});

// 🎙 розшифровка голосу: кому віддати перевагу. Відкат на другого відбувається ЗАВЖДИ - голосове
// в щоденник неможливо «надиктувати ще раз», тож збій одного сервісу не має коштувати запису.
app.get("/api/integrations/stt", async (req: any) => {
  return { provider: await sttChoice(req.user.workspace_id), available: sttAvailable() };
});
app.post("/api/integrations/stt", async (req: any, reply) => {
  const p = String(req.body?.provider || "");
  if (!["auto", "deepgram", "whisper"].includes(p)) return reply.code(400).send({ error: "невідомий провайдер розшифровки" });
  await q(`insert into settings_block(workspace_id,key,content) values($1,'stt_provider',$2)
           on conflict (workspace_id,key) do update set content=excluded.content, updated_at=now()`, [req.user.workspace_id, p]);
  return { ok: true };
});

// перегляд спільного промту Lite-генерації (прозорість: що саме йде в модель)
app.get("/api/generate/prompt-preview", async (req: any) => {
  const n = Math.max(1, Math.min(12, Number(req.query?.count) || 6));
  return buildLitePrompt(req.user.workspace_id, n);
});

app.post("/api/runs/:id/cancel", async (req: any, reply) => {
  if (!(await runOwned(req.params.id, req.user.workspace_id))) return reply.code(404).send({ error: "run не знайдено" });
  cancelRun.add(req.params.id);
  return { ok: true };
});

app.post("/api/runs/:id/ideas/select", async (req: any, reply) => {
  if (!(await runOwned(req.params.id, req.user.workspace_id))) return reply.code(404).send({ error: "run не знайдено" });
  const { selectedIds } = req.body ?? {};
  await q(`update idea set selected = (id = any($2)) where run_id=$1`, [req.params.id, selectedIds ?? []]);
  return { ok: true };
});

app.post("/api/runs/:id/schedule", async (req: any, reply) => {
  const id = req.params.id;
  if (!(await runOwned(id, req.user.workspace_id))) return reply.code(404).send({ error: "run не знайдено" });
  const slots = req.body?.slots ?? [];
  // перезаписуємо лише ще не опубліковані слоти цього прогону
  await q(
    `delete from schedule_slot where status in ('planned','failed')
       and plan_item_id in (select pi.id from plan_item pi join content_plan cp on cp.id=pi.plan_id where cp.run_id=$1)`,
    [id]
  );
  let count = 0;
  for (const s of slots) {
    const owned = await one(
      `select 1 from plan_item pi join content_plan cp on cp.id=pi.plan_id where pi.id=$1 and cp.run_id=$2`,
      [s.planItemId, id]
    );
    if (!owned) continue; // IDOR-захист: plan_item має належати цьому прогону
    await q(`insert into schedule_slot(plan_item_id, scheduled_at, status) values($1,$2,'planned')`,
      [s.planItemId, s.scheduledAt ?? null]);
    count++;
  }
  return { ok: true, count };
});

// ===================== TELEGRAM =====================
async function tgConfig(ws: string) {
  return one<{
    bot_token: string | null; channel_chat_id: string | null; group_chat_id: string | null;
    channel_title: string | null; group_title: string | null;
  }>(
    `select bot_token, channel_chat_id, group_chat_id, channel_title, group_title
     from telegram_config where workspace_id=$1`, [ws]
  );
}

app.get("/api/integrations/telegram", async (req: any) => {
  const c = await tgConfig(req.user.workspace_id);
  return {
    hasToken: !!(c && c.bot_token),
    channelChatId: c?.channel_chat_id ?? "",
    groupChatId: c?.group_chat_id ?? "",
    channelTitle: c?.channel_title ?? "",
    groupTitle: c?.group_title ?? "",
    sharedBot: botEnabled(),
    bot: botUsername(),
    // чи працюють DM-фічі спільного бота на ЦЬОМУ інстансі і, якщо ні, чому (env - бета не забирає бота
    // з .env у прода; foreign - вебхук бота веде на інший сервіс; dead - Telegram не визнає токен)
    sharedDm: sharedBotDmWorks(),
    sharedWhy: sharedDmState().why,
    sharedHost: sharedDmState().host,
    // бренд і справді ходить через спільного бота (а не свого власного, живого): лише тоді мертві DM
    // спільного стосуються його - у бренді з власним ботом «Підключити наш бот» працює й на беті
    usesShared: !c?.bot_token || !looksLikeBotToken(c.bot_token) || sharedTokens().includes(c.bot_token),
    admin: env.adminEmails.includes(String(req.user.email).toLowerCase()),
    // канал підключено через попереднього спільного бота: він публікує далі, а в кабінеті - як перейти
    formerBot: c?.bot_token && isFormerShared(c.bot_token) ? await formerBotName(c.bot_token) : null,
    // 📣 усі канали й групи бренду: основні (канал, група) і додаткові - куди можна публікувати; posts -
    // скільки ще не опублікованих постів обрали саме цей чат (попередити перед «Прибрати»)
    chats: c?.bot_token ? await Promise.all((await telegramTargets(req.user.workspace_id)).targets.map(async (t) =>
      ({ ...t, posts: await postsUsingAccount(req.user.workspace_id, [{ net: "telegram", id: t.id }]) }))) : [],
  };
});

// 📣 Ще канал чи група Telegram у бренд (кілька каналів - запит Олега 28.09). Той самий бот, що й в
// основному, має бути там адміном: перевіряємо ДО збереження, інакше публікація падала б потім.
// @назва, t.me/назва або id (-100…). Першим каналом бренду він стає основним.
const tgChatRef = (raw: string): string | null => {
  const v = String(raw || "").trim().replace(/^https?:\/\/(www\.)?t(elegram)?\.me\//i, "").replace(/[/?#].*$/, "");
  if (/^-?\d{5,20}$/.test(v)) return v;
  const name = v.replace(/^@/, "");
  return /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(name) ? "@" + name : null;
};
app.post("/api/integrations/telegram/chats", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const c = await tgConfig(ws);
  if (!c?.bot_token) return reply.code(400).send({ error: "Спершу підключи Telegram (кнопка «Підключити наш бот» або власний бот нижче)" });
  const ref = tgChatRef(String(req.body?.chat ?? ""));
  if (!ref) return reply.code(400).send({ error: "Вкажи @назву каналу (як у посиланні t.me/назва) або його id (-100…)" });
  let info: { id: number; title?: string; username?: string; type?: string };
  try { info = await tg.getChat(c.bot_token, ref); }
  catch { return reply.code(400).send({ error: `Бот не бачить ${ref}: додай бота в канал адміністратором (з правом публікувати) і спробуй ще раз` }); }
  const id = String(info.id);
  try {
    const me = await tg.getMe(c.bot_token);
    const m = await tg.getChatMember(c.bot_token, id, me.id);
    if (!["administrator", "creator"].includes(m.status))
      return reply.code(400).send({ error: `Бот є в «${info.title || ref}», але не адмін. Зроби його адміністратором з правом публікувати й спробуй ще раз.` });
  } catch { /* приватні групи бувають без member - публікація скаже сама */ }
  const title = info.title || (info.username ? "@" + info.username : id);
  let result: "main" | "added" | "exists";
  if (!c.channel_chat_id && !c.group_chat_id) {
    await q(`update telegram_config set channel_chat_id=$2, channel_title=$3, channel_username=$4, updated_at=now() where workspace_id=$1`,
      [ws, id, info.title || null, info.username || ""]);
    result = "main";
  } else if (id === c.channel_chat_id || id === c.group_chat_id) result = "exists";
  else {
    const r = await one<{ fresh: boolean }>(
      `insert into telegram_chat(workspace_id, chat_id, title, username) values($1,$2,$3,$4)
       on conflict (workspace_id, chat_id) do update set title=excluded.title, username=excluded.username returning (xmax = 0) as fresh`,
      [ws, id, info.title || null, info.username || ""]);
    result = r?.fresh ? "added" : "exists";
  }
  await logEvent("info", "telegram", `канал ${result === "added" ? "додано" : result === "main" ? "підключено основним" : "уже в бренді"}: ${title}`, null, req.user.id);
  return { ok: true, result, chat: { id, name: title }, chats: (await telegramTargets(ws)).targets };
});

// Прибрати канал чи групу з бренду. Основний канал заміняє перший додатковий (як із Сторінками).
app.post("/api/integrations/telegram/chats/remove", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const id = String(req.body?.chatId ?? "").trim();
  if (!id) return reply.code(400).send({ error: "Не вказано канал" });
  const c = await tgConfig(ws);
  if (!c) return reply.code(404).send({ error: "Telegram не підключено" });
  const waiting = await postsUsingAccount(ws, [{ net: "telegram", id }]);
  let result: "extra" | "main" | "group" | "none";
  if (id === c.channel_chat_id) {
    const next = await one<{ chat_id: string; title: string | null; username: string | null }>(
      `select chat_id, title, username from telegram_chat where workspace_id=$1 order by added_at, chat_id limit 1`, [ws]);
    await q(`update telegram_config set channel_chat_id=$2, channel_title=$3, channel_username=$4, updated_at=now() where workspace_id=$1`,
      [ws, next?.chat_id ?? null, next?.title ?? null, next ? next.username ?? null : null]);
    if (next) await q(`delete from telegram_chat where workspace_id=$1 and chat_id=$2`, [ws, next.chat_id]);
    result = "main";
  } else if (id === c.group_chat_id) {
    await q(`update telegram_config set group_chat_id=null, group_title=null, updated_at=now() where workspace_id=$1`, [ws]);
    result = "group";
  } else {
    const d = await q(`delete from telegram_chat where workspace_id=$1 and chat_id=$2 returning chat_id`, [ws, id]);
    result = d.length ? "extra" : "none";
  }
  await logEvent("info", "telegram", `канал прибрано з бренду (${result})`, null, req.user.id);
  return { ok: true, result, posts: waiting, chats: (await telegramTargets(ws)).targets };
});

// спільний бот: видати deep-link для підключення каналу
app.post("/api/integrations/telegram/connect-link", async (req: any, reply) => {
  if (!botEnabled()) return reply.code(400).send({ error: "Спільний бот не налаштований на сервері" });
  // привʼязати СЕБЕ до бота може кожен учасник; додати бренду канал - лише «Повний доступ» і власник
  // (пересланий пост каналу перевіряє роль того, хто взяв посилання, ще раз - attachChannel)
  if (req.body?.add === true && !can(req.user.role, "manage")) return reply.code(403).send({ error: deniedText(req.user.role, "manage"), code: "role" });
  // імʼя бота - з самого посилання: воно веде в бота, що обслуговує кабінет (власний або спільний)
  // add: «＋ Додати канал» - переслана з каналу публікація ДОДАСТЬ його до бренду, а не замінить основний
  try { const link = await createConnectLink(req.user.workspace_id, req.user.id, req.body?.add === true ? "add" : "main"); return { link, bot: /t\.me\/([^?/]+)/.exec(link)?.[1] || botUsername() }; }
  // очікувані стани (бот тут не приймає повідомлень, не налаштований) - людська відмова, а не збій сервера
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

app.put("/api/integrations/telegram", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const token = String(req.body?.botToken ?? "").trim().replace(/^bot(?=\d)/i, "");
  // Токен власного бота перевіряємо ДО збереження: раніше в базу лягав будь-який рядок, і з ним
  // кабінет потім тихо падав щодня («Telegram: Not Found»), а сам рядок ставав ключем для підпису.
  if (token && token !== env.telegram.botToken) {
    if (!/^\d{5,15}:[A-Za-z0-9_-]{30,}$/.test(token))
      return reply.code(400).send({ error: "Це не схоже на токен бота. Він виглядає так: 123456789:AAH… - скопіюй його з @BotFather цілком." });
    try { await tg.getMe(token); }
    catch (e: any) { return reply.code(400).send({ error: "Telegram не прийняв цей токен: " + String(e.message).slice(0, 160) }); }
    // Власний бот = Holos забирає йому ВСІ апдейти (вебхук на себе). Бот, що вже працює деінде (напр.
    // відповідає людям через Telegram Business), від цього замовк би - тож не мовчки: свій бот без
    // перехоплення стоїть окремо, а чужий вебхук забираємо лише після «забрати все одно».
    if (await one(`select 1 from tg_relay where bot_id=$1`, [token.split(":")[0]]))
      return reply.code(400).send({ error: "Цей бот підключено як «свій бот без перехоплення» (Канали → Telegram → «📲 Сторіс у профілі»): Holos його вебхук не чіпає. Щоб зробити його власним ботом кабінету, спершу відʼєднай його там." });
    if (req.body?.force !== true) {
      const away = await foreignHookOf(token).catch(() => "");
      if (away) return reply.code(409).send({ conflict: true, host: away,
        error: `Цей бот уже працює на ${away}. Власним ботом Holos забирає йому всі повідомлення - там він замовкне. Якщо бот має працювати й далі (наприклад, відповідає людям через Telegram Business), підключи його як «свій бот без перехоплення»: Канали → Telegram → «📲 Сторіс у профілі».` });
    }
  }
  const channel = String(req.body?.channelChatId ?? "").trim() || null;
  const group = String(req.body?.groupChatId ?? "").trim() || null;
  await q(
    `insert into telegram_config(workspace_id, bot_token, channel_chat_id, group_chat_id, updated_at)
     values($1, nullif($2,''), $3, $4, now())
     on conflict (workspace_id) do update set
       bot_token = case when $2 <> '' then $2 else telegram_config.bot_token end,
       -- інший канал - інший @username: закешоване імʼя давало б посилання t.me/<старий канал>/<id>
       channel_username = case when telegram_config.channel_chat_id is distinct from excluded.channel_chat_id then null else telegram_config.channel_username end,
       channel_chat_id = excluded.channel_chat_id,
       group_chat_id = excluded.group_chat_id,
       updated_at = now()`,
    [ws, token, channel, group]
  );
  // ВЛАСНИЙ бот (токен відрізняється від спільного): реєструємо йому вебхук - тоді через нього
  // працює НЕ лише публікація, а всі DM-фічі (щоденник, дайджест, банк ідей, кнопки).
  if (token && token !== env.telegram.botToken) {
    try {
      const username = await registerOwnBotWebhook(token);
      await logEvent("info", "tgbot", `власний бот @${username} підключено (webhook + DM-фічі)`, null, req.user.id);
      return { ok: true, ownBot: username, dmReady: true };
    } catch (e: any) {
      await logEvent("warn", "tgbot", "власний бот: вебхук не зареєструвався: " + e.message, null, req.user.id);
      return { ok: true, warn: "Токен збережено, але вебхук не зареєструвався: " + String(e.message).slice(0, 150) + ". Публікація працюватиме, DM-фічі - ні." };
    }
  }
  return { ok: true };
});

app.post("/api/integrations/telegram/test", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const stored = await tgConfig(ws);
  const token = String(req.body?.botToken ?? "").trim() || stored?.bot_token || "";
  if (!token) return reply.code(400).send({ error: "Спершу введіть Bot Token" });
  let me: { id: number; username?: string; first_name?: string };
  try { me = await tg.getMe(token); }
  catch (e: any) { return reply.code(400).send({ error: "Невалідний токен: " + e.message }); }

  const checkChat = async (raw?: string | null) => {
    const id = String(raw ?? "").trim();
    if (!id) return null;
    try {
      const chat = await tg.getChat(token, id);
      let isAdmin = false;
      try {
        const m = await tg.getChatMember(token, id, me.id);
        isAdmin = m.status === "administrator" || m.status === "creator";
      } catch { /* приватні групи можуть не віддавати member */ }
      return { ok: true, id, title: chat.title || chat.username || id, type: chat.type, isAdmin };
    } catch (e: any) { return { ok: false, id, error: e.message }; }
  };
  const channel = await checkChat(req.body?.channelChatId ?? stored?.channel_chat_id);
  const group = await checkChat(req.body?.groupChatId ?? stored?.group_chat_id);

  if (channel?.ok || group?.ok) {
    await q(`update telegram_config set channel_title=$2, group_title=$3 where workspace_id=$1`,
      [ws, channel?.ok ? channel.title : null, group?.ok ? group.title : null]).catch(() => {});
  }
  return { bot: { id: me.id, username: me.username, name: me.first_name }, channel, group };
});


// ===================== THREADS (Meta) =====================
// Текст відмови з адреси колбека. Звичайна відмова Meta - error + error_description, а «URL Blocked»
// (адресу повернення не додано в застосунку) приходить як error_code + error_message: до 28.09 ми його
// не читали, колбек писав «без code», і кабінет казав людині «скасовано, натисни «Дозволити»».
function oauthErrText(qs: any): string {
  return String(qs?.error_description ?? qs?.error_message ?? qs?.error_reason ?? qs?.error ?? "");
}
const THREADS_REDIRECT = `${env.appBaseUrl}/api/integrations/threads/callback`;
// threads_read_replies: читати відповіді (коментарі) людей під власними постами - «💬 Коменти» (без нього
// GET /{media}/replies відмовляє; Олег додав його в «Access the Threads API» 30.09);
// threads_manage_replies: відповідати на них (вікно коментарів, реплай-коуч). Нові дозволи потрапляють
// у токен лише після повторного входу акаунта.
// ⚠️ App Review застосунку Threads ще НЕ пройдено (24.09 тестер отримав дослівно «requires the
// threads_basic permission... your user must be in the list of Threads testers»): поки підключитись
// може лише людина зі списку Threads Testers, а причину кабінет тепер пояснює сам (oauthwhy.ts).
const THREADS_SCOPES = ["threads_basic", "threads_content_publish", "threads_manage_insights", "threads_read_replies", "threads_manage_replies"];

// 👥 Акаунтів Threads у бренді може бути кілька (accounts.ts): основний + додаткові. Без userId -
// основний, як і раніше.
async function thValidToken(ws: string, userId?: string | null): Promise<{ token: string; userId: string } | null> {
  const t = await threadsToken(ws, userId);
  return t ? { token: t.token, userId: t.userId } : null;
}

app.get("/api/integrations/threads", async (req: any) => {
  const ws = req.user.workspace_id;
  const accs = await threadsAccounts(ws);
  const main = accs.find((a) => a.main);
  return {
    configured: !!env.threads.appId, hasToken: !!main, username: main?.username ?? "", expiresAt: main?.expiresAt ?? null,
    accounts: await Promise.all(accs.map(async (a) => ({ ...a, posts: await postsUsingAccount(ws, [{ net: "threads", id: a.userId }]) }))),
  };
});

app.get("/api/integrations/threads/connect", async (req: any, reply) => {
  if (!env.threads.appId) return reply.code(400).send({ error: "THREADS_APP_ID не заданий на сервері" });
  const state = auth.newToken();
  reply.setCookie("threads_state", state, stateCookie);
  // ?add=1 - ДОДАТИ ще один акаунт у бренд (основний не міняється); без нього - підключений акаунт
  // стає основним, як кнопка «Підключити» робила завжди
  if (String(req.query?.add ?? "") === "1") reply.setCookie("threads_add", "1", stateCookie); else reply.clearCookie("threads_add", { path: "/" });
  await logEvent("info", "threads", `connect redirect_uri=${THREADS_REDIRECT}${String(req.query?.add ?? "") === "1" ? " (+акаунт)" : ""}`, { scopes: THREADS_SCOPES }, req.user.id);
  return reply.redirect(threads.authUrl(env.threads.appId, THREADS_REDIRECT, state, THREADS_SCOPES));
});

app.get("/api/integrations/threads/callback", async (req: any, reply) => {
  const code = String(req.query?.code ?? ""); const state = String(req.query?.state ?? "");
  const oerr = oauthErrText(req.query);
  // причина їде в кабінет кодом (?why=), інакше людина бачить «не вдалося» без жодного пояснення
  if (oerr) { await logEvent("error", "threads", `Threads відмовив: ${oerr}`, { error: req.query?.error, code: req.query?.error_code }, req.user.id); return reply.redirect("/app?threads=error" + oauthFailQuery(oauthWhy(oerr, "provider"))); }
  if (!code) { await logEvent("error", "threads", "callback без code", { keys: Object.keys(req.query || {}) }, req.user.id); return reply.redirect("/app?threads=error" + oauthFailQuery(oauthWhy("", "provider"))); }
  if (!state || state !== req.cookies?.threads_state) { await logEvent("error", "threads", `state mismatch - cookie ${req.cookies?.threads_state ? "є але != state" : "ВІДСУТНІЙ"}`, null, req.user.id); return reply.redirect("/app?threads=error&why=session"); }
  const addMode = req.cookies?.threads_add === "1";
  reply.clearCookie("threads_state", { path: "/" }); reply.clearCookie("threads_add", { path: "/" });
  try {
    const short = await threads.exchangeCode(env.threads.appId, env.threads.appSecret, THREADS_REDIRECT, code);
    const long = await threads.exchangeLongLived(env.threads.appSecret, short.access_token);
    const me = await threads.getMe(long.access_token).catch(() => ({ id: short.user_id, username: "" }));
    const exp = new Date(Date.now() + long.expires_in * 1000).toISOString();
    const userId = String(me.id || short.user_id);
    const how = await saveThreadsLogin(req.user.workspace_id, { userId, username: me.username ?? "", token: long.access_token, expiresAt: exp }, addMode ? "add" : "main");
    const HOW: Record<string, string> = { new: "", refreshed: " (оновлено доступ)", added: " (додатковий акаунт)", main: " (тепер основний)" };
    await logEvent("info", "threads", `підключено @${me.username || userId}${HOW[how] || ""}`, null, req.user.id);
    return reply.redirect(`/app?threads=ok&acc=${encodeURIComponent(me.username || "")}&how=${how}`);
  } catch (e: any) {
    await logEvent("error", "threads", "OAuth callback: " + e.message, null, req.user.id);
    return reply.redirect("/app?threads=error" + oauthFailQuery(oauthWhy(e.message)));
  }
});

app.post("/api/integrations/threads/disconnect", async (req: any) => {
  await q(`delete from threads_config where workspace_id=$1`, [req.user.workspace_id]);
  await q(`delete from threads_account where workspace_id=$1`, [req.user.workspace_id]);
  return { ok: true };
});

// 👥 основний / прибрати один акаунт Threads (кілька акаунтів у бренді)
app.post("/api/integrations/threads/accounts/main", async (req: any, reply) => {
  const ws = req.user.workspace_id, id = String(req.body?.userId ?? "");
  if (!(await setMainThreads(ws, id))) return reply.code(404).send({ error: "такого акаунта Threads у бренді нема" });
  await logEvent("info", "threads", `основний акаунт: ${(await threadsAccounts(ws)).find((a) => a.main)?.username || id}`, null, req.user.id);
  return { ok: true };
});
app.post("/api/integrations/threads/accounts/remove", async (req: any, reply) => {
  const ws = req.user.workspace_id, id = String(req.body?.userId ?? "");
  const acc = (await threadsAccounts(ws)).find((a) => a.userId === id);
  if (!acc) return reply.code(404).send({ error: "такого акаунта Threads у бренді нема" });
  const posts = await postsUsingAccount(ws, [{ net: "threads", id }]);
  const r = await removeThreadsAccount(ws, id);
  await logEvent("info", "threads", `прибрано @${acc.username || id}${r === "last" ? " (Threads відключено)" : ""}`, null, req.user.id);
  return { ok: true, result: r, posts };
});

// ===================== LINKEDIN (автопостинг, 5-та мережа) =====================
const LINKEDIN_REDIRECT = `${env.appBaseUrl}/api/integrations/linkedin/callback`;

app.get("/api/integrations/linkedin", async (req: any) => {
  const c = await one<{ display_name: string | null; token_expires_at: string | null }>(
    `select display_name, token_expires_at from linkedin_config where workspace_id=$1`, [req.user.workspace_id]);
  const expired = !!(c?.token_expires_at && new Date(c.token_expires_at).getTime() < Date.now());
  return { configured: !!env.linkedin.clientId, hasToken: !!c, name: c?.display_name ?? "", expiresAt: c?.token_expires_at ?? null, expired };
});

app.get("/api/integrations/linkedin/connect", async (req: any, reply) => {
  if (!env.linkedin.clientId) return reply.code(400).send({ error: "LINKEDIN_CLIENT_ID не заданий на сервері (чекаємо апрув застосунку LinkedIn)" });
  const state = auth.newToken();
  reply.setCookie("linkedin_state", state, stateCookie);
  await logEvent("info", "linkedin", `connect redirect_uri=${LINKEDIN_REDIRECT}`, null, req.user.id);
  return reply.redirect(linkedin.authUrl(env.linkedin.clientId, LINKEDIN_REDIRECT, state));
});

app.get("/api/integrations/linkedin/callback", async (req: any, reply) => {
  const code = String(req.query?.code ?? ""); const state = String(req.query?.state ?? "");
  const oerr = String(req.query?.error_description ?? req.query?.error ?? "");
  if (oerr) { await logEvent("error", "linkedin", `LinkedIn відмовив: ${oerr}`, { error: req.query?.error }, req.user.id); return reply.redirect("/app?linkedin=error"); }
  if (!code || !state || state !== req.cookies?.linkedin_state) { await logEvent("error", "linkedin", "callback: code/state некоректні", null, req.user.id); return reply.redirect("/app?linkedin=error"); }
  reply.clearCookie("linkedin_state", { path: "/" });
  try {
    const tok = await linkedin.exchangeCode(env.linkedin.clientId, env.linkedin.clientSecret, LINKEDIN_REDIRECT, code);
    const me = await linkedin.getMe(tok.access_token);
    const exp = new Date(Date.now() + (tok.expires_in || 60 * 86400) * 1000).toISOString();
    await q(`insert into linkedin_config(workspace_id, member_urn, display_name, access_token, token_expires_at, updated_at)
             values($1,$2,$3,$4,$5,now())
             on conflict (workspace_id) do update set member_urn=excluded.member_urn, display_name=excluded.display_name,
               access_token=excluded.access_token, token_expires_at=excluded.token_expires_at, updated_at=now()`,
      [req.user.workspace_id, `urn:li:person:${me.sub}`, me.name ?? "", tok.access_token, exp]);
    await logEvent("info", "linkedin", `підключено ${me.name || me.sub}`, null, req.user.id);
    return reply.redirect("/app?linkedin=ok");
  } catch (e: any) {
    await logEvent("error", "linkedin", "OAuth callback: " + e.message, null, req.user.id);
    return reply.redirect("/app?linkedin=error");
  }
});

app.post("/api/integrations/linkedin/disconnect", async (req: any) => {
  await q(`delete from linkedin_config where workspace_id=$1`, [req.user.workspace_id]);
  return { ok: true };
});

// ===================== YOUTUBE (відео й Shorts; той самий Google-застосунок, що й логін/Drive) =====================
const YOUTUBE_REDIRECT = `${env.appBaseUrl}/api/integrations/youtube/callback`;

app.get("/api/integrations/youtube", async (req: any) => {
  const c = await one<{ channel_title: string | null }>(`select channel_title from youtube_config where workspace_id=$1`, [req.user.workspace_id]);
  return { configured: !!env.google.clientId, hasToken: !!c, name: c?.channel_title ?? "" };
});

app.get("/api/integrations/youtube/connect", async (req: any, reply) => {
  if (!env.google.clientId) return reply.code(400).send({ error: "Підключення YouTube тимчасово недоступне" });
  const state = auth.newToken();
  reply.setCookie("youtube_state", state, stateCookie);
  return reply.redirect(youtube.authUrl(env.google.clientId, YOUTUBE_REDIRECT, state));
});

app.get("/api/integrations/youtube/callback", async (req: any, reply) => {
  const code = String(req.query?.code ?? ""); const state = String(req.query?.state ?? "");
  if (String(req.query?.error ?? "")) { await logEvent("error", "youtube", `Google відмовив: ${req.query.error}`, null, req.user.id); return reply.redirect("/app?youtube=error"); }
  if (!code || !state || state !== req.cookies?.youtube_state) return reply.redirect("/app?youtube=error");
  reply.clearCookie("youtube_state", { path: "/" });
  try {
    const tok = await youtube.exchangeCode(env.google.clientId, env.google.clientSecret, YOUTUBE_REDIRECT, code);
    // канал за токеном (Google сам дав обрати канал, якщо їх кілька); каналу нема - кажемо одразу, а не при першому відео
    let ch: { id: string; title: string };
    try { ch = await youtube.myChannel(tok.access_token); }
    catch (e: any) {
      if (e instanceof youtube.YouTubeError && e.reason === "youtubeSignupRequired") {
        await logEvent("warn", "youtube", "у акаунта Google нема каналу YouTube", null, req.user.id);
        return reply.redirect("/app?youtube=error&why=nochannel");
      }
      ch = { id: "", title: "YouTube" };
    }
    const exp = new Date(Date.now() + (tok.expires_in || 3600) * 1000).toISOString();
    await q(`insert into youtube_config(workspace_id, channel_title, channel_id, access_token, refresh_token, token_expires_at, updated_at)
             values($1,$2,nullif($3,''),$4,$5,$6,now())
             on conflict (workspace_id) do update set channel_title=excluded.channel_title, channel_id=excluded.channel_id, access_token=excluded.access_token,
               refresh_token=coalesce(excluded.refresh_token, youtube_config.refresh_token), token_expires_at=excluded.token_expires_at, updated_at=now()`,
      [req.user.workspace_id, ch.title, ch.id, tok.access_token, tok.refresh_token ?? null, exp]);
    const title = ch.title;
    await logEvent("info", "youtube", `підключено канал ${title}`, null, req.user.id);
    return reply.redirect("/app?youtube=ok");
  } catch (e: any) {
    await logEvent("error", "youtube", "OAuth callback: " + e.message, null, req.user.id);
    return reply.redirect("/app?youtube=error");
  }
});

app.post("/api/integrations/youtube/disconnect", async (req: any) => {
  await q(`delete from youtube_config where workspace_id=$1`, [req.user.workspace_id]);
  return { ok: true };
});

// ===================== TIKTOK (пряма публікація; до аудиту застосунку - чернетки в TikTok) =====================
const TIKTOK_REDIRECT = `${env.appBaseUrl}/api/integrations/tiktok/callback`;

app.get("/api/integrations/tiktok", async (req: any) => {
  const c = await one<{ display_name: string | null; username: string | null; scopes: string | null; avatar_url: string | null }>(
    `select display_name, username, scopes, avatar_url from tiktok_config where workspace_id=$1`, [req.user.workspace_id]);
  return {
    configured: !!(env.tiktok.clientKey && env.tiktok.clientSecret), hasToken: !!c, name: c?.display_name ?? "", username: c?.username ?? "",
    avatar: c?.avatar_url ?? "", direct: !!c && canDirect(c.scopes),
    // ключі sandbox TikTok починаються з «sb»: тоді підключитись можуть лише Target users застосунку,
    // а до перевірки TikTok відео виходять лише «Лише я» в приватний акаунт - кажемо це в картці
    sandbox: /^sb/i.test(env.tiktok.clientKey || ""),
    admin: env.adminEmails.includes(String(req.user.email || "").toLowerCase()),
  };
});

// «Хто публікує» для блоку TikTok у композері: нік, варіанти «Хто бачить», що вимкнув автор, найдовше відео.
// TikTok вимагає показати це перед публікацією; помилку (ліміт постів, доступ відкликано) - людською мовою.
app.get("/api/integrations/tiktok/creator", async (req: any) => {
  const ws = req.user.workspace_id;
  const c = await one<{ scopes: string | null }>(`select scopes from tiktok_config where workspace_id=$1`, [ws]);
  if (!c) return { ok: false, error: "TikTok не підключено" };
  if (!canDirect(c.scopes)) return { ok: true, direct: false };
  try { return { ok: true, direct: true, ...(await ttCreator(ws, req.query?.fresh === "1")) }; }
  catch (e: any) { return { ok: false, direct: true, error: e.message, code: e?.code || "" }; }
});

app.get("/api/integrations/tiktok/connect", async (req: any, reply) => {
  if (!env.tiktok.clientKey || !env.tiktok.clientSecret) return reply.code(400).send({ error: "Підключення TikTok тимчасово недоступне: адміністратор ще не вставив ключі застосунку TikTok" });
  const state = auth.newToken();
  reply.setCookie("tiktok_state", state, stateCookie);
  return reply.redirect(tiktok.authUrl(env.tiktok.clientKey, TIKTOK_REDIRECT, state, env.tiktok.scopes || tiktok.TT_SCOPES));
});

app.get("/api/integrations/tiktok/callback", async (req: any, reply) => {
  const code = String(req.query?.code ?? ""); const state = String(req.query?.state ?? "");
  if (String(req.query?.error ?? "")) { await logEvent("error", "tiktok", `TikTok відмовив: ${req.query.error}`, null, req.user.id); return reply.redirect("/app?tiktok=error"); }
  if (!code || !state || state !== req.cookies?.tiktok_state) return reply.redirect("/app?tiktok=error");
  reply.clearCookie("tiktok_state", { path: "/" });
  try {
    const tok = await tiktok.exchangeCode(env.tiktok.clientKey, env.tiktok.clientSecret, TIKTOK_REDIRECT, code);
    const info = await tiktok.userInfo(tok.access_token).catch(() => ({ displayName: "TikTok", avatarUrl: "" }));
    // нік (для посилання на пост) віддає лише creator_info - є, коли TikTok дав дозвіл на пряму публікацію
    const scopes = String(tok.scope || "").trim() || null;
    const username = canDirect(scopes) ? await tiktok.creatorInfo(tok.access_token).then((c) => c.username, () => "") : "";
    const exp = new Date(Date.now() + (tok.expires_in || 86400) * 1000).toISOString();
    await q(`insert into tiktok_config(workspace_id, open_id, display_name, access_token, refresh_token, token_expires_at, scopes, username, avatar_url, updated_at)
             values($1,$2,$3,$4,$5,$6,$7,nullif($8,''),nullif($9,''),now())
             on conflict (workspace_id) do update set open_id=excluded.open_id, display_name=excluded.display_name,
               access_token=excluded.access_token, refresh_token=excluded.refresh_token, token_expires_at=excluded.token_expires_at,
               scopes=excluded.scopes, username=coalesce(excluded.username, tiktok_config.username), avatar_url=excluded.avatar_url, updated_at=now()`,
      [req.user.workspace_id, tok.open_id, info.displayName, tok.access_token, tok.refresh_token ?? null, exp, scopes, username, info.avatarUrl || ""]);
    await logEvent("info", "tiktok", `підключено ${info.displayName}`, null, req.user.id);
    return reply.redirect("/app?tiktok=ok");
  } catch (e: any) {
    await logEvent("error", "tiktok", "OAuth callback: " + e.message, null, req.user.id);
    return reply.redirect("/app?tiktok=error");
  }
});

app.post("/api/integrations/tiktok/disconnect", async (req: any) => {
  await q(`delete from tiktok_config where workspace_id=$1`, [req.user.workspace_id]);
  return { ok: true };
});


app.get("/api/posts/:postId/threads-insights", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const pub = await one<{ media_id: string; account_id: string | null; account_name: string | null }>(
    `select media_id, account_id, account_name from threads_publish where post_id=$1 and status='sent' and media_id is not null order by created_at desc limit 1`,
    [req.params.postId]);
  if (!pub?.media_id) return reply.code(400).send({ error: "Цей пост ще не опубліковано в Threads" });
  // статистику поста бачить лише акаунт, яким його опубліковано
  const acc = await threadsAccountForRow(ws, pub);
  if (!acc.ok) return reply.code(400).send({ error: acc.error });
  try { return await threads.mediaInsights(acc.acc.token, pub.media_id); }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

// ===================== META (Facebook + Instagram) =====================
const META_REDIRECT = `${env.appBaseUrl}/api/integrations/meta/callback`;
const META_SCOPES = ["public_profile", "pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish", "instagram_manage_insights"];
// Розширені дозволи - ОКРЕМИМ запитом на вимогу, а не в базовому підключенні: дозвіл, якого нема в
// налаштуваннях застосунку Meta (Use cases), валить весь діалог «Invalid Scopes» для розробників. Так
// базове підключення лишається робочим за будь-якого стану застосунку, а людина просить коментарі чи
// статистику Facebook, коли вони їй справді потрібні.
const META_EXTRA: Record<string, string[]> = {
  comments: ["instagram_manage_comments", "pages_manage_engagement"],   // 💬 перший коментар і відповіді на коментарі
  insights: ["read_insights"],                                          // 📈 перегляди постів Facebook
  inbox: ["pages_read_user_content"],                                   // 📥 читати коментарі людей під дописами Сторінки
};

async function metaCfg(ws: string) {
  return one<{ page_id: string | null; page_name: string | null; page_token: string | null; ig_user_id: string | null; ig_username: string | null; token_expires_at: string | null; granted: string | null }>(
    `select page_id, page_name, page_token, ig_user_id, ig_username, token_expires_at, granted from meta_config where workspace_id=$1`, [ws]);
}

app.get("/api/integrations/meta", async (req: any) => {
  const c = await metaCfg(req.user.workspace_id);
  return {
    configured: !!env.meta.appId,
    hasToken: !!(c && c.page_token),
    pageName: c?.page_name ?? "",
    igUsername: c?.ig_username ?? "",
    expiresAt: c?.token_expires_at ?? null,
    // надані розширені дозволи: true/false, null - невідомо (підключено до того, як ми це памʼятали)
    extras: Object.fromEntries(Object.entries(META_EXTRA).map(([k, perms]) =>
      [k, c?.granted == null ? null : perms.every((p) => c.granted!.split(",").includes(p))])),
    granted: c?.granted == null ? null : c.granted.split(",").filter(Boolean),
    // 👥 Сторінки бренду (основна першою) - без токенів; posts - скільки ще не опублікованих постів
    // обрали саме цю Сторінку чи її Instagram (попередити перед «прибрати»)
    accounts: await Promise.all((await metaPages(req.user.workspace_id)).map(async (p) => ({
      pageId: p.pageId, pageName: p.pageName, igUserId: p.igUserId, igUsername: p.igUsername, main: p.main,
      posts: await postsUsingAccount(req.user.workspace_id, [{ net: "facebook", id: p.pageId }, ...(p.igUserId ? [{ net: "instagram" as const, id: p.igUserId }] : [])]),
    }))),
  };
});

app.get("/api/integrations/meta/connect", async (req: any, reply) => {
  if (!env.meta.appId) return reply.code(400).send({ error: "META_APP_ID не заданий на сервері" });
  const state = auth.newToken();
  reply.setCookie("meta_state", state, stateCookie);
  // ?add=comments|insights (через кому) - попросити ще й розширені дозволи; невідоме відкидаємо
  const add = String(req.query?.add ?? "").split(",").filter((k) => META_EXTRA[k]);
  const scopes = [...new Set([...META_SCOPES, ...add.flatMap((k) => META_EXTRA[k])])];
  await logEvent("info", "meta", `connect redirect_uri=${META_REDIRECT}${add.length ? ` +${add.join(",")}` : ""}`, { scopes }, req.user.id);
  return reply.redirect(meta.authUrl(env.meta.appId, META_REDIRECT, state, scopes));
});

app.get("/api/integrations/meta/callback", async (req: any, reply) => {
  const code = String(req.query?.code ?? ""); const state = String(req.query?.state ?? "");
  const oerr = oauthErrText(req.query);
  if (oerr) { await logEvent("error", "meta", `Meta відмовив: ${oerr}`, { error: req.query?.error, code: req.query?.error_code }, req.user.id); return reply.redirect("/app?meta=error" + oauthFailQuery(oauthWhy(oerr, "provider"))); }
  if (!code) { await logEvent("error", "meta", "callback без code", { keys: Object.keys(req.query || {}) }, req.user.id); return reply.redirect("/app?meta=error" + oauthFailQuery(oauthWhy("", "provider"))); }
  if (!state || state !== req.cookies?.meta_state) { await logEvent("error", "meta", `state mismatch - cookie ${req.cookies?.meta_state ? "є але != state" : "ВІДСУТНІЙ"}`, null, req.user.id); return reply.redirect("/app?meta=error&why=session"); }
  reply.clearCookie("meta_state", { path: "/" });
  try {
    const short = await meta.exchangeCode(env.meta.appId, env.meta.appSecret, META_REDIRECT, code);
    const long = await meta.exchangeLongLived(env.meta.appId, env.meta.appSecret, short.access_token);
    const pages = await meta.getPages(long.access_token);
    if (!pages.length) return reply.redirect("/app?meta=nopage");
    // повторне підключення (зокрема по розширені дозволи) лишає ту сторінку, яку людина обрала раніше;
    // інакше - сторінку з Instagram. Раніше щоразу бралась перша з IG, і вибір зі списку губився.
    const prev = await one<{ page_id: string | null }>(`select page_id from meta_config where workspace_id=$1`, [req.user.workspace_id]);
    const page = (prev?.page_id && pages.find((p) => p.id === prev.page_id)) || pages.find((p) => p.instagram_business_account?.id) || pages[0];
    const exp = long.expires_in ? new Date(Date.now() + long.expires_in * 1000).toISOString() : null;
    // які дозволи людина реально дала (могла зняти галочки) - щоб не смикати мережу даремно і казати правду
    const granted = await meta.grantedPermissions(long.access_token).then((g) => g.join(",")).catch(() => null);
    // основна Сторінка + свіжі токени додаткових (кілька Сторінок у бренді - accounts.ts)
    await saveMetaLogin(req.user.workspace_id, { userToken: long.access_token, expiresAt: exp, granted }, page, pages);
    // щойно дали статистику Facebook - дописи, яким бракувало переглядів, перепитуємо на найближчому
    // проході (і кнопкою «Оновити статистику» одразу), а не чекаємо тижневого повтору після відмов
    if (granted && granted.split(",").includes("read_insights"))
      await q(`update post_metric pm set err_count=0, fetched_at=now() - interval '2 days'
                 from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
                where pm.post_id=p.id and s.workspace_id=$1 and pm.network='facebook' and pm.views is null`, [req.user.workspace_id]);
    await logEvent("info", "meta", `підключено сторінку «${page.name}»${page.instagram_business_account ? ` + IG @${page.instagram_business_account.username || ""}` : ""}${granted ? "" : " (дозволи не прочитались)"}`, null, req.user.id);
    return reply.redirect("/app?meta=ok");
  } catch (e: any) {
    await logEvent("error", "meta", "OAuth callback: " + e.message, null, req.user.id);
    return reply.redirect("/app?meta=error" + oauthFailQuery(oauthWhy(e.message)));
  }
});

app.post("/api/integrations/meta/disconnect", async (req: any) => {
  await q(`delete from meta_config where workspace_id=$1`, [req.user.workspace_id]);
  await q(`delete from meta_page where workspace_id=$1`, [req.user.workspace_id]);
  return { ok: true };
});

// вивести голос бренду з останніх постів Instagram (читаємо підписи -> voice_examples -> deriveVoice)
app.post("/api/integrations/meta/import-voice", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const c = await metaCfg(ws);
  if (!c?.ig_user_id || !c.page_token) return reply.code(400).send({ error: "Instagram не підключений" });
  let media;
  try { media = await meta.getRecentMedia(c.ig_user_id, c.page_token, 20); }
  catch (e: any) { return reply.code(400).send({ error: "Не вдалося прочитати пости IG: " + e.message }); }
  const captions = media.map((m) => (m.caption || "").trim()).filter((t) => t.length > 15);
  if (captions.length < 2) return reply.code(400).send({ error: "Замало текстових постів в Instagram для аналізу" });
  const joined = captions.slice(0, 20).join("\n\n---\n\n");
  await q(`insert into settings_block(workspace_id, key, content) values($1,'voice_examples',$2)
           on conflict (workspace_id,key) do update set content=excluded.content, updated_at=now()`, [ws, joined]);
  const d = await deriveBrandFromText(ws, joined);
  // явна дія «аналізувати IG» -> ПЕРЕЗАПИСУЄМО поля бренду свіжими (інакше при зміні акаунта лишаються старі дані)
  const upsert = (key: string, val: string) => q(`insert into settings_block(workspace_id,key,content) values($1,$2,$3) on conflict (workspace_id,key) do update set content=excluded.content, updated_at=now()`, [ws, key, val]);
  if (d.marketing_context) await upsert("marketing_context", d.marketing_context);
  if (d.content_strategy) await upsert("content_strategy", d.content_strategy);
  if (d.tone_of_voice) { await upsert("tone_of_voice", d.tone_of_voice); await upsert("tone_of_voice_derived", d.tone_of_voice); }
  if (d.language) await upsert("output_language", d.language); // будь-яка мова, не лише з дропдауна
  await logEvent("info", "meta", `бренд виведено з ${captions.length} IG-постів (мова: ${d.language || "?"})`, null, req.user.id);
  return { ok: true, count: captions.length, derived: d.tone_of_voice, marketing_context: d.marketing_context, content_strategy: d.content_strategy, language: d.language };
});


app.get("/api/posts/:postId/facebook-insights", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const pub = await one<{ external_id: string; account_id: string | null; account_name: string | null }>(
    `select external_id, account_id, account_name from meta_publish where post_id=$1 and channel='facebook' and status='sent' and external_id is not null order by created_at desc limit 1`,
    [req.params.postId]);
  if (!pub?.external_id) return reply.code(400).send({ error: "Цей пост ще не опубліковано у Facebook" });
  // статистику віддає лише та Сторінка, з якої пост вийшов
  const acc = await metaAccountForRow(ws, "facebook", pub);
  if (!acc.ok) return reply.code(400).send({ error: acc.error });
  try { return await meta.postInsights(pub.external_id, acc.acc.pageToken); }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

// зведена аналітика акаунтів (FB-Сторінка + IG): надійні поля підписників
app.get("/api/integrations/meta/stats", async (req: any, reply) => {
  const c = await metaCfg(req.user.workspace_id);
  if (!c?.page_token) return reply.code(400).send({ error: "Meta не підключений" });
  const out: any = {};
  try { if (c.page_id) out.facebook = await meta.pageStats(c.page_id, c.page_token); } catch (e: any) { out.facebookError = e.message; }
  try { if (c.ig_user_id) out.instagram = await meta.igStats(c.ig_user_id, c.page_token); } catch (e: any) { out.instagramError = e.message; }
  try { if (c.ig_user_id) out.instagramInsights = await meta.igInsights(c.ig_user_id, c.page_token); } catch (e: any) { out.instagramInsightsError = e.message; }
  // 👥 додаткові Сторінки бренду - теж (підписники кожної окремо)
  out.extra = [];
  for (const p of (await metaPages(req.user.workspace_id)).filter((x) => !x.main)) {
    const e: any = { pageName: p.pageName };
    try { e.facebook = await meta.pageStats(p.pageId, p.pageToken); } catch (err: any) { e.facebookError = err.message; }
    try { if (p.igUserId) e.instagram = await meta.igStats(p.igUserId, p.pageToken); } catch (err: any) { e.instagramError = err.message; }
    out.extra.push(e);
  }
  return out;
});

// список доступних FB-Сторінок (+ їх IG): усе, що Meta віддала за входом людини. current - основна
// Сторінка бренду, added - уже в бренді (основна чи додаткова)
app.get("/api/integrations/meta/pages", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const c = await one<{ user_token: string | null; page_id: string | null }>(`select user_token, page_id from meta_config where workspace_id=$1`, [ws]);
  if (!c?.user_token) return reply.code(400).send({ error: "Meta не підключений" });
  try {
    const [pages, mine] = await Promise.all([meta.getPages(c.user_token), metaPages(ws)]);
    const added = new Set(mine.map((p) => p.pageId));
    return pages.map((p) => ({ id: p.id, name: p.name, ig: p.instagram_business_account?.username || null, current: p.id === c.page_id, added: added.has(p.id) }));
  } catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

// Сторінка зі свіжого списку Meta (з токеном) - для додавання й вибору основної
async function metaPageFromLogin(ws: string, pageId: string): Promise<meta.FbPage | null | "nologin"> {
  const c = await one<{ user_token: string | null }>(`select user_token from meta_config where workspace_id=$1`, [ws]);
  if (!c?.user_token) return "nologin";
  const pages = await meta.getPages(c.user_token).catch(() => [] as meta.FbPage[]);
  return pages.find((p) => p.id === pageId) || null;
}

// обрати конкретну сторінку (та її IG) як ОСНОВНУ. Колишня основна лишається в бренді, якщо з неї вже
// публікували або Сторінок у бренді кілька (accounts.ts) - інакше її постам не було б чим коментувати
app.post("/api/integrations/meta/select", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const pageId = String(req.body?.pageId ?? "");
  const page = await metaPageFromLogin(ws, pageId);
  if (page === "nologin") return reply.code(400).send({ error: "Meta не підключений" });
  const known = (await metaPages(ws)).find((p) => p.pageId === pageId);
  if (!page && !known) return reply.code(404).send({ error: "сторінку не знайдено" });
  await setMainPage(ws, pageId, page);
  await logEvent("info", "meta", `обрано сторінку «${page?.name || known?.pageName || pageId}»`, null, req.user.id);
  return { ok: true };
});

// 👥 додати Сторінку до бренду (кілька Сторінок: особиста й компанії) / основна / прибрати
app.post("/api/integrations/meta/accounts", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const page = await metaPageFromLogin(ws, String(req.body?.pageId ?? ""));
  if (page === "nologin") return reply.code(400).send({ error: "Meta не підключений" });
  if (!page) return reply.code(404).send({ error: "Цієї Сторінки нема в доступі застосунку. Натисни «＋ Ще Сторінка» і в вікні Meta відміть її галочкою." });
  const r = await addMetaPage(ws, page);
  await logEvent("info", "meta", `додано сторінку «${page.name}»${page.instagram_business_account ? ` + IG @${page.instagram_business_account.username || ""}` : ""}`, null, req.user.id);
  return { ok: true, result: r };
});
app.post("/api/integrations/meta/accounts/main", async (req: any, reply) => {
  const ws = req.user.workspace_id, id = String(req.body?.pageId ?? "");
  const known = (await metaPages(ws)).find((p) => p.pageId === id);
  if (!known) return reply.code(404).send({ error: "такої Сторінки в бренді нема" });
  await setMainPage(ws, id, null);
  await logEvent("info", "meta", `основна сторінка: «${known.pageName}»`, null, req.user.id);
  return { ok: true };
});
app.post("/api/integrations/meta/accounts/remove", async (req: any, reply) => {
  const ws = req.user.workspace_id, id = String(req.body?.pageId ?? "");
  const known = (await metaPages(ws)).find((p) => p.pageId === id);
  if (!known) return reply.code(404).send({ error: "такої Сторінки в бренді нема" });
  const posts = await postsUsingAccount(ws, [{ net: "facebook", id }, ...(known.igUserId ? [{ net: "instagram" as const, id: known.igUserId }] : [])]);
  const r = await removeMetaPage(ws, id);
  await logEvent("info", "meta", `прибрано сторінку «${known.pageName}»${r === "last" ? " (Meta відключено)" : ""}`, null, req.user.id);
  return { ok: true, result: r, posts };
});

// ===================== POST-ЮНІТИ (банк публікацій) =====================
async function postOwned(postId: string, ws: string) {
  // origin потрібен, щоб «Переробити» для щоденника/діалогу теж ішло в режимі «з власних слів автора»
  // (інакше правка знову дописує вигадані списки й загальні висновки)
  return one<{ content: string; origin: string }>(
    `select p.content, coalesce(s.origin,'') as origin from post p
       join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where p.id=$1 and s.workspace_id=$2`, [postId, ws]);
}

app.put("/api/posts/:postId", async (req: any, reply) => {
  if (!(await postOwned(req.params.postId, req.user.workspace_id))) return reply.code(404).send({ error: "пост не знайдено" });
  if (typeof req.body?.content === "string") await q(`update post set content=$2 where id=$1`, [req.params.postId, req.body.content]);
  if (typeof req.body?.rubric === "string") await q(`update post set rubric=nullif($2,'') where id=$1`, [req.params.postId, req.body.rubric.slice(0, 60)]);
  if (typeof req.body?.intent === "string" && ["awareness", "nurture", "sale", ""].includes(req.body.intent))
    await q(`update post set intent=nullif($2,'') where id=$1`, [req.params.postId, req.body.intent]);
  if (typeof req.body?.format === "string" && (FORMATS as readonly string[]).includes(req.body.format))
    await q(`update post set format=$2 where id=$1`, [req.params.postId, req.body.format]);
  if (typeof req.body?.slides_text === "string")
    await q(`update post set slides_text=nullif($2,'') where id=$1`, [req.params.postId, req.body.slides_text.slice(0, 20000)]);
  if (typeof req.body?.first_comment === "string")
    await q(`update post set first_comment=nullif(btrim($2),'') where id=$1`, [req.params.postId, req.body.first_comment.slice(0, 8000)]);
  return { ok: true };
});

// 📨 Автор надсилає пост на затвердження: редактори й власник отримують повідомлення в бот (без бота - лист).
app.post("/api/posts/:postId/submit", async (req: any, reply) => {
  if (!(await postOwned(req.params.postId, req.user.workspace_id))) return reply.code(404).send({ error: "пост не знайдено" });
  const r = await submitForReview(req.user.workspace_id, req.params.postId, req.user.id);   // сповіщення - у фоні
  if (!r.ok) return reply.code(409).send({ error: r.error });
  return r;
});

app.post("/api/posts/:postId/review", async (req: any, reply) => {
  if (!(await postOwned(req.params.postId, req.user.workspace_id))) return reply.code(404).send({ error: "пост не знайдено" });
  const status = String(req.body?.status ?? "");
  if (!["approved", "needs_work", "archived", ""].includes(status)) return reply.code(400).send({ error: "невідомий статус" });
  const prev = await one<{ review: string | null }>(`select review from post where id=$1`, [req.params.postId]);
  // повернути на доопрацювання можна з коментарем - автор побачить його в редакторі
  const note = status === "needs_work" ? String(req.body?.note ?? "").trim().slice(0, 1000) || null : null;
  await q(`update post set review=nullif($2,''), review_note=$3 where id=$1`, [req.params.postId, status, note]);
  // автор чекав рішення - кажемо йому (затвердили чи повернули), сам собі не пише
  if (prev?.review === "pending" && (status === "approved" || status === "needs_work"))
    notifyReviewResult(req.user.workspace_id, req.params.postId, req.user.id, status === "approved", note).catch(() => {});
  // незатверджений пост не має лишатись у календарі: автопостер відправив би його в мережу
  const unscheduled = status === "approved" ? 0 : await unschedulePost(req.params.postId);
  // синхронізація скелета плану: затвердив -> слот approved; заархівував -> слот звільняється
  if (status === "approved")
    await q(`update plan_slot set status='approved' where post_id=$1 and status='drafted'`, [req.params.postId]);
  else if (status === "archived")
    await q(`update plan_slot set status = case when match_source_id is null then 'empty' else 'matched' end, post_id=null
             where post_id=$1 and status in ('drafted','approved')`, [req.params.postId]);
  return { ok: true, unscheduled };
});

app.post("/api/posts/:postId/regenerate", async (req: any, reply) => {
  const post = await postOwned(req.params.postId, req.user.workspace_id);
  if (!post) return reply.code(404).send({ error: "пост не знайдено" });
  try {
    const fresh = await rewritePost(req.user.workspace_id, post.content, typeof req.body?.instruction === "string" ? req.body.instruction : undefined, post.origin);
    await q(`update post set content=$2, review=null where id=$1`, [req.params.postId, fresh]);
    // новий текст ніхто ще не читав - у календарі він не лишається (те саме правило, що в /review)
    return { ok: true, content: fresh, unscheduled: await afterAiRewrite(req.params.postId) };
  } catch (e: any) {
    await logEvent("error", "regenerate", e.message, null, req.user.id);
    return reply.code(500).send({ error: e.message });
  }
});

app.get("/api/usage", async (req: any) => {
  const ws = req.user.workspace_id;
  const total = await one(`select coalesce(sum(prompt_tokens),0)::int as prompt_tokens,
                     coalesce(sum(completion_tokens),0)::int as completion_tokens,
                     coalesce(sum(cost),0)::float as cost, count(*)::int as calls
              from llm_usage where workspace_id=$1`, [ws]);
  // Розріз за моделями й кроками (30 днів). Раніше ендпоінт віддавав ЛИШЕ разом за весь час, тож на
  // питання «яка модель зʼїдає гроші / скільки токенів іде на генерацію поста» відповіді не було -
  // хоча дані для неї в llm_usage лежали з першого дня.
  const byModel = await q(`select model, count(*)::int as calls,
                                  coalesce(sum(prompt_tokens),0)::int as prompt_tokens,
                                  coalesce(sum(completion_tokens),0)::int as completion_tokens,
                                  coalesce(sum(cost),0)::float as cost
                             from llm_usage where workspace_id=$1 and created_at > now() - interval '30 days'
                            group by model order by cost desc, calls desc`, [ws]);
  const byStep = await q(`select coalesce(step,'-') as step, count(*)::int as calls,
                                 coalesce(sum(prompt_tokens),0)::int as prompt_tokens,
                                 coalesce(sum(completion_tokens),0)::int as completion_tokens,
                                 coalesce(sum(cost),0)::float as cost
                            from llm_usage where workspace_id=$1 and created_at > now() - interval '30 days'
                           group by step order by cost desc, calls desc`, [ws]);
  const cap = await spendStatus(ws, true);
  // 🤖 Скільки віддали б за API те, що зробила підписка (Claude CLI). Без цього рядка «економія»
  // лишалась би відчуттям: у `cost` такі виклики чесно нулі, тобто в таблиці витрат їх не видно.
  const saved = await one<{ usd: number; calls: number }>(
    `select coalesce(sum(alt_cost),0)::float as usd, count(*)::int as calls
       from llm_usage where workspace_id=$1 and alt_cost > 0 and created_at > now() - interval '30 days'`, [ws]);
  return { ...(total || {}), byModel, byStep, saved: saved || { usd: 0, calls: 0 },
    cap: { spentDay: cap.spent.day, spentMonth: cap.spent.month, capDay: cap.caps.day, capMonth: cap.caps.month } };
});

// ===================== 🧪 ПОРІВНЯННЯ МОДЕЛЕЙ =====================
// «Контент слабкий через модель чи через промт?» - без прогону на тому самому матеріалі це вгадування.
app.get("/api/models/catalog", async (req: any) => {
  const ws = req.user.workspace_id;
  const [cat, spend, cliOn] = await Promise.all([modelCatalog(), abSpend(ws), cliAllowedFor(ws)]);
  const s = await getSettingText(ws, "main_model");
  // Моделі підписки показуємо ЛИШЕ кабінету, якому адмін це дозволив: у списку не має бути опції,
  // яка мовчки впаде у фолбек (а без дозволу вона впаде саме так). Ціна 0 - це факт, не заглушка.
  const cliRows = cliOn ? CLI_MODELS.map((m) => ({ id: m.id, name: m.label, in: 0, out: 0, ctx: 200000 })) : [];
  const cli = cliOn ? await cliHealth() : { up: false };
  return { models: [...cliRows, ...cat.rows], live: cat.live, current: s.trim() || DEFAULT_MAIN_MODEL, defaultModel: DEFAULT_MAIN_MODEL, spend,
    cli: { allowed: cliOn, up: !!cli.up } };
});

app.post("/api/ab/generate", async (req: any) => {
  const b = req.body ?? {};
  const ws = req.user.workspace_id;
  // 4 моделі паралельно, кожна до хвилини - синхронна відповідь тут не мала шансів пережити nginx
  return { jobId: await startAiJob(ws, () => runAbTest(ws, {
    sourceId: b.sourceId, postId: b.postId, text: b.text,
    models: Array.isArray(b.models) ? b.models : [], count: b.count,
  })) };
});

// ===================== БАЗА БРЕНДУ =====================
app.post("/api/brand/derive-voice", async (req: any, reply) => {
  try { return { derived: await deriveVoice(req.user.workspace_id) }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

// ===================== СТРАТЕГІЯ (згенерована, L2) =====================
app.get("/api/strategy", async (req: any) => {
  const r = await one(`select data, status, updated_at from strategy where workspace_id=$1`, [req.user.workspace_id]);
  return r ?? { data: {}, status: "none" };
});
app.post("/api/strategy/generate", async (req: any, reply) => {
  try {
    const ws = req.user.workspace_id;
    const data = await generateStrategy(ws);
    if (Array.isArray(data?.rubrics)) await saveRubrics(ws, data.rubrics);  // авто-застосування: рубрики одразу в роботі (без прихованого «Застосувати»)
    await q(`update strategy set status='applied', updated_at=now() where workspace_id=$1`, [ws]);
    return { data, status: "applied" };
  } catch (e: any) { return reply.code(400).send({ error: e.message }); }
});
app.put("/api/strategy", async (req: any) => {
  await q(`insert into strategy(workspace_id,data,status,updated_at) values($1,$2,'draft',now())
           on conflict (workspace_id) do update set data=excluded.data, updated_at=now()`,
    [req.user.workspace_id, JSON.stringify(req.body?.data ?? {})]);
  return { ok: true };
});

// ===================== V2: КОНТЕНТ-ПЛАН ПО КАНАЛАХ (Prompt 2-7) =====================
app.post("/api/channel-plan", async (req: any, reply) => {
  try {
    const ws = req.user.workspace_id;
    const channel = String(req.body?.channel || "").trim();
    const horizon = Math.max(7, Math.min(90, Number(req.body?.horizon) || 30));
    const ppw = Math.max(1, Math.min(14, Number(req.body?.posts_per_week) || 4));
    const rows = await generateChannelPlan(ws, channel, horizon, ppw);
    return { ok: true, channel, rows };
  } catch (e: any) { await logEvent("error", "channel_plan", e.message, null, req.user.id); return reply.code(400).send({ error: e.message }); }
});
app.get("/api/channel-plan/:channel", async (req: any) => {
  const r = await one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key=$2`, [req.user.workspace_id, "channel_plan_" + req.params.channel]);
  let rows: any[] = []; try { rows = r ? JSON.parse(r.content) : []; } catch { rows = []; }
  return { channel: req.params.channel, rows };
});

// ===================== ПЛАН-СКЕЛЕТ (workspace-scoped слоти: що і коли має вийти) =====================
// Lite (mode='lite', default): ОДИН канало-незалежний скелет (channel='all') детерміновано зі стратегії.
// PRO (mode='pro', channel=X): багатший план під конкретний канал (LLM, нативні алгоритми) - окрема вкладка.
const PLAN_NETS = ["telegram", "instagram", "threads", "facebook", "linkedin"];
app.post("/api/plan/generate", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  try {
    const horizon = Math.max(7, Math.min(90, Number(req.body?.horizon) || 14));
    const ppw = Math.max(1, Math.min(PLAN_MAX_PPW, Number(req.body?.posts_per_week) || 4));
    const topic = String(req.body?.topic || "").trim().slice(0, 1000);
    const anchor = new Date(); anchor.setUTCHours(12, 0, 0, 0);
    // мережі, обрані для плану (порожньо = один спільний скелет 'all', легасі-поведінка)
    const nets: string[] = Array.isArray(req.body?.networks) ? req.body.networks.map((x: any) => String(x)).filter((x: string) => PLAN_NETS.includes(x)) : [];
    let total = 0; const byNet: Record<string, number> = {};
    const insertSlots = async (channel: string, slots: { day: number; rubric: string; theme: string; hook: string; format: string }[]) => {
      for (const sl of slots) {
        const d = new Date(anchor); d.setUTCDate(d.getUTCDate() + sl.day);
        await q(`insert into plan_slot(workspace_id, slot_date, channel, rubric, theme, hook, format) values($1,$2,$3,$4,$5,$6,$7)`,
          [ws, d.toISOString().slice(0, 10), channel, sl.rubric || null, sl.theme.slice(0, 300), sl.hook.slice(0, 300) || null, normFormat(sl.format)]);
        total++; byNet[channel] = (byNet[channel] || 0) + 1;
      }
    };
    if (nets.length) {
      // окремий скелет НА КОЖНУ мережу: свій набір тем (тон під платформу), channel=<мережа>.
      // прибираємо старі незаповнені слоти цих мереж + легасі спільні ('all'), щоб не змішувати моделі.
      await q(`delete from plan_slot where workspace_id=$1 and status in ('empty','matched') and (channel = any($2) or channel='all')`, [ws, nets]);
      for (const net of nets) {
        const slots = await buildLiteSkeleton(ws, horizon, ppw, { topic, network: net }); // кидає чітку помилку, якщо нема стратегії
        await insertSlots(net, slots);
      }
    } else {
      // легасі: ОДИН спільний скелет 'all'
      const slots = await buildLiteSkeleton(ws, horizon, ppw, { topic });
      await q(`delete from plan_slot where workspace_id=$1 and status in ('empty','matched')`, [ws]);
      await insertSlots("all", slots);
    }
    let matched = 0; try { matched = await matchPlanSlots(ws); } catch { /* метчинг не критичний */ }
    return { ok: true, slots: total, byNet, matched };
  } catch (e: any) { await logEvent("error", "plan", e.message, null, req.user.id); return reply.code(400).send({ error: e.message }); }
});

app.get("/api/plan", async (req: any) => {
  const ws = req.user.workspace_id;
  const channel = req.query?.channel ? String(req.query.channel) : null;
  const slots = await q(
    `select ps.id, ps.slot_date, ps.channel, ps.rubric, ps.theme, ps.hook, ps.status, ps.match_note, ps.post_id, ps.format, ps.match_source_id, s.title as match_title
     from plan_slot ps left join source s on s.id = ps.match_source_id
     where ps.workspace_id=$1 ${channel ? "and ps.channel=$2" : ""} order by ps.slot_date`,
    channel ? [ws, channel] : [ws]);
  const [channels, realized] = await Promise.all([
    q<{ channel: string }>(`select distinct channel from plan_slot where workspace_id=$1`, [ws]),
    // ФАКТИЧНИЙ мікс форматів за 30 днів - цього не показує жоден конкурент (у них формат живе
    // або лише в аналітиці, або взагалі в ручних тегах), а дані в нас уже є
    q<{ format: string; n: number }>(
      `select p.format, count(*)::int n from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
        where s.workspace_id=$1 and p.stage='final' and coalesce(p.review,'') <> 'archived'
          and p.created_at > now() - interval '30 days' group by p.format`, [ws]),
  ]);
  const realizedMix: Record<string, number> = {};
  for (const r of realized) realizedMix[r.format || "post"] = r.n;
  return { slots, channels: channels.map((c) => c.channel), realizedMix };
});

app.post("/api/plan/match", async (req: any, reply) => {
  try { const n = await matchPlanSlots(req.user.workspace_id); return { ok: true, matched: n }; }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

// Згенерувати пост для слота: from='material' (зі зметченого матеріалу) або 'theme' (чиста генерація з теми)
app.post("/api/plan/slots/:id/generate", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const slot = await one<{ id: string; theme: string; hook: string | null; cta: string | null; rubric: string | null; channel: string; match_source_id: string | null; status: string; format: string }>(
    `select id, theme, hook, cta, rubric, channel, match_source_id, status, format from plan_slot where id=$1 and workspace_id=$2`, [req.params.id, ws]);
  if (!slot) return reply.code(404).send({ error: "слот не знайдено" });
  try {
    const useMaterial = req.body?.from === "material" && slot.match_source_id;
    let sourceId = slot.match_source_id;
    if (!useMaterial) {
      // генерація «з теми»: джерело-план (origin='plan') з самою темою як матеріалом
      const fuel = await buildTopicFuel(ws, slot.theme.replace(/^🧪\s*/, ""));
      const src = await one<{ id: string }>(
        `insert into source(workspace_id, origin, title, transcript) values($1,'plan',$2,$3) returning id`,
        [ws, slot.theme.slice(0, 200), `Тема поста: ${slot.theme}${slot.hook ? `\nГачок: ${slot.hook}` : ""}${slot.cta ? `\nЗаклик: ${slot.cta}` : ""}\n\n${fuel}`]);
      sourceId = src!.id;
    }
    const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [sourceId]);
    // 🧪-слот (10% плану): експериментальний пост - подача, якої бренд ще не робив
    const expNote = slot.theme.startsWith("🧪") ? ". ЕКСПЕРИМЕНТ: зроби подачу, якої бренд ще не робив (інший ритм, структура, жанр чи сміливіший кут) - але голос і ДНК бренду збережи" : "";
    const idea = `${slot.theme.replace(/^🧪\s*/, "")}${slot.hook ? `. Гачок: ${slot.hook}` : ""}${slot.cta ? `. Заклик: ${slot.cta}` : ""}${expNote}`;
    await generatePostsOnePass(run!.id, 1, [idea], [slot.format], { channels: PLAN_NETS.includes(slot.channel) ? [slot.channel] : [] });
    const post = await one<{ id: string }>(`select id from post where run_id=$1 and stage='final' limit 1`, [run!.id]);
    if (!post) throw new Error("пост не згенерувався");
    // привʼязка пост<->слот + рубрика слота + канал слота увімкнений (тільки для реальної мережі; 'all' - без примусу каналу)
    const chanPatch = PLAN_NETS.includes(slot.channel) ? JSON.stringify({ [slot.channel]: { on: true } }) : "{}";
    await q(`update post set rubric=coalesce($2, rubric), channels=coalesce(channels,'{}'::jsonb) || $3::jsonb where id=$1`,
      [post.id, slot.rubric, chanPatch]);
    await q(`update plan_slot set status='drafted', post_id=$2 where id=$1`, [slot.id, post.id]);
    return { ok: true, postId: post.id };
  } catch (e: any) { await logEvent("error", "plan_slot", e.message, { slotId: slot.id }, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// ===================== МАТЕРІАЛИ (стрічка сировини) =====================
app.get("/api/materials", async (req: any) => {
  const rows = await q(
    `select s.id, s.origin, coalesce(s.title,'') as title, left(s.transcript, 260) as preview,
            length(s.transcript) as chars, s.created_at, s.feed_id, s.ai_score, s.ai_score_why,
            cs.title as feed_title, cs.url as feed_url,
            ps.id as slot_id, ps.theme as slot_theme, ps.rubric as slot_rubric, ps.slot_date
     from source s
     left join content_source cs on cs.id = s.feed_id
     left join plan_slot ps on ps.match_source_id = s.id and ps.status='matched'
     where s.workspace_id=$1 and s.archived=false and coalesce(s.transcript,'') <> ''
     order by (s.origin='diary') desc, s.created_at desc limit 200`, [req.user.workspace_id]);
  return { materials: rows };
});
app.get("/api/materials/:id", async (req: any, reply) => {
  const m = await one(`select id, origin, title, transcript, created_at from source where id=$1 and workspace_id=$2`, [req.params.id, req.user.workspace_id]);
  if (!m) return reply.code(404).send({ error: "матеріал не знайдено" });
  return m;
});
app.post("/api/materials/:id/archive", async (req: any, reply) => {
  const r = await one(`update source set archived=true where id=$1 and workspace_id=$2 returning id`, [req.params.id, req.user.workspace_id]);
  if (!r) return reply.code(404).send({ error: "матеріал не знайдено" });
  await q(`update plan_slot set status='empty', match_source_id=null, match_note=null where workspace_id=$1 and match_source_id=$2 and status='matched'`, [req.user.workspace_id, req.params.id]);
  return { ok: true };
});
// Ідеї з матеріалу (для модалки вибору перед генерацією).
// «Розвідник»: режим за походженням - RSS = «Сигнал» (тейк від бренду), нотатка/ідея = «Історія» (кути кейсу).
app.post("/api/materials/:id/ideas", async (req: any, reply) => {
  const m = await one<{ transcript: string; origin: string }>(`select transcript, origin from source where id=$1 and workspace_id=$2`, [req.params.id, req.user.workspace_id]);
  if (!m) return reply.code(404).send({ error: "матеріал не знайдено" });
  try { const ideas = await extractIdeasFromText(req.user.workspace_id, m.transcript, Number(req.body?.count) || 6, Array.isArray(req.body?.rubrics) ? req.body.rubrics : undefined, ideaMode(m.origin)); return { ok: true, ideas }; }
  catch (e: any) { return reply.code(500).send({ error: e.message }); }
});

// «Сценарист»: готовий до зйомки сценарій Reels з матеріалу → чернетка в Студії
app.post("/api/materials/:id/reels", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const m = await one<{ id: string; transcript: string }>(`select id, transcript from source where id=$1 and workspace_id=$2`, [req.params.id, ws]);
  if (!m) return reply.code(404).send({ error: "матеріал не знайдено" });
  try {
    const script = await reelsScript(ws, m.transcript, Number(req.body?.targetSec) || undefined);
    const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [m.id]);
    const post = await one<{ id: string }>(`insert into post(run_id, stage, content, format, created_by) values($1,'final',$2,'reel',$3) returning id`, [run!.id, script, actorId()]);
    return { ok: true, postId: post!.id };
  } catch (e: any) { return reply.code(500).send({ error: e.message }); }
});

// «Мультиплікатор», режим «Нарізка»: довгий транскрипт → 5-7 самостійних сценаріїв Reels (тиждень відео-контенту)
app.post("/api/materials/:id/reel-slices", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const m = await one<{ id: string; transcript: string }>(`select id, transcript from source where id=$1 and workspace_id=$2`, [req.params.id, ws]);
  if (!m) return reply.code(404).send({ error: "матеріал не знайдено" });
  if ((m.transcript || "").length < 800) return reply.code(400).send({ error: "Матеріал закороткий для нарізки - потрібен довгий транскрипт чи стаття" });
  try {
    const scripts = await sliceToReels(ws, m.transcript, Number(req.body?.targetSec) || undefined);
    if (!scripts.length) return reply.code(500).send({ error: "не вдалося нарізати сценарії" });
    const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [m.id]);
    for (const sc of scripts) await q(`insert into post(run_id, stage, content, format, created_by) values($1,'final',$2,'reel',$3)`, [run!.id, sc, actorId()]);
    return { ok: true, count: scripts.length };
  } catch (e: any) { return reply.code(500).send({ error: e.message }); }
});

// ---- Банк ідей (workspace-scoped, окремо від run-bound idea; джерело для /idea в боті) ----
app.get("/api/ideas", async (req: any) => {
  const rows = await q(`select id, text, angle, rubric, origin, created_at from idea_bank
                        where workspace_id=$1 and status='new' order by created_at desc limit 100`, [req.user.workspace_id]);
  return { ideas: rows };
});
app.post("/api/ideas", async (req: any, reply) => {
  const text = String(req.body?.text ?? "").trim();
  if (!text) return reply.code(400).send({ error: "порожня ідея" });
  const r = await one<{ id: string }>(
    `insert into idea_bank(workspace_id, text, angle, rubric, origin) values($1,$2,$3,$4,$5) returning id`,
    [req.user.workspace_id, text.slice(0, 500), String(req.body?.angle ?? "").slice(0, 300) || null,
     String(req.body?.rubric ?? "").slice(0, 60) || null, ["bot", "ai", "plan", "material"].includes(req.body?.origin) ? req.body.origin : "manual"]);
  return { ok: true, id: r!.id };
});
app.post("/api/ideas/:id/archive", async (req: any, reply) => {
  const r = await one(`update idea_bank set status='archived' where id=$1 and workspace_id=$2 returning id`, [req.params.id, req.user.workspace_id]);
  if (!r) return reply.code(404).send({ error: "ідею не знайдено" });
  return { ok: true };
});
app.post("/api/ideas/:id/post", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const it = await one<{ text: string }>(`select text from idea_bank where id=$1 and workspace_id=$2 and status <> 'archived'`, [req.params.id, ws]);
  if (!it) return reply.code(404).send({ error: "ідею не знайдено" });
  try {
    const src = await one<{ id: string }>(`insert into source(workspace_id, origin, title, transcript) values($1,'idea',$2,$3) returning id`,
      [ws, it.text.slice(0, 200), `Ідея поста: ${it.text}`]);
    const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src!.id]);
    await generatePostsOnePass(run!.id, 1, [it.text], [normFormat(req.body?.format)]);
    const post = await one<{ id: string }>(`select id from post where run_id=$1 and stage='final' limit 1`, [run!.id]);
    await q(`update idea_bank set status='used', used_post_id=$2 where id=$1 and workspace_id=$3`, [req.params.id, post?.id ?? null, ws]);
    return { ok: true, count: 1 };
  } catch (e: any) { return reply.code(500).send({ error: e.message }); }
});
// Створити пости з матеріалу (всі обрані ідеї, або 1 пост без ідей)
app.post("/api/materials/:id/posts", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const m = await one<{ id: string }>(`select id from source where id=$1 and workspace_id=$2`, [req.params.id, ws]);
  if (!m) return reply.code(404).send({ error: "матеріал не знайдено" });
  try {
    const ideas = Array.isArray(req.body?.ideas) ? req.body.ideas.map((x: any) => String(x).trim()).filter(Boolean) : [];
    // формати на кожну обрану ідею (Розвідник уже радить формат - тепер він доїжджає до поста)
    const fmts = Array.isArray(req.body?.formats) ? req.body.formats.map((x: any) => normFormat(x)) : undefined;
    const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [m.id]);
    const count = await generatePostsOnePass(run!.id, ideas.length || 1, ideas.length ? ideas : undefined, fmts);
    // якщо матеріал зметчений зі слотом - привʼяжемо перший пост до слота
    const slot = await one<{ id: string; rubric: string | null; channel: string }>(
      `select id, rubric, channel from plan_slot where workspace_id=$1 and match_source_id=$2 and status='matched' limit 1`, [ws, m.id]);
    if (slot) {
      const post = await one<{ id: string }>(`select id from post where run_id=$1 and stage='final' order by created_at limit 1`, [run!.id]);
      if (post) {
        await q(`update post set rubric=coalesce($2, rubric), channels=coalesce(channels,'{}'::jsonb) || $3::jsonb where id=$1`,
          [post.id, slot.rubric, PLAN_NETS.includes(slot.channel) ? JSON.stringify({ [slot.channel]: { on: true } }) : "{}"]);
        await q(`update plan_slot set status='drafted', post_id=$2 where id=$1`, [slot.id, post.id]);
      }
    }
    return { ok: true, count };
  } catch (e: any) { await logEvent("error", "material_posts", e.message, null, req.user.id); return reply.code(500).send({ error: e.message }); }
});

// ===================== V2: АТОМІЗАЦІЯ (Prompt 10) =====================
app.post("/api/posts/:postId/atomize", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  try {
    const p = await one<{ content: string }>(`select content from post where id=$1`, [req.params.postId]);
    if (!p) return reply.code(404).send({ error: "пост не знайдено" });
    const channels = Array.isArray(req.body?.channels) ? req.body.channels : [];
    const res = await atomizePost(ws, p.content, channels);
    return { ok: true, ...res };
  } catch (e: any) { await logEvent("error", "atomize", e.message, null, req.user.id); return reply.code(400).send({ error: e.message }); }
});

// ===================== РУБРИКИ (контент-мікс) =====================
async function saveRubrics(ws: string, items: any[]): Promise<number> {
  await q(`delete from rubric where workspace_id=$1`, [ws]);
  let count = 0;
  for (let i = 0; i < (items || []).length; i++) {
    const r = items[i]; const name = String(r?.name ?? "").trim();
    if (!name) continue;
    await q(`insert into rubric(workspace_id,name,emoji,description,share,idx) values($1,$2,$3,$4,$5,$6)`,
      [ws, name.slice(0, 60), r.emoji ? String(r.emoji).slice(0, 8) : null,
       r.description ? String(r.description).slice(0, 300) : null,
       Math.max(0, Math.min(100, Number(r.share) || 0)), i]);
    count++;
  }
  return count;
}
app.get("/api/rubrics", async (req: any) =>
  q(`select id,name,emoji,description,share,idx from rubric where workspace_id=$1 order by idx, name`, [req.user.workspace_id]));
app.put("/api/rubrics", async (req: any) =>
  ({ ok: true, count: await saveRubrics(req.user.workspace_id, Array.isArray(req.body?.rubrics) ? req.body.rubrics : []) }));

// ===================== БАНК + ПЛАНУВАННЯ (по постах, рівень workspace) =====================
// задачі/онбординг-чеклист + бал заповнення (гейміфікація)
app.get("/api/tasks", async (req: any) => {
  const ws = req.user.workspace_id;
  const rows = await q<{ key: string; content: string }>(`select key,content from settings_block where workspace_id=$1`, [ws]);
  const S: Record<string, string> = {}; for (const r of rows) S[r.key] = (r.content || "").trim();
  const [tg, th, mt, gd, trc, src, med, posts, appr, sched, pub, strat, li, planN, botOwner] = await Promise.all([
    one<any>(`select bot_token,channel_chat_id,group_chat_id from telegram_config where workspace_id=$1`, [ws]),
    one<any>(`select access_token from threads_config where workspace_id=$1`, [ws]),
    one<any>(`select page_token from meta_config where workspace_id=$1`, [ws]),
    one<any>(`select refresh_token from gdrive_config where workspace_id=$1`, [ws]),
    one<any>(`select api_key from transcription_config where workspace_id=$1`, [ws]),
    one<{ n: number }>(`select count(*)::int n from source where workspace_id=$1`, [ws]),
    one<{ n: number }>(`select count(*)::int n from media_asset where workspace_id=$1`, [ws]),
    one<{ n: number }>(`select count(*)::int n from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where s.workspace_id=$1 and p.stage='final'`, [ws]),
    one<{ n: number }>(`select count(*)::int n from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where s.workspace_id=$1 and p.review='approved'`, [ws]),
    one<{ n: number }>(`select count(*)::int n from schedule_slot ss left join plan_item pi on pi.id=ss.plan_item_id join post p on p.id=coalesce(ss.post_id,pi.post_id) join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where s.workspace_id=$1`, [ws]),
    one<{ n: number }>(`select (select count(*) from telegram_publish tp join post p on p.id=tp.post_id join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where s.workspace_id=$1 and tp.status='sent')
      + (select count(*) from meta_publish mp join post p on p.id=mp.post_id join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where s.workspace_id=$1 and mp.status='sent')
      + (select count(*) from threads_publish thp join post p on p.id=thp.post_id join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id where s.workspace_id=$1 and thp.status='sent') as n`, [ws]),
    one<{ data: any }>(`select data from strategy where workspace_id=$1`, [ws]),
    one<any>(`select access_token from linkedin_config where workspace_id=$1`, [ws]),
    one<{ n: number }>(`select count(*)::int n from plan_slot where workspace_id=$1`, [ws]),
    one<{ n: number }>(`select count(*)::int n from tg_owner where workspace_id=$1`, [ws]),
  ]);
  const tgOn = !!(tg && tg.bot_token && (tg.channel_chat_id || tg.group_chat_id));
  const igfbOn = !!(mt && mt.page_token);
  const thOn = !!(th && th.access_token);
  const liOn = !!(li && li.access_token);
  const chanCnt = [tgOn, igfbOn, thOn, liOn].filter(Boolean).length;
  // Навчальний шлях = реальний воркфлоу продукту: бренд+позиціонування → стратегія+план →
  // канали+бот → контент → публікація. Порядок у модалці задає order в openTasksModal.
  const tasks = [
    { id: "brand", section: "brand", points: 15, label: "Заповнити Базу бренду (ніша й аудиторія)", done: !!S.marketing_context },
    { id: "voice", section: "brand", points: 10, label: "Налаштувати голос бренду", done: !!S.tone_of_voice },
    { id: "pains", section: "strategy", points: 10, label: "Заповнити болі клієнта і тезу «Х для Y» (рушій генерації)", done: !!(S.pain_points || S.brand_thesis) },
    { id: "goal", section: "strategy", points: 5, label: "Обрати головну ціль контенту", done: !!S.primary_goal },
    { id: "strategy", section: "strategy", points: 5, label: "Згенерувати стратегію (рубрики й ритм)", done: !!(strat && strat.data && Object.keys(strat.data).length) },
    { id: "plan", section: "publish", points: 10, label: "Згенерувати контент-план (теми наперед)", done: (planN?.n || 0) > 0 },
    { id: "chan1", section: "settings", points: 15, label: "Підключити перший канал публікації", done: chanCnt >= 1 },
    { id: "chan2", section: "settings", points: 5, label: "Підключити другий канал (той самий пост - ширше охоплення)", done: chanCnt >= 2 },
    { id: "bot", section: "settings", points: 10, label: "Підключити бот-асистент у Telegram (ідеї, щоденник, дайджест)", done: (botOwner?.n || 0) > 0 },
    { id: "source", section: "sources", points: 5, label: "Додати джерело контенту (тема новин, Telegram-канал, RSS)", done: (src?.n || 0) > 0 },
    { id: "media", section: "create", points: 5, label: "Завантажити фото чи відео в медіатеку", done: (med?.n || 0) > 0 },
    { id: "gen10", section: "create", points: 10, label: "Згенерувати перші 10 постів", done: (posts?.n || 0) >= 10 },
    { id: "approve", section: "create", points: 5, label: "Затвердити перший пост", done: (appr?.n || 0) > 0 },
    { id: "schedule", section: "publish", points: 5, label: "Запланувати пост у календарі (AI-розподіл)", done: (sched?.n || 0) > 0 },
    { id: "publish", section: "publish", points: 10, label: "Зробити першу публікацію", done: Number(pub?.n || 0) > 0 },
    { id: "transcriber", section: "settings", points: 5, label: "Інструменти: підключити транскрибатор (Fireflies)", done: !!(trc && trc.api_key) },
    { id: "gdrive", section: "sources", points: 5, label: "Інструменти: підключити Google Drive (банк фото)", done: !!(gd && gd.refresh_token) },
    { id: "plans", section: "settings", points: 5, label: "Ознайомитися з тарифами", done: S.seen_plans === "1" },
  ];
  const total = tasks.reduce((a, t) => a + t.points, 0);
  const got = tasks.filter((t) => t.done).reduce((a, t) => a + t.points, 0);
  // 🩺 стан контексту поруч із відсотком налаштування: детермінований шар безкоштовний, тож
  // проблеми видно ЗАВЖДИ, а не лише коли людина здогадається натиснути перевірку
  let context = { critical: 0, total: 0 };
  try { context = await contextIssueCount(ws); } catch { /* не критично для екрана задач */ }
  return { score: Math.round((got / total) * 100), points: got, total, tasks, context };
});

// позначити задачу-прапорець виконаною (напр. «Ознайомитися з тарифами»)
app.post("/api/tasks/ack", async (req: any, reply) => {
  const key = String(req.body?.key ?? "");
  if (!["seen_plans"].includes(key)) return reply.code(400).send({ error: "невідома задача" });
  await q(`insert into settings_block(workspace_id,key,content) values($1,$2,'1') on conflict (workspace_id,key) do update set content='1', updated_at=now()`, [req.user.workspace_id, key]);
  return { ok: true };
});

app.get("/api/bank", async (req: any) => {
  // sent: пост УЖЕ поїхав хоч в одну мережу - потрібно для перемикача «Опубліковані» в банку
  // (раніше опубліковані просто тьмяніли разом із тими, що вже в календарі, і їх не було як розділити)
  return q(`select p.id, p.content, p.review, p.created_at, src.title as source_title,
                   exists(select 1 from post_published t where t.post_id=p.id) as sent
            from post p join pipeline_run r on r.id=p.run_id join source src on src.id=r.source_id
            where src.workspace_id=$1 and p.stage='final' and p.review='approved'
            order by p.created_at desc`, [req.user.workspace_id]);
});

// ✍️ «Новий пост» у кабінеті: порожня чернетка - текст людина пише сама, фото чи відео додає в композері.
// Джерело службове (archived): порожній «матеріал» у стрічці Матеріалів нікому не потрібен. Порожній пост,
// у якому нічого не зʼявилось, композер прибирає сам при закритті.
app.post("/api/posts/blank", async (req: any) => {
  const ws = req.user.workspace_id;
  const src = await one<{ id: string }>(`insert into source(workspace_id, origin, title, transcript, archived) values($1,'manual',$2,'',true) returning id`, [ws, "✍️ Новий пост"]);
  const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src!.id]);
  const p = await one<{ id: string }>(`insert into post(run_id, stage, content, channels, created_by) values($1,'final','','{}'::jsonb,$2) returning id`, [run!.id, actorId()]);
  return { id: p!.id };
});

// усі фінальні пости воркспейсу (Студія/Інбокс - глобальний список, НЕ привʼязаний до активного джерела)
// + sent: у які мережі пост УЖЕ опубліковано (іконки на картці + фільтр «Опубліковані»)
app.get("/api/posts/studio", async (req: any) => {
  const rows = await q<any>(`select p.id, p.content, p.review, p.channels, p.rubric, p.intent, p.reel_video, p.format, p.qa, p.first_comment, src.origin as source_origin, ma.filename as media_filename, ma.kind as media_kind, ma.duration as media_duration, p.created_at, src.title as source_title,
                   p.repeat_of, eg.status as evergreen,
                   -- 👥 хто написав і хто надіслав на затвердження (картка показує це, коли в бренді кілька людей)
                   p.review_note, cu.email as created_by_email, su.email as submitted_by_email, p.submitted_at, (p.created_by = $2) as mine
            from post p join pipeline_run r on r.id=p.run_id join source src on src.id=r.source_id
            left join media_asset ma on ma.id=p.media_id
            left join evergreen_item eg on eg.post_id=p.id
            left join app_user cu on cu.id=p.created_by
            left join app_user su on su.id=p.submitted_by
            where src.workspace_id=$1 and p.stage='final' and (p.review is null or p.review <> 'archived')
            order by p.created_at desc`, [req.user.workspace_id, req.user.id]);
  const ids = rows.map((r: any) => r.id);
  const sentMap = new Map<string, string[]>();
  // 🔗 links[postId][мережа] = URL опублікованого поста: іконки мереж на картці стають клікабельними
  const linkMap = new Map<string, Record<string, string>>();
  const add = (pid: string, net: string, link?: string | null) => {
    const a = sentMap.get(pid) || []; if (!a.includes(net)) a.push(net); sentMap.set(pid, a);
    if (link) { const l = linkMap.get(pid) || {}; if (!l[net]) l[net] = link; linkMap.set(pid, l); }
  };
  if (ids.length) {
    for (const r of await q<{ post_id: string; net: string; permalink: string | null }>(
      `select post_id, net, permalink from post_published where post_id=any($1) order by created_at`, [ids])) add(r.post_id, r.net, r.permalink);
  }
  const counts = await mediaCounts(ids);
  // 💬 стан перших коментарів: чи десь не вийшов (значок на картці веде в пост)
  const cmt = new Map<string, { failed: boolean; sent: boolean }>();
  if (ids.length) {
    for (const r of await q<{ post_id: string; failed: boolean; sent: boolean }>(
      `select post_id, bool_or(status='failed') as failed, bool_or(status='sent') as sent from post_comment where post_id=any($1) group by post_id`, [ids]))
      cmt.set(r.post_id, { failed: r.failed, sent: r.sent });
  }
  return rows.map((r: any) => ({ ...r, sent: sentMap.get(r.id) || [], links: linkMap.get(r.id) || {}, media_count: counts.get(r.id) || 0,
    comment: cmt.get(r.id) || null }));
});

// видалення поста (замінило архів у UI): опублікованим - відмова, інакше зникла б історія
// публікацій і метрики аналітики (усі *_publish та post_metric каскадяться від post)
app.delete("/api/posts/:postId", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  if (!(await postOwned(req.params.postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  const sent = new Set([...(await alreadySentNetworks(req.params.postId)), ...(await reelSentNetworks(req.params.postId))]);
  if (sent.size) return reply.code(409).send({ error: "Пост уже опубліковано (" + [...sent].join(", ") + ") - видалення стерло б історію публікацій і аналітику. Він живе у фільтрі «Опубліковані»." });
  if (isPublishingNow(req.params.postId)) return reply.code(409).send({ error: "Пост саме зараз публікується - дочекайся результату." });
  await q(`update plan_slot set status = case when match_source_id is null then 'empty' else 'matched' end, post_id=null
           where post_id=$1 and status in ('drafted','approved','scheduled')`, [req.params.postId]);
  const src = await one<{ id: string }>(`select r.source_id as id from post p join pipeline_run r on r.id=p.run_id where p.id=$1`, [req.params.postId]);
  await q(`delete from post where id=$1`, [req.params.postId]);
  // службове джерело «✍️ Новий пост» без жодного поста - теж геть (у стрічці Матеріалів його й так не видно)
  if (src) await q(`delete from source s where s.id=$1 and s.archived and s.origin='manual' and s.transcript=''
                      and not exists (select 1 from pipeline_run r join post p on p.run_id=r.id where r.source_id=s.id)`, [src.id]);
  return { ok: true };
});

app.get("/api/schedule", async (req: any) => {
  return q(`select ss.id, ss.scheduled_at, ss.status, ss.result, p.id as post_id, p.content, coalesce(ss.channels, p.channels) as channels, p.repeat_of
            from schedule_slot ss
              left join plan_item pi on pi.id=ss.plan_item_id
              join post p on p.id = coalesce(ss.post_id, pi.post_id)
              join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
            where s.workspace_id=$1 order by ss.scheduled_at`, [req.user.workspace_id]);
});

// реально опубліковані пости (ручні + планові) з усіх мереж - для Аналітики
app.get("/api/published", async (req: any) => {
  const ws = req.user.workspace_id;
  // permalink їде в тому ж union - «Останні публікації» стають клікабельними без окремого запиту
  const recent = await q<{ post_id: string; net: string; created_at: string; content: string; permalink: string | null }>(
    `select x.post_id, x.net, x.created_at, x.permalink, p.content from post_published x
     join post p on p.id=x.post_id
     join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where s.workspace_id=$1
     order by x.created_at desc limit 100`, [ws]);
  // лічильники - окремим запитом по ВСІХ публікаціях: раніше їх рахували з цих 100 останніх рядків,
  // тож після сотої відправки «Опубліковано» застигало й брехало
  const tot = await one<{ posts: number; sends: number }>(
    `select count(distinct x.post_id)::int as posts, count(*)::int as sends from post_published x join post p on p.id=x.post_id join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where s.workspace_id=$1`, [ws]);
  return { posts: tot?.posts ?? 0, sends: tot?.sends ?? 0, recent };
});

async function slotOwned(slotId: string, ws: string) {
  return one(`select ss.id from schedule_slot ss
                left join plan_item pi on pi.id=ss.plan_item_id
                join post p on p.id=coalesce(ss.post_id, pi.post_id)
                join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
              where ss.id=$1 and s.workspace_id=$2`, [slotId, ws]);
}

app.post("/api/schedule", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const postId = String(req.body?.postId ?? "");
  if (!(await postOwned(postId, ws))) return reply.code(404).send({ error: "пост не знайдено" });
  // якщо мережі не обрані (drag&drop) - типово Telegram, але ЯВНО (видно в календарі), не тихо
  const cur = await one<{ channels: any }>(`select channels from post where id=$1`, [postId]);
  const cch = cur?.channels || {};
  if (!Object.keys(cch).some((k) => cch[k] && cch[k].on))
    await q(`update post set channels=$2 where id=$1`, [postId, JSON.stringify({ telegram: { on: true } })]);
  const clash = await slotClash(ws, postId, req.body?.scheduledAt, req.body?.force === true);
  if (clash) return reply.code(409).send(clash);
  // якщо у поста ВЖЕ є незапощений слот - переносимо його, а не додаємо другий (інакше подвійна публікація)
  const existing = await one<{ id: string }>(`select id from schedule_slot where post_id=$1 and status='planned' limit 1`, [postId]);
  await approveScheduled(ws, postId, req.user.id);
  if (existing) {
    await q(`update schedule_slot set scheduled_at=$2, retry_at=null, attempts=0, updated_at=now() where id=$1`, [existing.id, req.body?.scheduledAt ?? null]);
    await q(`update plan_slot set status='scheduled' where post_id=$1 and status in ('drafted','approved')`, [postId]);
    return { ok: true, id: existing.id, moved: true };
  }
  const r = await one<{ id: string }>(`insert into schedule_slot(post_id, scheduled_at, status) values($1,$2,'planned') returning id`,
    [postId, req.body?.scheduledAt ?? null]);
  await q(`update plan_slot set status='scheduled' where post_id=$1 and status in ('drafted','approved')`, [postId]);
  return { ok: true, id: r!.id };
});

// Поставив у календар = затвердив (як у боті й конекторі): далі пост виходить сам, і автор його вже не змінює.
async function approveScheduled(ws: string, postId: string, userId: string): Promise<void> {
  const p = await one<{ review: string | null }>(`select review from post where id=$1`, [postId]);
  await q(`update post set review='approved' where id=$1`, [postId]);
  approvedNotice(ws, postId, p?.review, userId).catch(() => {});
}

// Запобіжник від дублів у календарі: той самий час (±5 хв) у ту саму мережу або той самий текст, уже
// запланований чи опублікований. Не мовчазна заборона - 409 з поясненням, кабінет питає «все одно?».
async function slotClash(ws: string, postId: string, at: unknown, force: boolean): Promise<{ error: string; conflict: true } | null> {
  if (force || !at) return null;
  const d = new Date(String(at));
  if (isNaN(d.getTime())) return null;
  const p = await one<{ channels: any }>(`select channels from post where id=$1`, [postId]);
  const nets = enabledNets(p?.channels);
  const list = await scheduleConflicts(ws, postId, d, nets.length ? nets : ["telegram"]);
  if (!list.length) return null;
  const tzr = await one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key='timezone'`, [ws]);
  const tz = tzr?.content || "Europe/Kyiv";
  const fmt = (iso: string) => new Intl.DateTimeFormat("uk-UA", { timeZone: tz, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const label = (n: string) => ({ telegram: "Telegram", threads: "Threads", instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn" } as Record<string, string>)[n] || n;
  return { conflict: true, error: "Схоже на дубль: " + describeConflicts(list, fmt, label, (id) => "#" + id.slice(0, 8)).join("; ") + "." };
}

app.put("/api/schedule/:id", async (req: any, reply) => {
  if (!(await slotOwned(req.params.id, req.user.workspace_id))) return reply.code(404).send({ error: "слот не знайдено" });
  const sp = await one<{ post_id: string | null }>(`select post_id from schedule_slot where id=$1`, [req.params.id]);
  if (sp?.post_id) {
    const clash = await slotClash(req.user.workspace_id, sp.post_id, req.body?.scheduledAt, req.body?.force === true);
    if (clash) return reply.code(409).send(clash);
  }
  // переносити можна лише те, що ще не пішло: posted/posting не «воскрешаємо» - це друга публікація
  const r = await one<{ id: string }>(
    `update schedule_slot set scheduled_at=$2, status='planned', retry_at=null, attempts=0, updated_at=now() where id=$1 and status in ('planned','failed') returning id`,
    [req.params.id, req.body?.scheduledAt ?? null]);
  if (!r) return reply.code(409).send({ error: "Слот уже опубліковано - перенести не можна. Заплануй пост заново зі Студії." });
  if (sp?.post_id) await approveScheduled(req.user.workspace_id, sp.post_id, req.user.id);
  return { ok: true };
});

app.delete("/api/schedule/:id", async (req: any, reply) => {
  if (!(await slotOwned(req.params.id, req.user.workspace_id))) return reply.code(404).send({ error: "слот не знайдено" });
  await q(`delete from schedule_slot where id=$1`, [req.params.id]);
  return { ok: true };
});

// авто-розподіл затверджених постів за розкладом зі Стратегії (дні + час).
// Перекладає лише ті пости, які сам і розставляє; решта запланованого лишається на своїх місцях.
app.post("/api/schedule/auto", async (req: any) => {
  const ws = req.user.workspace_id;
  // 1) затверджені фінальні пости, які ще не запощені й не в процесі
  const approved = await q<{ id: string; channels: any; rubric: string | null }>(
    `select p.id, p.channels, p.rubric from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where s.workspace_id=$1 and p.stage='final' and p.review='approved'
       and not exists(select 1 from schedule_slot ss where ss.post_id=p.id and ss.status in ('posting','posted'))
     order by p.created_at`, [ws]);
  // ...і ще не опубліковані в УСІ свої мережі. Публікація «зараз» (кабінет, бот, Mini App, Claude)
  // слота не має, тож фільтр лише за слотами пропускав такі пости: вони займали перші дні розкладу,
  // а свіжі затверджені їхали в кінець. Частково опублікований пост лишається - автопостер добʼє решту.
  const sentRows = approved.length ? await q<{ post_id: string; net: string }>(
    `select distinct post_id, net from post_published where post_id = any($1)`, [approved.map((u) => u.id)]) : [];
  const sentBy = new Map<string, Set<string>>();
  for (const r of sentRows) { if (!sentBy.has(r.post_id)) sentBy.set(r.post_id, new Set()); sentBy.get(r.post_id)!.add(r.net); }
  const units = approved.filter((u) => {
    const sent = sentBy.get(u.id);
    if (!sent || !sent.size) return true;
    const nets = enabledNets(u.channels);
    return nets.length > 0 && nets.some((k) => !sent.has(k));
  });
  // 2) прибрати заплановані слоти ЛИШЕ цих постів - і старі plan-based, і post-based. Решта (частково
  // опублікований пост, що чекає другої мережі; ще не затверджений, поставлений руками) стоїть, де стояла:
  // раніше стирались усі, а поверталась тільки частина - пости мовчки зникали з календаря.
  const planned = await q<{ id: string; post_id: string; scheduled_at: string | null; channels: any; pch: any }>(
    `select ss.id, p.id as post_id, ss.scheduled_at, ss.channels, p.channels as pch from schedule_slot ss
       left join plan_item pi on pi.id=ss.plan_item_id
       join post p on p.id=coalesce(ss.post_id, pi.post_id)
       join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where s.workspace_id=$1 and ss.status='planned'`, [ws]);
  const unitIds = new Set(units.map((u) => u.id));
  const moving = planned.filter((s) => unitIds.has(s.post_id)), keptSlots = planned.filter((s) => !unitIds.has(s.post_id));
  if (moving.length) await q(`delete from schedule_slot where status='planned' and id = any($1)`, [moving.map((s) => s.id)]);
  const kept = keptSlots.filter((s) => s.scheduled_at).map((s) => ({ at: new Date(s.scheduled_at!).getTime(), nets: slotNets(s.channels, s.pch) }));
  // типово Telegram для постів без обраних мереж (явно - щоб autopost мав куди публікувати, не тихо)
  if (units.length) await q(`update post set channels=$2 where id = any($1) and (channels is null or channels = '{}'::jsonb)`,
    [units.map((u) => u.id), JSON.stringify({ telegram: { on: true } })]);
  // 3) розклад зі Стратегії: дні (best_days) + час (times). Фолбек: щодня, 11:00.
  const strat = await one<{ data: any }>(`select data from strategy where workspace_id=$1`, [ws]);
  const DMAP: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  const bestDays: number[] = Array.isArray(strat?.data?.best_days)
    ? strat!.data.best_days.map((d: string) => DMAP[String(d).toLowerCase().slice(0, 3)]).filter((x: any) => x != null) : [];
  let times: string[] = Array.isArray(strat?.data?.times)
    ? strat!.data.times.map((t: any) => String(t)).filter((t: string) => /^\d{1,2}:\d{2}$/.test(t)) : [];
  if (!times.length) times = ["11:00"];
  // часовий пояс воркспейсу - щоб час публікацій був «стінним» у поясі користувача
  const tzRow = await one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key='timezone'`, [ws]);
  const tz = tzRow?.content || "Europe/Kyiv";
  // 3.4) ритм каналів (спадкування «як у бренду»): мережа з власним ритмом отримує ОКРЕМИЙ слот
  // на свій день/час (+фільтр рубрик); решта мереж їдуть спільним слотом, як раніше.
  let rhythm: Record<string, { days?: number[]; time?: string; times?: string[]; rubrics?: string[] }> = {};
  try {
    const rr = await one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key='channel_rhythm'`, [ws]);
    rhythm = JSON.parse(rr?.content || "{}") || {};
  } catch { rhythm = {}; }
  const hasCustom = (n: string) => { const r = rhythm[n]; return !!(r && ((r.days && r.days.length) || r.time || (r.times && r.times.length) || (r.rubrics && r.rubrics.length))); };
  // ⏰ найкращий час з власних даних: мережа без СВОГО ритму (свій ритм - рішення людини, його не
  // чіпаємо), по якій статистики досить, отримує окремий слот у свою найкращу годину того ж дня.
  // Акаунт - той, яким пост вийде (один обраний або основний); кілька обраних - час мережі разом.
  const btItems = (await bestTimeAuto(ws)) ? (await bestTimesFor(ws)).items : [];
  const mains = btItems.length ? await mainAccountIds(ws) : ({} as Record<string, string>);
  const learnedTimes = (u: { channels: any }, n: string): string[] => {
    if (!btItems.length) return [];
    const accs = postAccounts(u.channels, n);
    const acc = accs.length === 1 ? accs[0] : accs.length ? null : ((mains as any)[n] || null);
    return timesFor(btItems, n, acc);
  };
  const btIdx: Record<string, number> = {};      // ротація найкращих часів мережі між постами
  const btUsed = new Set<string>();               // «мережа|день|час» - двох постів в одну мережу на ту саму хвилину не ставимо
  const bestUsed: Record<string, string[]> = {};  // для відповіді: які часи поставлено з власних даних
  const pickLearned = (n: string, dayKey: string, list: string[]): string => {
    const start = btIdx[n] || 0; btIdx[n] = start + 1;
    for (let i = 0; i < list.length; i++) { const t = list[(start + i) % list.length]; if (!btUsed.has(`${n}|${dayKey}|${t}`)) return t; }
    // усі найкращі часи цього дня вже зайняті цією мережею - наступний вільний через 90 хв
    let [h, m] = list[start % list.length].split(":").map(Number);
    for (let k = 0; k < 12; k++) { m += 90; h += Math.floor(m / 60); m %= 60; h %= 24; const t = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`; if (!btUsed.has(`${n}|${dayKey}|${t}`)) return t; }
    return list[0];
  };
  const rhIdx: Record<string, number> = {}; // кілька часів мережі → ротація між ПОСТАМИ (2-3 слоти/день у Threads)
  // скільки постів припадає на день у цьому розподілі (для мереж зі своїм ритмом, де часів менше)
  let perDayHint = 1;
  let count = 0;
  // розкласти один пост від базової дати (Y,Mo,D): спільний слот для мереж-спадкоємців + окремі за ритмами
  const placePost = async (u: { id: string; channels: any; rubric: string | null }, Y: number, Mo: number, D: number, baseTime: string): Promise<void> => {
    const ch = u.channels && Object.keys(u.channels).length ? u.channels : { telegram: { on: true } };
    const nets = Object.keys(ch).filter((k) => ch[k] && ch[k].on);
    const custom = nets.filter(hasCustom);
    const learned = new Map<string, string[]>();
    for (const n of nets) if (!custom.includes(n)) { const t = learnedTimes(u, n); if (t.length) learned.set(n, t); }
    const inherit = nets.filter((n) => !custom.includes(n) && !learned.has(n));
    const place = (d: Date, on: string[]) => freeAt(d.getTime() > Date.now() ? d : new Date(Date.now() + 10 * 60 * 1000), on, kept);
    const [bh, bm] = baseTime.split(":").map(Number);
    if (inherit.length || (!custom.length && !learned.size)) {
      // channels=null коли підмножина = всі мережі поста (легасі-поведінка, нічого не змінюється)
      const subset = custom.length || learned.size ? JSON.stringify(Object.fromEntries(inherit.map((n) => [n, { on: true }]))) : null;
      const dd = place(zonedToUtc(Y, Mo, D, bh, bm, tz), inherit.length ? inherit : ["telegram"]);
      await q(`insert into schedule_slot(post_id, scheduled_at, status, channels) values($1,$2,'planned',$3)`, [u.id, dd.toISOString(), subset]);
      count++;
    }
    const dayKey = `${Y}-${Mo}-${D}`;
    for (const [n, list] of learned) {
      const t = pickLearned(n, dayKey, list);
      btUsed.add(`${n}|${dayKey}|${t}`);
      (bestUsed[n] ||= []).includes(t) || bestUsed[n].push(t);
      const [h, m] = t.split(":").map(Number);
      const dd = place(zonedToUtc(Y, Mo, D, h, m, tz), [n]);
      await q(`insert into schedule_slot(post_id, scheduled_at, status, channels) values($1,$2,'planned',$3)`,
        [u.id, dd.toISOString(), JSON.stringify({ [n]: { on: true } })]);
      count++;
    }
    for (const n of custom) {
      const r = rhythm[n] || {};
      // фільтр рубрик: ця мережа бере лише свої рубрики (пост без рубрики проходить завжди)
      if (r.rubrics && r.rubrics.length && u.rubric && !r.rubrics.map((x) => String(x).toLowerCase()).includes(String(u.rubric).toLowerCase())) continue;
      // найближчий дозволений день ритму, починаючи з базової дати
      const base = new Date(Date.UTC(Y, Mo - 1, D, 12));
      let dTgt = base;
      if (r.days && r.days.length) {
        for (let off = 0; off < 7; off++) { const c = new Date(base); c.setUTCDate(c.getUTCDate() + off); if (r.days.includes(c.getUTCDay())) { dTgt = c; break; } }
      }
      const okT = (x: any) => /^\d{1,2}:\d{2}$/.test(String(x || ""));
      const listT = (Array.isArray(r.times) ? r.times.filter(okT).map(String) : []);
      if (!listT.length && okT(r.time)) listT.push(String(r.time));
      if (perDayHint > listT.length && perDayHint > 1) { const sp = spreadTimes(perDayHint); listT.splice(0, listT.length, ...sp); }
      const t = listT.length ? listT[(rhIdx[n] || 0) % listT.length] : baseTime;
      rhIdx[n] = (rhIdx[n] || 0) + 1;
      const [h, m] = t.split(":").map(Number);
      const dd = place(zonedToUtc(dTgt.getUTCFullYear(), dTgt.getUTCMonth() + 1, dTgt.getUTCDate(), h, m, tz), [n]);
      await q(`insert into schedule_slot(post_id, scheduled_at, status, channels) values($1,$2,'planned',$3)`,
        [u.id, dd.toISOString(), JSON.stringify({ [n]: { on: true } })]);
      count++;
    }
  };
  // 3.5) пости, привʼязані до слотів ПЛАНУ, стають САМЕ на дату свого слота (перший час зі стратегії)
  let rest = units;
  if (units.length) {
    const withSlot = await q<{ post_id: string; slot_date: string }>(
      `select post_id, slot_date::text as slot_date from plan_slot
       where workspace_id=$1 and post_id = any($2) and status in ('drafted','approved','scheduled')`,
      [ws, units.map((u) => u.id)]);
    const slotByPost = new Map(withSlot.map((r) => [r.post_id, r.slot_date]));
    for (const u of units.filter((x) => slotByPost.has(x.id))) {
      const [Y, Mo, D] = String(slotByPost.get(u.id)).slice(0, 10).split("-").map(Number);
      await placePost(u, Y, Mo, D, times[0]);
      await q(`update plan_slot set status='scheduled' where post_id=$1 and status in ('drafted','approved')`, [u.id]);
    }
    rest = units.filter((x) => !slotByPost.has(x.id));
  }
  // 4) РІВНОМІРНИЙ розподіл: спершу ПО ОДНОМУ посту на кожен дозволений день горизонту,
  //    і лише коли днів забракло - друге коло (2-й пост/день з іншим часом). Так 9 постів
  //    лягають на 9 різних днів, а не стосом 6 в один день, коли best_days вузькі, а часів багато.
  const tzToday = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).split("-").map(Number);
  const cursor = new Date(Date.UTC(tzToday[0], tzToday[1] - 1, tzToday[2], 12, 0, 0)); // календарний курсор (полудень UTC, без DST-стрибків)
  const dayDates: { Y: number; Mo: number; D: number }[] = [];
  for (let off = 1; off <= 120 && dayDates.length < Math.max(rest.length, 1); off++) {
    const c = new Date(cursor); c.setUTCDate(c.getUTCDate() + off);
    if (bestDays.length && !bestDays.includes(c.getUTCDay())) continue;
    dayDates.push({ Y: c.getUTCFullYear(), Mo: c.getUTCMonth() + 1, D: c.getUTCDate() });
  }
  // Постів на день більше, ніж часів у стратегії → часи розкладаються рівномірно 08:00-22:00
  // (8/день = кожні 2 години), інакше друге коло сідало б на ТОЙ САМИЙ час і пости злипались.
  const perDay = dayDates.length ? Math.ceil(rest.length / dayDates.length) : 1;
  perDayHint = perDay;
  const dayTimes = perDay > times.length ? spreadTimes(perDay) : times;
  for (let idx = 0; idx < rest.length && dayDates.length; idx++) {
    const day = dayDates[idx % dayDates.length];
    const pass = Math.floor(idx / dayDates.length); // 0 = перший пост дня, 1 = другий тощо
    await placePost(rest[idx], day.Y, day.Mo, day.D, dayTimes[pass % dayTimes.length]);
  }
  // пост, якому нового місця не знайшлось (рубрику жодна з його мереж не бере), повертається на старе
  if (moving.length) {
    const has = new Set((await q<{ post_id: string }>(`select distinct post_id from schedule_slot where status='planned' and post_id = any($1)`, [[...unitIds]])).map((r) => r.post_id));
    for (const s of moving) if (!has.has(s.post_id)) {
      await q(`insert into schedule_slot(post_id, scheduled_at, status, channels) values($1,$2,'planned',$3)`, [s.post_id, s.scheduled_at, s.channels ? JSON.stringify(s.channels) : null]);
      kept.push({ at: 0, nets: [] });
    }
  }
  return { ok: true, count, kept: kept.length, bestTime: bestUsed };
});

// ===================== ТРАНСКРИБАЦІЯ (Fireflies) =====================
async function transConfig(ws: string) {
  return one<{ provider: string; api_key: string | null; webhook_token: string | null; webhook_secret: string | null; auto_run: boolean | null }>(
    `select provider, api_key, webhook_token, webhook_secret, auto_run from transcription_config where workspace_id=$1`, [ws]);
}
app.get("/api/integrations/transcription", async (req: any) => {
  const ws = req.user.workspace_id;
  let c = await transConfig(ws);
  if (c && !c.webhook_token) { // згенерувати токен для рядків, створених до фічі вебхуків
    await q(`update transcription_config set webhook_token=$2 where workspace_id=$1`, [ws, auth.newToken()]);
    c = await transConfig(ws);
  }
  return {
    provider: c?.provider || "fireflies",
    hasKey: !!(c && c.api_key),
    webhookUrl: c?.webhook_token ? `${env.appBaseUrl}/api/webhooks/fireflies/${c.webhook_token}` : "",
    hasSecret: !!(c && c.webhook_secret),
    autoRun: !!(c && c.auto_run),
  };
});
app.put("/api/integrations/transcription", async (req: any) => {
  const ws = req.user.workspace_id;
  // «Без підпису»: прибрати секрет → вебхук приймається лише за токеном в URL (надійніше, ніж матчити секрет із Fireflies)
  if (req.body?.clearSecret === true) { await q(`update transcription_config set webhook_secret=null, updated_at=now() where workspace_id=$1`, [ws]); return { ok: true }; }
  const key = String(req.body?.apiKey ?? "").trim();
  const secret = String(req.body?.webhookSecret ?? "").trim();
  // Поля, яких немає в запиті, лишаються як були: дві форми кабінету шлють різні набори полів, і
  // раніше збереження однієї скидало провайдера на Fireflies, а другої - вимикало авто-генерацію
  const autoRun = req.body?.autoRun == null ? null : (req.body.autoRun === true || req.body.autoRun === "true");
  const provider = ["fireflies", "grain", "meetgeek"].includes(String(req.body?.provider)) ? String(req.body.provider) : null;
  await q(`insert into transcription_config(workspace_id, provider, api_key, webhook_secret, auto_run, webhook_token, updated_at)
           values($1, coalesce($6,'fireflies'), nullif($2,''), nullif($3,''), coalesce($4,false), $5, now())
           on conflict (workspace_id) do update set
             provider = coalesce($6, transcription_config.provider),
             api_key = case when $2 <> '' then $2 else transcription_config.api_key end,
             webhook_secret = case when $3 <> '' then $3 else transcription_config.webhook_secret end,
             auto_run = coalesce($4, transcription_config.auto_run),
             webhook_token = coalesce(transcription_config.webhook_token, $5),
             updated_at=now()`,
    [ws, key, secret, autoRun, auth.newToken(), provider]);
  return { ok: true };
});
app.get("/api/transcription/list", async (req: any, reply) => {
  const c = await transConfig(req.user.workspace_id);
  if (!c?.api_key) return reply.code(400).send({ error: "Спершу додайте API-ключ транскрибатора у Налаштуваннях" });
  try { return await transMod(c.provider).listTranscripts(c.api_key); }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
});
app.post("/api/transcription/import", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const c = await transConfig(ws);
  if (!c?.api_key) return reply.code(400).send({ error: "Спершу додайте API-ключ транскрибатора" });
  let t: { title: string; text: string };
  try { t = await transMod(c.provider).getTranscript(c.api_key, String(req.body?.id ?? "")); }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
  if (!t.text) return reply.code(400).send({ error: "Порожній транскрипт" });
  const src = await one<{ id: string }>(`insert into source(workspace_id, origin, title, transcript) values($1,$4,$2,$3) returning id`, [ws, t.title, t.text, c.provider || "fireflies"]);
  const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src!.id]);
  await logEvent("info", "transcription", `імпорт Fireflies: ${t.title}`, null, req.user.id);
  return { sourceId: src!.id, runId: run!.id, title: t.title };
});

// вебхук Fireflies: «зустріч готова» -> автоімпорт джерела (+ опційно автопілот).
// Поза auth: маршрутизація через per-workspace токен у URL, автентичність - HMAC-підпис.
// вебхуки Telegram-ботів (auth-exempt). Спільний бот: виведений секрет і в шляху, і в заголовку.
// ВЛАСНИЙ бот: у шляху лише id бота, секрет (свій для кожного бота) - тільки в заголовку, бо адресу
// вебхука власник бота бачить (getWebhookInfo), а заголовок ні. Раніше всі боти ділили один секрет
// у шляху, тож власник будь-якого бота міг підробляти апдейти від імені інших людей.
// 🤖 Апдейти, які пересилає СВІЙ бот людини (tg_relay): у шляху id бота, секрет - лише в заголовку (адресу
// людина вставляє у .env свого бота). Відповідаємо одразу; handled завжди 0 - чатів людини ми не ведемо.
app.post("/api/webhooks/telegram/relay/:botId", async (req: any, reply) => {
  const botId = String(req.params.botId || "");
  if (!/^\d{3,20}$/.test(botId)) return reply.code(404).send({ error: "not found" });
  if (!sameSecret(req.headers["x-telegram-bot-api-secret-token"], relaySecret(botId))) return reply.code(401).send({ error: "bad secret" });
  try { const r = await onRelayUpdate(botId, req.body || {}); return { ok: true, received: 1, handled: 0, did: r.did, clients: r.clients }; }
  catch (e: any) { await logEvent("warn", "tgrelay", "апдейт від свого бота не оброблено: " + String(e.message).slice(0, 160)); return reply.code(500).send({ ok: false }); }
});
app.post("/api/webhooks/telegram/bot/:botId", async (req: any, reply) => {
  const botId = String(req.params.botId || "");
  if (!/^\d{3,20}$/.test(botId)) return reply.code(404).send({ error: "not found" });
  if (!sameSecret(req.headers["x-telegram-bot-api-secret-token"], hookSecret(`bot:${botId}`))) return reply.code(403).send({ error: "bad secret" });
  const token = await ownBotToken(botId);
  if (!token) return { ok: true, ignored: true }; // бот відвʼязаний - апдейт нікому обробляти
  handleUpdate(req.body, token).catch(() => {});
  return { ok: true };
});
app.post("/api/webhooks/telegram/:secret", async (req: any, reply) => {
  const want = hookSecret(sharedHookKind());
  if (!sameSecret(req.params.secret, want)) return reply.code(404).send({ error: "not found" });
  if (!sameSecret(req.headers["x-telegram-bot-api-secret-token"], want)) return reply.code(403).send({ error: "bad secret" });
  handleUpdate(req.body).catch(() => {});
  return { ok: true };
});

// 📥 ВЛАСНИЙ ТРАНСКРИБАТОР (Vymova тощо): зустріч приходить ЦІЛКОМ у тілі запиту.
//
// Три речі, які тут вирішені свідомо:
//  1. `bodyLimit` 10 МБ на цей роут. Глобальний ліміт Fastify - 1 МБ, тобто тригодинна зустріч
//     упиралась би в 413, і відправник вважав би це збоєм. Ліміт саме пороутовий, щоб решта API
//     лишалась захищеною від велетенських тіл.
//  2. Відповідаємо 200 ЯКОМОГА ШВИДШЕ. Відправник дає 30с на спробу і має лише 3 ретраї без
//     черги - якщо тримати зʼєднання довше, подія втрачається назавжди. Тож усе важке
//     (генерація постів) іде у фон уже після відповіді.
//  3. Дублікат - НЕ перезапис. Специфікація радить перезаписувати, але у нас із матеріалу вже
//     могли народитись пости; затерти текст під ними - це рівно той баг, який ми лікували в
//     щоденнику. Повтор означає «перша відповідь загубилась у мережі», а дані фінальні - тож
//     ідемпотентний no-op чесніший за перезапис.
app.post("/api/webhooks/meeting/:token", { bodyLimit: 10 * 1024 * 1024 }, async (req: any, reply) => {
  const cfg = await one<{ workspace_id: string; meeting_secret: string | null; meeting_auto: boolean | null }>(
    `select workspace_id, meeting_secret, meeting_auto from transcription_config where meeting_token=$1`, [req.params.token]);
  if (!cfg) return reply.code(404).send({ error: "unknown webhook" });

  // Підпис - опційний: базовий захист це довгий токен в URL (так працює Vymova). Якщо відправник
  // уміє слати HMAC - вмикаємо повноцінну автентифікацію тіла.
  if (cfg.meeting_secret) {
    const raw = req.rawBody || "";
    const expected = createHmac("sha256", cfg.meeting_secret).update(raw).digest("hex");
    const got = String(req.headers["x-vymova-signature"] || req.headers["x-signature"] || req.headers["x-hub-signature"] || "").replace(/^sha256=/, "");
    const gb = Buffer.from(got), eb = Buffer.from(expected);
    if (!(gb.length === eb.length && timingSafeEqual(gb, eb))) {
      await logEvent("warn", "meeting", "вебхук: невірний підпис", null);
      return reply.code(401).send({ error: "bad signature" });
    }
  }

  const norm = normalizeMeeting(req.body, (t) => createHash("sha256").update(t).digest("hex").slice(0, 32));
  if ("ignore" in norm) return { ok: true, ignored: norm.ignore };

  // Відправник заявляє SHA-256 транскрипта - звіряємо. Це ловить обрізаний посеред дороги
  // transcript при цілому JSON (сам по собі побитий JSON упав би раніше на парсингу).
  // ⚠️ НЕ фатально й свідомо: у відправника 4xx означає «відкласти назавжди», тож
  // відповідати помилкою на розбіжність, яку могла дати навіть різниця в переносах рядків,
  // означало б втратити зустріч. Краще прийняти і лишити слід у журналі.
  if (norm.senderSha) {
    const mine = createHash("sha256").update(norm.rawTranscript, "utf8").digest("hex");
    if (mine !== norm.senderSha.toLowerCase())
      await logEvent("warn", "meeting", `хеш транскрипта не збігся із заявленим (наш ${mine.slice(0, 12)}…, заявлений ${norm.senderSha.slice(0, 12)}…) - зустріч прийнято, але вміст міг доїхати не цілим`, null);
  }

  // Вставка з вбудованою перевіркою дубля ОДНИМ запитом: два ретраї, що прийшли одночасно,
  // інакше могли б обидва пройти повз `select` і створити два матеріали.
  // Перевіряємо не лише новий ключ, а й запасні (`altIds`): зустріч могла лягти ще під
  // `file_name`, і без цього її повторна доставка створила б копію.
  // Збереження - той самий шлях, що й у погодинної звірки (`saveMeeting`): дедуплікація мусить
  // працювати однаково, звідки б зустріч не приїхала, інакше push і pull створювали б по копії.
  const r = await saveMeeting(norm, {
    insertSource: async (title, text, key, altKeys) => {
      const row = await one<{ id: string }>(
        `insert into source(workspace_id, origin, title, transcript, external_id)
         select $1,'meeting',$2,$3,$4
         where not exists (select 1 from source where workspace_id=$1 and external_id=any($5))
         returning id`, [cfg.workspace_id, title, text, key, altKeys]);
      return row?.id ?? null;
    },
    startRun: async (sourceId) => {
      const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [sourceId]);
      return run!.id;
    },
    log: (lvl, msg, meta) => logEvent(lvl, "meeting", msg, meta as any),
    // Lite-прохід ~40-60с - НЕ в межах запиту: відправник має 30с і без черги втратить подію,
    // якщо ми не встигнемо відповісти
    generate: cfg.meeting_auto !== false
      ? (runId) => { generatePostsOnePass(runId, 3).catch((e: any) => logEvent("error", "meeting", `авто-генерація: ${e.message}`, { runId })); }
      : undefined,
  });
  if (r.duplicate) return { ok: true, duplicate: true };
  return { ok: true, id: r.id, autopilot: cfg.meeting_auto !== false };
});

// ---- налаштування приймача (адреса, секрет, авто-генерація) ----
app.get("/api/integrations/meeting", async (req: any) => {
  const ws = req.user.workspace_id;
  let c = await one<{ meeting_token: string | null; meeting_secret: string | null; meeting_auto: boolean }>(
    `select meeting_token, meeting_secret, meeting_auto from transcription_config where workspace_id=$1`, [ws]);
  if (!c?.meeting_token) {
    await q(`insert into transcription_config(workspace_id, meeting_token) values($1,$2)
             on conflict (workspace_id) do update set meeting_token=coalesce(transcription_config.meeting_token, excluded.meeting_token)`,
      [ws, auth.newToken()]);
    c = await one(`select meeting_token, meeting_secret, meeting_auto from transcription_config where workspace_id=$1`, [ws]);
  }
  const n = await one<{ c: string }>(`select count(*)::text c from source where workspace_id=$1 and origin='meeting'`, [ws]);
  const p = await one<{ meeting_pull_url: string | null; meeting_pull_token: string | null; meeting_pull_after: string; meeting_pull_at: string | null }>(
    `select meeting_pull_url, meeting_pull_token, meeting_pull_after, meeting_pull_at from transcription_config where workspace_id=$1`, [ws]);
  return {
    url: `${env.appBaseUrl}/api/webhooks/meeting/${c!.meeting_token}`,
    hasSecret: !!c!.meeting_secret,
    auto: c!.meeting_auto !== false,
    imported: +(n?.c || 0),
    // ⚠️ сам токен звірки назовні НЕ віддається - лише «задано чи ні»
    pull: { url: p?.meeting_pull_url || "", hasToken: !!p?.meeting_pull_token,
            after: Number(p?.meeting_pull_after || 0), at: p?.meeting_pull_at || null },
  };
});

app.put("/api/integrations/meeting", async (req: any) => {
  const ws = req.user.workspace_id;
  if (req.body?.rotate === true) {
    // перевипуск: стара адреса вмирає одразу - саме тому вона й має бути довгою і секретною
    await q(`update transcription_config set meeting_token=$2, updated_at=now() where workspace_id=$1`, [ws, auth.newToken()]);
    return { ok: true };
  }
  if (typeof req.body?.auto === "boolean")
    await q(`update transcription_config set meeting_auto=$2, updated_at=now() where workspace_id=$1`, [ws, req.body.auto]);
  if (req.body?.clearSecret === true)
    await q(`update transcription_config set meeting_secret=null, updated_at=now() where workspace_id=$1`, [ws]);
  else if (typeof req.body?.secret === "string" && req.body.secret.trim())
    await q(`update transcription_config set meeting_secret=$2, updated_at=now() where workspace_id=$1`, [ws, req.body.secret.trim()]);
  if (typeof req.body?.pullUrl === "string")
    await q(`update transcription_config set meeting_pull_url=$2, updated_at=now() where workspace_id=$1`, [ws, req.body.pullUrl.trim()]);
  if (typeof req.body?.pullToken === "string" && req.body.pullToken.trim())
    await q(`update transcription_config set meeting_pull_token=$2, updated_at=now() where workspace_id=$1`, [ws, req.body.pullToken.trim()]);
  if (req.body?.clearPull === true)
    await q(`update transcription_config set meeting_pull_url=null, meeting_pull_token=null, updated_at=now() where workspace_id=$1`, [ws]);
  // курсор скидається окремо: це «перепройти архів заново», а не побічний ефект збереження полів
  if (req.body?.resetCursor === true)
    await q(`update transcription_config set meeting_pull_after='0' where workspace_id=$1`, [ws]);
  return { ok: true };
});

// 🔄 звірка: перевірка зʼєднання і прохід на вимогу (щоб не чекати годину)
app.post("/api/integrations/meeting/pull", async (req: any, reply) => {
  const ws = req.user.workspace_id;
  const c = await one<any>(
    `select workspace_id, meeting_pull_url, meeting_pull_token, meeting_pull_after, meeting_auto
       from transcription_config where workspace_id=$1`, [ws]);
  const url = String(req.body?.url || c?.meeting_pull_url || "").trim();
  const token = String(req.body?.token || "").trim() || c?.meeting_pull_token || "";
  if (!url || !token) return reply.code(400).send({ error: "Спершу вкажи адресу хмари й токен" });
  try {
    if (req.body?.testOnly) return { ok: true, message: await testPull(url, token) };
    const r = await pullOnce({ ...c, meeting_pull_url: url, meeting_pull_token: token });
    return { ok: true, message: r.added
      ? `✅ Забрано нових зустрічей: ${r.added} (переглянуто ${r.seen}, курсор ${r.cursor})`
      : `✅ Нового немає (переглянуто ${r.seen}, курсор ${r.cursor})` };
  } catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

app.post("/api/webhooks/fireflies/:token", async (req: any, reply) => {
  const cfg = await one<{ workspace_id: string; api_key: string | null; webhook_secret: string | null; auto_run: boolean | null }>(
    `select workspace_id, api_key, webhook_secret, auto_run from transcription_config where webhook_token=$1`, [req.params.token]);
  if (!cfg) return reply.code(404).send({ error: "unknown webhook" });
  if (cfg.webhook_secret) {
    const raw = req.rawBody || "";
    const expected = createHmac("sha256", cfg.webhook_secret).update(raw).digest("hex");
    const got = String(req.headers["x-hub-signature"] || "").replace(/^sha256=/, "");
    const gb = Buffer.from(got), eb = Buffer.from(expected);
    const okSig = gb.length === eb.length && timingSafeEqual(gb, eb);
    if (!okSig) {
      await logEvent("warn", "transcription", `вебхук: невірний підпис (rawLen=${raw.length}, hdr=${req.headers["x-hub-signature"] ? "є" : "нема"}, got=${got.slice(0, 10)}, exp=${expected.slice(0, 10)})`, null);
      return reply.code(401).send({ error: "bad signature" });
    }
  }
  const body = req.body || {};
  if (body.eventType && body.eventType !== "Transcription completed") return { ok: true, ignored: true };
  const meetingId = String(body.meetingId || body.meeting_id || body.id || (body.data && (body.data.meetingId || body.data.id)) || "");
  if (!meetingId) { await logEvent("warn", "transcription", "вебхук без meetingId (тест-пінг?) payload=" + JSON.stringify(body).slice(0, 250), null); return { ok: true, note: "no meetingId" }; }
  if (!cfg.api_key) return reply.code(400).send({ error: "no api key" });
  const dup = await one(`select id from source where workspace_id=$1 and external_id=$2`, [cfg.workspace_id, meetingId]);
  if (dup) return { ok: true, duplicate: true };
  try {
    const t = await fireflies.getTranscript(cfg.api_key, meetingId);
    if (!t.text) return { ok: true, empty: true };
    const src = await one<{ id: string }>(`insert into source(workspace_id,origin,title,transcript,external_id) values($1,'fireflies',$2,$3,$4) returning id`,
      [cfg.workspace_id, t.title, t.text, meetingId]);
    const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src!.id]);
    await logEvent("info", "transcription", `вебхук-імпорт: ${t.title}`, { runId: run!.id });
    if (cfg.auto_run) {
      // автопілот довгий (~2-3 хв) - у фоні, щоб вебхук одразу повернув 200 і Fireflies не ретраїв
      (async () => {
        try { for (const s of STEP_ORDER) await executeStep(run!.id, s as StepKey); await logEvent("info", "autopilot", "вебхук-автопілот: готово", { runId: run!.id }); }
        catch (e: any) { await logEvent("error", "autopilot", `вебхук-автопілот: ${e.message}`, { runId: run!.id }); }
      })();
    }
    return { ok: true, runId: run!.id, autopilot: !!cfg.auto_run };
  } catch (e: any) {
    await logEvent("error", "transcription", `вебхук getTranscript: ${e.message}`, null);
    return reply.code(500).send({ error: e.message });
  }
});

// ===================== 🏢 КАБІНЕТИ (БРЕНДИ) =====================
// Одна людина - кілька кабінетів. Активний живе в СЕСІЇ (user_session.active_workspace_id), тож
// перемикання не чіпає ані юзера, ані решту роутів: усі вони читають req.user.workspace_id, який
// уже резолвиться з урахуванням членства (auth.userBySession).
const isUuid = (v: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v ?? ""));
app.get("/api/workspaces", async (req: any) => ({
  items: (await listWorkspaces(req.user.id)).map((w) => ({ ...w, role: normRole(w.role) })),
  active: req.user.workspace_id,
  home: req.user.home_workspace_id,
  role: normRole(req.user.role),   // 👥 моя роль в активному бренді - кабінет ховає те, чого вона не дозволяє
}));

// Новий бренд усередині того самого акаунта: до цього другий бренд вимагав окремої реєстрації на
// іншу пошту, що для однієї людини з кількома проєктами - зайвий обряд.
app.post("/api/workspaces", async (req: any) => {
  const title = String(req.body?.title ?? "").trim().slice(0, 60) || "Новий бренд";
  // workspace.name унікальний і технічний (у домашнього це «user:пошта») - людська назва живе в title
  const wsId = await auth.createWorkspaceWithDefaults(`ws:${req.user.id}:${Date.now()}`);
  await wsSetTitle(wsId, title);
  await addMember(wsId, req.user.id, "owner");
  await q(`update user_session set active_workspace_id=$2 where token=$1`, [req.cookies?.[COOKIE], wsId]);
  await logEvent("info", "workspace", `створено кабінет: ${title}`, null, req.user.id);
  return { ok: true, id: wsId };
});

app.post("/api/workspaces/switch", async (req: any, reply) => {
  const id = String(req.body?.id ?? "");
  if (!isUuid(id)) return reply.code(400).send({ error: "невірний кабінет" });   // гард ДО запиту: чужий формат валить uuid-колонку
  if (!(await isMember(req.user.id, id))) return reply.code(403).send({ error: "Немає доступу до цього кабінету" });
  await q(`update user_session set active_workspace_id=$2 where token=$1`, [req.cookies?.[COOKIE], id]);
  return { ok: true };
});

// Видалити бренд (не акаунт). Раніше такої дії не було взагалі, і єдина червона кнопка в
// «Небезпечній зоні» - «Видалити акаунт» - спрацювала саме там, де людина хотіла прибрати бренд.
app.post("/api/workspaces/delete", async (req: any, reply) => {
  const id = String(req.body?.id ?? "");
  if (!isUuid(id)) return reply.code(400).send({ error: "невірний кабінет" });   // гард ДО запиту
  const r = await deleteBrand(req.user.id, id, req.body?.confirm);
  if (!r.ok) return reply.code(r.status).send({ error: r.error });
  forgetCliAllowed(id);
  await logEvent("info", "workspace", `видалено бренд: ${r.title}`, null, req.user.id);
  return { ok: true };
});

app.put("/api/workspaces/title", async (req: any) => {
  // права - preHandler (manage: власник і «Повний доступ»)
  await wsSetTitle(req.user.workspace_id, String(req.body?.title ?? ""));
  return { ok: true };
});

// ===================== 👥 КОМАНДА БРЕНДУ =====================
// Обрав бренд (меню аватара) → Налаштування → «👥 Команда» → пошта й рівень доступу. Права (roles.ts)
// перевіряє preHandler; тут - самі дії. Людина з акаунтом отримує доступ одразу, без акаунта - лист-запрошення.
app.get("/api/workspaces/team", async (req: any) => {
  const ws = req.user.workspace_id;
  const role = normRole(req.user.role);
  const manage = can(role, "team");
  const t = await teamOf(ws);
  const roles = ["owner", ...ASSIGNABLE].map((k) => ({ key: k, label: ROLE_LABEL[k as Role], icon: ROLE_ICON[k as Role], hint: ROLE_HINT[k as Role] }));
  const brand = { id: ws, title: await workspaceTitle(ws), home: ws === req.user.home_workspace_id };
  const me = { id: req.user.id, email: req.user.email, role };
  if (manage) return { brand, me, manage, roles, members: t.members.map((m) => ({ ...m, you: m.user_id === req.user.id })), invites: t.invites };
  // меншим ролям - хто власник і хто я; пошти колег не показуємо (клієнт з «Переглядом» не мусить бачити всю команду)
  const members = t.members.filter((m) => m.role === "owner" || m.user_id === req.user.id)
    .map((m) => ({ user_id: m.user_id, email: m.user_id === req.user.id ? m.email : maskEmail(m.email), role: m.role, since: m.since, added_by_email: null, you: m.user_id === req.user.id }));
  return { brand, me, manage, roles, members, invites: [] };
});
app.post("/api/workspaces/invite", async (req: any, reply) => {
  if (rateLimited("invite:" + req.user.id, 20, 3600_000)) return reply.code(429).send({ error: "Забагато запрошень за годину - зачекай трохи." });
  const r = await addToTeam(req.user.workspace_id, req.user.id, req.body?.email, req.body?.role);
  if (!r.ok) return reply.code(r.status).send({ error: r.error });
  return r;
});
app.put("/api/workspaces/members/:userId", async (req: any, reply) => {
  const uid = String(req.params.userId || "");
  if (!isUuid(uid)) return reply.code(400).send({ error: "невірний користувач" });
  const r = await changeRole(req.user.workspace_id, req.user.id, uid, req.body?.role);
  if (!r.ok) return reply.code(r.status).send({ error: r.error });
  return r;
});
app.delete("/api/workspaces/members/:userId", async (req: any, reply) => {
  const uid = String(req.params.userId || "");
  if (!isUuid(uid)) return reply.code(400).send({ error: "невірний користувач" });
  if (uid === req.user.id) return reply.code(400).send({ error: "Себе не прибирають - «Покинути бренд» нижче." });
  const r = await revokeAccess(req.user.workspace_id, uid);
  if (!r.ok) return reply.code(400).send({ error: r.error });
  await logEvent("info", "team", `прибрано з бренду: ${uid}`, { ws: req.user.workspace_id }, req.user.id);
  return { ok: true };
});
app.post("/api/workspaces/invites/:id/resend", async (req: any, reply) => {
  const id = String(req.params.id || "");
  if (!isUuid(id)) return reply.code(400).send({ error: "невірне запрошення" });
  if (rateLimited("invite:" + req.user.id, 20, 3600_000)) return reply.code(429).send({ error: "Забагато листів за годину - зачекай трохи." });
  const r = await resendInvite(req.user.workspace_id, req.user.id, id);
  if (!r.ok) return reply.code(r.status).send({ error: r.error });
  return r;
});
app.delete("/api/workspaces/invites/:id", async (req: any, reply) => {
  const id = String(req.params.id || "");
  if (!isUuid(id)) return reply.code(400).send({ error: "невірне запрошення" });
  if (!(await cancelInvite(req.user.workspace_id, id))) return reply.code(404).send({ error: "Цього запрошення вже нема." });
  return { ok: true };
});
// покинути бренд (не власнику): сесія сама впаде в домашній кабінет, бот теж
app.post("/api/workspaces/leave", async (req: any, reply) => {
  const r = await leaveBrand(req.user.workspace_id, req.user.id);
  if (!r.ok) return reply.code(r.status).send({ error: r.error });
  return { ok: true };
});
// давні адреси (кабінет, відкритий до оновлення): список, доступ за поштою (= «Повний доступ», як було), відкликати
app.get("/api/workspaces/members", async (req: any) => ({
  items: (await wsMembers(req.user.workspace_id)).map((m) => ({ ...m, role: normRole(m.role) })),
  owner: can(req.user.role, "team"),
  me: req.user.id,
}));
app.post("/api/workspaces/grant", async (req: any, reply) => {
  const r = await addToTeam(req.user.workspace_id, req.user.id, req.body?.email, req.body?.role || "admin");
  if (!r.ok) return reply.code(r.status).send({ error: r.error });
  return r;
});
app.post("/api/workspaces/revoke", async (req: any, reply) => {
  const uid = String(req.body?.userId ?? "");
  if (!isUuid(uid)) return reply.code(400).send({ error: "невірний користувач" });
  const r = await revokeAccess(req.user.workspace_id, uid);
  if (!r.ok) return reply.code(400).send({ error: r.error });
  return { ok: true };
});

// ===================== 🔌 MCP: КАБІНЕТ ЯК ІНСТРУМЕНТ CLAUDE =====================
// Підписка Claude (claude.ai / десктоп / Claude Code) підключається сюди як «Custom connector» і
// отримує руки в кабінеті: прочитати бренд, покласти чернетку, опублікувати, запланувати. Наш AI
// при цьому не працює - отже, жодних витрат на генерацію. Деталі протоколу й інструменти - у mcp.ts.
//
// Роути свідомо ПОЗА /api/: кукі-хук їх не стосується (клієнт - сервер Claude, а не браузер юзера),
// автентифікація інша - токен у шляху /mcp/<64 hex> або заголовок Authorization: Bearer.
function mcpCors(reply: any) {
  // Дозволяємо будь-яке походження: автентифікація не кукою, тож CORS тут нічого не захищає, а
  // браузерні клієнти MCP (інспектор) без цього просто не працюють.
  reply.header("Access-Control-Allow-Origin", "*");
  reply.header("Access-Control-Allow-Methods", "POST, GET, DELETE, OPTIONS");
  reply.header("Access-Control-Allow-Headers", "content-type, authorization, accept, mcp-session-id, mcp-protocol-version, x-holos-token, x-socialio-token");
  reply.header("Access-Control-Expose-Headers", "mcp-session-id, mcp-protocol-version");
  reply.header("Cache-Control", "no-store");
}
async function mcpContext(req: any) {
  const hdr = String(req.headers["authorization"] || "");
  const bearer = /^bearer\s+/i.test(hdr) ? hdr.replace(/^bearer\s+/i, "").trim() : "";
  const token = String(req.params?.token || "") || bearer || String(req.headers["x-holos-token"] || req.headers["x-socialio-token"] || "") || String(req.query?.token || "");
  return resolveToken(token);
}
const mcpPost = async (req: any, reply: any) => {
  mcpCors(reply);
  if (rateLimited("mcp:" + clientIp(req), 240))
    return reply.code(429).send({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Забагато запитів - зачекай хвилину" } });
  const ctx = await mcpContext(req);
  if (!ctx) {
    // на /mcp без адреси-токена заголовок веде клієнта (Muse, ChatGPT) на вхід через OAuth
    reply.header("WWW-Authenticate", req.params?.token ? 'Bearer realm="holos"' : wwwAuthenticate(env.appBaseUrl, !!req.headers["authorization"]));
    return reply.code(401).send({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Недійсна адреса MCP. Візьми свою в кабінеті: Інструменти → Підключення до AI-сервісів." } });
  }
  let out: any = null;
  try { out = await handleBody(ctx, (req as any).body); }
  catch (e: any) {
    await logEvent("error", "mcp", e?.message || String(e), null);
    return reply.code(500).send({ jsonrpc: "2.0", id: (req as any).body?.id ?? null, error: { code: -32603, message: e?.message || "внутрішня помилка" } });
  }
  if (!out) return reply.code(202).send();           // самі лише нотифікації - відповідати нічим
  // JSON за замовчуванням; SSE - лише якщо клієнт JSON не приймає (див. wantsSse у mcp.ts)
  if (wantsSse(String(req.headers.accept || ""))) {
    reply.hijack();
    reply.raw.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive", "Access-Control-Allow-Origin": "*" });
    reply.raw.end(sseEncode(out));
    return;
  }
  return reply.type("application/json").send(out);
};
app.post("/mcp", mcpPost);
app.post("/mcp/:token", mcpPost);
// Потік «сервер→клієнт» нам не потрібен (самі нічого не ініціюємо), а специфікація прямо дозволяє
// його не підтримувати - тоді сервер відповідає 405.
const mcpGet = async (req: any, reply: any) => {
  mcpCors(reply);
  return reply.code(405).header("Allow", "POST, DELETE, OPTIONS")
    .send({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "MCP через POST (Streamable HTTP)" } });
};
app.get("/mcp", mcpGet);
app.get("/mcp/:token", mcpGet);
const mcpDelete = async (_req: any, reply: any) => { mcpCors(reply); return reply.code(204).send(); }; // сесій не тримаємо
app.delete("/mcp", mcpDelete);
app.delete("/mcp/:token", mcpDelete);
const mcpOptions = async (_req: any, reply: any) => { mcpCors(reply); return reply.code(204).send(); };
app.options("/mcp", mcpOptions);
app.options("/mcp/:token", mcpOptions);

// ---- 🔑 OAuth для конектора: Muse (Meta), ChatGPT та інші сервіси (oauthsrv.ts) ----
const wellKnown = (make: (base: string) => unknown) => async (_req: any, reply: any) => {
  mcpCors(reply);
  return make(env.appBaseUrl);
};
// клієнти питають і корінь, і адресу з шляхом ресурсу - обидві форми зі специфікації
for (const p of ["", "/mcp"]) {
  app.get("/.well-known/oauth-protected-resource" + p, wellKnown(protectedResourceMeta));
  app.get("/.well-known/oauth-authorization-server" + p, wellKnown(authServerMeta));
}
const oauthFail = (reply: any, e: any) => {
  if (!(e instanceof OAuthError)) throw e;
  return reply.code(e.status).send({ error: e.code, error_description: e.message });
};
app.post("/oauth/register", async (req: any, reply) => {
  mcpCors(reply);
  if (rateLimited("oauthreg:" + clientIp(req), 30)) return reply.code(429).send({ error: "temporarily_unavailable", error_description: "too many registrations, retry in a minute" });
  try { return reply.code(201).send(await registerClient(req.body)); } catch (e) { return oauthFail(reply, e); }
});
// токен-ендпойнт приймає форму (так велить OAuth) - парсер форми лише тут, решта сервісу її не розуміє
await app.register(async (sub) => {
  sub.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string", bodyLimit: 16 * 1024 }, (_r, body, done) =>
    done(null, Object.fromEntries(new URLSearchParams(body as string))));
  sub.post("/oauth/token", async (req: any, reply) => {
    mcpCors(reply);
    if (rateLimited("oauthtok:" + clientIp(req), 120)) return reply.code(429).send({ error: "temporarily_unavailable", error_description: "too many requests, retry in a minute" });
    try { return await tokenEndpoint(req.body, env.appBaseUrl); } catch (e) { return oauthFail(reply, e); }
  });
});
app.get("/oauth/authorize", async (req: any, reply) => {
  reply.header("Cache-Control", "no-store").header("Referrer-Policy", "no-referrer");
  const r = await checkAuthRequest(req.query || {}, env.appBaseUrl);
  if ("error" in r) return r.redirect ? reply.redirect(r.redirect) : reply.code(400).type("text/html").send(errorPage(r.error));
  const user = await auth.userBySession(req.cookies?.[COOKIE]);
  if (!user?.email_verified) {
    const next = safeNext(req.raw.url);
    if (!next) return reply.code(400).type("text/html").send(errorPage("Запит на підключення пошкоджений. Почни підключення ще раз."));
    reply.setCookie(NEXT_COOKIE, next, { ...cookieOpts, maxAge: 1800 });
    return reply.redirect("/login");
  }
  return reply.type("text/html").send(consentPage(r.ok, user.email));
});
// Рішення людини. Лише JSON з нашої сторінки: чужий сайт так запит із кукою не надішле (SameSite + Origin).
app.post("/oauth/authorize", async (req: any, reply) => {
  reply.header("Cache-Control", "no-store");
  if (req.headers.origin && req.headers.origin !== new URL(env.appBaseUrl).origin) return reply.code(403).send({ error: "Чужа сторінка" });
  const user = await auth.userBySession(req.cookies?.[COOKIE]);
  if (!user?.email_verified) return reply.code(401).send({ error: "Вхід застарів - онови сторінку й увійди ще раз" });
  const r = await checkAuthRequest(req.query || {}, env.appBaseUrl);
  if ("error" in r) return reply.code(400).send({ error: r.error });
  const iss = env.appBaseUrl.replace(/\/$/, ""), { redirectUri, state, client } = r.ok;
  if (req.body?.allow !== true) return { redirect: redirectWith(redirectUri, { error: "access_denied", state, iss }) };
  const code = await issueCode(r.ok, user.id, user.workspace_id);
  await logEvent("info", "mcp", `дозволено доступ через OAuth: ${client.name} (${new URL(redirectUri).host})`, null, user.id);
  return { redirect: redirectWith(redirectUri, { code, state, iss }) };
});

// ---- 📤 разове посилання на заливку фото (інструмент конектора media_upload_link) ----
// Claude у Cowork чи Claude Code бачить папку з фото, але передати файл через модель не може - тож
// файли йдуть сюди НАПРЯМУ з комп'ютера (curl у циклі по папці), а людина те саме посилання може
// відкрити в браузері й перетягнути фото. Живе під /mcp/, бо це продовження конектора: PIN бети
// його пропускає, кукі-сесія не потрібна. Доступ дає лише свіжий токен у шляху, і вміє він
// рівно одне - ДОДАТИ фото в медіатеку одного кабінету.
app.get("/mcp/upload/:token", async (req: any, reply) => {
  reply.header("Cache-Control", "no-store").header("X-Robots-Tag", "noindex");
  const st = await uploadLinkState(req.params.token);
  if (!st || st === "expired") return reply.code(st ? 410 : 404).type("text/html").send(uploadPageHtml({ state: st ? "expired" : "invalid" }));
  const tz = (await getSettingText(st.ws, "timezone")) || "Europe/Kyiv";
  const until = new Intl.DateTimeFormat("uk-UA", { timeZone: tz, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(st.expiresAt));
  return reply.type("text/html").send(uploadPageHtml({ state: "ok", cabinet: await workspaceTitle(st.ws), until, left: st.filesLeft }));
});

app.post("/mcp/upload/:token", async (req: any, reply) => {
  reply.header("Cache-Control", "no-store");
  const asJson = /application\/json/i.test(String(req.headers.accept || ""));
  const send = (code: number, r: UploadResult) =>
    asJson ? reply.code(code).send({ ok: r.saved.length > 0, ...r }) : reply.code(code).type("text/plain; charset=utf-8").send(uploadResultText(r));
  const fail = (code: number, error: string) => send(code, { saved: [], failed: [{ name: "", error }], left: null });
  // запит = один файл, тож папка на 200 фото плюс її повтор після обриву вміщаються з запасом
  if (rateLimited("upl:" + clientIp(req), 600)) return fail(429, "забагато запитів - зачекай хвилину");
  const token = String(req.params.token || "");
  const st = await uploadLinkState(token);
  if (!st) return fail(404, UPLOAD_TEXT.invalid);
  if (st === "expired") return fail(410, UPLOAD_TEXT.expired);
  if (!req.isMultipart()) return fail(400, UPLOAD_TEXT.notMultipart);

  const r: UploadResult = { saved: [], failed: [], left: null };
  try {
    for await (const part of req.files({ limits: { fileSize: UPLOAD_FILE_MAX } })) {
      const name = String(part.filename || "").slice(0, 200);
      // місце забирається ДО читання файлу: паралельні запити скрипта інакше разом проскочили б ліміт
      if (!(await takeUploadSlot(token))) { part.file.resume(); r.failed.push({ name, error: UPLOAD_TEXT.noSlots }); continue; }
      try {
        const buf = await part.toBuffer();
        const kind = sniffKind(buf);
        if (!kind) throw new Error(UPLOAD_TEXT.notImage);
        // відео до 20 МБ проходить і так; більші скрипт шле частинами на /chunk
        const m = await saveMedia(st.ws, { buffer: buf, mime: part.mimetype || "application/octet-stream", name, source: "upload", dedupe: true });
        // той самий файл удруге місця не зʼїдає: у медіатеці нічого не додалось
        if (m.existed) await refundUploadSlot(token);
        else {
          await markUploaded(token);
          // фото одним запитом теж рахується в байтовий бюджет посилання (раніше - лише частини)
          await q(`update upload_link set bytes_left = greatest(bytes_left - $2, 0) where token=$1`, [token, buf.length]);
        }
        r.saved.push({ id: "#" + m.id.slice(0, 8), name, dup: !!m.existed });
      } catch (e: any) {
        await refundUploadSlot(token);
        r.failed.push({ name, error: e?.code === "FST_REQ_FILE_TOO_LARGE" ? UPLOAD_TEXT.tooBig : e.message });
      }
    }
  } catch (e: any) {
    // «завеликий файл» уже записано рядком цього файлу; тут - обірване завантаження чи >10 файлів за раз
    if (e?.code !== "FST_REQ_FILE_TOO_LARGE")
      r.failed.push({ name: "", error: e?.code === "FST_FILES_LIMIT" ? "за один запит - до 10 файлів, решту надішли наступним" : e.message });
  }
  if (!r.saved.length && !r.failed.length) r.failed.push({ name: "", error: 'файл не надійшов - шли його полем file: curl -F "file=@фото.jpg"' });
  r.left = (await one<{ n: number }>(`select files_left as n from upload_link where token=$1`, [token]))?.n ?? null;
  return send(r.saved.length ? 200 : 400, r);
});

// ⬆ той самий приймач, але частинами: відео на сотні МБ одним запитом крізь nginx не пролазить.
// Протокол для curl: тіло - сирі байти шматка, ?uid=&size=&offset=, імʼя файлу в X-File-Name.
// Відповідь - рядок, який читає скрипт (і Claude): «+ отримано/розмір» - шли далі; «! N» - продовжуй
// з байта N; «✓ …» / «= …» - файл у медіатеці; «✗ …» - відмова з причиною.
app.post("/mcp/upload/:token/chunk", async (req: any, reply) => {
  reply.header("Cache-Control", "no-store");
  const asJson = /application\/json/i.test(String(req.headers.accept || ""));
  const out = (code: number, obj: Record<string, unknown>, text: string) =>
    asJson ? reply.code(code).send(obj) : reply.code(code).type("text/plain; charset=utf-8").send(text + "\n");
  if (rateLimited("uplc:" + clientIp(req), 1200)) return out(429, { error: "забагато запитів - зачекай хвилину" }, "✗ забагато запитів - зачекай хвилину");
  const token = String(req.params.token || "");
  const st = await uploadLinkState(token);
  if (!st) return out(404, { error: UPLOAD_TEXT.invalid }, "✗ " + UPLOAD_TEXT.invalid);
  if (st === "expired") return out(410, { error: UPLOAD_TEXT.expired }, "✗ " + UPLOAD_TEXT.expired);
  const a = chunkArgs(req);
  const nm = a.name || "файл";
  // ліміти перевіряємо на ПЕРШОМУ шматку: інакше 500 МБ тяглися б даремно, щоб у кінці почути «ні»
  if (a.offset === 0) {
    const lk = await one<{ files_left: number; bytes_left: string }>(`select files_left, bytes_left from upload_link where token=$1`, [token]);
    if (!lk || lk.files_left <= 0) return out(400, { error: UPLOAD_TEXT.noSlots }, `✗ ${nm}: ${UPLOAD_TEXT.noSlots}`);
    if (Number(lk.bytes_left) < a.size) return out(400, { error: UPLOAD_TEXT.noBytes }, `✗ ${nm}: ${UPLOAD_TEXT.noBytes}`);
  }
  try {
    const r = await putChunk(`link:${token}`, a.uid, a.name, a.size, a.offset, a.body, async (path) => {
      if (!(await takeUploadSlot(token, a.size))) throw new Error(UPLOAD_TEXT.noSlots);
      try {
        const m = await saveMediaFile(st.ws, path, { name: a.name, source: "upload", dedupe: true });
        // той самий файл удруге місця не зʼїдає: у медіатеці нічого не додалось
        if (m.existed) await refundUploadSlot(token, a.size); else await markUploaded(token);
        return m;
      } catch (e) { await refundUploadSlot(token, a.size); throw e; }
    });
    if (!r.done) return out(200, { ok: true, done: false, received: r.received, size: r.size }, `+ ${r.received}/${r.size} ${nm}`);
    const m = r.result;
    const left = (await one<{ n: number }>(`select files_left as n from upload_link where token=$1`, [token]))?.n ?? null;
    const id = "#" + m.id.slice(0, 8);
    const what = m.kind === "video" ? " (відео)" : "";
    return out(200, { ok: true, done: true, saved: { id, name: nm, dup: !!m.existed, kind: m.kind }, left },
      (m.existed ? `= ${nm} уже в медіатеці → ${id}` : `✓ ${nm} → ${id}${what}`) + (left !== null ? ` · лишилось місць: ${left}` : ""));
  } catch (e: any) {
    if (e instanceof ChunkError) {
      if (e.status === 409) return out(409, { error: e.message, received: e.received ?? 0 }, `! ${e.received ?? 0} ${e.message}`);
      return out(e.status, { error: e.message }, `✗ ${nm}: ${e.message}`);
    }
    return out(400, { error: e.message }, `✗ ${nm}: ${e.message}`);
  }
});

// скрипт «залий цю папку» (фото й відео, великі - частинами): curl -fsS …/sh -o f.sh && sh f.sh папка
app.get("/mcp/upload/:token/sh", async (req: any, reply) => {
  reply.header("Cache-Control", "no-store").header("X-Robots-Tag", "noindex");
  const st = await uploadLinkState(req.params.token);
  if (!st || st === "expired") return reply.code(st ? 410 : 404).type("text/plain; charset=utf-8")
    .send(`echo '✗ ${st ? UPLOAD_TEXT.expired : UPLOAD_TEXT.invalid}' >&2; exit 1\n`);
  return reply.type("text/x-shellscript; charset=utf-8").send(uploadScript(uploadUrl(String(req.params.token))));
});

// ---- керування адресою з кабінету (це вже звичайні /api/ роути під кукі-сесією) ----
app.get("/api/integrations/mcp", async (req: any) => {
  const token = await mcpTokenFor(req.user.id);
  return { connected: !!token, url: token ? mcpUrl(token) : "", lastUsed: token ? await mcpLastUsed(req.user.id) : "",
           tools: MCP_TOOLS.length, workspaces: (await listWorkspaces(req.user.id)).length,
           oauthUrl: resourceUrl(env.appBaseUrl), apps: await connectedApps(req.user.id) };
});
app.post("/api/integrations/mcp/apps/:id/revoke", async (req: any, reply) => {
  if (!(await revokeApp(req.user.id, req.params.id))) return reply.code(404).send({ error: "Підключення вже нема" });
  await logEvent("info", "mcp", "OAuth-підключення відкликано", null, req.user.id);
  return { ok: true };
});
app.post("/api/integrations/mcp/rotate", async (req: any) => {
  // перевипуск = стара адреса одразу мертва (токен зберігається один на воркспейс)
  const url = mcpUrl(await issueMcpToken(req.user.id, req.user.workspace_id));
  await logEvent("info", "mcp", "видано нову адресу MCP", null, req.user.id);
  return { ok: true, url };
});
app.post("/api/integrations/mcp/revoke", async (req: any) => {
  await revokeMcpToken(req.user.id);
  await logEvent("info", "mcp", "адресу MCP відкликано", null, req.user.id);
  return { ok: true };
});

// ===================== 📱 TELEGRAM MINI APP =====================
// Сторінка відкривається ВСЕРЕДИНІ Telegram, де нашої кукі-сесії немає. Автентифікація - через
// підписаний `initData` (див. tgauth.ts), а воркспейс береться з tg_owner: той самий звʼязок
// «цей телеграм-юзер = цей кабінет», що вже закріплюється при підключенні бота.
// Тому ці роути свідомо ЗВІЛЬНЕНІ від кукі-хука (їхня перевірка не слабша, а інша).
type TgU = { ws: string; tgId: number; token: string; own: boolean; userId: string | null; role: Role };
async function tgUser(req: any): Promise<TgU | null> {
  const initData = String(req.headers["x-tg-init-data"] || req.body?.initData || "");
  if (!initData) return null;
  // Спільний бот (і колишній спільний - Mini App відкривають і з його меню): підпис зробив сам
  // Telegram, токен знає лише сервіс - id користувача справжній.
  for (const t of await liveSharedTokens()) {
    const u = verifyInitData(initData, t);
    if (u) {
      const own = await one<{ workspace_id: string; user_id: string | null }>(`select workspace_id, user_id from tg_owner where tg_user_id=$1`, [u.id]);
      return own ? withTgRole({ ws: own.workspace_id, tgId: u.id, token: t, own: false }, own.user_id) : null;
    }
  }
  // Власний бот: його токен знає власник кабінету, тож таким підписом можна «назватись» будь-ким.
  // Тому підпис власним ботом відкриває ЛИШЕ кабінети, де стоїть саме цей токен (раніше звідси
  // відкривався кабінет будь-кого, чий Telegram id вписано в підпис).
  const own = await q<{ bot_token: string }>(`select distinct bot_token from telegram_config where bot_token is not null and bot_token <> all($1::text[])`, [sharedTokens()]);
  for (const r of own) {
    const u = verifyInitData(initData, r.bot_token);
    if (!u) continue;
    const row = await one<{ workspace_id: string; user_id: string | null }>(
      `select o.workspace_id, o.user_id from tg_owner o join telegram_config c on c.workspace_id=o.workspace_id and c.bot_token=$2 where o.tg_user_id=$1`, [u.id, r.bot_token]);
    return row ? withTgRole({ ws: row.workspace_id, tgId: u.id, token: r.bot_token, own: true }, row.user_id) : null;
  }
  return null;
}
// 👥 роль людини в бренді, з яким працює бот. Давня привʼязка без акаунта (до вересня) - власник кабінету;
// доступ забрали - бот і Mini App вертаються в домашній бренд людини, а без нього не відкриваються.
async function withTgRole(base: Omit<TgU, "userId" | "role">, userId: string | null): Promise<TgU | null> {
  if (!userId) return { ...base, userId: null, role: "owner" };
  let role = await roleIn(userId, base.ws);
  let ws = base.ws;
  if (!role) {
    const home = await homeIfLost(base.tgId, base.ws, userId).catch(() => null);
    if (!home) return null;
    ws = home; role = await roleIn(userId, home);
    if (!role) return null;
  }
  return { ...base, ws, userId, role };
}
const tgGuard = async (req: any, reply: any): Promise<TgU | null> => {
  // перевірено в preHandler (підпис, роль); сюди - лише для старих викликів без нього
  if (req.tgu) return req.tgu as TgU;
  const u = await tgUser(req);
  if (!u) { reply.code(401).send({ error: "Відкрий застосунок кнопкою в боті (підпис Telegram недійсний або кабінет не підключено)" }); return null; }
  return u;
};

app.get("/api/tg/me", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const [drafts, mats, nets] = await Promise.all([
    one<{ c: string }>(`select count(*)::text c from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
                        where s.workspace_id=$1 and p.stage='final' and (p.review is null or p.review<>'archived')`, [u.ws]),
    one<{ c: string }>(`select count(*)::text c from source where workspace_id=$1 and archived=false`, [u.ws]),
    connectedNets(u.ws),
  ]);
  // ▶️🎵 YouTube і TikTok - лише для відео-поста, тож окремим списком
  const vnets = (await connectedNets(u.ws, { video: true })).filter((n) => !nets.includes(n));
  // 📲 сторіс - свої мережі: Instagram, Facebook, профіль Telegram (Telegram Business), WhatsApp-статус
  const snets = await connectedNets(u.ws, { story: true });
  const tz = await one<{ content: string }>(`select content from settings_block where workspace_id=$1 and key='timezone'`, [u.ws]);
  // таймзона потрібна клієнту, щоб «завтра о 9:00» означало 9:00 у ПОЯСІ ВОРКСПЕЙСУ, а не в
  // тому, який стоїть на телефоні (людина в подорожі планувала б пости не туди)
  // 🏢 кілька брендів - перемикач угорі (той самий вибір, що /brand у боті)
  const b = await botBrands(u.tgId, u.own, u.token).catch(() => null);
  return { ok: true, drafts: +(drafts?.c || 0), materials: +(mats?.c || 0), nets, vnets, snets, tz: tz?.content || "Europe/Kyiv",
    brand: u.ws, brands: b && b.linked && b.list.length > 1 ? b.list : [],
    // 👥 що людині тут можна (кнопки, яких роль не дозволяє, застосунок ховає)
    role: u.role, roleLabel: `${ROLE_ICON[u.role]} ${ROLE_LABEL[u.role]}`, canDraft: can(u.role, "draft"), canPublish: can(u.role, "publish") };
});

// 🏢 перемкнути бренд із Mini App: бот і Mini App працюють з одним і тим самим брендом
app.post("/api/tg/brand", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const b = await botBrands(u.tgId, u.own, u.token);
  const target = b.list.find((x) => x.id === String(req.body?.id || ""));
  if (!b.linked || !target) return reply.code(400).send({ error: "Цього бренду в тебе нема" });
  if (target.id !== u.ws) {
    await setBotBrand(u.tgId, target.id);
    await moveMtSession(u.ws, target.id).catch(() => "none");
  }
  return { ok: true, title: target.title };
});

// 📥 джерела/матеріали: свіже зверху, коротким тілом (у телефоні довгі полотна ніхто не читає)
app.get("/api/tg/materials", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const rows = await q<{ id: string; title: string; origin: string; created_at: string; transcript: string; ai_score: number | null }>(
    `select id, coalesce(title,'(без назви)') as title, origin, created_at, left(coalesce(transcript,''), 240) as transcript, ai_score
       from source where workspace_id=$1 and archived=false
     order by (origin='diary') desc, created_at desc limit 30`, [u.ws]);
  return { items: rows };
});

// 📝 чорновики: те саме, що Студія, але лише найпотрібніше
app.get("/api/tg/drafts", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const rows = await q<{ id: string; content: string; review: string | null; channels: any; created_at: string; filename: string | null; scheduled_at: string | null }>(
    `select p.id, p.content, p.review, p.channels, p.created_at, ma.filename,
            (select min(ss.scheduled_at) from schedule_slot ss where ss.post_id=p.id and ss.status='planned') as scheduled_at
       from post p
       join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
       left join media_asset ma on ma.id=p.media_id
     where s.workspace_id=$1 and p.stage='final' and (p.review is null or p.review<>'archived')
     order by p.created_at desc limit 40`, [u.ws]);
  const sent = await sentMap(rows.map((r) => r.id));
  return { items: rows.map((r) => ({ ...r, sent: (sent.get(r.id) || []).length > 0, sentNets: sent.get(r.id) || [] })) };
});

// які саме мережі вже отримали пост (не просто «так/ні» - у списку це різні статуси)
async function sentMap(ids: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!ids.length) return out;
  const rs = await q<{ post_id: string; net: string }>(
    `select post_id, net from post_published where post_id=any($1)`, [ids]);
  for (const r of rs) out.set(r.post_id, [...new Set([...(out.get(r.post_id) || []), r.net])]);
  return out;
}

// власність поста в межах воркспейсу Mini App - один хелпер на всі дії нижче
async function tgOwnPost(ws: string, postId: string): Promise<string | null> {
  const r = await one<{ id: string }>(
    `select p.id from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where p.id=$1 and s.workspace_id=$2`, [postId, ws]);
  return r?.id ?? null;
}

// 📄 повна картка поста для редактора Mini App
app.get("/api/tg/post/:postId", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const p = await one<{ id: string; content: string; channels: any; review: string | null; rubric: string | null; filename: string | null; first_comment: string | null; format: string | null; review_note: string | null; mine: boolean }>(
    `select p.id, p.content, p.channels, p.review, p.rubric, p.first_comment, p.format, p.review_note,
            (p.created_by is not null and p.created_by=$3) as mine, ma.filename from post p
       join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
       left join media_asset ma on ma.id=p.media_id
     where p.id=$1 and s.workspace_id=$2`, [req.params.postId, u.ws, u.userId]);
  if (!p) return reply.code(404).send({ error: "пост не знайдено" });
  const slot = await one<{ id: string; scheduled_at: string }>(
    `select id, scheduled_at from schedule_slot where post_id=$1 and status='planned' order by scheduled_at limit 1`, [p.id]);
  const sent = (await sentMap([p.id])).get(p.id) || [];
  // 💬 стан першого коментаря - по кожній публікації (пост у двох Сторінках - два коментарі); назва
  // акаунта - коли мережа вийшла кількома, інакше «Facebook ✓» двічі нічого б не пояснив
  const to = await sentTo(u.ws, p.id);
  const many = (net: string) => to.filter((x) => x.net === net).length > 1;
  const who = (x: SentTo) => (many(x.net) && x.name ? x.name : null);
  return { ...p, scheduled_at: slot?.scheduled_at || null, slot_id: slot?.id || null, sent, links: await postPermalinks(u.ws, p.id).catch(() => ({})),
           media: (await postMediaList(p.id)).map((x) => x.filename),
           comments: to.filter((x) => x.comment).map((x) => ({ network: x.net, account: x.account, name: who(x), ...x.comment })),
           // куди пост уже вийшов, а коментаря під ним нема чи він не вийшов - «Надіслати коментар»
           fcMissing: to.filter((x) => COMMENT_NETS.includes(x.net) && !(x.comment && ["sent", "sending"].includes(x.comment.status))).map((x) => ({ network: x.net, name: who(x) })) };
});

// 🖼 фото з телефона. Без нього Mini App лишався «текстовим блокнотом», хоч усі мережі
// показують пост із картинкою помітно краще.
app.post("/api/tg/post/:postId/media", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const id = await tgOwnPost(u.ws, req.params.postId);
  if (!id) return reply.code(404).send({ error: "пост не знайдено" });
  // ?append=1 - кадри каруселі в кінець (можна кілька файлів одразу), інакше - заміна обкладинки
  const append = String(req.query?.append || "") === "1";
  try {
    if (append) {
      let added = 0;
      for await (const part of req.files()) {
        const m = await saveMedia(u.ws, { buffer: await part.toBuffer(), mime: part.mimetype || "image/jpeg", name: part.filename || "photo.jpg", source: "upload", dedupe: true });
        if (m.kind !== "image") { if (!m.existed) { await q(`delete from media_asset where id=$1`, [m.id]); await deleteMediaFile(m.filename); } continue; }
        await appendCroppedSlide(u.ws, id, m.id);
        added++;
      }
      if (!added) return reply.code(400).send({ error: "потрібні зображення" });
      return { ok: true, added, media: (await postMediaList(id)).map((x) => x.filename) };
    }
    const part = await req.file();
    if (!part) return reply.code(400).send({ error: "файл не надійшов" });
    const m = await saveMedia(u.ws, { buffer: await part.toBuffer(), mime: part.mimetype || "image/jpeg", name: part.filename || "photo.jpg", source: "upload" });
    if (m.kind !== "image") { await q(`delete from media_asset where id=$1`, [m.id]); return reply.code(400).send({ error: "потрібне зображення" }); }
    await q(`update post set media_id=$2 where id=$1`, [id, m.id]);
    return { ok: true, filename: m.filename, media: (await postMediaList(id)).map((x) => x.filename) };
  } catch (e: any) { return reply.code(400).send({ error: e.message }); }
});

// 🎬 відео з телефона - частинами (сотні МБ крізь nginx одним запитом не пролазять), той самий
// приймач, що й у кабінеті; потім /video ставить його посту
app.put("/api/tg/chunk", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const a = chunkArgs(req);
  try {
    const r = await putChunk(`tg:${u.ws}:${u.tgId}`, a.uid, a.name, a.size, a.offset, a.body,
      (path) => saveMediaFile(u.ws, path, { name: a.name, source: "upload", dedupe: true }));
    if (!r.done) return { ok: true, done: false, received: r.received, size: r.size };
    const m = r.result;
    return { ok: true, done: true, received: r.received, size: r.size, saved: { id: m.id, kind: m.kind, filename: m.filename, dup: !!m.existed } };
  } catch (e: any) {
    if (e instanceof ChunkError) return reply.code(e.status).send({ error: e.message, received: e.received ?? null });
    return reply.code(400).send({ error: e.message });
  }
});
app.post("/api/tg/post/:postId/video", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const id = await tgOwnPost(u.ws, req.params.postId);
  if (!id) return reply.code(404).send({ error: "пост не знайдено" });
  try { await setPostVideo(u.ws, id, String(req.body?.mediaId || "")); }
  catch (e: any) { return reply.code(400).send({ error: e.message }); }
  return { ok: true, media: (await postMediaList(id)).map((x) => x.filename) };
});

// 🎨 AI-зображення: та сама точка, що й у кабінеті (стиль бренду, збереження бази під оверлей)
app.post("/api/tg/post/:postId/image", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const id = await tgOwnPost(u.ws, req.params.postId);
  if (!id) return reply.code(404).send({ error: "пост не знайдено" });
  const job = await startAiJob(u.ws, async () => ({ filename: await generateImageForPost(u.ws, id, { aspect: String(req.body?.aspect || "4:5"), prompt: String(req.body?.prompt || "") }) }));
  return { jobId: job };
});

app.delete("/api/tg/post/:postId/media", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const id = await tgOwnPost(u.ws, req.params.postId);
  if (!id) return reply.code(404).send({ error: "пост не знайдено" });
  // ?all=1 - прибрати всі кадри каруселі; інакше лише обкладинку (наступний кадр стає нею)
  if (String(req.query?.all || "") === "1") await setPostMediaOrder(u.ws, id, []);
  else { await q(`update post set media_id=null where id=$1`, [id]); await promoteIfCoverless(u.ws, id); }
  return { ok: true, media: (await postMediaList(id)).map((x) => x.filename) };
});

// ✅ затвердити / вернути в чернетки - той самий прапорець review, що й у Студії
app.post("/api/tg/post/:postId/approve", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const id = await tgOwnPost(u.ws, req.params.postId);
  if (!id) return reply.code(404).send({ error: "пост не знайдено" });
  const on = req.body?.approved !== false;
  const prev = await one<{ review: string | null }>(`select review from post where id=$1`, [id]);
  await q(`update post set review=$2 where id=$1`, [id, on ? "approved" : "review"]);
  const unscheduled = on ? 0 : await unschedulePost(id);
  // 👥 автор чекав рішення - кажемо йому
  if (on && prev?.review === "pending") notifyReviewResult(u.ws, id, u.userId, true).catch(() => {});
  return { ok: true, review: on ? "approved" : "review", unscheduled };
});
// 📨 автор надсилає пост на затвердження з Mini App (ті самі сповіщення, що з кабінету й бота)
app.post("/api/tg/post/:postId/submit", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const id = await tgOwnPost(u.ws, req.params.postId);
  if (!id) return reply.code(404).send({ error: "пост не знайдено" });
  const r = await submitForReview(u.ws, id, u.userId);
  if (!r.ok) return reply.code(409).send({ error: r.error });
  return { ...r, review: "pending" };
});

// 🗓 планування: реюз тієї самої функції, що й композер у DM (перенос наявного слота, а не
// другий INSERT - інакше пост вийшов би двічі)
app.post("/api/tg/post/:postId/schedule", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const id = await tgOwnPost(u.ws, req.params.postId);
  if (!id) return reply.code(404).send({ error: "пост не знайдено" });
  const at = new Date(String(req.body?.at || ""));
  if (isNaN(at.getTime())) return reply.code(400).send({ error: "не зрозумів дату" });
  return { ok: true, message: await tgSchedule(u.ws, id, at) };
});

app.delete("/api/tg/post/:postId/schedule", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const id = await tgOwnPost(u.ws, req.params.postId);
  if (!id) return reply.code(404).send({ error: "пост не знайдено" });
  await q(`delete from schedule_slot where post_id=$1 and status='planned'`, [id]);
  return { ok: true };
});

// 🤖 переписати текст у голосі бренду
app.post("/api/tg/post/:postId/rewrite", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const id = await tgOwnPost(u.ws, req.params.postId);
  if (!id) return reply.code(404).send({ error: "пост не знайдено" });
  const job = await startAiJob(u.ws, () => tgRewrite(u.ws, id, String(req.body?.instruction || "").slice(0, 400)));
  return { jobId: job };
});

// 🗑 видалення - те саме правило, що в кабінеті: опублікований пост стерти не можна,
// бо разом із ним пішла б історія публікацій і аналітика
app.delete("/api/tg/post/:postId", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const id = await tgOwnPost(u.ws, req.params.postId);
  if (!id) return reply.code(404).send({ error: "пост не знайдено" });
  const sent = await alreadySentNetworks(id);
  if (sent.length) return reply.code(409).send({ error: "Пост уже опубліковано - видалення стерло б історію публікацій." });
  await q(`delete from post where id=$1`, [id]);
  return { ok: true };
});

// 📅 що заплановано (найближче зверху) - без цього людина не бачила, коли саме вийде пост
app.get("/api/tg/schedule", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const rows = await q<{ id: string; post_id: string; scheduled_at: string; status: string; result: string | null; content: string; channels: any; filename: string | null }>(
    `select ss.id, ss.post_id, ss.scheduled_at, ss.status, ss.result, p.content,
            coalesce(ss.channels, p.channels) as channels, ma.filename
       from schedule_slot ss join post p on p.id=ss.post_id
       join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
       left join media_asset ma on ma.id=p.media_id
     where s.workspace_id=$1 and ss.scheduled_at > now() - interval '2 days'
     order by ss.scheduled_at limit 30`, [u.ws]);
  return { items: rows };
});

// ✨ матеріал → пост у голосі бренду (той самий Lite-прохід, що й у кабінеті)
app.post("/api/tg/material/:sourceId/post", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const src = await one<{ id: string }>(`select id from source where id=$1 and workspace_id=$2`, [req.params.sourceId, u.ws]);
  if (!src) return reply.code(404).send({ error: "матеріал не знайдено" });
  const job = await startAiJob(u.ws, async () => {
    const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src.id]);
    await generatePostsOnePass(run!.id, 1);
    const p = await one<{ id: string }>(`select id from post where run_id=$1 and stage='final' order by created_at desc limit 1`, [run!.id]);
    if (!p) throw new Error("модель не повернула пост - спробуй ще раз");
    return { id: p.id };
  });
  return { jobId: job };
});

// статус будь-якої AI-джоби Mini App (зображення / переписування / генерація з матеріалу):
// довгі виклики не вкладаються у 60-секундне вікно nginx, тож усі вони фонові
app.get("/api/tg/job/:jobId", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const j = await getJob(req.params.jobId);
  if (!j || j.workspace_id !== u.ws) return { status: "idle" };
  return { status: j.status, result: j.result, error: j.error };
});

// ✍️ створити пост із власного тексту (той самий шлях, що й у боті)
app.post("/api/tg/post", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const text = String(req.body?.text ?? "").trim();
  if (text.length < 3) return reply.code(400).send({ error: "Порожній текст" });
  const id = await createBotDraft(u.ws, text.slice(0, 8000));
  return { ok: true, id };
});

// вибір мереж + текст існуючої чернетки
app.put("/api/tg/post/:postId", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  const own = await one<{ id: string }>(
    `select p.id from post p join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
     where p.id=$1 and s.workspace_id=$2`, [req.params.postId, u.ws]);
  if (!own) return reply.code(404).send({ error: "пост не знайдено" });
  if (typeof req.body?.text === "string" && req.body.text.trim())
    await q(`update post set content=$2 where id=$1`, [own.id, String(req.body.text).slice(0, 8000)]);
  if (req.body?.channels && typeof req.body.channels === "object")
    await q(`update post set channels=$2 where id=$1`, [own.id, JSON.stringify(req.body.channels)]);
  if (typeof req.body?.first_comment === "string")
    await q(`update post set first_comment=nullif(btrim($2),'') where id=$1`, [own.id, req.body.first_comment.slice(0, 8000)]);
  return { ok: true };
});

// 💬 дослати перший коментар у мережі, куди пост уже вийшов (той самий шлях, що в кабінеті)
app.post("/api/tg/post/:postId/first-comment", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  if (!(await tgOwnPost(u.ws, req.params.postId))) return reply.code(404).send({ error: "пост не знайдено" });
  const r = await queueMissingComments(u.ws, req.params.postId);
  if (r.queued.length) void processDueComments(req.params.postId).catch(() => { /* стан видно в картці поста */ });
  return { ok: true, ...r };
});

// 🚀 публікація: та сама точка, що й кабінет/бот - дедуп і permalink працюють однаково
// Mini App ходить через той самий nginx, тож має ту саму 504-експозицію, що й кабінет - публікуємо
// теж джобою. Клієнт полить `/api/tg/post/:id/publish-job`.
app.post("/api/tg/post/:postId/publish", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  if (!(await tgOwnPost(u.ws, req.params.postId))) return reply.code(404).send({ error: "пост не знайдено" });
  const job = await startPublishJob(u.ws, req.params.postId, async () => ({ message: await publishNow(u.ws, req.params.postId) }));
  return { started: true, status: job.status };
});

app.get("/api/tg/post/:postId/publish-job", async (req: any, reply) => {
  const u = await tgGuard(req, reply); if (!u) return;
  // як і в кабінеті: стан публікації видно лише власнику поста (джоба шукається за id поста без кабінету)
  if (!(await tgOwnPost(u.ws, req.params.postId))) return reply.code(404).send({ error: "пост не знайдено" });
  return jobView(await getJobByKey("publish", req.params.postId));
});

// ===================== СТОРІНКИ =====================
app.get("/tgapp", (_req, reply) => reply.sendFile("tgapp.html"));
// 🧹 КЕШ-БАСТИНГ. `app.html` тягне `/app.js` без версії, тож браузер міг тримати СТАРИЙ файл після
// деплою - і людина не бачила щойно випущених змін («не бачу цієї кнопки», хоча вона вже є).
// Підставляємо в тег версію, обчислену з вмісту файлу: змінився файл - змінився URL.
let appHtmlCached = "";
function appHtml(): string {
  if (appHtmlCached) return appHtmlCached;
  const dir = join(__dirname, "..", "public");
  const js = readFileSync(join(dir, "app.js"));
  const v = createHash("sha1").update(js).digest("hex").slice(0, 10);
  appHtmlCached = readFileSync(join(dir, "app.html"), "utf8").replace('src="/app.js"', `src="/app.js?v=${v}"`);
  return appHtmlCached;
}
app.get("/app", (_req, reply) => reply.type("text/html; charset=utf-8").send(appHtml()));
// 🏠 Лендинг: шаблон index.html + адреса сервісу й статуси мереж із конфігурації (landing.ts) -
// сторінка не обіцяє «Instagram працює», поки Meta пускає лише тестувальників.
let landingCached = "";
const landingEnv = (): LandingEnv => ({
  metaAppId: env.meta.appId, metaPublic: env.meta.publicAccess,
  threadsAppId: env.threads.appId, threadsPublic: env.threads.publicAccess,
  linkedinClientId: env.linkedin.clientId, googleClientId: env.google.clientId, tiktokKey: env.tiktok.clientKey,
});
function landingHtml(): string {
  if (landingCached) return landingCached;
  const tpl = readFileSync(join(__dirname, "..", "public", "index.html"), "utf8");
  landingCached = renderLanding(tpl, env.appBaseUrl, landingEnv());
  return landingCached;
}
// 🔎 Що зараз віддає кожна сторінка з карти сайту - для відбитків (seo.ts: дата lastmod і IndexNow)
function sitemapContents(): Record<string, string> {
  const dir = join(__dirname, "..", "public");
  return Object.fromEntries(SITEMAP_PAGES.map((p) => [p.path, p.path === "/" ? landingHtml() : readFileSync(join(dir, p.path.slice(1) + ".html"), "utf8")]));
}
app.get("/", (_req, reply) => reply.type("text/html; charset=utf-8").send(landingHtml()));
// сирий шаблон зі статикою віддавати не можна (там %BASE% замість адреси) - ведемо на головну
app.get("/index.html", (_req, reply) => reply.redirect("/", 301));
// пошуковикам: бета (PIN) закрита цілком, прод - без кабінету, API й технічних адрес
app.get("/robots.txt", (_req, reply) => reply.type("text/plain; charset=utf-8").send(robotsTxt(env.appBaseUrl, !!env.beta.pin)));
app.get("/sitemap.xml", (_req, reply) => reply.type("application/xml; charset=utf-8").send(sitemapXml(env.appBaseUrl, sitemapDates())));
// опис сервісу для AI-асистентів (той самий, що на лендингу, статуси мереж - з конфігурації)
app.get("/llms.txt", (_req, reply) => reply.type("text/plain; charset=utf-8").send(llmsTxt(env.appBaseUrl, landingEnv())));
// колишній другий варіант лендингу - посилання на нього ведуть на головну
app.get("/B", (_req, reply) => reply.redirect("/", 301));
app.get("/b", (_req, reply) => reply.redirect("/", 301));
app.get("/login", (_req, reply) => reply.sendFile("auth.html"));
app.get("/register", (_req, reply) => reply.sendFile("auth.html"));
app.get("/forgot", (_req, reply) => reply.sendFile("auth.html"));
app.get("/reset", (_req, reply) => reply.sendFile("auth.html"));
// 👥 посилання з листа-запрошення: у браузері вже є вхід тією поштою - людина одразу в бренді; інший
// акаунт - кабінет скаже, на яку пошту прийшло запрошення; без входу - реєстрація чи вхід з підставленою поштою
app.get("/invite/:token", async (req: any, reply) => {
  reply.header("X-Robots-Tag", "noindex, nofollow");
  const token = String(req.params.token || "");
  const info = await inviteInfo(token);
  if (!info) return reply.redirect("/login?error=invite");
  const user = await auth.userBySession(req.cookies?.[COOKIE]).catch(() => null);
  if (user?.email_verified) {
    const r = await acceptInviteToken(token, user.id, user.email);
    if (r.ok) {
      await q(`update user_session set active_workspace_id=$2 where token=$1`, [req.cookies?.[COOKIE], r.accepted.workspace_id]);
      return reply.redirect("/app?joined=1");
    }
    if (r.reason === "mismatch") return reply.redirect(`/app?invite=mismatch&to=${encodeURIComponent(maskEmail(info.email))}`);
    return reply.redirect(`/app?invite=${r.reason}`);
  }
  if (info.expired && !info.accepted) return reply.redirect("/login?error=invite_expired");
  return reply.redirect(`/${(await auth.userByEmail(info.email)) ? "login" : "register"}?invite=${token}`);
});
app.get("/privacy", (_req, reply) => reply.sendFile("privacy.html"));
app.get("/terms", (_req, reply) => reply.sendFile("terms.html"));
app.get("/data-deletion", (_req, reply) => reply.sendFile("data-deletion.html"));

// 🛑 SIGTERM (деплой, рестарт): перестаємо брати нові запити й слоти, даємо публікаціям у дорозі
// дійти до кінця (compose чекає до 60 с - stop_grace_period), потім виходимо.
let shuttingDown = false;
async function shutdown(sig: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  beginShutdown();
  console.log(`[shutdown] ${sig}: чекаю на публікації в дорозі (${publishesInFlight()})`);
  try { await app.close(); } catch { /* уже закрито */ }
  const until = Date.now() + 50_000;
  while (publishesInFlight() > 0 && Date.now() < until) await new Promise((r) => setTimeout(r, 500));
  if (publishesInFlight() > 0) console.log(`[shutdown] не дочекались ${publishesInFlight()} публікацій - їх перейме наступний процес`);
  process.exit(0);
}
process.on("SIGTERM", () => { void shutdown("SIGTERM"); });
process.on("SIGINT", () => { void shutdown("SIGINT"); });
// Проміс без catch у фоновій роботі раніше просто валив процес (Node так робить за замовчуванням), і
// ніхто, крім журналу docker, про це не дізнавався. Тепер - у журнал подій, а звідти адміну.
process.on("unhandledRejection", (r: any) => {
  logEvent("error", "process", `unhandledRejection: ${String(r?.stack || r?.message || r).slice(0, 400)}`).catch(() => {});
});

await initHookBase(); // секрети вебхуків Telegram - до першого апдейту
// усе, що «бігло» до рестарту, робота вже не виконує - позначаємо ДО прийому запитів, інакше щойно
// запущена джоба могла б потрапити під цю позначку
await markLostJobs().catch(() => {});
app.listen({ port: env.port, host: "0.0.0.0" }).then(async (addr) => {
  app.log.info(`${BRAND} на ${addr}`);
  // ключі з адмінки накладаються поверх .env ПЕРШИМ ділом і ДОЧЕКАВШИСЬ - до того, як воркери підуть у
  // мережу: інакше бот стартував би зі старим токеном з .env (спільний бот теж ставиться з адмінки)
  await refreshSecrets();
  // колишні спільні боти - до першого апдейту й до воркерів (сповіщення пишуть і через них)
  await loadFormerShared().catch((e: any) => app.log.error("loadFormerShared: " + e.message));

  startAutopost();
  startRssPoller();
  startGdrivePoller();
  startLifecycleWorker();
  startDigest();
  startMetrics();
  startDiary();
  startThreadsAuto();
  startComments();
  startCommentNotify(); // 💬 нові коментарі людей - у бот (раз на 20 хв, без нічних сповіщень)
  startTikTokWatch(); // 🎬 TikTok обробляє відео асинхронно: посилання на пост або причина відмови
  startEvergreen();     // ♻️ вічнозелена черга (працює лише в кабінетах, де її увімкнули)
  startChatIdeas();     // 💡 ідеї з власних повідомлень (свій бот людини пересилає лише її повідомлення)
  startMeetingPull();   // погодинна звірка з хмарою власного транскрибатора
  startAlerts().catch((e: any) => app.log.error("startAlerts: " + e.message));   // 🔔 сповіщення адміну про збої
  // 🔎 дати lastmod за відбитками сторінок і IndexNow про змінене (лише прод; бета закрита). Через
  // Promise.resolve: збій читання сторінки - лише рядок у журналі, а не обірваний старт (бот, HEIF нижче)
  Promise.resolve()
    .then(() => initSeo({ baseUrl: env.appBaseUrl, closed: !!env.beta.pin, pages: sitemapContents(), flag: process.env.INDEXNOW, endpoint: process.env.INDEXNOW_ENDPOINT }))
    .then(() => startIndexNow(Number(process.env.INDEXNOW_FIRST_MS) || 15_000))
    .catch((e: any) => app.log.error("initSeo: " + e.message));
  // спершу спільний бот (він міг узяти перевипущений токен того ж бота з кабінету), потім власні
  initTelegramBot().finally(() => refreshOwnBotWebhooks().catch(() => {}));
  // одноразово полагодити залишкові iPhone HEIF -> JPEG (у фоні; ідемпотентно)
  convertAllHeif().then((n) => { if (n) app.log.info(`HEIF→JPEG конвертовано: ${n}`); }).catch((e: any) => app.log.error("convertAllHeif: " + e.message));
  // відео: «.quick» → «.mov» і тривалість/розмір кадру для завантажених раніше (у фоні; ідемпотентно)
  fixLegacyVideos().then((n) => { if (n) app.log.info(`відео .quick → .mov: ${n}`); }).catch((e: any) => app.log.error("fixLegacyVideos: " + e.message));
});
