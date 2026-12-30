// 🔌 MCP-сервер socialio: кабінет стає інструментом Claude - БЕЗ API-ключа і без витрат на токени.
//
// НАВІЩО САМЕ ТАК. «Підключити socialio до Claude» через Anthropic API означало б: свій ключ,
// оплата за КОЖЕН токен і власний цикл агента в нас на сервері. MCP (Model Context Protocol)
// перевертає схему: думає той Claude, за якого вже сплачено підпискою (claude.ai, десктоп,
// Claude Code), а socialio дає йому РУКИ - прочитати бренд, покласти чернетку, опублікувати,
// запланувати. Наш AI при цьому не працює взагалі: текст пише Claude у чаті, ми його зберігаємо.
// Єдиний інструмент, що витрачає кредити socialio, - `generate_posts`, і це прямо написано в його
// описі, щоб модель обирала його свідомо, а не за звичкою.
//
// ТРАНСПОРТ. Streamable HTTP зі специфікації MCP: один POST з тілом JSON-RPC 2.0; відповідь -
// JSON або SSE (вирішує Accept клієнта). GET віддає 405: потік «сервер→клієнт» нам не потрібен
// (ми нічого не шлемо самі), і специфікація прямо дозволяє його не підтримувати.
//
// АВТЕНТИФІКАЦІЯ. У формі «Custom connector» на claude.ai можна ввести ЛИШЕ URL - місця під
// заголовок там немає. Тому токен живе в самому шляху: /mcp/<64 hex>. Це той самий підхід, що вже
// працює у вебхуках (Fireflies). Заголовок `Authorization: Bearer` теж приймається - для Claude
// Code, який уміє заголовки. Токен рівносильний паролю від кабінету, тому: показуємо лише
// власнику, перевипуск одним кліком (стара адреса одразу мертва), а ФОРМАТ перевіряємо ДО запиту
// в БД - інакше порожнє чи сміттєве значення зматчилось би з іншим ключем settings_block
// (ця пастка вже траплялась на токені діалогів). Muse від Meta та інші сервіси, що вимагають вхід через
// OAuth, підключаються до /mcp без токена в адресі - див. oauthsrv.ts.
import { actorId, runAs } from "./actor.js";
import { can, toolCap, deniedText, normRole, ROLE_LABEL, ROLE_ICON, ROLE_HINT } from "./roles.js";
import { roleIn, authorEditBlock, submitForReview, approvedNotice } from "./team.js";
import { touchActive } from "./auth.js";
import { grantByAccess, isAccessToken } from "./oauthsrv.js";
import { randomBytes } from "node:crypto";
import { q, one } from "./db.js";
import { env } from "./env.js";
import { getSettingText } from "./settings.js";
import { listWorkspaces, isMember, workspaceTitle } from "./workspaces.js";
import { issueUploadLink, uploadCommands, uploadUrl, clampMinutes, UPLOAD_MAX_FILES } from "./uploadlink.js";
import { connectedNets, parseWhen, zonedToUtc } from "./tgcompose.js";
import { publishPostToChannels, alreadySentNetworks, reelSentNetworks, closeSlotsIfDone, publishingNow, isPublishingNow, unschedulePost, pruneSlots, pubLabel, STORY_NETS, type PubResult } from "./publisher.js";
import { scheduleConflicts, describeConflicts, schedulable } from "./schedule.js";
import { startJob, getJob } from "./jobs.js";
import { analyticsFor, bestTimesFor } from "./metrics.js";
import { pickTimes } from "./besttime.js";
import { evergreenView, saveEgSettings, addEvergreen, removeEvergreen, makeRepeat, evergreenRunFor, type EgView } from "./evergreen.js";
import type { EgSettings } from "./evergreen-plan.js";
import { linkSettings, saveLinkSettings, bioOf, saveBio, linkStats, shortFor, shortUrl } from "./links.js";
import { fmtMult } from "./analytics.js";
import { publicFetch } from "./netguard.js";
import { saveMediaFile, MEDIA_DIR, probeVideo } from "./media.js";
import { writeFile, mkdir, unlink, open as openFile } from "node:fs/promises";
import { join } from "node:path";
import { generatePostsOnePass, normFormat, GOAL_LABELS, CHANNEL_LIMITS } from "./pipeline.js";
import { logEvent } from "./log.js";
import { generateImageForPost, imageProviders, stockPhotoOptions, attachStockPhoto, attachCroppedImage, appendCroppedSlide, cropCopy } from "./images.js";
import { postMediaList, setPostMediaOrder, setPostVideo, MAX_SLIDES, SlideError, altToOriginal } from "./slides.js";
import { renderCarousel, CAROUSEL_THEMES } from "./carousel.js";
import { briefMismatch, brandTextOf } from "./textkind.js";
import { COMMENT_NETS, COMMENT_MAX, COMMENT_PERM, commentFor, commentStates, queueMissingComments, processDue as processDueComments, type CommentState } from "./comments.js";
import { normCollaborators, cleanAlt, IG_MAX_COLLABORATORS } from "./igextras.js";
import { getThumb } from "./media.js";
import sharp from "sharp";
import { accountChoices, matchAccount, postAccount, postAccounts, isAccNet, metaAccountFor, mainAccountIds, MULTI_NETS, ACC_NETS, type AccountChoice } from "./accounts.js";
import { collectInbox, replyToComment, skipComment, isInboxNet, INBOX_NETS } from "./inbox.js";
import { startMontage, contactSheet, clipSpeech, MONTAGE_MAX_CLIPS, setReelCover, MontageError, startPostSubtitles, type MontageResult } from "./montage.js";
import { brandBiz, bizLabel } from "./tgstory.js";
import { waReady } from "./wastatus.js";
import { styleSubLangs } from "./sublang.js";
import { ttsReady, musicReady } from "./tts.js";
import { mergeTt, mergeYt, ttOpts, ytOpts, ttLine, ytLine, VIDEO_NETS } from "./vidnets.js";
import { titleFrom } from "./youtube.js";
import { libraryItems, setArchived, setTitle, LIB_HIDDEN } from "./medialib.js";
import { cleanTitle } from "./medialib-plan.js";
import { normTransition, normMood, TRANSITIONS, normTemplate, normSubPreset, normSubPos, normHex, TEMPLATES, normSubLang, SUB_NETS, SUB_LANGS } from "./montage-plan.js";

// ============================================================================
// 1. ПРОТОКОЛ (чисті функції - саме вони під юнітами в test/mcp.test.mjs)
// ============================================================================

// Підтримувані ревізії специфікації. Клієнт називає свою в `initialize`; якщо вона нам відома -
// відповідаємо ТІЄЮ САМОЮ (так вимагає специфікація), інакше пропонуємо найновішу свою.
export const MCP_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
export const MCP_LATEST = "2025-06-18";
export const SERVER_INFO = { name: "holos", title: "Holos by Rozum", version: "1.0.0" };

export function negotiateVersion(requested?: unknown): string {
  const v = typeof requested === "string" ? requested : "";
  return MCP_PROTOCOL_VERSIONS.includes(v) ? v : MCP_LATEST;
}

export const isMcpToken = (t: unknown): boolean => typeof t === "string" && /^[0-9a-f]{64}$/.test(t);

// Відповідати SSE лише тоді, коли клієнт JSON НЕ приймає. Специфікація вимагає від клієнта
// Accept з обома типами і лишає вибір серверу; простий JSON надійніший (жодних напіввідкритих
// зʼєднань крізь nginx), тож SSE - це запасний шлях, а не основний.
export function wantsSse(accept?: string): boolean {
  const a = String(accept || "").toLowerCase();
  if (!a.includes("text/event-stream")) return false;
  return !a.includes("application/json") && !a.includes("*/*");
}

export const sseEncode = (payload: unknown): string => `event: message\ndata: ${JSON.stringify(payload)}\n\n`;

type RpcId = string | number | null;
export const rpcResult = (id: RpcId, result: unknown) => ({ jsonrpc: "2.0", id, result });
export const rpcError = (id: RpcId, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

// Помилка, яку має ПРОЧИТАТИ модель (а не трактувати як збій протоколу): по специфікації такі
// повертаються всередині результату з isError, тоді Claude бачить текст і може виправитись сам.
class ToolError extends Error {}

// ============================================================================
// 2. АРГУМЕНТИ (модель може прислати що завгодно - нормалізуємо, а не падаємо)
// ============================================================================

export const NETS = ["telegram", "instagram", "facebook", "threads", "linkedin", "youtube", "tiktok", "whatsapp"];
const NET_LABEL: Record<string, string> = {
  telegram: "Telegram", instagram: "Instagram", facebook: "Facebook", threads: "Threads", linkedin: "LinkedIn", youtube: "YouTube", tiktok: "TikTok", whatsapp: "WhatsApp",
};

const str = (v: unknown, max = 8000): string => String(v ?? "").trim().slice(0, max);
const int = (v: unknown, def: number, min: number, max: number): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

// Мережі: приймаємо і масив, і рядок «telegram, threads» - модель пише то так, то так, і падати
// через це посеред публікації безглуздо. Невідомі назви тихо відкидаємо (їх однаково нікуди слати).
export function pickNets(v: unknown): string[] {
  const raw = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,;\s]+/) : [];
  const out: string[] = [];
  for (const x of raw) {
    const k = String(x ?? "").trim().toLowerCase();
    if (NETS.includes(k) && !out.includes(k)) out.push(k);
  }
  return out;
}

// Ідентифікатор поста/матеріалу. У списках ми показуємо КОРОТКИЙ id (#a1b2c3d4) - повний uuid у
// кожному рядку з'їдав би контекст ні за що. Тому приймаємо і префікс, і повний uuid, а шукаємо
// через `id::text like` - заодно це знімає цілий клас 500-к: «abc» у uuid-колонці валить запит,
// а тут просто нічого не знаходить.
export function idPattern(raw: unknown): string | null {
  const s = String(raw ?? "").trim().toLowerCase().replace(/^#/, "");
  return /^[0-9a-f][0-9a-f-]{5,35}$/.test(s) ? s : null;
}

// Час публікації. Пріоритет - явний UTC/офсет в ISO; голу «стінну» дату читаємо в поясі
// воркспейсу (інакше «завтра о 9:00» вийшло б на 2-3 години раніше), а вільні фрази
// («завтра 14:30») віддаємо вже наявному парсеру бота.
export function parseIsoAt(raw: string, tz: string): Date | null {
  const s = raw.trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{1,2}):(\d{2})/);
  if (!m) return null;
  const zoned = /(z|[+-]\d{2}:?\d{2})$/i.test(s);
  const at = zoned ? new Date(s) : zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], tz);
  return isNaN(at.getTime()) ? null : at;
}

// ============================================================================
// 3. ТОКЕН І ВОРКСПЕЙС
// ============================================================================

// Токен належить ЛЮДИНІ (таблиця mcp_token), а не кабінету: один конектор у Claude дає доступ до
// всіх брендів, у які людину пустили. Активний кабінет зберігається поруч із токеном - так само,
// як активний кабінет сесії живе в сесії.
export type McpCtx = { token: string; grantId?: string; userId: string; wsId: string; wsTitle: string; wsCount: number };

export async function mcpTokenFor(userId: string): Promise<string> {
  const r = await one<{ token: string }>(`select token from mcp_token where user_id=$1 order by created_at desc limit 1`, [userId]);
  return r?.token || "";
}

export async function issueMcpToken(userId: string, activeWsId?: string): Promise<string> {
  const t = randomBytes(32).toString("hex");
  // одна людина - одна адреса: перевипуск має вбивати стару, інакше «відкликав» нічого не значить
  await q(`delete from mcp_token where user_id=$1`, [userId]);
  // стартує в тому кабінеті, з якого адресу створили; далі конектор має власний активний кабінет
  // і НЕ ходить за перемиканням у браузері (інакше клік у кабінеті тихо міняв би бренд у Claude)
  await q(`insert into mcp_token(token, user_id, active_workspace_id) values($1,$2,$3)`, [t, userId, activeWsId ?? null]);
  return t;
}

export const revokeMcpToken = (userId: string) => q(`delete from mcp_token where user_id=$1`, [userId]);
export const mcpUrl = (token: string): string => `${env.appBaseUrl}/mcp/${token}`;
export const mcpLastUsed = async (userId: string): Promise<string> =>
  (await one<{ t: string }>(`select last_used_at::text as t from mcp_token where user_id=$1`, [userId]))?.t || "";

// Один запит на HTTP-виклик: хто це, у якому кабінеті зараз і скільки їх узагалі.
// Членство перевіряється тим самим join - відкликаний доступ повертає людину в домашній кабінет.
export async function resolveToken(token: unknown): Promise<McpCtx | null> {
  // гард формату ДО запиту в БД; токен OAuth (Muse та інші, oauthsrv.ts) веде до свого підключення
  const grant = isAccessToken(token) ? await grantByAccess(String(token)) : null;
  if (!grant && !isMcpToken(token)) return null;
  const r = await one<{ user_id: string; ws_id: string; ws_title: string; ws_count: number }>(
    `select t.user_id,
            coalesce(m.workspace_id, u.workspace_id) as ws_id,
            coalesce(nullif(btrim(w.title),''), replace(w.name,'user:','')) as ws_title,
            (select count(*) from workspace_member where user_id = t.user_id)::int as ws_count
       from ${grant ? "oauth_grant" : "mcp_token"} t
       join app_user u on u.id = t.user_id
       left join workspace_member m on m.workspace_id = t.active_workspace_id and m.user_id = t.user_id
       left join workspace w on w.id = coalesce(m.workspace_id, u.workspace_id)
      where ${grant ? "t.id" : "t.token"} = $1 and u.deleted_at is null`, [grant ? grant.id : token]);
  if (!r) return null;
  return { token: String(token), grantId: grant?.id, userId: r.user_id, wsId: r.ws_id, wsTitle: r.ws_title || "кабінет", wsCount: r.ws_count || 1 };
}

// Кабінет, названий у аргументі: приймаємо id, його початок або частину назви - модель пише як
// їй зручно, а помилитись тут дорого (пост поїхав би не в той бренд).
async function resolveWsArg(userId: string, raw: unknown): Promise<{ id: string; title: string }> {
  // «#2e422005» - рівно так list_workspaces показує id, тож модель його так і передає; без зрізання
  // решітки кабінет «не знаходився», хоча був у списку двома рядками вище
  const want = String(raw ?? "").trim().toLowerCase().replace(/^#/, "");
  const list = await listWorkspaces(userId);
  if (!want) throw new ToolError("Вкажи кабінет. Список: list_workspaces.");
  const hit = list.filter((w) => w.id === want || w.id.startsWith(want) || w.title.toLowerCase().includes(want));
  if (!hit.length) throw new ToolError(`Кабінет «${raw}» не знайдено. Доступні: ${list.map((w) => w.title).join(", ") || "жодного"}.`);
  if (hit.length > 1) throw new ToolError(`Під «${raw}» підходить кілька: ${hit.map((w) => w.title).join(", ")}. Уточни.`);
  return { id: hit[0].id, title: hit[0].title };
}

// «Остання активність конектора» - щоб у кабінеті було видно, що підключення живе. Пишемо не
// частіше разу на 5 хв: інакше кожен tools/call давав би зайвий UPDATE.
const usedAt = new Map<string, number>();
function touchUsed({ token: tok, grantId, userId }: McpCtx): void {
  const token = grantId || tok;
  const now = Date.now();
  if (now - (usedAt.get(token) || 0) < 5 * 60_000) return;
  usedAt.set(token, now);
  q(grantId ? `update oauth_grant set last_used_at=now() where id=$1` : `update mcp_token set last_used_at=now() where token=$1`, [token]).catch(() => {});
  // робота через Claude - теж активність: інакше нічний прибиральник вважав би людину, яка місяць
  // працює лише з конектора, неактивною і через 44 дні стер би її контент
  touchActive(userId).catch(() => {});
}

// ============================================================================
// 4. ДОПОМІЖНЕ ДЛЯ ІНСТРУМЕНТІВ
// ============================================================================


const wsTz = async (ws: string) => (await getSettingText(ws, "timezone")) || "Europe/Kyiv";
const short = (id: string) => "#" + String(id).slice(0, 8);
// стан затвердження людською мовою (👥 автор надсилає, редактор затверджує чи повертає з коментарем)
const reviewLabel = (r: string | null | undefined, note?: string | null) =>
  r === "approved" ? "затверджено" : r === "pending" ? "на затвердженні" : r === "needs_work" ? `повернуто на доопрацювання${note ? ` («${String(note).slice(0, 200)}»)` : ""}` : "чернетка";
const oneLine = (s: unknown, n = 140) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};
const fmtWhen = (d: Date | string, tz: string) =>
  new Intl.DateTimeFormat("uk-UA", { timeZone: tz, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(d));
const netList = (a: string[]) => a.map((n) => NET_LABEL[n] || n).join(", ");
const ORIGIN_LABEL: Record<string, string> = {
  mcp: "з Claude", bot: "з бота", diary: "щоденник", manual: "нотатка", rss: "RSS", topic: "тема",
  idea: "ідея", brand: "з бренду", plan: "з плану", gdrive: "Drive", takes: "тейк",
  fireflies: "транскрипт", grain: "транскрипт", meetgeek: "транскрипт",
};
const originLabel = (o: string) => ORIGIN_LABEL[o] || o;

type PostRow = {
  id: string; content: string; review: string | null; channels: any; rubric: string | null;
  intent: string | null; format: string | null; created_at: string; origin: string; media: string | null;
  first_comment: string | null;
};
const POST_SELECT = `select p.id, p.content, p.review, p.review_note, p.channels, p.rubric, p.intent, p.format, p.created_at,
                            p.first_comment, s.origin, ma.filename as media
                       from post p
                       join pipeline_run r on r.id=p.run_id
                       join source s on s.id=r.source_id
                       left join media_asset ma on ma.id=p.media_id`;

async function findPost(ws: string, raw: unknown): Promise<PostRow> {
  const pat = idPattern(raw);
  if (!pat) throw new ToolError("Вкажи id поста - короткий (#a1b2c3d4) або повний. Список: list_drafts.");
  const rows = await q<PostRow>(`${POST_SELECT} where s.workspace_id=$1 and p.id::text like $2 limit 2`, [ws, pat + "%"]);
  if (!rows.length) throw new ToolError(`Пост ${short(pat)} не знайдено в цьому кабінеті. Візьми id зі списку list_drafts.`);
  if (rows.length > 1) throw new ToolError(`На «${pat}» починається кілька постів - дай довший id.`);
  return rows[0];
}

const enabledNets = (channels: any): string[] =>
  NETS.filter((k) => channels?.[k] && channels[k].on);

/**
 * Як текст піде в кожну мережу - видно ДО публікації, а не після. «Дослівно» чи «спакується моделлю
 * кабінету» - це різниця між текстом, який людина затвердила, і переписаним; раніше її не показував
 * жоден інструмент, і тихе переписування помічали лише в самій мережі.
 */
export function publishPlan(channels: any, content: string): { net: string; mode: "own" | "verbatim" | "auto"; len: number; limit: number }[] {
  return enabledNets(channels).map((net) => {
    const own = String(channels?.[net]?.text || "").trim();
    const mode = own ? "own" : channels?.manual_adapt === true ? "verbatim" : "auto";
    return { net, mode, len: (own || String(content || "")).length, limit: CHANNEL_LIMITS[net] || 0 };
  });
}
// Де перевищення ліміту = відмова мережі. Telegram довгий підпис шле окремим повідомленням, а
// 2000 для Facebook - наша рекомендація, не стіна.
const HARD_WALL = new Set(["threads", "instagram", "linkedin", "tiktok", "youtube"]);
export function publishPlanLine(plan: ReturnType<typeof publishPlan>): string {
  return plan.map(({ net, mode, len, limit }) => {
    const how = mode === "own" ? "своя версія" : mode === "verbatim" ? "дослівно" : "спакується моделлю кабінету";
    const over = mode !== "auto" && HARD_WALL.has(net) && limit > 0 && len > limit ? " ⚠️ довше за ліміт - мережа не прийме" : "";
    return `${NET_LABEL[net] || net} - ${how} (${len}${limit ? `/${limit}` : " симв."})${over}`;
  }).join(" · ");
}

// Сторіс підпису не мають: текст поста нікуди не йде і моделлю не пакується, тож «дослівно» чи
// «спакується» там неправда. Кажемо, як вийде насправді, і які мережі сторіс не приймуть.
export function planLineFor(channels: any, content: string, format?: string | null): string {
  if (format !== "story") return publishPlanLine(publishPlan(channels, content));
  const nets = enabledNets(channels);
  const ok = nets.filter((n) => STORY_NETS.includes(n));
  const no = nets.filter((n) => !STORY_NETS.includes(n));
  return [
    ok.length ? `${ok.map((n) => NET_LABEL[n] || n).join(", ")} - сторіс, кожен кадр окремо, без підпису` : "",
    no.length ? `${no.map((n) => NET_LABEL[n] || n).join(", ")} - сторіс через API не приймає ⚠️ зніми цю мережу` : "",
  ].filter(Boolean).join(" · ");
}

// Увімкнути мережі, не затираючи вже адаптовані під них тексти (їх пише «✨ підлаштувати»).
function mergeNets(channels: any, nets: string[]): Record<string, any> {
  const cur: Record<string, any> = { ...(channels || {}) };
  for (const k of NETS) if (cur[k] && typeof cur[k] === "object") cur[k] = { ...cur[k], on: nets.includes(k) };
  for (const k of nets) if (!cur[k]) cur[k] = { on: true };
  return cur;
}

/**
 * Мережі поста, текст якого написав Claude. Одна мережа означає, що текст писали САМЕ під неї, тож
 * публікація має взяти його дослівно. Без позначки publishPostToChannels бачить мережу «без своєї
 * версії» і переписує текст моделлю кабінету: платно, з брифом, якого автор міг і не підтверджувати,
 * і всупереч обіцянці create_draft «нічого не переписує». Позначка та сама, що ставить Lite при
 * генерації під одну мережу (manual_adapt + native), тож обидва шляхи поводяться однаково.
 *
 * authoredNow: текст написано в цьому ж виклику. Коли Claude лише обирає, куди відправити ЧУЖИЙ пост
 * (зроблений у кабінеті), позначку не ставимо: довгий майстер-текст там має спакуватись під ліміт,
 * а не впасти на ньому. Кілька мереж = майстер-текст, і авто-упаковка під кожну лишається.
 */
export function authoredChannels(channels: any, nets: string[], authoredNow: boolean): Record<string, any> {
  const cur = mergeNets(channels, nets);
  const authored = authoredNow || typeof cur.native === "string";
  if (authored && nets.length === 1) { cur.manual_adapt = true; cur.native = nets[0]; }
  else if (nets.length !== 1 && typeof cur.native === "string") { delete cur.native; delete cur.manual_adapt; }
  return cur;
}

// Мережі разом із доданими, порядок - як був (нові в кінці).
export const withNets = (cur: string[], add: string[]): string[] => [...cur, ...add.filter((n) => !cur.includes(n))];
const netsObj = (nets: string[]): Record<string, { on: true }> => Object.fromEntries(nets.map((n) => [n, { on: true as const }]));
const sameNets = (a: string[], b: string[]) => a.length === b.length && a.every((n) => b.includes(n));

/**
 * ➕ Додати мережі до поста, НЕ знімаючи вже обраних. Саме так мають поводитись publish_post і
 * schedule_post з channels: 10.10 сесія Claude «надіслала сторіс ще й у WhatsApp» через publish_post
 * channels: ["whatsapp"], а той ЗАМІНИВ мережі поста - Instagram, Facebook і Telegram вимкнулись, і
 * слот на 19:00 погасився як виконаний (уся «решта» вже надіслана).
 *
 * Текст, який Claude писав під одну мережу (native), для неї і лишається дослівним: копіюємо його у
 * власну версію цієї мережі. Інакше з другою мережею позначка «дослівно» зникла б (кілька мереж -
 * майстер-текст, див. authoredChannels), і модель кабінету переписала б текст, написаний саме під неї.
 */
export function addNets(channels: any, content: string, add: string[]): Record<string, any> {
  const before = enabledNets(channels);
  const fresh = add.filter((n) => !before.includes(n));
  if (!fresh.length) return { ...(channels || {}) };
  const nat = typeof channels?.native === "string" ? channels.native : null;
  const cur = authoredChannels(channels, withNets(before, fresh), false);
  if (nat && cur[nat] && typeof cur[nat] === "object" && !String(cur[nat].text || "").trim() && String(content || "").trim())
    cur[nat] = { ...cur[nat], text: content };
  return cur;
}

/**
 * 🗓 Слоти розкладу, коли пост ставлять не цілим, а лише в частину його мереж (schedule_post з
 * channels: «WhatsApp - завтра о 8:00», а Instagram, Facebook і Telegram стоять на 19:00). Слот без
 * channels іде в усі мережі поста - тож обрані мережі з нього (і з інших слотів) виймаємо, щоб вони
 * не вийшли раніше в чужому слоті. Слот рівно з цими мережами - переносимо, інакше - новий.
 * Чиста функція: що зробити зі слотами, а саме виконання - у schedule_post.
 */
export type SlotRow = { id: string; channels: any };
export function slotPlan(slots: SlotRow[], cur: string[], picked: string[]): {
  whole: boolean; target: string | null; channels: Record<string, any> | null;
  updates: { id: string; channels: Record<string, any> }[]; deletes: string[];
} {
  const all = withNets(cur, picked);
  const own = (s: SlotRow): string[] | null => (s.channels ? NETS.filter((n) => s.channels[n] && s.channels[n].on) : null);
  // увесь пост на цей час - одним слотом: переносимо слот без своїх мереж (інакше перший), а окремі
  // слоти частини мереж прибираємо - вони вийшли б раніше за обраний час і всупереч йому
  if (!picked.length || all.every((n) => picked.includes(n))) {
    const t = slots.find((s) => !s.channels) || slots[0] || null;
    return { whole: true, target: t ? t.id : null, channels: null, updates: [], deletes: slots.filter((s) => s !== t).map((s) => s.id) };
  }
  let target: string | null = null;
  const updates: { id: string; channels: Record<string, any> }[] = [], deletes: string[] = [];
  for (const s of slots) {
    const mine = own(s);
    if (!target && mine && sameNets(mine, picked)) { target = s.id; continue; }
    const covers = mine ?? all;            // слот без своїх мереж іде в усі мережі поста, з доданими теж
    const keep = covers.filter((n) => !picked.includes(n));
    if (mine && keep.length === mine.length) continue;   // з обраними мережами не перетинається
    if (!keep.length) deletes.push(s.id);
    else updates.push({ id: s.id, channels: netsObj(keep) });
  }
  return { whole: false, target, channels: netsObj(picked), updates, deletes };
}

/**
 * 💬 Записати перший коментар у пост. Спільний текст - post.first_comment, свій для мережі -
 * channels.<мережа>.first_comment (порожній рядок = у цій мережі без коментаря), як і в композері.
 * Вертає оновлені канали й рядок для відповіді (null - нічого не мінялось).
 */
export async function applyFirstComment(postId: string, channels: any, fc: unknown, byNet: unknown): Promise<{ channels: any; note: string | null }> {
  const notes: string[] = [];
  let ch = channels;
  if (typeof fc === "string") {
    const t = fc.trim().slice(0, 8000);
    await q(`update post set first_comment=nullif($2,'') where id=$1`, [postId, t]);
    notes.push(t ? "перший коментар задано" : "перший коментар прибрано");
  }
  if (byNet && typeof byNet === "object" && !Array.isArray(byNet)) {
    ch = { ...(channels || {}) };
    for (const n of COMMENT_NETS) if (ch[n] && typeof ch[n] === "object") { const { first_comment: _drop, ...rest } = ch[n]; ch[n] = rest; }
    const own: string[] = [];
    for (const [n, v] of Object.entries(byNet as Record<string, unknown>)) {
      if (!COMMENT_NETS.includes(n) || typeof v !== "string") continue;
      ch[n] = { ...(ch[n] && typeof ch[n] === "object" ? ch[n] : { on: false }), first_comment: v.trim().slice(0, 8000) };
      own.push(`${NET_LABEL[n]}: ${v.trim() ? "свій" : "без коментаря"}`);
    }
    await q(`update post set channels=$2 where id=$1`, [postId, JSON.stringify(ch)]);
    notes.push(own.length ? `винятки коментаря - ${own.join(", ")}` : "винятки коментаря прибрано");
  }
  return { channels: ch, note: notes.length ? notes.join(", ") : null };
}

/** Співавтори Instagram у channels.instagram.collaborators. Вертає рядок для відповіді. */
async function applyCollaborators(ws: string, postId: string, channels: any, v: unknown): Promise<{ channels: any; note: string }> {
  // співавтором не може бути той самий акаунт, яким пост публікується (інший акаунт бренду - може:
  // компанія публікує, а особистий профіль - співавтор)
  const igAcc = await metaAccountFor(ws, "instagram", postAccount(channels, "instagram"));
  const own = igAcc.ok ? igAcc.acc.igUsername : null;
  const r = normCollaborators(v, own);
  const ch = { ...(channels || {}) };
  ch.instagram = { ...(ch.instagram && typeof ch.instagram === "object" ? ch.instagram : { on: false }) };
  if (r.ok.length) ch.instagram.collaborators = r.ok; else delete ch.instagram.collaborators;
  await q(`update post set channels=$2 where id=$1`, [postId, JSON.stringify(ch)]);
  const warn = [r.bad.length ? `не схоже на нік Instagram: ${r.bad.join(", ")}` : "", r.extra.length ? `Instagram приймає до ${IG_MAX_COLLABORATORS} - зайві @${r.extra.join(", @")} не додано` : "",
    r.self.length ? `${r.self.join(", ")} - це сам акаунт, яким пост публікується, співавтором він бути не може` : ""].filter(Boolean);
  const note = (r.ok.length ? `співавтори Instagram: ${r.ok.map((u) => "@" + u).join(", ")}` : "співавторів Instagram прибрано")
    + (warn.length ? ` (⚠️ ${warn.join("; ")})` : "") + (r.ok.length && !ch.instagram.on ? " - але Instagram на пості не обрано" : "");
  return { channels: ch, note };
}
/** 👥 Акаунти мереж для поста (channels.<мережа>.accounts): один або кілька (той самий пост на дві
 *  Сторінки чи у два канали Telegram). Невідомий акаунт - помилка зі списком наявних. */
async function applyAccounts(ws: string, postId: string, channels: any, v: unknown): Promise<{ channels: any; note: string }> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new ToolError("accounts - обʼєкт на кшталт {\"facebook\": [\"Oleg Stepeniev\", \"Rozum.one\"], \"threads\": \"@rozum.one\"}.");
  const choices = await accountChoices(ws);
  const ch = { ...(channels || {}) };
  const notes: string[] = [];
  for (const [net, raw] of Object.entries(v as Record<string, unknown>)) {
    if (!isAccNet(net)) continue;
    const wanted = (Array.isArray(raw) ? raw : [raw]).filter((x): x is string => typeof x === "string").map((x) => x.trim());
    const list = choices[net];
    ch[net] = { ...(ch[net] && typeof ch[net] === "object" ? ch[net] : { on: false }) };
    delete ch[net].account; // старе одиночне поле - тепер список
    const mains = list.filter((a) => a.main);
    const dflt = `${NET_LABEL[net]}: ${net === "telegram" ? "основні канал і група" : "акаунт за замовчуванням"}${mains.length ? ` (${mains.map((a) => a.name).join(", ")})` : ""}`;
    if (!wanted.some(Boolean)) { delete ch[net].accounts; notes.push(dflt); continue; }
    if (!list.length) throw new ToolError(`${NET_LABEL[net]} не підключено в цьому бренді - обирати ${net === "telegram" ? "канал" : "акаунт"} нема з чого.`);
    const picked: AccountChoice[] = [];
    for (const w of wanted.filter(Boolean)) {
      const m = matchAccount(list, w);
      if (!m) throw new ToolError(`${NET_LABEL[net]}: ${net === "telegram" ? "каналу" : "акаунта"} «${w}» у бренді нема. Є: ${list.map((a) => `${a.name}${a.main ? " (основний)" : ""}`).join(", ")}.`);
      if (!picked.includes(m)) picked.push(m);
    }
    // рівно те, що й так за замовчуванням, - не памʼятаємо окремо (зміниться основний - пост піде за ним)
    const same = picked.length === (net === "telegram" ? mains.length : 1) && picked.every((a) => a.main);
    if (same) delete ch[net].accounts; else ch[net].accounts = picked.map((a) => a.id);
    notes.push(`${NET_LABEL[net]}: ${picked.map((a) => a.name).join(" + ")}${ch[net].on ? "" : " (але мережу на пості не обрано)"}`);
  }
  await q(`update post set channels=$2 where id=$1`, [postId, JSON.stringify(ch)]);
  return { channels: ch, note: notes.length ? `акаунти - ${notes.join(", ")}` : "акаунти не змінено" };
}

/** 👥 Якими акаунтами піде пост (лише мережі, де в бренді кілька акаунтів або акаунт обрано явно). */
async function accountsLine(ws: string, channels: any, nets: string[]): Promise<string> {
  const choices = await accountChoices(ws);
  const parts: string[] = [];
  for (const n of nets) {
    if (!isAccNet(n)) continue;
    const list = choices[n], want = postAccounts(channels, n);
    if (list.length < 2 && !want.length) continue;
    const accs = want.length ? want.map((id) => list.find((a) => a.id === id)) : n === "telegram" ? list.filter((a) => a.main) : [list.find((a) => a.main) || list[0]];
    parts.push(`${NET_LABEL[n]} - ${accs.map((a) => a ? a.name : "⚠️ обраний акаунт більше не підключено, обери інший (accounts)").join(" + ")}`);
  }
  return parts.length ? `акаунти: ${parts.join(", ")}` : "";
}

/**
 * Опис фото по кадрах поста (у порядку кадрів). emptyClears: "" прибирає опис (update_post) чи лишає
 * наявний (attach_media - там порожній рядок модель ставить як «без опису», а кадр міг успадкувати
 * опис оригіналу). Вертає, скільки фото тепер з описом.
 */
async function applyAltTexts(postId: string, alts: unknown, opts: { onlyLast?: number; emptyClears: boolean }): Promise<{ set: number; photos: number; skippedVideo: boolean }> {
  const list = (Array.isArray(alts) ? alts : [alts]).map((x) => (typeof x === "string" ? cleanAlt(x) : null));
  const frames = await postMediaList(postId);
  const target = opts.onlyLast ? frames.slice(-opts.onlyLast) : frames;
  let skippedVideo = false;
  for (const [i, m] of target.entries()) {
    const alt = i < list.length ? list[i] : null;
    if (alt === null || (alt === "" && !opts.emptyClears)) continue;
    if (m.kind === "video") { skippedVideo = true; continue; }
    await q(`update media_asset set alt_text=nullif($2,'') where id=$1`, [m.id, alt]);
    if (alt) await altToOriginal(m.id, alt);
  }
  const after = await postMediaList(postId);
  const photos = after.filter((m) => m.kind !== "video");
  return { set: photos.filter((m) => m.alt_text).length, photos: photos.length, skippedVideo };
}

/** Як перший коментар піде в кожну обрану мережу: текст, стан, що заважає. Порожньо - коментаря нема. */
export function commentPlanLines(post: { first_comment?: string | null; channels?: any; format?: string | null },
                                 nets: string[], states: CommentState[], sentNets: string[], granted: string | null,
                                 accName?: (net: string, account: string) => string | null): string[] {
  const any = nets.some((n) => commentFor(post, n)) || !!String(post.first_comment || "").trim();
  if (!any) return [];
  if (post.format === "story") return ["💬 перший коментар: сторіс коментарів не мають - піде лише у звичайних постах"];
  const master = String(post.first_comment || "").trim();
  const out: string[] = master ? [`💬 перший коментар: «${oneLine(master, 200)}»`] : ["💬 перший коментар:"];
  for (const n of nets) {
    const label = NET_LABEL[n] || n;
    if (!COMMENT_NETS.includes(n)) {
      if (master) out.push(`— ${label}: без коментаря (${n === "tiktok" ? "TikTok коментарів через API не приймає" : n === "youtube" ? "коментар у YouTube вимагає окремого дозволу" : "коментарі каналу живуть в окремій групі обговорення, бот туди не пише"})`);
      continue;
    }
    const own = post.channels?.[n]?.first_comment;
    const text = commentFor(post, n);
    if (!text) { if (typeof own === "string") out.push(`— ${label}: без коментаря (так задано для цієї мережі)`); continue; }
    const tag = typeof own === "string" ? ` свій: «${oneLine(text, 120)}»` : "";
    // 👥 пост вийшов у мережу кількома акаунтами - коментар під кожною публікацією, стан кожного окремо
    const sts = states.filter((x) => x.network === n);
    if (sts.length > 1) {
      const nm = (x: CommentState) => (accName && accName(n, x.account || "")) || x.account || "акаунт";
      out.push(`— ${label}: ${sts.map((x) => `${nm(x)} ${x.status === "sent" ? "✓" : x.status === "failed" ? `⚠️ не вийшов: ${x.error || "невідома помилка"}` : "⏳ надсилається"}`).join(" · ")}${tag}`
        + (sts.some((x) => x.status === "failed") ? " (send_first_comment - спробувати ще раз)" : ""));
      continue;
    }
    const st = sts[0];
    const over = text.length > (COMMENT_MAX[n] || 2000) ? ` ⚠️ довший за ${COMMENT_MAX[n]} знаків (${text.length}) - скороти` : "";
    const perm = COMMENT_PERM[n] && granted != null && !granted.split(",").includes(COMMENT_PERM[n])
      ? " ⚠️ немає дозволу на коментарі - Налаштування → Канали → Facebook + Instagram → «💬 Дозволити коментарі»" : "";
    if (st?.status === "sent") out.push(`— ${label}: ✓ надіслано${tag}`);
    else if (st?.status === "failed") out.push(`— ${label}: ⚠️ не вийшов: ${st.error || "невідома помилка"}${tag} (send_first_comment - спробувати ще раз)`);
    else if (st) out.push(`— ${label}: ⏳ надсилається${st.error ? ` (повтор після збою: ${oneLine(st.error, 120)})` : ""}${tag}`);
    else if (sentNets.includes(n)) out.push(`— ${label}: не надіслано - пост вийшов раніше, ніж зʼявився коментар (send_first_comment)${tag}${over}${perm}`);
    else out.push(`— ${label}: піде одразу після публікації${tag}${over}${perm}`);
  }
  return out;
}

/** 📸 Співавтори й опис фото - рядок для get_post (лише коли Instagram обрано). */
async function igExtrasLine(p: PostRow): Promise<string> {
  if (!p.channels?.instagram?.on || p.format === "story") return "";
  const collab = Array.isArray(p.channels.instagram.collaborators) ? p.channels.instagram.collaborators : [];
  const media = await postMediaList(p.id);
  const photos = media.filter((m) => m.kind !== "video");
  const alt = photos.filter((m) => m.alt_text).length;
  // 🖼 обкладинка Reels (відео-пост): є своя - кажемо, нема - Instagram візьме кадр сам
  const cover = media[0]?.kind === "video" ? (await one<{ reel_cover: string | null }>(`select reel_cover from post where id=$1`, [p.id]))?.reel_cover : undefined;
  return `📸 Instagram: ${collab.length ? `співавтори ${collab.map((u: string) => "@" + u).join(", ")}` : "без співавторів"}` +
    (photos.length ? ` · опис фото (alt): ${alt} з ${photos.length}` : "") +
    (cover !== undefined ? ` · обкладинка Reels: ${cover ? short(cover) : "кадр вибере Instagram (update_post з cover_at - свій)"}` : "");
}

const COMMENT_UA: Record<string, string> = { sent: "✓", failed: "⚠️ не вийшов", pending: "⏳ повторимо", sending: "⏳ надсилається" };
async function metaGranted(ws: string): Promise<string | null> {
  return (await one<{ granted: string | null }>(`select granted from meta_config where workspace_id=$1`, [ws]))?.granted ?? null;
}

async function sentMap(ids: string[]): Promise<Map<string, { net: string; link: string | null; at: string; account: string | null }[]>> {
  const out = new Map<string, { net: string; link: string | null; at: string; account: string | null }[]>();
  if (!ids.length) return out;
  // час відправки теж: у списках постів людина питає «коли вийшло», а не «коли я це написав»;
  // 👥 і яким акаунтом - кожна публікація окремо, зі своїм посиланням (пост у двох Сторінках чи двох
  // каналах - два рядки). Назва каналу Telegram - з налаштувань бренду (у рядку публікації лише chat_id).
  const rows = await q<{ post_id: string; net: string; permalink: string | null; at: string; account: string | null }>(
    `select post_id, net, permalink, created_at as at, account_name as account from (
        select tp.post_id, 'telegram'::text as net, tp.permalink, tp.created_at,
               coalesce(tch.title, case tp.chat_id when tc.channel_chat_id then tc.channel_title when tc.group_chat_id then tc.group_title end) as account_name
          from telegram_publish tp join post p on p.id=tp.post_id join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
          left join telegram_config tc on tc.workspace_id=s.workspace_id
          left join telegram_chat tch on tch.workspace_id=s.workspace_id and tch.chat_id=tp.chat_id
         where tp.status='sent' and tp.post_id=any($1)
        union all select post_id, 'threads', permalink, created_at, account_name from threads_publish where status='sent' and post_id=any($1)
        union all select post_id, channel, permalink, created_at, account_name from meta_publish where status='sent' and post_id=any($1)
        union all select post_id, 'linkedin', permalink, created_at, null from linkedin_publish where status='sent' and post_id=any($1)
        union all select post_id, 'youtube', permalink, created_at, null from youtube_publish where status='sent' and post_id=any($1)
        union all select post_id, 'tiktok', permalink, created_at, null from tiktok_publish where status in ('sent','processing') and post_id=any($1)
        -- 📲 WhatsApp-статус: кадри людині в бот надіслано (посилання нема - статус ставить вона сама)
        union all select post_id, 'whatsapp', null, created_at, null from whatsapp_publish where status='sent' and post_id=any($1)
      ) x order by created_at`, [ids]);
  for (const r of rows) {
    const a = out.get(r.post_id) || [];
    a.push({ net: r.net, link: r.permalink, at: r.at, account: r.account });
    out.set(r.post_id, a);
  }
  return out;
}
// назва акаунта публікації за ключем, під яким живуть коментар і метрики («мережа:coalesce(account_id,'')»)
async function pubAccountNames(postId: string): Promise<(net: string, account: string) => string | null> {
  const rows = await q<{ net: string; acc: string; name: string | null }>(
    `select 'threads'::text as net, coalesce(account_id,'') as acc, account_name as name from threads_publish where post_id=$1 and status='sent'
     union all select channel, coalesce(account_id,''), account_name from meta_publish where post_id=$1 and status='sent'`, [postId]);
  const m = new Map(rows.map((r) => [`${r.net}:${r.acc}`, r.name]));
  return (net, account) => m.get(`${net}:${account}`) || null;
}
// «Facebook» - або «Facebook (Rozum.one)», коли пост вийшов у мережу кількома акаунтами
const sentLabel = (all: { net: string; account: string | null }[], x: { net: string; account: string | null }) =>
  `${NET_LABEL[x.net]}${x.account && all.filter((y) => y.net === x.net).length > 1 ? ` (${x.account})` : ""}`;
// найближчий запланований слот кожного поста (для списків «коли вийде»)
async function plannedMap(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!ids.length) return out;
  for (const r of await q<{ post_id: string; at: string }>(
    `select post_id, min(scheduled_at) as at from schedule_slot where status='planned' and post_id=any($1) group by post_id`, [ids])) out.set(r.post_id, r.at);
  return out;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SLOT_STATE: Record<string, string> = { planned: "чекає публікації", posting: "публікується", posted: "опубліковано", failed: "не вийшло" };

// Які САМЕ акаунти підключені: «Threads підключено» без імені не дає звірити, чи це той профіль
// (фідбек тестера). Беремо те, що вже лежить у конфігах мереж, без запитів в API.
async function accountNames(ws: string): Promise<Record<string, string>> {
  const [th, mt, tgc, li] = await Promise.all([
    one<{ username: string | null }>(`select username from threads_config where workspace_id=$1 and access_token is not null`, [ws]),
    one<{ page_name: string | null; ig_username: string | null; page_token: string | null; ig_user_id: string | null }>(
      `select page_name, ig_username, page_token, ig_user_id from meta_config where workspace_id=$1`, [ws]),
    one<{ channel_title: string | null; channel_username: string | null; channel_chat_id: string | null }>(
      `select channel_title, channel_username, channel_chat_id from telegram_config where workspace_id=$1`, [ws]),
    one<{ display_name: string | null }>(`select display_name from linkedin_config where workspace_id=$1`, [ws]),
  ]);
  const out: Record<string, string> = {};
  if (th?.username) out.threads = "@" + th.username.replace(/^@/, "");
  if (mt?.page_token && mt.ig_user_id && mt.ig_username) out.instagram = "@" + mt.ig_username.replace(/^@/, "");
  if (mt?.page_token && mt.page_name) out.facebook = `Сторінка «${mt.page_name}»`;
  // 👥 кілька акаунтів однієї мережі: усі, основний першим
  const choices = await accountChoices(ws);
  for (const n of MULTI_NETS) {
    const list = choices[n];
    if (list.length < 2) continue;
    const nm = (a: AccountChoice) => (n === "facebook" ? `«${a.name}»` : a.name);
    out[n] = `${n === "facebook" ? "Сторінки " : ""}${list.map((a) => nm(a) + (a.main ? " - основн" + (n === "facebook" ? "а" : "ий") : "")).join(", ")}`;
  }
  if (tgc?.channel_chat_id) out.telegram = [tgc.channel_title ? `«${tgc.channel_title}»` : "", tgc.channel_username ? "@" + tgc.channel_username.replace(/^@/, "") : ""].filter(Boolean).join(" ") || tgc.channel_chat_id;
  // 📣 кілька каналів і груп Telegram: усі (основні - ті, куди пост іде без вибору)
  if (choices.telegram.length > 1) out.telegram = `канали ${choices.telegram.map((a) => `«${a.name}»${a.main ? " - основний" : ""}`).join(", ")}`;
  if (li?.display_name) out.linkedin = li.display_name;
  // 🎬 YouTube і TikTok - по одному акаунту на бренд
  const [yt, tt] = await Promise.all([
    one<{ channel_title: string | null }>(`select channel_title from youtube_config where workspace_id=$1`, [ws]),
    one<{ display_name: string | null; username: string | null; scopes: string | null }>(`select display_name, username, scopes from tiktok_config where workspace_id=$1`, [ws]),
  ]);
  if (yt) out.youtube = `канал «${yt.channel_title || "YouTube"}»`;
  if (tt) out.tiktok = [tt.username ? "@" + tt.username : tt.display_name || "TikTok",
    !tt.scopes || String(tt.scopes).includes("video.publish") ? "" : "поки лише чернетки"].filter(Boolean).join(", ");
  return out;
}

// ============================================================================
// 5. ІНСТРУМЕНТИ
// ============================================================================

// Інструмент може віддати не лише текст, а й картинки. Вони йдуть ОКРЕМИМИ блоками MCP: так модель
// бачить, що саме пропонує сток чи що згенерувалось, і обирає очима, а не за підписом фотографа.
export type ToolImage = { data: string; mimeType: string };
export type ToolOut = { text: string; images?: ToolImage[] };

type ToolDef = {
  name: string;
  title: string;
  description: string;
  properties: Record<string, any>;
  required?: string[];
  readOnly?: boolean;
  run: (ws: string, a: Record<string, any>, ctx: McpCtx) => Promise<string | ToolOut>;
};

/** Результат інструмента → content MCP: спершу текст (з назвою кабінету), далі картинки. */
export function toContent(head: string, out: string | ToolOut): unknown[] {
  const o: ToolOut = typeof out === "string" ? { text: out } : out;
  const blocks: unknown[] = [{ type: "text", text: head + (o.text || "Готово.") }];
  for (const im of o.images || []) if (im?.data) blocks.push({ type: "image", data: im.data, mimeType: im.mimeType || "image/jpeg" });
  return blocks;
}

// Мініатюри для відповіді: маленькі (≤320px, JPEG), бо кожна картинка йде в контекст моделі.
async function urlThumb(url: string): Promise<ToolImage | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 10000);
    const res = await fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(t));
    if (!res.ok) return null;
    const small = await sharp(Buffer.from(await res.arrayBuffer())).resize(320, 320, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer();
    return { data: small.toString("base64"), mimeType: "image/jpeg" };
  } catch { return null; }
}
async function fileThumb(filename: string): Promise<ToolImage | null> {
  const buf = await getThumb(filename);
  return buf ? { data: buf.toString("base64"), mimeType: "image/jpeg" } : null;
}

// Мініатюри для СПИСКУ дрібніші за звичайні: 12 штук у одній відповіді мають лишатись легкими,
// а щоб обрати фото під пост, 256 пікселів вистачає
async function smallThumb(filename: string): Promise<ToolImage | null> {
  const buf = await getThumb(filename);
  if (!buf) return null;
  try {
    const small = await sharp(buf).resize(256, 256, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 65 }).toBuffer();
    return { data: small.toString("base64"), mimeType: "image/jpeg" };
  } catch { return null; }
}

// ---- медіатека кабінету ----
// Власні фото автора: завантажені в кабінет, із Google Drive, надіслані боту чи в щоденник.
// Похідне (кропи під пости, AI, сток, технічні копії) за замовчуванням не показуємо: це копії
// того, що вже стоїть у постах, і вони лише розмивали б вибір.
export const OWN_MEDIA = ["upload", "gdrive", "diary", "bot", "montage"];
export const GEN_MEDIA = ["ai", "pexels"];
const MEDIA_PAGE = 12;
const MEDIA_SRC: Record<string, string> = { upload: "завантажено", gdrive: "Google Drive", diary: "щоденник", bot: "з бота", ai: "AI", pexels: "сток", broll: "b-roll", montage: "змонтовано" };
// Де фото вже стоїть: напряму (post.media_id) або через кроп-копію під формат поста, яку
// attachCroppedImage позначає external_id = id оригіналу. Кропи, зроблені до цієї позначки,
// відстежити нема як - такі фото просто виглядають вільними.
// Кадр каруселі (post_slide) рахується так само: фото, що стоїть третім кадром, «уже в пості». І кліп,
// із якого змонтовано відео поста (made_from), - теж.
const USED_IN = `(select string_agg(left(u.pid::text, 8), ',' order by u.created_at desc) from (
                    select distinct p.id as pid, p.created_at
                      from post p
                      left join post_slide ps on ps.post_id = p.id
                      left join media_asset c on c.id = p.media_id
                      left join media_asset cs on cs.id = ps.media_id
                     where p.media_id = a.id or ps.media_id = a.id
                        or (c.source = 'crop' and c.external_id = a.id::text)
                        or (cs.source = 'crop' and cs.external_id = a.id::text)
                        or a.id = any(c.made_from)) u)`;
export const usedList = (usedIn: string | null | undefined): string =>
  String(usedIn || "").split(",").filter(Boolean).map((x) => "#" + x).join(", ");

// «· є фото» / «· карусель, 5 кадрів» - щоб модель бачила, що в пості вже стоїть
export const fmtDur = (sec: unknown): string => {
  const n = Math.round(Number(sec) || 0);
  return n ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` : "";
};
export const mediaLine = (media: Array<{ id: string; kind?: string; duration?: number | null }>, format?: string | null): string =>
  format === "story" ? (media.length ? ` · сторіс, ${media.length} ${media.length === 1 ? "кадр" : "кадрів"}` : " · сторіс без кадрів")
    : !media.length ? "" : media[0].kind === "video" ? ` · відео${fmtDur(media[0].duration) ? " " + fmtDur(media[0].duration) : ""}`
    : media.length === 1 ? " · є фото" : ` · карусель, ${media.length} кадрів`;
// id файлу з медіатеки: короткий #a1b2c3d4 або повний, лише свій кабінет
async function libraryMediaId(ws: string, raw: unknown): Promise<{ id: string; kind: string }> {
  const pat = idPattern(raw);
  if (!pat) throw new ToolError("Вкажи id з list_media (#a1b2c3d4).");
  const rows = await q<{ id: string; kind: string }>(`select id, kind from media_asset where workspace_id=$1 and id::text like $2 limit 2`, [ws, pat + "%"]);
  if (!rows.length) throw new ToolError(`Файлу ${short(pat)} у медіатеці цього кабінету немає. Візьми id зі списку list_media.`);
  if (rows.length > 1) throw new ToolError(`На «${pat}» починається кілька файлів - дай довший id.`);
  return rows[0];
}
// лише зображення (кадри каруселі, стоп для відео тут, а не в сирій помилці БД)
async function libraryImageId(ws: string, raw: unknown): Promise<string> {
  const m = await libraryMediaId(ws, raw);
  if (m.kind === "audio") throw new ToolError("Це запис голосу, а не фото - він стає озвучкою в montage_video (voice: audio).");
  if (m.kind !== "image") throw new ToolError("Це відео, а не фото. Відео прикріплюється саме (attach_media з одним id) - поруч із ним фото не буває.");
  return m.id;
}

const ASPECTS = ["4:5", "1:1", "16:9", "9:16"];
const aspectArg = (v: unknown): string => (ASPECTS.includes(String(v)) ? String(v) : "4:5");

const S = (description: string, extra: Record<string, any> = {}) => ({ type: "string", description, ...extra });
const N = (description: string, extra: Record<string, any> = {}) => ({ type: "integer", description, ...extra });
const NETS_ARG = { type: "array", items: { type: "string", enum: NETS }, description: "Мережі: telegram, instagram, facebook, threads, linkedin, youtube, tiktok (youtube і tiktok - лише для поста з відео)." };
// 🎬 YouTube і TikTok: налаштування поста (лише відео-пост)
const YT_ARG = {
  type: "object",
  description: "YouTube (лише пост із відео): title - назва до 100 символів (не задано - перший рядок тексту), privacy - public (типово) | unlisted | private, made_for_kids - чи відео для дітей (типово false, вимога YouTube), ai_generated - позначка «змінений чи синтетичний вміст» (AI-голос, згенеровані обличчя). Вертикальне відео до 3 хв YouTube сам показує як Shorts.",
  properties: { title: { type: "string" }, privacy: { type: "string", enum: ["public", "unlisted", "private"] }, made_for_kids: { type: "boolean" }, ai_generated: { type: "boolean" } },
};
const TT_ARG = {
  type: "object",
  description: "TikTok (лише пост із відео). Без privacy відео йде в ЧЕРНЕТКИ TikTok: людина відкриває застосунок і публікує сама (підпис туди не переноситься). Щоб опублікувати одразу, СПИТАЙ людину, хто бачитиме відео - TikTok забороняє обирати це за неї: privacy - public | friends | followers | private. allow_comments, allow_duet, allow_stitch - типово вимкнені, вмикай лише коли людина сказала. your_brand - реклама власного бізнесу (позначка «Promotional content»), branded_content - оплачена співпраця з іншим брендом («Paid partnership», не може бути private). ai_generated - відео створено з AI. mode - direct (одразу) | draft (у чернетки). Публікуючи одразу, людина погоджується з Music Usage Confirmation TikTok - скажи їй про це.",
  properties: {
    privacy: { type: "string", enum: ["public", "friends", "followers", "private"] }, mode: { type: "string", enum: ["direct", "draft"] },
    allow_comments: { type: "boolean" }, allow_duet: { type: "boolean" }, allow_stitch: { type: "boolean" },
    your_brand: { type: "boolean" }, branded_content: { type: "boolean" }, ai_generated: { type: "boolean" },
  },
};
// застосувати youtube/tiktok з аргументів до поста; помилка - людською мовою, до будь-якого запису
async function applyVideoNets(postId: string, channels: any, a: any): Promise<{ channels: any; notes: string[] }> {
  if (a.youtube === undefined && a.tiktok === undefined) return { channels, notes: [] };
  const ch = { ...(channels || {}) }, notes: string[] = [];
  if (a.youtube !== undefined) {
    const r = mergeYt(ch.youtube, a.youtube);
    if (r.error) throw new ToolError(r.error);
    ch.youtube = { ...r.value, on: ch.youtube?.on === true };
    notes.push(`YouTube: ${ytLine(ytOpts(ch.youtube))}${ch.youtube.on ? "" : " - але YouTube на пості не обрано"}`);
  }
  if (a.tiktok !== undefined) {
    const r = mergeTt(ch.tiktok, a.tiktok);
    if (r.error) throw new ToolError(r.error);
    ch.tiktok = { ...r.value, on: ch.tiktok?.on === true };
    notes.push(`TikTok: ${ttLine(ttOpts(ch.tiktok))}${ch.tiktok.on ? "" : " - але TikTok на пості не обрано"}`);
  }
  await q(`update post set channels=$2 where id=$1`, [postId, JSON.stringify(ch)]);
  return { channels: ch, notes };
}
// 🎬 рядки get_post: як вийде відео в YouTube і TikTok (і що з ним зараз у TikTok)
async function videoNetsLines(p: PostRow): Promise<string[]> {
  const on = VIDEO_NETS.filter((n) => p.channels?.[n]?.on);
  if (!on.length) return [];
  const media = await postMediaList(p.id);
  const isVideo = media.length === 1 && media[0].kind === "video" && p.format !== "story";
  const out: string[] = [];
  if (!isVideo) out.push(`⚠️ ${netList(on)} приймає лише відео - прикріпи відео (list_media kind: "video" → attach_media) або прибери ${on.length > 1 ? "ці мережі" : "цю мережу"}`);
  if (on.includes("youtube")) out.push(`▶️ YouTube: ${ytLine(ytOpts(p.channels.youtube), titleFrom(p.channels.youtube?.text || p.content))}`);
  if (on.includes("tiktok")) {
    const st = await one<{ status: string; mode: string | null; permalink: string | null; error: string | null }>(
      `select status, mode, permalink, error from tiktok_publish where post_id=$1`, [p.id]);
    out.push(`🎵 TikTok: ${ttLine(ttOpts(p.channels.tiktok))}` + (st ? (st.status === "processing" ? " · ⏳ TikTok ще обробляє відео"
      : st.mode === "inbox" && !st.permalink ? " · 📥 відео в чернетках TikTok - людина публікує його в застосунку" : "") + (st.error ? ` · ⚠️ ${st.error}` : "") : ""));
  }
  return out;
}
const FC_BY_NET_ARG = {
  type: "object",
  description: "Свій перший коментар для окремих мереж, коли спільний не годиться (у LinkedIn - посилання, в Instagram - хештеги). Порожній рядок - у цій мережі без коментаря. Передаєш обʼєкт - він ЗАМІНЮЄ всі винятки: мережі, яких у ньому нема, беруть спільний first_comment.",
  properties: Object.fromEntries(COMMENT_NETS.map((n) => [n, { type: "string" }])),
  additionalProperties: false,
};
const COLLAB_ARG = { type: "array", items: { type: "string" }, description: `Instagram: співавтори (collab) - до ${IG_MAX_COLLABORATORS} ніків (@partner). Кожен отримає запрошення, і після згоди пост зʼявиться і в його профілі. Фото, карусель і Reels; сторіс - ні. У update_post порожній масив прибирає співавторів.` };
const ACC_VAL = { anyOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] };
const ACCOUNTS_ARG = {
  type: "object",
  description: "Куди саме публікувати, якщо в мережі в бренді кілька акаунтів (особистий і компанії) чи каналів: для facebook - назва Сторінки, для instagram і threads - @нік, для telegram - назва каналу (або id з workspace_info). Кілька - масивом: той самий пост піде в кожен (напр. {\"facebook\": [\"Oleg Stepeniev\", \"Rozum.one\"]}). Порожній рядок - за замовчуванням (основний акаунт; у Telegram - основні канал і група). Мережі, яких тут нема, не змінюються.",
  properties: { facebook: ACC_VAL, instagram: ACC_VAL, threads: ACC_VAL, telegram: ACC_VAL },
  additionalProperties: false,
};
const ALT_ARG = { type: "array", items: { type: "string" }, description: "Опис фото (alt-текст) для незрячих і пошуку, по одному на кадр у тому ж порядку (1-2 речення, що на фото); порожній рядок прибирає опис кадру. Іде в Instagram (фото й кадри каруселі) і LinkedIn; у відео й сторіс мережі його не приймають." };
const FC_ARG = S("Перший коментар під постом від імені автора: посилання (у LinkedIn і Facebook воно в тексті ріже охоплення, у коментарі - ні), хештеги для Instagram, заклик. Іде одразу після публікації в Instagram, Facebook, LinkedIn і Threads (там - відповіддю автора). У Telegram і в сторіс коментаря немає. У update_post порожній рядок прибирає коментар.");

const ASPECT_ARG = { type: "string", enum: ASPECTS, description: "Формат: 4:5 (типово - найбільше місця в стрічці, підходить усім мережам), 1:1, 16:9, 9:16 (сторіс; для поста формату story - типово)." };

// Інструменти кабінетів свідомо БЕЗ аргументу workspace (див. WS_ARG): перемикати кабінет,
// перебуваючи в іншому кабінеті, - це зайва плутанина на рівному місці.
// ⏰ schedule_post з at: "best": найближчий майбутній (≥ через 15 хв) найкращий час першої мережі поста,
// для якої статистики досить; у межах дня - спершу найкраще вікно; час, де в мережі вже стоїть інший пост,
// пропускається (якщо не force). Нема даних - чесно, чому, і прохання назвати час самому.
async function nextBestTime(ws: string, p: { id: string; channels: any }, nets: string[], tz: string, force: boolean): Promise<{ at: Date | null; why: string; note: string }> {
  const { items } = await bestTimesFor(ws);
  const mains = await mainAccountIds(ws);
  let chosen = "", list: string[] = [], whose = "";
  for (const n of nets) {
    const accs = postAccounts(p.channels, n);
    const acc = accs.length === 1 ? accs[0] : accs.length ? null : ((mains as any)[n] || null);
    const pk = pickTimes(items, n, acc);
    if (pk.times.length) {
      chosen = n; list = pk.times;
      // чий це час: свій акаунта, а якщо в акаунта своєї поради ще нема - мережі разом (так і кажемо)
      const own = pk.item?.accountName || items.find((b) => b.key === `${n}:${acc}`)?.accountName || "";
      whose = pk.pooled ? `${own ? ` ${own}` : ""} (своєї статистики ще замало - беру час мережі разом)` : own ? ` ${own}` : "";
      break;
    }
  }
  if (!chosen) {
    const why = nets.filter((n) => ["threads", "instagram", "facebook"].includes(n)).map((n) => items.find((b) => b.key === n)?.text || `${NET_LABEL[n]}: постів зі статистикою ще нема.`);
    return { at: null, note: "", why: `Найкращого часу з твоєї статистики поки нема${why.length ? " - " + why.join(" ") : " (Telegram і LinkedIn не віддають переглядів постів)"}. Назви час сам, наприклад «завтра 19:00».` };
  }
  const [Y, Mo, D] = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).split("-").map(Number);
  for (let d = 0; d < 8; d++) {
    const day = new Date(Date.UTC(Y, Mo - 1, D + d, 12));
    for (const t of list) {
      const [h, m] = t.split(":").map(Number);
      const c = zonedToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), h, m, tz);
      if (c.getTime() < Date.now() + 15 * 60 * 1000) continue;
      if (!force && (await scheduleConflicts(ws, p.id, c, nets)).length) continue;
      return { at: c, why: "", note: `⏰ ${NET_LABEL[chosen]}${whose}: найкращий час з твоєї статистики - ${list.join(" і ")}.` };
    }
  }
  return { at: null, note: "", why: `Найближчого тижня найкращі години ${NET_LABEL[chosen]} (${list.join(", ")}) уже зайняті іншими постами. Назви час сам або force: true.` };
}

// ♻️ вічнозелена черга: рядок у get_post і стан для інструмента evergreen
async function evergreenLine(postId: string, tz: string): Promise<string> {
  const [eg, rep] = await Promise.all([
    one<{ status: string; note: string | null; last_at: string | null }>(`select status, note, last_at from evergreen_item where post_id=$1`, [postId]),
    one<{ repeat_of: string | null }>(`select repeat_of from post where id=$1`, [postId]),
  ]);
  if (rep?.repeat_of) return `♻️ повтор хіта ${short(rep.repeat_of)}`;
  if (!eg) return "";
  return eg.status === "active"
    ? `♻️ у вічнозеленій черзі${eg.last_at ? ` (останній повтор - ${fmtWhen(eg.last_at, tz)})` : ""}`
    : `♻️ не повторюється: ${eg.note || "прибрано з черги"}`;
}
const egSettingsLine = (s: EgSettings) =>
  `${s.on ? "увімкнено" : "вимкнено"} · ${s.perWeek} ${s.perWeek === 1 ? "повтор" : s.perWeek < 5 ? "повтори" : "повторів"} на тиждень · той самий пост не частіше ніж раз на ${s.gapWeeks} тиж., до ${s.maxRepeats} разів · ` +
  `${s.fresh ? "свіжий перший рядок (дешева модель, копійки)" : "дослівно, без AI"} · ${s.autoAdd ? `хіти від ×${s.minMult.toFixed(1)} норми додаються самі` : "хіти додаєш сам (add)"}`;
function egState(v: EgView, tz: string): string {
  const day = (iso: string) => fmtWhen(iso, tz);
  const act = v.items.filter((i) => i.status === "active"), off = v.items.filter((i) => i.status !== "active");
  const lines = [`♻️ Вічнозелена черга: ${egSettingsLine(v.settings)}. Цього тижня створено повторів: ${v.weekUsed} з ${v.settings.perWeek}.`];
  lines.push(v.upcoming.length ? "Найближчі повтори (скасувати - delete_post, поправити - update_post):" : "Найближчих повторів у календарі нема.");
  for (const u of v.upcoming) lines.push(`- ${short(u.id)} ${day(u.at)} · ${netList(u.nets)} · «${oneLine(u.title, 80)}» (повтор ${short(u.of)})`);
  lines.push(act.length ? `Бібліотека (${act.length}):` : "Бібліотека порожня - додай пост (action: add) або дочекайся хітів.");
  for (const i of act.slice(0, 20))
    lines.push(`- ${short(i.postId)}${i.bestMult != null ? ` ×${i.bestMult.toFixed(1)}` : ""} · повторів ${i.repeats}/${v.settings.maxRepeats}` +
      `${i.repeats >= v.settings.maxRepeats ? " (вичерпано)" : i.nextAt ? ` · наступний не раніше ${day(i.nextAt)}` : ""} · ${i.nets.length ? netList(i.nets) : "-"}` +
      `${i.addedBy === "auto" ? " · хіт" : ""} · «${oneLine(i.title, 80)}»`);
  if (off.length) {
    lines.push(`Не повторюються (${off.length}):`);
    for (const i of off.slice(0, 10)) lines.push(`- ${short(i.postId)} «${oneLine(i.title, 60)}» - ${i.note || "прибрано"}`);
  }
  if (v.hits.length) lines.push("Хіти, яких ще нема в черзі (action: add):", ...v.hits.map((h) => `- ${short(h.postId)} ×${h.mult.toFixed(1)} «${oneLine(h.title, 80)}»`));
  return lines.join("\n");
}

// Відповідь про готовий монтаж: що вийшло (з кадрами - щоб Claude перевірив субтитри очима) і де воно.
async function montageReport(ws: string, j: { status: string; result: any; error: string | null }): Promise<ToolOut> {
  if (j.status === "idle") return { text: "⚠️ Сервер перезапустився посеред монтажу - запусти montage_video ще раз." };
  if (j.status === "error" || !j.result) throw new ToolError(j.error || "Монтаж не вдався.");
  // 🔤 субтитри на відео поста (update_post з add_subtitles) - інший підсумок
  const sr = j.result as { postId?: string; frames?: number; lang?: string; variants?: string[]; warnings?: string[]; videos?: unknown };
  if (!Array.isArray(sr.videos) && sr.frames) {
    const ln = (l?: string) => SUB_LANGS[l || ""]?.label || l || "";
    return { text: `🔤 Субтитри накладено на ${sr.frames} відео поста ${short(sr.postId || "")}: ${ln(sr.lang)}${sr.variants?.length ? ` + версії ${sr.variants.map(ln).join(", ")}` : ""}.${sr.warnings?.length ? ` ⚠️ ${sr.warnings.join("; ")}.` : ""} Далі: schedule_post чи publish_post.` };
  }
  const r = j.result as MontageResult;
  const vids = r.videos || [];
  const images: ToolImage[] = [];
  for (const v of vids.slice(0, 3)) {
    const sh = await contactSheet(join(MEDIA_DIR, v.filename), v.duration, vids.length > 1 ? 4 : 8, 200).catch(() => null);
    if (sh) images.push({ data: sh.jpeg.toString("base64"), mimeType: "image/jpeg" });
  }
  const subLabel = r.subtitles === "karaoke" ? "субтитри-караоке" : r.subtitles === "lines" ? "підписи" : "без тексту";
  const voiceLabel = r.voice === "tts" ? `AI-голос${r.provider === "azure" ? " (Azure)" : ""}` : r.voice === "audio" ? "голос автора" : r.voice === "clips" ? "звук кліпів" : "без озвучки";
  const post = r.postId ? await one<PostRow>(`select * from post where id=$1`, [r.postId]) : null;
  const vnl = post ? await videoNetsLines(post) : [];
  return {
    text: [
      `🎬 Готово: ${vids.length > 1 ? `${vids.length} частини сторіс (${vids.map((v) => `${short(v.id)} ${fmtDur(v.duration)}`).join(", ")})` : `відео ${short(vids[0]?.id || "")} · ${fmtDur(r.duration)}`} · 9:16 · ${voiceLabel} · ${subLabel}.`,
      [r.template && r.template !== "standard" ? `шаблон: ${TEMPLATES[r.template].label}` : "", r.transition && r.transition !== "none" ? `переходи: ${TRANSITIONS[r.transition]}` : "", r.music ? `музика: ${r.music}` : "", r.smart ? `найкращі моменти взято з ${r.smart} кліп(ів)` : ""].filter(Boolean).join(" · "),
      [r.hook ? `🪝 гачок: «${r.hook}»` : "", r.cut ? `✂️ вирізано паузи й «еее»: -${r.cut.saved} с у ${r.cut.clips} кліп(ах)` : "", r.endCard ? "🏁 фінальна картка бренду" : "",
        r.cover ? `🖼 обкладинка Reels - кадр із гачком ${short(r.cover.id)} (інший кадр: update_post з cover_at)` : ""].filter(Boolean).join(" · "),
      r.transcript ? `Текст: «${oneLine(r.transcript, 400)}»` : "",
      r.variants?.length ? `🌐 Субтитри: ${SUB_LANGS[r.lang || ""]?.label || r.lang} + версії ${r.variants.map((v) => SUB_LANGS[v.lang]?.label || v.lang).join(", ")} (той самий ролик, перекладені субтитри в тих самих місцях) - у кожну мережу піде версія її мови.` : "",
      r.warnings?.length ? `⚠️ ${r.warnings.join("; ")}.` : "",
      r.postId ? `Уже в пості ${short(r.postId)}${post?.format === "story" ? " (сторіс - кожна частина окремим кадром)" : ""}${post && enabledNets(post.channels).length ? ` → ${netList(enabledNets(post.channels))}` : ""}. Далі: schedule_post чи publish_post.`
        : "Відео в медіатеці: прикріпи attach_media (id поста + id відео) або створи пост create_draft і attach_media.",
      ...vnl,
      vnl.some((l) => l.startsWith("🎵 TikTok") && /не обрано|чернетк/.test(l)) ? "TikTok: спитай людину, хто бачитиме відео (update_post з tiktok.privacy - тоді публікується одразу), інакше воно піде в чернетки TikTok." : "",
      images.length ? `Кадри результату нижче${vids.length > 1 ? " - по частинах" : ""}: перевір, що субтитри читаються й не закривають головне.` : "",
    ].filter(Boolean).join("\n"),
    images,
  };
}

/** «так/ні/свій текст» монтажу: true, «auto»/«on» - так; false, «off» - ні; інше - свій текст; порожньо - як у стилі бренду. */
function onOff(v: unknown, max: number): string | boolean | null {
  if (typeof v === "boolean") return v;
  const s = str(v, max);
  if (!s) return null;
  if (/^(auto|on|true|yes|так|ano)$/i.test(s)) return true;
  if (/^(off|false|no|none|ні|без|ne)$/i.test(s)) return false;
  return s;
}

// 🎙 Записи голосу в медіатеці (голосові з бота, диктофон) - озвучка для montage_video.
async function listAudio(ws: string, pageIn: number): Promise<string> {
  const total = (await one<{ n: number }>(`select count(*)::int as n from media_asset where workspace_id=$1 and kind='audio'`, [ws]))?.n || 0;
  if (!total) return "Записів голосу в медіатеці ще немає. Автор надсилає голосове боту в режимі «🎬 Монтаж» (/montage) або заливає файл (M4A, MP3, OGG, WAV) через media_upload_link чи кабінет.";
  const pages = Math.ceil(total / MEDIA_PAGE), page = Math.min(pageIn, pages);
  const rows = await q<{ id: string; original_name: string | null; source: string; created_at: string; duration: number | null }>(
    `select id, original_name, source, created_at, duration from media_asset where workspace_id=$1 and kind='audio' order by created_at desc limit ${MEDIA_PAGE} offset $2`,
    [ws, (page - 1) * MEDIA_PAGE]);
  const tz = await wsTz(ws);
  return [
    `Записи голосу: ${total} · сторінка ${page} з ${pages}.`,
    ...rows.map((r, i) => `${i + 1}. ${short(r.id)} · ${fmtWhen(r.created_at, tz)} · ${MEDIA_SRC[r.source] || r.source}${fmtDur(r.duration) ? ` · ${fmtDur(r.duration)}` : ""}${r.original_name ? ` · ${oneLine(r.original_name, 40)}` : ""}`),
    page < pages ? `Далі - page: ${page + 1}.` : "",
    "Озвучити ним відео: montage_video з voice: \"audio\" і audio: id - субтитри будуть із цього голосу.",
  ].filter(Boolean).join("\n");
}

export const TOOLS: ToolDef[] = [
  {
    name: "list_workspaces",
    title: "Кабінети (бренди)",
    description: "Список кабінетів, до яких у власника конектора є доступ, і який зараз активний. Якщо кабінет один - усе працює як завжди, питання вибору не виникає.",
    properties: {},
    readOnly: true,
    run: async (_ws, _a, ctx) => {
      const list = await listWorkspaces(ctx.userId);
      if (list.length < 2) return `Кабінет один: ${ctx.wsTitle}. Усі інструменти працюють із ним.`;
      return ["Кабінети (активний позначено ▸):", ...list.map((w) =>
        `${w.id === ctx.wsId ? "▸" : " "} ${short(w.id)} ${w.title} (${ROLE_ICON[normRole(w.role)]} ${ROLE_LABEL[normRole(w.role)]})`),
        "", "Перемкнути: switch_workspace. Разова дія в іншому кабінеті: аргумент workspace у будь-якому інструменті."].join("\n");
    },
  },
  {
    name: "switch_workspace",
    title: "Перемкнути кабінет",
    description: "Зробити інший кабінет (бренд) активним для всіх наступних викликів. Перемикання зберігається між чатами - воно живе на конекторі, а не в розмові.",
    properties: { workspace: S("Назва кабінету або його id зі списку list_workspaces.") },
    required: ["workspace"],
    run: async (_ws, a, ctx) => {
      const w = await resolveWsArg(ctx.userId, a.workspace);
      if (ctx.grantId) await q(`update oauth_grant set active_workspace_id=$2 where id=$1`, [ctx.grantId, w.id]);
      else await q(`update mcp_token set active_workspace_id=$2 where token=$1`, [ctx.token, w.id]);
      return `Активний кабінет: ${w.title}. Наступні виклики підуть саме в нього.`;
    },
  },
  {
    name: "workspace_info",
    title: "Стан кабінету",
    description: "Огляд кабінету Holos: бренд, підключені мережі, скільки чернеток, матеріалів, ідей і запланованих публікацій. Почни з цього, якщо не знаєш стану.",
    properties: {},
    readOnly: true,
    run: async (ws, _a, ctx) => {
      const rows = await q<{ key: string; content: string }>(
        `select key, content from settings_block where workspace_id=$1 and key in ('marketing_context','brand_thesis','timezone','output_language','primary_goal')`, [ws]);
      const myRole = await roleIn(ctx.userId, ws);
      const s: Record<string, string> = {};
      for (const r of rows) s[r.key] = r.content || "";
      const [nets, counts] = await Promise.all([
        connectedNets(ws, { video: true }),
        one<{ drafts: number; approved: number; materials: number; ideas: number; planned: number }>(
          `select
             (select count(*) from post p join pipeline_run r on r.id=p.run_id join source src on src.id=r.source_id
               where src.workspace_id=$1 and p.stage='final' and (p.review is null or p.review<>'archived'))::int as drafts,
             (select count(*) from post p join pipeline_run r on r.id=p.run_id join source src on src.id=r.source_id
               where src.workspace_id=$1 and p.stage='final' and p.review='approved')::int as approved,
             (select count(*) from source where workspace_id=$1 and archived=false and coalesce(transcript,'')<>'')::int as materials,
             (select count(*) from idea_bank where workspace_id=$1 and status='new')::int as ideas,
             (select count(*) from schedule_slot ss join post p on p.id=ss.post_id
                join pipeline_run r on r.id=p.run_id join source src on src.id=r.source_id
               where src.workspace_id=$1 and ss.status='planned'
                 and exists (select 1 from jsonb_each(coalesce(p.channels,'{}'::jsonb)) e
                              where jsonb_typeof(e.value)='object' and e.value->>'on'='true'
                                and e.key in ('telegram','threads','facebook','instagram','linkedin','youtube','tiktok')))::int as planned`, [ws]),
      ]);
      const off = NETS.filter((n) => n !== "whatsapp" && !nets.includes(n));
      const acc = await accountNames(ws);
      // 📱 мережі сторіс: профіль Telegram (Telegram Business) і WhatsApp-статус (кадри шле бот людині)
      const [biz, wa, sl] = await Promise.all([brandBiz(ws), waReady(ws), styleSubLangs(ws)]);
      const storyLine = `📱 Сторіс: Instagram і Facebook${biz ? `, профіль Telegram ${bizLabel(biz)}${biz.enabled && biz.can_stories ? "" : " (⚠ без права на сторіс)"}` : ", профіль Telegram - не підключено (Telegram Business: Канали → Telegram → «📲 Сторіс у профілі»)"}, WhatsApp-статус - ${wa ? "бот надішле кадри людині, вона перешле їх у статус" : "потрібен Telegram-бот людини («Підключити наш бот»)"}.`;
      const slKeys = Object.keys(sl);
      return [
        "КАБІНЕТ Holos",
        // 👥 що людині тут можна - щоб модель не пропонувала публікацію автору чи правки «Перегляду»
        myRole && myRole !== "owner" ? `Твоя роль у цьому бренді: ${ROLE_ICON[myRole]} ${ROLE_LABEL[myRole]} - ${ROLE_HINT[myRole]}.` : "",
        s.marketing_context ? `Бренд і аудиторія: ${oneLine(s.marketing_context, 400)}` : "Бренд ще не заповнений (Бренд → Голос у кабінеті).",
        s.brand_thesis ? `Позиціонування: ${oneLine(s.brand_thesis, 200)}` : "",
        s.primary_goal && GOAL_LABELS[s.primary_goal] ? `Головна ціль: ${GOAL_LABELS[s.primary_goal]}` : "",
        `Мова контенту: ${s.output_language || "Українська"} · Часовий пояс: ${s.timezone || "Europe/Kyiv"}`,
        `Підключені мережі: ${nets.length ? nets.map((n) => `${NET_LABEL[n]}${acc[n] ? ` (${acc[n]})` : ""}`).join(", ") : "жодної"}${off.length ? ` · не підключені: ${netList(off)}` : ""}`,
        MULTI_NETS.some((n) => /основн/.test(acc[n] || "")) ? "👥 У мережі кілька акаунтів: пост іде основним, інший - параметр accounts у create_draft / update_post (назва Сторінки чи @нік)." : "",
        storyLine,
        slKeys.length ? `🌐 Мови субтитрів монтажу (Стиль відео): ${slKeys.map((n) => `${NET_LABEL[n] || n} - ${SUB_LANGS[sl[n]]?.label || sl[n]}`).join(", ")}; решта - мовою, якою говорять.` : "",
        `Чернеток: ${counts?.drafts ?? 0} (затверджених ${counts?.approved ?? 0}) · Матеріалів: ${counts?.materials ?? 0} · Ідей у банку: ${counts?.ideas ?? 0} · Заплановано: ${counts?.planned ?? 0}`,
      ].filter(Boolean).join("\n");
    },
  },
  {
    name: "brand_voice",
    title: "Голос бренду",
    description: "Повний брендовий контекст для письма: ніша, аудиторія, tone of voice, реальні приклади постів автора, рубрики, болі клієнта, стоп-слова, підпис. ВИКЛИЧ ЦЕ ПЕРЕД ТИМ, ЯК ПИСАТИ ПОСТ САМОМУ - тоді текст буде в голосі бренду і не коштуватиме кредитів socialio.",
    properties: {},
    readOnly: true,
    run: async (ws) => {
      const rows = await q<{ key: string; content: string }>(`select key, content from settings_block where workspace_id=$1`, [ws]);
      const s: Record<string, string> = {};
      for (const r of rows) s[r.key] = r.content || "";
      const rubs = await q<{ name: string; share: number; description: string }>(
        `select name, share, description from rubric where workspace_id=$1 order by idx`, [ws]);
      const block = (title: string, body: string, cap = 1200) => (body || "").trim() ? `\n## ${title}\n${body.trim().slice(0, cap)}` : "";
      return [
        "ГОЛОС БРЕНДУ (пиши пости САМЕ так; факти не вигадуй - бери з матеріалів або питай автора)",
        block("Бренд і аудиторія", s.marketing_context, 1800),
        block("Позиціонування", s.brand_thesis, 400),
        block("Болі клієнта", s.pain_points, 1200),
        block("Tone of voice", s.tone_of_voice || s.tone_of_voice_derived, 1800),
        briefMismatch(s.strategy_brief || "", brandTextOf(s))
          ? "\n## Стратегічний бриф\n(не показано: бриф описує інший бізнес, ніж опис бренду вище, - його треба перегенерувати в кабінеті. Орієнтуйся на опис бренду й болі.)"
          : block("Стратегічний бриф", s.strategy_brief, 1800),
        s.voice_address || s.voice_signature || s.voice_stoplist || s.voice_emoji
          ? `\n## Паспорт голосу\n${[
              s.voice_address ? `Звертання: ${s.voice_address}` : "",
              s.voice_signature ? `Підпис/фірмова фраза: ${s.voice_signature}` : "",
              s.voice_stoplist ? `Стоп-слова (НЕ вживати): ${s.voice_stoplist}` : "",
              s.voice_emoji ? `Емодзі: ${s.voice_emoji}` : "",
            ].filter(Boolean).join("\n")}`
          : "",
        rubs.length ? `\n## Рубрики (пропорції набору)\n${rubs.map((r) => `- ${r.name} ~${r.share}%${r.description ? `: ${r.description}` : ""}`).join("\n")}` : "",
        block("Приклади реальних постів автора (еталон ритму й лексики, зміст НЕ копіюй)", s.voice_examples, 2500),
        block("Правила де-AI", s.deai_rules, 400),
        `\n## Мова\n${s.output_language || "Українська"}`,
        "\nГотовий текст зберігай інструментом create_draft - він нічого не переписує і не витрачає кредитів.",
      ].filter(Boolean).join("\n");
    },
  },
  {
    name: "list_materials",
    title: "Матеріали",
    description: "Стрічка матеріалів-сировини кабінету (нотатки, щоденник, статті з RSS, транскрипти) - з оцінкою цікавості. Уривок; повний текст бери через get_material.",
    properties: { limit: N("Скільки матеріалів повернути (1-50, типово 15).", { minimum: 1, maximum: 50 }) },
    readOnly: true,
    run: async (ws, a) => {
      const tz = await wsTz(ws);
      const rows = await q<{ id: string; origin: string; title: string; preview: string; chars: number; created_at: string; ai_score: number | null }>(
        `select id, origin, coalesce(title,'(без назви)') as title, left(coalesce(transcript,''),180) as preview,
                length(transcript) as chars, created_at, ai_score
           from source where workspace_id=$1 and archived=false and coalesce(transcript,'')<>''
         order by (origin='diary') desc, created_at desc limit $2`, [ws, int(a.limit, 15, 1, 50)]);
      if (!rows.length) return "Матеріалів немає. Можеш покласти свій текст через add_material.";
      return rows.map((r) =>
        `${short(r.id)} · ${fmtWhen(r.created_at, tz)} · ${originLabel(r.origin)}${r.ai_score ? ` · ⭐${r.ai_score}/10` : ""} · ${r.chars} симв.\n${r.title}\n${oneLine(r.preview, 160)}`
      ).join("\n\n");
    },
  },
  {
    name: "get_material",
    title: "Матеріал повністю",
    description: "Повний текст одного матеріалу за id зі списку list_materials - сировина, з якої можна писати пост.",
    properties: { id: S("Id матеріалу (короткий #a1b2c3d4 або повний).") },
    required: ["id"],
    readOnly: true,
    run: async (ws, a) => {
      const pat = idPattern(a.id);
      if (!pat) throw new ToolError("Вкажи id матеріалу зі списку list_materials.");
      const rows = await q<{ id: string; title: string; origin: string; transcript: string; created_at: string }>(
        `select id, coalesce(title,'(без назви)') as title, origin, transcript, created_at
           from source where workspace_id=$1 and id::text like $2 limit 2`, [ws, pat + "%"]);
      if (!rows.length) throw new ToolError(`Матеріал ${short(pat)} не знайдено.`);
      if (rows.length > 1) throw new ToolError(`На «${pat}» починається кілька матеріалів - дай довший id.`);
      const m = rows[0];
      return `${short(m.id)} · ${originLabel(m.origin)} · ${fmtWhen(m.created_at, await wsTz(ws))}\n${m.title}\n\n${String(m.transcript || "").slice(0, 12000)}`;
    },
  },
  {
    name: "add_material",
    title: "Додати матеріал",
    description: "Покласти в кабінет сировину (нотатку, транскрипт дзвінка, чернетку думки, статтю). Це НЕ пост - матеріал лягає у стрічку, з нього потім робляться пости.",
    properties: { text: S("Текст матеріалу."), title: S("Назва (необовʼязково - інакше візьмемо перший рядок).") },
    required: ["text"],
    run: async (ws, a) => {
      const text = str(a.text, 60000);
      if (text.length < 10) throw new ToolError("Замало тексту для матеріалу (мінімум 10 символів).");
      const title = str(a.title, 120) || oneLine(text, 90);
      const src = await one<{ id: string }>(
        `insert into source(workspace_id, origin, title, transcript) values($1,'mcp',$2,$3) returning id`, [ws, title, text]);
      await q(`insert into pipeline_run(source_id) values($1)`, [src!.id]);
      return `Матеріал збережено: ${short(src!.id)} «${title}». Він у стрічці Матеріали в кабінеті.`;
    },
  },
  {
    name: "list_ideas",
    title: "Банк ідей",
    description: "Невикористані ідеї з Банку ідей кабінету (їх кладуть з чату, бота чи AI).",
    properties: { limit: N("Скільки ідей повернути (1-50, типово 20).", { minimum: 1, maximum: 50 }) },
    readOnly: true,
    run: async (ws, a) => {
      const rows = await q<{ id: string; text: string; angle: string | null; rubric: string | null; origin: string }>(
        `select id, text, angle, rubric, origin from idea_bank where workspace_id=$1 and status='new'
         order by created_at desc limit $2`, [ws, int(a.limit, 20, 1, 50)]);
      if (!rows.length) return "Банк ідей порожній. Клади ідеї через add_idea.";
      return rows.map((r) => `${short(r.id)} · ${r.origin}${r.rubric ? ` · ${r.rubric}` : ""}\n${oneLine(r.text, 200)}${r.angle ? `\nкут: ${oneLine(r.angle, 120)}` : ""}`).join("\n\n");
    },
  },
  {
    name: "add_idea",
    title: "Додати ідею",
    description: "Зберегти ідею поста в Банк ідей (без генерації тексту).",
    properties: {
      text: S("Суть ідеї."),
      angle: S("Кут подачі (необовʼязково)."),
      rubric: S("Рубрика (необовʼязково)."),
    },
    required: ["text"],
    run: async (ws, a) => {
      const text = str(a.text, 500);
      if (!text) throw new ToolError("Порожня ідея.");
      const r = await one<{ id: string }>(
        `insert into idea_bank(workspace_id, text, angle, rubric, origin) values($1,$2,$3,$4,'bot') returning id`,
        [ws, text, str(a.angle, 300) || null, str(a.rubric, 60) || null]);
      return `Ідею збережено: ${short(r!.id)}.`;
    },
  },
  {
    name: "list_drafts",
    title: "Пости кабінету",
    description: "Пости воркспейсу: чернетки, затверджені або вже опубліковані (з посиланнями). Уривок тексту; повний - через get_post.",
    properties: {
      status: S("Фільтр: all (типово), draft (не затверджені), approved (затверджені), published (вже опубліковані).", { enum: ["all", "draft", "approved", "published"] }),
      limit: N("Скільки постів повернути (1-50, типово 15).", { minimum: 1, maximum: 50 }),
    },
    readOnly: true,
    run: async (ws, a) => {
      const tz = await wsTz(ws);
      const status = ["all", "draft", "approved", "published"].includes(String(a.status)) ? String(a.status) : "all";
      const rows = await q<PostRow>(
        `${POST_SELECT} where s.workspace_id=$1 and p.stage='final' and (p.review is null or p.review<>'archived')
         order by p.created_at desc limit 120`, [ws]);
      const [sent, planned] = await Promise.all([sentMap(rows.map((r) => r.id)), plannedMap(rows.map((r) => r.id))]);
      const limit = int(a.limit, 15, 1, 50);
      const picked = rows.filter((r) => {
        const isSent = sent.has(r.id);
        if (status === "published") return isSent;
        if (status === "approved") return !isSent && r.review === "approved";
        if (status === "draft") return !isSent && r.review !== "approved";
        return true;
      }).slice(0, limit);
      if (!picked.length) return `Постів за фільтром «${status}» немає.`;
      return picked.map((r) => {
        const s = sent.get(r.id) || [];
        const state = s.length ? `опубліковано: ${netList([...new Set(s.map((x) => x.net))])}` : reviewLabel(r.review);
        const nets = enabledNets(r.channels);
        // два часи: коли пост створено і коли він вийшов / вийде - «список показує лише створення»
        const when = [`створено ${fmtWhen(r.created_at, tz)}`,
          s.length ? `вийшов ${fmtWhen(s[0].at, tz)}` : "",
          planned.get(r.id) ? `заплановано на ${fmtWhen(planned.get(r.id)!, tz)}` : ""].filter(Boolean).join(" · ");
        return [
          `${short(r.id)} · ${state} · ${when}`,
          [nets.length ? `мережі: ${netList(nets)}` : "", r.rubric ? `рубрика: ${r.rubric}` : "", r.format && r.format !== "post" ? `формат: ${r.format}` : "", r.media ? "є фото" : ""].filter(Boolean).join(" · "),
          oneLine(r.content, 180),
          s.filter((x) => x.link).map((x) => `${sentLabel(s, x)}: ${x.link}`).join(" · "),
        ].filter(Boolean).join("\n");
      }).join("\n\n");
    },
  },
  {
    name: "get_post",
    title: "Пост повністю",
    description: "Повний текст поста, обрані мережі, персональні версії тексту під мережі, статус публікації й посилання.",
    properties: { id: S("Id поста (короткий #a1b2c3d4 або повний).") },
    required: ["id"],
    readOnly: true,
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      const sent = (await sentMap([p.id])).get(p.id) || [];
      const slot = await one<{ scheduled_at: string; status: string }>(
        `select scheduled_at, status from schedule_slot where post_id=$1 order by (status='planned') desc, scheduled_at limit 1`, [p.id]);
      // слоти лише на частину мереж (schedule_post з channels, ритм каналів) - кожен своїм рядком із мережами
      const planned = await q<{ scheduled_at: string; channels: any }>(`select scheduled_at, channels from schedule_slot where post_id=$1 and status='planned' order by scheduled_at`, [p.id]);
      const tz = await wsTz(ws);
      const slotLines = planned.some((x) => x.channels)
        ? planned.map((x) => `заплановано: ${fmtWhen(x.scheduled_at, tz)} (${SLOT_STATE.planned}) - ${netList(x.channels ? enabledNets(p.channels).filter((n) => x.channels[n] && x.channels[n].on) : enabledNets(p.channels)) || "мереж уже нема"}`)
        : null;
      const busy = await publishingNow(p.id);
      const live = isPublishingNow(p.id);
      const variants = NETS.filter((n) => p.channels?.[n]?.text).map((n) => `— ${NET_LABEL[n]}: ${oneLine(p.channels[n].text, 300)}`);
      return [
        `${short(p.id)} · створено ${fmtWhen(p.created_at, tz)} · ${reviewLabel(p.review, (p as any).review_note)}${mediaLine(await postMediaList(p.id), p.format)}`,
        `мережі: ${enabledNets(p.channels).length ? netList(enabledNets(p.channels)) : "не обрані"}${p.rubric ? ` · рубрика: ${p.rubric}` : ""}${p.format && p.format !== "post" ? ` · формат: ${p.format}` : ""}`,
        await accountsLine(ws, p.channels, enabledNets(p.channels).filter((n) => !sent.some((x) => x.net === n))),
        ...(slotLines || [slot?.scheduled_at ? `заплановано: ${fmtWhen(slot.scheduled_at, tz)} (${SLOT_STATE[slot.status] || slot.status})` : ""]),
        busy.length ? (live
          ? `⏳ публікується просто зараз: ${busy.map((b) => `${NET_LABEL[b.net] || b.net} (з ${fmtWhen(b.since, tz)})`).join(", ")} - дочекайся результату`
          : `⚠️ публікацію в ${netList(busy.map((b) => b.net))} обірвано посеред роботи - наступний publish_post перейме її одразу`) : "",
        enabledNets(p.channels).length ? `публікація: ${planLineFor(p.channels, p.content, p.format)}` : "",
        sent.length ? `опубліковано: ${sent.map((x) => `${NET_LABEL[x.net]}${x.account ? ` (${x.account})` : ""} ${fmtWhen(x.at, tz)}${x.link ? ` ${x.link}` : ""}`).join(", ")}` : "",
        ...commentPlanLines(p, [...new Set([...enabledNets(p.channels), ...sent.map((x) => x.net)])], await commentStates(p.id), [...new Set(sent.map((x) => x.net))], await metaGranted(ws),
          await pubAccountNames(p.id)),
        await igExtrasLine(p),
        ...(await videoNetsLines(p)),
        await evergreenLine(p.id, tz),
        `\n${p.content}`,
        variants.length ? `\nВерсії під мережі:\n${variants.join("\n")}` : "",
      ].filter(Boolean).join("\n");
    },
  },
  {
    name: "create_draft",
    title: "Зберегти готовий пост",
    description: "ГОЛОВНИЙ інструмент: зберегти в кабінет текст, який ти написав САМ. Нічого не переписує і не витрачає AI-кредитів Holos. Перед цим візьми brand_voice, щоб писати в голосі бренду. Одна мережа на пост - текст опублікується дослівно, тож пиши одразу під неї й тримай її ліміт (Threads 500 символів). Кілька мереж - це майстер-текст, який при публікації спакується під кожну (платний виклик). Далі пост можна опублікувати (publish_post) або запланувати (schedule_post).",
    properties: {
      text: S("Готовий текст поста."),
      channels: NETS_ARG,
      rubric: S("Рубрика (необовʼязково)."),
      format: S("Формат: post (типово), carousel, reel, story.", { enum: ["post", "carousel", "reel", "story"] }),
      intent: S("Намір: awareness (знайомство), nurture (прогрів), sale (продаж).", { enum: ["awareness", "nurture", "sale"] }),
      first_comment: FC_ARG,
      first_comment_by_network: FC_BY_NET_ARG,
      instagram_collaborators: COLLAB_ARG,
      accounts: ACCOUNTS_ARG,
      youtube: YT_ARG,
      tiktok: TT_ARG,
      approve: { type: "boolean", description: "true - одразу позначити затвердженим (готовий до календаря)." },
    },
    required: ["text"],
    run: async (ws, a) => {
      const text = str(a.text, 20000);
      if (text.length < 10) throw new ToolError("Замало тексту для поста (мінімум 10 символів).");
      let nets = pickNets(a.channels);
      const story = normFormat(a.format) === "story";
      const connected = await connectedNets(ws, { video: true, story });
      const notConnected = nets.filter((n) => !connected.includes(n));
      if (!nets.length && connected.includes("telegram") && !story) nets = ["telegram"];
      const src = await one<{ id: string }>(
        `insert into source(workspace_id, origin, title, transcript) values($1,'mcp',$2,$3) returning id`,
        [ws, oneLine(text, 90), text]);
      const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src!.id]);
      const post = await one<{ id: string }>(
        `insert into post(run_id, stage, content, channels, rubric, format, intent, review, created_by)
         values($1,'final',$2,$3,$4,$5,$6,$7,$8) returning id`,
        [run!.id, text, JSON.stringify(authoredChannels({}, nets, true)),
         str(a.rubric, 60) || null, normFormat(a.format),
         ["awareness", "nurture", "sale"].includes(String(a.intent)) ? String(a.intent) : null,
         a.approve === true ? "approved" : null, actorId()]);
      await logEvent("info", "mcp", `чернетку створено з Claude (${text.length} симв.)`, null);
      const fc = (a.first_comment !== undefined || a.first_comment_by_network !== undefined)
        ? await applyFirstComment(post!.id, authoredChannels({}, nets, true), a.first_comment, a.first_comment_by_network) : null;
      // акаунти - ДО співавторів: співавтором не може бути саме той акаунт, яким пост публікується
      const accs = a.accounts !== undefined ? await applyAccounts(ws, post!.id, fc ? fc.channels : authoredChannels({}, nets, true), a.accounts) : null;
      const collab = a.instagram_collaborators !== undefined
        ? await applyCollaborators(ws, post!.id, accs ? accs.channels : fc ? fc.channels : authoredChannels({}, nets, true), a.instagram_collaborators) : null;
      const vid = await applyVideoNets(post!.id, collab ? collab.channels : accs ? accs.channels : fc ? fc.channels : authoredChannels({}, nets, true), a);
      const vidOnly = nets.filter((n) => VIDEO_NETS.includes(n));
      const accLine = await accountsLine(ws, accs ? accs.channels : authoredChannels({}, nets, true), nets);
      const fcPlan = fc ? commentPlanLines({ first_comment: typeof a.first_comment === "string" ? a.first_comment : null, channels: fc.channels, format: normFormat(a.format) },
        nets, [], [], await metaGranted(ws)) : [];
      const twin = (await scheduleConflicts(ws, post!.id, null, NETS)).filter((c) => c.kind === "text");
      const storyOff = normFormat(a.format) === "story" ? nets.filter((n) => !STORY_NETS.includes(n)) : [];
      return [
        `Пост збережено: ${short(post!.id)}${a.approve === true ? " (затверджено)" : " (чернетка)"}.`,
        nets.length ? `Мережі: ${netList(nets)}.` : "Мережі не обрані - вкажи їх у publish_post або схвали в кабінеті.",
        accLine ? `👥 ${accLine[0].toUpperCase()}${accLine.slice(1)}.` : "",
        normFormat(a.format) === "story" ? "📱 Сторіс: кожен кадр - окрема сторіс в Instagram, Facebook і профілі Telegram (WhatsApp-статус - кадри надішле бот людині, вона перешле їх у статус); підпису немає, тож думка має бути на кадрах - додай фото/відео (attach_media, типово 9:16) або намалюй кадри з тексту render_carousel." : "",
        storyOff.length ? `⚠️ Сторіс приймають Instagram, Facebook, профіль Telegram і WhatsApp-статус - у ${netList(storyOff)} цей пост не піде.` : "",
        notConnected.length ? `⚠️ Не підключені в кабінеті: ${netList(notConnected)} - туди публікація не піде.` : "",
        // сторіс у Telegram - не канал, а профіль людини: підключається окремо, через Telegram Business
        normFormat(a.format) === "story" && notConnected.includes("telegram") ? "📲 Сторіс у Telegram ідуть в особистий профіль через Telegram Business: людина підключає бота в Telegram → Налаштування → Telegram Business → Чат-боти (право «Керування історіями»); у кабінеті - Канали → Telegram → «📲 Сторіс у профілі»." : "",
        vidOnly.length ? `🎬 ${netList(vidOnly)} приймає лише відео: прикріпи його (list_media kind: "video" → attach_media).${vidOnly.includes("tiktok") && !(a.tiktok && a.tiktok.privacy) ? " У TikTok без privacy відео піде в чернетки - щоб одразу, спитай людину, хто бачитиме відео, і передай tiktok.privacy." : ""}` : "",
        ...vid.notes.map((x) => x + "."),
        twin.length ? `⚠️ Такий самий текст уже є: ${twin.map((c) => `${short(c.postId)} (${c.state === "sent" ? "опубліковано" : "заплановано"})`).join(", ")} - можливо, це дубль (delete_post, якщо так).` : "",
        "Далі: publish_post (опублікувати зараз) або schedule_post (на дату й час).",
      ].filter(Boolean).join(" ") + (fcPlan.length ? "\n" + fcPlan.join("\n") : "") + (collab ? `\n👥 ${collab.note}.` : "");
    },
  },
  {
    name: "update_post",
    title: "Змінити пост",
    description: "Поправити текст поста, обрані мережі, рубрику чи затвердити його. Текст замінюється на твій дослівно, без переписування. Мережі: channels ЗАМІНЮЄ весь набір (чого нема в списку - знімається); додати мережу, не чіпаючи решти, - channels_add, прибрати одну - channels_remove.",
    properties: {
      id: S("Id поста."),
      text: S("Новий текст (необовʼязково)."),
      channels: { ...NETS_ARG, description: "ВЕСЬ набір мереж поста - те, чого нема в списку, буде знято. Щоб лише додати мережу (напр. WhatsApp до сторіс), бери channels_add." },
      channels_add: { ...NETS_ARG, description: "Додати мережі до поста, вже обрані лишаються (напр. [\"whatsapp\"] до сторіс з Instagram і Facebook)." },
      channels_remove: { ...NETS_ARG, description: "Зняти ці мережі з поста, решта лишається." },
      rubric: S("Рубрика (необовʼязково)."),
      format: S("Формат (необовʼязково): post, carousel, reel, story.", { enum: ["post", "carousel", "reel", "story"] }),
      first_comment: FC_ARG,
      first_comment_by_network: FC_BY_NET_ARG,
      instagram_collaborators: COLLAB_ARG,
      accounts: ACCOUNTS_ARG,
      alt_texts: ALT_ARG,
      youtube: YT_ARG,
      tiktok: TT_ARG,
      approve: { type: "boolean", description: "true - затвердити, false - зняти затвердження." },
      evergreen: { type: "boolean", description: "true - додати опублікований пост у вічнозелену чергу (повертатиметься через тижні зі свіжим першим рядком), false - прибрати звідти." },
      cover_at: { type: "number", description: "Обкладинка Reels (відео-пост): кадр на цій секунді відео. Instagram покаже його в сітці профілю (обрізає 9:16 до 3:4 - головне тримай по центру)." },
      subtitle_langs: { type: "object", additionalProperties: { type: "string" }, description: "Мова субтитрів відео в мережах цього поста: {\"telegram\": \"en\", \"whatsapp\": \"cs\"}; \"\" - як у відео (оригінал). Береться версія, яку зробив монтаж; нема - піде оригінал." },
      add_subtitles: { type: "boolean", description: "true - на своє відео поста без тексту накласти субтитри (розшифровка мови) і версії мовами мереж зі «Стилю відео». Фонова робота 1-3 хв; оригінал лишається в медіатеці." },
      cover_media: S("Обкладинка Reels з фото медіатеки (list_media): ріжеться 9:16 туди, де цікаве. Порожній рядок - прибрати обкладинку (Instagram візьме кадр сам)."),
    },
    required: ["id"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      const done: string[] = [];
      // 🔤 мова субтитрів мережі ("" - оригінал); публікація бере версію, яку зробив монтаж
      if (a.subtitle_langs && typeof a.subtitle_langs === "object" && !Array.isArray(a.subtitle_langs)) {
        const ch = { ...(p.channels || {}) };
        const set: string[] = [];
        for (const [n, v] of Object.entries(a.subtitle_langs)) {
          if (!SUB_NETS.includes(n)) continue;
          const l = normSubLang(v) || "";
          ch[n] = { ...(ch[n] && typeof ch[n] === "object" ? ch[n] : { on: false }), sub_lang: l };
          set.push(`${NET_LABEL[n] || n} - ${l ? SUB_LANGS[l].label : "як у відео"}`);
        }
        await q(`update post set channels=$2 where id=$1`, [p.id, JSON.stringify(ch)]);
        p.channels = ch;
        if (set.length) done.push(`мови субтитрів: ${set.join(", ")}`);
      }
      if (a.add_subtitles === true) {
        try {
          const job = await startPostSubtitles(ws, p.id);
          done.push(`субтитри накладаються у фоні (job ${job.id}) - стан: montage_status з цим job, відео саме стане в пост`);
        } catch (e: any) { if (e instanceof MontageError) throw new ToolError(e.message); throw e; }
      }
      if (a.cover_at !== undefined || a.cover_media !== undefined) {
        try {
          const media = a.cover_media ? (await libraryMediaId(ws, a.cover_media)).id : null;
          const at = a.cover_at !== undefined && Number.isFinite(Number(a.cover_at)) ? Number(a.cover_at) : null;
          const c = await setReelCover(ws, p.id, media || at != null ? { media, at } : null);
          done.push(c ? `обкладинка Reels: ${media ? "фото " + short(media) : `кадр ${at} с`} (${short(c.id)})` : "обкладинку прибрано - Instagram візьме кадр сам");
        } catch (e: any) { if (e instanceof MontageError) throw new ToolError(e.message); throw e; }
      }
      if (typeof a.evergreen === "boolean") {
        if (a.evergreen) {
          const r = await addEvergreen(ws, p.id, "user");
          if (!r.ok) throw new ToolError(`${short(p.id)}: ${r.error}.`);
          done.push(r.state === "already" ? "уже у вічнозеленій черзі" : `у вічнозеленій черзі${r.postId !== p.id ? ` (оригінал ${short(r.postId)})` : ""}`);
        } else done.push((await removeEvergreen(ws, p.id)) ? "прибрано з вічнозеленої черги" : "у вічнозеленій черзі його не було");
      }
      if (a.format !== undefined) {
        const f = normFormat(a.format);
        await q(`update post set format=$2 where id=$1`, [p.id, f]);
        done.push(`формат: ${f}` + (f === "story" ? " (сторіс ідуть в Instagram, Facebook, профіль Telegram і WhatsApp-статус, кожен кадр - окремо)" : ""));
      }
      const text = str(a.text, 20000);
      const netArgs = a.channels !== undefined || a.channels_add !== undefined || a.channels_remove !== undefined;
      if (text) {
        await q(`update post set content=$2 where id=$1`, [p.id, text]);
        done.push("текст оновлено");
        // Власна версія мережі, що дослівно дорівнює старому тексту, - це копія (addNets так зберігає
        // текст, написаний під одну мережу), а не адаптація: нехай іде разом із новим текстом.
        const ch = { ...(p.channels || {}) };
        for (const n of NETS) if (ch[n] && typeof ch[n] === "object" && String(ch[n].text || "").trim() && String(ch[n].text).trim() === String(p.content || "").trim()) ch[n] = { ...ch[n], text };
        p.channels = ch;
        // Текст щойно написав Claude: якщо мережа одна, він має піти дослівно (див. authoredChannels).
        // Це ж і доліковує чернетки, збережені до появи позначки, - досить переслати їхній текст.
        await q(`update post set channels=$2 where id=$1`, [p.id, JSON.stringify(netArgs ? ch : authoredChannels(ch, enabledNets(ch), true))]);
      }
      if (netArgs) {
        // channels ЗАМІНЮЄ весь набір, channels_add / channels_remove - додають і знімають, решти не чіпаючи
        const before = enabledNets(p.channels);
        const add = pickNets(a.channels_add), rem = pickNets(a.channels_remove);
        let nets: string[], ch: any;
        if (a.channels !== undefined) {
          nets = withNets(pickNets(a.channels), add).filter((n) => !rem.includes(n));
          ch = authoredChannels(p.channels, nets, !!text);
        } else {
          const fresh = add.filter((n) => !before.includes(n) && !rem.includes(n));
          nets = withNets(before, fresh).filter((n) => !rem.includes(n));
          ch = authoredChannels(addNets(p.channels, text || p.content, fresh), nets, !!text);
        }
        await q(`update post set channels=$2 where id=$1`, [p.id, JSON.stringify(ch)]);
        const added = nets.filter((n) => !before.includes(n)), removed = before.filter((n) => !nets.includes(n));
        done.push(nets.length ? `мережі: ${netList(nets)}` : "мережі знято");
        if (added.length && before.length) done.push(`додано: ${netList(added)}`);
        // зняте мовчки й було пасткою: «мережі: WhatsApp» не казало, що Instagram, Facebook і Telegram пропали
        if (removed.length && nets.length) {
          const planned = (await one<{ n: number }>(`select count(*)::int as n from schedule_slot where post_id=$1 and status='planned'`, [p.id]))?.n || 0;
          done.push(`⚠️ знято: ${netList(removed)}${planned ? " - за розкладом туди вже не вийде" : ""} (повернути - channels_add)`);
        }
        // без жодної мережі пост нікуди не вийде - у календарі він лише висів би порожнім
        if (!nets.length) { const n = await unschedulePost(p.id); if (n) done.push(`знято з розкладу (${n})`); }
        else { const n = await pruneSlots(p.id); if (n) done.push(`слоти лише для знятих мереж прибрано з розкладу (${n})`); }
      }
      const rubric = str(a.rubric, 60);
      if (rubric) { await q(`update post set rubric=$2 where id=$1`, [p.id, rubric]); done.push(`рубрика: ${rubric}`); }
      if (a.first_comment !== undefined || a.first_comment_by_network !== undefined) {
        // канали перечитуємо: вище їх могли щойно змінити (мережі, позначка «дослівно»)
        const chNow = (await one<{ channels: any }>(`select channels from post where id=$1`, [p.id]))?.channels;
        const fc = await applyFirstComment(p.id, chNow, a.first_comment, a.first_comment_by_network);
        if (fc.note) done.push(fc.note);
        // куди пост уже вийшов, коментар сам не піде: або дослати, або там він уже стоїть (змінити
        // коментар у мережі можна лише в ній самій - повторно не шлемо)
        const sentNow = (await alreadySentNetworks(p.id)).filter((n) => COMMENT_NETS.includes(n));
        const has = (await commentStates(p.id)).filter((x) => x.status === "sent" || x.status === "sending").map((x) => x.network);
        const late = sentNow.filter((n) => !has.includes(n)), already = sentNow.filter((n) => has.includes(n));
        if (late.length) done.push(`пост уже вийшов у ${netList(late)} - коментар туди не піде сам: send_first_comment`);
        if (already.length) done.push(`у ${netList(already)} перший коментар уже стоїть - новий текст туди не піде (змінити його можна лише в самій мережі)`);
      }
      if (a.youtube !== undefined || a.tiktok !== undefined) {
        const chNow = (await one<{ channels: any }>(`select channels from post where id=$1`, [p.id]))?.channels;
        done.push(...(await applyVideoNets(p.id, chNow, a)).notes);
      }
      if (a.accounts !== undefined) {
        const chNow = (await one<{ channels: any }>(`select channels from post where id=$1`, [p.id]))?.channels;
        const sentNow = await alreadySentNetworks(p.id);
        const late = Object.keys(a.accounts || {}).filter((n) => sentNow.includes(n));
        done.push((await applyAccounts(ws, p.id, chNow, a.accounts)).note + (late.length ? ` (у ${netList(late)} пост уже вийшов - на той пост це не вплине)` : ""));
      }
      if (a.instagram_collaborators !== undefined) {
        const chNow = (await one<{ channels: any }>(`select channels from post where id=$1`, [p.id]))?.channels;
        done.push((await applyCollaborators(ws, p.id, chNow, a.instagram_collaborators)).note);
      }
      if (a.alt_texts !== undefined) {
        const r = await applyAltTexts(p.id, a.alt_texts, { emptyClears: true });
        done.push(r.photos ? `опис фото: ${r.set} з ${r.photos}` + (r.skippedVideo ? " (у відео alt-тексту мережі не приймають)" : "") : "у поста нема фото - описувати нічого");
      }
      if (typeof a.approve === "boolean") {
        await q(`update post set review=$2 where id=$1`, [p.id, a.approve ? "approved" : null]);
        if (a.approve) approvedNotice(ws, p.id, p.review, actorId()).catch(() => {});   // 👥 автор чекав рішення
        done.push(a.approve ? "затверджено" : "затвердження знято");
        // незатверджений текст не має лишатись у календарі: автопостер відправив би його в мережу
        if (!a.approve) { const n = await unschedulePost(p.id); if (n) done.push(`знято з розкладу (${n})`); }
      }
      if (!done.length) throw new ToolError("Нічого не змінено - передай text, channels (чи channels_add / channels_remove), rubric, format, first_comment, instagram_collaborators, accounts, alt_texts, approve, evergreen або cover_at / cover_media.");
      return `${short(p.id)}: ${done.join(", ")}.`;
    },
  },
  {
    name: "list_media",
    title: "Медіатека кабінету",
    description: "БЕЗКОШТОВНО: власні фото (або з kind: \"video\" - відео) автора з медіатеки кабінету (завантажені в кабінет, із Google Drive, надіслані боту) - з мініатюрами, щоб ти обирав очима; у відео мініатюра - кадр із ролика, плюс тривалість і розмір. Позначено назву файлу (якщо є), в яких постах він уже стоїть і в які мережі вже вийшов. Обране прикріпи через attach_media; назвати файл чи відкласти в архів - update_media. Власне фото чи відео автора майже завжди краще за сток і генерацію - дивись сюди першим. По 12 на сторінку, новіші перші; відкладене в архів не показується (archived: true - лише архів).",
    properties: {
      kind: { type: "string", enum: ["image", "video", "audio"], description: "image (типово) - фото; video - відео (Reels, відео-пости, кліпи для монтажу); audio - записи голосу (озвучка для montage_video)." },
      unused_only: { type: "boolean", description: "true - лише фото, яких ще немає в жодному пості (щоб не повторюватись)." },
      search: S("Пошук за назвою файлу чи іменем, з яким його завантажили (напр. «фасад»)."),
      archived: { type: "boolean", description: "true - лише файли з архіву (відпрацьоване, яке автоархів чи людина відклали)." },
      include_generated: { type: "boolean", description: "true - показати й згенеровані AI та стокові зображення, не лише власні фото автора." },
      page: N("Сторінка (типово 1).", { minimum: 1 }),
    },
    readOnly: true,
    run: async (ws, a) => {
      const audio = a.kind === "audio";
      if (audio) return listAudio(ws, int(a.page, 1, 1, 100000));
      const video = a.kind === "video";
      // власні відео автора - це й b-roll для рілсів (завантажені ним самим)
      const sources = video ? [...OWN_MEDIA, "broll"] : a.include_generated === true ? [...OWN_MEDIA, ...GEN_MEDIA] : OWN_MEDIA;
      const unused = a.unused_only === true;
      const archived = a.archived === true;
      const search = String(a.search || "").trim().slice(0, 80);
      const where = `a.workspace_id=$1 and a.kind='${video ? "video" : "image"}' and a.source = any($2::text[])`
        + ` and a.archived_at is ${archived ? "not null" : "null"}`
        + (search ? ` and (coalesce(a.title,'') ilike $4 or coalesce(a.original_name,'') ilike $4)` : "")
        + (unused ? ` and ${USED_IN} is null` : "");
      const like = "%" + search.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
      const noun = video ? "відео" : "фото";
      const total = (await one<{ n: number }>(`select count(*)::int as n from media_asset a where ${where.replace(/\$4/g, () => "$3")}`, search ? [ws, sources, like] : [ws, sources]))?.n || 0;
      if (!total) {
        if (archived) return `В архіві ${noun} немає${search ? ` за «${search}»` : ""}.`;
        if (search) return `${video ? "Відео" : "Фото"} за «${search}» не знайдено${unused ? " серед вільних" : ""}. Пошук іде за назвою файлу й іменем, з яким його завантажили; без search - уся медіатека.`;
        if (video) return unused
          ? "Вільних відео в медіатеці немає: усі вже стоять у постах. Нові - media_upload_link (заллє папку з комп'ютера) або кабінет: Створення → 🖼 Медіатека."
          : "Відео в медіатеці ще немає. Залити з комп'ютера - media_upload_link (великі файли йдуть частинами), або автор завантажить у кабінеті: Створення → 🖼 Медіатека.";
        return unused
          ? "Вільних фото в медіатеці немає: усі вже стоять у постах. Можна повторити фото (без unused_only), взяти сток (find_stock_photos) або попросити автора завантажити нові: Створення → 🖼 Медіатека."
          : "Медіатека порожня. Автор може завантажити фото в кабінеті (Створення → 🖼 Медіатека, можна одразу пачкою) або підключити папку Google Drive (Інструменти). Поки що - сток (find_stock_photos).";
      }
      const pages = Math.ceil(total / MEDIA_PAGE);
      const page = Math.min(int(a.page, 1, 1, 100000), pages);
      const rows = await q<{ id: string; original_name: string | null; title: string | null; filename: string; source: string; created_at: string; used_in: string | null; duration: number | null; width: number | null; height: number | null; size: number | null }>(
        `select a.id, a.original_name, a.title, a.filename, a.source, a.created_at, ${USED_IN} as used_in, a.duration, a.width, a.height, a.size
           from media_asset a where ${where} order by a.created_at desc limit ${MEDIA_PAGE} offset $3`,
        search ? [ws, sources, (page - 1) * MEDIA_PAGE, like] : [ws, sources, (page - 1) * MEDIA_PAGE]);
      const tz = await wsTz(ws);
      // куди файл уже вийшов (мережі публікацій його постів) - щоб не ставити те саме фото в ту саму мережу вдруге
      const usage = new Map((await libraryItems(ws, { ids: rows.map((r) => r.id) })).map((it) => [it.id, it]));
      const thumbs = await Promise.all(rows.map((r) => smallThumb(r.filename)));
      // номер у тексті мусить збігатися з порядком мініатюр - тож фото без мініатюри (файл не
      // читається) нумеруємо окремо, а не «пропускаємо», інакше модель прикріпила б не те фото
      const shown = rows.map((r, i) => ({ r, t: thumbs[i] })).filter((x) => x.t);
      const broken = rows.filter((_, i) => !thumbs[i]);
      const vmeta = (r: typeof rows[number]) => !video ? "" :
        [fmtDur(r.duration), r.width && r.height ? `${r.width}×${r.height}${r.height > r.width ? " вертикальне" : ""}` : "", r.size ? `${Math.round(r.size / 1048576)} МБ` : ""]
          .filter(Boolean).map((x) => ` · ${x}`).join("");
      const line = (r: typeof rows[number], n: number) =>
        `${n}. ${short(r.id)}${r.title ? ` «${oneLine(r.title, 60)}»` : ""} · ${fmtWhen(r.created_at, tz)} · ${MEDIA_SRC[r.source] || r.source}` + vmeta(r) +
        (r.original_name ? ` · ${oneLine(r.original_name, 40)}` : "") +
        (r.used_in ? ` · ✓ уже в пості ${usedList(r.used_in)}` : "") +
        (usage.get(r.id)?.sent.length ? ` · ✈️ вийшло: ${netList(usage.get(r.id)!.sent)}` : "");
      return {
        text: [
          `Медіатека${archived ? " (архів)" : ""}: ${total} ${noun}${unused ? " без поста" : ""}${search ? ` за «${search}»` : ""} · сторінка ${page} з ${pages}.`,
          ...shown.map((x, i) => line(x.r, i + 1)),
          broken.length ? `Без мініатюри (файл не читається): ${broken.map((r) => short(r.id)).join(", ")}.` : "",
          shown.length ? `Мініатюри нижче, по черзі: ${shown.map((_, i) => i + 1).join(", ")}.` : "",
          page < pages ? `Далі - page: ${page + 1}.` : "",
          video ? "Обране відео прикріпи через attach_media (id поста + один id відео): Instagram - Reels, Facebook - відео, Threads, Telegram (до 50 МБ), LinkedIn."
            : "Обране прикріпи через attach_media (id поста + id фото).",
        ].filter(Boolean).join("\n"),
        images: shown.map((x) => x.t as ToolImage),
      };
    },
  },
  {
    name: "update_media",
    title: "Назвати файли медіатеки, описати або відкласти в архів",
    description: "БЕЗКОШТОВНО: дати файлам медіатеки зрозумілі назви (людина бачить їх у таблиці «🖼 Медіатека» поруч з іменем, з яким файл завантажили, а ти потім знаходиш їх через list_media з search), записати опис фото (alt-текст) або відкласти файли в архів чи повернути. Ти бачиш мініатюри в list_media - назви за тим, що на кадрі: «Фасад до ремонту, Карлові Вари», «Ріжемо бетон - крупний план». Архів лише ховає файл зі списку й вибору фото: пости, публікації, статистика й повтори хітів не змінюються; повернути - archive: false.",
    properties: {
      media: { type: "array", items: { type: "string" }, description: "Id файлів з list_media (#a1b2c3d4)." },
      titles: { type: "array", items: { type: "string" }, description: "Назви в тому ж порядку, що й media (до 120 знаків); порожній рядок прибирає назву. Один рядок на всі файли не дублюй - кожному свою." },
      alt_texts: { type: "array", items: { type: "string" }, description: "Опис кожного фото (alt-текст) у тому ж порядку: 1-2 речення, що на фото. Іде в Instagram і LinkedIn; порожній рядок прибирає опис." },
      archive: { type: "boolean", description: "true - відкласти в архів, false - повернути з архіву (тоді файл більше не ховається автоматично)." },
    },
    required: ["media"],
    run: async (ws, a) => {
      const raw = (Array.isArray(a.media) ? a.media : [a.media]).filter((x: unknown) => x !== undefined && x !== null && String(x).trim()).slice(0, 60);
      if (!raw.length) throw new ToolError("Вкажи id файлів з list_media (#a1b2c3d4).");
      const titles = Array.isArray(a.titles) ? a.titles : a.titles !== undefined ? [a.titles] : null;
      const alts = Array.isArray(a.alt_texts) ? a.alt_texts : a.alt_texts !== undefined ? [a.alt_texts] : null;
      if (!titles && !alts && typeof a.archive !== "boolean") throw new ToolError("Нічого не змінено - передай titles, alt_texts або archive.");
      if (titles && titles.length !== raw.length) throw new ToolError(`titles - по одній назві на кожен файл: файлів ${raw.length}, назв ${titles.length}.`);
      if (alts && alts.length !== raw.length) throw new ToolError(`alt_texts - по одному опису на кожен файл: файлів ${raw.length}, описів ${alts.length}.`);
      const lines: string[] = [];
      const ids: string[] = [];
      for (let i = 0; i < raw.length; i++) {
        const m = await libraryMediaId(ws, raw[i]);
        const hidden = await one<{ source: string }>(`select source from media_asset where id=$1 and source = any($2::text[])`, [m.id, LIB_HIDDEN]);
        if (hidden) { lines.push(`${short(m.id)}: це технічна копія (кроп чи версія), а не файл медіатеки - назви оригінал.`); continue; }
        ids.push(m.id);
        const did: string[] = [];
        if (titles && typeof titles[i] === "string") {
          const t = cleanTitle(titles[i]);
          await setTitle(ws, m.id, t);
          did.push(t ? `назва «${t}»` : "назву прибрано");
        }
        if (alts && typeof alts[i] === "string") {
          if (m.kind !== "image") did.push("опис - лише для фото, у відео мережі його не приймають");
          else {
            const alt = cleanAlt(alts[i]);
            await q(`update media_asset set alt_text=nullif($2,'') where id=$1`, [m.id, alt]);
            did.push(alt ? "опис записано" : "опис прибрано");
          }
        }
        if (did.length) lines.push(`${short(m.id)}: ${did.join(", ")}.`);
      }
      if (typeof a.archive === "boolean" && ids.length) {
        const n = await setArchived(ws, ids, a.archive);
        lines.push(a.archive
          ? (n ? `📦 У архіві: ${n}. Пости й публікації з ними не змінились; повернути - update_media з archive: false.` : "📦 Ці файли вже в архіві.")
          : (n ? `↩ Повернуто з архіву: ${n} - більше не ховаються автоматично.` : "Ці файли й так не в архіві."));
      }
      return lines.join("\n") || "Нічого не змінено.";
    },
  },
  {
    name: "attach_media",
    title: "Прикріпити фото чи відео з медіатеки (одне, карусель або відео)",
    description: `БЕЗКОШТОВНО: прикріпити до поста фото чи відео з медіатеки кабінету (id з list_media). Кілька id фото масивом = КАРУСЕЛЬ у тому ж порядку (перше - обкладинка), до ${MAX_SLIDES} кадрів: Instagram і Threads отримають карусель, Facebook - галерею, Telegram - альбом, LinkedIn - кілька фото. Кожне фото обрізається під формат (типово 4:5; кадри каруселі - в одній пропорції), оригінали в медіатеці лишаються. ВІДЕО - один id (list_media з kind: "video"): воно замінює всі фото поста й публікується як Reels в Instagram, відео у Facebook, Threads, Telegram (до 50 МБ), LinkedIn, YouTube (вертикальне до 3 хв - Shorts) і TikTok; фото поруч із відео не буває. Без append медіа ЗАМІНЮЄ наявне, з append: true фото додаються в кінець. Переставити чи прибрати кадри - edit_post_media. У відповіді - мініатюри того, що вийшло.`,
    properties: {
      id: S("Id поста."),
      // масив, але рядок теж приймаємо: чати, відкриті до каруселей, памʼятають стару схему (один id)
      media: { type: "array", items: { type: "string" }, description: "Id фото з list_media (#a1b2c3d4) по порядку: одне фото - масив з одного id, кілька - карусель." },
      aspect: ASPECT_ARG,
      append: { type: "boolean", description: "true - додати в кінець наявних кадрів, а не замінити їх." },
      alt_text: { ...ALT_ARG, description: "Опис кожного фото (alt-текст) у тому ж порядку, що й media: 1-2 речення, що на фото - ти бачиш мініатюри в list_media. Для незрячих і пошуку; іде в Instagram і LinkedIn. Порожній рядок чи без аргументу - опис, збережений на фото в медіатеці (якщо є); новий опис зберігається і на фото в медіатеці, якщо там його ще нема." },
    },
    required: ["id", "media"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      const raw = Array.isArray(a.media) ? a.media : [a.media];
      const append = a.append === true;
      if (!raw.length) throw new ToolError("Вкажи id фото з list_media (#a1b2c3d4).");
      if (raw.length > MAX_SLIDES) throw new ToolError(`У каруселі до ${MAX_SLIDES} кадрів - передай не більше.`);
      const found = [];
      for (const r of raw) found.push(await libraryMediaId(ws, r));
      const aud = found.find((m) => m.kind === "audio");
      if (aud) throw new ToolError(`${short(aud.id)} - запис голосу: до поста він не прикріплюється, а стає озвучкою в montage_video (voice: audio, audio: "${short(aud.id)}").`);
      // 📱 сторіс: кадри по порядку, фото й відео разом; фото ріжемо 9:16, відео - як є
      if (p.format === "story") {
        const cur = append ? (await postMediaList(p.id)).map((m) => m.id) : [];
        if (cur.length + found.length > MAX_SLIDES) throw new ToolError(`У сторіс до ${MAX_SLIDES} кадрів - зараз ${cur.length}.`);
        const asp = a.aspect ? aspectArg(a.aspect) : "9:16";
        const ids: string[] = [];
        for (const m of found) ids.push(m.kind === "video" ? m.id : (await cropCopy(ws, m.id, asp)).id);
        try { await setPostMediaOrder(ws, p.id, [...cur, ...ids]); }
        catch (e: any) { if (e instanceof SlideError) throw new ToolError(e.message); throw e; }
        const after = await postMediaList(p.id);
        const thumbs = (await Promise.all(after.map((m) => smallThumb(m.filename)))).filter(Boolean) as ToolImage[];
        const longV = after.find((m) => m.kind === "video" && Number(m.duration) > 60);
        return {
          text: `${short(p.id)}: сторіс із ${after.length} ${after.length === 1 ? "кадру" : "кадрів"} (фото ${asp}) - кожен кадр піде окремою сторіс в Instagram і Facebook.` +
            (longV ? ` ⚠️ Відео ${short(longV.id)} довше за 60 с - Instagram таку сторіс не прийме, вріж його.` : "") + " Мініатюри нижче - по порядку кадрів.",
          images: thumbs,
        };
      }
      // 🎬 відео: одне й саме - замінює всі фото поста (без кропу: відео не ріжемо)
      if (found.some((m) => m.kind === "video")) {
        if (found.length > 1 || a.append === true)
          throw new ToolError("Відео публікується окремим постом: передай рівно один id відео без append (фото поруч із відео не буває).");
        try { await setPostVideo(ws, p.id, found[0].id); }
        catch (e: any) { if (e instanceof SlideError) throw new ToolError(e.message); throw e; }
        const v = (await postMediaList(p.id))[0];
        const used = (await one<{ u: string | null }>(`select ${USED_IN} as u from media_asset a where a.id=$1`, [v.id]))?.u;
        const others = usedList(used).split(", ").filter((x) => x && x !== short(p.id));
        const meta = [fmtDur(v.duration), v.width && v.height ? `${v.width}×${v.height}` : "", v.size ? `${Math.round(Number(v.size) / 1048576)} МБ` : ""].filter(Boolean).join(", ");
        const warn: string[] = [];
        if (Number(v.size) > 50 * 1048576) warn.push("Telegram бот не надішле відео понад 50 МБ - зніми Telegram із поста або стисни відео");
        if (Number(v.duration) > 300) warn.push("Threads приймає відео до 5 хв");
        if (v.width && v.height && v.width > v.height) warn.push("горизонтальне - у Reels покажеться з полями (найкраще 9:16)");
        const thumb = await smallThumb(v.filename);
        return {
          text: `${short(p.id)}: відео ${short(v.id)} прикріплено${meta ? ` (${meta})` : ""} - Instagram: Reels, Facebook: відео, Threads, Telegram, LinkedIn; текст поста - підпис.` +
            (warn.length ? ` ⚠️ ${warn.join("; ")}.` : "") +
            (others.length ? ` Це відео вже стоїть у ${others.join(", ")}.` : "") + (thumb ? " Кадр із відео - нижче." : ""),
          images: thumb ? [thumb] : [],
        };
      }
      const ids = found.map((m) => m.id);
      const before = await postMediaList(p.id);
      if (append && before.length + ids.length > MAX_SLIDES)
        throw new ToolError(`У каруселі до ${MAX_SLIDES} кадрів - зараз ${before.length}, тож додати можна ще ${Math.max(0, MAX_SLIDES - before.length)}.`);
      const aspect = aspectArg(a.aspect);
      try {
        if (!append) {
          // перше - обкладинкою (з базою під текст, як у кабінеті), решта - кадрами в тій самій пропорції
          await attachCroppedImage(ws, p.id, ids[0], aspect);
          const cover = (await postMediaList(p.id))[0];
          await setPostMediaOrder(ws, p.id, cover ? [cover.id] : []);
          for (const id of ids.slice(1)) await appendCroppedSlide(ws, p.id, id, aspect);
        } else {
          for (const id of ids) await appendCroppedSlide(ws, p.id, id, before.length ? undefined : aspect);
        }
      } catch (e: any) { if (e instanceof SlideError) throw new ToolError(e.message); throw e; }
      if (a.alt_text !== undefined) await applyAltTexts(p.id, a.alt_text, { onlyLast: ids.length, emptyClears: false });
      const after = await postMediaList(p.id);
      const altN = after.filter((m) => m.kind !== "video" && m.alt_text).length;
      const others = new Set<string>();
      for (const id of ids) {
        const used = (await one<{ u: string | null }>(`select ${USED_IN} as u from media_asset a where a.id=$1`, [id]))?.u;
        usedList(used).split(", ").filter((x) => x && x !== short(p.id)).forEach((x) => others.add(x));
      }
      const thumbs = (await Promise.all(after.map((m) => smallThumb(m.filename)))).filter(Boolean) as ToolImage[];
      // називаємо, ЯКІ саме фото стали кадрами: мініатюри модель бачить, а id - потрібні для наступних кроків
      const what = append
        ? `додано ${ids.length} ${ids.length === 1 ? "кадр" : "кадри"} (${ids.map(short).join(", ")}) - тепер ${after.length > 1 ? `карусель із ${after.length} кадрів` : "одне фото"}`
        : ids.length === 1
          ? `фото ${short(ids[0])} з медіатеки прикріплено (${aspect})`
          : `карусель із ${after.length} кадрів (${aspect}): ${ids.map(short).join(", ")} - перше обкладинка`;
      const repeat = others.size
        ? (ids.length === 1 ? ` Це фото вже стоїть у ${[...others].join(", ")}` : ` Ці фото вже стоять і в ${[...others].join(", ")}`) + " - якщо повтор небажаний, обери інше (list_media з unused_only)."
        : "";
      const altLine = altN ? ` Опис фото (alt): ${altN} з ${after.length}.` : " Опису фото (alt-текст) ще нема - передай alt_text, це допомагає незрячим і пошуку Instagram.";
      return { text: `${short(p.id)}: ${what}.${repeat}${altLine}${after.length > 1 ? " Мініатюри нижче - по порядку кадрів." : ""}`, images: thumbs };
    },
  },
  {
    name: "video_frames",
    title: "Подивитись відео: кадри (і що говорять)",
    description: "БЕЗКОШТОВНО: що в відео з медіатеки - аркуш кадрів (типово 8, рівномірно по ролику, на кожному час) для кожного id; з speech: true - ще й що в ньому говорять, рядками з часом (розшифровка, копійки). Дивись це перед montage_video: текст підписів чи озвучки має відповідати тому, що в кадрі, а from/to - вирізати найкраще.",
    properties: {
      media: { type: "array", items: { type: "string" }, description: "Id відео з list_media (kind: \"video\"), до 6." },
      count: N("Скільки кадрів на відео (4-12, типово 8).", { minimum: 4, maximum: 12 }),
      speech: { type: "boolean", description: "true - розшифрувати, що говорять у відео (з часом)." },
    },
    required: ["media"],
    readOnly: true,
    run: async (ws, a) => {
      const raw = (Array.isArray(a.media) ? a.media : [a.media]).slice(0, 6);
      if (!raw.length) throw new ToolError("Вкажи id відео з list_media (kind: \"video\").");
      const n = int(a.count, 8, 4, 12);
      const lines: string[] = [], images: ToolImage[] = [];
      for (const r of raw) {
        const m = await libraryMediaId(ws, r);
        const row = await one<{ filename: string; kind: string; duration: number | null; width: number | null; height: number | null }>(
          `select filename, kind, duration, width, height from media_asset where id=$1`, [m.id]);
        if (!row) continue;
        if (row.kind !== "video") { lines.push(`${short(m.id)}: це ${row.kind === "audio" ? "запис голосу" : "фото"}, не відео${row.kind === "image" ? " - його видно в list_media" : ""}.`); continue; }
        const path = join(MEDIA_DIR, row.filename);
        const info = await probeVideo(path);
        const dur = info?.duration || Number(row.duration) || 0;
        const sheet = await contactSheet(path, dur, n);
        const meta = [fmtDur(dur) || `${dur.toFixed(1)} с`, info ? `${info.width}×${info.height}${info.height > info.width ? " вертикальне" : " горизонтальне - у 9:16 стане посередині на розмитому тлі"}` : "", info?.acodec ? "звук є" : "без звуку"].filter(Boolean).join(" · ");
        lines.push(`${images.length + 1}. ${short(m.id)} · ${meta}` + (sheet ? ` · кадри на: ${sheet.times.map((t) => t.toFixed(1)).join(", ")} с` : " · кадри не вдалось дістати"));
        if (sheet) images.push({ data: sheet.jpeg.toString("base64"), mimeType: "image/jpeg" });
        if (a.speech === true && info?.acodec) {
          const sp = await clipSpeech(ws, path).catch((e) => ({ lines: [`(розшифровка не вдалась: ${String(e.message).slice(0, 120)})`], text: "" }));
          if (!sp) lines.push("   мову не розшифрувати: не підключено ні Deepgram, ні OpenAI");
          else lines.push(sp.lines.length ? sp.lines.map((l) => "   " + l).join("\n") : "   мови не чути");
        }
      }
      return {
        text: [...lines, images.length ? "Аркуші кадрів нижче - по одному на відео, у тому ж порядку. Далі: montage_video (кліпи з from/to і text)." : ""].filter(Boolean).join("\n"),
        images,
      };
    },
  },
  {
    name: "montage_video",
    title: "Змонтувати сторіс чи рілс із кліпів (з субтитрами)",
    description: "Склеїти кліпи (і фото) з медіатеки у вертикальне відео 9:16 із субтитрами. Текст на відео: text кожного кліпу - підписи (voice: none); звук самих кліпів - субтитри слово в слово (voice: clips); запис голосу автора з медіатеки (voice: audio + audio) - озвучка й субтитри з неї; AI-голос ElevenLabs (voice: tts) читає text кліпів або script. Спершу подивись кліпи через video_frames - текст має відповідати кадрам. Кліп довший за свій шматок обрізається (from/to - вирізати самому), коротший - трохи сповільнюється, а коли відео набагато коротше за голос - кліпи йдуть по колу (відповідь про це попередить); фото стоїть 3 с (seconds - інакше). Монтаж на сервері займає 1-2 хв: якщо не встигне - відповідь дасть job для montage_status. Результат - нове відео в медіатеці; з post - одразу в пості, з channels - новий пост (затверджений, лишається schedule_post). Сторіс довша за 60 с ріжеться на кілька кадрів. З кожного кліпу береться найкращий шматок (різкий, світлий, без трясіння; smart_cut: false - середина), між кліпами - переходи (transition; не задано - як у шаблоні: standard - fade, talking - без, process - мікс). Фонова музика: music - свій трек із медіатеки (list_media kind: \"audio\") або music_mood - AI-музика ElevenLabs під настрій (~$0.15 за хвилину); під голосом музика сама притихає. Шаблони (template): standard, before_after (спершу кліпи «до», потім «після»: мітки, шторка, кадр порівняння), talking (говорять у камеру: мова цілком, voice: clips), process (короткі прискорені шматки роботи). Гачок (hook) - великий текст на перші ~2,5 с: свій текст або true - AI напише з тексту ролика; фінальна картка (end_card) - назва й нік бренду наприкінці; cut_pauses - вирізати паузи й «еее» (voice: clips); subtitle_style і color - стиль субтитрів і колір бренду. Не задане - зі стилю відео бренду. Рілс отримує обкладинку - кадр із гачком. Безкоштовно, крім voice: tts (ElevenLabs - за символи), music_mood і розшифровки (копійки).",
    properties: {
      clips: {
        type: "array", minItems: 1, maxItems: 20,
        description: "Кліпи по порядку.",
        items: {
          type: "object",
          properties: {
            id: { type: "string", description: "Id відео чи фото з list_media." },
            from: { type: "number", description: "З якої секунди брати (необовʼязково)." },
            to: { type: "number", description: "До якої секунди (необовʼязково)." },
            text: { type: "string", description: "Підпис до кліпу (voice: none) або його шматок озвучки (voice: tts)." },
            seconds: { type: "number", description: "Скільки секунд показувати (для фото - типово 3)." },
          },
          required: ["id"],
          additionalProperties: false,
        },
      },
      voice: { type: "string", enum: ["none", "clips", "audio", "tts"], description: "Звідки текст і голос: none (типово) - підписи з text; clips - звук кліпів і субтитри з нього; audio - запис голосу (audio); tts - AI-голос." },
      audio: S("Id запису голосу з list_media (kind: \"audio\") для voice: audio."),
      script: S("Увесь текст озвучки одним шматком для voice: tts (замість text кліпів) - кліпи розкладуться під нього."),
      voice_id: S("Голос ElevenLabs (Voice ID), якщо не типовий кабінету."),
      subtitles: { type: "string", enum: ["karaoke", "lines", "none"], description: "karaoke (типово з голосом) - слово, що звучить, кольором; lines - картки тексту; none - без тексту." },
      keep_sound: { type: "boolean", description: "Під озвучкою тихо лишати звук кліпів (типово так)." },
      format: { type: "string", enum: ["story", "reel"], description: "story (типово) - сторіс: Instagram, Facebook, профіль Telegram (Telegram Business), WhatsApp-статус (кадри надішле бот людині); reel - Reels і відео-пост. З post формат береться з поста." },
      post: S("Прикріпити результат до цього поста (замість його медіа)."),
      channels: { ...NETS_ARG, description: "Створити НОВИЙ пост із результатом у цих мережах (сторіс - instagram, facebook, telegram (профіль), whatsapp (статус); рілс - будь-які, і youtube та tiktok)." },
      all_networks: { type: "boolean", description: "Новий пост одразу в УСІ підключені мережі, що приймають цей формат: рілс - Telegram, Instagram, Facebook, Threads, LinkedIn, YouTube і TikTok (що підключено); сторіс - Instagram, Facebook, профіль Telegram (Telegram Business) і WhatsApp-статус (кадри надішле бот). Замість channels." },
      text: S("Текст нового поста (підпис рілса); для сторіс не публікується."),
      transition: { type: "string", enum: ["fade", "slide", "zoom", "flash", "mix", "none"], description: "Переходи між кліпами: fade - плавне перетікання, slide - зсув, zoom - наближення, flash - спалах, mix - щоразу інший, none - різкий стик. Не задано - як у шаблоні (standard - fade)." },
      music: S("Фонова музика - id треку з медіатеки (list_media kind: \"audio\"), на весь ролик, під голосом притихає. Права на трек - за автором."),
      music_mood: { type: "string", enum: ["upbeat", "calm", "inspiring", "energetic", "warm"], description: "Або AI-музика ElevenLabs під настрій (платно, ~$0.15 за хвилину): upbeat - бадьора, calm - спокійна, inspiring - натхненна, energetic - енергійна, warm - тепла. Не вийде (нема права Music Generation у ключа) - ролик буде без музики з поясненням." },
      smart_cut: { type: "boolean", description: "Брати з кліпів найкращі моменти (типово так); false - середину кліпу." },
      template: { type: "string", enum: ["standard", "before_after", "talking", "process"], description: "Шаблон: standard (типово); before_after - спершу кліпи «до», потім «після» (мітки мовою ролика, шторка на стику, кадр порівняння); talking - людина говорить у камеру (voice: clips): мова цілком, без переходів; process - короткі прискорені шматки роботи, динамічні переходи." },
      hook: S("Гачок - великий текст на перші ~2,5 с: свій текст (3-7 слів, мовою ролика), \"auto\" - AI напише з тексту ролика, \"off\" - без. Не задано - як у стилі відео бренду (типово auto)."),
      end_card: S("Фінальна картка 2,2 с (розмитий останній кадр, назва й нік бренду): \"on\" - зі стилю бренду, \"off\" - без, або свій текст (два рядки - через перенос рядка). Не задано - як у стилі бренду."),
      cut_pauses: { type: "boolean", description: "Вирізати паузи й «еее» в кліпах, де говорять (лише voice: clips; типово так)." },
      subtitle_style: { type: "string", enum: ["classic", "brand", "box", "big", "minimal"], description: "Стиль субтитрів: classic - білі з обводкою, поточне слово жовтим; brand - поточне слово кольором бренду; box - на темній плашці; big - по 1-2 слова великими посередині; minimal - дрібніші без підсвічування." },
      subtitle_position: { type: "string", enum: ["low", "middle"], description: "Де субтитри: low (типово) - над полем відповіді сторіс і підписом рілса; middle - посередині." },
      color: S("Колір бренду #RRGGBB: плашка гачка, мітка «після», слово в субтитрах «brand»/«big»."),
      before_count: { type: "number", description: "before_after: скільки перших кліпів - «до» (типово половина)." },
      speech: S("Мова, якою говорять у кліпах: uk, en, cs, sk, pl, de (типово - зі стилю відео бренду, інакше мова бренду)."),
      subtitle_langs: { type: "object", additionalProperties: { type: "string" }, description: "Мова субтитрів у мережах: {\"telegram\": \"en\", \"whatsapp\": \"cs\"} - монтаж зробить версії ролика з перекладеними субтитрами (до 3 мов), і в кожну мережу піде її версія. Не задано - як у «Стилі відео» бренду; {} - без версій." },
    },
    required: ["clips"],
    run: async (ws, a) => {
      const clipsIn = Array.isArray(a.clips) ? a.clips.slice(0, 21) : [];
      if (!clipsIn.length) throw new ToolError("Дай кліпи: [{id: \"#a1b2c3d4\"}, …] з list_media.");
      if (clipsIn.length > MONTAGE_MAX_CLIPS) throw new ToolError(`До ${MONTAGE_MAX_CLIPS} кліпів за раз.`);
      const num = (v: unknown) => (v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
      const clips = [];
      for (const c of clipsIn) {
        const m = await libraryMediaId(ws, c && typeof c === "object" ? c.id : c);
        if (m.kind === "audio") throw new ToolError(`${short(m.id)} - запис голосу: передай його як audio (voice: audio), а не як кліп.`);
        clips.push({ id: m.id, from: num(c?.from), to: num(c?.to), seconds: num(c?.seconds), text: str(c?.text, 600) || null });
      }
      const voice = (["none", "clips", "audio", "tts"].includes(String(a.voice)) ? String(a.voice) : "none") as "none" | "clips" | "audio" | "tts";
      let audio: string | null = null;
      if (voice === "audio") {
        if (!a.audio) throw new ToolError("Для voice: audio передай audio - id запису голосу (list_media з kind: \"audio\").");
        const m = await libraryMediaId(ws, a.audio);
        if (m.kind === "image") throw new ToolError(`${short(m.id)} - фото, а не запис голосу.`);
        audio = m.id;
      }
      if (voice === "tts" && !ttsReady()) throw new ToolError("AI-голос не підключено: адмін додає ключ ElevenLabs у Налаштування → Профіль → Ключі провайдерів. Поки що - voice: audio (голос автора) або none (підписи).");
      if (voice === "tts" && !str(a.script) && !clips.some((c) => c.text)) throw new ToolError("Для AI-голосу потрібен текст: script або text у кліпів.");
      let postId: string | null = null, format: "story" | "reel" = a.format === "reel" ? "reel" : "story";
      if (a.post) {
        const p = await findPost(ws, a.post);
        postId = p.id;
        format = p.format === "story" ? "story" : "reel";
      }
      const nets = a.all_networks === true
        ? await connectedNets(ws, { video: format === "reel", story: format === "story" })
        : pickNets(a.channels);
      if (!postId && a.all_networks === true && !nets.length) throw new ToolError(format === "story" ? "Для сторіс потрібні підключені Instagram, Facebook, профіль Telegram (Telegram Business) чи Telegram-бот людини для WhatsApp-статусу (Налаштування → Канали)." : "У кабінеті ще не підключено жодної мережі (Налаштування → Канали).");
      if (!postId && format === "story" && nets.some((n) => !STORY_NETS.includes(n)))
        throw new ToolError("Сторіс приймають Instagram, Facebook, профіль Telegram (через Telegram Business) і WhatsApp-статус - прибери інші мережі або зроби format: reel.");
      let music: string | null = null;
      if (a.music) {
        const m = await libraryMediaId(ws, a.music);
        if (m.kind === "image") throw new ToolError(`${short(m.id)} - фото, а не трек.`);
        if (m.id === audio) throw new ToolError(`${short(m.id)} уже озвучка - для музики потрібен інший трек.`);
        music = m.id;
      }
      const musicMood = music ? null : normMood(a.music_mood);
      // 🔤 мови субтитрів по мережах (свої для цього монтажу)
      const subLangMap: Record<string, string> | null = a.subtitle_langs && typeof a.subtitle_langs === "object" && !Array.isArray(a.subtitle_langs)
        ? Object.fromEntries(Object.entries(a.subtitle_langs).map(([k, v]) => [k, normSubLang(v) || ""]).filter(([k]) => SUB_NETS.includes(k))) : null;
      if (musicMood && !musicReady()) throw new ToolError("AI-музику не підключено: адмін додає ключ ElevenLabs (з правом Music Generation). Поки що - music: id свого треку з медіатеки.");
      const opts = { clips, voice, audio, script: str(a.script, 5000) || null, voiceId: str(a.voice_id, 60) || null,
        subtitles: ["karaoke", "lines", "none"].includes(String(a.subtitles)) ? String(a.subtitles) as "karaoke" : null,
        keepSound: a.keep_sound === false ? false : null, format,
        transition: a.transition ? normTransition(a.transition, "fade") : null, smart: a.smart_cut === false ? false : null, music, musicMood,
        template: normTemplate(a.template),
        hook: onOff(a.hook, 120),
        endCard: onOff(a.end_card, 200),
        cutPauses: typeof a.cut_pauses === "boolean" ? a.cut_pauses : null,
        subStyle: a.subtitle_style ? normSubPreset(a.subtitle_style) : null, subPos: a.subtitle_position ? normSubPos(a.subtitle_position) : null,
        color: normHex(a.color), beforeCount: num(a.before_count),
        lang: normSubLang(a.speech), subLangs: subLangMap ? Object.values(subLangMap) : null };
      if (opts.template === "before_after" && clips.length < 2) throw new ToolError("Для before_after потрібно щонайменше 2 кліпи: спершу «до», потім «після».");
      const job = await startMontage(ws, opts, { postId, create: !postId && nets.length ? { nets, text: str(a.text, 5000), subLangs: subLangMap || {} } : null });
      const waitMs = Number(process.env.MCP_MONTAGE_WAIT_MS) || 45_000;
      let j = await getJob(job.id);
      for (const t0 = Date.now(); j && j.status === "running" && Date.now() - t0 < waitMs;) { await sleep(700); j = await getJob(job.id); }
      if (!j || j.status === "running")
        return `⏳ Монтую далі у фоні (${clips.length} кліпів). Через хвилину виклич montage_status з job: "${job.id}" - там буде результат.${postId ? ` Відео саме стане в пост ${short(postId)}.` : ""}`;
      return montageReport(ws, j);
    },
  },
  {
    name: "montage_status",
    title: "Стан монтажу",
    description: "Результат montage_video, якщо той не встиг за відповідь: готове відео (з кадрами), пост, куди воно стало, або причина збою.",
    properties: { job: S("job з відповіді montage_video.") },
    required: ["job"],
    readOnly: true,
    run: async (ws, a) => {
      const id = str(a.job, 60);
      const j = /^[0-9a-f-]{36}$/i.test(id) ? await getJob(id) : null;
      if (!j || j.kind !== "montage" || j.workspace_id !== ws) throw new ToolError("Такого монтажу в цьому кабінеті нема - перевір job.");
      if (j.status === "running") return "⏳ Ще монтую - зазирни за хвилину.";
      return montageReport(ws, j);
    },
  },
  {
    name: "edit_post_media",
    title: "Кадри поста: показати, переставити, прибрати",
    description: "БЕЗКОШТОВНО: показати фото поста по порядку (з мініатюрами), переставити кадри каруселі чи прибрати зайві. order - повний новий порядок наявних кадрів (id з відповіді цього інструмента); remove - що прибрати. Без order і remove - просто показує кадри. Перший кадр - обкладинка.",
    properties: {
      id: S("Id поста."),
      order: { type: "array", items: { type: "string" }, description: "Новий порядок кадрів (id #a1b2c3d4 з цього інструмента). Кадри, яких нема в списку, прибираються." },
      remove: { type: "array", items: { type: "string" }, description: "Id кадрів, які прибрати." },
    },
    required: ["id"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      let cur = await postMediaList(p.id);
      const pick = (v: unknown): string => {
        const pat = idPattern(v);
        const hit = pat ? cur.filter((m) => m.id.startsWith(pat)) : [];
        if (hit.length !== 1) throw new ToolError(`Кадру ${short(String(v || "?"))} у цьому пості немає - візьми id з edit_post_media без аргументів.`);
        return hit[0].id;
      };
      const changed = Array.isArray(a.order) || Array.isArray(a.remove);
      if (changed) {
        let ids = Array.isArray(a.order) ? a.order.map(pick) : cur.map((m) => m.id);
        const drop = Array.isArray(a.remove) ? a.remove.map(pick) : [];
        ids = ids.filter((id) => !drop.includes(id));
        try { await setPostMediaOrder(ws, p.id, ids); } catch (e: any) { if (e instanceof SlideError) throw new ToolError(e.message); throw e; }
        cur = await postMediaList(p.id);
      }
      if (!cur.length) return `${short(p.id)}: фото немає. Додати - attach_media (з медіатеки), attach_stock_photo, generate_image чи render_carousel (кадри зі сценарію).`;
      const thumbs = (await Promise.all(cur.map((m) => smallThumb(m.filename)))).filter(Boolean) as ToolImage[];
      return {
        text: [
          `${short(p.id)}: ${cur.length > 1 ? `карусель, ${cur.length} кадрів` : "одне фото"}${changed ? " (оновлено)" : ""}:`,
          ...cur.map((m, i) => `${i + 1}. ${short(m.id)}${i === 0 ? " · обкладинка" : ""}`),
          "Мініатюри нижче - у тому ж порядку.",
        ].join("\n"),
        images: thumbs,
      };
    },
  },
  {
    name: "render_carousel",
    title: "Зібрати кадри каруселі зі сценарію",
    description: `БЕЗКОШТОВНО (без моделі, лише верстка): намалювати кадри-картинки каруселі зі сценарію - на кожен слайд окрема картинка з великим заголовком і текстом, лічильник 2/8, нік бренду. Передай slides - тексти слайдів по порядку (2-${MAX_SLIDES}; перший рядок слайда стає заголовком, решта - текстом); тоді текст поста лишається підписом під каруселлю, тож пиши його окремо коротким. Без slides сценарій береться з тексту поста (рядки «Слайд 1: …», «Слайд 2: …»), а текст поста стає підписом (з рядка «Підпис: …», якщо він є). theme: photo (на фоні фото поста, типово, якщо фото є), dark, light. Кадри ЗАМІНЮЮТЬ наявні фото поста. Для поста у форматі story - кадри сторіс 9:16 (від одного, рядки «Кадр 1: …»), текст поста не чіпається. У відповіді - мініатюри.`,
    properties: {
      id: S("Id поста."),
      slides: { type: "array", items: { type: "string" }, description: "Тексти слайдів по порядку (необовʼязково)." },
      theme: { type: "string", enum: CAROUSEL_THEMES, description: "photo | dark | light." },
      accent: S("Акцентний колір #RRGGBB (слова в *зірочках* чи **жирні** на кадрі - цим кольором). Типово жовтий."),
    },
    required: ["id"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      const slides = Array.isArray(a.slides) ? a.slides.map((x: unknown) => str(x, 600)).filter(Boolean) : undefined;
      let r;
      try { r = await renderCarousel(ws, p.id, { slides, theme: a.theme ? String(a.theme) : undefined, accent: str(a.accent, 7) }); }
      catch (e: any) { if (e instanceof SlideError) throw new ToolError(e.message); throw e; }
      const cur = await postMediaList(p.id);
      const thumbs = (await Promise.all(cur.map((m) => smallThumb(m.filename)))).filter(Boolean) as ToolImage[];
      return {
        text: `${short(p.id)}: зібрано ${r.count} кадрів${p.format === "story" ? " сторіс 9:16" : ""} (тема ${r.theme}).` +
          (r.captionChanged ? ` Сценарій перенесено в слайди, а текст поста тепер ПІДПИС під каруселлю: «${oneLine(r.caption, 200)}». Перевір і за потреби онови update_post.` : "") +
          (r.truncated.length ? ` ⚠️ На кадрах ${r.truncated.join(", ")} текст не вмістився й обрізаний - скороти ці слайди й збери ще раз.` : "") +
          " Мініатюри нижче - по порядку.",
        images: thumbs,
      };
    },
  },
  {
    name: "media_upload_link",
    title: "Залити фото й відео з комп'ютера в медіатеку",
    description: "Разове посилання, щоб залити фото й ВІДЕО з комп'ютера автора в медіатеку кабінету, МИНАЮЧИ чат. Є термінал (Claude Code, Cowork) - запусти готову команду з відповіді на папку: файли підуть із диска прямо на сервер (великі відео - частинами), у твій контекст не потрапить жоден байт, тож відкривати файли перед заливкою не треба. Терміналу нема - віддай посилання людині: у браузері воно відкриває сторінку, куди фото й відео просто перетягуються. Посилання лише ДОДАЄ файли в цей кабінет (нічого не читає), діє обмежений час, до 200 файлів і 5 ГБ; повтор тієї самої папки копій не плодить. Після заливки - list_media з unused_only: true (для відео - kind: \"video\").",
    properties: {
      minutes: N("Скільки хвилин діє посилання: 5-180, типово 60.", { minimum: 5, maximum: 180 }),
    },
    run: async (ws, a, ctx) => {
      const minutes = clampMinutes(a.minutes);
      const { token, expiresAt } = await issueUploadLink(ws, ctx.userId, minutes);
      const url = uploadUrl(token);
      const cmd = uploadCommands(url);
      const title = await workspaceTitle(ws);
      await logEvent("info", "mcp", `посилання на заливку фото й відео в «${title}» на ${minutes} хв`, null);
      return [
        `📤 Посилання для заливки фото й відео в медіатеку «${title}» - діє до ${fmtWhen(expiresAt, await wsTz(ws))}, до ${UPLOAD_MAX_FILES} файлів:`,
        url,
        "",
        "Є термінал - залий папку однією командою (підстав справжній шлях):",
        "macOS / Linux / Git Bash / Cowork:",
        cmd.unix,
        "Команда завантажує короткий скрипт (його можна прочитати: він лише читає файли з указаної папки й шле їх на це посилання) і запускає його. Фото й відео будь-якого розміру до 500 МБ - великі йдуть частинами по 15 МБ, обрив шматка повторюється сам. На кожен файл - рядок: ✓ збережено, = уже було в медіатеці, ✗ причина.",
        "Windows PowerShell (лише фото до 20 МБ; відео - через Git Bash командою вище або сторінкою):",
        cmd.windows,
        "",
        "Терміналу нема - дай посилання людині: у браузері воно відкриває сторінку, куди фото й відео просто перетягуються.",
        "Фото: JPG, PNG, WebP, HEIC. Відео: MP4, MOV, WebM. Далі: list_media (unused_only: true; для відео kind: \"video\") → attach_media.",
      ].join("\n");
    },
  },
  {
    name: "find_stock_photos",
    title: "Підібрати фото зі стоку",
    description: "БЕЗКОШТОВНО: 3 стокові фото (Pexels) під пост, із мініатюрами - щоб ти бачив, що обираєш. Передай query: 2-4 англійські слова про конкретну сцену чи обʼєкти (не абстракції на кшталт success). З query підбір нічого не коштує; без нього запит складе модель кабінету. Обране фото прикріпи через attach_stock_photo.",
    properties: {
      id: S("Id поста."),
      query: S("Пошуковий запит англійською, 2-4 слова: конкретна сцена чи обʼєкти."),
      aspect: ASPECT_ARG,
    },
    required: ["id"],
    readOnly: true,
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      const aspect = aspectArg(a.aspect);
      const photos = await stockPhotoOptions(ws, p.content, aspect, str(a.query, 80) || undefined);
      if (!photos.length) throw new ToolError("Сток нічого не знайшов - спробуй інший query: конкретніші обʼєкти сцени.");
      const thumbs = await Promise.all(photos.map((x) => urlThumb(x.thumb || x.url)));
      const shown = thumbs.map((t, i) => (t ? i + 1 : 0)).filter(Boolean);
      return {
        text: [
          `Фото для ${short(p.id)} (формат ${aspect}):`,
          ...photos.map((x, i) => `${i + 1}. ${x.alt || "без опису"} · фото: ${x.photographer || "?"}\n   ${x.url}`),
          shown.length ? `Мініатюри нижче, по черзі: ${shown.join(", ")}.` : "Мініатюри не завантажились - обирай за описом.",
          "Обране передай в attach_stock_photo (url).",
        ].join("\n"),
        images: thumbs.filter((t): t is ToolImage => !!t),
      };
    },
  },
  {
    name: "attach_stock_photo",
    title: "Прикріпити фото зі стоку",
    description: "БЕЗКОШТОВНО: прикріпити до поста фото, знайдене через find_stock_photos. Фото обрізається під формат (типово 4:5) і стає зображенням поста в усіх мережах; з append: true - додається кадром каруселі. У відповіді - мініатюра того, що вийшло.",
    properties: {
      id: S("Id поста."),
      url: S("url фото з find_stock_photos."),
      aspect: ASPECT_ARG,
      append: { type: "boolean", description: "true - додати кадром каруселі в кінець, а не замінити обкладинку." },
    },
    required: ["id", "url"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      const url = str(a.url, 500);
      // лише Pexels: інакше інструмент став би способом змусити сервер завантажити будь-яку адресу
      if (!/^https:\/\/images\.pexels\.com\//.test(url)) throw new ToolError("Приймаю лише url із find_stock_photos (images.pexels.com).");
      const append = a.append === true && (await postMediaList(p.id)).length > 0;
      const aspect = aspectArg(a.aspect);
      let r;
      try { r = await attachStockPhoto(ws, p.id, url, append ? undefined : aspect, append); }
      catch (e: any) { if (e instanceof SlideError) throw new ToolError(e.message); throw e; }
      const thumb = await fileThumb(r.filename);
      const n = (await postMediaList(p.id)).length;
      return { text: `${short(p.id)}: фото зі стоку ${append ? `додано кадром ${n}` : `прикріплено (${aspect})`}.`, images: thumb ? [thumb] : [] };
    },
  },
  {
    name: "generate_image",
    title: "Згенерувати зображення",
    description: "Згенерувати зображення до поста й прикріпити його. ПЛАТНО (AI-кредити кабінету), крім provider cloudflare: у нього безкоштовний денний ліміт ~100 зображень, якщо його підключено. Передай prompt англійською: конкретна сцена, обʼєкти, світло, ракурс; без людей-моделей зі стоку й без тексту (текст на зображення не накладається). Без prompt сцену візьме з першого рядка поста - зазвичай гірше. provider необовʼязковий: cloudflare (безкоштовно), fal (найдешевший платний), gemini, openai; без нього - той, що обрано в кабінеті. У відповіді - мініатюра результату.",
    properties: {
      id: S("Id поста."),
      prompt: S("Опис сцени англійською."),
      provider: { type: "string", enum: ["cloudflare", "openai", "fal", "gemini"], description: "Провайдер (необовʼязково)." },
      aspect: ASPECT_ARG,
      append: { type: "boolean", description: "true - додати кадром каруселі в кінець (обкладинка лишається), а не замінити її." },
    },
    required: ["id"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      const avail = imageProviders() as Record<string, boolean>;
      const prov = a.provider ? String(a.provider) : "";
      if (prov && !avail[prov]) {
        const ok = Object.keys(avail).filter((k) => avail[k]);
        throw new ToolError(`Провайдер ${prov} зараз недоступний. ${ok.length ? `Доступні: ${ok.join(", ")}.` : "Жодного - адміністратор має додати ключ у Налаштування → Профіль → Ключі провайдерів."}`);
      }
      const append = a.append === true && (await postMediaList(p.id)).length > 0;
      const aspect = aspectArg(a.aspect);
      const filename = await generateImageForPost(ws, p.id, { prompt: str(a.prompt, 1200) || undefined, provider: (prov || undefined) as any, aspect: append ? undefined : aspect, append });
      const thumb = await fileThumb(filename);
      const n = (await postMediaList(p.id)).length;
      return { text: `${short(p.id)}: зображення згенеровано й ${append ? `додано кадром ${n}` : `прикріплено (${aspect}${prov ? `, ${prov}` : ""})`}.`, images: thumb ? [thumb] : [] };
    },
  },
  {
    name: "generate_posts",
    title: "Згенерувати пости (AI Holos)",
    description: "Попросити ВЛАСНИЙ AI Holos написати N постів на тему. ⚠️ Витрачає AI-кредити кабінету. Якщо можеш написати текст сам - краще create_draft: результат той самий, кредити не витрачаються.",
    properties: {
      topic: S("Про що писати."),
      count: N("Скільки постів (1-10, типово 3).", { minimum: 1, maximum: 10 }),
      channels: NETS_ARG,
    },
    required: ["topic"],
    run: async (ws, a) => {
      const topic = str(a.topic, 1000);
      if (!topic) throw new ToolError("Напиши, про що робити пости.");
      const count = int(a.count, 3, 1, 10);
      const nets = pickNets(a.channels);
      const src = await one<{ id: string }>(
        `insert into source(workspace_id, origin, title, transcript) values($1,'topic',$2,$3) returning id`,
        [ws, topic.slice(0, 200), `Напрям для постів (пиши САМЕ про це, у голосі бренду): ${topic}`]);
      const run = await one<{ id: string }>(`insert into pipeline_run(source_id) values($1) returning id`, [src!.id]);
      const ideas = Array.from({ length: count }, (_, i) => count > 1 ? `${topic} (кут ${i + 1}: свіжий ракурс, не повторюй попередні)` : topic);
      await generatePostsOnePass(run!.id, count, ideas);
      if (nets.length) {
        const patch = JSON.stringify(Object.fromEntries(nets.map((n) => [n, { on: true }])));
        await q(`update post set channels=coalesce(channels,'{}'::jsonb) || $2::jsonb where run_id=$1 and stage='final'`, [run!.id, patch]);
      }
      const made = await q<{ id: string; content: string }>(`select id, content from post where run_id=$1 and stage='final' order by created_at`, [run!.id]);
      return [`Згенеровано ${made.length} чернеток:`, ...made.map((m) => `${short(m.id)} ${oneLine(m.content, 160)}`)].join("\n");
    },
  },
  {
    name: "publish_post",
    title: "Опублікувати зараз",
    description: "Опублікувати пост у соцмережі ПРЯМО ЗАРАЗ. Публікація йде тим самим шляхом, що й з кабінету: дедуп «раз на мережу», авто-упаковка під формат мережі, посилання після відправки. Якщо мережі обробляють медіа довше за ~40 с, відповідь скаже «триває у фоні» - тоді результат і посилання дивись у get_post, повторно не клич. Такий самий текст, уже опублікований у цю мережу, відхиляється як дубль (свідомо повторити - force: true).",
    properties: {
      id: S("Id поста."),
      channels: { ...NETS_ARG, description: "Куди опублікувати САМЕ ЗАРАЗ (необовʼязково - інакше в усі обрані на пості). Решта мереж поста лишається обраною і виходить за своїм розкладом; мережу, якої ще нема в пості, буде додано." },
      force: { type: "boolean", description: "true - опублікувати, навіть якщо такий самий текст уже виходив у цю мережу." },
    },
    required: ["id"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      // сторіс - свої «підключені»: профіль Telegram (Business) і WhatsApp-статус, а не канали бренду
      const connected = await connectedNets(ws, { video: true, story: p.format === "story" });
      const picked = pickNets(a.channels);
      const before = enabledNets(p.channels);
      const nets = picked.length ? picked : before;
      // channels - куди САМЕ ЗАРАЗ, а не «що лишити на пості»: раніше вони заміняли мережі поста, і
      // «сторіс ще й у WhatsApp» вимикала Instagram, Facebook і Telegram разом зі слотом на вечір
      const all = withNets(before, picked);
      let ch = addNets(p.channels, p.content, picked);
      // текст від Claude (origin 'mcp') під одну мережу - дослівно, як і при плануванні
      if (p.origin === "mcp" && all.length) ch = authoredChannels(ch, all, true);
      if (JSON.stringify(ch) !== JSON.stringify(p.channels || {}))
        await q(`update post set channels=$2 where id=$1`, [p.id, JSON.stringify(ch)]);
      if (!nets.length)
        throw new ToolError(`Не обрано жодної мережі. Підключені в кабінеті: ${connected.length ? netList(connected) : "жодної - спершу підключи канал у Налаштуваннях"}.`);
      const offline = nets.filter((n) => !connected.includes(n));
      if (a.force !== true) {
        const tz0 = await wsTz(ws);
        const dup = (await scheduleConflicts(ws, p.id, null, nets)).filter((c) => c.kind === "text" && c.state === "sent");
        if (dup.length) throw new ToolError(`⚠️ Схоже на дубль: ${describeConflicts(dup, (x) => fmtWhen(x, tz0), (n) => NET_LABEL[n] || n, short).join("; ")}. Якщо так і задумано - повтори з force: true.`);
      }
      // Публікація - та сама фонова джоба, що й у кабінеті (дедуп за постом): Instagram і Threads
      // обробляють медіа до хвилини, і один довгий запит упирався в 60-секундну межу проксі - конектор
      // бачив 502, хоча публікація тривала, а повтор натикався на «пост саме зараз публікується».
      const job = await startJob("publish", p.id, ws, async () => {
        const results = await publishPostToChannels(ws, p.id, picked.length ? picked : undefined);
        // погасити запланований слот (інакше автопостер відправив би той самий пост удруге) - лише коли
        // вийшло в усі обрані мережі: збій «зараз» не має тихо скасовувати заплановану публікацію
        if (results.some((r) => r.status === "sent")) await closeSlotsIfDone(p.id, "опубліковано з Claude (MCP)");
        return { results };
      });
      let j: any = job;
      // ~40 с - із запасом до 60-секундної межі проксі (у тестах коротше: MCP_PUBLISH_WAIT_MS)
      const waitMs = Number(process.env.MCP_PUBLISH_WAIT_MS) || 40_000;
      for (const t0 = Date.now(); j && j.status === "running" && Date.now() - t0 < waitMs;) { await sleep(500); j = await getJob(job.id); }
      const added = picked.filter((n) => !before.includes(n));
      const restLine = async () => {
        const rest = all.filter((n) => !nets.includes(n));
        const sentNets = await alreadySentNetworks(p.id);
        const wait = rest.filter((n) => !sentNets.includes(n));
        const out = [added.length && before.length ? `➕ До мереж поста додано: ${netList(added)}.` : ""];
        if (wait.length) {
          const tz1 = await wsTz(ws);
          const slots = await q<{ scheduled_at: string; channels: any }>(`select scheduled_at, channels from schedule_slot where post_id=$1 and status='planned' order by scheduled_at`, [p.id]);
          const when = slots.filter((s) => !s.channels || wait.some((n) => s.channels[n] && s.channels[n].on)).map((s) => fmtWhen(s.scheduled_at, tz1));
          out.push(`ℹ️ Решта мереж поста лишається: ${netList(wait)} - ${when.length ? `вийде за розкладом (${when.join(", ")})` : "у розкладі не стоїть (schedule_post чи publish_post)"}. Зняти мережу з поста - update_post з channels_remove.`);
        }
        return out.filter(Boolean).join("\n");
      };
      if (!j || j.status === "running")
        return [`⏳ Публікація в ${netList(nets)} триває у фоні: мережі ще обробляють медіа. Результат і посилання - у get_post ${short(p.id)} за хвилину. Повторно publish_post не клич: дубля не буде, але й швидше не стане.`, await restLine()].filter(Boolean).join("\n");
      if (j.status !== "done") throw new ToolError(`⚠️ Не опубліковано: ${j.error || "публікацію обірвано - спробуй ще раз"}`);
      const res: PubResult[] = (j.result && j.result.results) || [];
      const cms = res.filter((r) => r.status === "sent" && r.comment)
        .map((r) => `${pubLabel(r, NET_LABEL)} ${COMMENT_UA[r.comment!.status] || r.comment!.status}${r.comment!.error ? `: ${r.comment!.error}` : ""}`);
      const ok = res.filter((r) => r.status === "sent").map((r) => pubLabel(r, NET_LABEL));
      // пост вийшов, але частина доповнень ні (співавтори/опис фото не прийняті, довгий текст Telegram)
      const notes = res.filter((r) => r.status === "sent" && r.note).map((r) => `${pubLabel(r, NET_LABEL)}: ${r.note}`);
      const skip = res.filter((r) => r.status === "skipped").map((r) => pubLabel(r, NET_LABEL));
      const err = res.filter((r) => r.status === "error");
      const links = (await sentMap([p.id])).get(p.id) || [];
      if (!ok.length && err.length)
        throw new ToolError([`⚠️ Не опубліковано: ${err.map((e) => `${pubLabel(e, NET_LABEL)} - ${e.error}`).join("; ")}`,
          offline.length ? `Не підключені в кабінеті: ${netList(offline)} - підключи канал у Налаштуваннях.` : ""].filter(Boolean).join("\n"));
      return [
        ok.length ? `✅ Опубліковано: ${ok.join(", ")}` : "",
        skip.length ? `↩️ Пропущено (вже публікувалось): ${skip.join(", ")}` : "",
        err.length ? `⚠️ Не вийшло: ${err.map((e) => `${pubLabel(e, NET_LABEL)} - ${e.error}`).join("; ")}` : "",
        offline.length ? `⚠️ Не підключені: ${netList(offline)}` : "",
        cms.length ? `💬 Перший коментар: ${cms.join("; ")}` : "",
        notes.length ? `⚠️ ${notes.join("; ")}` : "",
        links.filter((x) => x.link).map((x) => `${sentLabel(links, x)}: ${x.link}`).join("\n"),
        await restLine(),
      ].filter(Boolean).join("\n") || "Нічого не відправлено.";
    },
  },
  {
    name: "schedule_post",
    title: "Запланувати публікацію",
    description: "Поставити пост у календар на дату й час. Час читається в часовому поясі кабінету. Відправить автопостер - нічого додатково робити не треба. Відмовить, якщо в ту саму мережу ±5 хв уже стоїть інший пост або такий самий текст уже заплановано чи опубліковано (свідомо - force: true). Прибрати з календаря - unschedule_post.",
    properties: {
      id: S("Id поста."),
      at: S("Коли: «2026-09-14 09:00», «завтра 18:30», «14.09 09:00», ISO з Z або «best» - найближчий найкращий час зі статистики кабінету (Threads, Instagram, Facebook)."),
      channels: { ...NETS_ARG, description: "Які мережі поставити на цей час (необовʼязково - інакше весь пост). Решта мереж поста лишається на своєму часі; мережу, якої ще нема в пості, буде додано. Напр. сторіс в Instagram і Facebook о 19:00, а WhatsApp - channels: [\"whatsapp\"] на 20:00." },
      force: { type: "boolean", description: "true - поставити попри збіг часу чи тексту з іншим постом." },
    },
    required: ["id", "at"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      const tz = await wsTz(ws);
      const raw = str(a.at, 60);
      const nets = pickNets(a.channels);
      const before = enabledNets(p.channels);
      const on = nets.length ? nets : before;
      let bestNote = "";
      let at: Date | null;
      if (/^\s*(best|найкращ)/i.test(raw)) {
        if (!on.length) throw new ToolError("Спершу обери мережі (channels) - найкращий час рахується для мережі.");
        const b = await nextBestTime(ws, p, on, tz, a.force === true);
        if (!b.at) throw new ToolError(b.why);
        at = b.at; bestNote = "\n" + b.note;
      } else at = parseIsoAt(raw, tz) || (await parseWhen(ws, raw));
      if (!at) throw new ToolError("Не зрозумів дату. Приклади: «2026-09-14 09:00», «завтра 18:30» (час обовʼязково через двокрапку) або «best».");
      if (at.getTime() < Date.now() - 60_000) throw new ToolError(`Цей час уже минув (${fmtWhen(at, tz)}). Обери майбутній.`);
      if (!on.length) throw new ToolError("Спершу обери мережі (channels) - інакше автопостеру нема куди публікувати.");
      if (!String(p.content || "").trim() && p.format !== "story") throw new ToolError("Пост порожній - спершу додай текст (update_post).");
      if (a.force !== true) {
        const clash = await scheduleConflicts(ws, p.id, at, on);
        if (clash.length) throw new ToolError(`⚠️ Не ставлю, щоб не вийшов дубль: ${describeConflicts(clash, (x) => fmtWhen(x, tz), (n) => NET_LABEL[n] || n, short).join("; ")}. Обери інший час або текст; якщо так і задумано - повтори з force: true.`);
      }
      // Текст, який Claude написав сам (create_draft → origin 'mcp'), під одну мережу йде ДОСЛІВНО.
      // Це ж доліковує чернетки, збережені до появи позначки: досить їх (пере)запланувати. Пост,
      // зроблений у кабінеті, як і раніше не позначаємо - його майстер-текст має спакуватись.
      // channels - які мережі на ЦЕЙ час, а не «що лишити на пості»: решта мереж лишається на своєму
      // часі (раніше вони знімались з поста, а наявний слот із ними переїжджав на новий час)
      const all = withNets(before, nets);
      let chNow = addNets(p.channels, p.content, nets);
      if (p.origin === "mcp") chNow = authoredChannels(chNow, all, true);
      if (JSON.stringify(chNow) !== JSON.stringify(p.channels || {}))
        await q(`update post set channels=$2 where id=$1`, [p.id, JSON.stringify(chNow)]);
      // переносимо наявний слот замість другого INSERT - інакше пост вийшов би двічі
      const slots = await q<SlotRow>(`select id, channels from schedule_slot where post_id=$1 and status='planned' order by scheduled_at`, [p.id]);
      const plan = slotPlan(slots, before, nets);
      // що саме прибираємо - сказати людині (час і мережі), а не лише «N слотів»
      const gone = slots.filter((s) => plan.deletes.includes(s.id));
      const goneTimes = gone.length ? (await q<{ scheduled_at: string; channels: any }>(`select scheduled_at, channels from schedule_slot where id = any($1)`, [plan.deletes]))
        .map((s) => `${fmtWhen(s.scheduled_at, tz)}${s.channels ? ` (${netList(NETS.filter((n) => s.channels[n] && s.channels[n].on))})` : ""}`) : [];
      for (const u of plan.updates) await q(`update schedule_slot set channels=$2, updated_at=now() where id=$1`, [u.id, JSON.stringify(u.channels)]);
      if (plan.deletes.length) await q(`delete from schedule_slot where id = any($1) and status='planned'`, [plan.deletes]);
      const slotCh = plan.channels ? JSON.stringify(plan.channels) : null;
      let slotId = plan.target;
      if (slotId) await q(`update schedule_slot set scheduled_at=$2, channels=$3, retry_at=null, attempts=0, updated_at=now() where id=$1`, [slotId, at.toISOString(), slotCh]);
      else slotId = (await one<{ id: string }>(`insert into schedule_slot(post_id, scheduled_at, status, channels) values($1,$2,'planned',$3) returning id`, [p.id, at.toISOString(), slotCh]))!.id;
      await q(`update post set review='approved' where id=$1`, [p.id]);   // запланований = затверджений
      approvedNotice(ws, p.id, p.review, actorId()).catch(() => {});
      const fcPlan = commentPlanLines({ ...p, channels: chNow }, on, await commentStates(p.id), await alreadySentNetworks(p.id), await metaGranted(ws));
      // інші слоти цього поста - щоб було видно, що решта мереж нікуди не ділась
      const others = (await q<{ scheduled_at: string; channels: any }>(`select scheduled_at, channels from schedule_slot where post_id=$1 and status='planned' and id <> $2 order by scheduled_at`, [p.id, slotId]))
        .map((s) => { const sn = s.channels ? enabledNets(chNow).filter((n) => s.channels[n] && s.channels[n].on) : enabledNets(chNow); return sn.length ? `${fmtWhen(s.scheduled_at, tz)} - ${netList(sn)}` : ""; }).filter(Boolean);
      const added = nets.filter((n) => !before.includes(n));
      return `🗓 ${short(p.id)} заплановано на ${fmtWhen(at, tz)}: ${planLineFor(mergeNets(chNow, on), p.content, p.format)}.${plan.target ? " Наявний слот перенесено." : ""}`
        + (added.length && before.length ? `\n➕ До мереж поста додано: ${netList(added)}.` : "")
        + (goneTimes.length ? `\n↪️ ${plan.whole ? "Увесь пост тепер іде на цей час - окремі слоти прибрано" : "Ці мережі стояли окремим слотом - прибрано"}: ${goneTimes.join("; ")}.` : "")
        + (others.length ? `\nℹ️ Решта мереж поста - на своєму часі: ${others.join("; ")}.` : "")
        + bestNote + (fcPlan.length ? "\n" + fcPlan.join("\n") : "");
    },
  },
  {
    name: "list_schedule",
    title: "Календар",
    description: "Що заплановано до публікації найближчими днями (і що не вийшло відправити).",
    properties: { days: N("Горизонт у днях (1-60, типово 14).", { minimum: 1, maximum: 60 }) },
    readOnly: true,
    run: async (ws, a) => {
      const tz = await wsTz(ws);
      const days = int(a.days, 14, 1, 60);
      const rows = await q<{ id: string; scheduled_at: string; status: string; result: string | null; post_id: string; content: string; channels: any; slot_ch: any; review: string | null }>(
        `select ss.id, ss.scheduled_at, ss.status, ss.result, p.id as post_id, p.content, p.channels, ss.channels as slot_ch, p.review
           from schedule_slot ss
           join post p on p.id=ss.post_id
           join pipeline_run r on r.id=p.run_id join source s on s.id=r.source_id
          where s.workspace_id=$1 and ss.scheduled_at is not null
            and ss.scheduled_at between now() - interval '2 days' and now() + ($2 || ' days')::interval
          order by ss.scheduled_at`, [ws, String(days)]);
      if (!rows.length) return `На найближчі ${days} дн. нічого не заплановано.`;
      return rows.map((r) => {
        const mark = r.status === "posted" ? "✈️" : r.status === "failed" ? "⚠️" : r.status === "posting" ? "⏳" : "🗓";
        // мережі - як їх візьме автопостер: увімкнені в пості (× підмножина слота, якщо вона є)
        const nets = enabledNets(r.channels).filter((n) => !r.slot_ch || (r.slot_ch[n] && r.slot_ch[n].on));
        const warn = r.status === "planned" && !nets.length ? " · ⚠️ без мереж - не вийде (unschedule_post)" : "";
        const draft = r.status === "planned" && r.review !== "approved" ? " · не затверджено" : "";
        return `${mark} ${fmtWhen(r.scheduled_at, tz)} · ${short(r.post_id)} · ${nets.length ? netList(nets) : "мережі не обрані"}${draft}${warn}${r.status === "failed" && r.result ? ` · помилка: ${oneLine(r.result, 120)}` : ""}\n${oneLine(r.content, 140)}`;
      }).join("\n\n");
    },
  },
  {
    name: "unschedule_post",
    title: "Зняти з розкладу",
    description: "Прибрати пост із календаря: заплановані й невдалі слоти видаляються, сам пост лишається (як чернетка чи затверджений - затвердження не знімається). Опубліковане не чіпає.",
    properties: { id: S("Id поста.") },
    required: ["id"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      const n = await unschedulePost(p.id);
      return n ? `${short(p.id)}: знято з розкладу (${n} ${n === 1 ? "слот" : n < 5 ? "слоти" : "слотів"}). Пост лишився в чернетках.` : `${short(p.id)} у розкладі не стояв.`;
    },
  },
  {
    name: "evergreen",
    title: "Вічнозелена черга",
    description: "Хіти (пости, що зайшли краще за звичайні) повертаються через кілька тижнів новим постом зі свіжим першим рядком, у найкращий час - щоб їх побачили нові підписники. Без action - стан: чи увімкнено, найближчі повтори, бібліотека й хіти, яких у ній ще нема. action: on / off - увімкнути чи вимкнути; settings - змінити налаштування (per_week, gap_weeks, max_repeats, fresh, auto_add, min_mult); add / remove - додати пост у чергу чи прибрати; repeat_now - поставити повтор поста на найближчий добрий час. Повтор стає в календар щонайменше за добу (repeat_now - за годину), тож людина встигає його побачити й скасувати (delete_post). Свіжий перший рядок пише дешева модель кабінету (копійки); пост, прив'язаний до дати чи події, сам зникає з черги з поясненням.",
    properties: {
      action: S("Що зробити (необовʼязково; без нього - лише стан).", { enum: ["on", "off", "settings", "add", "remove", "repeat_now"] }),
      id: S("Id поста для add / remove / repeat_now."),
      per_week: N("Скільки повторів на тиждень (1-7).", { minimum: 1, maximum: 7 }),
      gap_weeks: N("Той самий пост - не частіше ніж раз на N тижнів (2-26).", { minimum: 2, maximum: 26 }),
      max_repeats: N("Скільки разів повторювати один пост (1-10).", { minimum: 1, maximum: 10 }),
      fresh: { type: "boolean", description: "true (типово) - свіжий перший рядок і перевірка, чи пост не прив'язаний до дати; false - дослівно, без AI." },
      auto_add: { type: "boolean", description: "true (типово) - хіти додаються в чергу самі." },
      min_mult: { type: "number", description: "Поріг хіта: у скільки разів більше переглядів за звичайні пости (1.2-5, типово 1.5).", minimum: 1.2, maximum: 5 },
    },
    run: async (ws, a) => {
      const tz = await wsTz(ws);
      const act = String(a.action || "");
      const out: string[] = [];
      const patch: Partial<EgSettings> = {};
      if (act === "on") patch.on = true;
      if (act === "off") patch.on = false;
      if (a.per_week !== undefined) patch.perWeek = Number(a.per_week);
      if (a.gap_weeks !== undefined) patch.gapWeeks = Number(a.gap_weeks);
      if (a.max_repeats !== undefined) patch.maxRepeats = Number(a.max_repeats);
      if (typeof a.fresh === "boolean") patch.fresh = a.fresh;
      if (typeof a.auto_add === "boolean") patch.autoAdd = a.auto_add;
      if (a.min_mult !== undefined) patch.minMult = Number(a.min_mult);
      if (Object.keys(patch).length) {
        const s2 = await saveEgSettings(ws, patch);
        out.push(`Збережено: ${egSettingsLine(s2)}.`);
        if (s2.on && act === "on") await evergreenRunFor(ws);
      } else if (act === "settings") throw new ToolError("Для settings передай хоч одне: per_week, gap_weeks, max_repeats, fresh, auto_add, min_mult.");
      if (act === "add" || act === "remove" || act === "repeat_now") {
        if (!a.id) throw new ToolError(`Для ${act} потрібен id поста.`);
        const p = await findPost(ws, a.id);
        if (act === "remove") out.push((await removeEvergreen(ws, p.id)) ? `${short(p.id)} прибрано з черги - сам не повернеться.` : `${short(p.id)} у черзі не було.`);
        else {
          const r = await addEvergreen(ws, p.id, "user");
          if (!r.ok) throw new ToolError(`${short(p.id)}: ${r.error}.`);
          if (act === "add") out.push(r.state === "already" ? `${short(r.postId)} уже в черзі.` : `${short(r.postId)} додано в чергу${r.postId !== p.id ? ` (це оригінал поста ${short(p.id)})` : ""}.`);
          else {
            const m = await makeRepeat(ws, r.postId, { manual: true, leadH: 1 });
            if (!m.ok) {
              if (m.off) await q(`update evergreen_item set status='off', note=$2 where post_id=$1`, [r.postId, m.why]);
              throw new ToolError(`Повтор ${short(r.postId)} не поставлено: ${m.why}.`);
            }
            out.push(`♻️ Повтор ${short(m.repeatId)} поставлено на ${fmtWhen(m.at, tz)} у ${netList(m.nets)} (оригінал ${short(r.postId)}). Глянь текст: get_post; скасувати - delete_post.`);
          }
        }
      }
      out.push(egState(await evergreenView(ws), tz));
      return out.join("\n");
    },
  },
  {
    name: "links",
    title: "Короткі посилання і сторінка в біо",
    description: "Посилання з постів - короткі з UTM-мітками й лічильником переходів (коли ввімкнено, при публікації це робиться саме: у тексті й першому коментарі, крім Instagram, де посилання не клікаються), сторінка «посилання в біо» (адреса /@назва: кнопки на сайти й останні пости) і скільки разів куди переходили (лише люди, боти-прев'юшники не рахуються). Без action - стан: налаштування, сторінка, переходи за період (days) по мережах і топ посилань. action: shorten (url, title) - коротке посилання вручну; settings (auto, utm); bio (enabled, slug, title, bio, links: [{title, url, emoji}], show_posts) - змінити сторінку (передане замінює, решта лишається).",
    properties: {
      action: S("Що зробити (необовʼязково).", { enum: ["shorten", "settings", "bio"] }),
      url: S("Для shorten: повна адреса з https://."),
      title: S("Для shorten: підпис (необовʼязково). Для bio: назва на сторінці."),
      auto: { type: "boolean", description: "settings: скорочувати посилання в постах при публікації." },
      utm: { type: "boolean", description: "settings: додавати UTM-мітки (utm_source = мережа, utm_medium = social, utm_campaign = holos)." },
      enabled: { type: "boolean", description: "bio: сторінка відкрита." },
      slug: S("bio: адреса сторінки (3-30 латинських літер, цифр, «.», «-», «_»)."),
      bio: S("bio: короткий текст про бренд (до 300 символів)."),
      links: { type: "array", description: "bio: кнопки сторінки по порядку (до 20; замінює список).", items: { type: "object", properties: { title: S("Текст кнопки."), url: S("Адреса з https://."), emoji: S("Емодзі перед текстом (необовʼязково).") }, required: ["url"] } },
      show_posts: { type: "boolean", description: "bio: показувати останні пости плитками." },
      days: N("За скільки днів рахувати переходи (типово 30).", { minimum: 1, maximum: 365 }),
    },
    run: async (ws, a) => {
      const act = String(a.action || "");
      const out: string[] = [];
      if (act === "shorten") {
        const s0 = await linkSettings(ws);
        const code = await shortFor(ws, String(a.url || ""), { kind: "manual", title: str(a.title, 120) || null, utm: s0.utm ? { utm_source: "holos", utm_medium: "social", utm_campaign: "holos" } : null });
        if (!code) throw new ToolError("Потрібна повна адреса з https:// (наприклад https://rozum.one/audit).");
        out.push(`Коротке посилання: ${shortUrl(code)} → ${String(a.url).trim()}. Переходи видно тут же (links) і в кабінеті.`);
      }
      if (act === "settings") {
        if (typeof a.auto !== "boolean" && typeof a.utm !== "boolean") throw new ToolError("Для settings передай auto та/або utm.");
        const st = await saveLinkSettings(ws, { auto: a.auto, utm: a.utm });
        out.push(`Збережено: короткі посилання в постах - ${st.auto ? "так" : "ні"}, UTM - ${st.utm ? "так" : "ні"}.`);
      }
      if (act === "bio") {
        const patch: Record<string, unknown> = {};
        if (typeof a.enabled === "boolean") patch.enabled = a.enabled;
        if (a.slug !== undefined) patch.slug = a.slug;
        if (a.title !== undefined) patch.title = a.title;
        if (a.bio !== undefined) patch.bio = a.bio;
        if (a.links !== undefined) patch.links = a.links;
        if (typeof a.show_posts === "boolean") patch.showPosts = a.show_posts;
        if (!Object.keys(patch).length) throw new ToolError("Для bio передай хоч одне: enabled, slug, title, bio, links, show_posts.");
        const r = await saveBio(ws, patch as any);
        if (!r.ok) throw new ToolError(r.error);
        out.push(`Сторінку збережено${r.bio.enabled && r.bio.url ? `: ${r.bio.url}` : " (поки закрита)"}.`);
      }
      const [st, bio, stats] = await Promise.all([linkSettings(ws), bioOf(ws), linkStats(ws, Number(a.days) || 30)]);
      const nets = Object.entries(stats.byNet).sort((x, y) => y[1] - x[1]).map(([n, c]) => `${NET_LABEL[n] || (n === "bio" ? "сторінка в біо" : n)} ${c}`);
      out.push(`🔗 Короткі посилання в постах: ${st.auto ? "так" : "ні"} (UTM - ${st.utm ? "так" : "ні"}).`);
      out.push(bio.enabled && bio.url ? `📇 Сторінка в біо: ${bio.url} - «${bio.title}», кнопок ${bio.links.length}${bio.showPosts ? ", з останніми постами" : ""}; переглядів за ${stats.days} дн.: ${stats.bioViews}.`
        : bio.slug ? `📇 Сторінка в біо: /@${bio.slug} - закрита (action: bio, enabled: true).` : "📇 Сторінки в біо ще нема (action: bio, slug, title, links).");
      out.push(`Переходи за ${stats.days} дн.: ${stats.total}${nets.length ? ` (${nets.join(", ")})` : ""}.`);
      const top = stats.top.filter((x) => x.total > 0).slice(0, 10);
      if (top.length) out.push("Топ посилань:", ...top.map((x) => `- ${x.short} → ${x.source}${x.postTitle ? ` (пост «${oneLine(x.postTitle, 60)}»)` : x.title ? ` (${oneLine(x.title, 60)})` : ""} · ${NET_LABEL[x.network || ""] || (x.network === "bio" ? "сторінка в біо" : "вручну")}: ${x.clicks} за період, ${x.total} усього`));
      return out.join("\n");
    },
  },
  {
    name: "send_first_comment",
    title: "Дослати перший коментар",
    description: "Поставити перший коментар під постом, який УЖЕ опубліковано: коментар дописали після публікації, раніше не було дозволу або він не вийшов. Можна одразу передати новий текст (text). Іде в Instagram, Facebook, LinkedIn і Threads - туди, куди пост уже вийшов і де коментаря ще нема; другого коментаря не буде. Для ще не опублікованого поста нічого робити не треба: коментар піде сам одразу після публікації.",
    properties: {
      id: S("Id поста."),
      text: S("Новий текст спільного першого коментаря (необовʼязково - інакше береться вже збережений)."),
    },
    required: ["id"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      if (typeof a.text === "string" && a.text.trim()) await applyFirstComment(p.id, p.channels, a.text, undefined);
      const sentNets = (await alreadySentNetworks(p.id)).filter((n) => COMMENT_NETS.includes(n));
      if (!sentNets.length) {
        const nets = enabledNets(p.channels).filter((n) => COMMENT_NETS.includes(n));
        throw new ToolError(nets.length
          ? `${short(p.id)} ще не опубліковано в ${netList(nets)} - коментар піде сам одразу після публікації (publish_post або schedule_post).`
          : `${short(p.id)} не публікувався в мережі з коментарями (Instagram, Facebook, LinkedIn, Threads).`);
      }
      const r = await queueMissingComments(ws, p.id);
      // надсилаємо у фоні й чекаємо ~30 с (межа проксі - 60 с): Meta може повторювати «пост ще не видно»
      const work = r.queued.length ? processDueComments(p.id).catch(() => [] as CommentState[]) : Promise.resolve([] as CommentState[]);
      const waitMs = Number(process.env.MCP_PUBLISH_WAIT_MS) || 30_000;
      await Promise.race([work, sleep(waitMs)]);
      const states = await commentStates(p.id);
      const line = (n: string) => {
        const st = states.find((x) => x.network === n);
        if (!st) return null;
        if (st.status === "sent") return `${NET_LABEL[n]} ✓`;
        if (st.status === "failed") return `${NET_LABEL[n]} ⚠️ ${st.error || "не вийшов"}`;
        return `${NET_LABEL[n]} ⏳ ${st.error ? `повторимо автоматично (${oneLine(st.error, 120)})` : "надсилається - стан у get_post"}`;
      };
      const out = [
        r.queued.length ? `💬 ${r.queued.map(line).filter(Boolean).join("; ")}` : "",
        r.sent.length ? `Уже стоїть раніше: ${netList(r.sent)} - другого коментаря не буде.` : "",
        r.busy.length ? `Саме зараз надсилається: ${netList(r.busy)}.` : "",
        r.none.length ? `Без тексту коментаря: ${netList(r.none)} - передай text або first_comment через update_post.` : "",
      ].filter(Boolean);
      if (!r.queued.length && !r.sent.length && !r.busy.length)
        throw new ToolError(`Нічого надсилати: у ${short(p.id)} немає тексту першого коментаря - передай text.`);
      return `${short(p.id)}: ${out.join("\n")}`;
    },
  },
  {
    name: "list_comments",
    title: "Коментарі під постами",
    description: "Свіжі коментарі ЛЮДЕЙ під постами бренду (останні 2 тижні) в Instagram, Facebook і Threads - з усіх акаунтів бренду, без тих, на які вже відповіли чи які пропустили. Новіші першими. Щоб відповісти - напиши відповідь сам голосом бренду (brand_voice) і передай її в reply_to_comment: це безкоштовно для кабінету. Якщо мережі бракує дозволу, відповідь скаже, яку кнопку натиснути в кабінеті.",
    properties: {
      network: S("Лише одна мережа: instagram, facebook або threads (необовʼязково - інакше всі).", { enum: ["instagram", "facebook", "threads"] }),
      limit: { type: "integer", description: "Скільки показати (1-30, типово 15).", minimum: 1, maximum: 30 },
      fresh: { type: "boolean", description: "Перечитати з мереж зараз (інакше можна отримати список, зібраний до 3 хв тому)." },
    },
    run: async (ws, a) => {
      const net = typeof a.network === "string" && isInboxNet(a.network) ? a.network : null;
      const inbox = await collectInbox(ws, { nets: net ? [net] : undefined, fresh: a.fresh === true });
      const tz = await wsTz(ws);
      const limit = int(a.limit, 15, 1, 30);
      if (!inbox.connected.length) throw new ToolError("У бренді не підключено ні Instagram, ні Facebook, ні Threads - коментарям нема звідки взятись.");
      const needs = inbox.needs.map((n) => `⚠️ ${n.text}`);
      if (!inbox.items.length)
        return [`Нових коментарів без відповіді немає${net ? ` (${NET_LABEL[net]})` : ""}.`, ...needs, ...inbox.errors.map((e) => `Не прочиталось: ${e}`)].join("\n");
      const multi = new Set(INBOX_NETS.filter((n) => (inbox.accounts[n] || 0) > 1));
      const lines = inbox.items.slice(0, limit).map((it, i) => [
        `${i + 1}. ${NET_LABEL[it.net]}${multi.has(it.net) ? ` (${it.accountName})` : ""} · ${fmtWhen(it.timestamp, tz)} · під постом «${oneLine(it.postTitle, 70)}»`,
        `   ${it.username ? (it.net === "facebook" ? it.username : "@" + it.username) : "Читач"}: ${oneLine(it.comment, 400)}`,
        `   network: ${it.net}, comment_id: ${it.commentId}${multi.has(it.net) ? `, account: ${it.account}` : ""}${it.permalink ? ` · ${it.permalink}` : ""}`,
      ].join("\n"));
      return [`Нових коментарів без відповіді: ${inbox.items.length}${inbox.items.length > limit ? ` (показано ${limit})` : ""}.`, ...lines, ...needs,
        ...inbox.errors.map((e) => `Не прочиталось: ${e}`),
        "Відповісти: reply_to_comment з network, comment_id і текстом (account - якщо вказано); пропустити без відповіді - skip: true."].join("\n");
    },
  },
  {
    name: "reply_to_comment",
    title: "Відповісти на коментар",
    description: "Відповісти на коментар людини під постом бренду (id - з list_comments): відповідь з'явиться гілкою під коментарем від того акаунта, під чиїм постом він стоїть. Текст пиши сам голосом бренду - коротко, по-людськи, продовжуючи розмову (Instagram до ~250 знаків, Facebook до ~300, Threads до ~200; межі мереж - 2200 / 8000 / 500). skip: true - прибрати коментар зі списку без відповіді (спам, «дякую»).",
    properties: {
      network: S("instagram, facebook або threads.", { enum: ["instagram", "facebook", "threads"] }),
      comment_id: S("comment_id з list_comments."),
      text: S("Текст відповіді (не потрібен зі skip: true)."),
      account: S("account з list_comments, якщо його там вказано (кілька акаунтів мережі в бренді)."),
      skip: { type: "boolean", description: "Не відповідати, а прибрати зі списку." },
    },
    required: ["network", "comment_id"],
    run: async (ws, a) => {
      const net = String(a.network || "");
      if (!isInboxNet(net)) throw new ToolError("network - instagram, facebook або threads.");
      const id = String(a.comment_id || "").trim();
      if (!id) throw new ToolError("comment_id - з list_comments.");
      if (a.skip === true) { await skipComment(ws, net, id); return `Коментар прибрано зі списку (${NET_LABEL[net]}), без відповіді.`; }
      const text = typeof a.text === "string" ? a.text : "";
      if (!text.trim()) throw new ToolError("Порожня відповідь: передай text (або skip: true, щоб просто прибрати коментар зі списку).");
      try {
        const r = await replyToComment(ws, net, id, text, typeof a.account === "string" && a.account.trim() ? a.account.trim() : null);
        return `✓ ${NET_LABEL[net]}: відповідь від ${r.accountName} під коментарем.`;
      } catch (e: any) { throw new ToolError(`${NET_LABEL[net]}: не вийшло - ${e.message}`); }
    },
  },
  {
    name: "submit_for_review",
    title: "Надіслати на затвердження",
    description: "Надіслати чернетку на затвердження. Потрібно ролі «Автор»: автор пише, а публікує й планує редактор чи власник бренду. Вони отримають повідомлення в Telegram-бот (або лист) і затвердять пост чи повернуть з коментарем - стан видно в get_post.",
    properties: { id: S("Id поста.") },
    required: ["id"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      const r = await submitForReview(ws, p.id, actorId());
      if (!r.ok) throw new Error(r.error);
      if (r.already) return `Пост ${short(p.id)} уже чекає на затвердження - редактори й власник бренду отримали повідомлення раніше; рішення - у get_post.`;
      return `Пост ${short(p.id)} надіслано на затвердження. Редактори й власник бренду отримали повідомлення; рішення - у get_post.`;
    },
  },
  {
    name: "delete_post",
    title: "Видалити пост",
    description: "Видалити чернетку чи запланований пост НАЗАВЖДИ (разом із його слотами в календарі). Опублікований пост видалити не можна - він лишається в історії й аналітиці; прибрати його з календаря - unschedule_post. Незворотно: спершу покажи людині, що саме видаляєш.",
    properties: { id: S("Id поста.") },
    required: ["id"],
    run: async (ws, a) => {
      const p = await findPost(ws, a.id);
      if (isPublishingNow(p.id)) throw new ToolError("Пост саме зараз публікується - дочекайся результату (get_post).");
      const sent = [...new Set([...(await alreadySentNetworks(p.id)), ...(await reelSentNetworks(p.id))])];
      if (sent.length) throw new ToolError(`Пост уже опубліковано (${netList(sent)}) - видалення стерло б історію публікацій і аналітику. Прибрати з календаря: unschedule_post.`);
      // скелет плану, що чекав на цей пост, звільняється (інакше слот плану вказував би в нікуди)
      await q(`update plan_slot set status = case when match_source_id is null then 'empty' else 'matched' end, post_id=null
               where post_id=$1 and status in ('drafted','approved','scheduled')`, [p.id]);
      await q(`delete from post where id=$1`, [p.id]);
      await logEvent("info", "mcp", `пост ${short(p.id)} видалено з Claude`, null);
      return `🗑 ${short(p.id)} видалено («${oneLine(p.content, 80)}»).`;
    },
  },
  {
    name: "upload_media",
    title: "Завантажити файл у медіатеку",
    description: "Завантажити ОДНЕ фото чи відео в медіатеку кабінету: за прямим публічним посиланням на файл (url) або вмістом у base64 (лише невеликі файли, до 5 МБ - base64 іде через чат і зʼїдає контекст). Папку з компʼютера чи великі відео краще заливати через media_upload_link: скрипт шле файли напряму, повз чат. Той самий файл удруге не дублюється. Отриманий id передай в attach_media.",
    properties: {
      url: S("Пряме посилання на сам файл (https://…/photo.jpg). Сторінка, на якій картинка, не підійде."),
      base64: S("Вміст файлу в base64 (можна з префіксом data:…), до 5 МБ."),
      filename: S("Імʼя файлу з розширенням, напр. photo.jpg (для base64 бажано)."),
    },
    run: async (ws, a) => {
      const url = str(a.url, 2000);
      const b64 = String(a.base64 ?? "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
      if (!url && !b64) throw new ToolError("Передай url (пряме посилання на файл) або base64. Для папки з компʼютера - media_upload_link.");
      const dir = join(MEDIA_DIR, "tmp");
      await mkdir(dir, { recursive: true });
      const tmp = join(dir, `mcp-${randomBytes(8).toString("hex")}`);
      let name = str(a.filename, 120);
      const max = (Number(process.env.UPLOAD_MAX_MB) || 500) * 1048576;
      try {
        if (b64) {
          if (b64.length > 7_000_000) throw new ToolError("base64 завеликий (понад ~5 МБ). Для великих файлів - url або media_upload_link.");
          const buf = Buffer.from(b64, "base64");
          if (buf.length < 64) throw new ToolError("base64 порожній або битий.");
          await writeFile(tmp, buf);
        } else {
          let res: Response;
          try { res = await publicFetch(url, { signal: AbortSignal.timeout(120_000), headers: { "user-agent": "Holos-media-import/1.0" } }); }
          catch (e: any) { throw new ToolError(`Не вдалося завантажити за посиланням: ${e.message}`); }
          if (!res.ok || !res.body) throw new ToolError(`Посилання відповіло ${res.status} - потрібне пряме публічне посилання на файл.`);
          const len = Number(res.headers.get("content-length") || 0);
          if (len > max) throw new ToolError(`Файл ${Math.round(len / 1048576)} МБ - більше за межу ${Math.round(max / 1048576)} МБ.`);
          const fh = await openFile(tmp, "w");
          let got = 0;
          try {
            for await (const chunk of res.body as any) {
              got += chunk.length;
              if (got > max) throw new ToolError(`Файл більший за ${Math.round(max / 1048576)} МБ.`);
              await fh.write(chunk);
            }
          } finally { await fh.close(); }
          if (!name) { try { name = decodeURIComponent(new URL(url).pathname.split("/").pop() || ""); } catch { name = ""; } }
        }
        let saved: { id: string; kind: string; existed?: boolean };
        try { saved = await saveMediaFile(ws, tmp, { name: name || "upload", source: "upload", dedupe: true }); }
        catch (e: any) { throw new ToolError(e.message); }
        await logEvent("info", "mcp", `файл у медіатеку з Claude (${saved.kind}${saved.existed ? ", уже був" : ""})`, null);
        if (saved.kind === "audio") return `${saved.existed ? "↩️ Такий файл уже є в медіатеці" : "✅ Завантажено"}: запис голосу ${short(saved.id)}. Далі: montage_video з voice: "audio" і audio: "${short(saved.id)}".`;
        return `${saved.existed ? "↩️ Такий файл уже є в медіатеці" : "✅ Завантажено"}: ${saved.kind === "video" ? "відео" : "фото"} ${short(saved.id)}. Далі: attach_media з id ${short(saved.id)} і id поста.`;
      } finally { await unlink(tmp).catch(() => {}); }
    },
  },
  {
    name: "analytics",
    title: "Аналітика публікацій",
    description: "Статистика за період: скільки постів вийшло по мережах, перегляди, лайки, відповіді й коментарі, репости й поширення, збереження, залученість по КОЖНОМУ посту, приріст підписників по мережах, висновки «що працює» (тип поста, перший рядок, довжина, час, рубрика) і найсильніші пости відносно норми мережі. Цифри по постах віддають Threads, Instagram і Facebook (Instagram - ще й скільки людей підписалось після поста); Telegram і LinkedIn через API - лише факт публікації (для Telegram - ще підписники каналу). Статистика оновлюється раз на добу, свіжі пости - кожні 6 годин; з нормою мережі пост порівнюється, коли минуло 2 доби після публікації (раніше він ще набирає перегляди).",
    properties: {
      days: N("Період у днях (1-365, типово 30).", { minimum: 1, maximum: 365 }),
      network: S("Лише одна мережа (необовʼязково).", { enum: ["threads", "instagram", "facebook", "telegram", "linkedin", "youtube", "tiktok"] }),
      sort: S("Порядок постів: new (типово - новіші перші) або top (найсильніші відносно норми мережі).", { enum: ["new", "top"] }),
      limit: N("Скільки постів показати (1-50, типово 15).", { minimum: 1, maximum: 50 }),
    },
    readOnly: true,
    run: async (ws, a) => {
      const tz = await wsTz(ws);
      const days = int(a.days, 30, 1, 365);
      const net = ["threads", "instagram", "facebook", "telegram", "linkedin", "youtube", "tiktok"].includes(String(a.network)) ? String(a.network) : "all";
      const an = await analyticsFor(ws, days, net);
      const k = an.kpi;
      if (!k.sends) return `За ${days} дн. публікацій не було${net !== "all" ? ` у ${NET_LABEL[net]}` : ""}.`;
      const nf = (x: number) => Math.round(x).toLocaleString("uk-UA");
      const snapAge = (h: number | null) => (h == null ? "перші години" : h < 1 ? `${Math.max(1, Math.round(h * 60))} хв` : `${Math.round(h)} год`);
      const vsPrev = (cur: number, prev: number) => (prev ? ` (${cur >= prev ? "+" : ""}${Math.round(((cur - prev) / prev) * 100)}% до попередніх ${days} дн.)` : "");
      const lines: string[] = [
        `За ${days} дн. опубліковано ${k.posts} постів (${k.sends} відправок): ${Object.entries(k.sendsByNet).map(([n, c]) => `${NET_LABEL[n] || n} ${c}`).join(" · ")}`,
      ];
      if (k.measured) lines.push(`Перегляди: ${nf(k.views)}${vsPrev(k.views, k.viewsPrev)} · взаємодії: ${nf(k.interactions)} · залученість: ${k.er == null ? "—" : (k.er * 100).toFixed(1) + "%"} (цифри є для ${k.measured} з ${k.sends} публікацій)`);
      const fl = Object.entries(an.followers);
      if (fl.length) lines.push(`Підписники: ${fl.map(([n, f]) => `${NET_LABEL[f.net] || NET_LABEL[n] || n}${f.label ? ` ${f.label}` : ""} ${f.now == null ? "—" : nf(f.now)}${f.delta != null ? ` (${f.delta >= 0 ? "+" : ""}${nf(f.delta)} з ${f.since})` : ""}`).join(" · ")}`);
      for (const n of ["threads", "instagram", "facebook"]) {
        const c = (an.coverage as any)[n];
        if (c && c.published && !c.measured && c.error) lines.push(`⚠️ ${NET_LABEL[n]}: переглядів нема - ${oneLine(c.error, 170)}`);
      }
      const noPer = ["telegram", "linkedin"].filter((n) => (an.coverage as any)[n]?.published);
      if (noPer.length) lines.push(`${netList(noPer)}: API не віддає переглядів окремих постів - там лише факт публікації.`);
      if (an.insights.length) lines.push("", "Висновки:", ...an.insights.map((i) => `- ${i.text}`));
      // ⏰ найкращий час - за пів року (за коротший період дозрілих постів зазвичай замало)
      const bt = (await bestTimesFor(ws)).items.filter((b) => (net === "all" || b.net === net) && b.show !== false);
      if (bt.length) lines.push("", "⏰ Найкращий час публікації (за пів року, за «×нормою» дозрілих постів; schedule_post з at: \"best\" ставить саме туди):", ...bt.map((b) => `- ${b.text}`));
      const lk = await linkStats(ws, days);
      if (lk.total || lk.bioViews) lines.push("", `🔗 Переходи за короткими посиланнями за ${lk.days} дн.: ${lk.total}${Object.keys(lk.byNet).length ? ` (${Object.entries(lk.byNet).map(([n, c]) => `${NET_LABEL[n] || (n === "bio" ? "сторінка в біо" : n)} ${c}`).join(", ")})` : ""}${lk.bioViews ? `; сторінку в біо переглянули ${lk.bioViews}` : ""} - деталі: links.`);
      const withNums = an.posts.filter((p) => p.views != null || p.likes != null || p.replies != null);
      // 👥 мережі, де в бренді кілька акаунтів, - біля поста видно, яким він вийшов (і норма в кожного своя)
      const multi = new Set((an.accounts || []).map((x) => x.net));
      // «найсильніші»: за множником до норми мережі, а поки норми нема (менше 3 постів) - за переглядами й лайками
      const list = a.sort === "top" ? [...withNums].sort((x, y) => ((y.mult ?? -1) - (x.mult ?? -1)) || ((y.views ?? -1) - (x.views ?? -1)) || ((y.likes ?? -1) - (x.likes ?? -1))) : withNums;
      if (list.length) {
        lines.push("", `${a.sort === "top" ? "Найсильніші пости" : "Пости з цифрами (новіші перші)"}; ×норма = перегляди до медіани своєї мережі за період (пости молодші за 2 доби ще набирають перегляди - з нормою їх не порівнюємо):`);
        for (const p of list.slice(0, int(a.limit, 15, 1, 50))) {
          const m = [
            p.views != null ? `👁 ${nf(p.views)}` : "", p.likes != null ? `❤️ ${nf(p.likes)}` : "",
            p.replies != null ? `💬 ${nf(p.replies)}` : "", p.shares != null ? `🔁 ${nf(p.shares)}` : "",
            p.saves != null ? `🔖 ${nf(p.saves)}` : "", p.follows != null ? `➕ ${nf(p.follows)} підписок` : "",
            p.er != null ? `ER ${(p.er * 100).toFixed(1)}%` : "",
            p.young ? `🕐 ще набирає (цифри за ${snapAge(p.snap_h)} після публікації)` : p.mult != null ? fmtMult(p.mult) : "",
          ].filter(Boolean).join(" · ");
          lines.push(`${fmtWhen(p.created_at, tz)} · ${NET_LABEL[p.net] || p.net}${multi.has(p.net) && p.account_name ? ` ${p.account_name}` : ""} · ${short(p.post_id)} · ${m}${p.permalink ? ` · ${p.permalink}` : ""}\n«${oneLine(p.title, 110)}»`);
        }
      } else if (an.posts.length) lines.push("", "Цифр по постах ще нема: статистика збирається раз на добу після публікації.");
      const cost = await one<{ usd: string }>(
        `select coalesce(sum(cost),0)::text as usd from llm_usage where workspace_id=$1 and created_at > now() - ($2 || ' days')::interval`, [ws, String(days)]);
      lines.push("", `Витрати на AI Holos за період: $${Number(cost?.usd || 0).toFixed(2)}`);
      return lines.join("\n");
    },
  },
];

const TOOL_BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));
// інструменти, що ЗМІНЮЮТЬ наявний пост: автору - лише незатверджені, що ще не вийшли (видаляє - свої)
const AUTHOR_EDIT_TOOLS = new Set(["update_post", "attach_media", "edit_post_media", "render_carousel", "attach_stock_photo", "generate_image", "montage_video", "delete_post", "submit_for_review"]);

// Опис інструментів у вигляді, якого чекає клієнт MCP.
// Разовий вибір кабінету без перемикання: дешевий запобіжник від «опублікував не в той бренд».
const WS_ARG = { type: "string", description: "Кабінет (бренд) для ЦЬОГО виклику, якщо їх кілька: назва або id зі списку list_workspaces. Без нього - активний кабінет." };
const WS_TOOLS = ["list_workspaces", "switch_workspace"];

export function toolSpecs(): unknown[] {
  return TOOLS.map((t) => ({
    name: t.name,
    title: t.title,
    description: t.description,
    inputSchema: {
      type: "object",
      properties: WS_TOOLS.includes(t.name) ? t.properties : { ...t.properties, workspace: WS_ARG },
      ...(t.required?.length ? { required: t.required } : {}),
      additionalProperties: false,
    },
    annotations: {
      title: t.title,
      readOnlyHint: !!t.readOnly,
      destructiveHint: false,
      idempotentHint: !!t.readOnly,
      openWorldHint: !t.readOnly,
    },
  }));
}

// Підказка клієнту, ЯК користуватись кабінетом. Без неї Claude тягнеться до generate_posts (бо
// «згенеруй» звучить знайомо) і витрачає наші кредити там, де мав би написати текст сам.
export const SERVER_INSTRUCTIONS = [
  "Holos (Holos by Rozum) - кабінет SMM-контенту власника цього конектора.",
  "Робочий порядок: 1) brand_voice - прочитай голос бренду; 2) напиши текст САМ у цьому голосі;",
  "3) create_draft - збережи; 4) publish_post або schedule_post. Так генерація нічого не коштує власнику.",
  "generate_posts викликай лише коли тебе прямо просять «згенеруй силами Holos» - він витрачає AI-кредити кабінету.",
  "Зображення: спершу медіатека кабінету (list_media → attach_media) - власні фото автора, вони найкращі й безкоштовні (фото лежать у автора на комп'ютері, а в тебе є термінал - media_upload_link дасть команду, що заллє папку в медіатеку без проходу через чат); далі сток - find_stock_photos з конкретним англійським query і attach_stock_photo, теж безкоштовно; generate_image платний (крім provider cloudflare - безкоштовний денний ліміт ~100 зображень, якщо його підключено), бери його, коли ні медіатека, ні сток не підходять або коли людина просить саме генерацію. Безіменним файлам медіатеки, які ти переглянув, давай назви за тим, що на кадрі (update_media з titles) - людина бачить їх у таблиці, а ти знаходиш потім через list_media з search.",
  `Карусель: кілька фото в одному пості (до ${MAX_SLIDES}) - attach_media масивом id або append: true у attach_media / attach_stock_photo / generate_image; кадри-картинки зі сценарію «Слайд 1: …» малює render_carousel (безкоштовно), і тоді текст поста - це короткий підпис під каруселлю, не сценарій.`,
  "Відео: власні відео автора - list_media з kind: \"video\" → attach_media з одним id; публікується як Reels в Instagram, відео у Facebook, Threads, Telegram (до 50 МБ), LinkedIn, YouTube (вертикальне до 3 хв - Shorts) і TikTok, а текст поста - підпис. Відео з комп'ютера заливає та сама media_upload_link (великі файли - частинами).",
  "YouTube і TikTok - лише для поста з відео (channels з youtube/tiktok). YouTube: назва (youtube.title, інакше перший рядок), хто бачить, «для дітей» і позначка AI. TikTok: перед прямою публікацією СПИТАЙ людину, хто бачитиме відео (tiktok.privacy: public / friends / followers / private) - TikTok забороняє обирати це за неї; коментарі, Duet і Stitch вимкнені, поки людина не дозволить; реклама власного бренду чи оплачена співпраця - your_brand / branded_content; AI-голос чи згенеровані кадри - ai_generated. Без privacy (чи з mode: draft) відео піде в чернетки TikTok, і людина опублікує його в застосунку. Публікуючи в TikTok, людина погоджується з Music Usage Confirmation TikTok - скажи їй про це. Після монтажу рілса одразу в усі мережі - montage_video з all_networks: true.",
  "Сторіс: create_draft з format: \"story\" і мережами instagram/facebook/telegram/whatsapp (telegram - профіль людини через Telegram Business; whatsapp - бот надішле людині кадри, вона поставить їх у статус сама; інші сторіс через API не приймають) → кадри через attach_media (фото й відео разом, фото ріжуться 9:16) або render_carousel з рядками «Кадр 1: …»; кожен кадр - окрема сторіс, підпису немає.",
  "Мережі поста: update_post channels ЗАМІНЮЄ весь набір; додати мережу, не чіпаючи решти, - channels_add, зняти - channels_remove. channels у publish_post і schedule_post - лише куди саме зараз чи на цей час: решта мереж поста лишається на своєму часі (окрема чернетка під WhatsApp не потрібна).",
  "Мови субтитрів: у montage_video speech - якою говорять, subtitle_langs - мова субтитрів у мережах ({telegram: \"en\", whatsapp: \"cs\"}): монтаж зробить версії з перекладеними субтитрами, і в кожну мережу піде її. Своє відео без тексту - update_post з add_subtitles: true. Мову мережі в готовому пості - update_post з subtitle_langs.",
  "Монтаж: кілька кліпів автора → одна сторіс чи рілс 9:16 із субтитрами. list_media kind: \"video\" → video_frames (аркуш кадрів, speech: true - що говорять) → напиши текст під кадри → montage_video: text до кліпів (підписи), voice: \"clips\" (субтитри зі звуку кліпів), voice: \"audio\" + id голосового автора (list_media kind: \"audio\"), або voice: \"tts\" (AI-голос ElevenLabs). З channels чи post результат одразу стає постом. Кліпи автор найзручніше шле Telegram-боту командою /montage (там же голосове).",
  "Якщо кабінетів кілька (list_workspaces), спершу переконайся, що активний саме той бренд: перемкни switch_workspace або передай workspace у виклику. Кожна відповідь називає кабінет у першому рядку - звіряйся з ним перед публікацією.",
  "У бренді буває кілька акаунтів однієї мережі (особистий і компанії) і кілька каналів Telegram - workspace_info їх перелічує: пост без вибору йде основним, інший чи кілька одразу - accounts у create_draft / update_post (назва Сторінки чи каналу, @нік; масивом - той самий пост у кожен). Пиши текст голосом того акаунта, яким він піде.",
  "Коментарі людей під постами бренду в Instagram, Facebook і Threads - list_comments; відповідь пиши сам голосом бренду (brand_voice) і відправляй reply_to_comment (безкоштовно для кабінету); спам чи «дякую» - skip: true.",
  "Файл з інтернету (пряме посилання) чи невеликий файл у base64 - upload_media; папка з компʼютера - media_upload_link.",
  "Календар: schedule_post відмовить, якщо в ту саму мережу майже в той самий час уже стоїть пост або такий текст уже є (свідомо - force: true); прибрати з календаря - unschedule_post, чернетку назавжди - delete_post (опубліковане не видаляється). publish_post, що відповів «триває у фоні», не повторюй - результат у get_post.",
  "Перший коментар (посилання, хештеги, заклик окремо від тексту): first_comment у create_draft / update_post, свій для мережі - first_comment_by_network; іде сам одразу після публікації в Instagram, Facebook, LinkedIn і Threads (у Telegram і сторіс - ні). Посилання в тексті LinkedIn і Facebook ріже охоплення - краще в перший коментар. Дописали коментар після публікації - send_first_comment.",
  "Instagram: опис фото для незрячих і пошуку (alt-текст) - alt_text в attach_media або alt_texts в update_post (ти бачиш мініатюри - опиши, що на фото, 1-2 речення; іде і в LinkedIn); співавтори (collab, до 3 ніків) - instagram_collaborators у create_draft / update_post.",
  "Статистика постів (перегляди, лайки, відповіді, репости, підписники, що працює) - analytics.",
  "Хіти можна повертати через тижні зі свіжим першим рядком - evergreen (вічнозелена черга; повтори стають у календар за добу, їх видно й можна скасувати).",
  "Посилання в постах можна робити короткими з лічильником переходів і UTM, а для біо - сторінка з кнопками й останніми постами - links.",
  "Ролі в бренді: workspace_info каже твою роль. «Автор» пише чернетки, а публікує редактор чи власник - після тексту виклич submit_for_review; «Перегляд» лише читає.",
  "Факти не вигадуй: бери їх з list_materials / get_material або питай автора.",
  "Перед публікацією показуй текст людині - опублікований пост відкликати не можна.",
].join(" ");

// ============================================================================
// 6. ДИСПЕТЧЕР JSON-RPC
// ============================================================================

export async function callTool(ctx: McpCtx, name: string, args: Record<string, any>): Promise<{ content: unknown[]; isError?: boolean }> {
  const tool = TOOL_BY_NAME.get(name);
  if (!tool) return { content: [{ type: "text", text: `Невідомий інструмент: ${name}` }], isError: true };
  try {
    const a = args || {};
    // разовий кабінет із аргументу; за замовчуванням - активний
    const target = a.workspace && !WS_TOOLS.includes(name) ? await resolveWsArg(ctx.userId, a.workspace) : null;
    const wsId = target?.id || ctx.wsId;
    if (target && !(await isMember(ctx.userId, wsId))) throw new ToolError("Немає доступу до цього кабінету.");
    // 👥 роль людини в ЦЬОМУ бренді (roles.ts): конектор не дає більше, ніж кабінет
    const role = WS_TOOLS.includes(name) ? null : await roleIn(ctx.userId, wsId);
    const cap = toolCap(name, a);
    if (!WS_TOOLS.includes(name) && !can(role, cap))
      throw new ToolError(deniedText(role, cap, target?.title || ctx.wsTitle) + (role === "author" && cap === "publish" ? " Для цього - submit_for_review." : ""));
    if (role === "author" && cap === "draft" && AUTHOR_EDIT_TOOLS.has(name)) {
      const ref = name === "update_post" || name === "delete_post" || name === "send_first_comment" ? a.id : a.post;
      if (ref) {
        const p = await findPost(wsId, ref).catch(() => null);
        const why = p ? await authorEditBlock(wsId, p.id, ctx.userId, name === "delete_post") : null;
        if (why) throw new ToolError(why);
      }
    }
    const out = await runAs({ userId: ctx.userId, role }, () => tool.run(wsId, a, ctx));
    // Коли кабінетів кілька, КОЖНА відповідь називає бренд. Без цього людина не побачить, що
    // модель працює не в тому кабінеті, аж поки пост не вийде не там.
    const head = ctx.wsCount > 1 && !WS_TOOLS.includes(name) ? `[Кабінет: ${target?.title || ctx.wsTitle}]\n` : "";
    return { content: toContent(head, out) };
  } catch (e: any) {
    // Помилки інструмента повертаємо В РЕЗУЛЬТАТІ (isError), а не як помилку протоколу: так модель
    // бачить причину й може виправитись сама, а клієнт не рве зʼєднання.
    if (e instanceof ToolError) return { content: [{ type: "text", text: e.message }], isError: true };
    await logEvent("error", "mcp", `${name}: ${e?.message || e}`, null);
    return { content: [{ type: "text", text: `Не вийшло: ${e?.message || "невідома помилка"}` }], isError: true };
  }
}

// Одне повідомлення JSON-RPC → одна відповідь (або null для нотифікацій, на які відповідати не можна).
export async function handleRpc(ctx: McpCtx, msg: any): Promise<any | null> {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string")
    return rpcError(msg?.id ?? null, -32600, "Invalid Request");
  const id: RpcId = msg.id === undefined ? null : msg.id;
  const isNotification = msg.id === undefined;

  switch (msg.method) {
    case "initialize":
      return rpcResult(id, {
        protocolVersion: negotiateVersion(msg.params?.protocolVersion),
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: SERVER_INSTRUCTIONS,
      });
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, { tools: toolSpecs() });
    case "tools/call": {
      const name = String(msg.params?.name || "");
      touchUsed(ctx);
      return rpcResult(id, await callTool(ctx, name, msg.params?.arguments || {}));
    }
    // Ресурсів і промтів ми не оголошуємо, але деякі клієнти все одно їх питають - порожній
    // список дешевший за помилку в їхньому інтерфейсі.
    case "resources/list": return rpcResult(id, { resources: [] });
    case "resources/templates/list": return rpcResult(id, { resourceTemplates: [] });
    case "prompts/list": return rpcResult(id, { prompts: [] });
    default:
      if (isNotification || msg.method.startsWith("notifications/")) return null;  // нотифікації відповіді не мають
      return rpcError(id, -32601, `Method not found: ${msg.method}`);
  }
}

// Тіло запиту (одне повідомлення або батч 2025-03-26) → тіло відповіді; null = відповідати нічим (202).
export async function handleBody(ctx: McpCtx, body: any): Promise<any | null> {
  if (Array.isArray(body)) {
    const out = [];
    for (const m of body) { const r = await handleRpc(ctx, m); if (r) out.push(r); }
    return out.length ? out : null;
  }
  return handleRpc(ctx, body);
}
