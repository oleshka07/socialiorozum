-- KontentGrov — схема БД (v1 + v2, готова до v3)
create extension if not exists "pgcrypto";
-- представлення перестворюється наприкінці файлу: прибираємо його ДО змін таблиць, на які воно спирається
drop view if exists post_published;

create table if not exists workspace (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique default 'default',
  created_at  timestamptz not null default now()
);

-- акаунти коучів (multi-tenant): кожен юзер має власний workspace
create table if not exists app_user (
  id             uuid primary key default gen_random_uuid(),
  email          text not null unique,
  password_hash  text not null,
  email_verified boolean not null default false,
  workspace_id   uuid not null references workspace(id) on delete cascade,
  created_at     timestamptz not null default now()
);

-- сесії (cookie -> token у БД, відкликається)
create table if not exists user_session (
  token       text primary key,
  user_id     uuid not null references app_user(id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);

-- токени для верифікації пошти / скидання пароля
create table if not exists email_token (
  token       text primary key,
  user_id     uuid not null references app_user(id) on delete cascade,
  kind        text not null,                 -- verify|reset|email
  expires_at  timestamptz not null,
  used        boolean not null default false,
  created_at  timestamptz not null default now()
);

-- редаговані глобальні блоки: marketing_context | tone_of_voice | deai_rules | content_strategy
create table if not exists settings_block (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id) on delete cascade,
  key          text not null,
  content      text not null default '',
  updated_at   timestamptz not null default now(),
  unique (workspace_id, key)
);

-- версіоновані промпти кроків
create table if not exists prompt_template (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id) on delete cascade,
  step_key     text not null,                 -- extract_ideas|drafts|tone|format|deai|strategy
  scope        text not null default 'step',  -- step|global
  model        text not null default 'openai/gpt-4o-mini',
  content      text not null,
  version      int  not null default 1,
  is_active    boolean not null default true,
  updated_at   timestamptz not null default now()
);

-- джерело: транскрипт (origin готовий до v3 API-інжесту)
create table if not exists source (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id) on delete cascade,
  origin       text not null default 'manual', -- manual|upload|api
  title        text,
  transcript   text not null,
  created_at   timestamptz not null default now()
);

create table if not exists pipeline_run (
  id          uuid primary key default gen_random_uuid(),
  source_id   uuid not null references source(id) on delete cascade,
  status      text not null default 'created',
  created_at  timestamptz not null default now()
);

-- результат кроку + основа каскадної перегенерації
create table if not exists step_run (
  id             uuid primary key default gen_random_uuid(),
  run_id         uuid not null references pipeline_run(id) on delete cascade,
  step_key       text not null,
  model          text,
  prompt_version int,
  input_hash     text,
  status         text not null default 'idle', -- idle|fresh|stale|running|error
  output         jsonb,
  error          text,
  updated_at     timestamptz not null default now(),
  unique (run_id, step_key)
);

create table if not exists idea (
  id        uuid primary key default gen_random_uuid(),
  run_id    uuid not null references pipeline_run(id) on delete cascade,
  idx       int,
  idea      text,
  angle     text,
  selected  boolean not null default true
);

-- пост на будь-якій стадії; channel_type готовий до мульти-каналу (v2+)
create table if not exists post (
  id           uuid primary key default gen_random_uuid(),
  run_id       uuid not null references pipeline_run(id) on delete cascade,
  idea_id      uuid references idea(id) on delete set null,
  stage        text not null,                 -- draft|toned|formatted|final
  channel_type text not null default 'telegram',
  content      text not null,
  created_at   timestamptz not null default now()
);

create table if not exists content_plan (
  id          uuid primary key default gen_random_uuid(),
  run_id      uuid not null references pipeline_run(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table if not exists plan_item (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references content_plan(id) on delete cascade,
  post_id     uuid references post(id) on delete set null,
  title       text,
  type        text,
  day_offset  int
);

-- розклад публікацій; status готовий до автопостингу (v3)
create table if not exists schedule_slot (
  id            uuid primary key default gen_random_uuid(),
  plan_item_id  uuid not null references plan_item(id) on delete cascade,
  channel_type  text not null default 'telegram',
  scheduled_at  timestamptz,
  status        text not null default 'planned' -- planned|posting|posted|failed
);

-- інтеграція Telegram (per-workspace; bot token лише на сервері, не в git)
create table if not exists telegram_config (
  workspace_id    uuid primary key references workspace(id) on delete cascade,
  bot_token       text,
  channel_chat_id text,
  channel_title   text,
  group_chat_id   text,
  group_title     text,
  updated_at      timestamptz not null default now()
);

-- лог публікацій у Telegram (основа для автопостингу)
create table if not exists telegram_publish (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid references post(id) on delete cascade,
  target      text not null,             -- channel|group
  chat_id     text,
  message_id  bigint,
  status      text not null,             -- sent|error
  error       text,
  created_at  timestamptz not null default now()
);

-- журнал подій/помилок (діагностика проблем розробки і юзерів)
create table if not exists app_log (
  id          uuid primary key default gen_random_uuid(),
  level       text not null,             -- info|warn|error
  scope       text,                      -- register|email|auth|pipeline|telegram|...
  message     text not null,
  meta        jsonb,
  user_id     uuid,
  created_at  timestamptz not null default now()
);

-- ідемпотентні міграції для Google-логіну (password_hash нульовий для google-юзерів)
alter table app_user alter column password_hash drop not null;
alter table app_user add column if not exists google_id text;
alter table email_token add column if not exists new_email text;   -- kind='email': адреса, яку підтверджує лист

create index if not exists idx_run_source on pipeline_run(source_id);
create index if not exists idx_tgpub_post on telegram_publish(post_id);
create index if not exists idx_applog_created on app_log(created_at desc);

-- статус рев'ю поста (банк публікацій): null | approved | needs_work | archived
alter table post add column if not exists review text;

-- облік токенів/вартості LLM (для лічильника в Аналітиці)
create table if not exists llm_usage (
  id                uuid primary key default gen_random_uuid(),
  workspace_id      uuid references workspace(id) on delete cascade,
  step              text,
  model             text,
  prompt_tokens     int default 0,
  completion_tokens int default 0,
  cost              numeric default 0,
  created_at        timestamptz not null default now()
);
create index if not exists idx_llmusage_ws on llm_usage(workspace_id, created_at desc);

-- планування по постах напряму (банк публікацій -> календар)
alter table schedule_slot add column if not exists post_id uuid references post(id) on delete cascade;
alter table schedule_slot alter column plan_item_id drop not null;
create index if not exists idx_slot_post on schedule_slot(post_id);

-- рубрики (контент-мікс) на workspace
create table if not exists rubric (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id) on delete cascade,
  name         text not null,
  emoji        text,
  description  text,
  share        int not null default 0,
  idx          int not null default 0
);
create index if not exists idx_rubric_ws on rubric(workspace_id);

-- засіяти дефолтні рубрики для workspace, де їх ще немає
insert into rubric(workspace_id,name,emoji,description,share,idx)
select w.id, d.name, d.emoji, d.descr, d.share, d.idx
from workspace w
cross join (values
  ('Освітнє','📚','Гайди, поради, туторіали, галузеві знання',35,0),
  ('Промо','🛍️','Запуски продуктів, пропозиції, послуги, заклики до дії',20,1),
  ('Розважальне','🎭','Меми, життєвий контент, тренди, гумор',15,2),
  ('Спільнота','🤝','Історії користувачів, Q&A, опитування, пости для залучення',20,3),
  ('За лаштунками','🏢','Команда, процеси, культура, будні компанії',10,4)
) as d(name,emoji,descr,share,idx)
where not exists (select 1 from rubric r where r.workspace_id = w.id);

-- інтеграція транскрибації (Fireflies) на workspace; ключ лише на сервері
create table if not exists transcription_config (
  workspace_id uuid primary key references workspace(id) on delete cascade,
  provider     text not null default 'fireflies',
  api_key      text,
  updated_at   timestamptz not null default now()
);
-- авто-імпорт через вебхук Fireflies (per-workspace токен у URL + секрет для HMAC + авто-прогін)
alter table transcription_config add column if not exists webhook_token  text;
alter table transcription_config add column if not exists webhook_secret text;
alter table transcription_config add column if not exists auto_run       boolean not null default false;
create unique index if not exists idx_transcfg_webhook on transcription_config(webhook_token);
-- дедуплікація автоімпорту зустрічей (Fireflies meetingId)
alter table source add column if not exists external_id text;
create index if not exists idx_source_extid on source(workspace_id, external_id);

-- інтеграція Threads (Meta): окремий OAuth-токен на workspace (лише на сервері)
create table if not exists threads_config (
  workspace_id     uuid primary key references workspace(id) on delete cascade,
  threads_user_id  text,
  username         text,
  access_token     text,
  token_expires_at timestamptz,
  updated_at       timestamptz not null default now()
);

-- лог публікацій у Threads (+ media_id для інсайтів)
create table if not exists threads_publish (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid references post(id) on delete cascade,
  media_id    text,
  status      text not null,             -- sent|error
  error       text,
  created_at  timestamptz not null default now()
);
create index if not exists idx_thpub_post on threads_publish(post_id);

-- 🧵 відкладені відповіді у ВЛАСНУ гілку Threads (CTA-гілка: лінк/кодове слово доклеюється,
-- коли пост уже розганяється - практика «спершу охоплення, потім перелив»)
create table if not exists threads_reply_job (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspace(id) on delete cascade,
  post_id       uuid references post(id) on delete cascade,
  root_media_id text not null,
  reply_text    text not null,
  due_at        timestamptz not null,
  status        text not null default 'pending',   -- pending|sent|error
  error         text,
  created_at    timestamptz not null default now()
);
create index if not exists idx_threply_due on threads_reply_job(status, due_at);

-- інтеграція Meta (Facebook + Instagram): FB-постинг + аналітика (токени лише на сервері)
create table if not exists meta_config (
  workspace_id     uuid primary key references workspace(id) on delete cascade,
  user_token       text,
  page_id          text,
  page_name        text,
  page_token       text,
  ig_user_id       text,
  ig_username      text,
  token_expires_at timestamptz,
  updated_at       timestamptz not null default now()
);

create table if not exists meta_publish (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid references post(id) on delete cascade,
  channel     text not null,             -- facebook
  external_id text,                      -- id поста у FB
  status      text not null,             -- sent|error
  error       text,
  created_at  timestamptz not null default now()
);
create index if not exists idx_metapub_post on meta_publish(post_id);

-- збережені контент-джерела (RSS) на workspace; фоновий поллер тягне нові статті
create table if not exists content_source (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references workspace(id) on delete cascade,
  kind           text not null default 'rss',
  url            text not null,
  title          text,
  active         boolean not null default true,
  auto_run       boolean not null default false,
  last_pulled_at timestamptz,
  last_error     text,
  created_at     timestamptz not null default now()
);
create index if not exists idx_contentsource_ws on content_source(workspace_id);

-- медіа-бібліотека (фото/відео) на workspace; файли на диску (volume), тут — метадані
create table if not exists media_asset (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspace(id) on delete cascade,
  kind          text not null default 'image',   -- image|video
  mime          text,
  original_name text,
  filename      text not null,                    -- uuid.ext на диску
  size          int,
  source        text not null default 'upload',   -- upload|gdrive
  external_id   text,                             -- gdrive file id (дедуп)
  created_at    timestamptz not null default now()
);
create index if not exists idx_media_ws on media_asset(workspace_id, created_at desc);
-- 🎬 відео: тривалість (с) і розмір кадру так, як воно показується (поворот телефона враховано) -
-- для перевірки лімітів мереж (Reels, Threads, Telegram) і для прев'ю
alter table media_asset add column if not exists duration real;
alter table media_asset add column if not exists width int;
alter table media_asset add column if not exists height int;
-- 📸 опис фото для незрячих і пошуку (alt-текст): Instagram (фото й кадри каруселі) і LinkedIn.
-- Живе на файлі: те саме фото в іншому пості описується так само.
alter table media_asset add column if not exists alt_text text;
-- 🖼 обкладинка Reels (кадр змонтованого відео з гачком, або обраний людиною кадр/фото): cover_url для Instagram
alter table post add column if not exists reel_cover uuid references media_asset(id) on delete set null;
alter table post add column if not exists media_id uuid references media_asset(id) on delete set null;
alter table post add column if not exists channels jsonb;   -- {telegram:{on,text}, instagram:{...}, ...} для композера
alter table post add column if not exists rubric text;      -- тег-рубрика (штампується при генерації; фільтри Студії/календаря)
alter table source add column if not exists archived boolean not null default false;  -- «Прибрати» зі стрічки матеріалів

-- Скелет контент-плану (workspace-scoped, НЕ на прогін): слоти-очікування, що відстежують заповнення.
-- Статуси: empty → matched (є матеріал) → drafted (пост створено) → approved → scheduled → published
create table if not exists plan_slot (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references workspace(id) on delete cascade,
  slot_date        date not null,
  channel          text not null default 'telegram',
  rubric           text,
  theme            text not null,
  hook             text,
  cta              text,
  status           text not null default 'empty',
  match_source_id  uuid references source(id) on delete set null,
  match_note       text,
  post_id          uuid references post(id) on delete set null,
  created_at       timestamptz not null default now()
);
create index if not exists idx_plan_slot_ws on plan_slot(workspace_id, slot_date);

-- Google Drive: OAuth-підключення (drive.readonly) на workspace
create table if not exists gdrive_config (
  workspace_id     uuid primary key references workspace(id) on delete cascade,
  access_token     text,
  refresh_token    text,
  token_expires_at timestamptz,
  email            text,
  updated_at       timestamptz not null default now()
);
-- папки Google Drive для синхронізації фото
create table if not exists gdrive_folder (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references workspace(id) on delete cascade,
  folder_id      text not null,
  name           text,
  active         boolean not null default true,
  last_pulled_at timestamptz,
  last_error     text,
  created_at     timestamptz not null default now()
);
create index if not exists idx_gdrivefolder_ws on gdrive_folder(workspace_id);

-- згенерована стратегія (L2): JSON-артефакт на workspace
create table if not exists strategy (
  workspace_id uuid primary key references workspace(id) on delete cascade,
  data         jsonb not null default '{}',
  status       text not null default 'draft',   -- draft|applied
  updated_at   timestamptz not null default now()
);
create index if not exists idx_steprun_run on step_run(run_id);
create index if not exists idx_post_run on post(run_id);
create index if not exists idx_idea_run on idea(run_id);

-- lifecycle акаунтів: активність, soft-delete (grace 14 днів), попередження/чистка за неактивність
alter table app_user add column if not exists last_active_at       timestamptz;
alter table app_user add column if not exists deleted_at           timestamptz;   -- soft-delete; воркер стирає остаточно після grace
alter table app_user add column if not exists inactivity_warned_at timestamptz;   -- лист про неактивність надіслано
alter table app_user add column if not exists data_purged_at       timestamptz;   -- медіа/прогони почищено за неактивність
create index if not exists idx_user_lastactive on app_user(last_active_at);
create index if not exists idx_user_deleted on app_user(deleted_at) where deleted_at is not null;

-- підсумок останньої спроби автопостингу слота (для статусу в календарі: ✓ мережі / ⚠ помилки)
alter table schedule_slot add column if not exists result text;

-- промт для генерації зображення поста (його повертає Lite-генерація разом із текстом)
alter table post add column if not exists image_prompt text;
-- редактор зображення: базова картинка без тексту (для дешевого перенакладання) + поточний заголовок
alter table post add column if not exists image_base text;
alter table post add column if not exists headline text;
-- зібраний відео-рілс (mp4 у MEDIA_DIR) - щоб результат не губився після збірки
alter table post add column if not exists reel_video text;
-- лічильник підряд невдалих спроб фіда - для експоненційного бекофу поллера (0 = здоровий)
alter table content_source add column if not exists error_count int not null default 0;
-- з якої стрічки прийшов матеріал (фільтр «ця інста / ця тема новин / той телеграм» у Матеріалах)
alter table source add column if not exists feed_id uuid references content_source(id) on delete set null;
-- AI-оцінка цікавості матеріалу для аудиторії бренду (1-10, безкоштовний Gemini) + пояснення
alter table source add column if not exists ai_score int;
alter table source add column if not exists ai_score_why text;
-- формат контент-одиниці: 'post' (текстовий) чи 'reel' (сценарій/відео) - фундамент рілс-треку (IG/FB/TikTok/YT)
alter table post add column if not exists format text not null default 'post';
alter table post add column if not exists intent text; -- намір поста: awareness (знайомство) / nurture (прогрів) / sale (продаж) - керує CTA-політикою

-- LinkedIn-автопостинг (5-та мережа, шаблон Threads): підключення профілю + журнал публікацій
create table if not exists linkedin_config (
  workspace_id     uuid primary key references workspace(id) on delete cascade,
  member_urn       text not null,            -- urn:li:person:… (пізніше: urn:li:organization:… для сторінок)
  display_name     text,
  access_token     text not null,            -- живе 60 днів; програмного рефрешу на базовому доступі нема → індикатор перепідключення
  token_expires_at timestamptz,
  updated_at       timestamptz not null default now()
);
create table if not exists linkedin_publish (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references post(id) on delete cascade,
  external_id text,                           -- URN опублікованого поста (x-restli-id)
  status      text not null default 'sent',
  error       text,
  created_at  timestamptz not null default now()
);
create index if not exists idx_lipub_post on linkedin_publish(post_id);

-- YouTube Shorts (рілси): Google OAuth (scope youtube.upload) + журнал завантажень
create table if not exists youtube_config (
  workspace_id     uuid primary key references workspace(id) on delete cascade,
  channel_title    text,
  access_token     text not null,
  refresh_token    text,                       -- offline-доступ: оновлюємо access_token самі
  token_expires_at timestamptz,
  updated_at       timestamptz not null default now()
);
create table if not exists youtube_publish (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references post(id) on delete cascade,
  external_id text,                            -- videoId на YouTube
  status      text not null default 'sent',
  error       text,
  created_at  timestamptz not null default now()
);
create index if not exists idx_ytpub_post on youtube_publish(post_id);

-- TikTok (рілси): Content Posting API; до аудиту застосунку відео їде в «чернетки» юзера (inbox upload)
create table if not exists tiktok_config (
  workspace_id     uuid primary key references workspace(id) on delete cascade,
  open_id          text not null,
  display_name     text,
  access_token     text not null,
  refresh_token    text,
  token_expires_at timestamptz,
  updated_at       timestamptz not null default now()
);
create table if not exists tiktok_publish (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references post(id) on delete cascade,
  external_id text,                            -- publish_id джоби TikTok
  status      text not null default 'sent',
  error       text,
  created_at  timestamptz not null default now()
);
create index if not exists idx_ttpub_post on tiktok_publish(post_id);

-- Ритм каналів: слот розкладу може цілити ПІДМНОЖИНУ мереж поста (null = усі ввімкнені, як раніше).
-- Один пост їде в різні мережі в різний час за їхніми ритмами; дедуп «раз на мережу» вже захищає від дублів.
alter table schedule_slot add column if not exists channels jsonb;

-- Метрики опублікованих постів (останній знімок по мережі) - фундамент бенчмарків «×N до власної норми»:
-- медіана переглядів за 75-90 днів = норма мережі, кожен пост звітується множником до неї.
create table if not exists post_metric (
  post_id    uuid not null references post(id) on delete cascade,
  network    text not null,                  -- threads / facebook / instagram
  views      int  not null default 0,        -- перегляди/охоплення (по мережі: views | post_impressions | reach)
  likes      int  not null default 0,
  fetched_at timestamptz not null default now(),
  primary key (post_id, network)
);

-- 🧵 повні метрики Threads-постів для розширеної аналітики (для FB/IG лишаються 0)
-- ⚠️ ЦІ ALTER МУСЯТЬ СТОЯТИ ПІСЛЯ create table вище. Вони лежали ВИЩЕ за нього, і на будь-якій БД,
-- де post_metric уже існував (бета, дев), усе проходило - а на БД без цієї таблиці міграція падала
-- `relation "post_metric" does not exist`, застосунок не стартував і прод ліг. Саме так це й сталось
-- 30.07: прод не деплоївся з 09.07, тому таблиці там ще не було, і помилку не було де побачити раніше.
alter table post_metric add column if not exists replies int not null default 0;
alter table post_metric add column if not exists reposts int not null default 0;
alter table post_metric add column if not exists quotes  int not null default 0;

-- підключення каналу до СПІЛЬНОГО Telegram-бота: код deep-link -> воркспейс, + хто почав діалог
create table if not exists tg_connect (
  code         text primary key,
  workspace_id uuid not null references workspace(id) on delete cascade,
  tg_user_id   bigint,
  created_at   timestamptz not null default now()
);
create index if not exists idx_tgconnect_user on tg_connect(tg_user_id);

-- Банк ідей: постійні (workspace-scoped) концепти постів, окремо від run-bound `idea`.
-- Наповнюється вручну / ботом (origin='bot') / AI; «→ пост» ставить status='used'.
create table if not exists idea_bank (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id) on delete cascade,
  text         text not null,
  angle        text,
  rubric       text,
  origin       text not null default 'manual', -- manual|ai|bot|plan|material|chat (з власних повідомлень у Telegram)
  status       text not null default 'new',    -- new|used|archived
  used_post_id uuid references post(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists idx_idea_bank_ws_status on idea_bank(workspace_id, status);

-- Telegram DM-асистент: хто власник якого воркспейсу (для проактивних DM + атрибуції захоплених ідей)
create table if not exists tg_owner (
  tg_user_id   bigint primary key,
  workspace_id uuid not null references workspace(id) on delete cascade,
  chat_id      text,
  created_at   timestamptz not null default now()
);
create index if not exists idx_tg_owner_ws on tg_owner(workspace_id);

-- «один живий меседж на категорію»: тримаємо message_id останнього повідомлення категорії, щоб гасити старе
create table if not exists tg_message (
  workspace_id uuid not null references workspace(id) on delete cascade,
  category     text not null,
  chat_id      text not null,
  message_id   bigint not null,
  updated_at   timestamptz not null default now(),
  primary key (workspace_id, category)
);
-- який бот надіслав повідомлення: після зміни спільного бота номер повідомлення з одного чату в
-- іншому означає ЧУЖЕ повідомлення (id у кожної розмови з ботом свої), тож гасимо лише тим самим ботом
alter table tg_message add column if not exists bot_id text;

-- 🦉 Помічник-провідник (сова Rozum): лог показаних порад/дій - для навчання й персоналізації
create table if not exists guide_log (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid references workspace(id) on delete cascade,
  tip          text not null,
  event        text not null,          -- shown|clicked|dismissed|snoozed|off
  created_at   timestamptz not null default now()
);
create index if not exists idx_guidelog_ws on guide_log(workspace_id, created_at desc);

-- «Ворота якості» (settings_block.qa_gates {director,aiaudit,storytelling}): опційний авто-прогін
-- Директора/AI-слідів/Сторителлінга одразу після генерації. Компактний підсумок, лише для бейджа
-- в Студії - повну деталь юзер бачить, клікнувши на бейдж (той самий live-виклик, що й раніше).
alter table post add column if not exists qa jsonb;

-- 🔒 Технічний аудит, Рівень 1 (надійність публікації).
-- ① unique-індекси на *_publish: захист від подвійної публікації НА РІВНІ БД (раніше дедуп був лише
-- SELECT-потім-INSERT у коді - гонка при подвійному кліку чи збігу ручної публікації з автопостом
-- могла все одно проскочити). publisher.ts тепер РЕЗЕРВУЄ рядок (INSERT...ON CONFLICT DO NOTHING)
-- ПЕРЕД зовнішнім викликом мережі, а не пише його вже ПІСЛЯ успіху. Дедуп-DELETE перед створенням
-- індексу самолікує старі дублі, якщо такі лишились із задокументованих багів double-post (безпечно
-- повторювати на кожному деплої - після першого разу дублів уже нема, запит просто нічого не знайде).
delete from telegram_publish where id in (
  select id from (select id, row_number() over (partition by post_id, target order by created_at, id) rn from telegram_publish) t where rn > 1
);
create unique index if not exists uq_tgpub_post_target on telegram_publish(post_id, target);
-- Threads і Meta: «раз на мережу» став «раз на акаунт мережі» (кілька Сторінок чи профілів одним
-- постом) - дедуп і унікальні індекси для них нижче, після колонки account_id. Колишні «раз на пост»
-- тут не створюємо й не чистимо: вони стерли б законну другу публікацію того ж поста в інший акаунт.
delete from linkedin_publish where id in (
  select id from (select id, row_number() over (partition by post_id order by created_at, id) rn from linkedin_publish) t where rn > 1
);
create unique index if not exists uq_lipub_post on linkedin_publish(post_id);
-- ② `updated_at` на schedule_slot - без нього неможливо відрізнити слот, що ЗАВИС у 'posting'
-- (процес упав посеред публікації - деплой, OOM) від того, що просто зараз публікується; такий
-- слот раніше випадав із автопосту І з /api/schedule/auto НАЗАВЖДИ без жодної помилки в UI.
alter table schedule_slot add column if not exists updated_at timestamptz not null default now();

-- 🎨 ФОРМАТ як повноцінний вимір плану (post|carousel|reel|story).
-- Формат ортогональний рубриці: рубрика = ПРО ЩО, формат = ЯК УПАКОВАНО, канал = КУДИ. Так це
-- влаштовано в усіх професійних контент-календарях (в Airtable це поле `Content Type`, у шаблоні
-- Later - окремі колонки `content type` і `content pillars`). До цього формат жив лише на пості
-- ('post'|'reel'), а план узагалі не міг сказати «цей слот - карусель».
alter table plan_slot add column if not exists format text not null default 'post';

-- 🔗 ПОСИЛАННЯ НА ОПУБЛІКОВАНИЙ ПОСТ. Ідентифікатори ми зберігали й раніше (message_id, media_id,
-- external_id), але людині вони ні про що не кажуть - щоб глянути «як воно там виглядає», доводилось
-- шукати пост у мережі руками. Тепер при відправці одразу зберігаємо готовий URL:
-- Telegram/Facebook/LinkedIn збираються з id детерміновано (без жодного запиту), Threads і Instagram
-- віддають `permalink` полем Graph API - там один дешевий додатковий виклик.
alter table telegram_publish add column if not exists permalink text;
alter table threads_publish  add column if not exists permalink text;
alter table meta_publish     add column if not exists permalink text;
alter table linkedin_publish add column if not exists permalink text;
-- @username каналу для гарного публічного лінка t.me/<name>/<id>; для приватних лишається
-- t.me/c/<internal>/<id> (працює для власника-адміна). Тягнеться раз через getChat і кешується.
alter table telegram_config add column if not exists channel_username text;

-- 🧠 ДИСТИЛЬОВАНИЙ АРТЕФАКТ ОПУБЛІКОВАНОГО ПОСТА (памʼять контенту).
-- Було: `recentContentDigest` на КОЖНІЙ генерації брав 15 останніх опублікованих постів і стискав
-- їх окремим LLM-викликом. Тобто (а) платили щоразу за одну й ту саму роботу, (б) памʼять обривалась
-- на 15 постах - усе, що старше, для моделі не існувало, і теми поверталися по колу.
-- Стало: пост дистилюється ОДИН раз при публікації в структурований артефакт, а генерація просто
-- читає збережене. Дешевше й ширше водночас.
-- workspace_id тут ЯВНО (хоч і виводиться через post→run→source): це сховище читається на кожній
-- генерації, і мультитенантна ізоляція має бути в ключі й в індексі, а не в пам'яті автора запиту.
create table if not exists post_digest (
  post_id uuid primary key references post(id) on delete cascade,
  workspace_id uuid not null references workspace(id) on delete cascade,
  hook text,      -- дослівне відкриття поста
  thesis text,    -- головна теза одним реченням
  facts text,     -- конкретні цифри/назви/приклади, вжиті в пості
  cta text,       -- заклик до дії
  topics text,    -- теми через кому (під майбутній пошук за змістом)
  created_at timestamptz not null default now()
);
create index if not exists idx_postdigest_ws on post_digest(workspace_id, created_at desc);

-- 🔑 КЛЮЧІ ПРОВАЙДЕРІВ, ЯКІ СТАВЛЯТЬСЯ З АДМІНКИ, А НЕ З .env.
-- Було: будь-який новий ключ = правка `.env` на сервері + `docker compose up --force-recreate`,
-- тобто SSH і деплой заради одного рядка. Через це «спробувати нового провайдера» коштувало
-- окремої сесії й фактично не робилось.
-- Стало: значення лежить тут, читається при старті й після кожного збереження, і НАКЛАДАЄТЬСЯ
-- ПОВЕРХ `.env` (порожньо в таблиці = працює те, що в `.env`, тобто нічого не ламається).
-- Таблиця НЕ привʼязана до воркспейсу свідомо: це інфраструктурні ключі оператора сервісу
-- (той самий рівень, що й `.env`), а не налаштування орендаря.
-- ⚠️ Значення НІКОЛИ не віддається клієнту й не пише́ться в лог - назовні йдуть лише останні
-- 4 символи для впізнавання.
create table if not exists app_secret (
  name text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- 📥 ВЛАСНИЙ ТРАНСКРИБАТОР (Vymova й будь-який самописний сервіс): окрема адреса вебхука,
-- незалежна від Fireflies. Свідомо ОКРЕМІ колонки, а не переклад `provider` на нове значення:
-- інакше воркспейс мусив би вибирати «або Fireflies, або свій», хоч вони не конфліктують.
-- `meeting_secret` необовʼязковий: специфікація Vymova не додає заголовків авторизації, тож
-- базовий захист - довгий токен в URL; секрет вмикає ще й підпис тіла (HMAC), коли відправник
-- уміє його надсилати.
alter table transcription_config add column if not exists meeting_token  text;
alter table transcription_config add column if not exists meeting_secret text;
alter table transcription_config add column if not exists meeting_auto   boolean not null default true;
create unique index if not exists idx_transcfg_meeting on transcription_config(meeting_token);

-- 🔄 ЗВІРКА З ХМАРОЮ ВЛАСНОГО ТРАНСКРИБАТОРА (pull поверх push).
-- Push дає швидкість, але залежить від того, чи ми були живі в ту мить; погодинна звірка забирає
-- все, що зʼявилось після останнього побаченого `id`. Дедуплікація по `meeting_id` робить
-- подвійне отримання безпечним, тож push і pull не конфліктують.
-- ⚠️ `meeting_pull_token` - секрет: назовні НІКОЛИ не віддається (лише «задано / не задано»).
alter table transcription_config add column if not exists meeting_pull_url   text;
alter table transcription_config add column if not exists meeting_pull_token text;
alter table transcription_config add column if not exists meeting_pull_after text not null default '0';
alter table transcription_config add column if not exists meeting_pull_at    timestamptz;

-- 💸 СТЕЛЯ ВИТРАТ НА AI: окремому кабінету адмін може задати свою (null = дефолт із .env,
-- SPEND_CAP_USD_DAY / SPEND_CAP_USD_MONTH; 0 = без обмеження). Свідомо НЕ в settings_block:
-- той пишеться самим користувачем через PUT /api/settings/:key, і кожен підняв би собі стелю сам.
alter table workspace add column if not exists spend_cap_day   numeric;
alter table workspace add column if not exists spend_cap_month numeric;

-- ⏳ ФОНОВІ ДЖОБИ - стан у БД, а не в памʼяті процесу (публікація, AI-дії, рілси).
-- Деплой посеред публікації раніше лишав клієнта з вічним «idle» без пояснення; тепер після старту
-- всі running стають idle з людською причиною, а завершені прибираються через добу (lifecycle).
-- (kind,key) - ключ дедупу: подвійний клік «Опублікувати» не запускає другу публікацію.
create table if not exists job (
  id           uuid primary key,
  workspace_id uuid references workspace(id) on delete cascade,
  kind         text not null,
  key          text,
  status       text not null default 'running',
  result       jsonb,
  error        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists idx_job_kind_key on job(kind, key, created_at desc);
create index if not exists idx_job_updated on job(updated_at);

-- ============================================================================
-- 🏢 МУЛЬТИ-ВОРКСПЕЙС: одна людина - кілька кабінетів (брендів).
-- До цього звʼязок був жорстко 1:1 (`app_user.workspace_id`), тож щоб вести другий бренд, треба
-- було заводити окремий акаунт і виходити-заходити. Тепер доступ описує ОКРЕМА таблиця, а
-- `app_user.workspace_id` лишається «домашнім» кабінетом (фолбек і місце, куди сідає новий юзер).
-- Ключове рішення: активний кабінет живе в СЕСІЇ, а не в юзері - тож resolve лишається одним
-- запитом у `userBySession`, і жоден із 174 роутів, що читають `req.user.workspace_id`, не змінюється.
-- ============================================================================
create table if not exists workspace_member (
  workspace_id uuid not null references workspace(id) on delete cascade,
  user_id      uuid not null references app_user(id) on delete cascade,
  role         text not null default 'member',      -- owner|member
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index if not exists idx_wsmember_user on workspace_member(user_id);
-- бекфіл: кожен наявний юзер - власник свого домашнього кабінету (ідемпотентно)
insert into workspace_member(workspace_id, user_id, role)
  select workspace_id, id, 'owner' from app_user on conflict do nothing;

-- людська назва кабінету: `workspace.name` технічний і унікальний («user:пошта»), показувати його
-- в перемикачі не можна
alter table workspace add column if not exists title text;

-- активний кабінет сесії; null = домашній. Членство перевіряється при КОЖНОМУ resolve (join нижче
-- в auth.ts), тож відкликаний доступ діє негайно, без чистки сесій.
alter table user_session add column if not exists active_workspace_id uuid references workspace(id) on delete set null;

-- 🔌 MCP-токен тепер належить ЛЮДИНІ, а не кабінету: один конектор у Claude бачить усі бренди,
-- між якими людина має доступ. Жив у `settings_block` - переїжджає сюди разом із наявними адресами,
-- щоб уже видані посилання не померли.
create table if not exists mcp_token (
  token               text primary key,
  user_id             uuid not null references app_user(id) on delete cascade,
  active_workspace_id uuid references workspace(id) on delete set null,
  last_used_at        timestamptz,
  created_at          timestamptz not null default now()
);
create index if not exists idx_mcptoken_user on mcp_token(user_id);
insert into mcp_token(token, user_id, active_workspace_id)
  select sb.content, u.id, sb.workspace_id
    from settings_block sb join app_user u on u.workspace_id = sb.workspace_id
   where sb.key = 'mcp_token' and sb.content ~ '^[0-9a-f]{64}$'
  on conflict (token) do nothing;
-- прибираємо старе джерело правди ЛИШЕ для тих токенів, що реально переїхали
delete from settings_block sb
 where sb.key in ('mcp_token','mcp_last_used')
   and (sb.key = 'mcp_last_used' or exists (select 1 from mcp_token t where t.token = sb.content));

-- 🤖 Claude Code CLI (підписка замість оплати токенів API) - ДОЗВІЛ на КАБІНЕТ, не глобальний.
-- Токен підписки належить людині: обслуговувати ним чужі кабінети не можна ані за умовами
-- підписки, ані практично (квота спільна). Колонка на `workspace`, а не в `settings_block`, з тієї
-- самої причини, що й стеля витрат: settings_block пише сам користувач через PUT /api/settings,
-- тобто кожен увімкнув би собі сам.
alter table workspace add column if not exists cli_enabled boolean not null default false;

-- скільки ТОЙ САМИЙ виклик коштував би через API. `cost` для CLI чесний нуль (підписка вже
-- сплачена) і саме він годує стелю витрат; без окремої колонки питання «скільки ми заощадили»
-- не має відповіді взагалі.
alter table llm_usage add column if not exists alt_cost numeric not null default 0;

-- 📤 Разові посилання на завантаження фото в медіатеку (інструмент конектора media_upload_link):
-- Claude у Cowork / Claude Code заливає папку з комп'ютера СКРИПТОМ, не проганяючи фото через модель.
-- Посилання вміє лише ДОДАВАТИ фото в медіатеку одного кабінету: нічого не читає, живе хвилини й
-- має ліміт файлів - тож навіть потрапивши в чужі руки, кабінет воно не відкриває.
create table if not exists upload_link (
  token        text primary key,
  workspace_id uuid not null references workspace(id) on delete cascade,
  user_id      uuid references app_user(id) on delete cascade,
  expires_at   timestamptz not null,
  files_left   int not null default 200,
  uploaded     int not null default 0,
  created_at   timestamptz not null default now()
);
-- байтовий бюджет посилання: відео по 500 МБ інакше дозволили б одним посиланням (200 файлів) забити диск
alter table upload_link add column if not exists bytes_left bigint not null default 5368709120;
create index if not exists idx_upload_link_exp on upload_link(expires_at);

-- 🖼 Карусель: пост із кількома кадрами. Обкладинка лишається в post.media_id (її вже знають
-- редактор фото, прев'ю, картка, бот і всі мережі), а кадри 2..N лежать тут, по порядку pos.
-- Видалили фото з медіатеки - його кадр зникає разом із ним (cascade), порядок решти не ламається.
create table if not exists post_slide (
  post_id  uuid not null references post(id) on delete cascade,
  pos      int  not null,
  media_id uuid not null references media_asset(id) on delete cascade,
  primary key (post_id, pos)
);
create index if not exists idx_post_slide_media on post_slide(media_id);
-- Сценарій каруселі («Слайд 1: …», «Слайд 2: …»): з нього зібрано кадри. Коли кадри готові, текст
-- поста стає ПІДПИСОМ під каруселлю, а сценарій живе тут - щоб слайди можна було перезібрати.
alter table post add column if not exists slides_text text;
-- Сміттєвий ключ «all» (канал слота майстер-плану) потрапляв у post.channels двома шляхами, і публікатор
-- звітував «опубліковано: all», не відправивши нікуди. Писати його перестали; наявні пости чистимо тут.
update post set channels = channels - 'all' where channels ? 'all';
-- Автопостер повторює ТИМЧАСОВІ збої (ліміт мережі, таймаут, 5xx, перезапуск) до 3 разів через 10 хв.
-- Час публікації в календарі не рухаємо: повтор живе окремо в retry_at.
alter table schedule_slot add column if not exists attempts int not null default 0;
alter table schedule_slot add column if not exists retry_at timestamptz;
-- Хто видав посилання підключення бота і хто за ним підключився: відкликання доступу до кабінету
-- тепер забирає й доступ через бота/Mini App (раніше звʼязок Telegram↔кабінет лишався назавжди).
alter table tg_connect add column if not exists created_by uuid references app_user(id) on delete cascade;
alter table tg_owner add column if not exists user_id uuid references app_user(id) on delete set null;

-- 📈 Аналітика 2.0: повна статистика поста, а не лише «перегляди + лайки».
-- NULL означає «мережа цього не віддала», а 0 - «справді нуль». Раніше все невідоме записувалось
-- нулем: у Facebook, де Meta вимкнула post_impressions, кожен пост мав «0 переглядів» і тягнув
-- норму мережі вниз. reach - унікальні люди (Instagram reach, Facebook unique views); replies - також
-- коментарі Instagram і Facebook; saves - збереження Instagram; shares - поширення в усіх трьох мережах.
alter table post_metric alter column views drop not null;
alter table post_metric alter column likes drop not null;
alter table post_metric alter column replies drop not null;
alter table post_metric add column if not exists reach    int;
alter table post_metric add column if not exists shares   int;
alter table post_metric add column if not exists saves    int;
-- Instagram віддає, скільки людей підписалось після конкретного поста (follows) - єдина мережа, де
-- «приріст підписників по посту» є справжньою цифрою, а не здогадкою з денного графіка
alter table post_metric add column if not exists follows  int;
-- Причина, чому метрики неповні чи їх нема (без дозволу на перегляди, пост видалено, токен протух).
-- Збій теж пишеться рядком: інакше пост, з якого нічого не витягнути, вибирався на КОЖНОМУ проході
-- першим і відтісняв решту (25 найновіших битих постів = жоден інший ніколи не отримав би метрик).
alter table post_metric add column if not exists error     text;
alter table post_metric add column if not exists err_count int not null default 0;

-- Підписники по мережах, один знімок на день (останнє значення дня перезаписує попереднє).
-- Графік росту аудиторії будується лише з власних знімків: історії підписників API мереж не віддають.
create table if not exists follower_snapshot (
  workspace_id uuid not null references workspace(id) on delete cascade,
  network      text not null,              -- threads | instagram | facebook | telegram
  day          date not null,              -- дата за часовим поясом кабінету
  followers    int  not null,
  updated_at   timestamptz not null default now(),
  primary key (workspace_id, network, day)
);

-- 🧹 Календар без «порожніх» постів: слот поста, у якого не лишилось жодної мережі, нікуди не вийде
-- (planned) або вже впав і висить червоним (failed). Зняття мереж і зняття затвердження тепер самі
-- прибирають пост із розкладу (unschedulePost); тут - прибирання того, що накопичилось до цього.
delete from schedule_slot ss using post p
 where p.id = ss.post_id and ss.status in ('planned','failed')
   and not exists (
     select 1 from jsonb_each(coalesce(case when jsonb_typeof(p.channels)='object' then p.channels end, '{}'::jsonb)) e
      where e.key in ('telegram','threads','facebook','instagram','linkedin')
        and jsonb_typeof(e.value)='object' and e.value->>'on'='true'
        and (ss.channels is null or jsonb_typeof(ss.channels)<>'object' or ss.channels->e.key->>'on'='true'));

-- Коли мережа ОСТАННІЙ РАЗ справді віддала цифри. fetched_at - остання СПРОБА (її пише й збій), тож
-- по ньому не видно, чи «0 переглядів» зняті через 20 хв після публікації, чи через тиждень. Від
-- цього залежить, чи можна порівнювати пост з нормою: свіжий завжди виглядав би найгіршим.
alter table post_metric add column if not exists measured_at timestamptz;
-- Рядки старого збирача (до measured_at) у Meta частково вигадані. Facebook: перегляди з
-- post_impressions, яку Meta вимкнула (виходив 0), і likes=0 без жодного запиту - замість нулів
-- «невідомо», а порожній measured_at змусить збирач переміряти рядок на найближчому проході.
-- Instagram: у перегляди йшло охоплення (так робить і новий збирач, коли views нема - лишаємо і
-- кладемо ще й у reach), а коментарі старий код не питав і писав нулем - теж «невідомо».
-- Рядки нового збирача мають reach/shares, тож ці оновлення їх не чіпають, а повтор - no-op.
-- (reposts/quotes не чіпаємо: вони NOT NULL, а у Facebook їх нема - новий збирач теж пише там 0)
update post_metric set views = null, likes = null, replies = null
 where network = 'facebook' and measured_at is null and reach is null and shares is null and views is not null;
update post_metric set reach = views, replies = null
 where network = 'instagram' and measured_at is null and reach is null and views is not null;
-- решта (Threads і Instagram) знята тоді ж, коли й спроба
update post_metric set measured_at = fetched_at where measured_at is null and views is not null;

-- 💬 Перший коментар (п.4 дорожньої карти). Одразу після публікації мережа отримує коментар від імені
-- автора: хештеги для Instagram, посилання для LinkedIn і Facebook (посилання в самому тексті там
-- ріже охоплення), заклик для Threads. Текст - `post.first_comment` (спільний) або свій для мережі в
-- `post.channels.<мережа>.first_comment` (порожній рядок = у цій мережі без коментаря).
alter table post add column if not exists first_comment text;
-- Один коментар на пост і мережу (unique): повтор публікації, автопостер і кнопка «надіслати ще раз»
-- не можуть дати два. target_id - id опублікованого поста в мережі, під яким коментар.
create table if not exists post_comment (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references post(id) on delete cascade,
  network     text not null,                     -- instagram | facebook | linkedin | threads
  target_id   text not null,
  message     text not null,
  status      text not null default 'pending',   -- pending | sending | sent | failed
  external_id text,                              -- id коментаря в мережі
  error       text,
  attempts    int  not null default 0,
  due_at      timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (post_id, network)
);
create index if not exists idx_post_comment_due on post_comment(status, due_at);
-- Дозволи, які людина реально надала застосунку Meta (з /me/permissions після кожного підключення).
-- NULL = підключено до того, як ми це памʼятали: тоді просто пробуємо, а відмову перекладаємо людською.
alter table meta_config add column if not exists granted text;

-- 👥 Кілька акаунтів однієї мережі в бренді (особистий і компанії: Сторінки Facebook з їхнім Instagram,
-- кілька профілів Threads). ОСНОВНИЙ акаунт лишається там, де й жив (meta_config / threads_config) -
-- увесь код, що знає лише «акаунт бренду», працює з ним як раніше, а бренди з одним акаунтом не
-- помічають нічого. Тут - лише ДОДАТКОВІ акаунти. «Зробити основним» міняє їх місцями (accounts.ts).
-- Пост обирає акаунт у channels.<мережа>.account (id Сторінки / id Instagram / id Threads; нема = основний).
create table if not exists meta_page (
  workspace_id uuid not null references workspace(id) on delete cascade,
  page_id      text not null,
  page_name    text,
  page_token   text not null,
  ig_user_id   text,
  ig_username  text,
  added_at     timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (workspace_id, page_id)
);
create table if not exists threads_account (
  workspace_id     uuid not null references workspace(id) on delete cascade,
  threads_user_id  text not null,
  username         text,
  access_token     text not null,
  token_expires_at timestamptz,
  added_at         timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (workspace_id, threads_user_id)
);
-- Яким акаунтом пост опубліковано. Коментар, статистика, посилання й CTA-відповідь ідуть ТИМ САМИМ
-- акаунтом: 28.09 бренд Олега перепідключили з @rozum.one на @olegalisio, і коментарі під постами
-- @rozum.one впали «The requested resource does not exist» - чужий токен не бачить його постів.
-- NULL у старих рядках = невідомо (тоді - основний акаунт, як і було).
alter table threads_publish add column if not exists account_id text;
alter table threads_publish add column if not exists account_name text;
alter table meta_publish add column if not exists account_id text;
alter table meta_publish add column if not exists account_name text;
alter table threads_reply_job add column if not exists account_id text;
-- старі рядки Threads: нік є в посиланні (threads.net/@нік/post/…), id - якщо це нік основного акаунта
update threads_publish set account_name = '@' || lower(substring(permalink from 'threads\.(?:net|com)/@([^/?#]+)'))
 where account_name is null and permalink ~ 'threads\.(net|com)/@[^/?#]+';
update threads_publish tp set account_id = tc.threads_user_id
  from post p, pipeline_run r, source s, threads_config tc
 where tp.post_id = p.id and r.id = p.run_id and s.id = r.source_id and tc.workspace_id = s.workspace_id
   and tp.account_id is null and tp.account_name is not null and tc.threads_user_id is not null
   and lower(tp.account_name) = '@' || lower(tc.username);
-- старі рядки Facebook: id допису «<Сторінка>_<допис>» уже містить Сторінку
update meta_publish set account_id = split_part(external_id, '_', 1)
 where channel = 'facebook' and account_id is null and external_id ~ '^[0-9]+_[0-9]+$';
update meta_publish mp set account_name = mc.page_name
  from post p, pipeline_run r, source s, meta_config mc
 where mp.post_id = p.id and r.id = p.run_id and s.id = r.source_id and mc.workspace_id = s.workspace_id
   and mp.channel = 'facebook' and mp.account_name is null and mp.account_id = mc.page_id and mc.page_name is not null;
-- Підписники - по акаунту (у двох Сторінок своя аудиторія). '' - мережі з одним акаунтом (Telegram).
alter table follower_snapshot add column if not exists account text not null default '';
alter table follower_snapshot drop constraint if exists follower_snapshot_pkey;
create unique index if not exists follower_snapshot_acc on follower_snapshot(workspace_id, network, account, day);
-- знімки до цього оновлення знято з тодішнього основного акаунта - приписуємо їх йому
update follower_snapshot fs set account = tc.threads_user_id from threads_config tc
 where fs.account = '' and fs.network = 'threads' and tc.workspace_id = fs.workspace_id and tc.threads_user_id is not null
   and not exists (select 1 from follower_snapshot f2 where f2.workspace_id = fs.workspace_id and f2.network = fs.network and f2.account = tc.threads_user_id and f2.day = fs.day);
update follower_snapshot fs set account = mc.ig_user_id from meta_config mc
 where fs.account = '' and fs.network = 'instagram' and mc.workspace_id = fs.workspace_id and mc.ig_user_id is not null
   and not exists (select 1 from follower_snapshot f2 where f2.workspace_id = fs.workspace_id and f2.network = fs.network and f2.account = mc.ig_user_id and f2.day = fs.day);
update follower_snapshot fs set account = mc.page_id from meta_config mc
 where fs.account = '' and fs.network = 'facebook' and mc.workspace_id = fs.workspace_id and mc.page_id is not null
   and not exists (select 1 from follower_snapshot f2 where f2.workspace_id = fs.workspace_id and f2.network = fs.network and f2.account = mc.page_id and f2.day = fs.day);
-- 👥 Один пост - кілька акаунтів однієї мережі (галочки в композері, запит Олега 28.09: «обрати
-- одразу і одну Сторінку, і другу»). Пост обирає акаунти в channels.<мережа>.accounts (масив id;
-- старе одиночне account теж читається). Публікація, перший коментар і статистика - окремо на кожен
-- акаунт, тож «раз на мережу» стає «раз на акаунт мережі». Старі рядки без акаунта мають ключ ''.
drop index if exists uq_thpub_post;
drop index if exists uq_metapub_post_channel;
delete from threads_publish where id in (
  select id from (select id, row_number() over (partition by post_id, coalesce(account_id, '') order by created_at, id) rn from threads_publish) t where rn > 1
);
create unique index if not exists uq_thpub_post_acc on threads_publish(post_id, (coalesce(account_id, '')));
delete from meta_publish where id in (
  select id from (select id, row_number() over (partition by post_id, channel, coalesce(account_id, '') order by created_at, id) rn from meta_publish) t where rn > 1
);
create unique index if not exists uq_metapub_post_ch_acc on meta_publish(post_id, channel, (coalesce(account_id, '')));
-- перший коментар і метрики: ключ - акаунт публікації (coalesce(account_id,'') її рядка)
alter table post_comment add column if not exists account text not null default '';
alter table post_comment drop constraint if exists post_comment_post_id_network_key;
create unique index if not exists uq_post_comment_acc on post_comment(post_id, network, account);
alter table post_metric add column if not exists account text not null default '';
alter table post_metric drop constraint if exists post_metric_pkey;
create unique index if not exists uq_post_metric_acc on post_metric(post_id, network, account);
-- рядки до цього оновлення (одна публікація на мережу) - ключ її акаунта, коли він відомий і
-- публікація в мережу рівно одна; повтор нічого не міняє
update post_comment pc set account = x.acc
  from (select post_id, 'threads'::text as net, min(account_id) as acc from threads_publish where status='sent' group by post_id
         having count(*) = 1 and min(account_id) is not null
        union all
        select post_id, channel, min(account_id) from meta_publish where status='sent' group by post_id, channel
         having count(*) = 1 and min(account_id) is not null) x
 where pc.account = '' and pc.post_id = x.post_id and pc.network = x.net
   and not exists (select 1 from post_comment c2 where c2.post_id = pc.post_id and c2.network = pc.network and c2.account = x.acc);
update post_metric pm set account = x.acc
  from (select post_id, 'threads'::text as net, min(account_id) as acc from threads_publish where status='sent' group by post_id
         having count(*) = 1 and min(account_id) is not null
        union all
        select post_id, channel, min(account_id) from meta_publish where status='sent' group by post_id, channel
         having count(*) = 1 and min(account_id) is not null) x
 where pm.account = '' and pm.post_id = x.post_id and pm.network = x.net
   and not exists (select 1 from post_metric m2 where m2.post_id = pm.post_id and m2.network = pm.network and m2.account = x.acc);
-- 📣 Кілька каналів і груп Telegram у бренді. Основні канал і група лишаються в telegram_config,
-- тут - додаткові (той самий бот має бути в них адміном). Пост обирає їх у channels.telegram.accounts
-- (chat_id); без вибору - основні канал і група, як і було.
create table if not exists telegram_chat (
  workspace_id uuid not null references workspace(id) on delete cascade,
  chat_id      text not null,
  title        text,
  username     text,
  added_at     timestamptz not null default now(),
  primary key (workspace_id, chat_id)
);
-- «＋ Додати канал» через бота: код підключення памʼятає, що канал треба ДОДАТИ, а не замінити основний
alter table tg_connect add column if not exists mode text not null default 'main';
-- підписники Telegram - по каналу (chat_id): знімки до цього - основного каналу (чи групи)
update follower_snapshot fs set account = coalesce(tc.channel_chat_id, tc.group_chat_id) from telegram_config tc
 where fs.account = '' and fs.network = 'telegram' and tc.workspace_id = fs.workspace_id and coalesce(tc.channel_chat_id, tc.group_chat_id) is not null
   and not exists (select 1 from follower_snapshot f2 where f2.workspace_id = fs.workspace_id and f2.network = fs.network
                   and f2.account = coalesce(tc.channel_chat_id, tc.group_chat_id) and f2.day = fs.day);
-- Публікація в Telegram тепер памʼятається за самим чатом (chat:<id>), а не за роллю «канал/група»:
-- давні рядки без chat_id (якщо такі лишились) - за тодішньою роллю, інакше пост вийшов би туди вдруге
update telegram_publish tp set chat_id = case tp.target when 'channel' then tc.channel_chat_id else tc.group_chat_id end
  from post p join pipeline_run r on r.id = p.run_id join source s on s.id = r.source_id
       join telegram_config tc on tc.workspace_id = s.workspace_id
 where tp.post_id = p.id and tp.chat_id is null and tp.target in ('channel', 'group');
-- 💬 Коментарі в одному місці: на які коментарі людей під постами бренду вже відповіли з Holos (чи
-- свідомо пропустили), щоб вони не поверталися в список. Давній список Threads (settings_block
-- th_replied) теж читається. Ключ - мережа + id коментаря в мережі.
create table if not exists comment_reply (
  workspace_id uuid not null references workspace(id) on delete cascade,
  network      text not null,               -- instagram | facebook | threads
  comment_id   text not null,
  account      text not null default '',    -- яким акаунтом бренду відповіли
  action       text not null,               -- replied | skipped
  reply_id     text,
  reply_text   text,
  created_at   timestamptz not null default now(),
  primary key (workspace_id, network, comment_id)
);
-- ♻️ Вічнозелена черга: пости, що добре зайшли, повертаються через тижні новим постом зі свіжим першим
-- рядком (evergreen.ts). evergreen_item - бібліотека оригіналів: active | off (з причиною: людина
-- прибрала, прив'язаний до дати, акаунтів уже нема); force - людина сказала «повертати все одно».
-- evergreen_run - кожен створений повтор: лишається й тоді, коли людина повтор скасувала (тижневий
-- ліміт рахує саме створені). post.repeat_of - чий повтор цей пост.
alter table post add column if not exists repeat_of uuid references post(id) on delete set null;
create table if not exists evergreen_item (
  post_id      uuid primary key references post(id) on delete cascade,
  workspace_id uuid not null references workspace(id) on delete cascade,
  added_by     text not null default 'user',    -- user | auto (хіт ×норми)
  status       text not null default 'active',  -- active | off
  note         text,                             -- чому off
  force        boolean not null default false,
  last_at      timestamptz,                      -- на коли поставлено останній повтор
  created_at   timestamptz not null default now()
);
create index if not exists idx_evergreen_item_ws on evergreen_item(workspace_id, status);
create table if not exists evergreen_run (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id) on delete cascade,
  item_post_id uuid references post(id) on delete cascade,
  repeat_id    uuid references post(id) on delete set null,
  at           timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists idx_evergreen_run_ws on evergreen_run(workspace_id, created_at);
-- 🔗 Короткі посилання з UTM і лічильником переходів (links.ts): одне на пост × мережу × адресу (для
-- сторінки в біо й ручних - на адресу). Рахуємо лише людей (боти-прев'юшники - ні), без IP і будь-яких
-- даних відвідувача - лише скільки переходів за день. Пост видалили (його можна видалити, лише поки
-- він ніде не вийшов) - його посилання теж.
create table if not exists short_link (
  code          text primary key,
  workspace_id  uuid not null references workspace(id) on delete cascade,
  url           text not null,                   -- куди веде (з UTM)
  source_url    text not null,                   -- як написано в пості чи на сторінці
  post_id       uuid references post(id) on delete cascade,
  network       text,                            -- threads | telegram | facebook | linkedin | bio
  kind          text not null default 'post',    -- post | bio | manual
  title         text,
  clicks        int not null default 0,
  last_click_at timestamptz,
  created_at    timestamptz not null default now()
);
create unique index if not exists uq_short_link_src on short_link(workspace_id, kind, coalesce(post_id::text, ''), coalesce(network, ''), source_url);
create index if not exists idx_short_link_post on short_link(post_id);
create table if not exists short_link_day (
  code   text not null references short_link(code) on delete cascade,
  day    date not null,
  clicks int not null default 0,
  primary key (code, day)
);
-- Сторінка «посилання в біо» (holos.rozum.one/@slug): одна на кабінет; перегляди - за днями
create table if not exists bio_page (
  workspace_id uuid primary key references workspace(id) on delete cascade,
  enabled      boolean not null default false,
  slug         text unique,
  title        text,
  bio          text,
  links        jsonb not null default '[]'::jsonb,
  show_posts   boolean not null default true,
  views        int not null default 0,
  updated_at   timestamptz not null default now()
);
create table if not exists bio_page_day (
  workspace_id uuid not null references workspace(id) on delete cascade,
  day          date not null,
  views        int not null default 0,
  primary key (workspace_id, day)
);

-- ============================================================================
-- 🔔 Сповіщення адміну про збої (alerts.ts): одна проблема = один рядок із відбитком fp, лічильником і
-- часом останнього сповіщення (нагадування не частіше ніж раз на 6 год / добу, «вирішено» - кнопкою
-- чи пробою). Налаштування сповіщень і інші службові налаштування сервісу - app_setting (не секрети).
create table if not exists ops_alert (
  id             bigserial primary key,
  fp             text not null unique,
  kind           text not null,
  severity       text not null default 'warning',    -- critical|warning
  title          text not null,
  detail         text,
  hint           text,
  scope          text,
  source         text not null default 'log',        -- log|probe
  count          int not null default 1,
  first_at       timestamptz not null default now(),
  last_at        timestamptz not null default now(),
  notified_at    timestamptz,
  notified_count int not null default 0,
  resolved_at    timestamptz,
  muted_until    timestamptz
);
create index if not exists idx_ops_alert_open on ops_alert(resolved_at, last_at desc);
create table if not exists app_setting (
  name       text primary key,
  value      jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

-- 💬 Коментарі людей у боті (tgcomments.ts): які коментарі вже показали кожній людині (щоб не слати вдруге)
-- і що з ними сталося. Номер рядка їде в кнопці бота: id коментаря Facebook у 64 байти callback_data не влазить.
create table if not exists comment_notice (
  id           bigserial primary key,
  workspace_id uuid not null references workspace(id) on delete cascade,
  tg_user_id   bigint not null,
  network      text not null,                -- instagram | facebook | threads
  comment_id   text not null,
  status       text not null default 'new',  -- new | shown | replied | skipped | gone
  created_at   timestamptz not null default now(),
  unique (workspace_id, tg_user_id, network, comment_id)
);
create index if not exists idx_comment_notice_user on comment_notice(tg_user_id);

-- 🎬 YouTube і TikTok - звичайні мережі для відео-постів (композер, розклад, бот, конектор), а не лише
-- кнопка 📤 для PRO-рілсів. Публікація «раз на пост», як у LinkedIn: резервація рядка ПЕРЕД заливкою.
delete from youtube_publish where id in (
  select id from (select id, row_number() over (partition by post_id order by created_at, id) rn from youtube_publish) t where rn > 1
);
create unique index if not exists uq_ytpub_post on youtube_publish(post_id);
delete from tiktok_publish where id in (
  select id from (select id, row_number() over (partition by post_id order by created_at, id) rn from tiktok_publish) t where rn > 1
);
create unique index if not exists uq_ttpub_post on tiktok_publish(post_id);
alter table youtube_publish add column if not exists permalink text;
alter table youtube_publish add column if not exists privacy text;            -- як YouTube прийняв: public|unlisted|private (до аудиту - private)
-- давні завантаження кнопкою 📤 - вертикальні рілси до хвилини, тобто Shorts
update youtube_publish set permalink = 'https://www.youtube.com/shorts/' || external_id
 where permalink is null and status='sent' and created_at < '2026-10-02' and external_id ~ '^[A-Za-z0-9_-]{6,20}$';
alter table youtube_config add column if not exists channel_id text;
-- TikTok: пряма публікація (direct) чи чернетка в застосунку (inbox); TikTok обробляє відео асинхронно -
-- status 'processing', поки сторож (vidpub.ts) не почує PUBLISH_COMPLETE чи FAILED.
alter table tiktok_publish add column if not exists permalink text;
alter table tiktok_publish add column if not exists mode text;                 -- direct | inbox
alter table tiktok_publish add column if not exists tt_status text;            -- останній стан у TikTok
alter table tiktok_publish add column if not exists video_id text;             -- id поста в TikTok (рядком: 19 цифр не влазять у число JS)
alter table tiktok_publish add column if not exists check_at timestamptz;      -- коли сторожу питати TikTok знову
alter table tiktok_publish add column if not exists checks int not null default 0;
create index if not exists idx_ttpub_watch on tiktok_publish(check_at) where status='processing' or mode='inbox';
alter table tiktok_config add column if not exists username text;              -- @нік (для посилання на пост)
alter table tiktok_config add column if not exists scopes text;                -- які дозволи TikTok дала людина
alter table tiktok_config add column if not exists avatar_url text;            -- аватар акаунта з user.info.basic (картка в Каналах)

-- 👥 Команда бренду (roles.ts): власник дає бренд в управління іншим людям з рівнем доступу.
-- owner (власник) · admin (повний доступ) · editor (редактор) · author (автор, публікує редактор) · viewer (перегляд).
-- Давнє 'member' (доступ до 07.10) означало «все, крім видалення бренду» - це і є повний доступ.
update workspace_member set role='admin' where role='member';
alter table workspace_member alter column role set default 'viewer';
alter table workspace_member add column if not exists added_by uuid references app_user(id) on delete set null;
-- Запрошення людині, якої в сервісі ще немає: бренд зʼявиться в неї, щойно вона зареєструється з цією поштою
-- (лист підтвердження чи вхід через Google - пошта перевірена) або прийме запрошення за посиланням з листа.
-- Сам токен у базі не лежить - лише sha256: посилання з листа не відновити з копії бази.
create table if not exists workspace_invite (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id) on delete cascade,
  email        text not null,
  role         text not null,
  invited_by   uuid references app_user(id) on delete set null,
  token_hash   text not null unique,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  sent_at      timestamptz,
  accepted_at  timestamptz,
  accepted_by  uuid references app_user(id) on delete set null
);
create unique index if not exists uq_ws_invite_open on workspace_invite(workspace_id, lower(email)) where accepted_at is null;
create index if not exists idx_ws_invite_email on workspace_invite(lower(email)) where accepted_at is null;
-- хто написав пост (кабінет, бот, конектор; воркери - null) і хто надіслав його на затвердження.
-- review: null (чернетка) · pending (на затвердженні) · needs_work (повернуто автору, review_note - чому)
--         · approved · archived
alter table post add column if not exists created_by uuid references app_user(id) on delete set null;
alter table post add column if not exists submitted_by uuid references app_user(id) on delete set null;
alter table post add column if not exists submitted_at timestamptz;
alter table post add column if not exists review_note text;

-- 🔤 Мовні версії відео (09.10): монтаж робить ту саму сторіс чи рілс ще раз із субтитрами іншою мовою.
-- sub_lang - мова тексту на відео (null - тексту нема), variant_of - оригінал, версією якого є файл;
-- прибрали оригінал - версії йдуть разом із ним. Публікація бере версію мови, яку хоче мережа.
alter table media_asset add column if not exists sub_lang text;
alter table media_asset add column if not exists variant_of uuid references media_asset(id) on delete cascade;
create index if not exists idx_media_variant on media_asset(variant_of) where variant_of is not null;

-- 🖼 Медіатека як окрема сторінка (10.10, запит Олега): своя назва файлу (людина чи Claude) поруч з іменем,
-- з яким його завантажили; мʼякий архів - файл лише не показується в списку й виборі фото, а пости,
-- публікації, статистика й повтори хітів лишаються як були. archived_by: auto - відклав сам автоархів
-- (і сам поверне, коли файл знову знадобиться), manual - людина. archive_keep - людина повернула файл з
-- архіву: більше не ховати автоматично. made_from - змонтоване відео знає свої кліпи, голос і музику:
-- кліп, що пішов у рілс, - «використаний», і в архів іде разом із рілсом.
alter table media_asset add column if not exists title text;
alter table media_asset add column if not exists archived_at timestamptz;
alter table media_asset add column if not exists archived_by text;
alter table media_asset add column if not exists archive_keep boolean not null default false;
alter table media_asset add column if not exists made_from uuid[];
create index if not exists idx_media_archived on media_asset(workspace_id) where archived_at is not null;

-- 📲 Сторіс у профілі Telegram через Telegram Business: людина підключає бот (Telegram → Налаштування →
-- Telegram Business → Чат-боти), і бот через business_connection_id ставить сторіс від її імені. Рядок -
-- одне підключення (людина × бот); з яким брендом воно працює - tg_story_brand.
create table if not exists tg_business (
  id           text primary key,          -- business_connection_id від Telegram
  bot_id       text not null,             -- яким ботом підключено (id - перша частина токена)
  tg_user_id   bigint not null,
  user_chat_id bigint,
  username     text,
  name         text,
  can_stories  boolean not null default false,
  enabled      boolean not null default true,
  updated_at   timestamptz not null default now()
);
create index if not exists idx_tg_business_user on tg_business(tg_user_id);
-- кадри сторіс Telegram (id по порядку): у telegram_publish один рядок на сторіс-пост, message_id - перший
alter table telegram_publish add column if not exists story_ids text;
create table if not exists tg_story_brand (
  workspace_id uuid primary key references workspace(id) on delete cascade,
  conn_id      text not null references tg_business(id) on delete cascade,
  updated_at   timestamptz not null default now()
);

-- 📲 WhatsApp-статус: офіційного API статусів нема, тож у час публікації бот надсилає людині готові кадри
-- (з субтитрами мовою WhatsApp) - вона пересилає їх у «Мій статус». Рядок - «доставлено людині», раз на пост.
create table if not exists whatsapp_publish (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid references post(id) on delete cascade,
  user_id     uuid references app_user(id) on delete set null,
  chat_id     text,
  message_ids text,
  status      text not null,              -- sending|sent
  created_at  timestamptz not null default now()
);
create unique index if not exists uq_wapub_post on whatsapp_publish(post_id);

-- 🤖 Свій бот людини, що вже працює деінде (Telegram Business зайнятий ним, бот сам забирає апдейти):
-- Holos його вебхук не чіпає, а бот сам пересилає сюди підключення Business і (за бажанням) власні
-- повідомлення людини. Токен - лише щоб ставити сторіс (postStory) і звіряти підключення з Telegram.
create table if not exists tg_relay (
  bot_id       text primary key,           -- id бота (перша частина токена)
  workspace_id uuid not null references workspace(id) on delete cascade,
  token        text not null,
  username     text,
  ideas        boolean not null default false, -- брати ідеї для постів із власних повідомлень людини
  added_by     uuid references app_user(id) on delete set null,
  last_seen_at timestamptz,                -- коли бот востаннє щось переслав
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists idx_tg_relay_ws on tg_relay(workspace_id);
-- власні повідомлення людини до вечірнього проходу «ідеї з переписок»: лише текст, без того, кому й
-- куди (ключ - відбиток підключення, чату й повідомлення); після проходу стираються, і не пізніше 48 год
create table if not exists tg_chat_note (
  id           bigserial primary key,
  workspace_id uuid not null references workspace(id) on delete cascade,
  key          text not null unique,
  text         text not null,
  msg_at       timestamptz not null default now(),
  created_at   timestamptz not null default now()
);
create index if not exists idx_tg_chat_note_ws on tg_chat_note(workspace_id, msg_at);
-- 👥 і питання клієнтів (рішення Олега 10.10): окрема галочка, типово вимкнена. Текст клієнта ще до збереження
-- знеособлюється (телефони, пошти, посилання, ніки, номери), у ідеї йдуть лише теми без цитат; стирається так само
alter table tg_relay add column if not exists client_ideas boolean not null default false;
alter table tg_chat_note add column if not exists who text not null default 'own'; -- own | client

-- 🔑 Вхід через OAuth для конектора (Muse від Meta, ChatGPT, Claude…; oauthsrv.ts). Клієнт реєструє себе
-- сам (RFC 7591), людина дозволяє доступ, підключення (grant) належить людині - як і mcp_token.
-- Коди й токени - лише sha256.
create table if not exists oauth_client (
  id            text primary key,
  name          text not null,
  redirect_uris jsonb not null,
  created_at    timestamptz not null default now()
);
create table if not exists oauth_code (
  code_hash    text primary key,
  client_id    text not null references oauth_client(id) on delete cascade,
  user_id      uuid not null references app_user(id) on delete cascade,
  workspace_id uuid references workspace(id) on delete set null,
  redirect_uri text not null,
  challenge    text not null,
  expires_at   timestamptz not null
);
create table if not exists oauth_grant (
  id                  uuid primary key default gen_random_uuid(),
  client_id           text not null references oauth_client(id) on delete cascade,
  user_id             uuid not null references app_user(id) on delete cascade,
  active_workspace_id uuid references workspace(id) on delete set null,
  redirect_uri        text not null,
  last_used_at        timestamptz,
  created_at          timestamptz not null default now()
);
create index if not exists idx_oauth_grant_user on oauth_grant(user_id);
create table if not exists oauth_token (
  token_hash text primary key,
  grant_id   uuid not null references oauth_grant(id) on delete cascade,
  kind       text not null, -- access | refresh
  expires_at timestamptz not null,
  used_at    timestamptz    -- refresh: коли обміняли на новий
);
create index if not exists idx_oauth_token_grant on oauth_token(grant_id);

-- 📤 Усі публікації поста одним списком: мережа, акаунт (id; '' - мережа з одним акаунтом), посилання, коли.
-- Нова мережа додається сюди, а не в пʼятнадцять union по коду (так YouTube і TikTok уже були пропущені
-- в «Сьогодні», банку, аналітиці й розкладі). TikTok, що ще обробляє відео, - теж «уже там»: повтор
-- задублював би пост.
create view post_published as
  select post_id, 'telegram'::text as net, coalesce(chat_id, '')::text as account, permalink, created_at from telegram_publish where status='sent'
  union all select post_id, 'threads', coalesce(account_id, ''), permalink, created_at from threads_publish where status='sent'
  union all select post_id, channel, coalesce(account_id, ''), permalink, created_at from meta_publish where status='sent'
  union all select post_id, 'linkedin', '', permalink, created_at from linkedin_publish where status='sent'
  union all select post_id, 'youtube', '', permalink, created_at from youtube_publish where status='sent'
  union all select post_id, 'tiktok', '', permalink, created_at from tiktok_publish where status in ('sent', 'processing')
  union all select post_id, 'whatsapp', '', null, created_at from whatsapp_publish where status='sent';
