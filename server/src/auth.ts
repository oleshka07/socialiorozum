import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { q, one } from "./db.js";
import { DEFAULT_SETTINGS, DEFAULT_RUBRICS, NEW_WORKSPACE_SETTINGS } from "./defaults.js";
import { addMember } from "./workspaces.js";

const SESSION_DAYS = 30;
const VERIFY_HOURS = 24;
const RESET_HOURS = 2;

// ---- паролі: scrypt (вбудований у Node, без зовнішніх залежностей) ----
export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}
export function verifyPassword(pw: string, stored: string): boolean {
  const parts = (stored || "").split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const salt = Buffer.from(parts[1], "hex");
  const expected = Buffer.from(parts[2], "hex");
  const actual = scryptSync(pw, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export const newToken = () => randomBytes(32).toString("hex");

// ---- workspace із дефолтними блоками (на кожного юзера свій) ----
// засів дефолтних блоків і рубрик у workspace (новий або скинутий «з чистого листа»)
export async function seedWorkspaceDefaults(wsId: string): Promise<void> {
  for (const [key, content] of Object.entries({ ...DEFAULT_SETTINGS, ...NEW_WORKSPACE_SETTINGS })) {
    await q(
      `insert into settings_block(workspace_id, key, content) values($1,$2,$3)
       on conflict (workspace_id,key) do nothing`,
      [wsId, key, content]
    );
  }
  for (let i = 0; i < DEFAULT_RUBRICS.length; i++) {
    const r = DEFAULT_RUBRICS[i];
    await q(`insert into rubric(workspace_id,name,emoji,description,share,idx) values($1,$2,$3,$4,$5,$6)`,
      [wsId, r.name, r.emoji, r.description, r.share, i]);
  }
}

export async function createWorkspaceWithDefaults(name: string): Promise<string> {
  const ws = await one<{ id: string }>(`insert into workspace(name) values($1) returning id`, [name]);
  await seedWorkspaceDefaults(ws!.id);
  return ws!.id;
}

// role - роль у АКТИВНОМУ кабінеті (roles.ts); домашній кабінет - завжди власник
export type User = { id: string; email: string; email_verified: boolean; workspace_id: string; home_workspace_id: string; role?: string };

export async function createUser(email: string, password: string): Promise<User> {
  const wsId = await createWorkspaceWithDefaults("user:" + email.toLowerCase());
  const u = await one<User>(
    `insert into app_user(email, password_hash, workspace_id) values($1,$2,$3)
     returning id, email, email_verified, workspace_id, workspace_id as home_workspace_id`,
    [email.toLowerCase(), hashPassword(password), wsId]
  );
  await addMember(wsId, u!.id, "owner");
  return u!;
}
export async function findOrCreateGoogleUser(email: string, googleId: string): Promise<User> {
  const e = email.toLowerCase();
  const existing = await one<User>(
    `select id, email, email_verified, workspace_id, workspace_id as home_workspace_id from app_user where email=$1`, [e]);
  if (existing) {
    // Пошту ще ніхто не підтвердив - отже, і пароль міг поставити не її власник. Google щойно довів, чия
    // скринька, тож усе, що було до цього (пароль, сесії, листи з посиланнями), перестає діяти.
    if (!existing.email_verified) {
      await q(`update app_user set password_hash=null where id=$1 and email_verified=false`, [existing.id]);
      await deleteUserSessions(existing.id);
      await q(`update email_token set used=true where user_id=$1 and used=false`, [existing.id]);
    }
    // вхід через Google теж скасовує заплановане видалення
    await q(`update app_user set email_verified=true, google_id=coalesce(google_id,$2), deleted_at=null where id=$1`, [existing.id, googleId]);
    return { ...existing, email_verified: true };
  }
  const wsId = await createWorkspaceWithDefaults("user:" + e);
  const u = await one<User>(
    `insert into app_user(email, password_hash, email_verified, workspace_id, google_id)
     values($1, null, true, $2, $3) returning id, email, email_verified, workspace_id, workspace_id as home_workspace_id`,
    [e, wsId, googleId]
  );
  await addMember(wsId, u!.id, "owner");
  return u!;
}

export const userByEmail = (email: string) =>
  one<User & { password_hash: string; deleted_at: string | null }>(
    `select id, email, email_verified, workspace_id, workspace_id as home_workspace_id, password_hash, deleted_at from app_user where email=$1`,
    [email.toLowerCase()]
  );
export const setPassword = (userId: string, password: string) =>
  q(`update app_user set password_hash=$2 where id=$1`, [userId, hashPassword(password)]);
export const markVerified = (userId: string) =>
  q(`update app_user set email_verified=true where id=$1`, [userId]);

// ---- сесії (cookie -> token у БД) ----
/** activeWs - у який бренд одразу (людина прийшла за запрошенням у чужий бренд). */
export async function createSession(userId: string, activeWs?: string | null): Promise<string> {
  const token = newToken();
  await q(
    `insert into user_session(token, user_id, expires_at, active_workspace_id) values($1,$2, now() + ($3 || ' days')::interval, $4)`,
    [token, userId, String(SESSION_DAYS), activeWs || null]
  );
  return token;
}
export async function userBySession(token: string | undefined): Promise<User | null> {
  if (!token) return null;
  return one<User>(
    `select u.id, u.email, u.email_verified,
            coalesce(m.workspace_id, u.workspace_id) as workspace_id,
            u.workspace_id as home_workspace_id,
            -- роль у тому кабінеті, де людина зараз (👥 roles.ts): домашній - її власний
            coalesce(m.role, hm.role, 'owner') as role
     from user_session s
     join app_user u on u.id = s.user_id
     -- членство перевіряється ТУТ, у тому ж запиті: якщо доступ відкликали, join не зматчиться
     -- і людина мовчки повертається у свій домашній кабінет замість того, щоб далі бачити чужий
     left join workspace_member m on m.workspace_id = s.active_workspace_id and m.user_id = u.id
     left join workspace_member hm on hm.workspace_id = u.workspace_id and hm.user_id = u.id
     where s.token=$1 and s.expires_at > now() and u.deleted_at is null`,
    [token]
  );
}
export const deleteSession = (token: string) => q(`delete from user_session where token=$1`, [token]);
/** Вийти на всіх пристроях; keep - сесія, що лишається (та, з якої людина змінила пароль). */
export const deleteUserSessions = (userId: string, keep?: string) =>
  q(`delete from user_session where user_id=$1 and token <> $2`, [userId, keep || ""]);

// ---- lifecycle акаунта ----
// Оновлює last_active не частіше ніж раз/год (дешево) і скидає прапор «попереджено про неактивність».
export const touchActive = (userId: string) =>
  q(`update app_user set last_active_at=now(), inactivity_warned_at=null
     where id=$1 and (last_active_at is null or last_active_at < now() - interval '1 hour')`, [userId]);
// Бот і Mini App діють від імені КАБІНЕТУ (людина там - Telegram id, не акаунт), тож активністю
// вважаємо всіх, хто має доступ до цього кабінету. Не частіше разу на годину на кабінет.
const wsTouched = new Map<string, number>();
export function touchWorkspaceActive(workspaceId: string): void {
  const now = Date.now();
  if (now - (wsTouched.get(workspaceId) || 0) < 3600_000) return;
  wsTouched.set(workspaceId, now);
  q(`update app_user u set last_active_at=now(), inactivity_warned_at=null
       from workspace_member m where m.workspace_id=$1 and m.user_id=u.id
        and (u.last_active_at is null or u.last_active_at < now() - interval '1 hour')`, [workspaceId]).catch(() => {});
}
export async function softDeleteAccount(userId: string): Promise<void> {
  await q(`update app_user set deleted_at=now() where id=$1`, [userId]);
  await q(`delete from user_session where user_id=$1`, [userId]); // вилогінити з усіх пристроїв
}
export const restoreAccount = (userId: string) => q(`update app_user set deleted_at=null where id=$1`, [userId]);

// ---- зміна пошти: нова адреса діє лише після листа НА НЕЇ (права адміністратора сервісу - за поштою) ----
export async function createEmailChange(userId: string, newEmail: string): Promise<string> {
  await q(`update email_token set used=true where user_id=$1 and kind='email' and used=false`, [userId]); // діє лише останній лист
  const token = newToken();
  await q(`insert into email_token(token, user_id, kind, new_email, expires_at) values($1,$2,'email',$3, now() + ($4 || ' hours')::interval)`,
    [token, userId, newEmail.toLowerCase(), String(VERIFY_HOURS)]);
  return token;
}
/** Підтвердження з листа. null - посилання недійсне; taken - адресу встигли зайняти. */
export async function confirmEmailChange(token: string): Promise<{ userId: string; oldEmail: string; newEmail: string } | "taken" | null> {
  const row = await one<{ user_id: string; new_email: string | null }>(
    `update email_token set used=true where token=$1 and kind='email' and used=false and expires_at > now() returning user_id, new_email`, [token]);
  if (!row?.new_email) return null;
  const old = await one<{ email: string }>(`select email from app_user where id=$1 and deleted_at is null`, [row.user_id]);
  if (!old) return null;
  try { await q(`update app_user set email=$2, email_verified=true where id=$1`, [row.user_id, row.new_email]); }
  catch (e: any) { if (e?.code === "23505") return "taken"; throw e; }
  // посилання, що лежать у старій скриньці (скидання пароля), більше не діють
  await q(`update email_token set used=true where user_id=$1 and used=false`, [row.user_id]);
  return { userId: row.user_id, oldEmail: old.email, newEmail: row.new_email };
}

// ---- одноразові токени для пошти ----
export async function createEmailToken(userId: string, kind: "verify" | "reset"): Promise<string> {
  const token = newToken();
  const hours = kind === "verify" ? VERIFY_HOURS : RESET_HOURS;
  await q(
    `insert into email_token(token, user_id, kind, expires_at) values($1,$2,$3, now() + ($4 || ' hours')::interval)`,
    [token, userId, kind, String(hours)]
  );
  return token;
}
export async function consumeEmailToken(token: string, kind: "verify" | "reset"): Promise<string | null> {
  const row = await one<{ user_id: string }>(
    `update email_token set used=true
     where token=$1 and kind=$2 and used=false and expires_at > now()
     returning user_id`,
    [token, kind]
  );
  return row?.user_id ?? null;
}
