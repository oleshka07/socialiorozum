// ЛОГІКА ЗАСТОСУНКУ (винесена з app.html): один глобальний скоуп, як і inline-скрипт раніше.
// Лінт: npm run lint (eslint public/app.js - ловить TDZ/undef/дублікати до деплою).
// Наступний крок модульності: різати на composer.js / studio.js / calendar.js / settings.js.

const $ = id => document.getElementById(id);
// лапки теж: esc() стоїть і всередині атрибутів ="…" (title, value, data-*) - без цього назва стрічки,
// пошта при вході чи рубрика з « " » виходили з атрибута й могли виконати код у кабінеті
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// ===== ГЛОБАЛЬНИЙ СТАН (оголошення вгорі - ESLint no-use-before-define ловить TDZ-баги) =====
let curLayout='studio';        // активна розкладка Створення (studio|pipeline)
let PRO=false;                 // тариф-флаг (перемикач в аватар-меню)
let Rubrics=[];                // рубрики воркспейсу (для селектів/чіпів)
let ChanStatus={};             // підключені мережі {net:true}
let ThStrat={};                // threads_strategy JSON {thread,cta_min,takes}
let Pub={ bank: [], slots: [] };   // банк затверджених + слоти календаря
let obVoiceImported=false;     // онбординг: чи вже тягнули голос з IG
// 🌐 мова інтерфейсу: 'en' - англійська для запису відео перевірок мереж (/app?review=tiktok або
// /app?lang=en; вимкнути - ?review=off чи ?lang=uk), типово українська. Сталі фрази перекладає
// словник I18N_EN (унизу файлу), тексти зі змінними - L(ua,en) прямо в коді.
let UI_LANG=(()=>{ const q=new URLSearchParams(location.search), r=q.get('review'), l=q.get('lang');
  try{ if(r==='tiktok'||l==='en') localStorage.setItem('kg_lang','en'); if(r==='off'||l==='uk') localStorage.removeItem('kg_lang'); return localStorage.getItem('kg_lang')==='en'?'en':'uk'; }
  catch(e){ return (r==='tiktok'||l==='en')?'en':'uk'; } })();
function L(ua,en){ return UI_LANG==='en'?en:ua; }
const NETS=[['telegram','Telegram'],['instagram','Instagram'],['facebook','Facebook'],['threads','Threads'],['linkedin','LinkedIn'],['youtube','YouTube'],['tiktok','TikTok'],['whatsapp','WhatsApp']];
// 🎬 мережі лише для відео: текстовому чи фото-посту їх не пропонуємо (публікація все одно відмовила б)
const VIDEO_NETS=['youtube','tiktok'];
// 🎨 формат контент-одиниці: третій вимір поруч із рубрикою (про що) і каналом (куди)
const FMT_META={post:['📝','Пост','звичайний текстовий пост'],carousel:['🖼','Карусель','кілька слайдів, які читач перегортає - найкраще збирає збереження'],reel:['🎬','Рілс','короткий вертикальний відео-сценарій - найкраще охоплення'],story:['⚡','Сторіс','ефемерний кадр на 24 години']};
const FMT_KEYS=['post','carousel','reel','story'];
const NETVAR={telegram:'--tg',instagram:'--ig',facebook:'--fb',threads:'--th',linkedin:'--li',youtube:'--yt',tiktok:'--tt',whatsapp:'--wa'};
// 💬 перший коментар: куди він іде і межа довжини в мережі (відповідь у Threads - такий самий пост на 500)
const FC_NETS=['instagram','facebook','linkedin','threads'];
const FC_MAX={instagram:2200,facebook:8000,linkedin:1250,threads:500};
const NETICON={whatsapp:'M12 3a9 9 0 00-7.8 13.5L3 21l4.6-1.2A9 9 0 1012 3zm-3 5c.3 0 .6 0 .8.5l.9 2c.1.3 0 .5-.2.7l-.5.6c.6 1.2 1.6 2.2 2.8 2.8l.6-.5c.2-.2.4-.3.7-.2l2 .9c.4.2.5.5.5.8 0 1-.9 2-2 2-3.9 0-7-3.1-7-7 0-1.1 1-2 2-2z',telegram:'M22 4L2 11l6 2 2 6 3-4 5 4 4-15z',instagram:'M7 3h10a4 4 0 014 4v10a4 4 0 01-4 4H7a4 4 0 01-4-4V7a4 4 0 014-4zm5 5a4 4 0 100 8 4 4 0 000-8z',facebook:'M14 9V7c0-1 .5-1.5 1.5-1.5H17V2h-3c-2.5 0-4 1.5-4 4v3H7v3h3v9h4v-9h3l.5-3H14z',threads:'M12 3c5 0 8 3 8 9s-3 9-8 9-8-3-8-9c0-2 .5-3.5 1.5-4.5',linkedin:'M4 4h4v16H4V4zm2-1a2 2 0 110-4 2 2 0 010 4zm5 5h4v2c.8-1.3 2.2-2.3 4-2.3 3 0 5 2 5 5.3V20h-4v-8c0-1.5-.8-2.5-2-2.5s-2 1-2 2.5v8h-5V8z',youtube:'M12 4c7 0 9 1 9 8s-2 8-9 8-9-1-9-8 2-8 9-8zm-2 4.5v7l6-3.5-6-3.5z',tiktok:'M16 3c.4 2.6 2 4.2 4.6 4.5v3c-1.8 0-3.4-.6-4.6-1.5v6.8c0 3.9-2.8 6.2-6.1 6.2A5.9 5.9 0 013 16.2c0-3.5 2.7-6 6.4-5.8v3.1c-1.8-.3-3.3.8-3.3 2.6 0 1.7 1.3 2.9 2.9 2.9 1.8 0 3-1.3 3-3.3V3h4z'};
const CP_LABEL={telegram:'Telegram',instagram:'Instagram',threads:'Threads',facebook:'Facebook'};
const STEP  = {1:'extract_ideas',3:'drafts',4:'tone',5:'format',6:'deai',7:'strategy'};
const ORDER = [1,3,4,5,6,7];
const SET = {mkt:'marketing_context', tov:'tone_of_voice', deai:'deai_rules', strat:'content_strategy', voiceExamples:'voice_examples', imgStyle:'image_style', vSign:'voice_signature', vStop:'voice_stoplist', goalMetric:'goal_metric', bAssoc:'brand_assoc', bAntiAssoc:'brand_antiassoc', bStory:'brand_story', bInterests:'brand_interests', offerLow:'offer_low', offerMid:'offer_mid', offerHigh:'offer_high', brandThesis:'brand_thesis', painPoints:'pain_points'};
const AUTORUN_WARN='Авто-прогін запускатиме повну AI-генерацію постів на КОЖНУ нову статтю/зустріч - це витрачає кошти на AI. Увімкнути?';
// час: усе планування рахуємо в поясі TZ (обирається в Налаштуваннях); у БД - UTC
let TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Kyiv';
const TZS=['Europe/Kyiv','Europe/Warsaw','Europe/Berlin','Europe/London','Europe/Lisbon','America/New_York','America/Chicago','America/Los_Angeles','Asia/Dubai','Asia/Jerusalem','UTC'];
function buildTzSel(){ const sel=$('tzSel'); if(!sel) return; const list=TZS.includes(TZ)?TZS:[TZ].concat(TZS); sel.innerHTML=list.map(z=>'<option'+(z===TZ?' selected':'')+'>'+z+'</option>').join(''); }
const locDate=(d)=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d));
const locHM=(d)=>new Intl.DateTimeFormat('en-GB',{timeZone:TZ,hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(d));
function tzOffMs(date){ const p=new Intl.DateTimeFormat('en-US',{timeZone:TZ,hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(date).reduce((a,x)=>{a[x.type]=x.value;return a;},{}); const asUTC=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+(p.second||0)); return asUTC-date.getTime(); }
function zonedToUTCISO(dateStr,timeStr){ const [Y,Mo,D]=dateStr.split('-').map(Number); const [h,m]=timeStr.split(':').map(Number); const guess=Date.UTC(Y,Mo-1,D,h,m); return new Date(guess - tzOffMs(new Date(guess))).toISOString(); }
const SAMPLE = `Клієнт: я постійно відкладаю важливі справи, сідаю за роботу і одразу лізу в телефон.
Коуч: давай подивимось, що відбувається в момент перед тим, як ти береш телефон. Який це стан?
Клієнт: тривога. Ніби боюся почати, бо раптом не вийде ідеально.
Коуч: тобто телефон - це спосіб втекти від тривоги, а не лінь. Перфекціонізм часто маскується під прокрастинацію.
Клієнт: так, я ніколи так не думав. Я себе просто вважав лінивим.
Коуч: спробуй наступного разу домовитись із собою про «погану першу версію» - дозволь зробити неідеально за 10 хвилин.
Клієнт: о, це звучить реально. І ще я помітив, що зранку легше, коли я не дивлюся новини відразу.
Коуч: чудове спостереження. Ранковий простір без шуму - це ресурс. Зробимо це твоїм експериментом на тиждень.`;

let runId = localStorage.getItem('kg_run') || null;
let S = {plan:[], schedule:{}};
let busy = false;
// до першого selectView розділ не обрано: змінна раніше казала 'create', хоча сторінка стартує з
// «Сьогодні» - і F5 на #/create/* пропускав перемикання, лишаючи мертвий екран «Завантажую твій день…»
let curView = '';
// старт кабінету: композер і матеріал за посиланням відкриваються ПІСЛЯ того, як підтягнуто
// підключені мережі, рубрики й стрічку (інакше всі мережі в композері «не підключено»)
let _bootDone; const bootReady=new Promise(r=>{ _bootDone=r; });
// вкладки розділів: стан угорі, бо його читає маршрутизатор ROUTE_TABS (визначений вище за setXTab)
let cTab='posts', pTab='cal', bTab='voice', sTab='profile';
let _cmpOpenId=null;      // id поста, відкритого в композері (для deep-лінка #/post/<id>)
let _routeSilent=false;   // перемикаємо розділ БЕЗ запису адреси (її пише той, хто головний - напр. композер)
let Finals = [];
// 👥 моя роль в активному бренді (roles.ts на сервері - там і справжня перевірка; тут - що показати й сховати)
let ROLE='owner';
const ROLE_RANK={viewer:0,author:1,editor:2,admin:3,owner:4}, CAP_NEED={read:0,draft:1,publish:2,manage:3,team:3,owner:4};
const ROLE_UI={owner:['👑','Власник'],admin:['🔑','Повний доступ'],editor:['✍️','Редактор'],author:['📝','Автор'],viewer:['👁','Перегляд']};
function canDo(cap){ return (ROLE_RANK[ROLE]??0)>=(CAP_NEED[cap]??3); }
let Guide={tips:[],i:0,on:true,busy:false,shownAt:0}; // 🦉 сова-провідник (стан угорі - selectView його читає)
// 📈 Аналітика: фільтр (памʼятається в браузері), останні дані, сортування й «таблиця замість графіка»
let AnState={days:90,net:'all'}, AnData=null, AnSort={key:'created_at',dir:-1}, AnShown=30, AnTableView={};
let BestT=null, BestTAt=0;     // ⏰ найкращий час з власних даних (/api/best-times), 5 хв памʼяті
function owlEl(){ return $('owl'); } // hoisted - безпечно з selectView вище

async function api(path, opts){
  const r = await fetch('/api'+path, opts||{});
  if(!r.ok){
    // сервер віддає {error:"людський текст"} - показуємо саме його, а не сирий JSON зі статусом;
    // 402 = стеля витрат на AI (не «зламалось», а «ліміт») - код лишаємо в повідомленні для ясності
    // Якщо сервер дав {error:"…"} - це вже людський текст, і префікс «500:» перед ним лише лякає
    // («сервер зламався», хоча це, скажімо, стеля витрат). Статус лишаємо тільки для не-JSON відповідей.
    const t = await r.text(); let msg='', body=null;
    try{ body=JSON.parse(t); if(body&&body.error) msg=String(body.error); }catch(e){}
    // статус і тіло - на самій помилці: декому з викликів треба знати, ЩО саме відповів сервер
    // (напр. 409 «схоже на дубль» у розкладі - його можна свідомо підтвердити)
    const err=new Error(msg || (r.status+': '+t.slice(0,200))); err.status=r.status; err.body=body;
    throw err;
  }
  const ct = r.headers.get('content-type')||'';
  return ct.includes('json') ? r.json() : r.text();
}
// 🗓 постановка в розклад із запобіжником від дублів: сервер каже, з чим збіг (той самий час у ту саму
// мережу чи той самий текст), а людина вирішує - повторити свідомо чи обрати інакше
async function scheduleApi(path, method, body){
  const send=(b)=>api(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
  try{ return await send(body); }
  catch(e){ if(e.status===409&&e.body&&e.body.conflict&&confirm(e.message+'\n\nВсе одно поставити?')) return send(Object.assign({},body,{force:true})); throw e; }
}
// переписати текст поста через AI; новий текст ще ніхто не читав, тож сервер знімає пост із розкладу
async function regenPost(id,init){ const r=await api('/posts/'+id+'/regenerate',init); if(r.unscheduled) setTimeout(()=>flash('🗓 Текст новий - пост знято з розкладу, заплануй знову'),2400); return r; }
let _toastT; function flash(m){ const t=$('toast'); if(!t) return; t.textContent=m; t.classList.add('show'); clearTimeout(_toastT); _toastT=setTimeout(()=>t.classList.remove('show'),2300); }
// глобальний індикатор довгої AI-дії: aiBusy('що робимо…') на старті, aiDone() у finally.
// Лічильник дозволяє паралельні дії - банер зникає, коли завершилась остання.
let _aiN=0;
function aiBusy(label){ _aiN++; let b=$('aiBusy'); if(!b){ b=document.createElement('div'); b.id='aiBusy'; b.innerHTML='<span class="orb"></span><span id="aiBusyTxt"></span>'; document.body.appendChild(b); } const t=$('aiBusyTxt'); if(t) t.textContent=label||'AI працює…'; requestAnimationFrame(()=>b.classList.add('show')); }
function aiDone(){ _aiN=Math.max(0,_aiN-1); if(_aiN<1){ const b=$('aiBusy'); if(b) b.classList.remove('show'); } }

// ---------- тема ----------
const MOON='M21 12.8A9 9 0 1111.2 3a7 7 0 109.8 9.8z';
const SUN='M12 4V2M12 22v-2M4 12H2M22 12h-2M6 6L4.5 4.5M19.5 19.5L18 18M6 18l-1.5 1.5M19.5 4.5L18 6M12 8a4 4 0 100 8 4 4 0 000-8z';
function setTheme(t){ document.body.setAttribute('data-theme',t); localStorage.setItem('kg_theme',t); const ic=$('themeIcon'); if(ic) ic.setAttribute('d', t==='light'?MOON:SUN); }
$('themeToggle').onclick=()=>setTheme(document.body.getAttribute('data-theme')==='light'?'dark':'light');

// ---------- навігація ----------
const PAGES={today:['Сьогодні','Що виходить, що затвердити і що зробити зараз'],create:['Створення','Переглянь і затвердь готові пости'],publish:['Публікація','Запланований контент і календар'],brand:['Бренд і стратегія','Голос, візуал і цілі - вводяться раз, працюють всюди'],analytics:['Аналітика','Ефективність контенту і витрати'],settings:['Налаштування','Профіль, канали публікації та джерела'],tools:['Інструменти','Розширені й рідко вживані функції']};
// ---------- 📌 липка плашка розділу: вкладки + дії розділу переїжджають у неї ----------
// Вкладки кожного розділу ФІЗИЧНО переносяться у #phTabs (вузол той самий - обробники живі),
// тож не треба дублювати розмітку й переписувати всі setCTab/setPTab/setBTab/setSTab.
const VIEW_TABS={create:'cTabs',publish:'pubTabs',brand:'bTabs',settings:'sTabs'};
function mountViewTabs(v){
  const host=$('phTabs'); if(!host) return;
  // повертаємо попередні вкладки на їхнє місце в секції (щоб не загубились між перемиканнями)
  [...host.children].forEach(el=>{ const home=el._home; if(home) home.appendChild(el); else el.remove(); });
  const id=VIEW_TABS[v]; if(!id) return;
  const t=$(id); if(!t) return;
  if(!t._home) t._home=t.parentNode;   // запамʼятовуємо, куди вертати
  host.appendChild(t);
}
// поп-ап, що «виїжджає» з кнопки: панель фізично переїздить у нього й вертається назад при закритті
let PopOpen=null;
function closePop(){ if(!PopOpen) return;
  const { pop, bg, node, home, btn } = PopOpen; PopOpen=null;
  if(node&&home) home.appendChild(node);          // панель вертається у свій схований хост
  pop.remove(); bg.remove(); if(btn) btn.classList.remove('on');
}
function openPop(btn, hostId, title){
  const host=$(hostId); if(!host) return;
  const node=host.firstElementChild; if(!node) return;
  if(PopOpen&&PopOpen.hostId===hostId){ closePop(); return; }   // повторний клік = згорнути назад у кнопку
  closePop();
  const bg=document.createElement('div'); bg.className='popov-bg';
  const pop=document.createElement('div'); pop.className='popov';
  pop.innerHTML='<div class="popov-h"><b>'+esc(title)+'</b><button class="icon" id="popX" style="margin-left:auto" title="Закрити">✕</button></div><div id="popBody"></div>';
  document.body.appendChild(bg); document.body.appendChild(pop);
  pop.querySelector('#popBody').appendChild(node);
  PopOpen={ pop, bg, node, home:host, btn, hostId };
  btn.classList.add('on');
  // позиція: під кнопкою, вирівняно по правому краю кнопки, з утриманням у межах екрана
  const r=btn.getBoundingClientRect();
  const w=Math.min(560, window.innerWidth-20);
  pop.style.width=w+'px';
  pop.style.top=Math.min(window.innerHeight-60, r.bottom+8)+'px';
  pop.style.left=Math.max(10, Math.min(window.innerWidth-w-10, r.right-w))+'px';
  bg.onclick=closePop; pop.querySelector('#popX').onclick=closePop;
}
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&PopOpen) closePop(); });
// дії розділу праворуч у липкій плашці (для Публікації залежать від активної вкладки)
function renderViewActions(v){
  const box=$('phActions'); if(!box) return;
  closePop(); box.innerHTML='';
  if(v!=='publish') return;
  const isPlan=$('layPlan')&&$('layPlan').style.display!=='none'&&$('pubPlanHost')&&$('pubPlanHost').style.display!=='none';
  // Банк тепер ЖИВЕ лівою колонкою біля календаря (не попапом) - кнопки для нього тут нема;
  // попапами лишились лише панелі Плану, які справді потрібні раз на кілька днів.
  const btns=isPlan
    ? [['skeletonHost','📋 Скелет','Згенерувати скелет плану: горизонт, темп, теми'],
       ['rhythmHost','📡 Ритм каналів','Дні/час/формати публікацій по мережах'],
       ['evergreenHost','♻️ Вічнозелене','Хіти повертаються через тижні новим постом зі свіжим першим рядком']]
    : [];
  // план, ритм і вічнозелене веде редактор і вище - авторові й перегляду ці панелі нічого не дадуть зробити
  if(!canDo('publish')) btns.length=0;
  btns.forEach(([hostId,label,tip])=>{
    const b=document.createElement('button'); b.className='ghost'; b.title=tip; b.textContent=label;
    b.style.cssText='padding:6px 12px;font-size:12.5px';
    b.id='ph_'+hostId;
    b.onclick=()=>{ openPop(b,hostId,label.replace(/^\S+\s/,'')); if(hostId==='evergreenHost'&&PopOpen&&PopOpen.hostId===hostId) renderEvergreen(); };
    box.appendChild(b);
  });
}
// 🏦 згортання лівої колонки банку: стан памʼятається між сесіями (кому банк не треба - той його
// закрив раз і бачить весь календар; drag-drop не ламається, бо вузли лишаються в DOM)
function setBankFold(fold){
  const col=$('bankHost'), un=$('bankUnfold'); if(!col||!un) return;
  col.style.display=fold?'none':''; un.style.display=fold?'flex':'none';
  try{ localStorage.setItem('kg_bankfold', fold?'1':'0'); }catch(e){}
}
if($('bankFold')) $('bankFold').onclick=()=>setBankFold(true);
if($('bankUnfold')) $('bankUnfold').onclick=()=>setBankFold(false);
try{ setBankFold(localStorage.getItem('kg_bankfold')==='1'); }catch(e){}
// ---------- 🔗 маршрутизація: у кожного розділу й вкладки своя адреса (#/publish/plan) ----------
// Раніше стан жив лише у змінних + латка в localStorage, тож оновлення сторінки кидало на ДЕФОЛТНУ
// вкладку розділу (Публікація → завжди Календар, Бренд → завжди Голос), кнопка «назад» виходила із
// застосунку, а поділитись посиланням на конкретний екран було ніяк. Хеш-маршрути (а не History API)
// свідомо: не треба ні нового роуту на сервері, ні правок nginx, ні змін у OAuth-редіректах на /app.
const ROUTE_TABS={
  create:  { keys:['materials','posts','ideas','media'], set:(t)=>setCTab(t), get:()=>cTab },
  publish: { keys:['cal','plan'],                set:(t)=>setPTab(t), get:()=>pTab },
  brand:   { keys:['voice','visual','strat'],    set:(t)=>setBTab(t), get:()=>bTab },
  settings:{ keys:['profile','channels','sources','team'], set:(t)=>setSTab(t), get:()=>sTab },
};
const ROUTE_VIEWS=['today','create','publish','brand','analytics','settings','tools'];
function writeRoute(v,tab){
  if(_routeSilent) return;
  const h='#/'+v+(tab?'/'+tab:'');
  if(location.hash===h) return;
  location.hash=h; // саме hash (а не pushState): дає запис в історії, тож «назад» працює
}
// застосувати адресу до інтерфейсу. Ідемпотентна НАВМИСНО: writeRoute→hashchange→applyRoute не
// зациклюється, бо коли потрібний розділ/вкладка вже активні, функція нічого не робить.
function applyRoute(){
  const parts=(location.hash||'').replace(/^#\/?/,'').split('/').filter(Boolean);
  const v=parts[0]||'', tab=parts[1]||'';
  // 🔗 deep-link на КОНКРЕТНИЙ пост: `#/post/<id>` відкриває його в композері. Саме це дає лінкам
  // з бота («сценарій готовий», «пост залетів») вести прямо в потрібний пост, а не просто «в застосунок».
  if(v==='post'&&parts[1]){
    if(_cmpOpenId===parts[1]) return true;             // уже відкритий - нічого не робимо (ідемпотентність)
    // розділ під композером перемикаємо МОВЧКИ: адресу тримає сам композер, інакше selectView
    // перезаписав би її на #/create/posts і лінк на пост загубився б
    _routeSilent=true; try{ selectView('create','posts'); } finally { _routeSilent=false; }
    const pid=parts[1];
    bootReady.then(()=>{ if(_cmpOpenId!==pid&&typeof openComposer==='function') openComposer(pid); });
    return true;
  }
  // 🔗 deep-link на КОНКРЕТНИЙ матеріал: `#/material/<id>` веде з бота прямо в той запис щоденника.
  // Фільтри стрічки скидаємо НАВМИСНО: якщо активний фільтр за типом чи стрічкою, потрібний матеріал
  // просто не потрапив би в список, і лінк привів би у порожній екран.
  if(v==='material'&&parts[1]){ const mid=parts[1]; bootReady.then(()=>openMaterialDeep(mid)); return true; }
  // 💬 з бота «🌐 Усі в кабінеті»: «Сьогодні» і одразу вікно коментарів
  if(v==='comments'){ _routeSilent=true; try{ selectView('today'); } finally { _routeSilent=false; }
    bootReady.then(()=>{ if(!document.querySelector('.cmModal')) openComments(); history.replaceState(null,'','#/today'); }); return true; }
  if(!ROUTE_VIEWS.includes(v)) return false;
  if(v!==curView) selectView(v,tab||undefined);
  else if(tab){ const r=ROUTE_TABS[v]; if(r&&r.keys.includes(tab)&&r.get()!==tab) r.set(tab); }
  return true;
}
window.addEventListener('hashchange',applyRoute);
function selectView(v,tab){
  if(v==='sources'){ v='settings'; tab=tab||'sources'; } // джерела живуть у Налаштуваннях
  if(v==='strategy'){ v='brand'; tab=tab||'strat'; }     // Стратегія злита з Брендом («Бриф і цілі»)
  document.querySelectorAll('.navitem').forEach(x=>x.classList.toggle('active',x.dataset.view===v));
  document.querySelectorAll('.viewsec').forEach(x=>x.classList.toggle('active',x.dataset.view===v));
  const p=PAGES[v]||['','']; $('pageTitle').textContent=p[0]; $('pageSub').textContent=p[1];
  mountViewTabs(v); renderViewActions(v);        // вкладки й дії розділу - у липку плашку
  $('genPostsBtn').style.display='inline-flex'; // «＋ Додати матеріал» доступна з будь-якого розділу
  if(v==='today') loadToday();
  if(v==='analytics') loadAnalytics();
  if(v==='publish'){ loadPublish(); loadPlan(); }
  if(v==='create') loadStudioPosts();
  if(v==='settings'){ loadAccount(); loadPlans(); }
  if(v==='tools'){ loadAbTest(); loadLinks(); } // каталог моделей тягнеться раз (див. _abReady)
  if(typeof loadTasks==='function') loadTasks();
  curView=v; if(typeof renderTaskStrip==='function') renderTaskStrip(v);
  // вкладку застосовуємо ПІСЛЯ перемикання розділу (setXTab покладеться на curView), і лише якщо
  // вона валідна для цього розділу; інакше лишається та, що була (або дефолтна)
  const r=ROUTE_TABS[v];
  if(r&&tab&&r.keys.includes(tab)&&r.get()!==tab) r.set(tab);
  else writeRoute(v, r?r.get():'');
  try{ localStorage.setItem('kg_view', v); }catch(e){} // фолбек, коли відкривають /app без адреси
  // сова перепозиціонується під поточну ціль підказки після зміни розділу (макет змінився)
  try{ if(Guide&&Guide.on&&Guide.tips.length&&owlEl()&&owlEl().style.display!=='none'){ const t=Guide.tips[Guide.i]; if(t&&$('owlBubble').style.display!=='none'){ const p=owlPosition(t.target); $('owlBubble').classList.toggle('below',p==='below'); } } }catch(e){}
}
function go(v){ selectView(v); }
document.querySelectorAll('.navitem').forEach(n=>n.onclick=()=>selectView(n.dataset.view));

// ---------- вкладки Бренду (Голос/Візуал) і Налаштувань (Профіль/Канали/Джерела) ----------
function setBTab(b){
  bTab=b; if(curView==='brand') writeRoute('brand',b);
  document.querySelectorAll('#bTabs .tab').forEach(x=>x.classList.toggle('on',x.dataset.btab===b));
  if($('brandVoice')) $('brandVoice').style.display=b==='voice'?'':'none';
  if($('brandVisual')) $('brandVisual').style.display=b==='visual'?'':'none';
  if($('brandStratHost')) $('brandStratHost').style.display=b==='strat'?'':'none';
  if(b==='visual'){ try{ loadBroll(); }catch(e){} try{ loadMontageStyle(); }catch(e){} }
}
// переселення розділу «Стратегія» у вкладку Бренду (вузол той самий - обробники живі)
(function(){ const host=$('brandStratHost'), sec=document.querySelector('.viewsec[data-view="strategy"]');
  if(host&&sec){ while(sec.firstChild) host.appendChild(sec.firstChild); sec.remove(); } })();
document.querySelectorAll('#bTabs .tab').forEach(x=>x.onclick=()=>setBTab(x.dataset.btab));
function setSTab(s){
  sTab=s; if(curView==='settings') writeRoute('settings',s);
  document.querySelectorAll('#sTabs .tab').forEach(x=>x.classList.toggle('on',x.dataset.stab===s));
  const M={profile:'setProfile',channels:'setChannels',sources:'setSources',team:'setTeam'};
  for(const k in M){ const el=$(M[k]); if(el) el.style.display=k===s?'':'none'; }
  if(s==='team') loadTeam();
}
document.querySelectorAll('#sTabs .tab').forEach(x=>x.onclick=()=>setSTab(x.dataset.stab));

// ---------- меню під аватаром ----------
(function(){
  const av=$('avatar'), um=$('userMenu'); if(!av||!um) return;
  const close=()=>{ um.style.display='none'; };
  av.onclick=(e)=>{ e.stopPropagation(); um.style.display=um.style.display==='none'?'':'none'; };
  document.addEventListener('click',(e)=>{ if(um.style.display!=='none' && !um.contains(e.target) && e.target!==av) close(); });
  um.querySelectorAll('.umitem[data-um]').forEach(it=>it.onclick=()=>{ close(); selectView('settings'); setSTab({profile:'profile',channels:'channels',sources:'sources',team:'team'}[it.dataset.um]); });
  // 🧰 Інструменти: окремий розділ з розширеними функціями (конвеєр, промт, GDrive, транскрибатори)
  const tools=$('umTools'); if(tools) tools.onclick=()=>{ close(); selectView('tools'); };
  // 🦉 «Помічник Розум» у меню - обробник навішується в owlInit (щоб не викликати до визначення)
})();

// ---------- розділ «Інструменти»: переселення розширених панелей з Джерел (вузли ті самі - обробники живі) ----------
(function(){
  const mv=(innerId,hostId)=>{ const el=$(innerId), host=$(hostId); if(!el||!host) return null; const p=el.closest('.panel'); if(p){ const g=p.parentElement; host.appendChild(p); if(g&&g.classList.contains('grid2')&&g.children.length<2) g.style.display='block'; } return p; };
  mv('gdStatus','toolsGdriveHost');   // 📁 Google Drive - просунута інтеграція, щоденним Джерелам не потрібна
  mv('ffKey','toolsTransHost');       // 🎙 Транскрибація (Fireflies) - підключається раз
  mv('mtUrl','toolsTransHost');       // 🎤 свій транскрибатор (Vymova) - поруч, це той самий сценарій
  const tp=$('toolsPipeline'); if(tp) tp.onclick=()=>{
    if(!PRO){ flash('Конвеєр - інструмент режиму PRO (перемкни в меню акаунта)'); return; }
    selectView('create'); setLayout('pipeline'); };
})();

// ---------- layout switcher (Студія/Конвеєр/Інбокс) ----------
// ---------- задачі / бал заповнення (гейміфікація) ----------
let _lastScore=-1;
async function loadTasks(){ try{ const d=await api('/tasks'); window._tasks=d.tasks||[]; window._ctx=d.context||{}; try{ renderCtxBadge(d.context); }catch(e){} const v=$('scoreVal'); if(v)v.textContent=d.score+'%'; const sp=$('scorePill'); if(sp){ sp.style.color=d.score>=80?'var(--brand)':(d.score>=40?'var(--amber)':'var(--muted)'); sp.style.borderColor=d.score>=80?'var(--brand)':'var(--line2)'; } if(_lastScore>=0 && d.score>_lastScore) flyPoints('+'+(d.score-_lastScore)+'%'); _lastScore=d.score; const bySec={}; (d.tasks||[]).forEach(t=>{ if(!t.done) bySec[t.section]=(bySec[t.section]||0)+1; }); document.querySelectorAll('.navitem[data-view]').forEach(it=>{ const s=it.dataset.view; let b=it.querySelector('.navbadge'); const n=bySec[s]||0; if(!b){ b=document.createElement('span'); b.className='navbadge'; it.appendChild(b); } b.textContent=n||''; b.style.display=n?'inline-flex':'none'; }); renderTaskStrip(curView); }catch(e){} }
function flyPoints(txt){ const sp=$('scorePill'); if(!sp) return; const r=sp.getBoundingClientRect(); const el=document.createElement('div'); el.textContent=txt; el.style.cssText='position:fixed;left:'+(r.left+r.width/2)+'px;top:'+r.top+'px;transform:translateX(-50%);font-weight:800;color:var(--brand);font-size:16px;z-index:90;pointer-events:none;transition:top 1.1s ease,opacity 1.1s ease'; document.body.appendChild(el); requestAnimationFrame(()=>{ el.style.top=(r.top-48)+'px'; el.style.opacity='0'; }); setTimeout(()=>el.remove(),1200); try{ sp.animate([{transform:'scale(1)'},{transform:'scale(1.18)'},{transform:'scale(1)'}],{duration:480}); }catch(e){} }
function openTasksModal(){ const tasks=window._tasks||[]; const SECN={create:'Створення',publish:'Публікація',brand:'База бренду',strategy:'Стратегія',sources:'Джерела',settings:'Налаштування',analytics:'Аналітика'}; const order=['brand','strategy','settings','sources','create','publish']; const bySec={}; tasks.forEach(t=>{ (bySec[t.section]=bySec[t.section]||[]).push(t); }); const done=tasks.filter(t=>t.done).length;
  let html='<div class="modal-card" style="max-width:560px;padding:22px;max-height:86vh;overflow:auto"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><b style="font-size:18px">🚀 Налаштування профілю</b><button class="icon" id="tkX" style="margin-left:auto">✕</button></div><div class="hint" style="margin-bottom:8px">Виконано '+done+' із '+tasks.length+' - що більше, то кращі пости.</div>';
  // 🔴 ПЕРШИМ РЯДКОМ - розшифровка червоної точки біля відсотка. Сама по собі вона нічого не пояснює:
  // людина бачить тривожний маркер і не знає ні що він означає, ні куди йти (фідбек Олега).
  const ctx=window._ctx||{};
  if(ctx.critical) html+='<div style="display:flex;align-items:center;gap:11px;padding:12px 13px;margin-bottom:6px;border:1px solid var(--danger);border-radius:11px;background:var(--danger-soft)">'
    +'<span style="font-size:15px">🔴</span><div style="flex:1;min-width:0"><div style="font-weight:700;font-size:13.5px">Червона точка: у базі бренду '+ctx.critical+' суперечність(і)</div>'
    +'<div style="font-size:12.5px;color:var(--ink2);margin-top:2px">Поля, з яких збирається промт, заперечують одне одному - через це пости виходять слабкішими, скільки б задач ти не виконав.</div></div>'
    +'<button class="primary" id="tkCtx" style="padding:6px 12px;font-size:12.5px;flex:none">Перевірити</button></div>';
  order.concat(Object.keys(bySec).filter(s=>!order.includes(s))).forEach(sec=>{ const list=bySec[sec]; if(!list) return; html+='<div style="font-weight:700;font-size:12.5px;color:var(--muted);margin:12px 0 4px;text-transform:uppercase;letter-spacing:.03em">'+(SECN[sec]||sec)+'</div>'; list.forEach(t=>{ html+='<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)"><span style="width:22px;height:22px;border-radius:50%;flex:none;display:grid;place-items:center;font-size:12px;'+(t.done?'background:var(--brand);color:#fff':'border:2px solid var(--line2);color:var(--faint)')+'">'+(t.done?'✓':'')+'</span><div style="flex:1;font-size:13.5px;'+(t.done?'color:var(--faint);text-decoration:line-through':'')+'">'+esc(t.label)+'</div><span style="font-size:12px;color:var(--muted)">+'+t.points+'</span>'+(t.done?'':(t.id==='plans'?'<button class="ghost tkAck" data-key="seen_plans" style="padding:5px 10px;font-size:12px">Зрозуміло</button>':'<button class="ghost tkGo" data-sec="'+(t.id==='transcriber'||t.id==='gdrive'?'tools':t.id==='media'?'create/media':t.section)+'" style="padding:5px 10px;font-size:12px">Перейти</button>'))+'</div>'; }); });
  html+='</div>'; const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='75'; ov.innerHTML=html; document.body.appendChild(ov); const close=()=>ov.remove(); ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#tkX').onclick=close;
  const ctxBtn=ov.querySelector('#tkCtx'); if(ctxBtn) ctxBtn.onclick=()=>{ close(); selectView('brand'); setBTab('voice');
    setTimeout(()=>{ const p=$('ctxPanel'); if(p) p.scrollIntoView({behavior:'smooth',block:'center'}); const r=$('ctxRun'); if(r) r.click(); },300); }; ov.querySelectorAll('.tkGo').forEach(b=>b.onclick=()=>{ close(); const [v,tb]=b.dataset.sec.split('/'); selectView(v,tb); }); ov.querySelectorAll('.tkAck').forEach(b=>b.onclick=async()=>{ try{ await api('/tasks/ack',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:b.dataset.key})}); close(); loadTasks(); }catch(e){} }); }
if($('scorePill')) $('scorePill').onclick=openTasksModal;
const TASK_TARGET={brand:'#mkt',voice:'#tov',pains:'#painPoints',goal:'#goalChips',plan:'#planGenBtn',chan1:'#tgSharedBox',chan2:'#mtConnect',bot:'#tgSharedBox',transcriber:'#ffKey',plans:'#planPro',gdrive:'#gdConnect',source:'#rssUrl',media:'#mediaFile',strategy:'#genStrat',gen10:'#genPostsBtn',approve:'#genPostsBtn',schedule:'#bank',publish:'#bank'};
const _tdismiss=new Set(); const _tidx={};
function highlightTarget(sel){ if(sel==='#mediaFile'&&curView==='create'&&cTab!=='media') setCTab('media'); const el=sel&&document.querySelector(sel); if(!el||!el.offsetParent) return; el.scrollIntoView({behavior:'smooth',block:'center'}); el.classList.add('thl'); setTimeout(()=>el.classList.remove('thl'),2200); }
// стан контексту поруч зі шкалою налаштування: детермінований шар безкоштовний, тож критичні
// суперечності видно ще до того, як людина здогадається натиснути «Перевірити»
function renderCtxBadge(c){
  const n=(c&&c.critical)||0, tot=(c&&c.total)||0;
  const b=$('ctxBadge');
  if(b){ b.style.display=tot?'inline':'none'; b.style.color=n?'var(--danger)':'var(--amber)';
    b.textContent=tot?(n?('🔴 '+n+' критичних'):('🟠 '+tot+' зауваж.')):''; }
  const sp=$('scorePill');
  if(sp){ let d=sp.querySelector('.ctxdot');
    if(n&&!d){ d=document.createElement('span'); d.className='ctxdot'; d.textContent='🔴';
      d.title='У базі бренду є суперечності, через які пости виходять слабкішими. Бренд → Голос → «Перевірка контексту»';
      d.style.cssText='margin-left:5px;font-size:10px'; sp.appendChild(d); }
    else if(!n&&d) d.remove(); }
}
function renderTaskStrip(view){ const strip=$('taskStrip'); if(!strip) return; const all=(window._tasks||[]).filter(t=>t.section===view && !t.done && !_tdismiss.has(t.id)); if(!all.length){ strip.style.display='none'; strip.innerHTML=''; return; } let i=_tidx[view]||0; if(i>=all.length) i=0; _tidx[view]=i; const t=all[i]; const tgt=TASK_TARGET[t.id]; strip.style.display='flex'; strip.className='tstrip'; strip.innerHTML='<span style="font-size:16px">💡</span><div style="flex:1;min-width:0"><b>'+esc(t.label)+'</b> <span style="color:var(--brand);font-weight:700">+'+t.points+'</span></div>'+(tgt?'<button class="ghost" id="tsShow" style="padding:5px 11px;font-size:12.5px">Показати</button>':'')+(all.length>1?'<button class="icon" id="tsPrev" title="Попередня">◀</button><span style="font-size:12px;color:var(--muted)">'+(i+1)+'/'+all.length+'</span><button class="icon" id="tsNext" title="Наступна">▶</button>':'')+'<button class="icon" id="tsX" title="Сховати">✕</button>'; const q=(s)=>strip.querySelector(s); if(q('#tsShow')) q('#tsShow').onclick=()=>highlightTarget(tgt); if(q('#tsPrev')) q('#tsPrev').onclick=()=>{ _tidx[view]=(i-1+all.length)%all.length; renderTaskStrip(view); }; if(q('#tsNext')) q('#tsNext').onclick=()=>{ _tidx[view]=(i+1)%all.length; renderTaskStrip(view); }; q('#tsX').onclick=()=>{ _tdismiss.add(t.id); renderTaskStrip(view); }; }
function loadPlans(){ const lite=$('planLiteBtn'), pro=$('planProBtn'); if(!pro) return;
  if(PRO){ pro.textContent='✓ Активно - вимкнути'; pro.className='ghost'; if(lite){ lite.textContent='Обрати Lite'; lite.className='ghost'; } }
  else { pro.textContent='Перейти на ПРО'; pro.className='primary'; if(lite){ lite.textContent='Поточний'; lite.className='ghost'; } }
  api('/tasks/ack',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'seen_plans'})}).then(()=>{ if(typeof loadTasks==='function') loadTasks(); }).catch(()=>{});
}
if($('planProBtn')) $('planProBtn').onclick=async()=>{ try{ const next=PRO?'0':'1'; await saveSetting('pro',next); PRO=(next==='1'); if(typeof updateProUI==='function') updateProUI(); loadPlans(); if(typeof loadTasks==='function') loadTasks(); flash(PRO?'ПРО увімкнено ✓':'ПРО вимкнено'); if(!PRO&&$('layPipeline')&&$('layPipeline').style.display!=='none') setLayout('studio'); }catch(e){ flash('⚠ '+e.message); } };
if($('planLiteBtn')) $('planLiteBtn').onclick=async()=>{ if(!PRO) return; try{ await saveSetting('pro','0'); PRO=false; if(typeof updateProUI==='function') updateProUI(); loadPlans(); if(typeof loadTasks==='function') loadTasks(); flash('Lite активний'); if($('layPipeline')&&$('layPipeline').style.display!=='none') setLayout('studio'); }catch(e){} };
// ---------- конвеєр Створення: Матеріали → План → Чорновики ----------
function setCTab(t){
  if(t==='plan'){ selectView('publish'); setPTab('plan'); return; } // План переїхав у Публікацію (хаб календаря)
  cTab=t;
  if(curView==='create') writeRoute('create',t);
  try{ localStorage.setItem('kg_ctab', t); }catch(e){} // фолбек, коли відкривають /app без адреси
  document.querySelectorAll('#cTabs .tab').forEach(x=>x.classList.toggle('on',x.dataset.ctab===t));
  const show=(id,on)=>{ const el=$(id); if(el) el.style.display=on?'':'none'; };
  show('layMaterials',t==='materials');
  show('layIdeas',t==='ideas');
  show('layMedia',t==='media');
  const posts=t==='posts';
  show('layStudio',posts&&curLayout==='studio'); show('layPipeline',posts&&curLayout==='pipeline');
  const H={materials:'Стрічка сировини - все, з чого можна зробити пост',posts:'Переглянь, відредагуй, затвердь',ideas:'Банк ідей: з бота, AI-продовжень і твої власні - пост у 1 тап',media:'Фото й відео бренду: що вже вийшло й куди, назви, архів'};
  $('layoutHint').textContent=H[t]||''; if($('pageSub')) $('pageSub').textContent=H[t]||'';
  if(t==='materials') loadMaterials();
  if(t==='ideas') loadIdeasTab();
  if(t==='media') loadMedia();
}
// ---- вкладки Публікації: Календар | План і ритм (layPlan фізично переїздить сюди при старті) ----
function setPTab(t){
  pTab=t; if(curView==='publish') writeRoute('publish',t);
  document.querySelectorAll('#pubTabs .tab').forEach(x=>x.classList.toggle('on',x.dataset.ptab===t));
  if($('pubCal')) $('pubCal').style.display=t==='cal'?'':'none';
  const host=$('pubPlanHost'); if(host) host.style.display=t==='plan'?'':'none';
  const lp=$('layPlan'); if(lp) lp.style.display=t==='plan'?'':'none';
  if(t==='plan'){ loadPlan(); try{ renderRhythm(); }catch(e){} try{ renderPlanNets(); }catch(e){} }
  // кнопки в липкій плашці різні для Календаря (🏦 Банк) і Плану (📋 Скелет, 📡 Ритм)
  try{ renderViewActions('publish'); }catch(e){}
}
document.querySelectorAll('#pubTabs .tab').forEach(x=>x.onclick=()=>setPTab(x.dataset.ptab));
// переселення панелі плану в хаб Публікації (обробники лишаються живими - вузол той самий)
(function(){ const host=$('pubPlanHost'), lp=$('layPlan'); if(host&&lp) host.appendChild(lp); })();
document.querySelectorAll('#cTabs .tab').forEach(x=>x.onclick=()=>setCTab(x.dataset.ctab));
function setLayout(l,keepTab){
  curLayout=l;
  if(!keepTab&&cTab!=='posts') setCTab('posts');
  const map={studio:'layStudio',pipeline:'layPipeline',inbox:'layInbox'};
  for(const k in map){ const el=$(map[k]); if(el) el.style.display = (k===l&&cTab==='posts')?'':'none'; }
  document.querySelectorAll('#layoutTabs .tab').forEach(t=>t.classList.toggle('on',t.dataset.lay===l));
}
function updateProUI(){
  const sl=$('segLite'), sp=$('segPro');
  if(sl&&sp){ sl.classList.toggle('on',!PRO); sp.classList.toggle('on',PRO); }
  if($('avProBadge')) $('avProBadge').style.display=PRO?'':'none';
  if($('umPro')) $('umPro').style.display=PRO?'':'none';
  document.querySelectorAll('.proonly').forEach(el=>el.style.display=PRO?'':'none');
  const lt=$('layoutTabs'); if(lt) lt.style.display='none'; // Конвеєр живе в аватар-меню «🧰 Інструменти», вкладки сховані назавжди
  if(!PRO && curLayout==='pipeline') setLayout('studio');
  if(cTab==='plan' && typeof loadPlan==='function') loadPlan(); // Lite↔PRO змінює канал скелета (all↔telegram) - перезавантажуємо
  // рілс-кнопки (🎬/🎞/▶️/📤) вшиті в розмітку карток - перерендер після перемикання режиму
  try{ if(typeof renderMaterials==='function') renderMaterials(); }catch(e){}
  try{ if(typeof renderStudio==='function') renderStudio(); }catch(e){}
}
// просте перемикання Lite/PRO (тарифи будуть поповненням токенів окремо)
async function setMode(pro){ try{ await saveSetting('pro',pro?'1':'0'); PRO=pro; updateProUI(); flash(pro?'Режим PRO - усі інструменти відкрито ⚡':'Режим Lite - тільки головне'); }catch(e){ flash('⚠ '+e.message); } }
if($('segLite')) $('segLite').onclick=()=>{ if(PRO) setMode(false); };
if($('segPro')) $('segPro').onclick=()=>{ if(!PRO) setMode(true); };
document.querySelectorAll('#layoutTabs .tab').forEach(t=>t.onclick=()=>setLayout(t.dataset.lay));
$('toStudio').onclick=()=>setLayout('studio');

// ---------- МАТЕРІАЛИ: стрічка сировини ----------
let Mats=[], MatFilter='Усі', MatFeedFilter=null, MatOpen=null, Ideas=[];
// повний текст розгорнутого матеріалу - в кеші, а не лише в DOM: паралельний loadMaterials (старт,
// перехід вкладкою) перемальовував стрічку, і текст назавжди ставав спінером
const MatFull={};
function fillMatFull(){ const id=MatOpen; const el=$('matFull'); if(!id||!el) return;
  if(MatFull[id]!=null){ el.textContent=MatFull[id]; return; }
  api('/materials/'+id).then(f=>{ MatFull[id]=f.transcript||''; const e2=$('matFull'); if(e2&&MatOpen===id) e2.textContent=MatFull[id]; })
    .catch(()=>{ const e2=$('matFull'); if(e2&&MatOpen===id) e2.textContent='Не вдалося завантажити текст - спробуй ще раз.'; }); }
const MAT_TYPE={mcp:'🔌 З Claude',bot:'🤖 З бота',manual:'✍️ Нотатка',rss:'📡 RSS',fireflies:'🎙 Транскрипт',grain:'🎙 Транскрипт',meetgeek:'🎙 Транскрипт',gdrive:'📁 Drive',brand:'✨ Бренд',plan:'📅 План',idea:'💡 Ідея',diary:'📔 Щоденник',meeting:'🎤 Зустріч'};
async function loadMaterials(){ try{ const r=await api('/materials'); Mats=r.materials||[]; }catch(e){ Mats=[]; } try{ const ib=await api('/ideas'); Ideas=ib.ideas||[]; }catch(e){ Ideas=[]; } renderMaterials(); updateCounts(); }
function matType(m){ return MAT_TYPE[m.origin]||m.origin; }
function renderMaterials(){
  const feed=$('matFeed'); if(!feed) return;
  const types=['Усі',...new Set(Mats.map(matType))];
  const ft=$('matFilters'); if(ft){ let html=types.map(t=>{ const n=t==='Усі'?Mats.length:Mats.filter(m=>matType(m)===t).length; return '<div class="ftab'+(MatFilter===t?' on':'')+'" data-mf="'+esc(t)+'">'+esc(t)+' <span style="opacity:.6">'+n+'</span></div>'; }).join('');
    // (Банк ідей переїхав у власну вкладку «💡 Ідеї» - чіп звідси прибрано)
    // другий ряд: фільтр за КОНКРЕТНОЮ стрічкою («ця інста / ця тема новин / той телеграм»)
    const feeds={}; Mats.forEach(m=>{ if(m.feed_id&&!feeds[m.feed_id]) feeds[m.feed_id]=(typeof rssNiceUrl==='function'&&m.feed_url&&rssNiceUrl({url:m.feed_url})!==m.feed_url)?rssNiceUrl({url:m.feed_url}):(m.feed_title||'стрічка'); });
    if(Object.keys(feeds).length) html+='<div style="flex-basis:100%;height:0"></div>'+Object.entries(feeds).map(([id,t])=>{ const n=Mats.filter(m=>m.feed_id===id).length; const lbl=String(t).length>26?String(t).slice(0,24)+'…':t; return '<div class="ftab'+(MatFeedFilter===id?' on':'')+'" data-mff="'+id+'" title="'+esc(String(t))+'">'+esc(lbl)+' <span style="opacity:.6">'+n+'</span></div>'; }).join('');
    ft.style.flexWrap='wrap';
    ft.innerHTML=html;
    ft.querySelectorAll('[data-mf]').forEach(x=>x.onclick=()=>{ MatFilter=x.dataset.mf; MatFeedFilter=null; renderMaterials(); });
    ft.querySelectorAll('[data-mff]').forEach(x=>x.onclick=()=>{ MatFeedFilter=MatFeedFilter===x.dataset.mff?null:x.dataset.mff; renderMaterials(); }); }
  let show=MatFilter==='Усі'?Mats:Mats.filter(m=>matType(m)===MatFilter);
  if(MatFeedFilter) show=show.filter(m=>m.feed_id===MatFeedFilter);
  if(!show.length){ feed.innerHTML='<div class="empty" style="padding:20px">Порожньо. Додай матеріал кнопкою вище - або підключи RSS/транскрибатор у «Джерелах», нове зʼявиться тут само.</div>'; return; }
  feed.innerHTML=show.map(m=>{
    const open=MatOpen===m.id;
    const match=m.slot_id?'<span class="ptag" style="color:var(--amber);border-color:var(--amber)">🏷 підходить: '+esc(m.slot_rubric||'')+' · '+esc(String(m.slot_date||'').slice(5,10))+'</span>':'';
    const score=m.ai_score?'<span class="ptag" title="'+esc(m.ai_score_why||'AI-оцінка цікавості для твоєї аудиторії')+'" style="'+(m.ai_score>=8?'color:var(--brand);border-color:var(--brand);font-weight:700':(m.ai_score>=5?'color:var(--amber);border-color:var(--amber)':'color:var(--faint)'))+'">⭐ '+m.ai_score+'/10</span>':'';
    return '<div data-mat="'+m.id+'" style="padding:13px 18px;border-bottom:1px solid var(--line);background:'+(open?'var(--surface2)':'transparent')+'">'
      +'<div class="matHead" style="cursor:pointer">'
        +'<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span class="ptag">'+esc(matType(m))+'</span><b style="font-size:14px;flex:1;min-width:180px">'+esc(m.title||'Без назви')+'</b>'+score+match+'<span style="font-size:11.5px;color:var(--faint)">'+new Date(m.created_at).toLocaleDateString('uk')+' · '+(m.chars||0)+' симв.</span></div>'
        +'<div style="font-size:12.5px;color:var(--muted);margin-top:4px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">'+esc(m.preview||'')+'</div>'
      +'</div>'
      +(open?'<div id="matFull" style="margin-top:10px;background:var(--bg);border:1px solid var(--line);border-radius:11px;padding:12px 14px;font-size:13px;line-height:1.6;color:var(--ink2);white-space:pre-wrap;max-height:300px;overflow:auto"><span class="spin"></span></div>'
        +'<div class="btnrow need-draft" style="margin-top:10px;flex-wrap:wrap"><button class="primary" data-ma="post">✨ Створити пост</button><button class="ghost" data-ma="series">⚡ Серія (~6 постів)</button><button class="ghost" data-ma="ideas">💡 Витягнути ідеї</button>'+(PRO?'<button class="ghost" data-ma="reels">🎬 Сценарій Reels</button>':'')+(PRO&&(m.chars||0)>800?'<button class="ghost" data-ma="slices" title="Довгий матеріал → 5-7 самостійних сценаріїв Reels, тиждень відео-контенту">🎞 Нарізка на рілси</button>':'')+'<button class="ghost need-publish" data-ma="del" style="margin-left:auto;color:var(--danger)">🗑 Прибрати</button></div>':'')
      +'</div>';
  }).join('');
  feed.querySelectorAll('[data-mat]').forEach(row=>{
    const id=row.dataset.mat;
    row.querySelector('.matHead').onclick=()=>{ MatOpen=MatOpen===id?null:id; renderMaterials(); };
    row.querySelectorAll('[data-ma]').forEach(b=>b.onclick=async(ev)=>{ ev.stopPropagation(); const a=b.dataset.ma;
      if(a==='del'){ if(!confirm('Прибрати матеріал зі стрічки?')) return; try{ await api('/materials/'+id+'/archive',{method:'POST'}); await loadMaterials(); }catch(e){ flash('⚠ '+e.message); } return; }
      if(a==='post'){ aiBusy('✨ Створюю пост з матеріалу…'); setCTab('posts'); setLayout('studio');
        try{ await api('/materials/'+id+'/posts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({})}); await loadStudioPosts(); flash('Готово - пост у стрічці ✓'); }catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } return; }
      if(a==='series'){ if(!confirm('Нарізати матеріал на серію з ~6 постів? Кожен - окремий тейк зі своїм кутом і гачком.')) return;
        aiBusy('⚡ Нарізаю матеріал на серію постів…'); setCTab('posts'); setLayout('studio');
        try{ const r=await runAiJob('/materials/'+id+'/series',{}); await loadStudioPosts(); flash('Серія готова - '+(r.count||0)+' постів у Чорновиках ✓'); }catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } return; }
      if(a==='reels'){ const sec=await askReelLen('🎬 Сценарій Reels'); if(!sec) return;
        aiBusy('🎬 Пишу сценарій Reels з матеріалу…'); setCTab('posts'); setLayout('studio');
        try{ await api('/materials/'+id+'/reels',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({targetSec:sec})}); await loadStudioPosts(); flash('Сценарій Reels у Чорновиках ✓'); }catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } return; }
      if(a==='slices'){ const sec=await askReelLen('🎞 Нарізка на 5-7 рілсів'); if(!sec) return;
        aiBusy('🎞 Нарізаю на сценарії Reels (порядок на тиждень)…'); setCTab('posts'); setLayout('studio');
        try{ const r=await api('/materials/'+id+'/reel-slices',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({targetSec:sec})}); await loadStudioPosts(); flash('Нарізка готова - '+(r.count||0)+' сценаріїв 🎬 у Чорновиках, у порядку на тиждень ✓'); }catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } return; }
      if(a==='ideas'){ openMaterialIdeas(id); }
    });
  });
  fillMatFull();
}
// Відкрити конкретний матеріал за адресою `#/material/<id>` (лінк «🌐 Перейти» з бота).
// Стрічка може бути ще не завантажена (перехід із зовнішнього посилання одразу після старту),
// тому спершу тягнемо матеріали, і лише тоді розгортаємо потрібний.
async function openMaterialDeep(id){
  selectView('create','materials');
  MatFilter='Усі'; MatFeedFilter=null; MatOpen=id;
  if(!Mats.length){ try{ await loadMaterials(); }catch(e){} }
  MatOpen=id; renderMaterials();
  const row=document.querySelector('[data-mat="'+id+'"]');
  if(!row){ flash('Матеріал не знайдено - можливо, його прибрали зі стрічки'); return; }
  row.scrollIntoView({behavior:'smooth',block:'center'});
  row.classList.add('thl'); setTimeout(()=>row.classList.remove('thl'),2200);
}
// вкладка «💡 Ідеї» (Створення): банк ідей окремою адресою - з бота, AI-продовжень і власних
async function loadIdeasTab(){
  const feed=$('ideaBankFeed'); if(!feed) return;
  try{ const ib=await api('/ideas'); Ideas=ib.ideas||[]; }catch(e){ Ideas=[]; }
  const cnt=$('ideaTabCount'); if(cnt) cnt.textContent=Ideas.length||'';
  renderIdeaBank(feed);
}
async function refreshIdeaViews(){ await loadMaterials(); if(cTab==='ideas') await loadIdeasTab(); }
function bindIbAdd(){ const b=$('ibAdd'); if(b) b.onclick=async()=>{ const t=prompt('Нова ідея (1 рядок):'); if(!t||!t.trim()) return; try{ await api('/ideas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:t.trim()})}); await refreshIdeaViews(); }catch(e){ flash('⚠ '+e.message); } }; }
function renderIdeaBank(feed){
  const addBtn='<div style="padding:12px 18px;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:10px"><span style="font-size:12.5px;color:var(--muted)">Готові концепти постів. Витягуються в Telegram-боті командою /idea.</span><button class="ghost need-draft" id="ibAdd" style="margin-left:auto">＋ Додати ідею</button></div>';
  if(!Ideas.length){ feed.innerHTML=addBtn+'<div class="empty" style="padding:20px">Банк порожній. Додай ідею вручну - або вони зʼявляться сюди з Telegram-бота.</div>'; bindIbAdd(); return; }
  feed.innerHTML=addBtn+Ideas.map(it=>{
    const tag=(s,c)=>'<span class="ptag"'+(c?' style="color:'+c+';border-color:'+c+'"':'')+'>'+s+'</span>';
    const meta=(it.rubric?tag('🏷 '+esc(it.rubric)):'')+(it.origin==='bot'?tag('🤖 з Telegram','var(--tg)'):'')+(it.origin==='ai'?tag('✨ AI'):'');
    return '<div data-idea="'+it.id+'" style="padding:13px 18px;border-bottom:1px solid var(--line);display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">'
      +'<div style="flex:1;min-width:180px;font-size:14px;line-height:1.5">'+esc(it.text||'')+(meta?' '+meta:'')+'</div>'
      +'<div class="btnrow need-draft" style="margin:0"><button class="primary" data-ia="post">✨ Пост</button><button class="ghost" data-ia="del" style="color:var(--danger)">🗑</button></div>'
      +'</div>';
  }).join('');
  bindIbAdd();
  feed.querySelectorAll('[data-idea]').forEach(row=>{ const id=row.dataset.idea;
    row.querySelectorAll('[data-ia]').forEach(b=>b.onclick=async()=>{ const a=b.dataset.ia;
      if(a==='del'){ try{ await api('/ideas/'+id+'/archive',{method:'POST'}); await refreshIdeaViews(); }catch(e){ flash('⚠ '+e.message); } return; }
      if(a==='post'){ aiBusy('✨ Створюю пост з ідеї…'); setCTab('posts'); setLayout('studio');
        try{ await api('/ideas/'+id+'/post',{method:'POST'}); await loadStudioPosts(); await refreshIdeaViews(); flash('Готово - пост у Чорновиках ✓'); }catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } return; }
    });
  });
}
function openAddMaterial(){
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='70';
  const card=document.createElement('div'); card.className='modal-card'; card.style.cssText='max-width:560px;padding:20px';
  ov.appendChild(card); document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); });
  let mode='topic', topicCount=3, topicText=''; // текст живе поза render(): перемикання «3»→«5» перемальовує картку, і без цього набране зникало
  function render(){
    card.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px"><b style="font-size:16px">＋ Додати контент</b><button class="icon" id="amX" style="margin-left:auto">✕</button></div>'
      +'<div class="tabs" style="margin-bottom:14px"><div class="tab'+(mode==='topic'?' on':'')+'" data-m="topic">✍️ Написати про тему</div><div class="tab'+(mode==='material'?' on':'')+'" data-m="material">📥 Додати матеріал</div></div>'
      +(mode==='topic'
        ? '<div class="hint" style="margin-bottom:8px">Задай напрям - про що саме зробити пост(и). Ми напишемо у голосі бренду. Це вирішує «AI пише не про те».</div>'
          +'<textarea class="txt" id="amTopic" rows="4" placeholder="Напр.: чому наш новий тариф вигідніший; помилка, яку роблять новачки в холодних дзвінках; кейс клієнта, що виріс на 25%…">'+esc(topicText)+'</textarea>'
          +'<div style="font-size:12.5px;font-weight:600;color:var(--ink2);margin:14px 0 7px">Скільки постів</div>'
          +'<div style="display:flex;gap:6px" id="amCountChips">'+[1,3,5].map(n=>'<div class="cchip'+(n===topicCount?' on':'')+'" data-n="'+n+'">'+n+'</div>').join('')+'</div>'
          +'<div class="btnrow" style="margin-top:18px"><button class="primary" id="amGen" style="width:100%">✨ Зробити пост(и) про це</button></div>'
        : '<div class="hint" style="margin-bottom:8px">Встав сировину (транскрипт/статтю/нотатку) - вона ляже у стрічку Матеріалів, з неї витягнеш ідеї.</div>'
          +'<input class="txt" id="amTitle" placeholder="Назва (необовʼязково)" style="margin-bottom:8px">'
          +'<textarea class="txt" id="amText" rows="7" placeholder="Встав транскрипт, статтю, нотатку чи просто думку…"></textarea>'
          +'<div class="btnrow" style="margin-top:12px"><button class="primary" id="amSave" style="width:100%">Додати у стрічку</button></div>');
    card.querySelector('#amX').onclick=close;
    card.querySelectorAll('[data-m]').forEach(t=>t.onclick=()=>{ mode=t.dataset.m; render(); });
    if(mode==='topic'){
      card.querySelector('#amTopic').addEventListener('input',e=>{ topicText=e.target.value; });
      card.querySelectorAll('#amCountChips [data-n]').forEach(c=>c.onclick=()=>{ topicCount=+c.dataset.n; render(); });
      card.querySelector('#amGen').onclick=async()=>{ const topic=card.querySelector('#amTopic').value.trim(); if(!topic){ flash('Напиши, про що зробити пост'); return; }
        close(); aiBusy('✨ Пишу '+topicCount+' пост(и) про: «'+topic.slice(0,50)+'»…'); selectView('create'); setCTab('posts'); setLayout('studio');
        try{ const r=await api('/generate/topic',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic,count:topicCount})}); await loadStudioPosts(); flash('Готово - '+(r.count||0)+' пост(ів) ✓'); }
        catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } };
    } else {
      card.querySelector('#amSave').onclick=async()=>{ const text=card.querySelector('#amText').value.trim(); if(!text){ flash('Встав текст'); return; }
        const title=card.querySelector('#amTitle').value.trim();
        try{ await api('/sources',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transcript:text,title:title||undefined})}); close(); await loadMaterials(); try{ await api('/plan/match',{method:'POST'}); await loadMaterials(); }catch(_){} flash('Матеріал додано ✓'); }
        catch(e){ flash('⚠ '+e.message); } };
    }
  }
  render();
}
if($('addMaterialBtn')) $('addMaterialBtn').onclick=openAddMaterial;
// модалка «Ідеї з матеріалу»: КРОК 1 налаштування генерації -> КРОК 2 обери ідеї -> чернетки постів
async function openMaterialIdeas(matId){
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='70';
  const card=document.createElement('div'); card.className='modal-card'; card.style.cssText='max-width:560px;padding:20px';
  ov.appendChild(card); document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); });
  // ---- КРОК 1: Налаштування генерації (кількість + рубрики) ----
  let miCount=6; const miRubs=new Set((Rubrics||[]).map(r=>r.name));
  function renderSettings(){
    card.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:14px"><b style="font-size:16px">⚙️ Налаштування генерації</b><button class="icon" id="miX" style="margin-left:auto">✕</button></div>'
      +'<div style="font-size:12.5px;font-weight:600;color:var(--ink2);margin-bottom:8px">Скільки ідей</div>'
      +'<div style="display:flex;gap:6px" id="miCountChips">'+[3,6,9,12].map(n=>'<div class="cchip'+(n===miCount?' on':'')+'" data-n="'+n+'">'+n+'</div>').join('')+'</div>'
      +((Rubrics&&Rubrics.length)?('<div style="font-size:12.5px;font-weight:600;color:var(--ink2);margin:16px 0 8px">Рубрики в міксі</div>'
        +'<div style="display:flex;flex-wrap:wrap;gap:6px" id="miRubChips">'+Rubrics.map(r=>'<label class="rchip on"><input type="checkbox" class="miRub" value="'+esc(r.name)+'" checked> '+esc(r.emoji||'')+' '+esc(r.name)+'</label>').join('')+'</div>'):'')
      +'<div class="btnrow" style="margin-top:18px"><button class="primary" id="miNext" style="width:100%">💡 Витягнути ідеї →</button></div>';
    card.querySelector('#miX').onclick=close;
    card.querySelectorAll('#miCountChips [data-n]').forEach(c=>c.onclick=()=>{ miCount=+c.dataset.n; renderSettings(); });
    card.querySelectorAll('.miRub').forEach(cb=>cb.addEventListener('change',()=>{ cb.checked?miRubs.add(cb.value):miRubs.delete(cb.value); cb.closest('.rchip').classList.toggle('on',cb.checked); }));
    card.querySelector('#miNext').onclick=()=>loadIdeas();
  }
  renderSettings();
  // ---- КРОК 2: список ідей ----
  async function loadIdeas(){
  card.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:16px">💡 Ідеї з матеріалу</b><button class="icon" id="miX" style="margin-left:auto">✕</button></div>'
    +'<div id="miList"><div class="empty"><span class="spin"></span> AI шукає ідеї…</div></div>'
    +'<div class="btnrow" style="margin-top:12px"><button class="ghost" id="miBack">← Налаштування</button><button class="primary" id="miGo" disabled>✨ Створити пости з обраних</button></div>';
  card.querySelector('#miX').onclick=close; card.querySelector('#miBack').onclick=renderSettings;
  aiBusy('💡 Витягую ідеї з матеріалу…');
  let ideas=[];
  try{ const r=await api('/materials/'+matId+'/ideas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({count:miCount,rubrics:[...miRubs]})}); ideas=r.ideas||[]; }
  catch(e){ const l=card.querySelector('#miList'); if(l) l.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; }
  finally{ aiDone(); }
  const list=card.querySelector('#miList'); if(!list) return;
  if(ideas.length){
    list.innerHTML=ideas.map((it,i)=>'<label class="rchip on" style="display:flex;gap:8px;align-items:flex-start;width:100%;padding:9px 12px;margin-bottom:5px;text-align:left;font-weight:500;line-height:1.4"><input type="checkbox" class="miCb" data-i="'+i+'" checked><span style="flex:1">'+esc(it.idea)
      +(it.hook?'<span style="display:block;font-size:12px;color:var(--muted);font-weight:400;margin-top:3px">🪝 '+esc(it.hook)+'</span>':'')+'</span>'
      +((it.angle||it.rubric||it.format)?'<span style="display:flex;flex-direction:column;gap:3px;align-items:flex-end">'+(it.rubric?'<span class="ptag">🏷 '+esc(it.rubric)+'</span>':'')+(it.angle?'<span class="ptag">🎯 '+esc(it.angle)+'</span>':'')+(it.format?'<span class="ptag">'+(it.format==='рілс'?'🎬':(it.format==='карусель'?'🖼':'📝'))+' '+esc(it.format)+'</span>':'')+'</span>':'')+'</label>').join('');
    list.querySelectorAll('.rchip').forEach(l=>{ const cb=l.querySelector('input'); cb.addEventListener('change',()=>l.classList.toggle('on',cb.checked)); });
    const go=card.querySelector('#miGo'); go.disabled=false;
    go.onclick=async()=>{ const sel=[...list.querySelectorAll('.miCb:checked')].map(c=>ideas[+c.dataset.i]);
      const picked=sel.map(it=>it.idea+(it.angle?' Кут: '+it.angle+'.':'')+(it.hook?' Гачок: '+it.hook:''));
      // формат, який Розвідник уже порадив (раніше він показувався бейджем і губився) - їде разом з ідеєю
      const formats=sel.map(it=>it.fmt||'post');
      if(!picked.length){ flash('Обери хоча б одну ідею'); return; }
      close(); aiBusy('✨ Створюю '+picked.length+' постів з ідей…'); setCTab('posts'); setLayout('studio');
      try{ const r=await api('/materials/'+matId+'/posts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ideas:picked,formats})}); await loadStudioPosts(); flash('Готово - '+(r.count||0)+' постів ✓'); }
      catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } };
  } else if(!list.textContent.includes('⚠')) list.innerHTML='<div class="empty">Ідей не знайшлось - спробуй «Створити пост» напряму.</div>';
  }
}

// ---------- ПЛАН: скелет ----------
let PlanSlots=[], PlanAll=[], PlanChan='__all', PlanChans=[];
const CP_LBL={telegram:'Telegram',instagram:'Instagram',threads:'Threads',facebook:'Facebook',linkedin:'LinkedIn',all:'Спільний'};
const CP_ICON={telegram:'✈️',instagram:'📸',threads:'🧵',facebook:'📘',linkedin:'💼',all:'📋'};
const SLOT_ST={empty:['⬜ порожньо','var(--faint)','var(--surface2)'],matched:['📎 є матеріал','var(--amber)','var(--amber-soft, #f7ecd8)'],drafted:['✍️ пост','var(--tg)','var(--surface2)'],approved:['✅ затверджено','var(--brand)','var(--brand-soft)'],scheduled:['🗓 у календарі','var(--brand)','var(--brand-soft)'],published:['✈️ вийшло','var(--muted)','var(--surface2)']};
function planSyncMode(){
  // вкладки за РЕАЛЬНИМИ мережами плану (не за PRO). Кілька мереж → вкладка «Усі» + по вкладці на мережу.
  const tabs=$('planChanTabs');
  const perNet=PlanChans.filter(c=>c&&c!=='all');
  if(!tabs) return;
  if(perNet.length<=1 && !(perNet.length===1&&PlanChans.includes('all'))){ // одна модель - без вкладок
    PlanChan='__all'; tabs.style.display='none'; return;
  }
  const opts=['__all'].concat(PlanChans.slice().sort());
  if(!opts.includes(PlanChan)) PlanChan='__all';
  tabs.style.display='';
  tabs.innerHTML=opts.map(c=>{ const cnt=c==='__all'?PlanAll.length:PlanAll.filter(s=>s.channel===c).length;
    return '<div class="tab'+(PlanChan===c?' on':'')+'" data-pc="'+c+'">'+(c==='__all'?'Усі':((CP_ICON[c]||'')+' '+(CP_LBL[c]||c)))+' <span style="opacity:.6">'+cnt+'</span></div>'; }).join('');
  tabs.querySelectorAll('[data-pc]').forEach(t=>t.onclick=()=>{ PlanChan=t.dataset.pc; applyPlanFilter(); });
}
function applyPlanFilter(){
  planSyncMode();
  PlanSlots = PlanChan==='__all' ? PlanAll : PlanAll.filter(s=>s.channel===PlanChan);
  renderPlan(); updateCounts();
}
// 🔬 розширений режим «окремий план на мережу» (дефолт ВИМКНЕНО - стандарт CORE: один майстер-план
// з адаптацією при публікації). Чекбокси мереж показуються лише в розширеному режимі.
async function renderPlanNets(){
  const box=$('planNets'); if(!box) return;
  if(!Object.keys(ChanStatus||{}).length){ try{ await loadChanStatus(); }catch(e){} }
  // YouTube і TikTok - лише відео: текстового плану під них не будуємо
  const conn=NETS.filter(n=>ChanStatus[n[0]]&&!VIDEO_NETS.includes(n[0]));
  const list=conn.length?conn:NETS.filter(n=>!VIDEO_NETS.includes(n[0])); // якщо нічого не підключено - показуємо всі (план можна будувати наперед)
  box.innerHTML=list.map(n=>'<label class="rchip'+(ChanStatus[n[0]]?' on':'')+'" style="font-size:12.5px"><input type="checkbox" class="planNet" value="'+n[0]+'"'+(ChanStatus[n[0]]?' checked':'')+'> '+(CP_ICON[n[0]]||'')+' '+esc(n[1])+'</label>').join('')
    +(conn.length?'':'<div style="font-size:11.5px;color:var(--faint);width:100%;margin-top:4px">Підключи мережі в Налаштування → Канали, щоб націлити план точніше.</div>');
  box.querySelectorAll('.planNet').forEach(cb=>cb.addEventListener('change',()=>{ cb.closest('.rchip').classList.toggle('on',cb.checked); updPlanEst(); }));
  const adv=$('planAdv');
  if(adv&&!adv._wired){ adv._wired=true; adv.checked=localStorage.getItem('kg_plan_adv')==='1';
    adv.addEventListener('change',()=>{ localStorage.setItem('kg_plan_adv',adv.checked?'1':'0'); box.style.display=adv.checked?'flex':'none'; updPlanEst(); }); }
  box.style.display=(adv&&adv.checked)?'flex':'none';
  renderPlanMix();
}
// ✨ чорнові болі клієнта з брифу (в textarea, юзер редагує; автосейв спрацює через SET)
if($('painsSuggest')) $('painsSuggest').onclick=async()=>{
  const ta=$('painPoints'), m=$('painsMsg');
  if(ta.value.trim() && !confirm('Поточний список болів буде замінено чорновиком від AI. Продовжити?')) return;
  m.textContent='думаю…'; $('painsSuggest').disabled=true;
  try{ const r=await api('/brand/suggest-pains',{method:'POST'}); ta.value=r.pains||''; ta.dispatchEvent(new Event('input')); m.textContent='готово ✓ відредагуй під себе (особливо [доказ?])'; }
  catch(e){ m.textContent='⚠ '+e.message; } finally{ $('painsSuggest').disabled=false; }
};

// 📊 видима пропорція рубрик (частки зі Стратегії): план явно будується за цим міксом
function renderPlanMix(){
  const wrap=$('planMixWrap'), bar=$('planMixBar'), leg=$('planMixLegend'); if(!wrap||!bar) return;
  const rubs=(Rubrics||[]).filter(r=>r.name);
  if(!rubs.length){ wrap.style.display='none'; return; }
  const total=rubs.reduce((s,r)=>s+(+r.share||0),0)||rubs.length*25;
  const COLORS=['var(--brand)','var(--tg)','var(--amber)','var(--th, #999)','#8e6bbf','#5a9e6f'];
  wrap.style.display='';
  bar.innerHTML=rubs.map((r,i)=>{ const pct=Math.round(((+r.share||25)/total)*100); return '<div style="width:'+pct+'%;background:'+COLORS[i%COLORS.length]+';opacity:.8" title="'+esc(r.name)+' '+pct+'%"></div>'; }).join('');
  leg.innerHTML=rubs.map((r,i)=>{ const pct=Math.round(((+r.share||25)/total)*100); return '<span><span style="display:inline-block;width:8px;height:8px;border-radius:3px;background:'+COLORS[i%COLORS.length]+';margin-right:3px"></span>'+esc(r.emoji||'')+esc(r.name)+' '+pct+'%</span>'; }).join('');
}
async function loadPlan(){
  try{ const r=await api('/plan'); PlanAll=r.slots||[]; PlanChans=[...new Set(PlanAll.map(s=>s.channel).filter(Boolean))]; renderFmtFact(r.realizedMix||{}); }
  catch(e){ PlanAll=[]; PlanChans=[]; }
  applyPlanFilter();
  // хаб Публікації: лічильник тем біля календаря + перерендер привидів-тем
  try{ const cs=$('calSum'); if(cs){ const th=PlanAll.filter(s=>['empty','matched','drafted'].includes(s.status)).length; cs.textContent=th?('· у плані '+th+' тем'):''; }
    if($('cal')&&$('cal').childNodes.length) renderCal(); }catch(e){}
}
// 🎨 ФАКТИЧНИЙ мікс форматів за 30 днів. Цього не показує жоден конкурент (у Buffer/Later формат
// живе або лише в аналітиці, або в ручних тегах), а дані в нас уже є - тож видно, чи реальний
// контент відповідає задуманому міксу, чи «збиралися робити каруселі», а вийшли самі пости.
function renderFmtFact(mix){
  const box=$('fmtFact'); if(!box) return;
  const total=Object.values(mix).reduce((a,b)=>a+(+b||0),0);
  if(!total){ box.style.display='none'; return; }
  const keys=FMT_KEYS.filter(k=>mix[k]);
  if(keys.length<2){ box.style.display='none'; return; } // один формат - нема що порівнювати
  const COL={post:'var(--muted)',carousel:'var(--brand)',reel:'var(--ig)',story:'var(--amber)'};
  box.style.display='';
  box.innerHTML='<div style="font-size:11.5px;color:var(--muted);margin-bottom:4px">Фактично за 30 днів <span class="qh" title="Скільки чернеток кожного формату реально створено за останній місяць - щоб було видно, чи контент справді виходить таким, як задумано в міксі форматів.">?</span></div>'
    +'<div style="display:flex;height:10px;border-radius:6px;overflow:hidden;border:1px solid var(--line)">'
    +keys.map(k=>'<div style="width:'+Math.round(mix[k]/total*100)+'%;background:'+COL[k]+'" title="'+esc(FMT_META[k][1])+': '+mix[k]+'"></div>').join('')+'</div>'
    +'<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;font-size:11px;color:var(--muted)">'
    +keys.map(k=>'<span>'+FMT_META[k][0]+' '+esc(FMT_META[k][1])+' '+Math.round(mix[k]/total*100)+'%</span>').join('')+'</div>';
}
// ---- ⏰ Найкращий час з власних даних (п.5 дорожньої карти) ----
// Сервер рахує вікна доби, у які пости мережі набирають більше «×норми», і конкретний час; тут - лише
// показати й підставити. Акаунт: один обраний у пості - його час (якщо по ньому досить даних), інакше мережі.
async function loadBestTimes(fresh){ if(!fresh&&BestT&&Date.now()-BestTAt<300000) return BestT;
  BestT=await api('/best-times'+(fresh?'?fresh=1':'')); BestTAt=Date.now(); return BestT; }
// так само, як календар (pickTimes у besttime.ts): акаунт зі своїм висновком - його час (порожньо = «час не
// впливає», береться час стратегії), акаунт без поради чи пост без акаунта - час мережі разом.
// acc === undefined - пост без вибору акаунта: іде основним акаунтом мережі
function bestTimesFor(net,acc){ const items=(BestT&&BestT.items)||[];
  if(acc===undefined) acc=(BestT&&BestT.mains&&BestT.mains[net])||null;
  const a=acc?items.find(b=>b.key===net+':'+acc):null; if(a&&a.ready) return a.times||[];
  const all=items.find(b=>b.key===net); return (all&&all.times)||[]; }
// найближчий майбутній (≥ через 15 хв) із найкращих часів, у поясі кабінету; у межах дня - спершу найкращий
function nextBestLocal(times){ const now=Date.now();
  for(let d=0;d<8;d++){ const day=locDate(now+d*864e5);
    for(const t of times){ if(Date.parse(zonedToUTCISO(day,t))>=now+15*60e3) return {date:day,time:t}; } }
  return null; }

// ---- 📡 Ритм каналів (спадкування «як у бренду» / свій ритм: дні, час, рубрики) ----
const DAY_LBL=[['1','пн'],['2','вт'],['3','ср'],['4','чт'],['5','пт'],['6','сб'],['0','нд']];
async function renderRhythm(){
  const box=$('rhythmRows'); if(!box) return;
  if(!Object.keys(ChanStatus||{}).length){ try{ await loadChanStatus(); }catch(e){} }
  let rh={}; try{ const rows=await api('/settings'); const m=Object.fromEntries(rows.map(r=>[r.key,r.content])); rh=JSON.parse(m.channel_rhythm||'{}')||{}; }catch(e){ rh={}; }
  let bt=null; try{ bt=await loadBestTimes(); }catch(e){ bt=null; }
  const nets=CONN_NETS().filter(n=>ChanStatus[n[0]]);
  if(!nets.length){ box.innerHTML='<div style="font-size:12.5px;color:var(--faint)">Спершу підключи мережі в Налаштування → Канали.</div>'; return; }
  // компактні рядки; кілька часів на мережу (Threads 2-3 рази/день): часи ротуються між постами
  // ⏰ зверху - чи ставить AI-розподіл пости в найкращий час з власної статистики (типово так)
  const btHead=bt?'<label id="rhBestRow" style="display:flex;gap:8px;align-items:center;font-size:12.5px;padding:0 0 8px;border-bottom:1px solid var(--line);cursor:pointer" title="Для мереж без свого ритму: календар бере годину, у яку твої пости в цій мережі набирають найбільше переглядів (порівняння з твоєю ж нормою за пів року)">'
    +'<input type="checkbox" id="rhBestAuto"'+(bt.auto?' checked':'')+'> <b>⏰ Найкращий час з моєї статистики</b><span style="color:var(--faint);font-size:11.5px">- мережі без свого ритму отримують свою найкращу годину</span></label>':'';
  box.innerHTML=btHead+nets.map(n=>{ const k=n[0], r=rh[k]||null, custom=!!r;
    const bestT=bt&&bt.auto&&!custom?bestTimesFor(k):[];   // що отримає пост без вибору акаунта
    const times=(r&&(Array.isArray(r.times)?r.times:(r.time?[r.time]:[])))||[];
    return '<div style="padding:7px 0;border-bottom:1px solid var(--line)" data-net="'+k+'">'
      +'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'
        +'<span style="font-size:12.5px;font-weight:700;min-width:80px">'+esc(n[1])+'</span>'
        +'<select class="rhMode txt" style="width:auto;padding:4px 7px;font-size:11.5px"><option value="inherit"'+(custom?'':' selected')+'>як у бренду</option><option value="custom"'+(custom?' selected':'')+'>свій ритм</option></select>'
        +(bestT.length?'<span class="rhBest" style="font-size:11.5px;color:var(--brand);font-weight:700" title="найкращий час з твоєї статистики - AI-розподіл ставить сюди">⏰ '+esc(bestT.join(', '))+'</span>':'')
        +'<span class="rhCustom" style="display:'+(custom?'flex':'none')+';gap:6px;align-items:center;flex-wrap:wrap">'
          +'<span style="display:flex;gap:2px">'+DAY_LBL.map(d=>'<button class="rhDay" data-d="'+d[0]+'" style="padding:2px 6px;font-size:11px;border-radius:6px;border:1px solid var(--line);background:'+((r&&r.days||[]).includes(+d[0])?'var(--brand-soft)':'transparent')+';color:'+((r&&r.days||[]).includes(+d[0])?'var(--brand)':'var(--muted)')+';cursor:pointer">'+d[1]+'</button>').join('')+'</span>'
          +'<span class="rhTimes" style="display:flex;gap:4px;align-items:center;flex-wrap:wrap">'
            +(times.length?times:['']).map(t=>'<input class="rhTime txt" type="time" value="'+esc(t)+'" style="width:auto;padding:3px 6px;font-size:11.5px" title="час публікації (порожній - час бренду)">').join('')
            +'<button class="rhAddTime icon" title="Ще один час на день (пости ротуються між часами)" style="width:24px;height:24px;font-size:13px">＋</button>'
          +'</span>'
          +'<input class="rhRub txt" placeholder="рубрики через кому" value="'+esc(((r&&r.rubrics)||[]).join(', '))+'" style="width:150px;padding:3px 7px;font-size:11.5px" title="ця мережа братиме лише ці рубрики (порожньо = всі)">'
        +'</span>'
      +'</div>' // рядок із селектом закривається тут: без цього наступна мережа опинялась ВСЕРЕДИНІ попередньої, і «свій ритм» Telegram зберігав дні й часи Threads
      // 🎨 мікс форматів саме ПО МЕРЕЖАХ: той самий формат у різних мережах працює по-різному
      // (LinkedIn виграє каруселями-документами, IG - рілсами по охвату). Дефолт - лише пости,
      // тож поки юзер нічого не обрав, поведінка плану не змінюється.
      +'<div class="rhFmts" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:5px;padding-left:2px">'
        +'<span style="font-size:11px;color:var(--faint);min-width:74px">формати:</span>'
        +FMT_KEYS.map(k=>{ const row=((r&&r.formats)||[]).find(x=>(x&&x.f)===k); const on=!!row;
          return '<label class="rhFmt" data-f="'+k+'" style="display:flex;align-items:center;gap:3px;font-size:11px;cursor:pointer" title="'+FMT_META[k][2]+'">'
            +'<input type="checkbox" class="rhFmtOn"'+(on?' checked':'')+'> '+FMT_META[k][0]+' '+esc(FMT_META[k][1])
            +'<input type="number" class="rhFmtShare txt" min="0" max="100" value="'+(on?(Number(row.share)||25):25)+'" style="width:44px;padding:2px 4px;font-size:11px;display:'+(on?'inline-block':'none')+'" title="приблизна частка слотів, %"><span class="rhFmtPct" style="display:'+(on?'inline':'none')+';color:var(--faint)">%</span></label>'; }).join('')
      +'</div>'
      +'</div>'; }).join('')
    +'<div style="font-size:11px;color:var(--faint);margin-top:7px">Застосовується при «AI-розподілі» та автопублікації з плану. Кілька часів = кілька постів на день у цій мережі. Формати: нічого не обрано - усі слоти цієї мережі будуть звичайними постами; частки - орієнтир пропорції, не точна математика.</div>';
  const save=async()=>{ const out={};
    box.querySelectorAll('[data-net]').forEach(row=>{ if(row.querySelector('.rhMode').value!=='custom') return;
      const days=[...row.querySelectorAll('.rhDay')].filter(b=>b.dataset.on==='1').map(b=>+b.dataset.d);
      const times=[...row.querySelectorAll('.rhTime')].map(i=>i.value).filter(Boolean);
      const rubrics=row.querySelector('.rhRub').value.split(',').map(s=>s.trim()).filter(Boolean);
      const formats=[...row.querySelectorAll('.rhFmt')].filter(l=>l.querySelector('.rhFmtOn').checked)
        .map(l=>({f:l.dataset.f, share:Math.max(0,Math.min(100,+l.querySelector('.rhFmtShare').value||25))}));
      out[row.dataset.net]={...(days.length?{days}:{}),...(times.length?{times}:{}),...(rubrics.length?{rubrics}:{}),...(formats.length?{formats}:{})}; });
    try{ await saveSetting('channel_rhythm', JSON.stringify(out)); }catch(e){} };
  const ba=$('rhBestAuto'); if(ba) ba.onchange=async()=>{ await saveSetting('best_time_auto', ba.checked?'1':'0'); BestT=null; renderRhythm(); };
  box.querySelectorAll('[data-net]').forEach(row=>{
    row.querySelectorAll('.rhDay').forEach(b=>{ const r=rh[row.dataset.net]; b.dataset.on=((r&&r.days)||[]).includes(+b.dataset.d)?'1':'0';
      b.onclick=()=>{ const on=b.dataset.on!=='1'; b.dataset.on=on?'1':'0'; b.style.background=on?'var(--brand-soft)':'transparent'; b.style.color=on?'var(--brand)':'var(--muted)'; save(); }; });
    row.querySelector('.rhMode').onchange=(e)=>{ row.querySelector('.rhCustom').style.display=e.target.value==='custom'?'flex':'none'; save(); };
    row.querySelectorAll('.rhTime').forEach(i=>i.onchange=save);
    row.querySelector('.rhAddTime').onclick=()=>{ const wrap=row.querySelector('.rhTimes'); const inp=document.createElement('input');
      inp.className='rhTime txt'; inp.type='time'; inp.style.cssText='width:auto;padding:3px 6px;font-size:11.5px'; inp.onchange=save;
      wrap.insertBefore(inp, row.querySelector('.rhAddTime')); inp.focus(); };
    row.querySelector('.rhRub').addEventListener('input',()=>{ clearTimeout(row._t); row._t=setTimeout(save,700); });
    row.querySelectorAll('.rhFmt').forEach(l=>{ const cb=l.querySelector('.rhFmtOn'), sh=l.querySelector('.rhFmtShare'), pct=l.querySelector('.rhFmtPct');
      cb.onchange=()=>{ sh.style.display=cb.checked?'inline-block':'none'; pct.style.display=cb.checked?'inline':'none'; save(); };
      sh.addEventListener('input',()=>{ clearTimeout(l._t); l._t=setTimeout(save,700); }); });
  });
}
// ⏰ Аналітика: найкращий час по мережах (і акаунтах, де їх кілька й даних досить) - завжди за пів року
function anBestPanel(a){ const net=String(a.net||'all').split(':')[0];
  const items=(a.best||[]).filter(b=>(net==='all'||b.net===net)&&b.show!==false); if(!items.length) return '';
  return '<div class="panel" id="anBest"><div class="vz-head"><div class="vz-title">⏰ Найкращий час публікації</div>'
    +'<span class="vz-sub">за пів року, «×норма» постів старших за 2 доби; '+(a.bestAuto?'AI-розподіл календаря ставить пости саме сюди':'AI-розподіл зараз бере час зі стратегії')+'</span>'
    +'<button class="ghost vz-toggle need-publish" id="anBestToggle">'+(a.bestAuto?'Не ставити в календар':'Ставити в календар')+'</button></div>'
    +'<ul class="an-ins">'+items.map(b=>'<li><span class="ic '+(b.times&&b.times.length?'good':'info')+'">'+(b.times&&b.times.length?'⏰':'ℹ')+'</span><span>'+esc(b.text)+'</span></li>').join('')+'</ul></div>'; }
function renderPlan(){
  const list=$('planList'); if(!list) return;
  const filled=PlanSlots.filter(s=>s.status!=='empty').length;
  if($('planProgressLabel')) $('planProgressLabel').textContent=PlanSlots.length?('Скелет · заповнено '+filled+' з '+PlanSlots.length):'Скелет плану';
  if($('planProgressBar')) $('planProgressBar').style.width=PlanSlots.length?Math.round(filled/PlanSlots.length*100)+'%':'0%';
  if(!PlanSlots.length){ list.innerHTML='<div class="empty" style="padding:20px">Скелета ще нема - натисни «Згенерувати скелет» (спершу потрібна стратегія: розділ Стратегія → Згенерувати).</div>'; return; }
  const DOW=['Нд','Пн','Вт','Ср','Чт','Пт','Сб'];
  list.innerHTML=PlanSlots.map(s=>{
    const st=SLOT_ST[s.status]||SLOT_ST.empty;
    const d=new Date(String(s.slot_date).slice(0,10)+'T12:00:00Z');
    const day=DOW[d.getUTCDay()]+' '+String(d.getUTCDate()).padStart(2,'0')+'.'+String(d.getUTCMonth()+1).padStart(2,'0');
    let act='';
    if(s.status==='empty'&&canDo('draft')) act='<button class="ghost" data-pa="theme">Згенерувати з теми</button>';
    if(s.status==='matched'&&canDo('draft')) act='<button class="primary" data-pa="material">✨ З матеріалу</button><button class="ghost" data-pa="theme">З теми</button>';
    if(s.status==='drafted') act='<button class="ghost" data-pa="topost">→ до чорновика</button>';
    if(s.status==='approved'||s.status==='scheduled') act='<button class="ghost" data-pa="tocal">→ календар</button>';
    return '<div data-slot="'+s.id+'" style="display:flex;align-items:center;gap:11px;padding:12px 18px;border-bottom:1px solid var(--line);flex-wrap:wrap">'
      +'<span style="font-size:12px;font-weight:700;color:var(--ink2);background:var(--surface2);border:1px solid var(--line);border-radius:8px;padding:5px 10px;min-width:82px;text-align:center;flex:none">'+day+'</span>'
      +(s.rubric?'<span class="ptag" style="color:var(--brand);border-color:var(--brand)">🏷 '+esc(s.rubric)+'</span>':'')
      +((s.format&&s.format!=='post'&&FMT_META[s.format])?'<span class="ptag" title="Формат: '+FMT_META[s.format][2]+'">'+FMT_META[s.format][0]+' '+esc(FMT_META[s.format][1].toLowerCase())+'</span>':'')
      +((s.channel&&s.channel!=='all')?'<span class="ptag">'+(CP_ICON[s.channel]||'')+' '+esc(CP_LBL[s.channel]||s.channel)+'</span>':'')
      +'<div style="flex:1;min-width:200px"><div style="font-size:13.5px;font-weight:600;line-height:1.35">'+esc(s.theme||'')+'</div>'
        +(s.match_note?'<div style="font-size:11.5px;color:var(--amber);margin-top:2px">📎 '+esc(s.match_note)+'</div>':'')+'</div>'
      +'<span style="flex:none;font-size:11.5px;font-weight:700;color:'+st[1]+';background:'+st[2]+';padding:5px 11px;border-radius:20px">'+st[0]+'</span>'
      +(act?'<span class="btnrow" style="margin:0;flex:none">'+act+'</span>':'')
      +'</div>';
  }).join('');
  list.querySelectorAll('[data-slot]').forEach(row=>{
    const id=row.dataset.slot; const slot=PlanSlots.find(x=>x.id===id);
    row.querySelectorAll('[data-pa]').forEach(b=>b.onclick=async()=>{ const a=b.dataset.pa;
      // план тепер живе в «Публікації»: setCTab розділ не перемикав, а go('publish') лишав вкладку «План»
      if(a==='topost'){ if(slot&&slot.post_id) openComposer(slot.post_id); else { selectView('create','posts'); setLayout('studio'); } return; }
      if(a==='tocal'){ selectView('publish','cal'); return; }
      const from=a==='material'?'material':'theme';
      aiBusy('✨ Генерую пост: «'+((slot&&slot.theme)?slot.theme.slice(0,60):'')+'»…');
      try{ await api('/plan/slots/'+id+'/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({from})}); await loadPlan(); setCTab('posts'); setLayout('studio'); await loadStudioPosts(); flash('Пост створено і привʼязано до слота ✓'); }
      catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); }
    });
  });
}
// мережі для генерації: ЛИШЕ в розширеному режимі; дефолт [] = один майстер-план (CORE)
function planSelectedNets(){ const adv=$('planAdv'); if(!adv||!adv.checked) return []; return [...document.querySelectorAll('#planNets .planNet:checked')].map(c=>c.value); }
if($('planGenBtn')) $('planGenBtn').onclick=async()=>{
  const m=$('planMsg'); const nets=planSelectedNets();
  if(PlanSlots.some(s=>s.status==='empty'||s.status==='matched') && !confirm('Незаповнені слоти поточного скелета буде замінено новими. Продовжити?')) return;
  m.style.color='var(--muted)'; m.textContent='будую скелет…'; aiBusy(nets.length?('📅 Будую окремі плани для '+nets.length+' мереж…'):'📅 Будую майстер-план (адаптація під мережі - при публікації)…');
  const body={horizon:+$('planHorizon').value||14,posts_per_week:+$('planPpw').value||4,networks:nets,topic:($('planTopic')&&$('planTopic').value.trim())||undefined};
  try{ const r=await api('/plan/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const byNet=r.byNet||{}; const parts=Object.keys(byNet).map(k=>(CP_ICON[k]||'')+(byNet[k]));
    m.style.color='var(--brand)'; m.textContent='готово ✓ '+r.slots+' слотів'+(parts.length>1?(' ('+parts.join(' ')+')'):'')+(r.matched?(' · '+r.matched+' метчів'):''); await loadPlan(); }
  catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } finally{ aiDone(); }
};
// живий підрахунок «скільки постів вийде»: днів/7 × постів/тиж × кількість обраних мереж
function updPlanEst(){ const el=$('planEst'); if(!el) return; const h=+$('planHorizon').value||14, p=+$('planPpw').value||4;
  const nets=Math.max(1,planSelectedNets().length); const per=Math.max(1,Math.min(400,Math.round(h/7*p)));
  document.querySelectorAll('#planPace [data-ppw]').forEach(c=>c.classList.toggle('on',+c.dataset.ppw===p));
  el.textContent='≈ '+(per*nets)+' постів'+(nets>1?(' ('+per+'×'+nets+' мереж)'):''); }
if($('planHorizon')){ $('planHorizon').addEventListener('input',updPlanEst); $('planPpw').addEventListener('input',updPlanEst); updPlanEst(); }
// темп одним кліком: «кожні 3 год» = 8/день = 56/тиж (запит тестера під Threads)
document.querySelectorAll('#planPace [data-ppw]').forEach(c=>c.onclick=()=>{ $('planPpw').value=c.dataset.ppw; updPlanEst(); });
if($('planMatchBtn')) $('planMatchBtn').onclick=async()=>{
  const m=$('planMsg'); m.style.color='var(--muted)'; m.textContent='шукаю матеріали під слоти…'; aiBusy('🔗 Підбираю наявні матеріали під теми плану…');
  try{ const r=await api('/plan/match',{method:'POST'}); m.style.color='var(--brand)'; m.textContent=r.matched?('підібрано матеріалів: '+r.matched+' ✓'):'нових метчів нема (додай матеріали в «Матеріали»)'; await loadPlan(); }
  catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } finally{ aiDone(); }
};
// лічильники на вкладках конвеєра
function updateCounts(){
  if($('matCount')) $('matCount').textContent=Mats.length||'';
  const todo=PlanSlots.filter(s=>s.status==='empty'||s.status==='matched').length;
  if($('planCount')) $('planCount').textContent=todo||'';
  const rev=(Finals||[]).filter(p=>p.review!=='approved').length;
  if($('postCount')) $('postCount').textContent=rev||'';
}
$('toCalendar').onclick=()=>go('publish');

// ---------- аналітика ----------
// ---------- ⚡ СЬОГОДНІ: стан дня одним екраном (той самий зміст, що ранковий дайджест бота) ----------
async function loadToday(){
  const w=$('todayWrap'); if(!w) return;
  let t; try{ t=await api('/today'); }catch(e){ w.innerHTML='<div class="empty" style="padding:24px">⚠ '+esc(e.message)+'</div>'; return; }
  if(!Object.keys(ChanStatus||{}).length){ try{ await loadChanStatus(); }catch(e){} }
  const slotIcon=(s)=>s.status==='posted'?'✅':(s.status==='failed'?'⚠️':(s.status==='posting'?'⏳':'🕓'));
  const slots=(t.slots||[]).length
    ? t.slots.map(s=>'<div class="tdRow" data-slot="'+s.id+'" data-post="'+s.post_id+'" data-at="'+esc(s.scheduled_at)+'" style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line);cursor:pointer" title="'+esc(s.result||s.status)+' · відкрити в композері">'
        +'<b style="min-width:52px;font-variant-numeric:tabular-nums">'+locHM(s.scheduled_at)+'</b><span>'+slotIcon(s)+'</span><span style="font-size:14px">'+chanIcons(s.channels)+'</span>'
        +'<span style="flex:1;min-width:0;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(s.title||'')+'</span></div>').join('')
    : '<div class="empty" style="padding:14px 0">Сьогодні нічого не заплановано.'+(t.nextSlot?'':' Згенеруй пост або відкрий календар.')+'</div>';
  const drafts=(t.drafts||[]).length
    ? t.drafts.map(d=>'<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line)">'
        +(d.rubric?'<span class="ptag" style="flex:none">🏷 '+esc(d.rubric)+'</span>':'')
        +'<span style="flex:1;min-width:0;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(d.title||'')+'</span>'
        +'<button class="ghost tdEdit" data-post="'+d.id+'" style="padding:5px 11px;font-size:12px;flex:none">'+(canDo('draft')?'✍ Редагувати':'👁 Відкрити')+'</button>'
        +'<button class="primary tdOk need-publish" data-post="'+d.id+'" style="padding:5px 11px;font-size:12px;flex:none">✅ Затвердити</button></div>').join('')
    : '<div class="empty" style="padding:14px 0">Все затверджено 🙌</div>';
  const th=t.threads;
  // 🚀 швидкий старт: 3 кроки до першої публікації - видно, поки хоч один не виконано
  const qs=t.quickstart||{};
  const qsSteps=[
    ['📡','Підключи канал публікації','куди поїдуть пости: Telegram, Instagram, Threads чи Facebook', (qs.channels||0)>0, 'Підключити →', ()=>{ selectView('settings'); setSTab('channels'); }],
    ['🗂','Згенеруй контент-план','теми на тижні вперед - календар заповниться сам', (qs.plan||0)>0, 'Створити план →', ()=>{ selectView('publish'); setPTab('plan'); }],
    ['✅','Затверди перший пост','переглянь чернетку і натисни «Затвердити»', (qs.approved||0)>0, 'До чернеток →', ()=>{ selectView('create'); setCTab('posts'); }],
  ];
  const qsLeft=qsSteps.filter(s=>!s[3]).length;
  const qsHtml=(t.quickstart&&qsLeft&&canDo('manage'))
    ? '<div class="panel" style="margin:0 0 16px;border:1px solid var(--brand-soft2)"><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><div style="font-weight:700;font-size:14.5px">🚀 Швидкий старт</div><span style="font-size:12px;color:var(--muted)">'+(qsSteps.length-qsLeft)+' з '+qsSteps.length+' виконано</span></div>'
      +qsSteps.map((s,i)=>'<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line)">'
        +'<span style="width:24px;height:24px;border-radius:50%;flex:none;display:grid;place-items:center;font-size:12px;'+(s[3]?'background:var(--brand);color:#fff':'border:2px solid var(--line2);color:var(--faint)')+'">'+(s[3]?'✓':(i+1))+'</span>'
        +'<div style="flex:1;min-width:0"><div style="font-size:13.5px;font-weight:600;'+(s[3]?'color:var(--faint);text-decoration:line-through':'')+'">'+s[0]+' '+s[1]+'</div>'+(s[3]?'':'<div style="font-size:12px;color:var(--muted)">'+s[2]+'</div>')+'</div>'
        +(s[3]?'':'<button class="primary qsGo" data-i="'+i+'" style="padding:6px 12px;font-size:12.5px;flex:none">'+s[4]+'</button>')+'</div>').join('')
      +'</div>'
    : '';
  // ⚠ збої публікацій (48г): раніше ховались у тултіпах календаря - тепер видно одразу
  const fails=(t.failed||[]);
  const failHtml=fails.length
    ? '<div class="panel" style="margin:0 0 16px;border:1px solid var(--danger)"><div style="font-weight:700;font-size:14px;color:var(--danger);margin-bottom:4px">⚠ Не опублікувалось ('+fails.length+')</div>'
      +fails.map(f=>'<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)">'
        +'<span style="font-size:12px;color:var(--muted);flex:none">'+locDate(f.scheduled_at)+' '+locHM(f.scheduled_at)+'</span>'
        +'<div style="flex:1;min-width:0"><div style="font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(f.title||'')+'</div>'
        +(f.result?'<div style="font-size:11.5px;color:var(--danger);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(f.result)+'</div>':'')+'</div>'
        +'<button class="ghost tdFix" data-post="'+f.post_id+'" data-slot="'+f.id+'" style="padding:5px 11px;font-size:12px;flex:none">Відкрити й повторити</button></div>').join('')
      +'</div>'
    : '';
  // ♻️ повтори хітів найближчих днів: видно за добу - можна відкрити й поправити або скасувати
  const egNext=((t.evergreen||{}).next)||[];
  const egHtml=egNext.length
    ? '<div class="panel" id="tdEvergreen" style="margin:0 0 16px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><div style="font-weight:700;font-size:14px">♻️ Повертаються хіти</div>'
      +'<span class="qh" title="Вічнозелена черга: пости, що добре зайшли, виходять знову - новим постом зі свіжим першим рядком. Налаштування - Публікація → План і ритм → ♻️ Вічнозелене.">?</span></div>'
      +egNext.map(x=>'<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)">'
        +'<b style="font-size:12.5px;min-width:86px;font-variant-numeric:tabular-nums">'+locDate(x.at).slice(8,10)+'.'+locDate(x.at).slice(5,7)+' '+locHM(x.at)+'</b>'
        +'<span style="font-size:14px">'+chanIcons(Object.fromEntries((x.nets||[]).map(n=>[n,{on:true}])))+'</span>'
        +'<span style="flex:1;min-width:0;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(x.title||'')+'</span>'
        +'<button class="ghost tdEg" data-post="'+x.id+'" data-act="open" style="padding:4px 10px;font-size:12px;flex:none">✍ Відкрити</button>'
        +'<button class="ghost tdEg need-publish" data-post="'+x.id+'" data-act="cancel" style="padding:4px 10px;font-size:12px;flex:none;color:var(--danger)" title="Скасувати цей повтор">✕</button></div>').join('')
      +'</div>'
    : '';
  const fm=t.freshMaterials||{};
  // 🔀 воркфлоу-лійка (підглянуто в конкурентів): Новини → Чернетки → Опубліковано, клікабельно
  const funnel=[
    ['📥 Новини', String(fm.count||0), (fm.top?('за 24г · топ ⭐'+fm.top+'/10'):'нових за 24г'), ()=>{ selectView('create'); setCTab('materials'); }],
    ['📝 Чернетки', String(t.draftsTotal||0), 'на перегляд', ()=>{ selectView('create'); setCTab('posts'); }],
    ['✅ Опубліковано', String(t.publishedToday||0), 'сьогодні', ()=>selectView('analytics')],
  ];
  const funnelHtml='<div class="panel" style="margin:0 0 16px"><div style="display:flex;align-items:stretch;gap:6px;flex-wrap:wrap">'
    +funnel.map((f,i)=>(i?'<div style="display:flex;align-items:center;color:var(--faint);font-size:20px;padding:0 2px">→</div>':'')
      +'<div class="stat tdFn" data-fn="'+i+'" style="flex:1;min-width:120px;cursor:pointer"><div class="l">'+f[0]+'</div><div class="v">'+f[1]+'</div><div class="d">'+f[2]+'</div></div>').join('')
    +'</div></div>';
  // 📡 канали публікації: статус підключення + скільки пішло сьогодні, клік = Налаштування→Канали
  const chStatus=ChanStatus||{}, netT=t.netToday||{};
  const cmOn=!!(th||chStatus.instagram||chStatus.facebook||chStatus.threads); // 💬 є де читати коментарі
  const chanHtml='<div class="panel" style="margin-top:16px"><div style="font-weight:700;font-size:14.5px;margin-bottom:10px">📡 Канали публікації</div>'
    +'<div style="display:flex;gap:10px;flex-wrap:wrap">'
    +CONN_NETS().map(([k,label])=>{ const on=!!chStatus[k]; const n=netT[k]||0;
      return '<div class="tdChan" data-net="'+k+'" style="flex:1;min-width:130px;border:1px solid var(--line);border-radius:var(--r);padding:12px;cursor:pointer'+(on?'':';opacity:.75')+'">'
        +'<div style="display:flex;align-items:center;gap:8px"><span style="width:26px;height:26px;border-radius:50%;flex:none;display:grid;place-items:center;background:'+(on?'var('+NETVAR[k]+')':'var(--line2)')+'"><svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><path d="'+NETICON[k]+'"></path></svg></span><b style="font-size:13.5px">'+label+'</b></div>'
        +(on?'<div style="font-size:12px;color:var(--muted);margin-top:6px">'+n+' сьогодні · <span style="color:var(--brand)">✓ підключено</span></div>'
            :'<div style="font-size:12px;color:var(--muted);margin-top:6px">не підключено</div><button class="ghost tdChanGo need-manage" style="margin-top:6px;padding:4px 10px;font-size:11.5px;width:100%">Підключити →</button>')
        +'</div>'; }).join('')
    +'</div></div>';
  const tiles=[
    th?['🔥 Стрік Threads', th.streak+' дн.', th.postedToday?'сьогодні вже є пост ✓':'<span style="color:var(--danger)">сьогодні ще пусто</span>']:null,
    cmOn?['💬 Коменти','<span id="tdComm"><span class="spin"></span></span>','без відповіді · клік = відповісти']:null,
    ['✈️ Вчора вийшло', String(t.publishedYesterday||0), 'публікацій · клік = аналітика'],
    ['💡 Ідеї в банку', String(t.ideas||0), 'клік = відкрити'],
  ].filter(Boolean);
  w.innerHTML=funnelHtml+qsHtml+failHtml+egHtml
    +'<div class="stat-grid" style="margin-bottom:16px">'+tiles.map((s,i)=>'<div class="stat tdTile" data-tile="'+i+'" style="cursor:pointer"><div class="l">'+s[0]+'</div><div class="v" style="font-size:21px">'+s[1]+'</div><div class="d">'+s[2]+'</div></div>').join('')+'</div>'
    +'<div class="grid2" style="align-items:start">'
      +'<div class="panel" style="margin:0"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><div style="font-weight:700;font-size:14.5px">📤 Сьогодні виходить</div><button class="ghost" id="tdCal" style="margin-left:auto;padding:5px 11px;font-size:12px">🗓 Календар</button></div>'+slots+'</div>'
      +'<div class="panel" style="margin:0"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><div style="font-weight:700;font-size:14.5px">✅ На затвердження</div><button class="ghost" id="tdAll" style="margin-left:auto;padding:5px 11px;font-size:12px">Всі чернетки →</button></div>'+drafts+'</div>'
    +'</div>'
    +'<div class="panel need-draft" style="margin-top:16px"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">'
      +'<div style="flex:1;min-width:220px"><div style="font-weight:700;font-size:14.5px;margin-bottom:3px">⚡ Зробити зараз</div>'
      +(t.nextSlot?'<div style="font-size:13px;color:var(--ink2)">Наступна тема плану: <b>'+esc(String(t.nextSlot.theme||'').slice(0,90))+'</b> <span style="color:var(--faint)">('+esc(String(t.nextSlot.slot_date).slice(5))+')</span></div>':'<div style="font-size:13px;color:var(--muted)">План порожній - згенеруй скелет у «Публікація → План і ритм».</div>')+'</div>'
      +(t.nextSlot?'<button class="primary need-draft" id="tdGenSlot">✍️ Пост із теми дня</button>':'')
      +(th?'<button class="ghost need-draft" id="tdTakes" title="3 короткі тейки в чернетки - врятувати день у Threads">🧵 3 тейки</button>':'')
    +'</div></div>'
    +chanHtml;
  // дії
  w.querySelectorAll('.tdFn').forEach(el=>el.onclick=()=>funnel[+el.dataset.fn][3]());
  w.querySelectorAll('.tdEg').forEach(b=>b.onclick=async()=>{ const id=b.dataset.post;
    if(b.dataset.act==='open'){ openComposer(id); return; }
    if(!confirm('Скасувати цей повтор? Пост-оригінал лишається у вічнозеленій черзі й повернеться після паузи.')) return;
    b.disabled=true; try{ await api('/posts/'+id,{method:'DELETE'}); flash('Повтор скасовано'); loadToday(); }catch(e){ b.disabled=false; flash('⚠ '+e.message); } });
  w.querySelectorAll('.tdChan').forEach(el=>el.onclick=(ev)=>{ ev.stopPropagation(); selectView('settings'); setSTab('channels'); });
  w.querySelectorAll('.qsGo').forEach(b=>b.onclick=()=>qsSteps[+b.dataset.i][5]());
  w.querySelectorAll('.tdRow').forEach(r=>r.onclick=()=>openComposer(r.dataset.post,{scheduledAt:r.dataset.at,slotId:r.dataset.slot}));
  w.querySelectorAll('.tdEdit').forEach(b=>b.onclick=()=>openComposer(b.dataset.post));
  w.querySelectorAll('.tdOk').forEach(b=>b.onclick=async()=>{ b.disabled=true;
    try{ await api('/posts/'+b.dataset.post+'/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'approved'})}); flash('✅ Затверджено'); loadToday(); try{ loadStudioPosts(); }catch(e){} try{loadGuide(true);}catch(e){} }
    catch(e){ flash('⚠ '+e.message); b.disabled=false; } });
  const tCal=$('tdCal'); if(tCal) tCal.onclick=()=>{ selectView('publish'); setPTab('cal'); };
  const tAll=$('tdAll'); if(tAll) tAll.onclick=()=>{ selectView('create'); setCTab('posts'); };
  w.querySelectorAll('.tdFix').forEach(b=>b.onclick=()=>openComposer(b.dataset.post,{slotId:b.dataset.slot}));
  w.querySelectorAll('.tdTile').forEach(el=>el.onclick=()=>{ const lbl=tiles[+el.dataset.tile][0];
    if(lbl.includes('Коменти')) openComments();
    else if(lbl.includes('Ідеї')){ selectView('create'); setCTab('ideas'); }
    else if(lbl.includes('Чернеток')){ selectView('create'); setCTab('posts'); }
    else if(lbl.includes('матеріали')){ selectView('create'); setCTab('materials'); }
    else if(lbl.includes('Вчора')||lbl.includes('Стрік')) selectView('analytics'); });
  const tGen=$('tdGenSlot'); if(tGen) tGen.onclick=async()=>{ tGen.disabled=true; aiBusy('✍️ Генерую пост із теми дня…');
    try{ await api('/plan/slots/'+t.nextSlot.id+'/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({from:'theme'})}); flash('Чернетка готова ✓'); loadToday(); try{ loadStudioPosts(); }catch(e){} }
    catch(e){ flash('⚠ '+e.message); tGen.disabled=false; } finally{ aiDone(); } };
  const tTk=$('tdTakes'); if(tTk) tTk.onclick=async()=>{ tTk.disabled=true; aiBusy('🧵 Пишу тейки…');
    try{ const r=await api('/posts/threads-takes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({count:3})}); flash('🧵 +'+r.created+' чернеток'); loadToday(); }
    catch(e){ flash('⚠ '+e.message); tTk.disabled=false; } finally{ aiDone(); } };
  // лічильник коментарів - окремо (живі виклики мереж, не блокують екран); чого бракує - у підказці
  if(cmOn){ api('/comments/inbox?countOnly=1').then(r=>{ const el=$('tdComm'); if(!el) return; el.textContent=String(r.count||0);
      if((r.needs||[]).length) el.title=r.needs.map(n=>n.text).join('\n'); })
    .catch(()=>{ const el=$('tdComm'); if(el){ el.textContent='—'; el.title='не вдалося прочитати коментарі'; } }); }
}

// ===================== 📈 АНАЛІТИКА =====================
// Екран будується з ОДНОГО запиту /analytics/posts (уся арифметика - на сервері, у чистому
// analytics.ts), фільтр «період × мережа» зверху керує всім нижче. Графіки - звичайний SVG без
// бібліотек: кольори мереж з валідованої палітри (.viz у app.html), колір іде за мережею, а не за
// порядком (фільтр не перефарбовує ті, що лишились). Кожен графік має таблицю-двійника, а підказка
// при наведенні лише доповнює: жодне число не сховане тільки в ній.
const AN_NETS=['threads','instagram','facebook','telegram','youtube'];
const AN_LABEL={threads:'Threads',instagram:'Instagram',facebook:'Facebook',telegram:'Telegram',linkedin:'LinkedIn',youtube:'YouTube',tiktok:'TikTok'};
const AN_ICON={threads:'🧵',instagram:'📸',facebook:'📘',telegram:'✈️',linkedin:'💼',youtube:'▶️',tiktok:'🎵'};
const AN_MEDIA={text:'Текст',photo:'Фото',carousel:'Карусель',video:'Відео',story:'Сторіс'};
const AN_PERIODS=[[30,'30 днів'],[90,'90 днів'],[365,'Рік']];
const SVGNS='http://www.w3.org/2000/svg';
const anPlural=(n,a,b,c)=>{ const x=Math.abs(n)%100, y=x%10; return (x>10&&x<20)?c:y===1?a:(y>=2&&y<=4)?b:c; };
const anPosts=(n)=>n+' '+anPlural(n,'пост','пости','постів');
const fmtN=(v)=>v==null?'—':Math.round(v).toLocaleString('uk-UA');
const fmtK=(v)=>{ if(v==null) return '—'; const a=Math.abs(v);
  if(a>=1e6) return (v/1e6).toFixed(a>=1e7?0:1).replace('.',',')+' млн';
  if(a>=1e4) return Math.round(v/1e3)+' тис.';
  if(a>=1e3) return (v/1e3).toFixed(1).replace('.',',')+' тис.';
  return String(Math.round(v)); };
// ×0.04 не показуємо «×0.0»: це не нуль, а пост, який побачили в 25 разів менше за звичайний
const fmtX=(m)=>m==null?'—':(m>0&&m<0.1?'×'+(Math.round(m*100)/100).toFixed(2):'×'+(Math.round(m*10)/10).toFixed(1));
// скільки минуло від публікації до знімка цифр (для постів, що ще набирають перегляди)
const anSnapAge=(h)=>h==null?'перші години':h<1?Math.max(1,Math.round(h*60))+' хв':Math.round(h)+' год';
const fmtPct=(v)=>v==null?'—':(v*100).toFixed(1).replace('.',',')+'%';
const fmtDay=(ymd)=>ymd?ymd.slice(8,10)+'.'+ymd.slice(5,7):'';

function sv(tag,attrs,parent){ const e=document.createElementNS(SVGNS,tag); for(const k in attrs) e.setAttribute(k,attrs[k]); if(parent) parent.appendChild(e); return e; }
function niceMax(v){ if(!(v>0)) return 1; const p=Math.pow(10,Math.floor(Math.log10(v))), f=v/p; return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p; }
// стовпчик: 4px заокруглення лише на кінці даних, біля осі - прямо
function barPath(x,y,w,h,r){ r=Math.min(r,w/2,h); return 'M'+x+','+(y+h)+'V'+(y+r)+'Q'+x+','+y+' '+(x+r)+','+y+'H'+(x+w-r)+'Q'+(x+w)+','+y+' '+(x+w)+','+(y+r)+'V'+(y+h)+'Z'; }

// одна підказка на всі графіки; текст ставиться лише через textContent (назви постів - дані людей)
function vizTip(){ let t=$('vizTip'); if(!t){ t=document.createElement('div'); t.id='vizTip'; t.className='viztip'; t.setAttribute('role','tooltip'); document.body.appendChild(t); } return t; }
function showTip(ev,anchor,head,rows){
  const t=vizTip(); t.textContent='';
  if(head){ const h=document.createElement('div'); h.className='vt-h'; h.textContent=head; t.appendChild(h); }
  rows.forEach(r=>{ const row=document.createElement('div'); row.className='vt-r';
    if(r.color){ const k=document.createElement('span'); k.className='vt-k'; k.style.background=r.color; row.appendChild(k); }
    const v=document.createElement('b'); v.textContent=r.value; row.appendChild(v);
    if(r.name){ const n=document.createElement('span'); n.className='vt-n'; n.textContent=r.name; row.appendChild(n); }
    t.appendChild(row); });
  t.style.display='block';
  let x,y; if(ev&&ev.type!=='focus'&&ev.clientX!=null){ x=ev.clientX; y=ev.clientY; } else { const b=anchor.getBoundingClientRect(); x=b.left+b.width/2; y=b.top; }
  const w=t.offsetWidth, h=t.offsetHeight; let left=x+14, top=y-h-10;
  if(left+w>innerWidth-8) left=x-w-14; if(left<8) left=8; if(top<8) top=y+18;
  t.style.left=left+'px'; t.style.top=top+'px';
}
function hideTip(){ const t=$('vizTip'); if(t) t.style.display='none'; }
function tipOn(el,fn){ el.addEventListener('pointermove',fn); el.addEventListener('pointerleave',hideTip); el.addEventListener('focus',fn); el.addEventListener('blur',hideTip); }

// ---- стовпчики за тижнями/місяцями: перегляди, складені по мережах ----
function chartColumns(host,series){
  host.textContent='';
  const nets=series.nets, B=series.buckets;
  if(!nets.length||!B.length){ host.innerHTML='<div class="empty">Ще нема переглядів за цей період: статистику віддають Threads, Instagram і Facebook, і вона збирається сама - свіжі пости кожні 6 годин, далі раз на добу.</div>'; return; }
  if(nets.length>1){ const lg=document.createElement('div'); lg.className='vz-legend';
    nets.forEach(n=>{ const s=document.createElement('span'); const sw=document.createElement('i'); sw.className='vz-sw'; sw.style.background='var(--viz-'+n+')'; s.appendChild(sw); s.appendChild(document.createTextNode(AN_LABEL[n])); lg.appendChild(s); });
    host.appendChild(lg); }
  const W=Math.max(280,host.clientWidth||600), H=230, pl=50, pr=8, pt=18, pb=28, pw=W-pl-pr, ph=H-pt-pb;
  const tot=B.map(b=>nets.reduce((a,n)=>a+(b.views[n]||0),0));
  const max=niceMax(Math.max(0,...tot));
  const svg=sv('svg',{width:W,height:H,viewBox:'0 0 '+W+' '+H,role:'img','aria-label':'Перегляди за '+(series.unit==='week'?'тижнями':'місяцями')+'; точні числа - у таблиці'},host);
  for(let i=0;i<=4;i++){ const y=pt+ph-ph*i/4; sv('line',{x1:pl,x2:W-pr,y1:y,y2:y,class:i?'vz-grid':'vz-base'},svg);
    const t=sv('text',{x:pl-7,y:y+4,class:'vz-tick','text-anchor':'end'},svg); t.textContent=fmtK(max*i/4); }
  const band=pw/B.length, bw=Math.min(24,Math.max(5,band*0.62));
  const every=Math.max(1,Math.ceil(B.length/Math.max(1,Math.floor(pw/46))));
  const maxI=tot.indexOf(Math.max(...tot)), lastI=B.length-1;
  B.forEach((b,i)=>{
    const cx=pl+band*i+band/2, x=cx-bw/2;
    const segs=nets.map(n=>({n,v:b.views[n]||0})).filter(s=>s.v>0);
    let yb=pt+ph;
    segs.forEach((s,k)=>{ const h=ph*s.v/max, gap=k>0&&h>3?2:0, y=yb-h, hh=Math.max(0.6,h-gap);
      if(k===segs.length-1) sv('path',{d:barPath(x,y,bw,hh,4),style:'fill:var(--viz-'+s.n+')'},svg);
      else sv('rect',{x,y,width:bw,height:hh,style:'fill:var(--viz-'+s.n+')'},svg);
      yb=y; });
    // підпис - вибірково: найвищий і останній стовпчик; біля краю вирівнюємо до стовпчика, а не по центру,
    // інакше число обрізається рамкою графіка
    const anchorAt=(half)=>cx+half>W-2?['end',x+bw]:cx-half<pl?['start',x]:['middle',cx];
    if(tot[i]>0&&(i===maxI||i===lastI)){ const lab=fmtK(tot[i]), tw=lab.length*6.8, a=anchorAt(tw/2);
      const lx0=a[0]==='end'?a[1]-tw:a[0]==='start'?a[1]:a[1]-tw/2, lx1=lx0+tw, base=yb-6;
      // сусідній вищий стовпчик під підписом - не пишемо (число є в підказці й таблиці)
      const hits=[i-1,i+1].some(j=>{ if(j<0||j>lastI) return false; const xj=pl+band*j+band/2-bw/2, topj=pt+ph-ph*tot[j]/max;
        return lx0<xj+bw&&lx1>xj&&topj<base; });
      if(!hits){ const t=sv('text',{x:a[1],y:base,class:'vz-lab','text-anchor':a[0]},svg); t.textContent=lab; } }
    // дати - кожна N-та й остання, але не впритул до останньої (інакше «14.0921.09»)
    if(i===lastI||(i%every===0&&lastI-i>=every)){ const a=anchorAt(b.label.length*3.2);
      const t=sv('text',{x:a[1],y:H-9,class:'vz-tick','text-anchor':a[0]},svg); t.textContent=b.label; }
    const hit=sv('rect',{x:pl+band*i,y:pt,width:band,height:ph,class:'vz-hit',tabindex:'0','aria-label':b.label+': '+fmtN(tot[i])+' переглядів'},svg);
    tipOn(hit,(e)=>showTip(e,hit,(series.unit==='week'?'Тиждень з '+b.label:b.label)+' · '+anPosts(b.posts),
      nets.map(n=>({value:fmtN(b.views[n]||0),name:AN_LABEL[n],color:'var(--viz-'+n+')'})).concat(nets.length>1?[{value:fmtN(tot[i]),name:'разом'}]:[])));
  });
}
function tableColumns(series){
  const nets=series.nets;
  return '<div style="overflow-x:auto"><table class="vz-tbl"><tr><th>'+(series.unit==='week'?'Тиждень з':'Місяць')+'</th><th>Постів</th>'+nets.map(n=>'<th>'+AN_LABEL[n]+'</th>').join('')+(nets.length>1?'<th>Разом</th>':'')+'</tr>'
    +series.buckets.map(b=>{ const t=nets.reduce((a,n)=>a+(b.views[n]||0),0);
      return '<tr><td>'+esc(b.label)+'</td><td>'+b.posts+'</td>'+nets.map(n=>'<td>'+fmtN(b.views[n]||0)+'</td>').join('')+(nets.length>1?'<td><b>'+fmtN(t)+'</b></td>':'')+'</tr>'; }).join('')+'</table></div>';
}

// ---- підписники: окрема мініатюра на мережу (масштаби різні - одна вісь сплющила б малі) ----
function chartFollowers(host,followers){
  host.textContent='';
  // 👥 ключ - мережа або «мережа:акаунт» (кілька акаунтів однієї мережі - у кожного своя картка)
  const nets=Object.keys(followers||{}).filter(k=>AN_NETS.includes((followers[k]&&followers[k].net)||k.split(':')[0]))
    .sort((x,y)=>AN_NETS.indexOf((followers[x].net)||x.split(':')[0])-AN_NETS.indexOf((followers[y].net)||y.split(':')[0]));
  if(!nets.length){ host.innerHTML='<div class="empty">Знімків підписників ще нема. Перший зʼявиться з найближчим збором статистики (раз на 6 годин) - або натисни «↻ Оновити статистику».</div>'; return; }
  const grid=document.createElement('div'); grid.className='vz-facets'; host.appendChild(grid);
  const cards=[];
  nets.forEach(key=>{ const f=followers[key], n=f.net||key.split(':')[0];
    const card=document.createElement('div'); card.className='vz-facet'; grid.appendChild(card);
    const fnm=document.createElement('div'); fnm.className='fn'; const lk=document.createElement('i'); lk.className='vz-lk'; lk.style.background='var(--viz-'+n+')'; fnm.appendChild(lk); fnm.appendChild(document.createTextNode(AN_LABEL[n]+(f.label?' '+f.label:''))); card.appendChild(fnm);
    const fv=document.createElement('div'); fv.className='fv'; fv.textContent=fmtN(f.now); card.appendChild(fv);
    const fh=document.createElement('div'); fh.className='fh';
    if(f.delta!=null){ const d=document.createElement('span'); d.className=f.delta>0?'vz-up':f.delta<0?'vz-down':'vz-dz'; d.style.fontWeight='700';
      d.textContent=(f.delta>0?'▲ +':f.delta<0?'▼ ':'')+fmtN(f.delta); fh.appendChild(d); fh.appendChild(document.createTextNode(' з '+fmtDay(f.since))); }
    else fh.textContent='перший знімок - зміну покаже з наступних днів';
    card.appendChild(fh);
    cards.push([n,f,card,AN_LABEL[n]+(f.label?' '+f.label:'')]); });
  // ширину міряємо, коли в сітці вже ВСІ картки: одна картка в auto-fill займала б увесь рядок
  cards.forEach(([n,f,card,lab])=>{
    const pts=f.points||[];
    if(pts.length<2) return;
    const W=Math.max(120,card.clientWidth-26), H=58, pad=6;
    const vals=pts.map(p=>p.n); let lo=Math.min(...vals), hi=Math.max(...vals); if(lo===hi){ lo-=1; hi+=1; }
    const X=(i)=>pad+(W-2*pad)*(pts.length===1?0.5:i/(pts.length-1)), Y=(v)=>pad+(H-2*pad)*(1-(v-lo)/(hi-lo));
    const svg=sv('svg',{width:W,height:H,viewBox:'0 0 '+W+' '+H,role:'img','aria-label':'Підписники '+lab+': від '+fmtN(pts[0].n)+' до '+fmtN(pts[pts.length-1].n)},card);
    svg.style.marginTop='6px';
    sv('path',{d:pts.map((p,i)=>(i?'L':'M')+X(i).toFixed(1)+','+Y(p.n).toFixed(1)).join(''),style:'fill:none;stroke:var(--viz-'+n+');stroke-width:2;stroke-linejoin:round;stroke-linecap:round'},svg);
    const last=pts.length-1;
    sv('circle',{cx:X(last),cy:Y(pts[last].n),r:4,style:'fill:var(--viz-'+n+');stroke:var(--surface);stroke-width:2'},svg);
    const cross=sv('line',{x1:0,x2:0,y1:0,y2:H,class:'vz-base',style:'display:none'},svg);
    const dot=sv('circle',{r:4,style:'display:none;fill:var(--viz-'+n+');stroke:var(--surface);stroke-width:2'},svg);
    const hit=sv('rect',{x:0,y:0,width:W,height:H,class:'vz-hit',tabindex:'0','aria-label':'Підписники '+lab+' по днях'},svg);
    const at=(e)=>{ let i=last; if(e&&e.type!=='focus'&&e.clientX!=null){ const b=svg.getBoundingClientRect(); const rel=(e.clientX-b.left-pad)/(W-2*pad); i=Math.max(0,Math.min(last,Math.round(rel*last))); }
      cross.setAttribute('x1',X(i)); cross.setAttribute('x2',X(i)); cross.style.display=''; dot.setAttribute('cx',X(i)); dot.setAttribute('cy',Y(pts[i].n)); dot.style.display='';
      showTip(e,hit,fmtDay(pts[i].day),[{value:fmtN(pts[i].n),name:'підписників '+lab,color:'var(--viz-'+n+')'}]); };
    tipOn(hit,at); hit.addEventListener('pointerleave',()=>{ cross.style.display='none'; dot.style.display='none'; }); hit.addEventListener('blur',()=>{ cross.style.display='none'; dot.style.display='none'; });
  });
}

// ---- «що впливає»: множник до норми, логарифмічна шкала ×0.5…×2 навколо ×1 ----
// (×2 і ×0.5 - однакова відстань від норми; далі стовпчик упирається в край, число пише правду)
const multPos=(m)=>{ const l=Math.max(-1,Math.min(1,Math.log2(Math.max(m,0.01)))); return l*50; }; // % від центру
function chartDrivers(host,drivers){
  host.textContent='';
  if(!drivers.length){ host.innerHTML='<div class="empty">Порівнювати поки нічого: або статистики ще замало, або всі пости однакові за цими ознаками.</div>'; return; }
  const grid=document.createElement('div'); grid.className='vz-drv'; host.appendChild(grid);
  drivers.forEach(d=>{
    const f=document.createElement('div'); f.className='vz-dfacet'; grid.appendChild(f);
    const t=document.createElement('div'); t.className='dt'; t.textContent=d.title; f.appendChild(t);
    const h=document.createElement('div'); h.className='dh'; h.textContent=d.hint; f.appendChild(h);
    d.groups.forEach(g=>{
      const row=document.createElement('div'); row.className='vz-drow'; row.tabIndex=0; f.appendChild(row);
      const l=document.createElement('span'); l.className='vz-dl'; l.textContent=g.label; const n=document.createElement('i'); n.textContent=String(g.n); l.appendChild(n); row.appendChild(l);
      const tr=document.createElement('span'); tr.className='vz-dtrack'; row.appendChild(tr);
      const mid=document.createElement('span'); mid.className='vz-dmid'; tr.appendChild(mid);
      const p=multPos(g.median), bar=document.createElement('span');
      bar.className='vz-dbar '+(p>=0?'up':'down')+(g.thin?' thin':'');
      bar.style.left=(p>=0?50:50+p)+'%'; bar.style.width=Math.max(Math.abs(p),0.8)+'%'; tr.appendChild(bar);
      const v=document.createElement('b'); v.className='vz-dv'+(g.thin?' thin':''); v.textContent=fmtX(g.median); row.appendChild(v);
      row.setAttribute('aria-label',d.title+', '+g.label+': '+fmtX(g.median)+' від норми, '+anPosts(g.n)+(g.thin?', мало даних':''));
      tipOn(row,(e)=>showTip(e,row,d.title+' · '+g.label,[{value:fmtX(g.median),name:'від твоєї норми',color:g.thin?'var(--viz-thin)':(p>=0?'var(--viz-up)':'var(--viz-down)')},{value:anPosts(g.n),name:g.thin?'мало даних - лише орієнтир':'у групі'}]));
    });
    const ax=document.createElement('div'); ax.className='vz-daxis'; ax.innerHTML='<div></div><div><span style="left:0">×0.5</span><span style="left:50%;transform:translateX(-50%)">×1</span><span style="right:0">×2</span></div><div></div>'; f.appendChild(ax);
  });
}

// ---- теплова карта: день тижня × час доби, медіана множника ----
function heatColor(m){ return m<0.7?['var(--viz-down)','#fff']:m<0.87?['var(--viz-down2)','var(--ink)']:m<=1.15?['var(--viz-mid)','var(--ink)']:m<1.5?['var(--viz-up2)','var(--ink)']:['var(--viz-up)','#fff']; }
function chartHeat(host,heat){
  host.textContent='';
  if(!heat.cells.length){ host.innerHTML='<div class="empty">Ще нема постів зі статистикою, щоб побачити, коли вони заходять краще.</div>'; return; }
  const tbl=document.createElement('table'); tbl.className='vz-heat'; host.appendChild(tbl);
  const hr=document.createElement('tr'); hr.appendChild(document.createElement('th'));
  heat.cols.forEach(c=>{ const th=document.createElement('th'); th.textContent=c; hr.appendChild(th); }); tbl.appendChild(hr);
  heat.rows.forEach((rl,r)=>{ const tr=document.createElement('tr'); const th=document.createElement('th'); th.textContent=rl; tr.appendChild(th);
    heat.cols.forEach((cl,c)=>{ const td=document.createElement('td'); const cell=heat.cells.find(x=>x.r===r&&x.c===c);
      if(!cell){ td.className='none'; td.textContent='–'; td.setAttribute('aria-label',rl+', '+cl+': постів не було'); }
      else { const col=heatColor(cell.median); td.style.background=col[0]; td.style.color=col[1]; td.tabIndex=0;
        const b=document.createElement('b'); b.textContent=fmtX(cell.median); td.appendChild(b);
        const i=document.createElement('i'); i.textContent=anPosts(cell.n); td.appendChild(i);
        td.setAttribute('aria-label',rl+', '+cl+': '+fmtX(cell.median)+' від норми, '+anPosts(cell.n));
        tipOn(td,(e)=>showTip(e,td,rl+' · '+cl,[{value:fmtX(cell.median),name:'від твоєї норми'},{value:anPosts(cell.n),name:cell.n<3?'мало даних - лише орієнтир':'у клітинці'}])); }
      tr.appendChild(td); });
    tbl.appendChild(tr); });
  const sc=document.createElement('div'); sc.className='vz-scale';
  [['var(--viz-down)','гірше: до ×0.7'],['var(--viz-down2)','×0.7-0.87'],['var(--viz-mid)','≈ норма'],['var(--viz-up2)','×1.15-1.5'],['var(--viz-up)','краще: від ×1.5']].forEach(x=>{
    const s=document.createElement('span'); const sw=document.createElement('i'); sw.className='vz-sw'; sw.style.background=x[0]; s.appendChild(sw); s.appendChild(document.createTextNode(x[1])); sc.appendChild(s); });
  const note=document.createElement('span'); note.textContent='клітинка з 1-2 постами - орієнтир, не правило'; sc.appendChild(note);
  host.appendChild(sc);
}

// ---- таблиця всіх публікацій ----
const AN_COLS=[['created_at','Пост'],['views','Перегляди'],['likes','Лайки'],['replies','Коментарі'],['shares','Поширення'],['saves','Збереження'],['er','ER'],['mult','×Норма']];
// «Підписались після поста» віддає лише Instagram - колонку показуємо, коли така цифра є хоч в одного поста
const anCols=()=>(AnData&&(AnData.posts||[]).some(p=>p.follows!=null))?AN_COLS.slice(0,6).concat([['follows','Підписались']],AN_COLS.slice(6)):AN_COLS;
function anSorted(){
  const k=AnSort.key, dir=AnSort.dir;
  return (AnData.posts||[]).slice().sort((a,b)=>{ const x=a[k], y=b[k];
    if(x==null&&y==null) return 0; if(x==null) return 1; if(y==null) return -1; // «невідомо» завжди внизу
    return (x<y?-1:x>y?1:0)*dir; });
}
// 👥 у мережі кілька акаунтів - біля поста пишемо, яким він вийшов
const anMulti=(net)=>!!(AnData&&(AnData.accounts||[]).some(x=>x.net===net));
function renderAnTable(){
  const box=$('anTbl'); if(!box||!AnData) return;
  const rows=anSorted(), shown=rows.slice(0,AnShown);
  if(!rows.length){ box.innerHTML='<div class="empty">За цей період публікацій не було.</div>'; return; }
  const cell=(p,k)=>{ const v=p[k];
    if(k==='mult'&&p.young) return '<td class="na" title="'+esc('Пост ще набирає перегляди: цифри зняті через '+anSnapAge(p.snap_h)+' після публікації. З нормою порівняємо, коли мине 2 доби - раніше будь-який пост виглядав би слабким.')+'">🕐 набирає</td>';
    if(v==null){ const why=k==='views'&&p.error?p.error:(p.net==='telegram'||p.net==='linkedin'?AN_LABEL[p.net]+' не віддає статистику окремих постів':'мережа цього не віддала'); return '<td class="na" title="'+esc(why)+'">—</td>'; }
    if(k==='er') return '<td>'+fmtPct(v)+'</td>';
    if(k==='mult') return '<td><b class="'+(v>=1.5?'vz-up':v<0.7?'vz-down':'')+'">'+(v>=1.5?'▲ ':v<0.7?'▼ ':'')+fmtX(v)+'</b></td>';
    return '<td>'+fmtN(v)+'</td>'; };
  const COLS=anCols();
  box.innerHTML='<div style="overflow-x:auto"><table class="an-tbl"><tr>'+COLS.map(c=>{ const on=AnSort.key===c[0];
      return '<th aria-sort="'+(on?(AnSort.dir>0?'ascending':'descending'):'none')+'"><button class="'+(on?'on':'')+'" data-k="'+c[0]+'">'+c[1]+(on?(AnSort.dir>0?' ↑':' ↓'):'')+'</button></th>'; }).join('')+'</tr>'
    +shown.map(p=>'<tr><td><button class="pt" data-id="'+esc(p.post_id)+'" title="Відкрити пост">'+esc(p.title||'(без тексту)')+'</button>'
      +'<div class="pm">'+(AN_ICON[p.net]||'')+' '+esc(AN_LABEL[p.net]||p.net)+(anMulti(p.net)&&p.account_name?' '+esc(p.account_name):'')+' · '+esc(new Date(p.created_at).toLocaleString('uk-UA',{timeZone:TZ,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+' · '+esc(AN_MEDIA[p.media]||p.media)
      +(p.permalink?' · <a href="'+esc(p.permalink)+'" target="_blank" rel="noopener" title="Відкрити в мережі" style="color:var(--brand);text-decoration:none;font-weight:700">↗</a>':'')+'</div></td>'
      +COLS.slice(1).map(c=>cell(p,c[0])).join('')+'</tr>').join('')+'</table></div>'
    +(rows.length>shown.length?'<button class="ghost" id="anMore" style="margin-top:10px">Показати ще ('+(rows.length-shown.length)+')</button>':'');
  box.querySelectorAll('th button').forEach(b=>b.onclick=()=>{ const k=b.dataset.k; AnSort=AnSort.key===k?{key:k,dir:-AnSort.dir}:{key:k,dir:-1}; renderAnTable(); });
  box.querySelectorAll('.pt').forEach(b=>b.onclick=()=>openComposer(b.dataset.id));
  const more=$('anMore'); if(more) more.onclick=()=>{ AnShown+=50; renderAnTable(); };
}
function anCsv(){
  if(!AnData) return;
  const q=(s)=>'"'+String(s==null?'':s).replace(/"/g,'""')+'"', dec=(v,d)=>v==null?'':String(Math.round(v*Math.pow(10,d))/Math.pow(10,d)).replace('.',',');
  const head=['Дата','Мережа','Пост','Тип','Перегляди','Охоплення','Лайки','Коментарі','Поширення','Збереження','Підписались','ER %','×Норма','Посилання'];
  const lines=[head.map(q).join(';')].concat(anSorted().map(p=>[
    new Date(p.created_at).toLocaleString('uk-UA',{timeZone:TZ}), (AN_LABEL[p.net]||p.net)+(anMulti(p.net)&&p.account_name?' '+p.account_name:''), p.title, AN_MEDIA[p.media]||p.media,
    p.views??'', p.reach??'', p.likes??'', p.replies??'', p.shares??'', p.saves??'', p.follows??'', p.er==null?'':dec(p.er*100,2), dec(p.mult,2), p.permalink||'',
  ].map((v,i)=>i===2||i===0||i===13||i===1||i===3?q(v):v).join(';')));
  const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}); // BOM - щоб Excel прочитав кирилицю
  // імʼя файлу латиницею: кирилицю в download Chromium мовчки замінює на «download»
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='holos-stats-'+AnData.from+'-'+AnData.to+'.csv';
  document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },500);
}

function anCoverage(a){
  const parts=[], cov=a.coverage||{}, con=a.connected||{};
  const anyMeasured=con.threads||con.meta||con.youtube;
  if(!anyMeasured) parts.push('Перегляди, лайки й коментарі окремих постів віддають <b>Threads, Instagram, Facebook і YouTube</b> - підключи їх у Налаштування → Канали, і статистика почне збиратись сама.');
  ['threads','instagram','facebook','youtube'].forEach(n=>{ const c=cov[n]; if(!c||!c.published) return;
    if(!c.measured&&c.error){ const perm=/дозвол|permission/i.test(c.error);
      parts.push('<span class="warn">'+AN_LABEL[n]+': перегляди недоступні</span> - '+(perm?(n==='facebook'
        ?'Meta не дала дозволу на статистику дописів. <a href="#" onclick="return connectPopup(\'/api/integrations/meta/connect?add=insights\')" style="color:var(--brand)">📈 Дозволити статистику Facebook</a> (вікно Meta; залиш галочки увімкненими) - реакції й коментарі збираються й без цього.'
        :'Meta не дала дозволу на статистику постів. Перепідключи '+AN_LABEL[n]+' у Налаштування → Канали і залиш увімкненими всі галочки; лайки й коментарі, якщо їх видно в таблиці, збираються й без цього.'):esc(c.error.slice(0,160)))); }
    else if(c.measured<c.published) parts.push(AN_LABEL[n]+': статистика є для '+c.measured+' з '+c.published+' публікацій (нові пости отримують цифри з найближчим збором).'); });
  const fresh=(a.posts||[]).filter(p=>p.young).length;
  if(fresh) parts.push('🕐 '+fresh+' '+anPlural(fresh,'свіжий пост ще набирає','свіжі пости ще набирають','свіжих постів ще набирають')+' перегляди: з нормою і у висновках вони зʼявляться, коли мине 2 доби після публікації, а цифри оновлюються кожні 6 годин.');
  if(cov.tiktok&&cov.tiktok.published) parts.push('TikTok: статистику постів поки не збираємо (для неї TikTok вимагає окремий дозвіл) - тут лише публікації.');
  const noPer=['telegram','linkedin'].filter(n=>cov[n]&&cov[n].published);
  if(noPer.length) parts.push(noPer.map(n=>AN_LABEL[n]).join(' і ')+' не '+(noPer.length>1?'віддають':'віддає')+' через API переглядів окремих постів - тут рахуємо '+(noPer.includes('telegram')?'публікації і підписників каналу.':'лише публікації.'));
  const last=Object.values(cov).map(c=>c.lastFetch).filter(Boolean).sort().pop();
  if(last) parts.push('Статистику оновлено '+new Date(last).toLocaleString('uk-UA',{timeZone:TZ,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+'.');
  return parts.length?'<div class="ancov">'+parts.map(p=>'<div>'+p+'</div>').join('')+'</div>':'';
}
function anKpi(a){
  const k=a.kpi, days=a.days;
  const dl=(cur,prev)=>{ if(!prev||cur==null) return '<div class="vz-delta vz-dz">попередніх '+days+' дн. нема з чим порівняти</div>';
    const p=Math.round((cur-prev)/prev*100); if(!p) return '<div class="vz-delta vz-dz">як у попередні '+days+' дн.</div>';
    return '<div class="vz-delta"><span class="'+(p>0?'vz-up':'vz-down')+'">'+(p>0?'▲ +':'▼ ')+p+'%</span> <span class="vz-dsub">до попередніх '+days+' дн.</span></div>'; };
  const erD=(k.er!=null&&k.erPrev!=null)?(()=>{ const d=Math.round((k.er-k.erPrev)*1000)/10; if(!d) return '<div class="vz-delta vz-dz">як у попередні '+days+' дн.</div>';
    return '<div class="vz-delta"><span class="'+(d>0?'vz-up':'vz-down')+'">'+(d>0?'▲ +':'▼ ')+String(d).replace('.',',')+' п.п.</span> <span class="vz-dsub">до попередніх</span></div>'; })():'<div class="vz-delta vz-dz">&nbsp;</div>';
  const fl=Object.values(a.followers||{}), fNow=fl.reduce((s,f)=>s+(f.now||0),0), fD=fl.filter(f=>f.delta!=null);
  const fDelta=fD.length?fD.reduce((s,f)=>s+f.delta,0):null;
  const netsSent=Object.entries(k.sendsByNet||{}).map(([n,c])=>(AN_ICON[n]||'')+' '+c).join(' · ');
  const tile=(l,v,d,sub)=>'<div class="stat"><div class="l">'+l+'</div><div class="v">'+v+'</div>'+d+(sub?'<div class="d">'+sub+'</div>':'')+'</div>';
  return '<div class="stat-grid an-kpi" style="margin-bottom:14px">'
    +tile('Публікацій',fmtN(k.posts),dl(k.posts,k.postsPrev),netsSent||'')
    +tile('Перегляди',k.measured?fmtK(k.views):'—',k.measured?dl(k.views,k.viewsPrev):'<div class="vz-delta vz-dz">ще нема статистики</div>','статистика є для '+k.measured+' з '+k.sends)
    +tile('Взаємодії',fmtK(k.interactions),dl(k.interactions,k.interactionsPrev),'лайки, коментарі, поширення, збереження')
    +tile('Залученість',k.er==null?'—':fmtPct(k.er),erD,'взаємодії ÷ перегляди')
    +tile('Підписники',fl.length?fmtK(fNow):'—',fDelta!=null?'<div class="vz-delta"><span class="'+(fDelta>0?'vz-up':fDelta<0?'vz-down':'vz-dz')+'">'+(fDelta>0?'▲ +':fDelta<0?'▼ ':'')+fmtN(fDelta)+'</span> <span class="vz-dsub">за період</span></div>':'<div class="vz-delta vz-dz">&nbsp;</div>',fl.length?'разом у '+fl.length+' '+anPlural(fl.length,'мережі','мережах','мережах'):'знімок зʼявиться з першим збором')
    +'</div>';
}

function drawAnCharts(){
  if(!AnData) return;
  const c=$('anCols'); if(c){ if(AnTableView.cols) c.innerHTML=tableColumns(AnData.series); else chartColumns(c,AnData.series); }
  const f=$('anFollow'); if(f) chartFollowers(f,AnData.followers);
  const d=$('anDrivers'); if(d) chartDrivers(d,AnData.drivers);
  const h=$('anHeat'); if(h) chartHeat(h,AnData.heat);
}

// ---- ♻️ Вічнозелена черга: хіти повертаються через тижні новим постом зі свіжим першим рядком ----
// Повтор стає в календар за добу до виходу (видно тут, у «Сьогодні» й календарі - можна поправити чи
// скасувати). Налаштування й бібліотека - /api/evergreen; правила «що й коли» - evergreen-plan.ts.
async function renderEvergreen(note,color){
  const box=$('egBody'); if(!box) return;
  let v; try{ v=await api('/evergreen'); }catch(e){ box.innerHTML='<div class="hint">⚠ '+esc(e.message)+'</div>'; return; }
  const s=v.settings;
  const day=(iso)=>{ const d=locDate(iso); return d.slice(8,10)+'.'+d.slice(5,7); };
  const when=(iso)=>day(iso)+' '+locHM(iso);
  const act=v.items.filter(i=>i.status==='active'), off=v.items.filter(i=>i.status!=='active');
  const num=(k,val,min,max,w)=>'<input class="txt egNum" data-k="'+k+'" type="number" value="'+val+'" min="'+min+'" max="'+max+'" step="'+(k==='minMult'?'0.1':'1')+'" style="width:'+(w||54)+'px;display:inline-block;padding:4px 7px;font-size:12px">';
  const row='display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line);font-size:12.5px';
  const cut='flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
  box.innerHTML=
    '<label style="display:flex;gap:8px;align-items:center;font-size:13px;cursor:pointer"><input type="checkbox" id="egOn"'+(s.on?' checked':'')+'> <b>Повертати хіти</b>'
      +'<span class="qh" title="Пост, що зайшов краще за звичайні, через кілька тижнів виходить знову - новим постом зі свіжим першим рядком, у найкращий час. Його побачать ті, хто підписався пізніше. Повтор стає в календар за добу до виходу: видно в «Сьогодні» й календарі, можна поправити чи скасувати.">?</span></label>'
    +'<div style="display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;font-size:12px;color:var(--muted);margin:10px 0 6px">'
      +'<span>'+num('perWeek',s.perWeek,1,7)+' на тиждень</span>'
      +'<span>той самий пост - раз на '+num('gapWeeks',s.gapWeeks,2,26)+' тиж.</span>'
      +'<span>до '+num('maxRepeats',s.maxRepeats,1,10)+' разів</span></div>'
    +'<div style="display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;font-size:12px;color:var(--muted)">'
      +'<label style="cursor:pointer"><input type="checkbox" id="egFresh"'+(s.fresh?' checked':'')+'> свіжий перший рядок <span class="qh" title="Дешева модель кабінету переписує лише перший рядок (інший кут, та сама суть) і перевіряє, чи пост не прив\'язаний до дати чи акції, що минула. Копійки за повтор. Без цього - дослівний повтор (LinkedIn може відхилити однаковий текст).">?</span></label>'
      +'<label style="cursor:pointer"><input type="checkbox" id="egAuto"'+(s.autoAdd?' checked':'')+'> хіти додаються самі, від ×</label>'+num('minMult',s.minMult.toFixed(1),1.2,5,58)+'<span>норми</span></div>'
    +'<div style="font-size:12px;color:var(--faint);margin:8px 0 4px">Цього тижня створено повторів: <b>'+v.weekUsed+'</b> з '+s.perWeek+'.</div>'
    +(v.upcoming.length?'<div class="cm-h" style="margin-top:8px">Найближчі повтори</div>'+v.upcoming.map(u=>
      '<div class="egRow" data-rep="'+u.id+'" style="'+row+'"><b style="min-width:82px;font-variant-numeric:tabular-nums">'+when(u.at)+'</b>'
      +'<span style="'+cut+'" title="'+esc(u.title)+'">'+esc(u.title)+'</span><span style="color:var(--faint);font-size:11.5px">'+u.nets.map(n=>AN_LABEL[n]||n).join(', ')+'</span>'
      +'<button class="ghost" data-eg="open" style="padding:3px 8px;font-size:11.5px" title="Відкрити й поправити">✍</button>'
      +'<button class="ghost" data-eg="cancel" style="padding:3px 8px;font-size:11.5px;color:var(--danger)" title="Скасувати цей повтор">✕</button></div>').join(''):'')
    +'<div class="cm-h" style="margin-top:10px">У черзі'+(act.length?' ('+act.length+')':'')+'</div>'
    +(act.length?act.map(i=>{
        const next=i.repeats>=s.maxRepeats?'усі повтори вже були':i.nextAt?(Date.parse(i.nextAt)<=Date.now()?'готовий до повтору':'наступний з '+day(i.nextAt)):'';
        return '<div class="egRow" data-item="'+i.postId+'" style="'+row+';flex-wrap:wrap">'
          +'<span style="'+cut+';min-width:150px" title="'+esc(i.title)+'">'+esc(i.title)+'</span>'
          +(i.bestMult!=null?'<b style="color:var(--brand)" title="найкраща «×норма» цього поста">'+fmtX(i.bestMult)+'</b>':'')
          +'<span style="color:var(--faint);font-size:11.5px">'+i.repeats+'/'+s.maxRepeats+(next?' · '+next:'')+'</span>'
          +(i.repeats<s.maxRepeats?'<button class="ghost" data-eg="now" style="padding:3px 8px;font-size:11.5px" title="Поставити повтор на найближчий добрий час (не раніше ніж за годину)">♻️ Зараз</button>':'')
          +'<button class="icon" data-eg="rm" title="Прибрати з черги">✕</button></div>'; }).join('')
      :'<div class="hint" style="margin:4px 0 8px">Порожньо. '+(s.autoAdd?'Хіти зʼявляться тут самі, щойно пост набере '+fmtX(s.minMult)+' від твоєї норми (статистика постів, старших за 2 доби).':'Додай пост кнопкою «＋ У чергу» нижче чи в меню ⋯ на картці опублікованого поста.')+'</div>')
    +(v.hits.length?'<div class="cm-h" style="margin-top:10px">Хіти, яких ще нема в черзі</div>'+v.hits.map(h=>
      '<div class="egRow" data-hit="'+h.postId+'" style="'+row+'"><span style="'+cut+'" title="'+esc(h.title)+'">'+esc(h.title)+'</span>'
      +'<b style="color:var(--brand)">'+fmtX(h.mult)+'</b><button class="ghost" data-eg="add" style="padding:3px 8px;font-size:11.5px">＋ У чергу</button></div>').join(''):'')
    +(off.length?'<details style="margin-top:10px"><summary style="font-size:12px;color:var(--muted);cursor:pointer">Не повторюються ('+off.length+')</summary>'+off.map(i=>
      '<div class="egRow" data-item="'+i.postId+'" style="'+row+';font-size:12px"><span style="flex:1;min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(i.title)+'</span>'
      +'<span style="color:var(--faint)">'+esc(i.note||'прибрано')+'</span></span>'
      +'<button class="ghost" data-eg="force" style="padding:3px 8px;font-size:11.5px" title="Повертати все одно (без перевірки на дату)">↺ Повертати</button></div>').join('')+'</details>':'')
    +'<div id="egMsg" style="font-size:12px;color:var(--muted);margin-top:8px"></div>';
  const msg=(t,c)=>{ const m=$('egMsg'); if(m){ m.textContent=t; m.style.color=c||'var(--muted)'; } };
  if(note) msg(note,color);
  const save=async(patch,after)=>{ try{ await api('/evergreen/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)}); if(after) renderEvergreen('збережено ✓','var(--brand)'); else msg('збережено ✓','var(--brand)'); }catch(e){ msg('⚠ '+e.message,'var(--danger)'); } };
  if(!canDo('manage')){ box.querySelectorAll('#egOn,#egFresh,#egAuto,.egNum').forEach(x=>{ x.disabled=true; x.title='Налаштування вічнозеленої черги змінює власник або людина з повним доступом'; }); }
  $('egOn').onchange=()=>save({on:$('egOn').checked},true);
  $('egFresh').onchange=()=>save({fresh:$('egFresh').checked});
  $('egAuto').onchange=()=>save({autoAdd:$('egAuto').checked},true);
  box.querySelectorAll('.egNum').forEach(inp=>inp.onchange=()=>save({[inp.dataset.k]:Number(inp.value)},inp.dataset.k==='minMult'||inp.dataset.k==='maxRepeats'));
  box.querySelectorAll('[data-eg]').forEach(b=>b.onclick=async()=>{
    const r=b.closest('.egRow'), a=b.dataset.eg, id=r&&(r.dataset.item||r.dataset.rep||r.dataset.hit);
    if(!id) return;
    if(a==='open'){ closePop(); openComposer(id); return; }
    if(a==='cancel'&&!confirm('Скасувати цей повтор? Пост-оригінал лишається в черзі й повернеться після паузи.')) return;
    b.disabled=true;
    try{
      let done='';
      if(a==='cancel'){ await api('/posts/'+id,{method:'DELETE'}); done='повтор скасовано'; }
      if(a==='rm'){ await api('/evergreen/'+id,{method:'DELETE'}); done='прибрано з черги'; }
      if(a==='add'){ await api('/evergreen/'+id,{method:'POST'}); done='додано в чергу ✓'; }
      if(a==='force'){ await api('/evergreen/'+id+'/force',{method:'POST'}); done='знову в черзі ✓'; }
      if(a==='now'){ msg('♻️ пишу свіжий перший рядок і шукаю час…'); const x=await api('/evergreen/'+id+'/repeat',{method:'POST'}); done='♻️ повтор поставлено на '+when(x.at); }
      if(a==='cancel'||a==='now'){ try{ await loadStudioPosts(); }catch(_){ } try{ await loadPublish(); }catch(_){ } }
      renderEvergreen(done,'var(--brand)');
    }catch(e){ msg('⚠ '+e.message,'var(--danger)'); b.disabled=false; }
  });
}
async function loadAnalytics(){
  const box=$('analyticsBox'); if(!box) return;
  try{ const s=JSON.parse(localStorage.getItem('kg_an')||'{}'); if(AN_PERIODS.some(p=>p[0]===s.days)) AnState.days=s.days; if(s.net) AnState.net=s.net; }catch(e){ /* немає сховища - типові */ }
  // перезавантаження тримає попередню картинку приглушеною - без стрибка сторінки
  if(AnData) box.style.opacity='.55'; else box.innerHTML='<div class="empty">Завантажую аналітику…</div>';
  let a=null, err='';
  try{ a=await api('/analytics/posts?days='+AnState.days+'&net='+encodeURIComponent(AnState.net)); }catch(e){ err=e.message; }
  box.style.opacity='';
  if(!a){ box.innerHTML='<div class="empty">Не вдалося завантажити аналітику: '+esc(err)+'</div>'; return; }
  // збережений фільтр по акаунту, якого вже нема (прибрали з бренду) - назад до «Усі мережі»
  if(String(a.net).includes(':')&&!(a.accounts||[]).some(x=>x.key===a.net)){ AnState.net='all'; try{ localStorage.setItem('kg_an',JSON.stringify(AnState)); }catch(e){ /* ignore */ } return loadAnalytics(); }
  AnData=a; AnShown=30;
  // повільні панелі (Threads, витрати) довантажуються окремо - до того тримаємо їхній попередній
  // вигляд, а не порожнє місце, що стрибає під курсором
  const prevTh=$('thAnPanel'), prevThHtml=prevTh&&prevTh.style.display!=='none'?prevTh.innerHTML:'', prevSpend=($('anSpend')||{}).innerHTML||'';
  // 👥 кілька акаунтів однієї мережі - під мережею ще й кожен акаунт окремо
  const netOpts=[['all','Усі мережі']].concat(...['threads','instagram','facebook','telegram','linkedin','youtube','tiktok'].map(n=>[[n,(AN_ICON[n]||'')+' '+AN_LABEL[n]+((a.accounts||[]).some(x=>x.net===n)?' (усі акаунти)':'')]]
    .concat((a.accounts||[]).filter(x=>x.net===n).map(x=>[x.key,'\u00a0\u00a0\u00a0· '+x.name]))));
  const ins=(a.insights||[]);
  box.innerHTML='<div class="viz">'
    +'<div class="anbar"><div class="anseg" role="group" aria-label="Період">'+AN_PERIODS.map(p=>'<button data-d="'+p[0]+'" class="'+(p[0]===a.days?'on':'')+'" aria-pressed="'+(p[0]===a.days)+'">'+p[1]+'</button>').join('')+'</div>'
    +'<select id="anNet" aria-label="Мережа">'+netOpts.map(o=>'<option value="'+o[0]+'"'+(o[0]===a.net?' selected':'')+'>'+o[1]+'</option>').join('')+'</select>'
    +'<span style="flex:1"></span><button class="ghost" id="anRefresh" title="Забрати свіжі перегляди й лайки з мереж зараз, не чекаючи нічного збору">↻ Оновити статистику</button>'
    +'<button class="ghost" id="anCsv" title="Усі публікації періоду з цифрами - файл для Excel чи Google Таблиць">⬇ CSV</button></div>'
    +anCoverage(a)+anKpi(a)
    +'<div class="panel" style="margin:0 0 18px"><div class="vz-head"><div class="vz-title">💡 Висновки</div><span class="vz-sub">порівняння з твоєю ж нормою, без чужих бенчмарків</span>'
      +'<button class="ghost vz-toggle need-draft" id="topPatBtn" title="AI читає твої найкращі пости й шукає, що в них спільного">🔍 Що спрацювало</button></div>'
      +'<ul class="an-ins">'+ins.map(x=>'<li><span class="ic '+x.tone+'">'+(x.tone==='good'?'▲':x.tone==='bad'?'▼':'ℹ')+'</span><span>'+esc(x.text)+'</span></li>').join('')+'</ul></div>'
    +'<div class="grid2" style="grid-template-columns:1.4fr 1fr;margin-bottom:18px">'
      +'<div class="panel" style="margin:0"><div class="vz-head"><div class="vz-title">Перегляди за '+(a.series.unit==='week'?'тижнями':'місяцями')+'</div><span class="vz-sub">постів, що вийшли в цей '+(a.series.unit==='week'?'тиждень':'місяць')+'</span>'
        +'<button class="ghost vz-toggle" data-tv="cols">'+(AnTableView.cols?'Графік':'Таблиця')+'</button></div><div id="anCols" class="vz-chart"></div></div>'
      +'<div class="panel" style="margin:0"><div class="vz-head"><div class="vz-title">Підписники</div><span class="vz-sub">щоденні знімки</span></div><div id="anFollow"></div></div>'
    +'</div>'
    +'<div class="panel"><div class="vz-head"><div class="vz-title">Що впливає на результат</div><span class="vz-sub">медіана «×норми» в групі: ×1 - твій звичайний пост у тій самій мережі; сіре - менше 3 постів, лише орієнтир</span></div><div id="anDrivers"></div></div>'
    +anBestPanel(a)
    +'<div class="panel"><div class="vz-head"><div class="vz-title">Коли публікувати</div><span class="vz-sub">день тижня × час доби за поясом кабінету ('+esc(a.tz)+')</span></div><div id="anHeat"></div></div>'
    +'<div class="panel"><div class="vz-head"><div class="vz-title">Усі публікації</div><span class="vz-sub">клік по заголовку колонки сортує, по посту - відкриває його</span></div><div id="anTbl"></div></div>'
    +'</div>'
    +'<div class="panel" id="thAnPanel" style="margin:18px 0 0;'+(prevThHtml?'':'display:none')+'">'+prevThHtml+'</div>'
    +'<div id="anSpend" style="margin-top:18px">'+prevSpend+'</div>';
  box.querySelectorAll('.anseg button').forEach(b=>b.onclick=()=>{ AnState.days=+b.dataset.d; try{ localStorage.setItem('kg_an',JSON.stringify(AnState)); }catch(e){ /* ignore */ } loadAnalytics(); });
  $('anNet').onchange=(e)=>{ AnState.net=e.target.value; try{ localStorage.setItem('kg_an',JSON.stringify(AnState)); }catch(err){ /* ignore */ } loadAnalytics(); };
  $('anCsv').onclick=anCsv;
  $('topPatBtn').onclick=topPatterns;
  const bto=$('anBestToggle'); if(bto) bto.onclick=async()=>{ bto.disabled=true; await saveSetting('best_time_auto', a.bestAuto?'0':'1'); BestT=null; loadAnalytics(); };
  const rb=$('anRefresh'); rb.onclick=async()=>{ rb.disabled=true; const t0=rb.textContent;
    try{ const r=await runAiJob('/analytics/refresh',{},(s)=>{ rb.textContent='↻ Збираю… '+s+'с'; });
      flash('📈 Оновлено: '+((r&&r.posts)||0)+' '+anPlural((r&&r.posts)||0,'пост','пости','постів')+(r&&r.followers?' і підписники':''));
      loadAnalytics(); }
    catch(e){ flash('⚠ '+e.message); } finally{ rb.disabled=false; rb.textContent=t0; } };
  box.querySelectorAll('[data-tv]').forEach(b=>b.onclick=()=>{ const k=b.dataset.tv; AnTableView[k]=!AnTableView[k]; b.textContent=AnTableView[k]?'Графік':'Таблиця'; drawAnCharts(); });
  drawAnCharts(); renderAnTable();
  loadThreadsPanel(); loadSpendPanel();
}
let _anResize=null;
window.addEventListener('resize',()=>{ if(curView!=='analytics'||!AnData) return; clearTimeout(_anResize); _anResize=setTimeout(drawAnCharts,200); });

// 💸 Витрати на AI - окремий блок унизу Аналітики (дані лежали в llm_usage з першого дня)
async function loadSpendPanel(){
  const el=$('anSpend'); if(!el) return;
  let usage={}; try{ usage=await api('/usage'); }catch(e){ return; }
  const usageRow=(r,tot)=>'<div style="display:flex;align-items:baseline;gap:8px;padding:6px 0;border-bottom:1px solid var(--line);font-size:12.5px">'
    +'<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(r.name)+'</span>'
    +'<span style="color:var(--muted);font-variant-numeric:tabular-nums">'+(r.calls||0)+' викл.</span>'
    +'<span style="font-weight:700;font-variant-numeric:tabular-nums;min-width:64px;text-align:right">$'+(Number(r.cost)||0).toFixed(4)+'</span>'
    +'<span style="color:var(--faint);font-variant-numeric:tabular-nums;min-width:38px;text-align:right">'+(tot?Math.round((Number(r.cost)||0)/tot*100):0)+'%</span></div>';
  const byModel=(usage.byModel||[]).slice(0,6).map(r=>({name:r.model,calls:r.calls,cost:r.cost}));
  const byStep=(usage.byStep||[]).slice(0,6).map(r=>({name:r.step,calls:r.calls,cost:r.cost}));
  const totCost=(usage.byModel||[]).reduce((a,r)=>a+(Number(r.cost)||0),0);
  const cap=usage.cap||{}; const capRow=(label,spent,lim)=>{ const pct=lim>0?Math.min(100,Math.round(spent/lim*100)):0; const warn=pct>=80;
    return '<div style="margin-top:6px"><div style="display:flex;justify-content:space-between;font-size:12.5px"><span>'+label+'</span><span style="font-variant-numeric:tabular-nums;font-weight:600;color:'+(warn?'var(--amber)':'inherit')+'">$'+(Number(spent)||0).toFixed(2)+(lim>0?' із $'+Number(lim).toFixed(2):' · без стелі')+'</span></div>'
      +(lim>0?'<div style="height:6px;border-radius:4px;background:var(--surface2);overflow:hidden;margin-top:3px"><div id="capBar'+label.slice(0,1)+'" style="width:'+pct+'%;height:100%;background:'+(warn?'var(--amber)':'var(--brand)')+'"></div></div>':'')+'</div>'; };
  const capHtml = cap.capDay!=null ? '<div id="capBox" style="margin-bottom:10px;padding:10px 12px;border:1px solid var(--line);border-radius:10px"><div style="font-size:11px;color:var(--faint);text-transform:uppercase;letter-spacing:.08em">Стеля витрат на AI</div>'
    +capRow('Сьогодні',cap.spentDay,cap.capDay)+capRow('Цей місяць',cap.spentMonth,cap.capMonth)
    +'<div class="hint" style="margin-top:6px">Коли стеля вичерпана, генерація зупиняється до опівночі (UTC). Потрібно більше - напиши адміністратору.</div></div>' : '';
  el.innerHTML='<div class="panel" style="margin:0"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">'
    +'<div style="font-weight:700;font-size:14px">💸 Куди йдуть гроші на AI</div>'
    +'<span style="font-size:12px;color:var(--muted)">за 30 днів · усього $'+(Number(usage.cost)||0).toFixed(2)+'</span>'
    +'<button class="ghost" id="anAbBtn" style="margin-left:auto;padding:5px 12px;font-size:12.5px" title="Прогнати один матеріал кількома моделями і порівняти тексти поруч">🧪 Порівняти моделі</button></div>'
    +capHtml
    +((usage.saved&&Number(usage.saved.usd)>0)
      ? '<div id="cliSaved" style="margin-bottom:10px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;font-size:12.5px">🤖 Через підписку Claude (без оплати токенів): <b>'+Number(usage.saved.calls||0)+'</b> викликів · заощаджено <b>$'+Number(usage.saved.usd).toFixed(2)+'</b> за 30 днів</div>' : '')
    +(byModel.length
      ? '<div class="grid2" style="gap:16px"><div><div style="font-size:11px;color:var(--faint);text-transform:uppercase;letter-spacing:.08em;margin-bottom:4px">За моделями</div>'+byModel.map(r=>usageRow(r,totCost)).join('')+'</div>'
        +'<div><div style="font-size:11px;color:var(--faint);text-transform:uppercase;letter-spacing:.08em;margin-bottom:4px">За кроками</div>'+byStep.map(r=>usageRow(r,totCost)).join('')+'</div></div>'
      : '<div class="empty" style="padding:12px">За останні 30 днів викликів не було.</div>')+'</div>';
  const ab=$('anAbBtn'); if(ab) ab.onclick=()=>{ selectView('tools'); setTimeout(()=>{ const p=$('abModels'); if(p) p.closest('.panel').scrollIntoView({behavior:'smooth',block:'center'}); },250); };
}

// 🧵 Threads: живі інсайти профілю (перегляди, лайки… за 7 днів з дельтами), демографія, останні пости
function loadThreadsPanel(){
  // 🧵 розширена аналітика Threads (живі інсайти профілю + таблиця постів; кеш 15 хв на сервері)
  api('/analytics/threads').then(t=>{
    const el=$('thAnPanel'); if(!el) return; el.style.display='';
    const dlt=(k)=>{ if(!t.now||!t.prev||!(k in t.prev)) return '';
      const a=Number(t.now[k])||0, b=Number(t.prev[k])||0; if(!b) return '';
      const p=Math.round((a-b)/b*100); return '<span style="font-size:11px;font-weight:700;color:'+(p>=0?'var(--ok,#22a06b)':'var(--danger)')+'">'+(p>=0?'+':'')+p+'%</span>'; };
    const fmt=(v)=>v==null?'—':Number(v).toLocaleString('uk');
    const tiles=[
      ['Перегляди', t.now?fmt(t.now.views):'—', dlt('views')],
      ['Лайки', t.now?fmt(t.now.likes):'—', dlt('likes')],
      ['Відповіді', t.now?fmt(t.now.replies):'—', dlt('replies')],
      ['Репости', t.now?fmt(t.now.reposts):'—', dlt('reposts')],
      ['Цитати', t.now?fmt(t.now.quotes):'—', dlt('quotes')],
      ['Пости', fmt(t.postsCount), ''],
      ['Інтервал', t.intervalH!=null?(t.intervalH+' год'):'—', ''],
      ['🔥 Стрік', t.streak+' дн.', t.postedToday?'':'<span style="font-size:11px;color:var(--danger)">сьогодні ще пусто</span>'],
    ];
    const posts=(t.posts||[]).length
      ? '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px;min-width:560px"><tr style="color:var(--muted);text-align:right"><th style="text-align:left;padding:6px 4px;font-weight:600">Пост</th><th style="padding:6px 4px">👁</th><th style="padding:6px 4px">❤️</th><th style="padding:6px 4px">💬</th><th style="padding:6px 4px">🔁</th><th style="padding:6px 4px">❝</th></tr>'
        +t.posts.map(p=>'<tr style="border-top:1px solid var(--line);text-align:right"><td style="text-align:left;padding:7px 4px;max-width:280px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(p.title||'')+'<div style="font-size:10.5px;color:var(--faint)">'+new Date(p.created_at).toLocaleDateString('uk')+'</div></td><td style="padding:7px 4px">'+fmt(p.views)+'</td><td style="padding:7px 4px">'+fmt(p.likes)+'</td><td style="padding:7px 4px">'+fmt(p.replies)+'</td><td style="padding:7px 4px">'+fmt(p.reposts)+'</td><td style="padding:7px 4px">'+fmt(p.quotes)+'</td></tr>').join('')+'</table></div>'
      : '<div class="empty">Ще нема опублікованих Threads-постів.</div>';
    let demo='';
    const dg=(t.demographics&&t.demographics.gender)||[], da=(t.demographics&&t.demographics.age)||[], dc=(t.demographics&&t.demographics.country)||[];
    if(dg.length||da.length||dc.length){
      const bar=(rows)=>{ const mx2=Math.max(1,...rows.map(r=>r.value)); return rows.slice(0,6).map(r=>'<div style="display:flex;align-items:center;gap:8px;margin-bottom:5px"><span style="min-width:64px;font-size:11.5px;color:var(--muted)">'+esc(r.key)+'</span><div style="flex:1;height:8px;border-radius:5px;background:var(--surface2);overflow:hidden"><div style="width:'+(r.value/mx2*100)+'%;height:100%;background:var(--th)"></div></div><b style="font-size:11.5px;min-width:30px;text-align:right">'+r.value+'</b></div>').join(''); };
      demo='<div style="font-weight:700;font-size:13px;margin:16px 0 8px">Хто підписаний</div><div class="grid2">'
        +(dg.length?'<div><div style="font-size:12px;color:var(--muted);margin-bottom:6px">Стать</div>'+bar(dg)+'</div>':'')
        +(da.length?'<div><div style="font-size:12px;color:var(--muted);margin-bottom:6px">Вік</div>'+bar(da)+'</div>':'')
        +(dc.length?'<div><div style="font-size:12px;color:var(--muted);margin-bottom:6px">Країни</div>'+bar(dc)+'</div>':'')+'</div>';
    }
    el.innerHTML='<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:4px"><div style="font-weight:700;font-size:14px">🧵 Threads'+(t.username?(' · @'+esc(t.username)):'')+'</div>'
      +(t.followers!=null?'<span style="font-size:12.5px;color:var(--muted)">підписників: <b style="color:var(--ink)">'+fmt(t.followers)+'</b></span>':'')
      +'<button class="ghost" id="anThComments" style="margin-left:auto;padding:5px 12px;font-size:12.5px" title="Коментарі під твоїми постами + AI-драфти відповідей">💬 Коменти</button>'
      +'<span style="font-size:11px;color:var(--faint)">останні 7 днів vs попередні 7</span></div>'
      +(t.insightsError?'<div class="hint" style="margin:4px 0 8px">⚠ Інсайти профілю недоступні: '+esc(t.insightsError)+' (можливо, чекаємо схвалення threads_manage_insights)</div>':'')
      +'<div class="stat-grid" style="margin:10px 0 14px">'+tiles.map(s=>'<div class="stat"><div class="l">'+s[0]+'</div><div class="v" style="font-size:19px">'+s[1]+'</div><div class="d">'+(s[2]||'&nbsp;')+'</div></div>').join('')+'</div>'
      +'<div style="font-weight:700;font-size:13px;margin-bottom:6px">Останні пости</div>'+posts+demo;
    const cb=$('anThComments'); if(cb) cb.onclick=()=>openThreadsComments(cb);
  }).catch(()=>{ /* Threads не підключено - панель лишається схованою */ });
}

// 🔍 «Що спрацювало»: AI-розбір топ-постів (за ×N) → повторювані патерни → правило голосу в 1 клік
async function topPatterns(){ aiBusy('🔍 Розбираю топ-пости: шукаю, що повторюється в усіх хітах…');
  let r; try{ r=await api('/analytics/top-patterns',{method:'POST'}); }catch(e){ flash('⚠ '+e.message); return; } finally{ aiDone(); }
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='80';
  ov.innerHTML='<div class="modal-card" style="max-width:560px;padding:20px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:16px">🔍 Що спрацювало (розбір '+(r.sample||0)+' топ-постів)</b><button class="icon" id="tpX" style="margin-left:auto">✕</button></div>'
    +'<div class="hint" style="margin-bottom:10px">Патерни, що повторюються у ВСІХ твоїх найкращих постах. Те, що було лише в одному хіті - шум, його тут нема.</div>'
    +(r.patterns||[]).map(p=>'<div class="card" style="margin-bottom:8px"><b>'+esc(p.pattern)+'</b><div style="font-size:12.5px;color:var(--ink2);margin-top:4px;line-height:1.45">'+esc(p.evidence||'')+'</div></div>').join('')
    +(r.rule?'<div style="margin-top:12px;padding:12px;border-radius:10px;background:var(--brand-soft)"><div style="font-size:12px;color:var(--brand);font-weight:700;margin-bottom:4px">Готове правило для генерації:</div><div style="font-size:13px">'+esc(r.rule)+'</div><div class="btnrow" style="margin-top:10px"><button class="primary need-manage" id="tpSave">✍ Запамʼятати як правило голосу</button><span id="tpMsg" style="font-size:12px;color:var(--muted)"></span></div></div>':'')
    +'</div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#tpX').onclick=close;
  const sv=ov.querySelector('#tpSave'); if(sv) sv.onclick=async()=>{ sv.disabled=true;
    try{ await api('/voice-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rule:r.rule})}); ov.querySelector('#tpMsg').textContent='✓ тепер кожна генерація враховує це'; try{loadSettings();}catch(e){} }
    catch(e){ ov.querySelector('#tpMsg').textContent='⚠ '+e.message; sv.disabled=false; } };
}

// ---------- база бренду (settings) ----------
async function loadSettings(){
  try{
    const rows = await api('/settings');
    const map = Object.fromEntries(rows.map(r=>[r.key, r.content]));
    for(const [tid,key] of Object.entries(SET)){ if(map[key]!=null && $(tid)) $(tid).value = map[key]; }
    if(map.output_language && $('langSel')){ ensureLangOption(map.output_language); $('langSel').value = map.output_language; }
    TZ = map.timezone || TZ; buildTzSel();
    PRO = (map.pro==='1'); updateProUI();
    if(map.tone_of_voice_derived) renderDerived(map.tone_of_voice_derived);
    if($('vAddr')) $('vAddr').value=map.voice_address||'';
    if($('reelRend')) $('reelRend').value=map.reel_renderer||'classic';
    if($('reelVis')){ $('reelVis').value=map.reel_visual||'stock'; if(map.kie_video_model&&$('reelKieModel')){ const o=document.createElement('option'); o.value=o.textContent=map.kie_video_model; $('reelKieModel').appendChild(o); $('reelKieModel').value=map.kie_video_model; } syncReelVis(); }
    if($('vEmoji')) $('vEmoji').value=map.voice_emoji||'';
    { let qg={}; try{ qg=JSON.parse(map.qa_gates||'{}'); }catch(e){ qg={}; }
      if($('qgDirector')) $('qgDirector').checked=!!qg.director;
      if($('qgAiaudit')) $('qgAiaudit').checked=!!qg.aiaudit;
      if($('qgStorytelling')) $('qgStorytelling').checked=!!qg.storytelling; }
    // чесний бейдж: голос НЕ відкалібрований, поки нема ані ToV, ані прикладів постів
    if($('voiceCalBadge')) $('voiceCalBadge').style.display=((map.tone_of_voice||'').trim()||(map.voice_examples||'').trim())?'none':'inline';
    window._v2 = (map.prompt_engine!=='legacy'); // v2 - дефолтний рушій
    if($('briefView')) renderBrief(map.strategy_brief||'');
    $('srvDot').style.background='var(--brand)';
  }catch(e){ $('srvDot').style.background='var(--danger)'; }
}
// 🩺 перевірка контексту: показує, ЧОМУ пости виходять не такі, ще до того, як їх генерувати.
// Ключова ідея, яку перевірка доносить до людини: приклади голосу сильніші за written-правила, тож
// суперечність між ними - не дрібниця, а головна причина «правильних, але нічиїх» текстів.
const CTX_SEV={critical:['🔴','var(--danger)','критично'],warn:['🟠','var(--amber)','варто виправити'],info:['⚪','var(--muted)','дрібниця']};
function renderCtx(r){
  const box=$('ctxOut'); if(!box) return;
  const f=r.findings||[];
  if(!f.length){ box.innerHTML='<div style="padding:12px;border-radius:10px;background:var(--brand-soft);color:var(--brand);font-size:13px;font-weight:600">✓ Суперечностей не знайшов. Контекст готовий до генерації.</div>'; return; }
  const crit=f.filter(x=>x.severity==='critical').length;
  box.innerHTML='<div style="display:flex;align-items:baseline;gap:10px;margin-bottom:8px;flex-wrap:wrap">'
    +'<b style="font-size:15px">Оцінка контексту: '+(r.score||0)+'/10</b>'
    +(crit?'<span style="font-size:12.5px;color:var(--danger);font-weight:700">'+crit+' критичн.</span>':'')
    +(r.promptChars?'<span style="font-size:12px;color:var(--faint)">промт '+r.promptChars+' симв.</span>':'')+'</div>'
    +f.map((x,i)=>{ const sv=CTX_SEV[x.severity]||CTX_SEV.info;
      return '<div style="border-left:3px solid '+sv[1]+';background:var(--surface2);border-radius:0 9px 9px 0;padding:10px 13px;margin-bottom:8px">'
        +'<div style="display:flex;gap:7px;align-items:baseline;flex-wrap:wrap"><span>'+sv[0]+'</span><b style="font-size:13.5px">'+esc(x.title)+'</b>'
        +'<span style="font-size:11px;color:var(--faint)">'+esc(x.field||'')+'</span></div>'
        +(x.why?'<div style="font-size:12.5px;color:var(--ink2);margin-top:4px;line-height:1.5">'+esc(x.why)+'</div>':'')
        +(x.fix?'<div style="font-size:12.5px;color:'+sv[1]+';margin-top:5px;line-height:1.5"><b>Що зробити:</b> '+esc(x.fix)+'</div>':'')
        +(x.key?'<button class="ghost ctxFix" data-i="'+i+'" style="margin-top:8px;padding:5px 12px;font-size:12.5px">✏️ Виправити</button>':'')
        +'</div>'; }).join('');
  box.querySelectorAll('.ctxFix').forEach(b=>b.onclick=()=>openCtxFix(f[+b.dataset.i]));
}
// «Виправити» просто в місці знахідки: ліворуч ЩО Є (з підсвіченими проблемними фрагментами),
// праворуч ЩО СТАНЕ - редагується й зберігається. Причина такого рішення: знайти проблему виявилось
// легше, ніж її полагодити - людина бачила діагноз і не знала, куди йти й що саме писати.
// ⚠️ Кнопка «✨ Запропонувати» є НЕ скрізь. Приклади голосу й докази переписує лише людина: приклад,
// написаний моделлю, перестає бути прикладом ГОЛОСУ, а вигаданий доказ - це те, від чого ми якраз
// ставили запобіжник.
const CTX_FIELD_LABEL={voice_examples:'Приклади постів',strategy_brief:'Стратегічний бриф',pain_points:'Болі клієнта',
  tone_of_voice:'Голос бренду',voice_stoplist:'Стоп-лист',brand_story:'Історія бренду',brand_antiassoc:'Анти-асоціації'};
function hlQuotes(text,quotes){
  let h=esc(text);
  (quotes||[]).forEach(qt=>{ const q=esc(String(qt||'').trim()); if(q.length<3) return;
    // ⚠️ регістронезалежно: слова зі стоп-листа приходять нормалізованими в нижній регістр, тож
    // точний збіг не підсвітив би «Ключовий фактор» у тексті - тобто саме те, на що вказує знахідка
    // пробіли/переноси прирівнюємо: scanAiTraces віддає цитату з \n, заміненими на пробіли, тож
    // точний збіг НІКОЛИ не знаходився в оригіналі - саме тому підсвітки не було видно
    const rx=new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'[\\s]+'),'gi');
    h=h.replace(rx,'<mark style="background:var(--amber-soft);color:var(--ink);border-radius:3px">$&</mark>'); });
  return h;
}
async function openCtxFix(fnd){
  if(!fnd||!fnd.key) return;
  let cur=''; try{ const st=await api('/settings'); const row=(st||[]).find(r=>r.key===fnd.key); cur=(row&&row.content)||''; }catch(e){}
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='96';
  const aiOk=fnd.mode==='ai';
  ov.innerHTML='<div class="modal-card" style="max-width:900px;padding:20px;max-height:88vh;overflow:auto">'
    +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><b style="font-size:16px">✏️ '+esc(fnd.title)+'</b><button class="icon" id="cfX" style="margin-left:auto">✕</button></div>'
    +'<div class="hint" style="margin-bottom:12px">'+esc(fnd.fix||'')+'</div>'
    +'<div class="btnrow" style="margin:0 0 12px;flex-wrap:wrap;align-items:center">'
      +(aiOk?'<button class="primary" id="cfAi">✨ Запропонувати варіант</button><span style="font-size:12px;color:var(--muted)">перепише лише формулювання, факти й зміст лишить</span>'
           :'<span style="font-size:12px;color:var(--muted)">✍️ Це поле пишеш лише ти: текст, написаний моделлю, перестане бути твоїм голосом - і наступні пости вчитимуться вже на ньому.</span>')
    +'</div>'
    +'<div class="grid2" style="gap:14px;align-items:start">'
      +'<div><div style="font-size:11px;font-weight:800;letter-spacing:.07em;color:var(--faint);text-transform:uppercase;margin-bottom:5px">Було</div>'
        +'<div style="border:1px solid var(--line);border-radius:10px;padding:11px;font-size:12.5px;line-height:1.6;white-space:pre-wrap;max-height:44vh;overflow:auto;background:var(--surface2)">'+(cur?hlQuotes(cur,fnd.quotes):'<span style="color:var(--muted)">порожньо</span>')+'</div></div>'
      +'<div><div style="font-size:11px;font-weight:800;letter-spacing:.07em;color:var(--faint);text-transform:uppercase;margin-bottom:5px">Стало ('+esc(CTX_FIELD_LABEL[fnd.key]||fnd.key)+') <span id="cfState" style="font-weight:500;text-transform:none;letter-spacing:0;color:var(--amber)">- поки без змін</span></div>'
        +'<textarea id="cfNew" class="txt" style="min-height:44vh;font-size:12.5px;line-height:1.6"></textarea></div>'
    +'</div>'
    +'<div class="btnrow" style="margin-top:12px"><span style="flex:1"></span><button class="primary" id="cfSave">💾 Зберегти</button></div>'
    +'<div id="cfMsg" style="font-size:12.5px;color:var(--muted);margin-top:8px;min-height:16px"></div></div>';
  document.body.appendChild(ov);
  const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); });
  ov.querySelector('#cfX').onclick=close;
  const ta=ov.querySelector('#cfNew'); ta.value=cur;
  ta.addEventListener('input',()=>{ const stx=ov.querySelector('#cfState');
    if(stx){ const ch=ta.value!==cur; stx.textContent=ch?'- відредаговано':'- поки без змін'; stx.style.color=ch?'var(--brand)':'var(--amber)'; } });
  const msg=ov.querySelector('#cfMsg');
  const ai=ov.querySelector('#cfAi');
  if(ai) ai.onclick=async()=>{ ai.disabled=true; msg.textContent='пишу варіант…'; aiBusy('✨ Готую виправлений варіант…');
    try{ const r=await runAiJob('/brand/context-fix',{key:fnd.key,problem:fnd.title+'. '+(fnd.why||'')},(sec)=>{ msg.textContent='пишу варіант… '+sec+'с'; });
      ta.value=r.suggestion||''; const stx=ov.querySelector('#cfState'); if(stx){ stx.textContent='- варіант від AI'; stx.style.color='var(--brand)'; }
      msg.textContent='готово - перечитай і, якщо треба, поправ своєю рукою'; }
    catch(e){ msg.style.color='var(--danger)'; msg.textContent='⚠ '+e.message; }
    finally{ ai.disabled=false; aiDone(); } };
  ov.querySelector('#cfSave').onclick=async()=>{
    const btn=ov.querySelector('#cfSave'); btn.disabled=true; msg.style.color='var(--muted)'; msg.textContent='зберігаю…';
    try{ await api('/settings/'+fnd.key,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:ta.value})});
      const el=$(Object.keys(SET).find(k=>SET[k]===fnd.key)||''); if(el) el.value=ta.value;   // поле в кабінеті теж оновлюємо
      close();
      // перечитуємо ШВИДКИЙ шар: виправлений пункт має зникнути одразу, без нового платного розбору
      try{ renderCtx(await api('/brand/context-check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deep:false})})); }catch(e){}
      loadTasks(); flash('Збережено ✓');
    }catch(e){ msg.style.color='var(--danger)'; msg.textContent='⚠ '+e.message; btn.disabled=false; }
  };
}
if($('ctxRun')) $('ctxRun').onclick=async()=>{
  const b=$('ctxRun'); b.disabled=true; $('ctxOut').innerHTML='<span class="spin"></span> читаю зібраний промт…'; aiBusy('🩺 Перевіряю контекст на суперечності…');
  try{ renderCtx(await runAiJob('/brand/context-check',{deep:true},(sec)=>{ $('ctxOut').innerHTML='<span class="spin"></span> читаю зібраний промт… '+sec+'с'; })); loadTasks(); }
  catch(e){ $('ctxOut').innerHTML='<div style="color:var(--danger);font-size:13px">⚠ '+esc(e.message)+'</div>'; }
  finally{ b.disabled=false; aiDone(); }
};
function renderBrief(text){ const o=$('briefView'); if(!o) return; o.innerHTML = text ? '<pre style="white-space:pre-wrap;font:inherit;margin:0;color:var(--ink2);line-height:1.65">'+esc(text)+'</pre>' : '<div class="empty">Натисни «Згенерувати» вгорі - бриф зʼявиться тут.</div>'; }
function flashSaved(){ const s=$('saved'); if(!s) return; s.style.opacity='1'; clearTimeout(flashSaved._t); flashSaved._t=setTimeout(()=>s.style.opacity='0',1500); }
async function saveSetting(key,val){ try{ await api('/settings/'+key,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:val})}); flashSaved(); }catch(e){ flash('⚠ Не збережено: '+e.message); } }
// таймер - СВІЙ на кожне поле: один спільний скасовував збереження поля А, щойно людина за 0,7 с
// переходила друкувати в поле Б (правка А губилась мовчки). Відхід із поля зберігає одразу.
const saveTs={};
for(const tid of Object.keys(SET)){ const el=$(tid); if(el){
  el.addEventListener('input', ()=>{ clearTimeout(saveTs[tid]); saveTs[tid]=setTimeout(()=>{ delete saveTs[tid]; saveSetting(SET[tid],el.value); },700); });
  el.addEventListener('blur', ()=>{ if(saveTs[tid]){ clearTimeout(saveTs[tid]); delete saveTs[tid]; saveSetting(SET[tid],el.value); } }); } }
$('langSel').onchange=()=>saveSetting('output_language',$('langSel').value);
if($('vAddr')) $('vAddr').onchange=()=>saveSetting('voice_address',$('vAddr').value);
if($('reelRend')) $('reelRend').onchange=()=>saveSetting('reel_renderer',$('reelRend').value);
if($('reelVis')) $('reelVis').onchange=()=>{ saveSetting('reel_visual',$('reelVis').value); syncReelVis(); };
if($('reelKieModel')) $('reelKieModel').onchange=()=>{ saveSetting('kie_video_model',$('reelKieModel').value); showKieCost(); };
// Селект відео-моделі наповнюється з ЖИВОГО прайса kie.ai, а не зі списку в коді: захардкоджений
// перелік застаріє за місяць і - гірше - брехатиме про ціну. Тому й ціна показується поруч.
let KieVid=null;
function showKieCost(){
  const o=$('reelKieCost'); if(!o||!KieVid) return;
  const m=KieVid.find(x=>x.id===$('reelKieModel').value);
  o.innerHTML = m ? ('Приблизно <b>$'+m.usd.toFixed(3)+'</b> за кліп'+(m.unit?' ('+esc(m.unit)+')':'')+'. У рілсі стільки кліпів, скільки бітів у сценарії - тобто ~$'+(m.usd*4).toFixed(2)+' за ролик із 4 бітів.')
    : 'Перелік і ціни тягнуться з живого прайса kie.ai.';
}
async function syncReelVis(){
  const w=$('reelKieWrap'); if(!w) return;
  const on = $('reelVis') && $('reelVis').value==='ai';
  w.style.display = on ? '' : 'none';
  if(!on || KieVid) { showKieCost(); return; }
  try{
    const r=await api('/pricing/media?category=video');
    KieVid=r.kie||[];
    const cur=$('reelKieModel').value;
    $('reelKieModel').innerHTML=KieVid.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.id)+' - $'+m.usd.toFixed(3)+'</option>').join('');
    if(cur && KieVid.some(m=>m.id===cur)) $('reelKieModel').value=cur;
    if(!r.kieReady) $('reelKieCost').innerHTML='<span style="color:var(--amber)">Ключ kie.ai не доданий - AI-відео не запуститься, кадри й далі братимуться зі стоку. Додати: Налаштування → Профіль → 🔑 Ключі провайдерів.</span>';
    else showKieCost();
  }catch(e){ $('reelKieCost').textContent='⚠ не вдалося отримати перелік моделей: '+e.message; }
}
// 💰 Ціна одного зображення - щоб рішення «міняти провайдера чи ні» приймалось за цифрою.
if($('imgCostBtn')) $('imgCostBtn').onclick=async()=>{
  const box=$('imgCost'); if(box.style.display!=='none'){ box.style.display='none'; return; }
  box.style.display=''; box.innerHTML='<div class="empty">…</div>';
  try{
    const r=await api('/pricing/media?category=image');
    const row=(label,usd,note,ok)=>'<div class="card" style="margin-bottom:6px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><b>'+esc(label)+'</b><span style="color:var(--brand);font-weight:700">'+(usd===0?'безкоштовно':'$'+usd.toFixed(3))+'</span></div><div class="hint">'+esc(note)+(ok===false?' · <span style="color:var(--amber)">ключ не доданий</span>':'')+'</div></div>';
    let h='<div style="font-weight:700;font-size:13px;margin-bottom:6px">Підключені зараз</div>';
    h+=r.ours.map(o=>row(o.label,o.usd,o.note,o.available)).join('');
    if(r.kie.length){
      h+='<div style="font-weight:700;font-size:13px;margin:14px 0 6px">Доступні через kie.ai '+(r.kieReady?'':'<span style="color:var(--amber);font-weight:400">(ключ ще не доданий)</span>')+'</div>';
      h+=r.kie.slice(0,12).map(m=>row(m.id,m.usd,m.description||m.unit||'')).join('');
      h+='<div class="hint" style="margin-top:8px">Ціни живі, з прайса kie.ai. Порівнюй із рядками вище: різниця в центах на зображення перетворюється на десятки доларів на сотні постів. Перемикати генерацію зображень на kie.ai поки НЕ будемо - спершу цифри.</div>';
    } else h+='<div class="hint" style="margin-top:8px">Прайс kie.ai зараз недоступний - спробуй пізніше.</div>';
    box.innerHTML=h;
  }catch(e){ box.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; }
};
if($('vEmoji')) $('vEmoji').onchange=()=>saveSetting('voice_emoji',$('vEmoji').value);
function saveQaGates(){ saveSetting('qa_gates',JSON.stringify({director:!!($('qgDirector')&&$('qgDirector').checked),aiaudit:!!($('qgAiaudit')&&$('qgAiaudit').checked),storytelling:!!($('qgStorytelling')&&$('qgStorytelling').checked)})); }
['qgDirector','qgAiaudit','qgStorytelling'].forEach(id=>{ const el=$(id); if(el) el.onchange=saveQaGates; });
function ensureLangOption(lang){ const sel=$('langSel'); if(!sel||!lang) return; if(![].some.call(sel.options,o=>o.value===lang||o.text===lang)){ const o=document.createElement('option'); o.textContent=lang; sel.appendChild(o); } }
buildTzSel(); if($('tzSel')) $('tzSel').onchange=()=>{ TZ=$('tzSel').value; saveSetting('timezone',TZ); buildTzSel(); try{ if(curView==='publish') loadPublish(); }catch(e){} };
function renderDerived(text){
  const o=$('derivedVoice'); if(!o) return; if(!text){ o.innerHTML=''; return; }
  o.innerHTML='<div class="card" style="margin-top:10px"><div style="font-size:12px;color:var(--muted);margin-bottom:6px">Запропонований голос (ще не застосовано):</div><div class="post">'+esc(text)+'</div><div class="btnrow"><button class="primary" id="acceptVoice">Прийняти → у Tone of Voice</button></div></div>';
  $('acceptVoice').onclick=()=>{ $('tov').value=text; saveSetting('tone_of_voice',$('tov').value); $('derivedVoice').querySelector('.btnrow').innerHTML='<span style="color:var(--brand);font-size:12px">✓ застосовано до Tone of Voice</span>'; };
}
$('deriveVoiceBtn').onclick=async()=>{ const m=$('voiceMsg'); m.style.color='var(--muted)'; m.textContent='аналізую приклади…'; aiBusy('🧠 Аналізую твої пости і виводжу голос бренду…'); try{ const r=await api('/brand/derive-voice',{method:'POST'}); m.textContent=''; renderDerived(r.derived); flash('Голос виведено ✓'); }catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; }finally{ aiDone(); } };
// ---------- стан прогону ----------
const badge=(n,cls,txt)=>{const b=$('b'+n); if(b){ b.className='badge '+(cls||''); b.innerHTML=txt; }};
const stepEl=n=>$('s'+n);
function applyState(d){
  const byKey=Object.fromEntries((d.steps||[]).map(s=>[s.step_key,s]));
  for(const n of ORDER){ const s=byKey[STEP[n]];
    if(s){ const map={fresh:['ok','готово'],stale:['stale','застаріло'],running:['run','<span class="spin"></span> генерую'],error:['stale','помилка'],idle:['','очікує']};
      const [c,t]=map[s.status]||['','очікує']; badge(n,c,t); stepEl(n).classList.toggle('done',s.status==='fresh'); stepEl(n).classList.toggle('stale',s.status==='stale'||s.status==='error');
    } else { badge(n,'','очікує'); stepEl(n).classList.remove('done','stale'); }
  }
  renderIdeas(d.ideas||[]);
  const byStage={draft:[],toned:[],formatted:[],final:[]};
  (d.posts||[]).forEach(p=>{ if(byStage[p.stage]) byStage[p.stage].push(p); });
  renderPosts('o3',byStage.draft,'Спершу відбери ідеї на кроці 1.');
  renderPosts('o4',byStage.toned);
  renderPosts('o5',byStage.formatted);
  renderFinals(byStage.final);
  loadStudioPosts();
  renderStudioSteps(byKey);
  S.plan=(d.plan||[]).map(p=>({id:p.id,title:p.title,content:p.post_content||p.title,type:p.type,dayOffset:p.day_offset||0}));
  renderLegacyPlan();
  renderSourceCard(d.source);
  const si=$('srcInfo'); if(si) si.innerHTML = d.source ? ('📄 <b>'+esc(d.source.title||'(вставлений текст)')+'</b> · '+(d.source.len||0)+' симв.') : 'Немає активного джерела.';
}
function renderIdeas(ideas){
  const o=$('o1'); if(!o) return;
  if(!ideas.length){ o.innerHTML='<div class="empty">Ідеї з\'являться тут після кроку 1.</div>'; return; }
  o.innerHTML='';
  ideas.forEach(it=>{ const d=document.createElement('div'); d.className='card idea';
    d.innerHTML='<input type="checkbox" '+(it.selected?'checked':'')+' data-id="'+it.id+'"><div style="flex:1"><b>'+esc(it.idea)+'</b>'+(it.angle?'<div class="ang">↳ '+esc(it.angle)+'</div>':'')+'</div>';
    o.appendChild(d); });
  o.querySelectorAll('input').forEach(c=>c.onchange=saveSelection);
}
async function saveSelection(){ if(!runId) return; const ids=[...$('o1').querySelectorAll('input:checked')].map(c=>c.dataset.id); try{ await api('/runs/'+runId+'/ideas/select',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({selectedIds:ids})}); flashSaved(); }catch(e){} }
function renderPosts(oid,posts,emptyTxt){ const o=$(oid); if(!o) return; if(!posts||!posts.length){ o.innerHTML='<div class="empty">'+(emptyTxt||'-')+'</div>'; return; } o.innerHTML=posts.map(p=>'<div class="card post">'+esc(p.content)+'</div>').join(''); }

// ---------- мережі ----------
// клієнтська розбивка на гілку Threads (прев'ю в композері; сервер при публікації ріже точніше через AI)
function clientThreadSplit(text){ const parts=[]; const paras=String(text||'').split(/\n{2,}/).map(p=>p.trim()).filter(Boolean); let cur='';
  for(const p of paras){ if((cur?cur+'\n\n'+p:p).length<=450) cur=cur?cur+'\n\n'+p:p; else { if(cur) parts.push(cur); cur=p.length<=450?p:p.slice(0,449); } }
  if(cur) parts.push(cur); return (parts.length?parts:[String(text||'').slice(0,450)]).slice(0,8); }
// ---------- 🎯 головна ціль («Директор») + 📮 CTA-конфіг («Дистриб'ютор») ----------
const GOALS=[['money','💰 Гроші / продажі'],['leads','📩 Ліди / заявки'],['growth','📈 Зростання аудиторії'],['authority','🎓 Авторитет'],['quality','💎 Якість аудиторії']];
const CTA_TYPES=[['link','🔗 Посилання'],['keyword','🔑 Кодове слово'],['action','👉 Дія']];
let CurGoal='', CtaCfg={};
function renderGoal(){ const box=$('goalChips'); if(!box) return;
  box.innerHTML=GOALS.map(g=>'<div class="cchip'+(CurGoal===g[0]?' on':'')+'" data-g="'+g[0]+'">'+g[1]+'</div>').join('');
  box.querySelectorAll('[data-g]').forEach(c=>c.onclick=async()=>{ CurGoal=CurGoal===c.dataset.g?'':c.dataset.g; await saveSetting('primary_goal',CurGoal); renderGoal(); }); }
function renderCta(){ const box=$('ctaRows'); if(!box) return;
  box.innerHTML=CONN_NETS().map(n=>{ const k=n[0],c=CtaCfg[k]||{};
    return '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap"><span style="min-width:88px;font-size:13px;font-weight:600">'+n[1]+'</span>'
      +'<select class="txt ctaType" data-net="'+k+'" style="width:auto;padding:7px 9px;display:inline-block">'+CTA_TYPES.map(t=>'<option value="'+t[0]+'"'+((c.type||'link')===t[0]?' selected':'')+'>'+t[1]+'</option>').join('')+'</select>'
      +'<input class="txt ctaVal" data-net="'+k+'" placeholder="https://… / слово ГАЙД / дія" value="'+esc(c.value||'')+'" style="flex:1;min-width:180px;display:inline-block;padding:7px 9px">'
      +'</div>'; }).join(''); }
if($('ctaSave')) $('ctaSave').onclick=async()=>{ const cfg={};
  document.querySelectorAll('.ctaVal').forEach(i=>{ const k=i.dataset.net,v=i.value.trim(); if(v){ const t=document.querySelector('.ctaType[data-net="'+k+'"]'); cfg[k]={type:(t&&t.value)||'link',value:v}; } });
  CtaCfg=cfg; await saveSetting('cta_config',JSON.stringify(cfg)); const m=$('ctaMsg'); if(m){ m.style.color='var(--brand)'; m.textContent='збережено ✓'; setTimeout(()=>m.textContent='',2000); } };
// 📏 формат постів під мережу (channel_format): довжина + нотатка стилю → adaptForChannels
let FmtCfg={};
const FMT_LENS=[['','Стандарт (плейбук мережі)'],['short','Короткий (50-150 симв, 1-2 речення)'],['long','Довгий (ближче до ліміту)']];
function renderFmt(){ const box=$('fmtRows'); if(!box) return;
  box.innerHTML=CONN_NETS().map(n=>{ const k=n[0],c=FmtCfg[k]||{};
    return '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap"><span style="min-width:88px;font-size:13px;font-weight:600">'+n[1]+'</span>'
      +'<select class="txt fmtLen" data-net="'+k+'" style="width:auto;padding:7px 9px;display:inline-block">'+FMT_LENS.map(t=>'<option value="'+t[0]+'"'+((c.len||'')===t[0]?' selected':'')+'>'+t[1]+'</option>').join('')+'</select>'
      +'<input class="txt fmtNote" data-net="'+k+'" placeholder="стиль для цієї мережі (напр.: одне речення, під тренд, питання в кінці)" value="'+esc(c.note||'')+'" style="flex:1;min-width:180px;display:inline-block;padding:7px 9px">'
      +'</div>'; }).join(''); }
if($('fmtSave')) $('fmtSave').onclick=async()=>{ const cfg={};
  document.querySelectorAll('.fmtLen').forEach(s=>{ const k=s.dataset.net; const noteEl=document.querySelector('.fmtNote[data-net="'+k+'"]'); const note=(noteEl&&noteEl.value.trim())||'';
    if(s.value||note) cfg[k]={len:s.value||'',note}; });
  FmtCfg=cfg; await saveSetting('channel_format',JSON.stringify(cfg)); const m=$('fmtMsg'); if(m){ m.style.color='var(--brand)'; m.textContent='збережено ✓'; setTimeout(()=>m.textContent='',2000); } };
async function loadGoalCta(){ try{ const st=await api('/settings');
    const g=st.find(r=>r.key==='primary_goal'); CurGoal=(g&&g.content)||'';
    const c=st.find(r=>r.key==='cta_config'); try{ CtaCfg=JSON.parse((c&&c.content)||'{}')||{}; }catch(e){ CtaCfg={}; }
    const f=st.find(r=>r.key==='channel_format'); try{ FmtCfg=JSON.parse((f&&f.content)||'{}')||{}; }catch(e){ FmtCfg={}; }
    const t=st.find(r=>r.key==='threads_strategy'); try{ ThStrat=JSON.parse((t&&t.content)||'{}')||{}; }catch(e){ ThStrat={}; }
  }catch(e){} renderGoal(); renderCta(); renderFmt(); renderThStrat(); }
// 🧵 стратегія Threads (threads_strategy JSON {thread:'auto'|'off',cta_min,takes}) - автозбереження
function renderThStrat(){ if($('thStThread')) $('thStThread').checked=ThStrat.thread==='auto';
  if($('thStCta')) $('thStCta').value=String(Number(ThStrat.cta_min)||0);
  if($('thStTakes')) $('thStTakes').value=String(Number(ThStrat.takes)||0); }
async function saveThStrat(){ try{ await saveSetting('threads_strategy',JSON.stringify(ThStrat)); const m=$('thStMsg'); if(m){ m.textContent='збережено ✓'; setTimeout(()=>m.textContent='',1800); } }catch(e){} }
if($('thStThread')) $('thStThread').onchange=(e)=>{ ThStrat.thread=e.target.checked?'auto':'off'; saveThStrat(); };
if($('thStCta')) $('thStCta').onchange=(e)=>{ ThStrat.cta_min=Number(e.target.value)||0; saveThStrat(); };
if($('thStTakes')) $('thStTakes').onchange=(e)=>{ ThStrat.takes=Number(e.target.value)||0; saveThStrat(); };
// 🚀 стартовий пакет Threads: біо-варіанти для копіювання + 2 готові чернетки
if($('thStarter')) $('thStarter').onclick=async()=>{ const b=$('thStarter'); b.disabled=true; aiBusy('🚀 Складаю стартовий пакет Threads…');
  try{ const r=await api('/threads/starter-pack',{method:'POST'});
    const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='70';
    ov.innerHTML='<div class="modal-card" style="max-width:560px;padding:20px;max-height:85vh;overflow:auto">'
      +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:16px">🚀 Стартовий пакет Threads</b><button class="icon" id="spX" style="margin-left:auto">✕</button></div>'
      +'<div style="font-weight:700;font-size:13px;margin-bottom:6px">1. Біо (встав у threads.net → редагувати профіль)</div>'
      +(r.bio||[]).map((t,i)=>'<div class="card" style="margin-bottom:8px;padding:10px 12px;font-size:13px;display:flex;gap:8px;align-items:center"><span style="flex:1">'+esc(t)+'</span><button class="ghost spCopy" data-i="'+i+'" style="flex-shrink:0">⧉</button></div>').join('')
      +'<div style="font-weight:700;font-size:13px;margin:12px 0 6px">2. Пост-знайомство і закріп - уже в чернетках Студії</div>'
      +'<div class="hint">Опублікуй «знайомство» одразу (такі пости залітають і на 0 підписників). «Закріп» опублікуй і закріпи в застосунку Threads (⋯ на пості → «Закріпити в профілі») - у закріпі посилання безпечне.</div>'
      +'<div class="btnrow" style="margin-top:10px"><button class="primary" id="spIntro">✍ Відкрити «знайомство»</button><button class="ghost" id="spPin">📌 Відкрити «закріп»</button></div></div>';
    document.body.appendChild(ov); const close=()=>ov.remove();
    ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#spX').onclick=close;
    ov.querySelectorAll('.spCopy').forEach(c=>c.onclick=()=>{ navigator.clipboard.writeText(r.bio[+c.dataset.i]); c.textContent='✓'; setTimeout(()=>c.textContent='⧉',1500); });
    ov.querySelector('#spIntro').onclick=()=>{ close(); openComposer(r.introId); };
    ov.querySelector('#spPin').onclick=()=>{ close(); openComposer(r.pinnedId); };
    try{ await loadStudioPosts(); }catch(_){ }
  }catch(e){ flash('⚠ '+e.message); } finally{ b.disabled=false; aiDone(); } };
// 💬 Коментарі в одному місці: свіжі коментарі людей під постами бренду в Instagram, Facebook і Threads
// (усі акаунти бренду) + AI-чернетка відповіді на кожен. Мосері: «відповідай більше, ніж постиш».
// Викликається з «Сьогодні» (плитка коментарів) і з панелі Threads в Аналітиці (одразу з фільтром).
const CM_NET={instagram:['📸','Instagram','--ig'],facebook:['📘','Facebook','--fb'],threads:['🧵','Threads','--th']};
function cmAgo(ts){ const t=Date.parse(ts); if(!isFinite(t)) return ''; const m=Math.round((Date.now()-t)/60000);
  return m<60?Math.max(1,m)+' хв тому':m<1440?Math.round(m/60)+' год тому':Math.round(m/1440)+' дн. тому'; }
async function openComments(btn,onlyNet){ const b=btn||null; if(b) b.disabled=true; aiBusy(canDo('publish')?'💬 Збираю коментарі і пишу чернетки відповідей…':'💬 Збираю коментарі…');
  let r, nt={on:true,bot:false}; try{ [r,nt]=await Promise.all([api('/comments/inbox'),api('/comments/notify').catch(()=>({on:true,bot:false}))]); }catch(e){ flash('⚠ '+e.message); if(b) b.disabled=false; aiDone(); return; }
  if(b) b.disabled=false; aiDone();
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='70';
  function close(){ ov.remove(); loadTopComments(); }
  let items=r.items||[], filt=onlyNet&&CM_NET[onlyNet]?onlyNet:'all'; const done=new Set(), typed={};
  // лічильники - з сервера (там усі коментарі, а в списку - 30 найновіших) мінус оброблені в цьому вікні
  const counts=()=>{ const c={all:0}, rc=r.counts||{}; Object.keys(CM_NET).forEach(n=>{ c[n]=rc[n]||0; c.all+=c[n]; });
    if(!c.all) items.forEach(it=>{ c.all++; c[it.net]=(c[it.net]||0)+1; });
    items.forEach(it=>{ if(done.has(it.net+':'+it.commentId)){ c.all=Math.max(0,c.all-1); c[it.net]=Math.max(0,(c[it.net]||0)-1); } }); return c; };
  function render(){ const c=counts(), nets=(r.connected||[]).filter(n=>CM_NET[n]);
    const chips=nets.length>1?'<div class="cmChips">'+[['all','Усі']].concat(nets.map(n=>[n,CM_NET[n][0]+' '+CM_NET[n][1]])).map(x=>'<button class="netchip'+(filt===x[0]?' on':'')+'" data-cmf="'+x[0]+'">'+x[1]+' <b>'+(c[x[0]]||0)+'</b></button>').join('')+'</div>':'';
    const needs=(r.needs||[]).filter(n=>filt==='all'||n.net===filt).map(n=>'<div class="cmNeed">⚠ '+esc(n.text)+((n.perm==='comments'||n.perm==='inbox')&&canDo('manage')?' <button class="ghost" data-cmperm="'+n.perm+'">'+(n.perm==='inbox'?'📥 Дозволити читати коментарі':'💬 Дозволити коментарі')+'</button>':' <button class="ghost" data-cmchan="1">Канали →</button>')+'</div>').join('');
    const list=items.map((it,i)=>({it,i})).filter(x=>filt==='all'||x.it.net===filt);
    const cards=list.map(({it,i})=>{ const n=CM_NET[it.net]||['💬',it.net,'--brand']; const isDone=done.has(it.net+':'+it.commentId);
      return '<div class="card cmCard'+(isDone?' done':'')+'" data-ci="'+i+'">'
        +'<div class="cmHead"><span class="cmNet" style="color:var('+n[2]+');border-color:var('+n[2]+')">'+n[0]+' '+n[1]+'</span>'+(it.accountName?'<span class="cmAcc">'+esc(it.accountName)+'</span>':'')
          +'<span class="cmPost">під постом: '+esc(it.postTitle||'…')+'</span><span class="sp"></span><span class="cmAgo">'+esc(cmAgo(it.timestamp))+'</span>'
          +(it.permalink?'<a href="'+esc(it.permalink)+'" target="_blank" rel="noopener" title="Відкрити в мережі">↗</a>':'')+'</div>'
        +'<div class="cmText"><b>'+esc(it.username?(it.net==='facebook'?it.username:'@'+it.username):'Читач')+':</b> '+esc(it.comment)+'</div>'
        +(r.canReply===false?'<div class="hint" style="margin-top:6px">Відповідає редактор, людина з повним доступом чи власник.</div>':'<textarea class="txt cmTxt" rows="2"'+(isDone?' disabled':'')+'>'+esc(it.draft||'')+'</textarea>'
        +'<div class="btnrow" style="margin-top:6px"><button class="primary cmSend"'+(isDone?' disabled':'')+'>↩ Відповісти</button><button class="ghost cmSkip"'+(isDone?' disabled':'')+' title="Прибрати зі списку без відповіді (спам, «дякую», уже відповів деінде)">Пропустити</button><span class="cmMsg"></span></div>')
        +'</div>'; }).join('');
    const empty=!list.length?'<div class="empty">'+esc(r.hint||'Свіжих коментарів без відповіді нема. Зазирни після наступної публікації.')+'</div>':'';
    const tot=Object.values(r.counts||{}).reduce((a,x)=>a+(+x||0),0);
    const more=tot>items.length?'<div class="hint" style="margin-top:8px">Показано '+items.length+' найновіших із '+tot+'. Відповідай на ці, потім ↻ - підтягнуться наступні.</div>':'';
    ov.innerHTML='<div class="modal-card cmModal">'
      +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><b style="font-size:16px">💬 Коментарі під твоїми постами</b><button class="icon" id="cmRefresh" title="Перечитати з мереж" style="margin-left:auto">↻</button><button class="icon" id="cmX">✕</button></div>'
      +'<div class="hint" style="margin-bottom:10px">Відповідь автора повертає людину під пост і розганяє його. Чернетку можна правити перед відправкою; відповідає той акаунт, під чиїм постом коментар.</div>'
      +(r.canReply===false?'':'<label class="cmBot"><input type="checkbox" id="cmBotOn"'+(nt.on?' checked':'')+'> 🔔 Нові коментарі - в Telegram-бот, з чернеткою: відповідати просто з чату'+(nt.bot?'':' <span class="hint">(спершу «Підключити наш бот» у Каналах)</span>')+'</label>')
      +chips+needs+cards+empty+more+((r.errors||[]).length?'<div class="hint" style="margin-top:8px;color:var(--amber)">Не прочиталось: '+esc(r.errors.join('; '))+'</div>':'')+'</div>';
    ov.querySelector('#cmX').onclick=close;
    const cbx=ov.querySelector('#cmBotOn'); if(cbx) cbx.onchange=async()=>{ try{ const rr=await api('/comments/notify',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({on:cbx.checked})}); nt.on=rr.on; flash(rr.on?'🔔 Нові коментарі надсилатиму в бот':'🔕 У бот більше не надсилаю'); }catch(e){ flash('⚠ '+e.message); cbx.checked=!cbx.checked; } };
    ov.querySelector('#cmRefresh').onclick=async()=>{ aiBusy('💬 Перечитую коментарі…'); try{ r=await api('/comments/inbox?fresh=1'); items=(r.items||[]).map(it=>{ const k=it.net+':'+it.commentId; return typed[k]!=null?{...it,draft:typed[k]}:it; }); done.clear(); render(); }catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } };
    ov.querySelectorAll('[data-cmf]').forEach(x=>x.onclick=()=>{ filt=x.dataset.cmf; render(); });
    ov.querySelectorAll('[data-cmperm]').forEach(x=>x.onclick=()=>connectPopup('/api/integrations/meta/connect?add='+x.dataset.cmperm));
    ov.querySelectorAll('[data-cmchan]').forEach(x=>x.onclick=()=>{ close(); selectView('settings','channels'); });
    ov.querySelectorAll('[data-ci]').forEach(card=>{ const it=items[+card.dataset.ci]; const m=card.querySelector('.cmMsg');
      if(!card.querySelector('.cmTxt')) return;
      const finish=(txt)=>{ done.add(it.net+':'+it.commentId); m.style.color='var(--brand)'; m.textContent=txt; card.classList.add('done');
        card.querySelectorAll('button,textarea').forEach(x=>x.disabled=true); refreshCounts(); };
      card.querySelector('.cmTxt').oninput=(ev)=>{ it.draft=ev.target.value; typed[it.net+':'+it.commentId]=ev.target.value; };
      card.querySelector('.cmSend').onclick=async(ev)=>{ const sb=ev.target; const text=card.querySelector('.cmTxt').value.trim();
        if(!text){ m.textContent='порожньо'; return; } sb.disabled=true; m.style.color='var(--muted)'; m.textContent='надсилаю…';
        try{ const rr=await api('/comments/reply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({net:it.net,commentId:it.commentId,text,account:it.account||''})});
          finish('✓ відповідь'+(rr.accountName?' від '+rr.accountName:'')+' під коментарем'); }
        catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; sb.disabled=false; } };
      card.querySelector('.cmSkip').onclick=async(ev)=>{ const kb=ev.target; kb.disabled=true;
        try{ await api('/comments/skip',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({net:it.net,commentId:it.commentId})}); finish('пропущено'); }
        catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; kb.disabled=false; } }; }); }
  // лічильники у фільтрах - без перемальовування карток (щоб не губити набраний текст)
  function refreshCounts(){ const c=counts(); ov.querySelectorAll('[data-cmf]').forEach(x=>{ const bb=x.querySelector('b'); if(bb) bb.textContent=String(c[x.dataset.cmf]||0); });
    const el=$('tdComm'); if(el) el.textContent=String(c.all||0);
    const tn=$('topCommN'), tb=$('topComments'); if(tn&&tb){ tn.textContent=String(c.all||0); tb.style.display=c.all?'':'none'; } }
  document.body.appendChild(ov);
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); });
  render(); }
// давня назва (панель Threads в Аналітиці) - те саме вікно, одразу з фільтром Threads
function openThreadsComments(btn){ return openComments(btn,'threads'); }
// 💬 N угорі - коментарі без відповіді видно з будь-якого розділу (відгук Олега 30.09). Лічильник
// дешевий (без моделі) і з 3-хв памʼяті сервера; раз на 10 хв і після закриття вікна - перечитати.
let _topCommT=0;
async function loadTopComments(){ const b=$('topComments'); if(!b) return;
  try{ const r=await api('/comments/inbox?countOnly=1'); const n=+r.count||0;
    if(!(r.connected||[]).length||!n){ b.style.display='none'; return; }
    $('topCommN').textContent=String(n); b.style.display='';
    const per=Object.entries(r.counts||{}).filter(x=>x[1]).map(x=>(CM_NET[x[0]]?CM_NET[x[0]][1]:x[0])+': '+x[1]).join(', ');
    b.title='Коментарі людей без відповіді'+(per?' - '+per:'')+'. Натисни, щоб відповісти.'; }
  catch(e){ b.style.display='none'; }
  clearTimeout(_topCommT); _topCommT=setTimeout(loadTopComments,10*60*1000); }
if($('topComments')) $('topComments').onclick=()=>openComments($('topComments'));
// 🔍 розбір ніші: формули з хітів топ-авторів → правила голосу + ідеї в Банк
if($('thNiche')) $('thNiche').onclick=async()=>{ const b=$('thNiche'); b.disabled=true; aiBusy('🔍 Аналізую хіти твоєї ніші в Threads…');
  try{ const r=await api('/threads/niche-review',{method:'POST'});
    const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='70';
    ov.innerHTML='<div class="modal-card" style="max-width:600px;padding:20px;max-height:85vh;overflow:auto">'
      +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:16px">🔍 Формули твоєї ніші</b><button class="icon" id="nrX" style="margin-left:auto">✕</button></div>'
      +(r.patterns||[]).map((p,i)=>'<div class="card" style="margin-bottom:10px;padding:12px 14px"><b style="font-size:13.5px">'+esc(p.name)+'</b>'
        +'<div style="font-size:13px;color:var(--ink2);margin:5px 0;line-height:1.5">'+esc(p.formula)+'</div>'
        +(p.example?'<div style="font-size:12px;color:var(--muted);line-height:1.5">💡 '+esc(p.example)+'</div>':'')
        +'<div class="btnrow" style="margin-top:8px"><button class="ghost nrRule need-manage" data-i="'+i+'" style="font-size:12px">💾 Запамʼятати як правило голосу</button></div></div>').join('')
      +(r.ideasAdded?'<div class="hint" style="margin-top:6px">💡 +'+r.ideasAdded+' ідей за цими формулами вже в Банку ідей (Матеріали → 💡 Банк ідей).</div>':'')+'</div>';
    document.body.appendChild(ov); const close=()=>ov.remove();
    ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#nrX').onclick=close;
    ov.querySelectorAll('.nrRule').forEach(c=>c.onclick=async()=>{ const p=r.patterns[+c.dataset.i]; c.disabled=true;
      try{ await api('/voice-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rule:p.name+': '+p.formula})}); c.textContent='✓ враховано в генерації'; }
      catch(e){ c.textContent='⚠ '+e.message; } });
  }catch(e){ flash('⚠ '+e.message); } finally{ b.disabled=false; aiDone(); } };
// 🧲 лід-магніти («Магніт»): конкретика з досвіду + кодове слово → CTA Instagram
function renderMagnets(list){ const box=$('lmList'); if(!box) return;
  if(!list||!list.length){ box.innerHTML='<div class="empty">Натисни «Запропонувати» - AI складе 3 конкретні магніти з твого досвіду.</div>'; return; }
  box.innerHTML=list.map((m,i)=>'<div class="card" style="margin-top:8px'+(m.quick?';border-color:var(--brand)':'')+'">'
    +(m.quick?'<span class="ptag" style="color:var(--brand);border-color:var(--brand);font-weight:700;margin-bottom:6px;display:inline-block">⚡ швидкий виграш - зібрати першим</span>':'')
    +'<b style="display:block">'+esc(m.title)+'</b><div style="font-size:13px;color:var(--ink2);margin:5px 0;line-height:1.5">'+esc(m.what)+'</div>'
    +(m.attach?'<div style="font-size:12px;color:var(--muted)">📎 росте з: '+esc(m.attach)+'</div>':'')
    +(m.promo?'<div style="font-size:12px;color:var(--muted)">📣 як тизерити: '+esc(m.promo)+'</div>':'')
    +'<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px"><span class="ptag">🧲 лідоген: '+esc(m.leadgen||'?')+'</span><span class="ptag">🔧 витрати: '+esc(m.effort||'?')+'</span>'
    +(m.keyword?'<span class="ptag">🔑 '+esc(m.keyword)+'</span>':'')
    +'<span style="margin-left:auto;display:flex;gap:6px"><button class="ghost lmBuild" data-i="'+i+'" style="padding:4px 10px;font-size:12px">✍ Зібрати</button>'
    +(m.keyword?'<button class="ghost lmKey" data-kw="'+esc(m.keyword)+'" style="padding:4px 10px;font-size:12px">→ CTA для Instagram</button>':'')+'</span></div></div>').join('');
  box.querySelectorAll('.lmKey').forEach(b=>b.onclick=async()=>{ CtaCfg.instagram={type:'keyword',value:b.dataset.kw}; await saveSetting('cta_config',JSON.stringify(CtaCfg)); renderCta(); flash('Кодове слово «'+b.dataset.kw+'» тепер CTA для Instagram ✓'); });
  box.querySelectorAll('.lmBuild').forEach(b=>b.onclick=async()=>{ const m=list[+b.dataset.i]; if(!confirm('✍ Зібрати «'+m.title+'» повністю? Готовий текст магніта зʼявиться чернеткою в Студії.')) return;
    b.disabled=true; aiBusy('🧲 Збираю лід-магніт повністю…');
    try{ await api('/lead-magnets/build',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:m.title,what:m.what,keyword:m.keyword})}); flash('Магніт зібрано - шукай 🧲-чернетку в Студії ✓'); try{await loadStudioPosts();}catch(_){} }
    catch(e){ flash('⚠ '+e.message); } finally{ b.disabled=false; aiDone(); } }); }
async function loadMagnets(){ try{ const r=await api('/lead-magnets'); renderMagnets(r.magnets||[]); }catch(e){} }
if($('lmGen')) $('lmGen').onclick=async()=>{ const m=$('lmMsg'); m.textContent='думаю…'; aiBusy('🧲 Складаю лід-магніти з твого досвіду…');
  try{ const r=await api('/lead-magnets',{method:'POST'}); renderMagnets(r.magnets||[]); m.textContent=''; }catch(e){ m.textContent='⚠ '+e.message; } finally{ aiDone(); } };
// 🎞 ПРОТОТИП: сценарій Reels → готове відео (озвучка Azure укр + сток + монтаж). Старт джоби + полінг.
// Вбудований плеєр (window.open блокується браузером після async-полінгу); ▶️ на картці лишається назавжди.
function openVideoModal(fn){ if(!fn) return; const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='95';
  ov.innerHTML='<div class="modal-card" style="max-width:400px;padding:14px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:15px">🎞 Твій рілс</b><a href="/media/'+esc(fn)+'" download style="margin-left:auto;font-size:12.5px">⬇ Завантажити</a><button class="icon" id="vmX">✕</button></div>'
    +'<video src="/media/'+esc(fn)+'" controls autoplay playsinline style="width:100%;max-height:72vh;border-radius:12px;background:#000"></video></div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#vmX').onclick=close; }
async function reelVideoRun(id){ aiBusy('🎞 Збираю відео-рілс: озвучка → кліпи → монтаж… (1-3 хв, результат зʼявиться кнопкою ▶️ на картці)');
  try{ await api('/posts/'+id+'/reel-video',{method:'POST'});
    for(let i=0;i<60;i++){ await new Promise(r=>setTimeout(r,5000));
      let s; try{ s=await api('/posts/'+id+'/reel-video'); }catch(_){ continue; }
      if(s.status==='done'){ try{ await loadStudioPosts(); }catch(_){} flash('Рілс готовий ✓'); openVideoModal(s.filename); return; }
      if(s.status==='error') throw new Error(s.error||'збірка не вдалася');
    }
    throw new Error('час вийшов (5 хв) - онови сторінку: якщо рілс дозбирався, на картці буде ▶️');
  }catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } }
// вибір довжини рілса перед генерацією сценарію (довжина = скільки бітів напише сценарист)
function askReelLen(title){ return new Promise(res=>{
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='95';
  ov.innerHTML='<div class="modal-card" style="max-width:380px;padding:18px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:15px">'+title+'</b><button class="icon" id="rlX" style="margin-left:auto">✕</button></div>'
    +'<div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Яка довжина ролика потрібна?</div>'
    +'<div style="display:flex;flex-direction:column;gap:8px">'
    +[[15,'⚡ До 15 секунд','1 думка, максимум динаміки'],[30,'🎯 До 30 секунд','2-3 думки - найкращі охоплення'],[60,'🎬 45-60 секунд','повний сценарій, 4-5 думок']].map(o=>'<button class="ghost rlOpt" data-s="'+o[0]+'" style="text-align:left;padding:10px 12px"><b>'+o[1]+'</b><div style="font-size:12px;color:var(--muted)">'+o[2]+'</div></button>').join('')
    +'</div></div>';
  document.body.appendChild(ov); const done=(v)=>{ ov.remove(); res(v); };
  ov.addEventListener('click',e=>{ if(e.target===ov) done(0); }); ov.querySelector('#rlX').onclick=()=>done(0);
  ov.querySelectorAll('.rlOpt').forEach(b=>b.onclick=()=>done(+b.dataset.s));
}); }
// 📤 публікація готового рілса: IG Reels / FB відео / YouTube Shorts / TikTok (чернетка)
const REELNETS=[['instagram','Instagram Reels'],['facebook','Facebook'],['youtube','YouTube Shorts'],['tiktok','TikTok (без «Хто бачить» у пості - чернеткою)']];
async function openReelPublish(postId){
  let st={},pub={sent:[]}; try{ st=await api('/channels/status'); }catch(e){} try{ pub=await api('/posts/'+postId+'/reel-publish'); }catch(e){}
  const sent=new Set(pub.sent||[]);
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='95';
  ov.innerHTML='<div class="modal-card" style="max-width:420px;padding:18px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:15px">📤 Опублікувати рілс</b><button class="icon" id="rpX" style="margin-left:auto">✕</button></div>'
    +'<div style="display:flex;flex-direction:column;gap:8px">'
    +REELNETS.map(n=>{ const on=!!st[n[0]], was=sent.has(n[0]);
      return '<label style="display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--line);border-radius:9px;'+(!on||was?'opacity:.55':'')+'"><input type="checkbox" class="rpNet" value="'+n[0]+'"'+(on&&!was?' checked':'')+(!on||was?' disabled':'')+'><span>'+n[1]+'</span><span style="margin-left:auto;font-size:12px;color:var(--muted)">'+(was?'✓ опубліковано':(on?'':'не підключено'))+'</span></label>'; }).join('')
    +'</div>'
    +'<div id="rpMsg" style="font-size:12.5px;color:var(--muted);margin-top:10px;min-height:16px"></div>'
    +'<div class="btnrow" style="margin-top:8px"><button class="primary" id="rpGo" style="flex:1">📤 Опублікувати</button></div>'
    +'<div class="hint" style="margin-top:6px">Instagram обробляє відео до 3 хвилин - зачекай, поки статуси стануть ✓.</div></div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#rpX').onclick=close;
  ov.querySelector('#rpGo').onclick=async(e)=>{ const nets=[...ov.querySelectorAll('.rpNet:checked')].map(c=>c.value);
    const msg=ov.querySelector('#rpMsg');
    if(!nets.length){ msg.textContent='обери хоча б одну мережу'; return; }
    e.target.disabled=true; msg.textContent='публікую… (IG обробляє відео до 3 хв)';
    try{ await api('/posts/'+postId+'/reel-publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nets})});
      for(let i=0;i<60;i++){ await new Promise(r=>setTimeout(r,5000));
        let s; try{ s=await api('/posts/'+postId+'/reel-publish'); }catch(_){ continue; }
        if(s.status==='done'){ const rs=s.results||[]; const ok=rs.filter(r=>r.status==='sent').map(r=>r.channel);
          const errs=rs.filter(r=>r.status==='error');
          msg.innerHTML=(ok.length?'✅ Опубліковано: '+ok.join(', ')+'<br>':'')+errs.map(r=>'⚠ '+r.channel+': '+esc(r.error||'помилка')).join('<br>');
          if(!errs.length){ flash('Рілс опубліковано ✓'); setTimeout(close,1800); } else e.target.disabled=false;
          return; }
        if(s.status==='error') throw new Error(s.error||'публікація не вдалася');
      }
      throw new Error('час вийшов - перевір мережі вручну');
    }catch(e2){ msg.textContent='⚠ '+e2.message; e.target.disabled=false; } };
}
// 🔥 «Продовження»: 5 кутів розвитку теми поста → Банк ідей
async function developPost(id){ aiBusy('🔥 Шукаю кути розвитку теми…');
  try{ const r=await api('/posts/'+id+'/develop',{method:'POST'}); const ideas=r.ideas||[];
    if(!ideas.length){ flash('не вийшло - спробуй ще раз'); return; }
    alert('🔥 Кути розвитку додано в Банк ідей:\n\n'+ideas.map((x,i)=>(i+1)+'. '+x.idea+(x.angle?' ('+x.angle+')':'')).join('\n')+'\n\nЗнайдеш їх: Створення → Матеріали → 💡 Банк ідей.');
    try{ await loadMaterials(); }catch(_){}
  }catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } }
// 🎯 вердикт Директора на чернетці: веде до цілі / частково / ні + правка в 1 клік
// 🧲 «Магніт під ТЕМУ»: магніти саме під цей пост + вплетення CTA в текст
async function postMagnet(id){ aiBusy('🧲 Складаю лід-магніти під тему поста…');
  let mags=[]; try{ const r=await api('/posts/'+id+'/lead-magnet',{method:'POST'}); mags=r.magnets||[]; }catch(e){ flash('⚠ '+e.message); return; } finally{ aiDone(); }
  if(!mags.length){ flash('Не вдалося скласти магніти'); return; }
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='70';
  ov.innerHTML='<div class="modal-card" style="max-width:560px;padding:20px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:16px">🧲 Магніти під цю тему</b><button class="icon" id="pmX" style="margin-left:auto">✕</button></div>'
    +mags.map((m,i)=>'<div class="card" style="margin-bottom:8px'+(m.quick?';border-color:var(--brand)':'')+'">'+(m.quick?'<span class="ptag" style="color:var(--brand);border-color:var(--brand);font-weight:700">⚡ швидкий виграш</span> ':'')+'<b>'+esc(m.title)+'</b>'
      +'<div style="font-size:12.5px;color:var(--ink2);margin:4px 0;line-height:1.45">'+esc(m.what)+'</div>'
      +'<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span class="ptag">🧲 '+esc(m.leadgen||'?')+'</span><span class="ptag">🔧 '+esc(m.effort||'?')+'</span>'+(m.keyword?'<span class="ptag">🔑 '+esc(m.keyword)+'</span>':'')
      +'<span style="margin-left:auto;display:flex;gap:6px"><button class="ghost pmBuild" data-i="'+i+'" style="padding:4px 10px;font-size:12px">✍ Зібрати</button>'+(m.keyword?'<button class="ghost pmCta" data-i="'+i+'" style="padding:4px 10px;font-size:12px">→ вплести CTA в пост</button>':'')+'</span></div></div>').join('')
    +'</div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#pmX').onclick=close;
  ov.querySelectorAll('.pmBuild').forEach(b=>b.onclick=async()=>{ const m=mags[+b.dataset.i]; b.disabled=true; aiBusy('🧲 Збираю магніт повністю…');
    try{ await api('/lead-magnets/build',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:m.title,what:m.what,keyword:m.keyword})}); close(); flash('Магніт зібрано - 🧲-чернетка в Студії ✓'); try{await loadStudioPosts();}catch(_){} }
    catch(e){ flash('⚠ '+e.message); b.disabled=false; } finally{ aiDone(); } });
  ov.querySelectorAll('.pmCta').forEach(b=>b.onclick=async()=>{ const m=mags[+b.dataset.i]; b.disabled=true; aiBusy('📮 Вплітаю CTA магніта в пост…');
    try{ await regenPost(id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({instruction:'Допиши наприкінці поста ОДИН органічний CTA: запропонуй безкоштовний матеріал «'+m.title+'» за кодове слово '+(m.keyword||'')+' у коментарях/дірект. Один заклик = одна дія. Решту поста не змінюй.'})}); close(); flash('CTA вплетено в пост ✓'); try{await loadStudioPosts();}catch(_){} }
    catch(e){ flash('⚠ '+e.message); b.disabled=false; } finally{ aiDone(); } });
}
async function directorCheck(id){ aiBusy('🎯 Директор перевіряє пост на відповідність цілі…');
  // aiBusy/aiDone - лічильник: гасимо рівно стільки, скільки запалили (відмова в confirm гасила двічі,
  // і банер ховався, поки інша робота - напр. публікація - ще йшла)
  let busy=true;
  try{ const r=await api('/posts/'+id+'/director',{method:'POST'});
    const E={yes:'✅ ВЕДЕ ДО ЦІЛІ',partial:'⚠ ЧАСТКОВО ВЕДЕ',no:'✖ НЕ ВЕДЕ ДО ЦІЛІ'};
    const trustLine=r.trust?('\n'+(r.trust==='builds'?'🤝 Будує довіру':'💸 Витрачає довіру (просить, не давши цінності)')+(r.trustWhy?': '+r.trustWhy:'')):'';
    const msg=(E[r.verdict]||r.verdict)+trustLine+'\n\n'+(r.reason||'');
    if(r.verdict!=='yes'&&(r.fix||r.sharper)){ aiDone(); busy=false;
      // спершу пропонуємо ГОСТРІШУ версію (готовий переписаний початок), потім - правку-інструкцію
      if(r.sharper&&confirm(msg+'\n\n⚡ ВЕРСІЯ ГОСТРІША (новий початок поста):\n«'+r.sharper+'»\n\nЗамінити перший абзац цією версією?')){
        const full=await api('/posts/'+id+'/full'); const parts=(full.content||'').split('\n\n'); parts[0]=r.sharper;
        await api('/posts/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:parts.join('\n\n')})});
        await loadStudioPosts(); flash('Початок загострено під ціль ✓'); }
      else if(r.fix&&confirm('Правка Директора: '+r.fix+'\n\nЗастосувати (перепише пост)?')){
        aiBusy('⚡ Загострюю пост під ціль…'); busy=true;
        await regenPost(id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({instruction:r.fix})});
        await loadStudioPosts(); flash('Пост загострено під ціль ✓'); } }
    else alert(msg);
  }catch(e){ flash('⚠ '+e.message); } finally{ if(busy) aiDone(); } }
// 📖 Сторителлінг-редактор: оцінка поста як історії (12 прийомів) + до 5 правок «Було→Пропоную→Чому»
async function storytellingCheck(id){ aiBusy('📖 Оцінюю пост як історію…');
  let r; try{ r=await api('/posts/'+id+'/storytelling',{method:'POST'}); }catch(e){ flash('⚠ '+e.message); return; } finally{ aiDone(); }
  const fixes=r.fixes||[], checklist=r.checklist||[];
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='70';
  ov.innerHTML='<div class="modal-card" style="max-width:600px;max-height:80vh;overflow:auto;padding:20px">'
    +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><b style="font-size:16px">📖 Сторителлінг</b>'
    +'<span class="ptag" style="margin-left:auto;font-weight:700">'+esc(String(r.score||'?'))+'/10</span><button class="icon" id="stX">✕</button></div>'
    +'<div style="font-size:13px;color:var(--ink2);line-height:1.5;margin-bottom:14px">'+esc(r.verdict||'')+'</div>'
    +(fixes.length?fixes.map(f=>'<div class="card" style="margin-bottom:8px"><b style="font-size:12.5px;color:var(--brand)">🔹 '+esc(f.technique||'')+'</b>'
      +'<div style="font-size:12.5px;color:var(--muted);margin-top:5px"><b>Було:</b> «'+esc(f.was||'')+'»</div>'
      +'<div style="font-size:12.5px;margin-top:4px"><b>Пропоную:</b> «'+esc(f.suggest||'')+'»</div>'
      +'<div style="font-size:11.5px;color:var(--faint);margin-top:4px">'+esc(f.why||'')+'</div></div>').join('')
      :'<div class="empty" style="padding:10px 0">Правок нема - текст уже сильний як історія.</div>')
    +(checklist.length?'<div style="display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;margin:12px 0;font-size:12px;color:var(--muted)">'
      +checklist.map(c=>'<div style="display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-bottom:1px solid var(--line)"><span>'+esc(c.name||'')+'</span><span>'+esc(c.status||'—')+'</span></div>').join('')
      +'</div>':'')
    +(fixes.length?'<button class="primary" id="stApply" style="width:100%;margin-top:8px">✍ Застосувати правки (перепише пост)</button>':'')
    +'</div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#stX').onclick=close;
  const apBtn=ov.querySelector('#stApply'); if(apBtn) apBtn.onclick=async()=>{ apBtn.disabled=true; close(); aiBusy('✍ Переписую пост із правками сторителлінгу…');
    const instruction='Застосуй ці правки сторителлінгу:\n'+fixes.map((f,i)=>(i+1)+'. '+f.technique+': '+f.suggest).join('\n');
    try{ await regenPost(id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({instruction})}); await loadStudioPosts(); flash('Історію підсилено ✓'); }
    catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } }; }
async function loadChanStatus(){ try{ ChanStatus=await api('/channels/status'); }catch(e){ ChanStatus={}; } }
// 👥 мережа з кількома акаунтами в бренді: яким акаунтом піде пост (обраний у пості або основний)
// (кілька галочками - усі через «+»; у Telegram без вибору - основні канал і група)
function chanAcc(ch,k){ const l=((ChanStatus.accounts||{})[k])||[]; if(l.length<2) return null; const c=(ch&&ch[k])||{};
  const ids=Array.isArray(c.accounts)&&c.accounts.length?c.accounts:(c.account?[c.account]:null);
  if(!ids){ const m=k==='telegram'?l.filter(x=>x.main):[l.find(x=>x.main)||l[0]]; return m.filter(Boolean).map(x=>x.name).join(' + ')||null; }
  return ids.map(id=>{ const a=l.find(x=>x.id===id); return a?a.name:'⚠ акаунт прибрано'; }).join(' + '); }
function chanDots(ch){ if(!ch) return ''; const on=NETS.filter(n=>ch[n[0]]&&ch[n[0]].on);
  const accs=[...new Set(on.map(n=>chanAcc(ch,n[0])).filter(Boolean))];
  return on.map(n=>{ const acc=chanAcc(ch,n[0]); return '<span class="cdot" title="'+esc(n[1]+(acc?' · '+acc:''))+'" style="background:var('+NETVAR[n[0]]+')"><svg width="11" height="11" viewBox="0 0 24 24" fill="#fff"><path d="'+NETICON[n[0]]+'"></path></svg></span>'; }).join('')
    +(accs.length?'<span style="font-size:11px;color:var(--muted);margin-left:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:140px;display:inline-block;vertical-align:middle">'+esc(accs.join(', '))+'</span>':''); }
function chanIcons(ch){ if(!ch) return ''; const I={telegram:'✈️',instagram:'📸',facebook:'📘',threads:'🧵',linkedin:'💼'}; return Object.keys(I).filter(k=>ch[k]&&ch[k].on).map(k=>I[k]).join(''); }
// мережі, куди пост УЖЕ опубліковано: ті самі кольорові кружечки + ✓ (youtube/tiktok - для рілсів)
// іконки мереж, куди пост поїхав. links[мережа] (з /posts/studio) робить іконку ПОСИЛАННЯМ на
// живий пост - раніше побачити, «як воно там виглядає», можна було лише знайшовши пост руками
function sentDots(sent,links){ const EXTRA={youtube:['YouTube','#FF0000','M12 4c7 0 9 1 9 8s-2 8-9 8-9-1-9-8 2-8 9-8zm-2 4.5v7l6-3.5-6-3.5z'],tiktok:['TikTok','#010101','M16 3c.4 2.6 2 4.2 4.6 4.5v3c-1.8 0-3.4-.6-4.6-1.5v6.8c0 3.9-2.8 6.2-6.1 6.2A5.9 5.9 0 013 16.2c0-3.5 2.7-6 6.4-5.8v3.1c-1.8-.3-3.3.8-3.3 2.6 0 1.7 1.3 2.9 2.9 2.9 1.8 0 3-1.3 3-3.3V3h4z']};
  return (sent||[]).map(k=>{ const n=NETS.find(x=>x[0]===k); const name=n?n[1]:(EXTRA[k]?EXTRA[k][0]:k); const bg=n?('var('+NETVAR[k]+')'):(EXTRA[k]?EXTRA[k][1]:'var(--muted)'); const path=NETICON[k]||(EXTRA[k]&&EXTRA[k][2])||'';
    const url=links&&links[k];
    const inner='<svg width="11" height="11" viewBox="0 0 24 24" fill="#fff"><path d="'+path+'"></path></svg>';
    if(url) return '<a class="cdot" href="'+esc(url)+'" target="_blank" rel="noopener" title="Відкрити пост у '+esc(name)+'" style="background:'+bg+';text-decoration:none" onclick="event.stopPropagation()">'+inner+'</a>';
    return '<span class="cdot" title="Опубліковано: '+esc(name)+'" style="background:'+bg+'">'+inner+'</span>'; }).join('')
    +((sent||[]).length?'<span style="font-size:11px;color:var(--ok,#22a06b);font-weight:700;margin-left:2px">✓</span>':'');
}
function statusPill(rv){ if(rv==='approved') return ['Затверджено','sp-ok']; if(rv==='pending') return ['📨 На затвердженні','sp-warn']; if(rv==='needs_work') return ['↩ Доопрацювати','sp-warn']; return ['Готово до перегляду','sp-soft']; }
// 👥 хто написав: «kostya» з kostya@gmail.com - коротко, повна пошта в підказці
const whoShort=(e)=>String(e||'').split('@')[0];

// ---------- фінальні пости: Конвеєр (компактно) / Студія / Інбокс ----------
function renderFinals(posts){
  const o=$('o6'); if(!o) return; const vis=(posts||[]).filter(p=>p.review!=='archived');
  if(!vis.length){ o.innerHTML='<div class="empty">Готові пости зʼявляться тут - повний перегляд у «Студії».</div>'; return; }
  o.innerHTML=vis.map(p=>'<div class="card post">'+esc((p.content||'').slice(0,200))+((p.content||'').length>200?'…':'')+'</div>').join('')+'<div class="hint" style="margin-top:8px">'+vis.length+' постів - відредагуй і затвердь у «Студії».</div>';
}
async function saveContent(id,v){ try{ await api('/posts/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:v})}); flashSaved(); }catch(e){} }
let StudioFilter='all', StudioRubric='', StudioOrigin='', StudioFormat='';
const INTENT_META={awareness:['🌱','знайомство','цінність новій аудиторії, без продажу'],nurture:['🤝','прогрів','будує довіру, мʼякий заклик'],sale:['💰','продаж','прямий оффер за сходами']};
const ORIGIN_LABEL={mcp:'🔌 з Claude',bot:'🤖 з бота',manual:'✍️ вручну',rss:'📡 RSS',fireflies:'🎙 транскрипт',grain:'🎙 транскрипт',meetgeek:'🎙 транскрипт',brand:'✨ з бренду',gdrive:'📁 Drive',plan:'📅 з плану',diary:'📔 щоденник',takes:'🧵 тейк',idea:'💡 з ідеї',meeting:'🎤 зустріч'};
const SelPosts=new Set(); // масові дії
// глобальний список усіх фінальних постів воркспейсу (НЕ привʼязаний до активного джерела/прогону)
async function loadStudioPosts(){ try{ Finals=(await api('/posts/studio'))||[]; }catch(e){} SelPosts.clear(); renderStudio(); renderInbox(); if(typeof updateCounts==='function') updateCounts(); }
function renderStudio(){
  const grid=$('studioGrid'); if(!grid) return;
  const all=Finals;
  // опубліковані АВТОМАТИЧНО ховаються з робочих вкладок (вони - історія, не робота):
  // живуть лише у вкладці «✈️ Опубліковані» (фідбек Олега: «висять, створюють шум»)
  const isSent=(p)=>!!(p.sent&&p.sent.length);
  const act=all.filter(p=>!isSent(p));
  const appr=act.filter(p=>p.review==='approved').length; const rev=act.length-appr;
  const pub=all.length-act.length;
  const tc=$('toCalendar'); if(tc){ tc.style.display=appr>0?'':'none'; tc.textContent='До календаря ('+appr+') →'; }
  // 👥 пости, що чекають рішення (автор надіслав на затвердження) - окрема вкладка, коли такі є
  const pend=act.filter(p=>p.review==='pending').length;
  const ft=$('studioFilters'); if(ft){ ft.innerHTML=[['all','Активні',act.length],['review','На перегляд',rev]].concat(pend?[['pending','📨 На затвердженні',pend]]:[]).concat([['approved','Затверджені',appr],['published','✈️ Опубліковані',pub]]).map(f=>'<div class="ftab'+(StudioFilter===f[0]?' on':'')+'" data-sf="'+f[0]+'">'+f[1]+' <span style="opacity:.6">'+f[2]+'</span></div>').join(''); ft.querySelectorAll('[data-sf]').forEach(t=>t.onclick=()=>{ StudioFilter=t.dataset.sf; renderStudio(); }); }
  // рубрика × джерело - компактні дропдауни (було: два ряди чіпів = візуальний шум)
  const tf=$('studioTagFilters');
  if(tf){
    const rubset=[...new Set(all.map(p=>p.rubric).filter(Boolean))];
    const orgset=[...new Set(all.map(p=>p.source_origin).filter(Boolean))];
    const fmtset=FMT_KEYS.filter(k=>all.some(p=>(p.format||'post')===k));
    tf.innerHTML=(rubset.length?'<select id="stRubSel" class="txt" style="width:auto;padding:6px 9px;display:inline-block;font-size:12.5px'+(StudioRubric?';border-color:var(--brand);color:var(--brand)':'')+'"><option value="">🏷 Всі рубрики</option>'+rubset.map(r=>'<option value="'+esc(r)+'"'+(StudioRubric===r?' selected':'')+'>🏷 '+esc(r)+'</option>').join('')+'</select>':'')
      // фільтр за форматом - лише коли форматів реально більше одного (не додаємо шум тим, хто робить тільки пости)
      +(fmtset.length>1?'<select id="stFmtSel" class="txt" style="width:auto;padding:6px 9px;display:inline-block;font-size:12.5px'+(StudioFormat?';border-color:var(--brand);color:var(--brand)':'')+'"><option value="">🎨 Всі формати</option>'+fmtset.map(k=>'<option value="'+k+'"'+(StudioFormat===k?' selected':'')+'>'+FMT_META[k][0]+' '+esc(FMT_META[k][1])+'</option>').join('')+'</select>':'')
      +(orgset.length>1?'<select id="stOrgSel" class="txt" style="width:auto;padding:6px 9px;display:inline-block;font-size:12.5px'+(StudioOrigin?';border-color:var(--brand);color:var(--brand)':'')+'"><option value="">📦 Всі джерела</option>'+orgset.map(o=>'<option value="'+esc(o)+'"'+(StudioOrigin===o?' selected':'')+'>'+(ORIGIN_LABEL[o]||esc(o))+'</option>').join('')+'</select>':'');
    const rs=$('stRubSel'); if(rs) rs.onchange=(e)=>{ StudioRubric=e.target.value; renderStudio(); };
    const fs=$('stFmtSel'); if(fs) fs.onchange=(e)=>{ StudioFormat=e.target.value; renderStudio(); };
    const os=$('stOrgSel'); if(os) os.onchange=(e)=>{ StudioOrigin=e.target.value; renderStudio(); };
  }
  let show=act; if(StudioFilter==='review') show=act.filter(p=>p.review!=='approved'); if(StudioFilter==='approved') show=act.filter(p=>p.review==='approved');
  if(StudioFilter==='published') show=all.filter(isSent);
  if(StudioFilter==='pending') show=act.filter(p=>p.review==='pending');
  if(StudioRubric) show=show.filter(p=>p.rubric===StudioRubric);
  if(StudioFormat) show=show.filter(p=>(p.format||'post')===StudioFormat);
  if(StudioOrigin) show=show.filter(p=>p.source_origin===StudioOrigin);
  renderBulkBar();
  if(!show.length){ grid.innerHTML='<div class="empty" style="grid-column:1/-1">Поки порожньо. Додай джерело у «Джерела» і натисни «Згенерувати».</div>'; return; }
  grid.innerHTML=show.map(p=>{ const isPub=!!(p.sent&&p.sent.length);
    const sp=isPub?['✈️ Опубліковано','sp-ok']:statusPill(p.review); const ap=p.review==='approved'; const sel=SelPosts.has(p.id);
    // шапка: опублікований пост показує мережі, КУДИ реально поїхав (✓); інші - обрані канали
    const dots=isPub?sentDots(p.sent,p.links):chanDots(p.channels);
    const im=INTENT_META[p.intent];
    // формат показуємо бейджем лише коли він НЕ звичайний пост (інакше бейдж на кожній картці = шум)
    const fm=FMT_META[p.format]; const fmTag=(p.format&&p.format!=='post'&&fm)?'<span class="ptag" style="color:var(--brand);border-color:var(--brand)" title="Формат: '+fm[2]+'">'+fm[0]+' '+fm[1].toLowerCase()+'</span>':'';
    // 💬 перший коментар: є / уже під постом / не вийшов (тоді клік веде в пост - там причина й «Надіслати»)
    const fcSet=!!(p.first_comment&&p.first_comment.trim())||FC_NETS.some(k=>p.channels&&p.channels[k]&&typeof p.channels[k].first_comment==='string'&&p.channels[k].first_comment.trim());
    const fcTag=(p.comment&&p.comment.failed)?'<span class="ptag" data-a="composer" style="cursor:pointer;color:var(--danger);border-color:var(--danger)" title="Перший коментар не вийшов - відкрий пост: там причина і «Надіслати коментар»">💬 ⚠</span>'
      :(fcSet||(p.comment&&p.comment.sent))?'<span class="ptag" title="'+((p.comment&&p.comment.sent)?'Перший коментар уже під постом':'Є перший коментар - піде одразу після публікації')+'">💬'+((p.comment&&p.comment.sent)?' ✓':'')+'</span>':'';
    // ♻️ вічнозелена черга: оригінал у черзі / сам пост - повтор хіта
    const egTag=p.repeat_of?'<span class="ptag" title="Повтор хіта з вічнозеленої черги: той самий пост зі свіжим першим рядком">♻️ повтор</span>'
      :p.evergreen==='active'?'<span class="ptag" title="У вічнозеленій черзі: повертатиметься через кілька тижнів зі свіжим першим рядком">♻️ у черзі</span>':'';
    // 👥 автор поста (коли це не я) і коментар «доопрацювати» - видно команді прямо на картці
    const whoTag=(p.created_by_email&&!p.mine)?'<span class="ptag" title="Написав(ла) '+esc(p.created_by_email)+'">✍ '+esc(whoShort(p.created_by_email))+'</span>':'';
    const noteTag=(p.review==='needs_work'&&p.review_note)?'<span class="ptag" style="color:var(--amber);border-color:var(--amber)" title="Коментар: '+esc(p.review_note)+'">↩ '+esc(String(p.review_note).slice(0,40))+(String(p.review_note).length>40?'…':'')+'</span>':'';
    const tags=whoTag+noteTag+egTag+fmTag+fcTag+(im?'<span class="ptag" title="Намір поста: '+im[2]+'">'+im[0]+' '+im[1]+'</span>':'')+(p.rubric?'<span class="ptag">🏷 '+esc(p.rubric)+'</span>':'')+(p.source_origin&&p.source_origin!=='manual'?'<span class="ptag">'+(ORIGIN_LABEL[p.source_origin]||esc(p.source_origin))+'</span>':'');
    // 🛡 бейджі автоперевірок (settings_block.qa_gates) - показуються ЛИШЕ якщо перевірка знайшла слабке місце
    const qa=p.qa||{}; const qaBad=[];
    if(qa.director&&qa.director!=='yes') qaBad.push(['qad','🎯 '+(qa.director==='no'?'Директор: не веде до цілі':'Директор: частково веде до цілі')]);
    if(qa.aiaudit>0) qaBad.push(['qaa','🔍 AI-сліди: '+qa.aiaudit]);
    if(qa.storytelling!=null&&qa.storytelling<7) qaBad.push(['qas','📖 Сторителлінг: '+qa.storytelling+'/10']);
    const qaHtml=qaBad.length?'<div style="display:flex;gap:5px;flex-wrap:wrap;padding:0 14px 4px">'+qaBad.map(b=>'<span class="ptag qabadge" data-qa="'+b[0]+'" style="cursor:pointer;color:var(--amber);border-color:var(--amber)">'+b[1]+'</span>').join('')+'</div>':'';
    return '<div class="pcard'+(ap?' appr':'')+(sel?' selc':'')+'" data-post="'+p.id+'">'
      +'<div class="pcard-h">'+(canDo('publish')?'<input type="checkbox" class="psel" '+(sel?'checked':'')+' title="Обрати для масових дій">':'')+dots+'<span class="statuspill '+sp[1]+'" style="margin-left:auto">'+sp[0]+'</span></div>'
      +(p.media_filename?(p.media_kind==='video'
        // 🎬 відео-пост: кадр із ролика + тривалість; клік - у композер (текст на відео не накладається)
        ?'<div class="pcard-img" data-a="composer" style="cursor:pointer" title="Відео-пост: відкрити в композері"><img loading="lazy" src="/thumb/'+esc(p.media_filename)+'" onerror="this.style.opacity=.25"><span class="pcard-cnt" title="Відео">▶ '+(fmtDur(p.media_duration)||'відео')+'</span></div>'
        :'<div class="pcard-img" data-a="image" style="cursor:pointer" title="Редагувати зображення"><img loading="lazy" src="/thumb/'+esc(p.media_filename)+'" onerror="this.onerror=null;this.src=\'/media/'+esc(p.media_filename)+'\'">'+(p.media_count>1?'<span class="pcard-cnt" title="Карусель: '+p.media_count+' кадрів">🖼 '+p.media_count+'</span>':'')+'</div>'):'')
      +'<div class="pcard-text pcontent" contenteditable="'+(canDo('draft')&&(canDo('publish')||(!isPub&&p.review!=='approved'))?'true':'false')+'">'+esc(p.content)+'</div>'
      +(tags?'<div style="display:flex;gap:5px;flex-wrap:wrap;padding:0 14px 4px">'+tags+'</div>':'')
      +qaHtml
      +'<div class="pcard-f"><span class="chars">'+(p.content||'').replace(/\n/g,'').length+' симв.</span><span style="flex:1"></span>'
        +(PRO&&p.reel_video?'<button class="icon" data-a="reelplay" data-rv="'+esc(p.reel_video)+'" title="▶ Дивитися зібраний рілс">▶️</button>':'')
        // 👥 видалити: редактор і вище - будь-яку чернетку, автор - лише свою; затвердити - редактор і вище,
        // автор натомість «📨 На затвердження»; «Перегляд» - лише відкрити пост
        +(!isPub&&(canDo('publish')||(canDo('draft')&&p.mine&&p.review!=='approved'))?'<button class="icon" data-a="del" title="Видалити пост" style="color:var(--danger)">🗑</button>':'')
        +(canDo('publish')||(canDo('draft')&&!isPub&&p.review!=='approved')?'<button class="icon" data-a="menu" title="Ще: AI-інструменти й дії">⋯</button>':'')
        +'<button class="ghost" data-a="composer" title="'+(canDo('draft')?'Редагувати, запланувати чи опублікувати':'Відкрити пост')+'" style="padding:7px 12px;font-size:12.5px;font-weight:700">'+(canDo('draft')?'✍ Редагувати':'👁 Відкрити')+'</button>'
        +(canDo('publish')?'<button class="approve'+(ap?' on':'')+'" data-a="approve"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"></path></svg>'+(ap?'Затверджено':'Затвердити')+'</button>'
          :(canDo('draft')&&!isPub&&!ap?'<button class="ghost" data-a="submit" title="Надіслати редактору чи власнику на затвердження" style="padding:7px 12px;font-size:12.5px;font-weight:700"'+(p.review==='pending'?' disabled':'')+'>'+(p.review==='pending'?'⏳ На затвердженні':'📨 На затвердження')+'</button>':''))
      +'</div></div>';
  }).join('');
  grid.querySelectorAll('.pcard').forEach(card=>{ const id=card.dataset.post; const cont=card.querySelector('.pcontent');
    // innerText, а не textContent: Enter у редагованому тексті Chrome робить <div>/<br>, і textContent
    // зливав рядки («Перший рядок⏎НОВИЙ» зберігалось як «Перший рядокНОВИЙ»)
    cont.addEventListener('blur',()=>saveContent(id,cont.innerText));
    const cb=card.querySelector('.psel'); if(cb) cb.onchange=()=>{ cb.checked?SelPosts.add(id):SelPosts.delete(id); card.classList.toggle('selc',cb.checked); renderBulkBar(); };
    card.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{ const a=b.dataset.a; if(a==='composer'){ openComposer(id); return; } if(a==='image'){ const pp=Finals.find(x=>x.id===id); if(canDo('publish')||(canDo('draft')&&pp&&!(pp.sent||[]).length&&pp.review!=='approved')) openImageEditor(id); else openComposer(id); return; } if(a==='atomize'){ openAtomize(id); return; } if(a==='director'){ directorCheck(id); return; } if(a==='develop'){ developPost(id); return; } if(a==='magnet'){ postMagnet(id); return; } if(a==='reelvideo'){ reelVideoRun(id); return; } if(a==='reelplay'){ openVideoModal(b.dataset.rv); return; } if(a==='reelpub'){ openReelPublish(id); return; }
      if(a==='menu'){ const p=Finals.find(x=>x.id===id); if(p) openCardMenu(p,b,card); return; }
      if(a==='del'){ deletePost(id); return; }
      if(a==='submit'){ submitPost(id,b); return; }
      postAction(card,id,a); });
    card.querySelectorAll('.qabadge').forEach(b=>b.onclick=()=>{ const qa=b.dataset.qa; if(!canDo('draft')){ openComposer(id); return; } if(qa==='qad') directorCheck(id); else if(qa==='qas') storytellingCheck(id); else openComposer(id); });
  });
}
// 📨 автор надсилає пост на затвердження: редактори й власник отримають повідомлення в бот (або лист)
async function submitPost(id,btn){
  if(btn) btn.disabled=true;
  try{ await api('/posts/'+id+'/submit',{method:'POST'}); flash('📨 Надіслано на затвердження - редактор чи власник отримає повідомлення'); await loadStudioPosts(); }
  catch(e){ flash('⚠ '+e.message); if(btn) btn.disabled=false; }
}
// панель масових дій (зʼявляється коли є обрані пости)
function renderBulkBar(){
  let bar=$('bulkBar');
  if(!SelPosts.size){ if(bar) bar.remove(); return; }
  if(!bar){ bar=document.createElement('div'); bar.id='bulkBar';
    bar.style.cssText='position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:55;background:var(--surface);border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.18);padding:10px 14px;display:flex;gap:10px;align-items:center';
    document.body.appendChild(bar); }
  bar.innerHTML='<b style="font-size:13px">Обрано: '+SelPosts.size+'</b>'
    +'<button class="primary" id="bulkApprove" style="padding:7px 12px">✓ Затвердити всі</button>'
    +'<button class="ghost" id="bulkDelete" style="padding:7px 12px;color:var(--danger)">🗑 Видалити</button>'
    +'<button class="icon" id="bulkClear" title="Зняти вибір">✕</button>';
  $('bulkApprove').onclick=()=>bulkReview('approved');
  $('bulkDelete').onclick=bulkDelete;
  $('bulkClear').onclick=()=>{ SelPosts.clear(); renderStudio(); };
}
// масове видалення: опублікованим сервер відмовляє (409) - вони пропускаються з поясненням
async function bulkDelete(){
  const ids=[...SelPosts]; if(!ids.length) return;
  if(!confirm('Видалити '+ids.length+' постів назавжди? Опубліковані пропущу - вони лишаються як історія.')) return;
  aiBusy('🗑 Видаляю '+ids.length+' постів…');
  let ok=0, skipped=0;
  for(const id of ids){ try{ await api('/posts/'+id,{method:'DELETE'}); ok++; }catch(e){ skipped++; } }
  SelPosts.clear(); await loadStudioPosts(); aiDone();
  flash('Видалено: '+ok+(skipped?(' · пропущено опублікованих: '+skipped):''));
}
async function bulkReview(status){
  const ids=[...SelPosts]; if(!ids.length) return;
  aiBusy((status==='approved'?'✓ Затверджую':'🗄 Архівую')+' '+ids.length+' постів…');
  try{
    const res=await Promise.allSettled(ids.map(id=>api('/posts/'+id+'/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({status})})));
    const ok=res.filter(r=>r.status==='fulfilled').length;
    SelPosts.clear(); await loadStudioPosts(); try{loadGuide(true);}catch(e){} flash('Готово: '+ok+'/'+ids.length);
  }finally{ aiDone(); }
}
// редактор зображення поста = той самий двокроковий фото-інструмент, що і в композері
async function openImageEditor(postId, onDone){
  openPhotoTool(postId, '', (fn)=>{ if(onDone)onDone(fn); try{loadStudioPosts();}catch(e){} });
}
// 🎬 Стиль відео бренду (Бренд → Візуал): субтитри, колір, гачок, фінальна картка, паузи. Типові значення для
// кожного монтажу - кабінет, бот і Claude беруть їх, якщо в самому монтажі не сказано інакше.
let MvSubs=null;
async function loadMontageStyle(){
  const box=$('mvPanel'); if(!box) return;
  let caps=null; try{ caps=await api('/montage/caps'); }catch(e){ return; }
  const st=caps.style||{}; MvSubs=caps.subStyles||[];
  $('mvSub').innerHTML=MvSubs.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.label)+'</option>').join('');
  $('mvSub').value=st.subtitle||'classic'; $('mvPos').value=st.position||'low';
  $('mvColor').value=st.color||'#FFD23F'; $('mvColorHex').value=st.color||'#FFD23F';
  $('mvHook').checked=st.hook!==false; $('mvCut').checked=st.cut!==false; $('mvEnd').checked=st.end!==false;
  $('mvEndText').value=st.endText||'';
  let tm=null;
  const save=()=>{ clearTimeout(tm); tm=setTimeout(async()=>{
    try{ const r=await api('/montage/style',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({subtitle:$('mvSub').value,position:$('mvPos').value,color:$('mvColorHex').value,hook:$('mvHook').checked,cut:$('mvCut').checked,end:$('mvEnd').checked,endText:$('mvEndText').value,speech:$('mvSpeech').value,langs:st.langs||{}})});
      if(r&&r.color){ $('mvColor').value=r.color; $('mvColorHex').value=r.color; } if(r&&r.langs) st.langs=r.langs; mvPreview(r&&r.endPreview||null); flashSaved(); }catch(e){ flash('⚠ '+e.message); } },400); };
  // 🌐 мови: якою говориш (типово - мова бренду) і мова субтитрів кожної мережі (типово - як говориш)
  const langs=caps.subLangs||[], bl=caps.brandLang||'uk', lname=(id)=>{ const x=langs.find(l=>l.id===id); return x?x.label:id; };
  $('mvSpeech').innerHTML='<option value="">як мова бренду ('+esc(lname(bl))+')</option>'+langs.map(l=>'<option value="'+l.id+'">'+esc(l.flag+' '+l.label)+'</option>').join('');
  $('mvSpeech').value=st.speech||'';
  const NETUA={instagram:'Instagram',facebook:'Facebook',telegram:'Telegram',whatsapp:'WhatsApp',threads:'Threads',linkedin:'LinkedIn',youtube:'YouTube',tiktok:'TikTok'};
  const sp=()=>$('mvSpeech').value||bl;
  const mvLangHint=()=>{ const ex=[...new Set(Object.values(st.langs||{}).filter(x=>x&&x!==sp()))];
    $('mvLangHint').textContent=ex.length>3?'⚠ Більше 3 додаткових мов на ролик не робимо - зайві мережі отримають оригінал.'
      :ex.length?'Кожен монтаж зробить ще '+ex.length+' '+(ex.length===1?'версію':'версії')+' ('+ex.map(lname).join(', ')+') з перекладеними субтитрами - той самий час кожної фрази, гачок і мітки «до/після» теж. У мережу піде версія її мови.'
      :'Інша мова для мережі - монтаж зробить ще одну версію ролика з перекладеними субтитрами (той самий час кожної фрази; гачок і мітки «до/після» - теж), і в мережу піде саме вона. До 3 додаткових мов.'; };
  const netRows=()=>{ $('mvNetLangs').innerHTML=(caps.subNets||[]).map(n=>'<label class="mvNL"><span>'+esc(NETUA[n]||n)+'</span><select data-mvl="'+n+'"><option value="">як говориш ('+esc(lname(sp()))+')</option>'
      +langs.filter(l=>l.id!==sp()).map(l=>'<option value="'+l.id+'">'+esc(l.flag+' '+l.label)+'</option>').join('')+'</select></label>').join('');
    $('mvNetLangs').querySelectorAll('[data-mvl]').forEach(s=>{ const v=(st.langs||{})[s.dataset.mvl]||''; s.value=v===sp()?'':v; s.onchange=()=>{ st.langs=Object.assign({},st.langs||{}); if(s.value) st.langs[s.dataset.mvl]=s.value; else delete st.langs[s.dataset.mvl]; mvLangHint(); save(); }; }); };
  netRows(); mvLangHint();
  mvPreview(caps.endPreview||null);
  $('mvSpeech').onchange=()=>{ netRows(); mvLangHint(); save(); };
  ['mvSub','mvPos','mvHook','mvCut','mvEnd'].forEach(id=>{ $(id).onchange=()=>{ mvPreview(); save(); }; });
  $('mvColor').oninput=()=>{ $('mvColorHex').value=$('mvColor').value.toUpperCase(); mvPreview(); save(); };
  $('mvColorHex').oninput=()=>{ const v=$('mvColorHex').value.trim(); if(/^#?[0-9a-f]{6}$/i.test(v)){ $('mvColor').value=(v[0]==='#'?v:'#'+v); mvPreview(); save(); } };
  $('mvEndText').oninput=save;
}
// Прев'ю «на телефоні»: плашка гачка кольором бренду, субтитри в обраному стилі, текст фінальної картки
function mvPreview(endP){
  const c=$('mvColorHex')?$('mvColorHex').value:'#FFD23F', sub=$('mvSub')?$('mvSub').value:'classic';
  const hex=/^#?[0-9a-f]{6}$/i.test(c)?(c[0]==='#'?c:'#'+c):'#FFD23F';
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4));
  const lum=0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];
  const hk=$('mvPrevHook'), sb=$('mvPrevSub');
  if(hk){ hk.style.display=$('mvHook')&&$('mvHook').checked?'':'none'; hk.style.background=hex; hk.style.color=(lum+0.05)/0.05>=1.05/(lum+0.05)?'#101014':'#fff'; }
  if(sb){ sb.className='mvSubs '+(sub==='classic'||sub==='brand'?'':sub)+($('mvPos')&&$('mvPos').value==='middle'&&sub!=='big'?' mid':'');
    // слово, що звучить: класичні - жовте, мінімальні - без підсвічування, решта - кольором бренду
    const b=sb.querySelector('b'); if(b) b.style.color=sub==='classic'?'#FFD23F':sub==='minimal'?'#fff':hex; }
  const h=$('mvSubHint'); if(h&&MvSubs){ const x=MvSubs.find(y=>y.id===sub); h.textContent=x?x.hint:''; }
  const eh=$('mvEndHint');
  if(eh&&endP!==undefined) eh.innerHTML=!$('mvEnd').checked?'Фінальної картки не буде.':endP?'Зараз на картці: «'+esc([endP.title,endP.sub].filter(Boolean).join(' · '))+'»'+($('mvEndText').value.trim()?'':' - з назви кабінету й ніка в Instagram/Threads'):'Нема що показати: напиши свій текст вище (назва кабінету - пошта, а ніка в Instagram чи Threads ще нема).';
}
async function loadImageProvider(){ const sel=$('imgProv'); if(!sel) return; try{ const c=await api('/integrations/images'); const A=c.available||{}; const opts=[['cloudflare','Cloudflare FLUX.2 - безкоштовно ~100/день',A.cloudflare],['openai','OpenAI gpt-image-1',A.openai],['fal','FLUX schnell (fal.ai)',A.fal],['gemini','Nano Banana (Gemini)',A.gemini]]; sel.innerHTML=opts.map(o=>'<option value="'+o[0]+'"'+(c.provider===o[0]?' selected':'')+(o[2]?'':' disabled')+'>'+o[1]+(o[2]?'':' - нема ключа')+'</option>').join(''); sel.onchange=async()=>{ try{ await api('/integrations/images',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:sel.value})}); flashSaved(); }catch(e){ flash('⚠ '+e.message); } }; }catch(e){} }
// 🎙 Кому віддати перевагу в розшифровці голосових. «Авто» = Deepgram, якщо ключ є, інакше Whisper.
// Провайдер без ключа лишається видимим, але заблокованим - інакше незрозуміло, чому вибору немає.
async function loadSttProvider(){
  const sel=$('sttProv'); if(!sel) return;
  try{
    const c=await api('/integrations/stt'); const A=c.available||{};
    const best=A.deepgram?'Deepgram':(A.whisper?'Whisper':'нема ключів');
    const opts=[['auto','Авто ('+best+' першим)',true],['deepgram','Deepgram',A.deepgram],['whisper','Whisper (OpenAI)',A.whisper]];
    sel.innerHTML=opts.map(o=>'<option value="'+o[0]+'"'+(c.provider===o[0]?' selected':'')+(o[2]?'':' disabled')+'>'+o[1]+(o[2]?'':' - нема ключа')+'</option>').join('');
    sel.onchange=async()=>{ try{ await api('/integrations/stt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:sel.value})}); flashSaved(); }catch(e){ flash('⚠ '+e.message); } };
  }catch(e){}
}
let InboxSel=null;
function renderInbox(){
  const list=$('inboxList'), det=$('inboxDetail'); if(!list||!det) return;
  const posts=Finals;
  if(!posts.length){ list.innerHTML='<div class="empty">Порожньо.</div>'; det.innerHTML='<div class="empty" style="margin:auto">Згенеруй пости.</div>'; return; }
  if(!InboxSel||!posts.some(p=>p.id===InboxSel)) InboxSel=posts[0].id;
  list.innerHTML=posts.map(p=>{ const on=p.id===InboxSel; const sp=statusPill(p.review);
    return '<div class="inrow'+(on?' on':'')+'" data-id="'+p.id+'"><div>'+chanDots(p.channels)+'</div><div class="inrow-t">'+esc((p.content||'').split('\n')[0].slice(0,90))+'</div><div class="statuspill '+sp[1]+'" style="margin-top:6px;display:inline-block">'+sp[0]+'</div></div>';
  }).join('');
  list.querySelectorAll('[data-id]').forEach(r=>r.onclick=()=>{ InboxSel=r.dataset.id; renderInbox(); });
  const p=posts.find(x=>x.id===InboxSel); const sp=statusPill(p.review); const ap=p.review==='approved';
  det.innerHTML='<div class="indet-h">'+chanDots(p.channels)+'<span class="statuspill '+sp[1]+'" style="margin-left:auto">'+sp[0]+'</span></div>'
    +'<div class="indet-text pcontent" contenteditable="true">'+esc(p.content)+'</div>'
    +'<div class="indet-f"><span class="chars">'+(p.content||'').replace(/\n/g,'').length+' символів</span><button data-a="regen">↻ Переробити</button><button class="primary" data-a="composer">📣 Опублікувати</button><button class="approve'+(ap?' on':'')+'" data-a="approve">✓ '+(ap?'Затверджено':'Затвердити')+'</button></div>';
  const cont=det.querySelector('.pcontent'); cont.addEventListener('blur',()=>saveContent(p.id,cont.innerText));
  det.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{ const a=b.dataset.a; if(a==='composer'){ openComposer(p.id); return; } postAction(det,p.id,a); });
}
const STEPNAMES={1:'Витяг ідей',3:'Чорнові пости',4:'Tone of Voice',5:'Формат під канали',6:'Де-AI',7:'Контент-план'};
function renderStudioSteps(byKey){
  const o=$('studioSteps'); if(!o) return;
  o.innerHTML=ORDER.map((n,i)=>{ const s=byKey[STEP[n]]; const done=s&&s.status==='fresh'; const run=s&&s.status==='running';
    return '<div class="hstep"><span class="hdot'+(done?' done':'')+(run?' run':'')+'">'+(i+1)+'</span><div class="hstep-t">'+STEPNAMES[n]+'</div><button class="icon" data-rerun="'+n+'" title="Перезапустити">↻</button></div>';
  }).join('');
  o.querySelectorAll('[data-rerun]').forEach(b=>b.onclick=()=>run(+b.dataset.rerun));
}
function renderSourceCard(src){
  const o=$('srcCard'); if(!o) return;
  if(!src){ o.innerHTML='<div class="empty">Немає активного джерела. Додай у «Джерела».</div>'; return; }
  o.innerHTML='<div style="font-weight:600;font-size:14px;margin-bottom:5px">'+esc(src.title||'(вставлений текст)')+'</div>'
    +'<div style="font-size:13px;color:var(--muted);line-height:1.55;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">'+esc(src.snippet||'')+'…</div>'
    +'<div style="margin-top:9px;font-size:12px;color:var(--faint)">'+(src.len||0)+' симв.</div>'
    +'<button id="srcChange" style="width:100%;margin-top:11px">Змінити джерело</button>';
  o.querySelector('#srcChange').onclick=()=>go('sources');
}
function renderCountChips(){ const o=$('countChips'); if(!o) return; const cur=+($('ideaCount').value)||6;
  o.innerHTML=[3,6,9,12].map(n=>'<div class="cchip'+(n===cur?' on':'')+'" data-n="'+n+'">'+n+'</div>').join('');
  o.querySelectorAll('[data-n]').forEach(c=>c.onclick=()=>{ $('ideaCount').value=c.dataset.n; renderCountChips(); });
}
// видалення поста (замінило архів): опублікованим сервер відмовить - вони історія й аналітика
async function deletePost(id, after){ if(!confirm('Видалити пост назавжди? Це не архів - повернути буде неможливо.')) return;
  try{ await api('/posts/'+id,{method:'DELETE'}); flash('Пост видалено'); if(after)after(); await loadStudioPosts(); try{await loadPublish();}catch(e){} }
  catch(e){ alert('⚠ '+e.message); } }
// ⋯-меню картки: 4 часті дії одразу, решта AI-інструментів - за «🧰 Більше інструментів»; на мобільному - шторка знизу
function openCardMenu(p, btn, card){
  document.querySelectorAll('.cardmenu,.cardmenu-bg').forEach(x=>x.remove());
  const id=p.id, isReelScript=String(p.content||'').startsWith('🎬');
  // часті дії - одразу видимі
  const freq=[
    ['↻','Переробити…','вкажи, що саме змінити - голос збережеться',()=>postAction(card,id,'regen')],
    ['🎨','Зображення до поста','згенерувати чи замінити фото',()=>openImageEditor(id)],
    ['🔥','5 кутів продовження','ідеї-продовження теми → Банк ідей',()=>developPost(id)],
    ['⧉','Копіювати текст','',()=>postAction(card,id,'copy')],
  ];
  // ♻️ опублікований оригінал (не повтор, не сторіс) - у вічнозелену чергу чи з неї
  if((p.sent||[]).length&&!p.repeat_of&&p.format!=='story'&&canDo('publish')){
    if(p.evergreen==='active') freq.push(['♻️','Прибрати з вічнозеленої черги','більше не повертатиметься',()=>evergreenToggle(id,false)]);
    else freq.push(['♻️','Повертати цей пост','вічнозелена черга: через кілька тижнів - знову, зі свіжим першим рядком',()=>evergreenToggle(id,true)]);
  }
  // розширені - у складеному блоці
  const G=[];
  G.push(['Покращити',[['🎯','Перевірка Директора','чи веде пост до твоєї цілі',()=>directorCheck(id)],['📖','Сторителлінг','12 прийомів - чи чіпляє і тримає до кінця',()=>storytellingCheck(id)]]]);
  const dev=[['🧲','Лід-магніт під тему','що віддати аудиторії за контакт',()=>postMagnet(id)]];
  if((p.sent||[]).includes('threads')&&canDo('publish')){
    dev.push(['🔁','Повторити хіт (через 48 год)','дубль зі свіжим гачком - покажеться іншій аудиторії',()=>repeatHit(id)]);
    dev.push(['🧵','Розгорнути в гілку','тейк → повний пост, поїде гілкою в Threads',()=>expandToThread(id)]);
  }
  if(PRO) dev.push(['🧩','Розтиражувати під канали','варіанти під кожну мережу (COPE)',()=>openAtomize(id)]);
  G.push(['Розвинути',dev]);
  if(PRO&&(isReelScript||p.reel_video)){ const reel=[];
    if(isReelScript) reel.push(['🎞','Зібрати відео','озвучка + кліпи + монтаж, 1-3 хв',()=>reelVideoRun(id)]);
    if(p.reel_video){ reel.push(['▶️','Дивитися рілс','',()=>openVideoModal(p.reel_video)]); if(canDo('publish')) reel.push(['📤','Опублікувати рілс','Instagram / Facebook / YouTube / TikTok',()=>openReelPublish(id)]); }
    G.push(['Рілс',reel]); }
  const item=(it,attrs)=>'<button class="cm-i" '+attrs+'><span style="width:22px;text-align:center">'+it[0]+'</span><span style="flex:1"><span style="display:block">'+it[1]+'</span>'+(it[2]?'<span style="display:block;font-size:11px;color:var(--faint)">'+it[2]+'</span>':'')+'</span></button>';
  const bg=document.createElement('div'); bg.className='cardmenu-bg';
  const m=document.createElement('div'); m.className='cardmenu';
  m.innerHTML=freq.map((it,i)=>item(it,'data-f="'+i+'"')).join('')
    +'<button class="cm-i" id="cmMore"><span style="width:22px;text-align:center">🧰</span><span style="flex:1">Більше інструментів</span><span id="cmMoreArr" style="color:var(--faint)">▸</span></button>'
    +'<div id="cmAdv" style="display:none">'+G.map(g=>'<div class="cm-h">'+g[0]+'</div>'+g[1].map((it,i)=>item(it,'data-g="'+esc(g[0])+'" data-i="'+i+'"')).join('')).join('')+'</div>';
  document.body.appendChild(bg); document.body.appendChild(m);
  // позиція: під кнопкою на десктопі (мобільний перекриє CSS-шторкою)
  const place=()=>{
    const r=btn.getBoundingClientRect();
    m.style.top=Math.min(window.innerHeight-Math.min(m.offsetHeight,window.innerHeight*0.7)-12, r.bottom+6)+'px';
    m.style.left=Math.max(10, Math.min(window.innerWidth-m.offsetWidth-10, r.right-m.offsetWidth))+'px';
  };
  place();
  const close=()=>{ m.remove(); bg.remove(); };
  bg.onclick=close;
  const adv=m.querySelector('#cmAdv');
  m.querySelector('#cmMore').onclick=()=>{ const on=adv.style.display==='none'; adv.style.display=on?'':'none'; m.querySelector('#cmMoreArr').textContent=on?'▾':'▸'; place(); };
  m.querySelectorAll('.cm-i[data-f]').forEach(b=>b.onclick=()=>{ close(); freq[+b.dataset.f][3](); });
  m.querySelectorAll('.cm-i[data-g]').forEach(b=>b.onclick=()=>{ const g=G.find(x=>x[0]===b.dataset.g); close(); if(g) g[1][+b.dataset.i][3](); });
}
async function evergreenToggle(id,on){
  try{
    if(on){ const r=await api('/evergreen/'+id,{method:'POST'}); flash(r.state==='already'?'♻️ Пост уже у вічнозеленій черзі':'♻️ У вічнозеленій черзі - налаштування в Публікація → План і ритм → ♻️ Вічнозелене'); }
    else { await api('/evergreen/'+id,{method:'DELETE'}); flash('Прибрано з вічнозеленої черги'); }
    await loadStudioPosts();
  }catch(e){ flash('⚠ '+e.message); } }
// 🔁 «тест → масштаб»: повтор хіта зі свіжим гачком через 48 год (тільки Threads)
async function repeatHit(id){ if(!confirm('🔁 Створити копію зі свіжим гачком і запланувати в Threads через 48 годин?\n\nПрактика: вдалий пост через 2 доби показується вже іншій аудиторії.')) return;
  aiBusy('🔁 Переписую гачок і планую повтор…');
  try{ const r=await api('/posts/'+id+'/repeat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hours:48})});
    flash('🔁 Повтор заплановано на '+new Date(r.scheduledAt).toLocaleString('uk')); try{ await loadStudioPosts(); }catch(_){ } }
  catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } }
// 🧵 тейк-хіт → повний пост-чернетка з увімкненою гілкою (відкривається в композері на рев'ю)
async function expandToThread(id){ aiBusy('🧵 Розгортаю тейк у повний пост під гілку…');
  try{ const r=await api('/posts/'+id+'/expand-thread',{method:'POST'}); try{ await loadStudioPosts(); }catch(_){ } openComposer(r.id); }
  catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } }
async function postAction(card,id,a){
  const cont=card.querySelector('.pcontent');
  if(a==='copy'){ navigator.clipboard.writeText(cont?cont.textContent:''); flash('Скопійовано'); return; }
  if(a==='regen'){ openRegenModal(id, cont); return; }
  const map={approve:'approved',needs:'needs_work',archive:'archived'};
  if(map[a]){ try{ await api('/posts/'+id+'/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:map[a]})}); await loadStudioPosts(); flashSaved(); }catch(e){ flash('⚠ '+e.message); } }
}
// ---------- Переробити пост: з полем «що саме змінити» (правка поверх повного контексту) ----------
function openRegenModal(postId, cont){
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='70';
  ov.innerHTML='<div class="modal-card" style="max-width:480px;padding:20px">'
    +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:16px">↻ Переробити пост</b><button class="icon" id="rgX" style="margin-left:auto">✕</button></div>'
    +'<div class="hint">Напиши, що саме змінити (або залиш порожнім - перепишемо іншими словами). Голос бренду і стратегія зберігаються.</div>'
    +'<textarea class="txt" id="rgInstr" rows="3" style="margin-top:8px" placeholder="Напр.: зроби коротшим і без смайлів; додай приклад із практики; зроби гачок різкішим…"></textarea>'
    +'<div class="btnrow" style="margin-top:12px"><button class="primary" id="rgGo">↻ Переробити</button></div></div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#rgX').onclick=close;
  const ta=ov.querySelector('#rgInstr'); ta.focus();
  ov.querySelector('#rgGo').onclick=async()=>{
    const instruction=ta.value.trim(); close();
    if(cont) cont.innerHTML='<span class="spin"></span> перегенерація…';
    aiBusy('↻ Переробляю пост'+(instruction?' за твоєю правкою':'')+'…');
    try{ await regenPost(postId,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(instruction?{instruction}:{})}); await loadStudioPosts(); flashSaved(); rememberVoiceRule(instruction); }
    catch(e){ flash('⚠ '+e.message); await loadStudioPosts(); }
    finally{ aiDone(); }
  };
}
// «Коваль» (самонавчання голосу): правка юзера може стати постійним правилом tone_of_voice
function rememberVoiceRule(instruction){
  const t=String(instruction||'').trim();
  if(!t || t.length<8 || !canDo('manage')) return; // разові дрібниці не пропонуємо; правило бренду - лише «Повний доступ»
  setTimeout(()=>{ if(confirm('Запамʼятати цю правку як ПОСТІЙНЕ правило голосу бренду?\n\n«'+t+'»\n\nAI застосовуватиме її до всіх наступних постів.'))
    api('/voice-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rule:t})}).then(()=>flash('Правило голосу збережено ✓')).catch(e=>flash('⚠ '+e.message)); }, 300);
}
// ---------- Атомізація: 1 пост → варіанти під усі канали (v2) ----------
async function openAtomize(postId){
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='70';
  ov.innerHTML='<div class="modal-card" style="max-width:760px;max-height:86vh;overflow:auto;padding:20px">'
    +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:16px">🧩 Розтиражувати пост</b><button class="icon" id="atX" style="margin-left:auto">✕</button></div>'
    +'<div class="hint">Витягаємо «атоми» з поста й робимо нативні варіанти для кожного каналу (свій гачок під кожен).</div>'
    +'<div class="btnrow" style="margin:10px 0;flex-wrap:wrap">'+['telegram','instagram','threads','facebook'].map(c=>'<label class="rchip"><input type="checkbox" class="atCh" value="'+c+'" checked> '+(CP_LABEL[c]||c)+'</label>').join('')+'</div>'
    +'<div class="btnrow"><button class="primary" id="atGen">🧩 Згенерувати</button><span id="atMsg" style="font-size:12px;color:var(--muted)"></span></div>'
    +'<div id="atView" class="out" style="margin-top:12px"></div>'
    +'</div>';
  document.body.appendChild(ov);
  const close=()=>ov.remove(); ov.querySelector('#atX').onclick=close; ov.onclick=e=>{ if(e.target===ov) close(); };
  ov.querySelector('#atGen').onclick=async()=>{ const m=ov.querySelector('#atMsg'); const chans=[...ov.querySelectorAll('.atCh:checked')].map(c=>c.value); m.style.color='var(--muted)'; m.textContent='атомізую…'; aiBusy('♻️ Розтиражовую пост під канали…');
    try{ const r=await api('/posts/'+postId+'/atomize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({channels:chans})});
      const mat=(r.matrix||[]); const v=ov.querySelector('#atView');
      v.innerHTML=(r.atoms&&r.atoms.length?'<div class="card" style="margin-bottom:10px"><b>Атоми ('+r.atoms.length+'):</b><div style="color:var(--muted);font-size:13px;margin-top:4px">'+r.atoms.map(esc).join(' · ')+'</div></div>':'')
        +(mat.length?'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="text-align:left;color:var(--muted)"><th style="padding:6px 8px">Канал</th><th>Формат</th><th>Гачок / Атом</th><th>CTA</th></tr></thead><tbody>'
          +mat.map(x=>'<tr style="border-top:1px solid var(--line)'+(x.best?';background:var(--surface2)':'')+'"><td style="padding:6px 8px">'+(x.best?'⭐ ':'')+esc(CP_LABEL[x.channel]||x.channel||'')+'</td><td>'+esc(x.format||'')+'</td><td><b>'+esc(x.hook||'')+'</b><div style="color:var(--muted)">'+esc(x.atom||'')+'</div></td><td>'+esc(x.cta||'')+'</td></tr>').join('')
          +'</tbody></table></div>':'<div class="empty">Порожньо.</div>');
      m.style.color='var(--brand)'; m.textContent='готово ✓'; }
    catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; }finally{ aiDone(); } };
}
// ---------- вибір фото ----------
function chooseMedia(){ return new Promise(async resolve=>{
  let media=[]; try{ media=await api('/media'); }catch(e){ flash('Не вдалося завантажити бібліотеку'); resolve(undefined); return; }
  const imgs=media.filter(m=>m.kind==='image');
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='96'; // понад фото-редактором (90) і композером (80)
  const grid=imgs.length?imgs.map(m=>'<img loading="lazy" src="/thumb/'+esc(m.filename)+'" title="'+esc(m.title||m.original_name||'')+'" data-id="'+m.id+'" data-fn="'+esc(m.filename)+'" onerror="this.style.opacity=.3" style="height:84px;border-radius:8px;cursor:pointer;background:var(--surface2)">').join(''):'<div class="empty">Бібліотека порожня - завантаж фото у «Джерела».</div>';
  ov.innerHTML='<div class="modal-card" style="max-width:620px;padding:20px"><b>Обери фото</b><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">'+grid+'</div><div class="btnrow"><button class="ghost" id="cmClose">Скасувати</button><button id="cmDetach">Без фото</button></div></div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov){ close(); resolve(undefined); } });
  ov.querySelector('#cmClose').onclick=()=>{ close(); resolve(undefined); };
  ov.querySelector('#cmDetach').onclick=()=>{ close(); resolve({id:null,filename:null}); };
  ov.querySelectorAll('img[data-id]').forEach(im=>im.onclick=()=>{ close(); resolve({id:im.dataset.id, filename:im.dataset.fn}); });
}); }
// 🖼 вибір кадрів каруселі: кілька фото з медіатеки (номер = порядок кліку) або одразу пачкою з
// компʼютера. Повертає id у медіатеці в потрібному порядку.
function pickSlides(room){ return new Promise(async resolve=>{
  let lib=[]; try{ lib=(await api('/media')).filter(m=>m.kind==='image'); }catch(e){ flash('Не вдалося завантажити медіатеку'); resolve(null); return; }
  const picked=[];
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='96';
  ov.innerHTML='<div class="modal-card" style="max-width:660px;padding:20px"><b>＋ Кадри каруселі</b> <span style="font-size:12px;color:var(--muted)">можна ще '+room+' · номер = порядок у каруселі</span>'
    +'<div style="margin:10px 0"><label class="dashbtn" style="cursor:pointer">⬆ Завантажити з компʼютера<input type="file" id="psFiles" accept="image/*" multiple style="display:none"></label> <span id="psMsg" style="font-size:12px;color:var(--muted)"></span></div>'
    +'<div id="psGrid" style="display:flex;flex-wrap:wrap;gap:8px;max-height:52vh;overflow:auto">'+(lib.length?lib.map(m=>'<div class="slide-pick" data-id="'+m.id+'" title="'+esc(m.title||m.original_name||'')+'"><img loading="lazy" src="/thumb/'+esc(m.filename)+'" onerror="this.style.opacity=.3"></div>').join(''):'<div class="empty">Медіатека порожня - завантаж фото кнопкою вище.</div>')+'</div>'
    +'<div class="btnrow"><button class="ghost" id="psClose">Скасувати</button><button class="primary" id="psOk" disabled>Додати</button></div></div>';
  document.body.appendChild(ov);
  const done=(v)=>{ ov.remove(); resolve(v); };
  const okB=ov.querySelector('#psOk');
  const paint=()=>{ ov.querySelectorAll('.slide-pick').forEach(el=>{ const i=picked.indexOf(el.dataset.id); el.classList.toggle('on',i>=0); const old=el.querySelector('b'); if(old) old.remove(); if(i>=0) el.insertAdjacentHTML('beforeend','<b>'+(i+1)+'</b>'); });
    okB.disabled=!picked.length; okB.textContent=picked.length?('Додати '+picked.length):'Додати'; };
  ov.querySelectorAll('.slide-pick').forEach(el=>el.onclick=()=>{ const id=el.dataset.id, i=picked.indexOf(id); if(i>=0) picked.splice(i,1); else if(picked.length<room) picked.push(id); else flash('у каруселі до 10 кадрів'); paint(); });
  ov.addEventListener('click',e=>{ if(e.target===ov) done(null); });
  ov.querySelector('#psClose').onclick=()=>done(null);
  okB.onclick=()=>done(picked.slice());
  ov.querySelector('#psFiles').onchange=async(e)=>{ const files=[...(e.target.files||[])].slice(0,room); if(!files.length) return;
    const m=ov.querySelector('#psMsg'); m.textContent='завантаження…';
    const r=await uploadInBatches(files,'/api/media',(d,t)=>{ m.textContent='завантаження… '+d+' з '+t; });
    const ids=r.saved.map(x=>x.id).filter(Boolean);
    if(!ids.length){ m.style.color='var(--danger)'; m.textContent=uploadReport(r); return; }
    if(r.failed.length) flash(uploadReport(r));
    done(ids); };
}); }
// 🎬 вибір відео для поста: з медіатеки (кадр + тривалість) або з компʼютера - частинами, з відсотками
// (відео з телефона - сотні МБ, а nginx пропускає до 20 МБ за запит). Повертає id у медіатеці.
function pickVideo(){ return new Promise(async resolve=>{
  let lib=[]; try{ lib=(await api('/media')).filter(m=>m.kind==='video'); }catch(e){ flash('Не вдалося завантажити медіатеку'); resolve(null); return; }
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='96';
  ov.innerHTML='<div class="modal-card" style="max-width:660px;padding:20px"><b>'+L('🎬 Відео для поста','🎬 Video for the post')+'</b> <span style="font-size:12px;color:var(--muted)">'+L('Instagram - Reels, Facebook - відео, Threads, Telegram (до 50 МБ), LinkedIn, YouTube, TikTok','Instagram - Reels, Facebook - video, Threads, Telegram (up to 50 MB), LinkedIn, YouTube, TikTok')+'</span>'
    +'<div style="margin:10px 0"><label class="dashbtn" style="cursor:pointer">⬆ Завантажити з компʼютера<input type="file" id="pvFile" accept="video/*" style="display:none"></label> <span id="pvMsg" style="font-size:12px;color:var(--muted)"></span></div>'
    +'<div id="pvGrid" style="display:flex;flex-wrap:wrap;gap:8px;max-height:52vh;overflow:auto">'+(lib.length?lib.map(m=>'<div class="slide-pick" data-id="'+m.id+'" title="'+esc(m.title||m.original_name||'')+'"><img loading="lazy" src="/thumb/'+esc(m.filename)+'" onerror="this.style.opacity=.3"><span class="vbadge">▶ '+(fmtDur(m.duration)||L('відео','video'))+'</span></div>').join(''):'<div class="empty">Відео в медіатеці ще нема - завантаж кнопкою вище.</div>')+'</div>'
    +'<div class="btnrow"><button class="ghost" id="pvClose">Скасувати</button></div></div>';
  document.body.appendChild(ov);
  const done=(v)=>{ ov.remove(); resolve(v); };
  ov.addEventListener('click',e=>{ if(e.target===ov) done(null); });
  ov.querySelector('#pvClose').onclick=()=>done(null);
  ov.querySelectorAll('.slide-pick').forEach(el=>el.onclick=()=>done(el.dataset.id));
  ov.querySelector('#pvFile').onchange=async(e)=>{ const f=(e.target.files||[])[0]; if(!f) return;
    const m=ov.querySelector('#pvMsg'); m.style.color='var(--muted)'; m.textContent='завантаження… 0%';
    try{ const sv=await uploadChunked(f,'/api/media',(pc)=>{ m.textContent='завантаження… '+pc+'%'; });
      if(!sv||sv.kind!=='video') throw new Error('це не відео - тут приймаємо MP4, MOV, WebM');
      done(sv.id); }
    catch(err){ m.style.color='var(--danger)'; m.textContent='⚠ '+err.message; } };
}); }
// ---------- композер: опублікувати / запланувати ----------
// ---------- КОМПОЗЕР: повноекранна панель (ліворуч редактор, праворуч мобільне прев'ю) ----------
const NETLIM={telegram:1024,threads:500,instagram:2200,facebook:2000,linkedin:3000,youtube:5000,tiktok:2200};
// 🎬 TikTok і YouTube: як назвати варіанти «Хто бачить» людині
const TT_PRIV={PUBLIC_TO_EVERYONE:'Усі',MUTUAL_FOLLOW_FRIENDS:'Друзі (взаємні підписки)',FOLLOWER_OF_CREATOR:'Підписники',SELF_ONLY:'Лише я'};
const TT_PRIV_EN={PUBLIC_TO_EVERYONE:'Everyone',MUTUAL_FOLLOW_FRIENDS:'Friends',FOLLOWER_OF_CREATOR:'Followers',SELF_ONLY:'Only me'};
function ttPrivName(o){ return L(TT_PRIV[o]||o, TT_PRIV_EN[o]||o); }
// creator_info каже «цей акаунт зараз публікувати не може» - TikTok вимагає зупинити публікацію й
// попросити спробувати пізніше (а не тихо слати чернеткою)
const TT_CANT_POST=['spam_risk_too_many_posts','spam_risk_user_banned_from_posting','reached_active_user_cap'];
const TT_ERR_EN={spam_risk_too_many_posts:'This TikTok account has reached its daily limit of posts from third-party apps. Please try again later.',
  spam_risk_user_banned_from_posting:'TikTok does not allow this account to post right now.',
  reached_active_user_cap:'Too many people are posting through Holos today (TikTok limit for apps in review). Please try again tomorrow.',
  access_token_invalid:'Access to TikTok has expired - connect TikTok again (Settings → Channels).'};
const YT_PRIV={public:'Усі',unlisted:'За посиланням',private:'Лише я'};
const YT_PRIV_EN={public:'Public',unlisted:'Unlisted',private:'Private'};
function ytPrivName(k){ return L(YT_PRIV[k]||k, YT_PRIV_EN[k]||k); }
// назва відео YouTube з тексту: перший змістовний рядок без хештегів і посилань (як робить сервер)
function ytTitleFrom(t){ for(const line of String(t||'').split('\n')){ const x=line.replace(/https?:\/\/\S+/g,'').replace(/(^|\s)#[^\s#]+/g,' ').replace(/[<>]/g,'').replace(/\s+/g,' ').trim(); if(x.replace(/[^\p{L}\p{N}]/gu,'').length>=2) return x.length>100?x.slice(0,99).replace(/\s+\S*$/,'')+'…':x; } return ''; }
// ⚡ мережі, що приймають сторіс через API (решта для формату «Сторіс» вимикаються)
// 📱 мережі сторіс: Instagram і Facebook, профіль Telegram (через Telegram Business) і WhatsApp-статус (кадри шле бот)
const STORY_NETS=['instagram','facebook','telegram','whatsapp'];
// чи готова мережа: у сторіс Telegram - це профіль людини (Telegram Business), а не канали
const netConn=(k,story)=> story&&k==='telegram' ? !!ChanStatus.tgStory : !!ChanStatus[k];
// мережі зі своїм підключенням, ритмом, закликом і форматом тексту (WhatsApp-статус - лише доставка сторіс ботом)
function CONN_NETS(){ return NETS.filter(n=>n[0]!=='whatsapp'); }
// 🔤 мови субтитрів (версії відео з монтажу)
const LANGN={uk:'українська',en:'англійська',cs:'чеська',sk:'словацька',pl:'польська',de:'німецька'};
const LANGBY={uk:'українською',en:'англійською',cs:'чеською',sk:'словацькою',pl:'польською',de:'німецькою'};
const LANGS=['uk','en','cs','sk','pl','de'];
// скільки символів мережа показує ДО «… ще»/«показати повністю» (візуальний згин, як у застосунках); telegram - без згину
const NETFOLD={instagram:125,facebook:280,threads:320,linkedin:210,tiktok:90,youtube:100};
const NETMORE={instagram:'… ще',facebook:'… ще',threads:'Показати повністю',linkedin:'…more',tiktok:'більше',youtube:'…більше'};
// 📣 Публікація тепер ФОНОВА: сервер одразу вертає «почав», а ми полимо статус.
// Раніше запит висів на весь час відправки (Instagram і Threads обробляють медіа асинхронно, до 40с
// кожен, плюс ретраї й паузи між частинами гілки) - nginx рвав зʼєднання на 60с і людина бачила
// «⚠ 504» на пості, який НАСПРАВДІ публікувався далі й зазвичай успішно виходив.
// Перечитати фактичний стан публікації і ДОЧЕКАТИСЬ посилань. Permalink для Threads та Instagram
// не збирається з id детерміновано (він містить окремий короткий код) - його доводиться дозапитувати,
// і робиться це вже ПІСЛЯ успішної відправки, щоб збій запиту не завалив саму публікацію. Через це на
// момент першого читання лінка ще може не бути, і людина бачила пост без посилання аж до F5.
async function refreshSentState(postId, sentSet, onState){
  for(let i=0;i<3;i++){
    let st=null; try{ st=await api('/posts/'+postId+'/publish-state'); }catch(e){ return; }
    (st.sent||[]).forEach(k=>sentSet.add(k));
    const links=st.links||{};
    if(onState) onState(links, st);
    // усі надіслані мережі (кожен акаунт) вже мають лінк - чекати більше нема чого
    if(st.sentTo?!st.sentTo.some(x=>!x.link):![...sentSet].some(k=>!links[k])) return;
    await new Promise(r=>setTimeout(r,2000));
  }
}
// ⏳ Спільний клієнт фонових AI-джоб. Довгі виклики моделі не вкладаються в 60-секундне вікно nginx,
// тож сервер вертає jobId, а ми полимо результат. Маршрут, який ще відповідає синхронно, працює як
// раніше - тут це видно з відсутності jobId.
async function runAiJob(path, body, onTick){
  const r=await api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});
  if(!r||!r.jobId) return r;
  const t0=Date.now();
  for(;;){
    await new Promise(x=>setTimeout(x,1500));
    let j=null; try{ j=await api('/jobs/'+r.jobId); }catch(e){ /* мережа моргнула - пробуємо далі */ }
    if(j&&j.status==='done') return j.result;
    if(j&&j.status==='error') throw new Error(j.error||'не вдалося');
    // 'idle' = процес перезапустився посеред роботи: висіти вічно не можна
    if(j&&j.status==='idle'&&Date.now()-t0>4000) throw new Error('стан втрачено - спробуй ще раз');
    if(Date.now()-t0>5*60*1000) throw new Error('надто довго - спробуй пізніше або скороти поля');
    if(onTick) onTick(Math.round((Date.now()-t0)/1000));
  }
}
async function runPublish(postId, setMsg){
  await api('/posts/'+postId+'/publish-all',{method:'POST'});
  const t0=Date.now();
  for(;;){
    await new Promise(r=>setTimeout(r,1500));
    let j; try{ j=await api('/posts/'+postId+'/publish-job'); }catch(e){ j=null; }
    if(j&&j.status==='done') return j.results||[];
    if(j&&j.status==='error') throw new Error(j.error||'публікація не вдалась');
    // 'idle' = процес перезапустився посеред публікації: висіти вічно не можна, але й брехати
    // «не опублікувалось» теж - справжній стан читаємо з поста нижче, у виклику
    if(j&&j.status==='idle'&&Date.now()-t0>4000) throw new Error('стан публікації втрачено - перевір мережі на картці');
    if(Date.now()-t0>5*60*1000) throw new Error('публікація триває надто довго - перевір мережі на картці');
    if(setMsg) setMsg('📣 публікую… '+Math.round((Date.now()-t0)/1000)+'с');
  }
}
async function openComposer(postId, opts){
  opts=opts||{};
  // адреса, з якої прийшли: закриття композера має вернути ТУДИ, інакше оновлення сторінки
  // знову відкрило б композер (хеш лишився б #/post/<id>)
  const _routeBack=(location.hash&&!/^#\/post\//.test(location.hash))?location.hash:'#/create/posts';
  let full; try{ full=await api('/posts/'+postId+'/full'); }catch(e){ flash('Не вдалося відкрити: '+e.message); if(/^#\/post\//.test(location.hash)) location.hash=_routeBack; return; }
  let ps={sent:[],links:{}}; try{ ps=await api('/posts/'+postId+'/publish-state'); }catch(e){}
  let sentLinks=ps.links||{}; // 🔗 мережа → URL живого поста (щоб одразу перескочити й глянути)
  let sentAccs=ps.accounts||{}; // 👥 мережа → яким акаунтом пост уже вийшов
  let sentTo=ps.sentTo||[];      // 👥 куди саме вийшов, акаунт за акаунтом: [{net, account, name, link, comment}]
  const sentSet=new Set(ps.sent||[]); // мережі, куди пост уже вийшов хоч одним акаунтом
  const C=JSON.parse(JSON.stringify(full.channels||{}));
  // якщо жодна мережа не обрана - вмикаємо всі підключені й ще не надіслані (YouTube і TikTok - лише для відео)
  const vid0=(full.media||[]).length===1&&full.media[0]&&full.media[0].kind==='video'&&full.format!=='story';
  if(!opts.blank&&!Object.keys(C).some(k=>C[k]&&C[k].on)) NETS.forEach(n=>{ if(n[0]!=='whatsapp'&&ChanStatus[n[0]]&&!sentSet.has(n[0])&&(vid0||!VIDEO_NETS.includes(n[0]))){ C[n[0]]=C[n[0]]||{text:''}; C[n[0]].on=true; } });
  // надіслані мережі завжди позначені як обрані (щоб було видно в прев'ю)
  sentSet.forEach(k=>{ C[k]=C[k]||{text:''}; C[k].on=true; });
  let master=full.content||''; let mediaFilename=full.media_filename||null; let rubric=full.rubric||'';
  // 💬 перший коментар: спільний текст + свій (або вимкнений) для мережі в C[k].first_comment
  let fcMaster=full.first_comment||''; let savedFc=fcMaster; let cmStates=ps.comments||[]; let metaInfo=null; let onMeta=null;
  // 🖼 кадри поста (обкладинка першою); 2+ = карусель
  let media=(full.media||[]).filter(m=>m&&m.filename); let slidesText=full.slides_text||'';
  let coverFile=full.cover_filename||null; // 🖼 обкладинка Reels (кадр із гачком з монтажу чи обраний тут)
  const pvIdx={}; // яким кадром гортати прев'ю каруселі в Instagram
  let thSnap=null; // мережі, вимкнені режимом «🧵 Гілкою» (відновлюються при вимкненні режиму)
  const initDate=opts.scheduledAt?locDate(opts.scheduledAt):''; const initTime=opts.scheduledAt?locHM(opts.scheduledAt):'11:00';
  const textOf=(k)=> (C[k]&&typeof C[k].text==='string'&&C[k].text) ? C[k].text : master;
  const ov=document.createElement('div'); ov.className='cmp-ov';
  const rubOpts='<option value="">без рубрики</option>'+(Rubrics||[]).map(r=>'<option value="'+esc(r.name)+'"'+(r.name===rubric?' selected':'')+'>'+esc(r.emoji||'')+' '+esc(r.name)+'</option>').join('');
  ov.innerHTML=
    '<div class="cmp-top"><button class="ghost" id="cmpBack" style="padding:6px 12px;font-size:13px">← Назад</button><b style="font-size:16px;margin-left:4px">✍ Композер</b><span id="cmpSub" style="font-size:12px;color:var(--muted)"></span><span style="flex:1"></span><button class="icon" id="cmpX" title="Закрити">✕</button></div>'
    +'<div class="cmp-body">'
      +'<div class="cmp-left">'
        +'<div style="font-size:12px;color:var(--muted);margin-bottom:6px">Канали</div><div id="cmpChips" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px"></div>'
        +'<div id="cmpAccs"></div>'
        +'<div id="cmpTgStory" style="display:none;margin:0 0 12px;padding:9px 11px;border:1px dashed var(--line);border-radius:10px;font-size:12.5px"></div>'
        +'<div id="cmpThreadWrap" style="display:none;margin:0 0 12px;padding:9px 11px;border:1px dashed var(--line);border-radius:10px">'
          +'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'
            +'<button class="netchip" id="cmpThread" title="Опублікувати серією повʼязаних постів: перший = гачок, далі відповіді автора">🧵 Гілкою</button>'
            +'<button class="netchip" id="cmpThreadNum" style="display:none" title="Нумерувати частини серії: 2/ 3/ 4/…">#⃣ Нумерація</button>'
            +'<span id="cmpThreadHint" style="font-size:11.5px;color:var(--muted)">серія повʼязаних постів у Threads</span>'
          +'</div>'
        +'</div>'
        +'<label style="font-size:12px;color:var(--muted);display:inline-block;margin-bottom:12px">Рубрика <select id="cmpRubric" class="txt" style="width:auto;padding:6px 9px;display:inline-block;margin-left:4px">'+rubOpts+'</select></label>'
    +'<label style="font-size:12px;color:var(--muted);display:inline-block;margin:0 0 12px 10px" title="Намір керує закликом: знайомство - без продажу, прогрів - мʼякий, продаж - повний CTA">Намір <select id="cmpIntent" class="txt" style="width:auto;padding:6px 9px;display:inline-block;margin-left:4px"><option value="">-</option>'+Object.keys(INTENT_META).map(k=>'<option value="'+k+'"'+((full.intent||'')===k?' selected':'')+'>'+INTENT_META[k][0]+' '+INTENT_META[k][1]+'</option>').join('')+'</select></label>'
    +'<label style="font-size:12px;color:var(--muted);display:inline-block;margin:0 0 12px 10px" title="Формат = як упаковано контент. Впливає на структуру тексту при перегенерації.">Формат <select id="cmpFormat" class="txt" style="width:auto;padding:6px 9px;display:inline-block;margin-left:4px">'+FMT_KEYS.map(k=>'<option value="'+k+'"'+((full.format||'post')===k?' selected':'')+'>'+FMT_META[k][0]+' '+FMT_META[k][1]+'</option>').join('')+'</select></label>'
        +'<textarea id="cmpText" class="txt" style="min-height:240px;font-size:14px;line-height:1.55;resize:vertical"></textarea>'
        +'<div style="font-size:10.5px;font-weight:800;letter-spacing:.07em;color:var(--faint);margin-top:12px">🤖 ПОМІЧНИКИ ТЕКСТУ</div>'
        +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px"><button class="dashbtn" id="cmpRewrite" title="Перепише текст; можна вказати, що саме змінити">✍ Переписати</button><button class="dashbtn" id="cmpHook" title="3 варіанти сильнішого відкриття з кульмінації">🪝 Гачок</button><button class="dashbtn" id="cmpAudit" title="Знайти і точково прибрати сліди AI">🔍 AI-сліди</button><button class="dashbtn" id="cmpHash" title="5-8 релевантних хештегів у кінець тексту"># Хештеги</button></div>'
        +'<div id="cmpFcBox"><div style="font-size:10.5px;font-weight:800;letter-spacing:.07em;color:var(--faint);margin-top:14px">💬 ПЕРШИЙ КОМЕНТАР <span class="qh" title="Одразу після публікації під постом зʼявиться коментар від тебе. Хештеги - в Instagram, посилання - в LinkedIn і Facebook (посилання в самому тексті там ріже охоплення), заклик - у Threads (відповіддю). Порожньо - без коментаря.">?</span></div>'
          +'<textarea id="cmpFc" class="txt" style="min-height:62px;margin-top:6px;font-size:13px;line-height:1.5;resize:vertical" placeholder="Хештеги, посилання чи заклик - піде коментарем від тебе одразу після публікації"></textarea>'
          +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px"><button class="dashbtn" id="cmpFcHash" title="5-8 хештегів у коментар, а не в текст поста"># Хештеги в коментар</button><span id="cmpFcCnt" style="font-size:11px;color:var(--faint)"></span></div>'
          +'<div id="cmpFcNets" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"></div>'
          +'<div id="cmpFcState" style="font-size:12px;margin-top:6px"></div></div>'
        +'<div id="cmpIgBox" style="display:none"><div style="font-size:10.5px;font-weight:800;letter-spacing:.07em;color:var(--faint);margin-top:14px">📸 INSTAGRAM <span class="qh" title="Співавтори (collab): кожен отримає запрошення в Instagram, і після згоди пост зʼявиться і в його профілі, і в стрічці його підписників. До 3 акаунтів. Опис фото для незрячих (alt-текст) - кнопка ALT на кожному фото нижче.">?</span></div>'
          +'<input id="cmpCollab" class="txt" style="margin-top:6px;font-size:13px" placeholder="👥 Співавтори: @партнер, @друг (до 3, необовʼязково)">'
          +'<div id="cmpCollabHint" style="font-size:11.5px;color:var(--muted);margin-top:4px"></div></div>'
        +'<div id="cmpYtBox" class="vnbox" style="display:none"></div>'
        +'<div id="cmpTtBox" class="vnbox" style="display:none"></div>'
        +'<div style="font-size:10.5px;font-weight:800;letter-spacing:.07em;color:var(--faint);margin-top:14px">🖼 МЕДІА</div>'
        +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px"><button class="dashbtn" id="cmpPhoto" title="Обкладинка: з галереї, з компʼютера, зі стоку чи AI-генерація, текст на фото">🎨 Обкладинка</button><button class="dashbtn" id="cmpAddSlides" title="Кілька фото в одному пості: Instagram і Threads - карусель, Facebook - галерея, Telegram - альбом">＋ Кадри каруселі</button><button class="dashbtn" id="cmpVideo" title="Власне відео: Instagram - Reels, Facebook - відео Сторінки, Threads, Telegram, LinkedIn, YouTube, TikTok">🎬 Відео</button></div>'
        +'<div id="cmpMediaWrap" style="margin-top:10px"></div>'
        +'<div id="cmpCarWrap" style="display:none;margin-top:12px;padding:10px 12px;border:1px dashed var(--line);border-radius:10px">'
          +'<div id="cmpCarTitle" style="font-size:12px;font-weight:700;margin-bottom:4px">🎠 Сценарій слайдів</div>'
          +'<div id="cmpCarHint" style="font-size:11.5px;color:var(--muted);margin-bottom:6px">Рядки «Слайд 1: …», «Слайд 2: …» → кадри-картинки з великим текстом (безкоштовно). Порожньо - візьму сценарій із тексту поста, а текст стане підписом під каруселлю.</div>'
          +'<textarea id="cmpSlidesTxt" class="txt" style="min-height:110px;font-size:13px" placeholder="Слайд 1: Обіцянка крупно\nСлайд 2: Друга обкладинка\nСлайд 3: Одна думка на слайд\nПідпис: текст під каруселлю"></textarea>'
          +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px">'
            +'<select id="cmpCarTheme" class="txt" style="width:auto;padding:6px 9px"><option value="">тема: авто</option><option value="photo">на фото обкладинки</option><option value="dark">темна</option><option value="light">світла</option></select>'
            +'<select id="cmpCarAccent" class="txt" style="width:auto;padding:6px 9px">'+[['#F6C444','🟡 жовтий'],['#7FD1FF','🔵 блакитний'],['#FF8FA3','🩷 рожевий'],['#9BE58B','🟢 зелений']].map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')+'</select>'
            +'<button class="dashbtn" id="cmpCarBuild">🎨 Зібрати слайди</button>'
          +'</div>'
        +'</div>'
        +'<div id="cmpMsg" style="font-size:12.5px;margin-top:10px;min-height:18px"></div>'
      +'</div>'
      +'<div class="cmp-right"><div style="font-size:12px;font-weight:700;color:var(--muted);margin-bottom:14px;text-align:center">Прев\'ю · мобільний</div><div id="cmpPrev"></div></div>'
    +'</div>'
    +'<div class="cmp-foot"><button class="icon" id="cmpDel" title="Видалити пост назавжди" style="color:var(--danger);display:none">🗑</button><span style="font-size:10.5px;font-weight:800;letter-spacing:.06em;color:var(--faint)">ЧЕРНЕТКА</span><button class="ghost" id="cmpSave">💾 Зберегти</button><button class="ghost" id="cmpApprove">✅ Затвердити</button><span style="flex:1"></span><span style="font-size:10.5px;font-weight:800;letter-spacing:.06em;color:var(--faint);border-left:1px solid var(--line);padding-left:12px">ПУБЛІКАЦІЯ</span>'
      +'<label style="font-size:12px;color:var(--muted)">Дата <input type="date" id="cmpDate" class="txt" value="'+initDate+'" style="width:auto;padding:6px 8px;display:inline-block"></label>'
      +'<label style="font-size:12px;color:var(--muted)">Час <input type="time" id="cmpTime" class="txt" value="'+initTime+'" style="width:auto;padding:6px 8px;display:inline-block"></label>'
      +'<button class="ghost" id="cmpBest" title="Підставити найближчий найкращий час з твоєї статистики для обраних мереж" style="display:none;padding:6px 9px">⏰</button>'
      +'<button class="ok" id="cmpSched">🗓 Запланувати</button><button class="primary" id="cmpNow">📣 Опублікувати зараз</button></div>';
  document.body.appendChild(ov);
  _cmpOpenId=postId; writeRoute('post',postId); // 🔗 тепер на цей пост можна дати пряме посилання
  let savedMaster=master; // що вже лежить на сервері: закриття з незбереженим текстом перепитує
  const leaveOk=()=>(master===savedMaster&&fcMaster===savedFc)||confirm('Закрити композер? Незбережені зміни в тексті загубляться.');
  const escH=(e)=>{ if(e.key!=='Escape') return;
    // Escape у діалозі ПОВЕРХ композера (фото, вибір кадрів) - не привід закривати сам композер
    const layers=[...document.querySelectorAll('.cmp-ov,.modal')];
    if(layers[layers.length-1]!==ov) return;
    if(leaveOk()) close(); };
  function close(){ ov.remove(); document.removeEventListener('keydown',escH); if(onMeta) document.removeEventListener('kg-meta',onMeta); _cmpOpenId=null;
    // ✍️ «Новий пост», у якому так нічого й не зʼявилось (ні тексту, ні фото чи відео, ні публікації) - прибираємо,
    // щоб у Чорновиках не лишалось порожніх карток від кожного відкриття
    if(opts.blank&&!master.trim()&&!fcMaster.trim()&&!media.length&&!sentSet.size) api('/posts/'+postId,{method:'DELETE'}).then(()=>loadStudioPosts()).catch(()=>{});
    if(/^#\/post\//.test(location.hash)) location.hash=_routeBack; } // function-декларація: хойститься, безпечна для колбеків вище
  document.addEventListener('keydown',escH);
  const msg=ov.querySelector('#cmpMsg'); const txt=ov.querySelector('#cmpText'); txt.value=master;
  const setMsg=(t,c)=>{ msg.textContent=t; msg.style.color=c||'var(--muted)'; };
  ov.querySelector('#cmpX').onclick=()=>{ if(leaveOk()) close(); };
  const backBtn=ov.querySelector('#cmpBack'); if(backBtn) backBtn.onclick=()=>{ if(leaveOk()) close(); };
  // 🗑 видалення доступне лише НЕопублікованим (опубліковані - історія й аналітика)
  const delBtn=ov.querySelector('#cmpDel');
  if(delBtn){ delBtn.style.display=sentSet.size?'none':''; delBtn.onclick=()=>deletePost(postId, close); }
  // ✅ затвердження прямо з композера (не вертаючись до картки)
  const apBtn=ov.querySelector('#cmpApprove');
  if(apBtn){ const cur=(Finals||[]).find(x=>x.id===postId);
    const setAp=(on)=>{ apBtn.textContent=on?'✅ Затверджено':'✅ Затвердити'; apBtn.style.color=on?'var(--brand)':''; };
    setAp(cur&&cur.review==='approved');
    apBtn.onclick=async()=>{ apBtn.disabled=true; try{ await saveDraft(); await api('/posts/'+postId+'/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'approved'})}); setAp(true); try{ await loadStudioPosts(); }catch(_){ } try{loadGuide(true);}catch(e){} flash('✅ Затверджено - пост готовий до календаря'); close(); }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); apBtn.disabled=false; } }; }
  // 👥 ролі в бренді: стан затвердження вгорі (на затвердженні / повернуто з коментарем) і кнопки за роллю -
  // автор надсилає на затвердження замість «Опублікувати», редактор може повернути автору з коментарем,
  // «Перегляд» лише дивиться. Сервер перевіряє те саме ще раз.
  { const rv=full.review||''; const foot=ov.querySelector('.cmp-foot'); const left=ov.querySelector('.cmp-left');
    let note='';
    if(rv==='pending') note='📨 <b>На затвердженні</b>'+(full.submitted_by_email?' - надіслав(ла) '+esc(full.submitted_by_email):'')+'. '+(canDo('publish')?'Затверди пост або поверни автору з коментарем.':'Редактор чи власник отримав повідомлення.');
    else if(rv==='needs_work') note='↩ <b>Повернуто на доопрацювання</b>'+(full.review_note?': «'+esc(full.review_note)+'»':'')+(canDo('publish')?'':'. Поправ і надішли ще раз.');
    if(note&&left){ const d=document.createElement('div'); d.className='cmp-review'; d.innerHTML=note; left.prepend(d); }
    const roOnly=(why)=>{ ov.classList.add('cmp-ro'); ov.querySelectorAll('.cmp-left textarea,.cmp-left input,.cmp-left select').forEach(el=>{ el.disabled=true; });
      foot.innerHTML='<span style="flex:1;font-size:12.5px;color:var(--muted)">'+why+'</span><button class="ghost" id="cmpRoClose">Закрити</button>';
      foot.querySelector('#cmpRoClose').onclick=()=>close(); };
    if(!canDo('draft')) roOnly('👁 У тебе доступ «Перегляд»: пост можна лише дивитись.');
    else if(!canDo('publish')){
      if(sentSet.size||rv==='approved') roOnly('🔒 Пост уже '+(sentSet.size?'опубліковано':'затверджено')+' - змінювати його може редактор чи власник.');
      else {
        ['#cmpApprove','#cmpSched','#cmpNow','#cmpBest'].forEach(q=>{ const el=ov.querySelector(q); if(el) el.style.display='none'; });
        foot.querySelectorAll('label').forEach(l=>{ l.style.display='none'; });
        if(!full.mine){ const d=ov.querySelector('#cmpDel'); if(d) d.style.display='none'; }
        const sb=document.createElement('button'); sb.className='primary'; sb.id='cmpSubmit';
        sb.textContent=rv==='pending'?'⏳ На затвердженні':'📨 На затвердження'; sb.disabled=rv==='pending';
        sb.title='Редактор чи власник отримає повідомлення і затвердить пост або поверне з коментарем';
        sb.onclick=async()=>{ sb.disabled=true; try{ await saveDraft(); await api('/posts/'+postId+'/submit',{method:'POST'}); flash('📨 Надіслано на затвердження'); try{ await loadStudioPosts(); }catch(_){ } close(); }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); sb.disabled=false; } };
        foot.appendChild(sb);
      }
    } else if(rv==='pending'){
      const rb=document.createElement('button'); rb.className='ghost'; rb.id='cmpReturn'; rb.textContent='↩ Повернути автору';
      rb.title='Повернути на доопрацювання з коментарем - автор отримає повідомлення';
      rb.onclick=async()=>{ const n=prompt('Що поправити? Автор побачить цей коментар (можна лишити порожнім).',''); if(n===null) return;
        rb.disabled=true; try{ await api('/posts/'+postId+'/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'needs_work',note:n})}); flash('↩ Повернуто автору'); try{ await loadStudioPosts(); }catch(_){ } close(); }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); rb.disabled=false; } };
      if(apBtn) apBtn.after(rb); else foot.appendChild(rb);
    }
  }
  // ----- канали (надіслані = заблоковані з ✓) + пер-канальна адаптація -----
  const hasOwn=(k)=>!!(C[k]&&typeof C[k].text==='string'&&C[k].text.trim());
  const netName=(k)=>{ const n=NETS.find(x=>x[0]===k); return n?n[1]:k; };
  // Підлаштувати ОДНУ мережу. Раніше єдина кнопка внизу переписувала текст під ВСІ обрані канали
  // одним рухом - і вернути свій варіант було нічим (фідбек Олега). Тепер кожна мережа окремо, а
  // C.manual_adapt=true означає «адаптацією керує людина» → сервер більше не перепаковує сам
  // (інакше мережі, які юзер свідомо лишив зі своїм текстом, все одно переписувались при публікації).
  async function adaptOne(k,btn){
    if(netDone(k)) return;
    if(btn) btn.disabled=true; setMsg('✨ підлаштовую під '+netName(k)+'…'); aiBusy('✨ Підлаштовую під '+netName(k)+'…');
    try{
      master=txt.value; // адаптація завжди з АКТУАЛЬНОГО майстер-тексту, а не з того, що було при відкритті
      await api('/posts/'+postId,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:master})});
      const r=await api('/posts/'+postId+'/adapt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({channels:[k]})});
      const v=(r.channels||{})[k];
      if(v&&typeof v.text==='string'&&v.text.trim()){ C[k]={...(C[k]||{}),...v,on:true}; C.manual_adapt=true; setMsg(netName(k)+': текст підлаштовано ✓ (↺ вернути мій)','var(--brand)'); }
      else setMsg('⚠ модель не дала варіанту для '+netName(k),'var(--danger)');
      renderChips(); renderPrev();
    }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); }
    finally{ if(btn) btn.disabled=false; aiDone(); }
  }
  // 👥 кілька акаунтів однієї мережі в бренді (особистий і компанії, кілька каналів Telegram): галочками
  // обрати, куди піде пост, - і одразу в кілька (той самий пост у кожен). Без вибору - за замовчуванням
  // (основний акаунт; у Telegram - основні канал і група), як і було. Обраний, але вже прибраний із
  // бренду - червоним. Акаунт, куди пост уже вийшов, - ✓ з посиланням, решту обраних ще можна опублікувати.
  const ACC_NETS=['facebook','instagram','threads','telegram'];
  const accList=(k)=>((ChanStatus.accounts||{})[k])||[];
  const accMain=(k)=>{ const l=accList(k); return l.find(a=>a.main)||l[0]||null; };
  const defIds=(k)=>{ if(k==='telegram') return accList(k).filter(a=>a.main).map(a=>a.id); const m=accMain(k); return m?[m.id]:[]; };
  // обрані галочками (пост, збережений до галочок, мав одне account - це список з одного)
  const selIds=(k)=>{ const c=C[k]||{}; const raw=Array.isArray(c.accounts)?c.accounts:(typeof c.account==='string'&&c.account?[c.account]:[]); return [...new Set(raw.map(String).filter(Boolean))]; };
  const tgtIds=(k)=>{ const x=selIds(k); return x.length?x:defIds(k); };
  const sentAcc=(k,id)=>sentTo.find(x=>x.net===k&&x.account===id)||null;
  const accName=(k,id)=>{ const a=accList(k).find(x=>x.id===id); if(a) return a.name; const x=sentAcc(k,id); return (x&&x.name)||((k==='telegram'?'канал …':'акаунт …')+String(id).slice(-4)); };
  // мережа вся надіслана: кожен акаунт, куди пост має піти, його отримав (мережа з одним акаунтом - як і було)
  function netDone(k){ if(!ACC_NETS.includes(k)||!accList(k).length||(k==='telegram'&&isStory())) return sentSet.has(k); const ids=tgtIds(k); return ids.length?ids.every(id=>sentAcc(k,id)):sentSet.has(k); }
  // вибір акаунтів показуємо, коли є з чого вибирати (2+), або обраний акаунт уже прибрано з бренду
  const multi=(k)=>ACC_NETS.includes(k)&&(accList(k).length>1||selIds(k).some(id=>!accList(k).some(a=>a.id===id)));
  // яким акаунтом підписати прев'ю (як у самих мережах - без @): перший, куди пост піде
  function pvUser(k){ const first=ACC_NETS.includes(k)?tgtIds(k)[0]:null;
    if(first){ const a=accList(k).find(x=>x.id===first); if(a) return String(a.name).replace(/^@/,''); const x=sentAcc(k,first); if(x&&x.name) return String(x.name).replace(/^@/,''); }
    if(sentSet.has(k)&&sentAccs[k]) return String(sentAccs[k]).replace(/^@/,''); return 'ваш_профіль'; }
  // зберігаємо лише відхилення від типового: вибір «як за замовчуванням» іде за основним, навіть якщо основний потім зміниться
  function setAccs(k,ids){ C[k]=C[k]||{text:''}; delete C[k].account; const d=defIds(k);
    if(ids.length===d.length&&ids.every(x=>d.includes(x))) delete C[k].accounts; else C[k].accounts=ids; }
  function renderAccs(){ const box=ov.querySelector('#cmpAccs'); if(!box) return;
    // у сторіс Telegram - це профіль людини, а не канали: вибору каналів там нема
    const nets=ACC_NETS.filter(k=>C[k]&&C[k].on&&multi(k)&&!(isStory()&&(!STORY_NETS.includes(k)||k==='telegram')));
    box.style.display=nets.length?'':'none';
    box.innerHTML=nets.map(k=>{ const sel=tgtIds(k), list=accList(k);
      // усі варіанти: акаунти бренду, обрані, яких уже нема (червоним), і ті, куди пост уже вийшов
      const ids=[...new Set([...list.map(a=>a.id),...sel,...sentTo.filter(x=>x.net===k&&x.account).map(x=>x.account)])];
      const chips=ids.map(id=>{ const a=list.find(x=>x.id===id), sn=sentAcc(k,id), on=sel.includes(id);
        if(sn) return '<span class="accchk sent" title="Уже опубліковано цим акаунтом">✓ '+esc(accName(k,id))+(sn.link?' <a href="'+esc(sn.link)+'" target="_blank" rel="noopener" title="Відкрити пост">↗</a>':'')+'</span>';
        if(!a) return '<button class="accchk bad on" data-acct="'+k+'" data-id="'+esc(id)+'" title="Цього акаунта вже нема в бренді - зніми галочку (або додай його знову: Налаштування → Канали)">☑ ⚠ '+esc(accName(k,id))+' - прибрано з бренду</button>';
        return '<button class="accchk'+(on?' on':'')+'" data-acct="'+k+'" data-id="'+esc(id)+'" aria-pressed="'+on+'" title="'+(on?'Пост піде сюди - клік, щоб зняти':'Клік - опублікувати і сюди')+'">'+(on?'☑ ':'☐ ')+esc(a.name)+(a.main?' <small>основн'+(k==='facebook'?'а':'ий')+'</small>':'')+'</button>'; }).join('');
      return '<div class="accrow"><span class="acclab">'+esc(netName(k))+(k==='telegram'?' · канали':'')+':</span>'+chips+'</div>'; }).join('')
      +(nets.length?'<div class="acchint">Галочки - куди піде пост; кілька - той самий пост у кожен акаунт'+(nets.includes('telegram')?' чи канал':'')+'.</div>':'');
    box.querySelectorAll('[data-acct]').forEach(b=>b.onclick=()=>{ const k=b.dataset.acct, id=b.dataset.id; let cur=tgtIds(k);
      if(cur.includes(id)){ const rest=cur.filter(x=>x!==id);
        // останню галочку не знімаємо: щоб пост не йшов у мережу взагалі, її вимикають угорі (там і видно).
        // Виняток - акаунт, якого вже нема в бренді: зняли його - пост піде за замовчуванням
        if(!rest.length){ const done=sentTo.filter(x=>x.net===k&&x.account).map(x=>x.account);
          if(done.length) cur=done; else if(!accList(k).some(a=>a.id===id)) cur=defIds(k);
          else { setMsg('хоч один акаунт '+netName(k)+' має лишитись - або вимкни саму мережу вгорі','var(--danger)'); return; } }
        else cur=rest; }
      else cur=[...cur,id];
      setAccs(k,cur); renderChips(); renderPrev(); }); }
  function renderChips(){ const box=ov.querySelector('#cmpChips'); const thOn=!!(C.threads&&C.threads.on&&C.threads.thread);
    box.innerHTML=NETS.map(n=>{ const k=n[0]; const on=C[k]&&C[k].on; const conn=netConn(k,isStory());
      // sent - пост уже вийшов у мережу хоч одним акаунтом (мережу вже не зняти); done - усіма обраними
      const sent=sentSet.has(k), done=netDone(k);
      // 📲 WhatsApp - лише статус (сторіс): у звичайному пості чіпа не показуємо зовсім (хіба вже обраний)
      if(k==='whatsapp'&&!isStory()&&!on&&!sent) return '';
      const storyOff=isStory()&&!STORY_NETS.includes(k); // сторіс - Instagram, Facebook, профіль Telegram і WhatsApp-статус
      // 🎬 YouTube і TikTok - лише відео: без відео в пості мережу не обрати (а обрану - можна зняти)
      const vidOff=VIDEO_NETS.includes(k)&&!isVideo()&&!sent;
      const dimmed=(thOn&&k!=='threads')||storyOff||(vidOff&&!on); // режим гілки: серія їде ЛИШЕ в Threads, решта мереж затінені
      const own=hasOwn(k);             // у мережі вже є СВОЯ версія тексту
      const segOff=!conn||done||dimmed||!on;
      // ✨ = підлаштувати САМЕ цю мережу; ↺ (лише коли є своя версія) = вернути мій текст.
      // Коли ↺ показано, ✨ втрачає скруглення справа - вони виглядають однією складеною кнопкою.
      const seg='<button class="netseg'+(own?' has':'')+'" data-adapt="'+k+'"'+(segOff?' disabled':'')
        +(own?' style="border-radius:0"':'')
        +' title="'+(own?'Своя версія тексту для цієї мережі. Клік - підлаштувати заново':'Підлаштувати текст саме під цю мережу (решта мереж не зміняться)')+'">'+(own?'✨✓':'✨')+'</button>';
      const rev=own?'<button class="netseg" data-revert="'+k+'" title="Вернути мій текст (прибрати окрему версію для цієї мережі)">↺</button>':'';
      // Мережа УВІМКНЕНА, але не підключена (пост із бота/плану чи канал відключили): чіп мусить лишатись
      // клікабельним, щоб її можна було ЗНЯТИ - інакше «не можу зняти Telegram» (фідбек тестера).
      const lockOff=sent||dimmed||(!conn&&!on);
      const warn=on&&(!conn||vidOff);
      const why=sent?(done?'вже опубліковано':'опубліковано не в усі обрані акаунти - решту можна опублікувати')
        :storyOff?'сторіс приймають Instagram, Facebook, профіль Telegram і WhatsApp-статус'
        :(isStory()&&k==='telegram'&&!conn)?'сторіс у Telegram ідуть у твій профіль через Telegram Business - підключи: Налаштування → Канали → Telegram → «📲 Сторіс у профілі»'
        :(isStory()&&k==='whatsapp'&&!conn)?'WhatsApp-статус: кадри надішле тобі бот - спершу «Підключити наш бот» (Налаштування → Канали)'
        :vidOff?(on?n[1]+' приймає лише відео - прикріпи відео («🎬 Відео») або клікни, щоб зняти':'лише для відео-поста: прикріпи відео («🎬 Відео»)')
        :dimmed?'у режимі гілки пост їде лише в Threads (вимкни 🧵, щоб обрати інші мережі)'
        :conn?'':(on?'мережа не підключена - клік, щоб зняти її з поста':'не підключено');
      const chip='<button class="netchip'+(on&&!dimmed?' on':'')+(warn?' warn':'')+'" data-net="'+k+'"'+(lockOff?' disabled':'')+' style="'+(dimmed?'opacity:.35':'')+'" title="'+esc(why)+'">'+(sent?(done?'✓ ':'◐ '):'')+(warn?'⚠ ':'')+n[1]+'</button>';
      return '<span class="netgrp">'+chip+seg+rev+'</span>'; }).join('');
    box.querySelectorAll('.netchip').forEach(b=>{ if(b.disabled) return; b.onclick=()=>{ const k=b.dataset.net; C[k]=C[k]||{text:''}; C[k].on=!C[k].on; renderChips(); renderPrev(); if(isVideo()) renderMedia(); }; });
    box.querySelectorAll('[data-adapt]').forEach(b=>{ if(b.disabled) return; b.onclick=()=>adaptOne(b.dataset.adapt,b); });
    box.querySelectorAll('[data-revert]').forEach(b=>{ b.onclick=()=>{ const k=b.dataset.revert; if(C[k]) C[k].text=''; C.manual_adapt=true; renderChips(); renderPrev(); setMsg('вернув твій текст для '+netName(k)+' ✓','var(--brand)'); }; });
    // 🧵 режим «Гілкою»: серія повʼязаних постів (root-гачок + відповіді) з ПОВНОГО тексту
    const tw=ov.querySelector('#cmpThreadWrap');
    if(tw){ const showTh=C.threads&&C.threads.on&&!netDone('threads')&&!isStory(); tw.style.display=showTh?'':'none';
      const tb=ov.querySelector('#cmpThread'), nb=ov.querySelector('#cmpThreadNum'), hint=ov.querySelector('#cmpThreadHint');
      tb.classList.toggle('on',thOn);
      nb.style.display=thOn?'':'none'; nb.classList.toggle('on',thOn&&C.threads.number!==false);
      if(hint) hint.textContent=thOn?'порожній рядок у тексті = нова частина серії; фото їде в першому пості':'серія повʼязаних постів у Threads';
      tb.onclick=()=>{ C.threads=C.threads||{}; C.threads.thread=!C.threads.thread;
        if(C.threads.thread){ thSnap=NETS.map(n=>n[0]).filter(k=>k!=='threads'&&C[k]&&C[k].on); thSnap.forEach(k=>{ C[k].on=false; }); }
        else if(thSnap){ thSnap.forEach(k=>{ if(C[k]&&!sentSet.has(k)) C[k].on=true; }); thSnap=null; }
        renderChips(); renderPrev(); };
      nb.onclick=()=>{ C.threads.number=C.threads.number===false?true:false; renderChips(); renderPrev(); }; }
    renderAccs(); renderVid(); renderTgSt(); }
  // ✈️ сторіс у профілі Telegram: скільки живе, чи лишати в профілі, підпис (лише перший кадр)
  function renderTgSt(){ const box=ov.querySelector('#cmpTgStory'); if(!box) return;
    const show=isStory()&&C.telegram&&C.telegram.on&&!netDone('telegram'); box.style.display=show?'':'none'; if(!show) return;
    const t=C.telegram, h=[6,12,24,48].includes(Number(t.story_hours))?Number(t.story_hours):24;
    box.innerHTML='<b>✈️ Сторіс у Telegram</b> '+(ChanStatus.tgStory?'<span style="color:var(--muted)">у профіль '+esc(ChanStatus.tgStory.label)+'</span>':'<span style="color:var(--danger)">⚠ профіль не підключено (Канали → Telegram → «📲 Сторіс у профілі»)</span>')
      +'<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>живе <select id="cmpTgH" class="txt" style="width:auto;padding:4px 8px;display:inline-block">'+[6,12,24,48].map(x=>'<option value="'+x+'"'+(x===h?' selected':'')+'>'+x+' год</option>').join('')+'</select></label>'
      +'<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" id="cmpTgKeep"'+(t.story_keep===true?' checked':'')+'> лишити в профілі після цього</label></div>'
      +'<input id="cmpTgCap" class="txt" maxlength="2048" style="margin-top:6px;font-size:12.5px" placeholder="Підпис під сторіс у Telegram (необовʼязково)" value="'+esc(t.story_caption||'')+'">';
    box.querySelector('#cmpTgH').onchange=(e)=>{ C.telegram.story_hours=Number(e.target.value); };
    box.querySelector('#cmpTgKeep').onchange=(e)=>{ C.telegram.story_keep=e.target.checked; };
    box.querySelector('#cmpTgCap').oninput=(e)=>{ C.telegram.story_caption=e.target.value; }; }
  // ----- медіа (ліва панель) -----
  // 🖼 смужка кадрів: обкладинка першою, ✕ прибрати, ‹ › переставити, «＋» додати ще
  function setMedia(list){ media=(list||[]).filter(m=>m&&m.filename); mediaFilename=media.length?media[0].filename:null; }
  async function reorderMedia(ids){ try{ const r=await api('/posts/'+postId+'/slides',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids})}); setMedia(r.media); renderMedia(); renderPrev(); }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } }
  // 🎬 відео-пост: відео завжди саме (без фото поруч)
  // 📱 сторіс: кожен кадр окремою сторіс лише в Instagram і Facebook (інші мережі сторіс через API не приймають)
  function isStory(){ const fv=ov.querySelector('#cmpFormat'); return !!fv&&fv.value==='story'; }
  let storySnap=null; // вибір мереж до переходу в сторіс (вертається, якщо формат змінити назад)
  function isVideo(){ return !isStory()&&media.length===1&&media[0].kind==='video'; }
  // межі мереж для відео - показуємо ДО публікації, для тих мереж, що обрані на пості
  function videoWarn(v){ const on=(k)=>C[k]&&C[k].on&&!netDone(k); const w=[]; const mb=v.size?Math.round(v.size/1048576):0, d=Number(v.duration)||0;
    if(on('telegram')&&v.size>50*1048576) w.push('Telegram не прийме відео понад 50 МБ (це '+mb+' МБ) - стисни його або зніми Telegram');
    if(on('threads')&&d>300) w.push('Threads приймає відео до 5 хв');
    if(on('instagram')&&d&&(d<3||d>900)) w.push('Instagram Reels - від 3 с до 15 хв');
    if(on('linkedin')&&d&&(d<3||d>1800)) w.push('LinkedIn - від 3 с до 30 хв');
    if(on('instagram')&&v.width&&v.height&&v.width>v.height) w.push('горизонтальне відео в Reels покажеться з полями - найкраще 9:16');
    return w.join(' · '); }
  // 🔤 своє відео без тексту - «Додати субтитри»: розшифрую мову й накладу субтитри (і версії мовами мереж зі «Стилю відео»)
  function subsBtn(){ const raw=media.filter(m=>m.kind==='video'&&!m.sub_lang); if(!raw.length) return '';
    return '<div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="dashbtn" id="cmpSubs" title="Розшифрую, що говорять у відео, і накладу субтитри. Мови мереж (напр. Telegram - англійська, WhatsApp - чеська) - з Бренд → Візуал → «🎬 Стиль відео»">🔤 Додати субтитри</button>'
      +'<span style="font-size:11.5px;color:var(--muted)">'+(raw.length>1?raw.length+' відео без тексту · ':'відео без тексту · ')+'мовою, якою говориш, і версії для мереж</span></div>'; }
  function bindSubs(box){ const b=box.querySelector('#cmpSubs'); if(!b) return;
    b.onclick=async()=>{ b.disabled=true; setMsg('🔤 розшифровую мову й накладаю субтитри… 1-3 хв');
      try{ await saveDraft();
        const r=await api('/posts/'+postId+'/subtitles',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
        const t0=Date.now(); let res=null;
        for(;;){ await new Promise(x=>setTimeout(x,2000)); let j=null; try{ j=await api('/jobs/'+r.jobId); }catch(e){}
          if(j&&j.status==='done'){ res=j.result; break; } if(j&&j.status==='error') throw new Error(j.error||'не вдалося');
          if(j&&j.status==='idle'&&Date.now()-t0>4000) throw new Error('стан втрачено - спробуй ще раз');
          if(Date.now()-t0>15*60*1000) throw new Error('надто довго - відео лишилось як було, спробуй пізніше');
          setMsg('🔤 накладаю субтитри… '+Math.round((Date.now()-t0)/1000)+' с'); }
        const full2=await api('/posts/'+postId+'/full'); setMedia(full2.media||[]); renderMedia(); renderPrev();
        setMsg('🔤 субтитри ✓'+(res&&res.variants&&res.variants.length?' + версії: '+res.variants.map(l=>LANGN[l]||l).join(', '):'')+(res&&res.warnings&&res.warnings.length?' · ⚠ '+res.warnings.slice(0,2).join('; '):''),'var(--brand)'); }
      catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); b.disabled=false; } }; }
  function renderMedia(){ const box=ov.querySelector('#cmpMediaWrap'); const n=media.length;
    if(!n){ box.innerHTML='<div style="font-size:12px;color:var(--muted)">Медіа ще нема - «🎨 Обкладинка», «＋ Кадри каруселі» або «🎬 Відео».</div>'; renderCarBlock(); renderVid(); return; }
    if(isVideo()){ const v=media[0], warn=videoWarn(v);
      box.innerHTML='<div class="slides-strip"><div class="slide-th"><img src="/thumb/'+esc(v.filename)+'" onerror="this.style.opacity=.25"><span class="sn">▶ '+(fmtDur(v.duration)||'відео')+'</span><button class="sx" id="cmpVidRm" title="Прибрати відео">✕</button></div></div>'
        +'<div style="font-size:11.5px;color:var(--muted);margin-top:6px">'+L('🎬 Відео','🎬 Video')+(v.size?' · '+Math.round(v.size/1048576)+L(' МБ',' MB'):'')+(v.width&&v.height?' · '+v.width+'×'+v.height:'')+L('. Instagram - Reels, Facebook - відео Сторінки, Threads, Telegram, LinkedIn, YouTube (вертикальне до 3 хв - Shorts), TikTok; текст поста - підпис.','. Instagram - Reels, Facebook - Page video, Threads, Telegram, LinkedIn, YouTube (vertical up to 3 min - Shorts), TikTok; the post text is the caption.')+'</div>'
        +(()=>{ const off=NETS.map(n=>n[0]).filter(k=>k!=='whatsapp'&&ChanStatus[k]&&!(C[k]&&C[k].on)&&!sentSet.has(k)); return off.length?'<div style="font-size:11.5px;margin-top:4px">'+L('Це відео приймають і ','This video can also go to ')+off.map(netName).join(', ')+': <button class="dashbtn" id="cmpVidNets">'+L('🌐 В усі мережі','🌐 To all networks')+'</button></div>':''; })()
        +(warn?'<div id="cmpVidWarn" style="font-size:11.5px;color:var(--danger);margin-top:4px">⚠ '+esc(warn)+'</div>':'')
        +subsBtn()
        +'<div class="cmpCover" id="cmpCover"><div class="cmpCoverTh">'+(coverFile?'<img src="/thumb/'+esc(coverFile)+'" onerror="this.onerror=null;this.src=\'/media/'+esc(coverFile)+'\'">':L('<span>кадр<br>вибере<br>Instagram</span>','<span>Instagram<br>picks<br>a frame</span>'))+'</div>'
        +'<div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:600">🖼 Обкладинка Reels</div><div style="font-size:11.5px;color:var(--muted);margin:2px 0 6px">Її видно в сітці профілю Instagram (там кадр 3:4 - головне тримай посередині).</div>'
        +'<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="dashbtn" id="cmpCovFrame">🎞 Кадр із відео</button><button class="dashbtn" id="cmpCovPhoto">🖼 Фото з медіатеки</button>'+(coverFile?'<button class="dashbtn" id="cmpCovClear" title="Instagram візьме кадр сам">✕</button>':'')+'</div>'
        +'<div id="cmpCovPick" style="display:none;margin-top:8px"><video id="cmpCovVid" src="/media/'+esc(v.filename)+'" muted playsinline preload="metadata" style="width:120px;border-radius:8px;background:#000;display:block"></video>'
        +'<input type="range" id="cmpCovAt" min="0" max="'+Math.max(0.1,(Number(v.duration)||1)-0.1).toFixed(1)+'" step="0.1" value="1" style="width:100%;margin-top:6px;accent-color:var(--brand)"><div style="display:flex;gap:6px;align-items:center"><span id="cmpCovT" style="font-size:12px;color:var(--muted)">1,0 с</span><button class="dashbtn" id="cmpCovOk">✅ Цей кадр</button></div></div></div></div>';
      const covSet=async(body,btn)=>{ if(btn) btn.disabled=true; try{ const r=await api('/posts/'+postId+'/cover',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}); coverFile=r.cover?r.cover.filename:null; renderMedia(); renderPrev(); setMsg(r.cover?'обкладинку збережено ✓':'обкладинку прибрано - Instagram візьме кадр сам','var(--brand)'); }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); if(btn) btn.disabled=false; } };
      box.querySelector('#cmpCovFrame').onclick=()=>{ const pk=box.querySelector('#cmpCovPick'); pk.style.display=pk.style.display==='none'?'block':'none';
        const vid=box.querySelector('#cmpCovVid'), rg=box.querySelector('#cmpCovAt'), tl=box.querySelector('#cmpCovT');
        const seek=()=>{ tl.textContent=Number(rg.value).toFixed(1).replace('.',',')+' с'; try{ vid.currentTime=Number(rg.value); }catch(e){} };
        rg.oninput=seek; vid.onloadedmetadata=seek; box.querySelector('#cmpCovOk').onclick=(e)=>covSet({at:Number(rg.value)},e.target); };
      box.querySelector('#cmpCovPhoto').onclick=async()=>{ const pick=await chooseMedia(); if(pick&&pick.id) covSet({media:pick.id}); };
      const cc=box.querySelector('#cmpCovClear'); if(cc) cc.onclick=(e)=>covSet({clear:true},e.target);
      const vn=box.querySelector('#cmpVidNets'); if(vn) vn.onclick=()=>{ NETS.map(n=>n[0]).forEach(k=>{ if(k!=='whatsapp'&&ChanStatus[k]&&!sentSet.has(k)){ C[k]=C[k]||{text:''}; C[k].on=true; } }); renderChips(); renderMedia(); renderPrev(); setMsg('🌐 увімкнено всі підключені мережі - збережи чи запланувай'); };
      bindSubs(box);
      box.querySelector('#cmpVidRm').onclick=async(e)=>{ e.target.disabled=true; try{ const r=await api('/posts/'+postId+'/video',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({mediaId:null})}); setMedia(r.media); renderChips(); renderMedia(); renderPrev(); setMsg('відео прибрано'); }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); e.target.disabled=false; } };
      renderCarBlock(); renderVid(); return; }
    const st=isStory();
    box.innerHTML='<div class="slides-strip">'+media.map((m,i)=>'<div class="slide-th'+(st?' story':'')+'"><img src="/thumb/'+esc(m.filename)+'" onerror="this.onerror=null;this.src=\'/media/'+esc(m.filename)+'\'"><span class="sn">'+(m.kind==='video'?'▶ '+(fmtDur(m.duration)||''):(st?(i+1):(i===0?'обкл.':(i+1))))+'</span><button class="sx" data-rm="'+m.id+'" title="Прибрати кадр">✕</button>'
        +((m.kind!=='video'&&!st)?'<button class="sa'+(m.alt_text?' on':'')+'" data-alt="'+m.id+'" title="'+(m.alt_text?'Опис фото: '+esc(m.alt_text):'Додати опис фото (alt-текст) для незрячих і пошуку - іде в Instagram і LinkedIn')+'">ALT'+(m.alt_text?' ✓':'')+'</button>':'')
        +(n>1?'<div class="sm"><button data-mv="'+i+'" data-d="-1"'+(i===0?' disabled':'')+' title="Раніше">‹</button><button data-mv="'+i+'" data-d="1"'+(i===n-1?' disabled':'')+' title="Пізніше">›</button></div>':'')+'</div>').join('')
      +(n<10?'<button class="slide-add" id="cmpAddMore" title="Додати кадри">＋<br>кадр</button>':'')+'</div>'
      +(st?'<div style="font-size:11.5px;color:var(--muted);margin-top:6px">⚡ Сторіс: '+n+' '+(n===1?'кадр':'кадрів')+' (до 10) - кожен піде окремою сторіс в Instagram, Facebook, профіль Telegram і WhatsApp-статус. Фото ріжуться 9:16, відео можна ставити поруч (до 60 с).</div>'+subsBtn()
        :n>1?'<div style="font-size:11.5px;color:var(--muted);margin-top:6px">🖼 Карусель: '+n+' кадрів (до 10). Instagram і Threads - карусель, Facebook - галерея, Telegram - альбом, LinkedIn - кілька фото. Перший кадр - обкладинка.</div>':'');
    box.querySelectorAll('[data-rm]').forEach(b=>b.onclick=async()=>{ b.disabled=true; try{ const r=await api('/posts/'+postId+'/slides/'+b.dataset.rm,{method:'DELETE'}); setMedia(r.media); renderMedia(); renderPrev(); }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); b.disabled=false; } });
    box.querySelectorAll('[data-mv]').forEach(b=>b.onclick=()=>{ const i=+b.dataset.mv, j=i+(+b.dataset.d); const ids=media.map(m=>m.id); [ids[i],ids[j]]=[ids[j],ids[i]]; reorderMedia(ids); });
    const more=box.querySelector('#cmpAddMore'); if(more) more.onclick=addSlides;
    bindSubs(box);
    // 📸 alt-текст: живе на самому фото (те саме фото в іншому пості описане так само)
    box.querySelectorAll('[data-alt]').forEach(b=>b.onclick=async()=>{ const m=media.find(x=>x.id===b.dataset.alt); if(!m) return;
      const v=prompt('Опис фото (alt-текст): що на ньому, 1-2 речення. Його читають екранні читалки незрячих людей і пошук Instagram. Іде в Instagram і LinkedIn. Порожньо - прибрати.', m.alt_text||''); if(v===null) return;
      try{ const r=await api('/media/'+m.id+'/alt',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({alt_text:v})}); m.alt_text=r.alt_text; renderMedia(); renderIg(); setMsg(r.alt_text?'опис фото збережено ✓':'опис фото прибрано','var(--brand)'); }
      catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } });
    renderCarBlock(); renderIg(); renderVid(); }
  // ＋ кадри: з медіатеки (кілька, у порядку кліків) або одразу з компʼютера пачкою
  async function addSlides(){ if(isVideo()){ setMsg('⚠ Відео публікується окремим постом. Щоб зробити карусель, спершу прибери відео (✕).','var(--danger)'); return; }
    const room=10-media.length; if(room<=0){ setMsg('у каруселі вже 10 кадрів - більше Instagram і Telegram не приймають','var(--danger)'); return; }
    const ids=await pickSlides(room); if(!ids||!ids.length) return;
    setMsg('🖼 додаю кадри…'); try{ const r=await api('/posts/'+postId+'/slides',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mediaIds:ids,...(isStory()?{aspect:'9:16'}:{})})}); setMedia(r.media); renderMedia(); renderPrev(); setMsg(media.length>1?('карусель: '+media.length+' кадрів ✓'):'фото додано ✓','var(--brand)'); }
    catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } }
  // блок «Сценарій слайдів»: видно для формату «Карусель» або коли сценарій уже є
  function renderCarBlock(){ const w=ov.querySelector('#cmpCarWrap'); if(!w) return; const fv=ov.querySelector('#cmpFormat');
    const show=(fv&&(fv.value==='carousel'||fv.value==='story'))||!!slidesText.trim()||/(^|\n)\s*\**\s*(слайд|кадр)\s*\d/i.test(master);
    w.style.display=show?'':'none';
    // сторіс: ті самі кадри-картинки, але 9:16 і «Кадр N» (підпису немає - текст поста не чіпається)
    const st=isStory(), t=w.querySelector('#cmpCarTitle'), hint=w.querySelector('#cmpCarHint'), b=w.querySelector('#cmpCarBuild'), ta=w.querySelector('#cmpSlidesTxt');
    if(t) t.textContent=st?'⚡ Сценарій кадрів сторіс':'🎠 Сценарій слайдів';
    if(hint) hint.textContent=st?'Рядки «Кадр 1: …», «Кадр 2: …» → кадри 9:16 з великим текстом (безкоштовно), кожен - окрема сторіс. Текст на кадрі - коротко: підпису в сторіс немає.':'Рядки «Слайд 1: …», «Слайд 2: …» → кадри-картинки з великим текстом (безкоштовно). Порожньо - візьму сценарій із тексту поста, а текст стане підписом під каруселлю.';
    if(b) b.textContent=st?'🎨 Зібрати кадри':'🎨 Зібрати слайди';
    if(ta) ta.placeholder=st?'Кадр 1: Ранок у глемпінгу\nКадр 2: Кава на терасі\nКадр 3: Приїжджай - пиши в Direct':'Слайд 1: Обіцянка крупно\nСлайд 2: Друга обкладинка\nСлайд 3: Одна думка на слайд\nПідпис: текст під каруселлю'; }
  // ----- прев'ю мобільне по кожній обраній мережі -----
  const _pvExp=new Set(); // мережі, де натиснуто «… ще» → показуємо повністю
  const pvCap=(k,t)=>{ const fold=NETFOLD[k];
    if(_pvExp.has(k)||!fold||t.length<=fold) return esc(t);
    let cut=t.slice(0,fold); const sp=cut.lastIndexOf(' '); if(sp>fold*0.6) cut=cut.slice(0,sp);
    return esc(cut).replace(/\s+$/,'')+'… <span class="pv-more" data-more="'+k+'">'+NETMORE[k]+'</span>'; };
  // кадри в прев'ю так, як їх показує сама мережа
  function pvMedia(k){ const files=media.map(m=>m.filename); const n=files.length;
    if(!n) return '';
    // 🎬 відео так, як його покаже мережа: Instagram - вертикальний Reels, решта - плеєр у стрічці
    if(isVideo()){ const v=frameFor(media[0]||{},k), vert=!(v.width&&v.height)||v.height>=v.width, sh=vert&&Number(v.duration)>0&&Number(v.duration)<=180;
      const reel=k==='instagram'||k==='tiktok'||(k==='youtube'&&vert);
      const tag=k==='instagram'?'Reels':k==='youtube'?(sh?'Shorts':'YouTube'):k==='tiktok'?'TikTok':'';
      // 🔤 відео в мову субтитрів цієї мережі (версія монтажу)
      return '<div class="pv-video'+(reel?' reel':'')+'"><video src="/media/'+esc(v.filename)+'" poster="/thumb/'+esc(v.filename)+'" controls muted playsinline preload="none"></video>'+(tag?'<span class="pv-cnt">'+tag+'</span>':'')+'</div>'; } if(n===1) return '<img src="/media/'+esc(files[0])+'" style="width:100%;display:block">';
    if(k==='instagram'){ const i=Math.min(pvIdx.instagram||0,n-1);
      return '<div class="pv-car"><img src="/media/'+esc(files[i])+'"><span class="pv-cnt">'+(i+1)+'/'+n+'</span>'+(i>0?'<button class="pv-nav pv-prev" data-nav="-1">‹</button>':'')+(i<n-1?'<button class="pv-nav pv-next" data-nav="1">›</button>':'')+'</div>'
        +'<div class="pv-dots">'+files.map((_,j)=>'<i'+(j===i?' class="on"':'')+'></i>').join('')+'</div>'; }
    if(k==='threads') return '<div class="pv-row">'+files.map(f=>'<img src="/thumb/'+esc(f)+'">').join('')+'</div>';
    const show=files.slice(0,4), rest=n-4;
    return '<div class="pv-grid">'+show.map((f,j)=>(j===3&&rest>0)?'<div class="more"><img src="/thumb/'+esc(f)+'"><span>+'+rest+'</span></div>':'<div'+(n===3&&j===0?' class="wide"':'')+'><img src="/thumb/'+esc(f)+'"></div>').join('')+'</div>'; }
  // ⚡ сторіс так, як її покаже Instagram/Facebook: кадр на весь екран, смужки прогресу згори, тап - наступний
  // 🔤 мова субтитрів мережі: свій вибір поста (C[k].sub_lang; "" - як у відео), інакше «Стиль відео» бренду
  function subLangFor(k){ if(C[k]&&Object.prototype.hasOwnProperty.call(C[k],'sub_lang')&&C[k].sub_lang!==null&&C[k].sub_lang!==undefined) return C[k].sub_lang||'';
    return ((ChanStatus.sublangs||{})[k])||''; }
  // кадр так, як він піде в мережу: відео з субтитрами - у версії її мови (якщо монтаж її зробив)
  function frameFor(m,k){ const l=subLangFor(k); if(m&&m.kind==='video'&&m.sub_lang&&l&&l!==m.sub_lang&&m.variants&&m.variants[l]) return Object.assign({},m,m.variants[l],{sub_lang:l}); return m; }
  // вибір мови субтитрів під прев'ю мережі - лише коли на відео є текст (монтаж)
  function subPick(k){ const vids=media.filter(m=>m.kind==='video'&&m.sub_lang); if(!vids.length) return '';
    const orig=vids[0].sub_lang, have=new Set(vids.flatMap(m=>Object.keys(m.variants||{}))), own=C[k]&&Object.prototype.hasOwnProperty.call(C[k],'sub_lang');
    const cur=subLangFor(k), style=((ChanStatus.sublangs||{})[k])||'';
    const miss=cur&&cur!==orig&&vids.some(m=>!(m.variants&&m.variants[cur]));
    return '<div class="pv-sublang">🌐 Субтитри: <select data-sublang="'+k+'"><option value="__"'+(own?'':' selected')+'>як у «Стилі відео» ('+esc(LANGN[style||orig]||style||orig)+')</option>'
      +'<option value=""'+(own&&!cur?' selected':'')+'>як у відео ('+esc(LANGN[orig]||orig)+')</option>'
      +LANGS.filter(l=>l!==orig&&have.has(l)).map(l=>'<option value="'+l+'"'+(own&&cur===l?' selected':'')+'>'+esc(LANGN[l])+'</option>').join('')+'</select>'
      +(miss?' <span style="color:var(--danger)">⚠ версії '+esc(LANGBY[cur]||cur)+' нема - піде '+esc(LANGBY[orig]||orig)+'</span>':'')+'</div>'; }
  function pvStory(k){ const n=media.length;
    if(!n) return '<div class="pv-story empty">немає кадрів - «＋ Кадри» або «🎨 Зібрати кадри»</div>';
    const i=Math.min(pvIdx['st_'+k]||0,n-1), m=frameFor(media[i],k);
    const bars='<div class="pv-bars">'+media.map((_,j)=>'<i'+(j<=i?' class="on"':'')+'></i>').join('')+'</div>';
    const body=m.kind==='video'?'<video src="/media/'+esc(m.filename)+'" poster="/thumb/'+esc(m.filename)+'" controls muted playsinline preload="none"></video>':'<img src="/media/'+esc(m.filename)+'">';
    return '<div class="pv-story">'+bars+body+(i>0?'<button class="pv-nav pv-prev" data-snav="'+k+'" data-d="-1">‹</button>':'')+(i<n-1?'<button class="pv-nav pv-next" data-snav="'+k+'" data-d="1">›</button>':'')+'<span class="pv-cnt">'+(i+1)+'/'+n+'</span></div>'; }
  // стан TikTok-блоку оголошено ДО прев'ю: renderPrev читає нік автора (ttUser) і режим (ttMode)
  let ttInfo=null, ttInfoErr='', ttInfoCode='', ttLoading=false, ttDisclose=!!(C.tiktok&&(C.tiktok.your_brand||C.tiktok.branded));
  async function loadTtInfo(fresh){ if(ttLoading) return; ttLoading=true;
    try{ const r=await api('/integrations/tiktok/creator'+(fresh?'?fresh=1':'')); ttInfo=r||{}; ttInfoErr=(r&&r.ok===false)?(r.error||'TikTok не відповів'):''; ttInfoCode=(r&&r.ok===false&&r.code)||''; }
    catch(e){ ttInfo={}; ttInfoErr=e.message; ttInfoCode=''; } finally{ ttLoading=false; renderVid(); renderPrev(); } }
  const ttErrText=()=>L(ttInfoErr, TT_ERR_EN[ttInfoCode]||'TikTok did not respond - try again.');
  const vOn=(k)=>!!(C[k]&&C[k].on)&&!isStory()&&isVideo()&&!netDone(k);
  const ttCanDirect=()=>!!(ttInfo&&ttInfo.direct)&&!ttInfoErr;
  function ttMode(){ const t=C.tiktok||{}; if(!ttCanDirect()||t.mode==='draft') return 'draft'; return (t.mode==='direct'||t.privacy)?'direct':'draft'; }
  const ttUser=()=>(ttInfo&&(ttInfo.username||ttInfo.nickname))||(ChanStatus.video&&ChanStatus.video.tiktok&&(ChanStatus.video.tiktok.username||ChanStatus.video.tiktok.name))||'ваш_профіль';
  function bindSubPick(box){ box.querySelectorAll('[data-sublang]').forEach(sl=>sl.onchange=()=>{ const k=sl.dataset.sublang; C[k]=C[k]||{text:''};
    if(sl.value==='__') delete C[k].sub_lang; else C[k].sub_lang=sl.value; renderPrev(); }); }
  function renderPrev(){ const box=ov.querySelector('#cmpPrev'); const sel=NETS.filter(n=>C[n[0]]&&C[n[0]].on);
    if(isStory()){
      const ss=sel.filter(n=>STORY_NETS.includes(n[0]));
      const stLabel=(k,name)=>k==='telegram'?name+' · сторіс у профілі'+(ChanStatus.tgStory?' '+ChanStatus.tgStory.label:''):k==='whatsapp'?name+' · статус (кадри надішле бот)':name+' · сторіс';
      const stNote=(k)=>k==='whatsapp'?'<div class="pv-note">📲 У час публікації бот надішле тобі ці кадри в Telegram - відкрий кожен → «Поділитись» → WhatsApp → «Мій статус».</div>'
        :k==='telegram'?'<div class="pv-note">✈️ Сторіс піде у твій профіль Telegram (Telegram Business), відео - 720×1280, до 60 с.</div>':'';
      box.innerHTML=ss.length?ss.map(n=>'<div class="pv-label" style="background:var('+NETVAR[n[0]]+')">'+esc(stLabel(n[0],n[1]))+'</div>'+subPick(n[0])+(sentLinks[n[0]]?'<a href="'+esc(sentLinks[n[0]])+'" target="_blank" rel="noopener" class="pv-open">↗ Відкрити</a>':'')+pvStory(n[0])+stNote(n[0])).join('')
        +'<div class="pv-note">⚡ у сторіс підпису немає - думка має бути на кадрах; кожен кадр піде окремою сторіс і зникне через 24 год</div>'
        :'<div style="font-size:12px;color:var(--muted);text-align:center">Сторіс ідуть в Instagram, Facebook, профіль Telegram і WhatsApp-статус - увімкни їх ліворуч.</div>';
      box.querySelectorAll('[data-snav]').forEach(b=>b.onclick=()=>{ const k='st_'+b.dataset.snav; pvIdx[k]=Math.max(0,Math.min(media.length-1,(pvIdx[k]||0)+(+b.dataset.d))); renderPrev(); });
      bindSubPick(box);
      renderFc(); return; }
    if(!sel.length){ box.innerHTML='<div style="font-size:12px;color:var(--muted);text-align:center">Обери канал ліворуч.</div>'; renderFc(); return; }
    const av=(($('avatar')&&$('avatar').textContent)||'В').slice(0,2);
    box.innerHTML=sel.map(n=>{ const k=n[0]; const t=textOf(k); const lim=NETLIM[k]||2200; const over=t.length>lim; const sent=netDone(k);
      const img=pvMedia(k);
      const cnt=sent?'<span style="margin-left:auto;font-size:11px;font-weight:800;color:var(--brand)">✓</span>':'<span class="cmp-cnt" style="margin-left:auto;color:'+(over?'var(--danger)':'var(--faint)')+'">'+t.length+'/'+lim+'</span>';
      const who=pvUser(k); // 👥 акаунт, яким пост піде (кілька акаунтів однієї мережі)
      const head='<div class="phone-h"><span class="phone-av">'+esc(av)+'</span><span class="phone-user">'+esc(who)+'</span>'+cnt+'</div>';
      const empty='<span style="color:var(--muted)">порожньо</span>';
      let body;
      if(k==='instagram') body=(collabList().length?head.replace(esc(who)+'</span>',esc(who)+' <span style="font-weight:500;color:var(--muted)">і</span> '+esc(collabList()[0])+(collabList().length>1?' <span style="font-weight:500;color:var(--muted)">та ще '+(collabList().length-1)+'</span>':'')+'</span>'):head)+img+'<div class="ig-acts">♡ 💬 ↗<span class="sp"></span>🔖</div><div class="phone-b"><span class="phone-user">'+esc(who)+'</span> <span class="phone-txt" style="display:inline">'+(t?pvCap(k,t):empty)+'</span></div>';
      else if(k==='telegram') body=head+img+'<div class="phone-b"><div class="phone-txt">'+(t?esc(t):empty)+'</div></div>'+((over&&mediaFilename)?'<div class="pv-note">довгий підпис Telegram надішле окремим повідомленням під '+(isVideo()?'відео':media.length>1?'альбомом':'фото')+'</div>':'');
      else if(k==='threads'&&C.threads&&C.threads.thread){
        // 🧵 прев'ю гілки як у Threads: аватар + вертикальна лінія + частини-відповіді
        // (тут детермінована розбивка по абзацах; при публікації AI переріже точніше, з гачком у root)
        const parts=clientThreadSplit(master); const num=C.threads.number!==false;
        body=head+'<div style="padding:10px 12px">'+parts.map((p,i)=>
          '<div style="display:flex;gap:8px">'
            +'<div style="display:flex;flex-direction:column;align-items:center;flex:none"><span class="phone-av" style="width:22px;height:22px;font-size:10px">'+esc(av)+'</span>'+(i<parts.length-1?'<span style="flex:1;width:2px;background:var(--line);margin:3px 0;border-radius:2px"></span>':'')+'</div>'
            +'<div style="flex:1;min-width:0;padding-bottom:'+(i<parts.length-1?'12px':'0')+'"><div style="font-size:10.5px;color:var(--faint);font-weight:700">'+esc(who)+(i?' · відповідь':'')+'</div><div class="phone-txt" style="margin-top:2px">'+(num&&i?('<b>'+(i+1)+'/</b> '):'')+esc(p)+'</div>'+(i===0&&mediaFilename?'<div style="margin-top:6px;border-radius:8px;overflow:hidden">'+pvMedia('threads')+'</div>':'')+'</div>'
          +'</div>').join('')+'</div>'
          +'<div class="pv-note">🧵 гілка: '+parts.length+' частин(и)'+(num?' з нумерацією 2/ 3/…':' без нумерації')+' - root-гачок + відповіді</div>';
      }
      else if(k==='youtube'||k==='tiktok'){
        // 🎬 лише відео: без відео в пості - чесно, що не вийде
        if(!isVideo()) body=head+'<div class="phone-b"><div class="pv-note" style="color:var(--danger)">⚠ '+n[1]+' приймає лише відео - прикріпи відео («🎬 Відео») або зніми '+n[1]+'</div></div>';
        else if(k==='youtube'){ const y=C.youtube||{}; const tl=y.title||ytTitleFrom(t)||L('Назва відео','Video title');
          body=head+img+'<div class="phone-b"><div style="font-weight:700;font-size:13px;line-height:1.35">'+esc(tl)+'</div><div class="phone-txt" style="font-size:12px;color:var(--muted);margin-top:3px">'+(t?pvCap(k,t):empty)+'</div><div style="font-size:11px;color:var(--faint);margin-top:4px">'+esc(ytPrivName(y.privacy||'public'))+(y.kids?L(' · для дітей',' · made for kids'):'')+(y.ai?L(' · змінений/синтетичний вміст',' · altered or synthetic content'):'')+'</div></div>'; }
        else { const draft=ttMode()==='draft', tc=C.tiktok||{};
          body=head+img+'<div class="phone-b"><span class="phone-user">@'+esc(String(ttUser()).replace(/^@/,''))+'</span> <span class="phone-txt" style="display:inline">'+(t?pvCap(k,t):empty)+'</span>'
            +'<div style="font-size:11px;color:var(--faint);margin-top:4px">'+(draft?L('📥 чернетка в TikTok','📥 TikTok draft'):(L('бачать: ','Who can view: ')+(tc.privacy?esc(ttPrivName(tc.privacy)):'<span style="color:var(--danger)">'+L('не обрано','not selected')+'</span>')+(tc.branded?' · Paid partnership':tc.your_brand?' · Promotional content':'')))+'</div></div>'
            +(draft?'<div class="pv-note">'+L('📥 відео піде чернеткою в TikTok - підпис вставиш там сам (кнопка ⧉ ліворуч)','📥 The video goes to your TikTok drafts - paste the caption there (⧉ button on the left)')+'</div>':''); } }
      else body=head+'<div class="phone-b"><div class="phone-txt">'+(t?pvCap(k,t):empty)+'</div></div>'+img;
      // Честь прев'ю: поки адаптацією не керує людина, мережа без своєї версії буде спакована
      // сервером ПРИ публікації - тобто вийде НЕ те, що показано тут. Кажемо це прямо.
      // 🎵 TikTok - виняток: підпис іде рівно той, що людина бачить тут (TikTok вимагає, щоб людина бачила
      // й могла поправити підпис до публікації; переписаний моделлю в мить публікації - вже не той)
      const auto=sent||hasOwn(k)?'':k==='tiktok'
        ? '<div class="pv-note">'+L('🎵 у TikTok піде саме цей текст (✨ на каналі - підлаштувати під TikTok)','🎵 This exact caption goes to TikTok')+'</div>'
        : !C.manual_adapt ? '<div class="pv-note">'+L('✨ при публікації текст спакується під цю мережу автоматично. Хочеш керувати сам - тисни ✨ на каналі','✨ When you publish, the text is adapted for this network automatically. To control it yourself, click ✨ on the network.')+'</div>' : '';
      const ownMark=hasOwn(k)?'<div class="pv-note" style="color:var(--brand)">✨ своя версія для цієї мережі (↺ на каналі - вернути твій текст)</div>':'';
      // 👥 кілька акаунтів мережі: куди саме піде пост (✓ з посиланням - куди вже вийшов)
      const ids=ACC_NETS.includes(k)?[...new Set([...tgtIds(k),...sentTo.filter(x=>x.net===k&&x.account).map(x=>x.account)])]:[];
      const accLine=ids.length>1?'<div class="pv-accs">'+(k==='telegram'?'✈️ у канали: ':'👥 піде від: ')+ids.map(id=>{ const sn=sentAcc(k,id);
        return sn?(sn.link?'<a href="'+esc(sn.link)+'" target="_blank" rel="noopener" title="Відкрити пост">✓ '+esc(accName(k,id))+' ↗</a>':'<b>✓ '+esc(accName(k,id))+'</b>'):'<span>'+esc(accName(k,id))+'</span>'; }).join(' · ')+'</div>':'';
      // 🎬 TikTok ще обробляє / відео в чернетках TikTok / YouTube залив приватним
      const vst=sentTo.find(x=>x.net===k&&(x.state||x.note));
      const vNote=vst?'<div class="pv-note" style="color:'+(vst.note?'var(--amber)':'var(--muted)')+'">'+(vst.state==='processing'?L('⏳ TikTok ще обробляє відео - посилання зʼявиться, щойно він закінчить','⏳ TikTok is processing the video - it may take a few minutes to appear on your profile; the link appears here when it is ready'):vst.state==='draft'?L('📥 відео в чернетках TikTok - відкрий TikTok і опублікуй','📥 The video is in your TikTok inbox - open TikTok to finish posting'):'')+(vst.note?(vst.state?' · ':'')+'⚠ '+esc(vst.note):'')+'</div>':'';
      // 🔗 щойно мережа опублікована - поруч із її плашкою зʼявляється лінк на живий пост
      const open=(!accLine&&sentLinks[k])?'<a href="'+esc(sentLinks[k])+'" target="_blank" rel="noopener" class="pv-open" title="Відкрити пост у '+esc(n[1])+'">↗ Відкрити пост</a>':'';
      return '<div class="pv-label" style="background:var('+NETVAR[k]+')">'+n[1]+'</div>'+(isVideo()?subPick(k):'')+open+accLine+vNote+'<div class="phone">'+body+pvFc(k,av)+'</div>'+auto+ownMark; }).join('');
    bindSubPick(box);
    box.querySelectorAll('[data-more]').forEach(el=>el.onclick=()=>{ _pvExp.add(el.dataset.more); renderPrev(); });
    // 💬 свій текст коментаря / без коментаря в цій мережі / назад до спільного
    box.querySelectorAll('[data-fcedit]').forEach(a=>a.onclick=()=>{ const k=a.dataset.fcedit; const v=prompt('Перший коментар для '+netName(k)+' (порожньо = без коментаря в цій мережі):', fcOf(k)||fcMaster.trim()); if(v===null) return; C[k]=C[k]||{text:''}; C[k].first_comment=v.trim(); renderPrev(); });
    box.querySelectorAll('[data-fcoff]').forEach(a=>a.onclick=()=>{ const k=a.dataset.fcoff; C[k]=C[k]||{text:''}; C[k].first_comment=''; renderPrev(); });
    box.querySelectorAll('[data-fcreset]').forEach(a=>a.onclick=()=>{ const k=a.dataset.fcreset; if(C[k]) delete C[k].first_comment; renderPrev(); });
    renderFc(); renderIg();
    box.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{ pvIdx.instagram=Math.max(0,Math.min(media.length-1,(pvIdx.instagram||0)+(+b.dataset.nav))); renderPrev(); }); }
  // ----- 📸 Instagram: співавтори -----
  function collabList(){ const v=C.instagram&&C.instagram.collaborators; return Array.isArray(v)?v:[]; }
  function parseCollab(str){ const ok=[],bad=[];
    String(str||'').split(/[\s,;]+/).forEach(x=>{ const u=x.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i,'').replace(/[/?#].*$/,'').replace(/^@/,'').toLowerCase(); if(!u) return;
      if(!/^[a-z0-9._]{1,30}$/.test(u)){ bad.push(x.trim()); return; } if(!ok.includes(u)) ok.push(u); });
    return {ok:ok.slice(0,3),bad,extra:ok.slice(3)}; }
  function renderIg(){ const box=ov.querySelector('#cmpIgBox'); if(!box) return;
    const on=!!(C.instagram&&C.instagram.on)&&!isStory(); box.style.display=on?'':'none'; if(!on) return;
    const r=parseCollab(ov.querySelector('#cmpCollab').value), noAlt=media.filter(m=>m.kind!=='video'&&!m.alt_text).length;
    ov.querySelector('#cmpCollabHint').innerHTML=(r.ok.length?'Запрошення отримають: '+r.ok.map(u=>'@'+esc(u)).join(', ')+' - після згоди пост зʼявиться і в їхніх профілях.':'Співавтори - необовʼязково.')
      +(r.bad.length?' <span style="color:var(--danger)">⚠ не схоже на нік: '+esc(r.bad.join(', '))+'</span>':'')
      +(r.extra.length?' <span style="color:var(--danger)">⚠ Instagram приймає до 3 - зайві: @'+esc(r.extra.join(', @'))+'</span>':'')
      +(noAlt&&!isVideo()?' · Опис фото для незрячих - кнопка ALT на фото в «Медіа».':''); }
  // ----- 🎬 YouTube і TikTok: як вийде відео -----
  // TikTok перед прямою публікацією вимагає: показати, хто публікує (нік), «Хто бачить» без типового
  // значення, коментарі/Duet/Stitch вимкнені, поки їх не ввімкнуть (а вимкнене автором у TikTok - сіре),
  // позначку реклами і згоду з Music Usage Confirmation. Без обраного «Хто бачить» відео йде в чернетки
  // TikTok - туди його можна надіслати завжди, решту людина обере в застосунку.
  // що заважає опублікувати в TikTok/YouTube саме так (текст для людини) - перевіряємо ДО публікації й планування
  function vidBlock(){
    if(vOn('tiktok')&&TT_CANT_POST.includes(ttInfoCode)) return 'TikTok: '+ttErrText()+L(' Зніми TikTok із цього поста або спробуй пізніше.','');
    if(vOn('tiktok')&&ttMode()==='direct'){ const t=C.tiktok||{};
      if(!t.privacy) return L('TikTok: обери «Хто бачить» (або «У чернетки TikTok») - TikTok не дозволяє обирати це за людину','TikTok: choose who can view this video (or send it to TikTok drafts) - TikTok does not allow choosing this for you');
      if(ttDisclose&&!t.your_brand&&!t.branded) return L('TikTok: вкажи, кого рекламує відео (тебе, інший бренд чи обох), або зніми «Розкрити комерційний вміст»','TikTok: you need to indicate if your content promotes yourself, a third party, or both');
      if(t.branded&&t.privacy==='SELF_ONLY') return L('TikTok: брендований контент не може бути видно «Лише мені» - обери інше «Хто бачить»','TikTok: branded content visibility cannot be set to private');
      const mx=ttInfo&&ttInfo.maxDurationSec, d=Number((media[0]||{}).duration)||0;
      if(mx&&d>mx+0.5) return L('TikTok цього акаунта приймає відео до '+fmtDur(mx)+', а тут '+fmtDur(d)+' - вріж відео або зніми TikTok','TikTok: this account can post videos up to '+fmtDur(mx)+' long, this one is '+fmtDur(d)); }
    return ''; }
  function renderYt(){ const box=ov.querySelector('#cmpYtBox'); if(!box) return; const show=vOn('youtube'); box.style.display=show?'':'none'; if(!show) return;
    const y=C.youtube=C.youtube||{on:true}; const v=media[0]||{}, d=Number(v.duration)||0;
    const shorts=v.width&&v.height&&v.height>=v.width&&d>0&&d<=180;
    const chName=ChanStatus.video&&ChanStatus.video.youtube?ChanStatus.video.youtube.name:'';
    box.innerHTML='<div class="vnh">▶️ YOUTUBE'+(chName?' · <span>'+esc(chName)+'</span>':'')+' <span class="qh" title="'+esc(L('Відео піде на канал YouTube: вертикальне до 3 хв YouTube сам показує як Shorts. Опис - текст поста для YouTube.','The video goes to your YouTube channel; YouTube shows vertical videos up to 3 min as Shorts. The description is the post text for YouTube.'))+'">?</span></div>'
      +'<input id="ytTitle" class="txt" maxlength="100" style="margin-top:6px;font-size:13px">'
      +'<div class="vnrow"><label>'+L('Хто бачить','Visibility')+' <select id="ytPriv" class="txt">'+Object.keys(YT_PRIV).map(k=>'<option value="'+k+'"'+((y.privacy||'public')===k?' selected':'')+'>'+esc(ytPrivName(k))+'</option>').join('')+'</select></label></div>'
      +'<div class="vnrow">'+L('Відео для дітей?','Made for kids?')+' <label><input type="radio" name="ytKids" value="0"'+(y.kids?'':' checked')+'> '+L('Ні','No, it’s not made for kids')+'</label><label><input type="radio" name="ytKids" value="1"'+(y.kids?' checked':'')+'> '+L('Так, для дітей','Yes, it’s made for kids')+'</label> <span class="qh" title="'+esc(L('Вимога YouTube (закон COPPA): «для дітей» вимикає коментарі й персоналізовану рекламу під відео. Обирай «Так», лише якщо відео справді зроблене для дітей.','YouTube requirement (COPPA): “made for kids” turns off comments and personalized ads on the video.'))+'">?</span></div>'
      +'<label class="vnrow"><input type="checkbox" id="ytAi"'+(y.ai?' checked':'')+'> 🤖 '+L('Позначка «змінений чи синтетичний вміст»','Altered or synthetic content')+' <span class="qh" title="'+esc(L('YouTube просить позначати реалістичний вміст, створений чи змінений AI: синтетичний голос, згенеровані обличчя чи сцени, що виглядають справжніми. Монтаж з AI-голосом ставить її сам.','YouTube asks to label realistic content made or changed with AI (synthetic voice, generated faces or scenes that look real).'))+'">?</span></label>'
      +'<div class="vnmuted">'+(shorts?L('▶️ Буде Shorts (вертикальне, до 3 хв).','▶️ This will be a Short (vertical, up to 3 min).'):L('▶️ Буде звичайним відео: Shorts - лише вертикальне до 3 хв.','▶️ This will be a regular video: Shorts are vertical and up to 3 min.'))+L(' Якщо Holos ще не пройшов аудит YouTube, YouTube зробить відео приватним - про це скаже результат публікації.',' Until Holos passes the YouTube audit, YouTube makes videos uploaded through the API private - the result will say so.')+'</div>';
    const ti=box.querySelector('#ytTitle'); ti.value=y.title||''; const tf=ytTitleFrom(textOf('youtube'))||L('перший рядок тексту','the first line of the text'); ti.placeholder=L('Назва відео (порожньо - «'+tf+'»)','Video title (empty - “'+tf+'”)');
    ti.addEventListener('input',()=>{ const x=ti.value.replace(/[<>]/g,''); if(x.trim()) y.title=x; else delete y.title; renderPrev(); });
    box.querySelector('#ytPriv').onchange=(e)=>{ y.privacy=e.target.value; renderPrev(); };
    box.querySelectorAll('[name=ytKids]').forEach(r=>r.onchange=()=>{ y.kids=r.value==='1'; });
    box.querySelector('#ytAi').onchange=(e)=>{ y.ai=e.target.checked; }; }
  // Блок TikTok - за правилами TikTok для прямої публікації (Content Sharing Guidelines): нік автора з
  // creator_info, «Хто бачить» з варіантів TikTok без типового, коментарі/Duet/Stitch не позначені (вимкнене
  // автором - сіре), «Розкрити комерційний вміст» вимкнено типово, «Мій бренд» → «Promotional content»,
  // «Брендований контент» → «Paid partnership» і не буває «Лише я» (тоді він сірий), згода з Music Usage
  // Confirmation (+ Branded Content Policy) перед кнопкою і «TikTok обробляє кілька хвилин». Англійською
  // (?review=tiktok) - словами самого TikTok: так рецензент упізнає кожен пункт.
  function renderTt(){ const box=ov.querySelector('#cmpTtBox'); if(!box) return; const show=vOn('tiktok'); box.style.display=show?'':'none'; if(!show) return;
    const t=C.tiktok=C.tiktok||{on:true};
    const head='<div class="vnh">🎵 TIKTOK <span class="qh" title="'+esc(L('Одразу - пост виходить сам із цими налаштуваннями. Чернетка - відео чекатиме в застосунку TikTok, і ти опублікуєш його сам.','Post now: the video is posted with these settings. Send to TikTok drafts: the video waits in the TikTok app and you post it there yourself.'))+'">?</span></div>';
    if(!ttInfo){ box.innerHTML=head+'<div class="vnmuted">'+L('питаю TikTok, хто публікує…','Asking TikTok which account will post…')+'</div>'; loadTtInfo(false); return; }
    const info=ttInfo, can=ttCanDirect(), mode=ttMode(), d=Number((media[0]||{}).duration)||0;
    const opts=(info.privacyOptions&&info.privacyOptions.length)?info.privacyOptions:Object.keys(TT_PRIV);
    const nick=info.nickname||(ChanStatus.video&&ChanStatus.video.tiktok&&ChanStatus.video.tiktok.name)||'', un=info.username||(ChanStatus.video&&ChanStatus.video.tiktok&&ChanStatus.video.tiktok.username)||'';
    let h=head+'<div class="vnwho">'+(info.avatarUrl?'<img src="'+esc(info.avatarUrl)+'" alt="">':'')+L('Публікує: ','Posting to TikTok as ')+'<b>'+esc(nick||'TikTok')+'</b>'+(un?' <span>@'+esc(un)+'</span>':'')+'</div>';
    if(ttInfoErr) h+='<div class="vnerr">⚠ '+esc(ttErrText())+' <a href="#" id="ttRetry">'+L('↻ ще раз','↻ Try again')+'</a></div>';
    h+='<div class="vnrow"><label'+(can?'':' class="off" title="'+esc(L('Пряма публікація для Holos ще не ввімкнена','Direct posting is not available for this account yet'))+'"')+'><input type="radio" name="ttMode" value="direct"'+(mode==='direct'?' checked':'')+(can?'':' disabled')+'> '+L('Опублікувати одразу','Post now')+'</label><label><input type="radio" name="ttMode" value="draft"'+(mode==='draft'?' checked':'')+'> '+L('У чернетки TikTok','Send to TikTok drafts')+'</label></div>';
    if(!can&&!ttInfoErr) h+='<div class="vnmuted">'+L('Пряма публікація для Holos у TikTok ще не ввімкнена - поки відео йде в чернетки TikTok.','Direct posting is not available for this account yet, so the video goes to your TikTok drafts.')+'</div>';
    if(mode==='direct'){ const selfOnly=t.privacy==='SELF_ONLY';
      h+='<div class="vnrow"><label>'+L('Хто бачить','Who can view this video')+' <select id="ttPriv" class="txt"><option value="">'+L('- обери -','Select')+'</option>'+opts.map(o=>'<option value="'+esc(o)+'"'+(t.privacy===o?' selected':'')+(t.branded&&o==='SELF_ONLY'?' disabled':'')+'>'+esc(ttPrivName(o))+(t.branded&&o==='SELF_ONLY'?L(' (не для брендованого)',' (not for branded content)'):'')+'</option>').join('')+'</select></label></div>';
      const tog=(id,key,label,dis)=>'<label'+(dis?' class="off" title="'+esc(L('Вимкнено в налаштуваннях твого TikTok','Turned off in your TikTok settings'))+'"':'')+'><input type="checkbox" id="'+id+'"'+(t[key]&&!dis?' checked':'')+(dis?' disabled':'')+'> '+label+'</label>';
      h+='<div class="vnrow">'+L('Дозволити:','Allow users to:')+' '+tog('ttCm','comment',L('коментарі','Comment'),info.commentDisabled)+tog('ttDu','duet','Duet',info.duetDisabled)+tog('ttSt','stitch','Stitch',info.stitchDisabled)+'</div>';
      if(info.commentDisabled||info.duetDisabled||info.stitchDisabled) h+='<div class="vnmuted">'+L('Сіре вимкнено в налаштуваннях твого TikTok - увімкнути можна лише там.','Greyed out options are turned off in your TikTok privacy settings and can only be turned on in TikTok.')+'</div>';
      h+='<label class="vnrow"><input type="checkbox" id="ttDisc"'+(ttDisclose?' checked':'')+'> '+L('Розкрити комерційний вміст (реклама)','Disclose video content')+'</label>'
        +'<div class="vnmuted" style="margin-left:22px">'+L('Увімкни, якщо відео рекламує товари чи послуги в обмін на щось цінне: тебе, твій бізнес, інший бренд чи все разом.','Turn on to disclose that this video promotes goods or services in exchange for something of value. Your video could promote yourself, a third party, or both.')+'</div>';
      if(ttDisclose) h+='<div class="vnsub">'
        +'<label><input type="checkbox" id="ttOwn"'+(t.your_brand?' checked':'')+'> <span><b>'+L('Мій бренд','Your brand')+'</b><small>'+L('Рекламуєш себе чи власний бізнес - TikTok віднесе відео до Brand Organic.','You are promoting yourself or your own business. This video will be classified as Brand Organic.')+'</small></span></label>'
        +'<label'+(selfOnly?' class="off" title="'+esc(L('Брендований контент не може бути видно «Лише мені»','Branded content visibility cannot be set to private'))+'"':'')+'><input type="checkbox" id="ttBr"'+(t.branded&&!selfOnly?' checked':'')+(selfOnly?' disabled':'')+'> <span><b>'+L('Брендований контент','Branded content')+'</b><small>'+L('Рекламуєш інший бренд чи третю сторону (оплачена співпраця) - TikTok віднесе відео до Branded Content.','You are promoting another brand or a third party. This video will be classified as Branded Content.')+'</small></span></label>'
        +(selfOnly?'<div class="vnmuted">'+L('Брендований контент не може бути видно «Лише мені» - щоб його позначити, обери інше «Хто бачить».','Branded content visibility cannot be set to private.')+'</div>':'')
        +((!t.your_brand&&!t.branded)?'<div class="vnerr">'+L('Вкажи, кого рекламує відео: тебе, інший бренд чи обох - або зніми «Розкрити комерційний вміст».','You need to indicate if your content promotes yourself, a third party, or both.')+'</div>'
          :'<div class="vnlabel">'+L('TikTok позначить відео як «'+(t.branded?'Paid partnership':'Promotional content')+'»','Your video will be labeled as “'+(t.branded?'Paid partnership':'Promotional content')+'”')+'</div>')+'</div>';
      h+='<label class="vnrow"><input type="checkbox" id="ttAi"'+(t.ai?' checked':'')+'> 🤖 '+L('Створено з AI (AI-голос, згенеровані кадри)','AI-generated content')+'</label>';
      if(info.maxDurationSec&&d>info.maxDurationSec+0.5) h+='<div class="vnerr">⚠ '+L('цей акаунт TikTok приймає відео до '+fmtDur(info.maxDurationSec)+', а тут '+fmtDur(d),'This TikTok account can post videos up to '+fmtDur(info.maxDurationSec)+' long, this one is '+fmtDur(d))+'</div>';
      const muc='<a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener">Music Usage Confirmation</a>', bcp='<a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noopener">Branded Content Policy</a>';
      h+='<div class="vnlegal">'+L('Публікуючи, ти погоджуєшся з '+(t.branded?bcp+' і ':'')+muc+' TikTok. Після публікації TikTok обробляє відео кілька хвилин - посилання зʼявиться, щойно він закінчить.',
        'By posting, you agree to TikTok’s '+(t.branded?bcp+' and ':'')+muc+'. After you post, it may take a few minutes for TikTok to process the video before it appears on your profile.')+'</div>';
    } else h+='<div class="vnmuted">'+L('Відео прийде в TikTok чернеткою (сповіщення в застосунку чи Профіль → Чернетки): там обереш, хто бачить, і натиснеш «Опублікувати». Підпис TikTok у чернетку не переносить - ','The video arrives in your TikTok inbox as a draft (you get a notification in the TikTok app): open it there, choose who can view it and tap Post. TikTok does not carry the caption over - ')+'<button class="dashbtn" id="ttCopy">'+L('⧉ Копіювати підпис','⧉ Copy caption')+'</button></div>';
    box.innerHTML=h;
    const on=(id,fn)=>{ const el=box.querySelector(id); if(el) el.onchange=fn; };
    box.querySelectorAll('[name=ttMode]').forEach(r=>r.onchange=()=>{ t.mode=r.value; renderTt(); renderPrev(); });
    // «Лише я» і брендований контент несумісні: обрали «Лише я» - брендований сірий (і знятий)
    on('#ttPriv',(e)=>{ if(e.target.value) t.privacy=e.target.value; else delete t.privacy; if(t.privacy==='SELF_ONLY'&&t.branded) delete t.branded; renderTt(); renderPrev(); });
    on('#ttCm',(e)=>{ t.comment=e.target.checked; }); on('#ttDu',(e)=>{ t.duet=e.target.checked; }); on('#ttSt',(e)=>{ t.stitch=e.target.checked; });
    on('#ttDisc',(e)=>{ ttDisclose=e.target.checked; if(!ttDisclose){ delete t.your_brand; delete t.branded; } renderTt(); renderPrev(); });
    on('#ttOwn',(e)=>{ t.your_brand=e.target.checked; renderTt(); renderPrev(); });
    on('#ttBr',(e)=>{ t.branded=e.target.checked; if(t.branded&&t.privacy==='SELF_ONLY') delete t.privacy; renderTt(); renderPrev(); });
    on('#ttAi',(e)=>{ t.ai=e.target.checked; });
    const rt=box.querySelector('#ttRetry'); if(rt) rt.onclick=(e)=>{ e.preventDefault(); ttInfo=null; ttInfoErr=''; ttInfoCode=''; loadTtInfo(true); renderTt(); };
    const cp=box.querySelector('#ttCopy'); if(cp) cp.onclick=()=>{ try{ navigator.clipboard.writeText(textOf('tiktok')); setMsg(L('підпис для TikTok скопійовано ✓','Caption copied ✓'),'var(--brand)'); }catch(e){ setMsg(L('не вдалося скопіювати - виділи текст вручну','Could not copy - select the text manually'),'var(--danger)'); } }; }
  function renderVid(){ renderYt(); renderTt(); }
  // ----- 💬 перший коментар -----
  // свій текст мережі (рядок, порожній = без коментаря тут) або спільний; у сторіс і Telegram - нема
  function fcOwn(k){ return !!(C[k]&&typeof C[k].first_comment==='string'); }
  function fcOf(k){ if(!FC_NETS.includes(k)||isStory()) return ''; return String(fcOwn(k)?C[k].first_comment:fcMaster).trim(); }
  // 💬 коментар іде під КОЖНОЮ публікацією мережі (кілька акаунтів - кілька коментарів, кожен від свого)
  function fcList(k){ return sentTo.filter(x=>x.net===k&&x.comment).map(x=>({name:accName(k,x.account),cs:x.comment})); }
  // один підсумок мережі: збій важить більше за очікування, очікування - більше за «✓»
  function fcAgg(k){ const l=fcList(k); if(!l.length) return null; const pre=(x)=>l.length>1?x.name+': ':'';
    const bad=l.find(x=>x.cs.status==='failed'); if(bad) return {...bad.cs,error:pre(bad)+(bad.cs.error||'')};
    const wait=l.find(x=>x.cs.status!=='sent'); if(wait) return {...wait.cs,error:wait.cs.error?pre(wait)+wait.cs.error:wait.cs.error};
    return {status:'sent'}; }
  function fcStateHtml(cs){ if(!cs) return '';
    if(cs.status==='sent') return '<span style="color:var(--brand);font-weight:700">✓ опубліковано</span>';
    if(cs.status==='failed') return '<span style="color:var(--danger)">⚠ не вийшов: '+esc(cs.error||'')+'</span>';
    return '<span style="color:var(--amber)">⏳ '+(cs.error?('повторимо'+(cs.due_at?' о '+locHM(cs.due_at):'')+': '+esc(cs.error)):'надсилається…')+'</span>'; }
  // коментар у прев'ю мережі - так, як його побачать під постом
  function pvFc(k,av){
    if(isStory()) return '';
    if(!FC_NETS.includes(k)) return !fcMaster.trim()?'':k==='telegram'?'<div class="pv-fc-off">'+L('💬 у Telegram коментар не піде: коментарі каналу живуть в окремій групі обговорення, бот туди не пише','💬 No first comment in Telegram: channel comments live in a separate discussion group')+'</div>'
      :k==='tiktok'?'<div class="pv-fc-off">'+L('💬 у TikTok коментар не піде: TikTok коментарів через API не приймає','💬 No first comment on TikTok: Holos does not post comments to TikTok')+'</div>'
      :k==='youtube'?'<div class="pv-fc-off">'+L('💬 у YouTube коментар не піде: для цього YouTube вимагає ще один дозвіл','💬 No first comment on YouTube: it needs another YouTube permission')+'</div>':'';
    const own=fcOwn(k), t=fcOf(k), cs=fcAgg(k), per=fcList(k);
    if(!t&&!own&&!cs) return '';
    // кілька акаунтів: стан коментаря під кожним постом окремо
    const lim=FC_MAX[k], st=per.length>1?per.map(x=>esc(x.name)+' '+(x.cs.status==='sent'?'✓':x.cs.status==='failed'?'⚠':'⏳')).join(' · '):fcStateHtml(cs);
    const bubble=t
      ?'<div class="pv-fc"><span class="phone-av">'+esc(av)+'</span><div class="pv-fc-t"><b>'+esc(pvUser(k))+'</b>'+(k==='threads'?' · відповідь':'')+'<br>'+esc(t)
        +(t.length>lim?'<div style="color:var(--danger);font-size:10.5px">'+t.length+'/'+lim+' - задовгий для '+netName(k)+'</div>':'')
        +(st?'<div style="font-size:10.5px;margin-top:2px">💬 '+st+'</div>':'')+'</div></div>'
      :'<div class="pv-fc-off">💬 без першого коментаря в '+netName(k)+(st?' · '+st:'')+'</div>';
    // керування - лише поки коментар цієї мережі ще не під постом
    const acts=(cs&&cs.status==='sent')?'':'<div class="pv-fc-act">'+(own
      ?'<a data-fcreset="'+k+'">↺ як у всіх мережах</a>'+(t?'<a data-fcedit="'+k+'">✎ змінити</a>':'')
      :(fcMaster.trim()?'<a data-fcedit="'+k+'">✎ свій текст для '+netName(k)+'</a><a data-fcoff="'+k+'">✕ без коментаря тут</a>':''))+'</div>';
    return bubble+acts; }
  // ліва панель: куди піде, лічильник, дозвіл Meta, «надіслати» для вже опублікованого
  function renderFc(){ const box=ov.querySelector('#cmpFcBox'); if(!box) return;
    if(isStory()){ box.style.display='none'; return; } box.style.display='';
    const sel=NETS.map(n=>n[0]).filter(k=>C[k]&&C[k].on);
    const withMaster=sel.filter(k=>FC_NETS.includes(k)&&!fcOwn(k));
    const cnt=ov.querySelector('#cmpFcCnt'), m=fcMaster.trim();
    if(cnt){ if(m&&withMaster.length){ const k=withMaster.reduce((a,b)=>FC_MAX[a]<=FC_MAX[b]?a:b); cnt.textContent=m.length+'/'+FC_MAX[k]+' ('+netName(k)+')'; cnt.style.color=m.length>FC_MAX[k]?'var(--danger)':'var(--faint)'; } else cnt.textContent=''; }
    ov.querySelector('#cmpFcNets').innerHTML=sel.map(k=>{
      if(!FC_NETS.includes(k)) return m?'<span class="fcchip off" title="'+(k==='tiktok'?'TikTok коментарів через API не приймає':k==='youtube'?'Коментар у YouTube потребує окремого дозволу - поки без нього':'Коментарі каналу Telegram живуть в окремій групі обговорення - бот туди не пише')+'">'+netName(k)+'</span>':'';
      const cs=fcAgg(k), t=fcOf(k), own=fcOwn(k);
      if(cs&&cs.status==='sent') return '<span class="fcchip ok" title="Коментар уже під постом">💬✓ '+netName(k)+'</span>';
      if(cs&&cs.status==='failed') return '<span class="fcchip bad" title="'+esc(cs.error||'')+'">⚠ '+netName(k)+'</span>';
      if(!t) return (m||own)?'<span class="fcchip off" title="У цій мережі без коментаря">'+netName(k)+'</span>':'';
      return '<span class="fcchip" title="'+(own?'свій текст для цієї мережі':'спільний текст')+'">'+(own?'✎ ':'✓ ')+netName(k)+(k==='threads'?' (відповіддю)':'')+'</span>'; }).join('');
    let html='';
    const needMeta=sel.filter(k=>(k==='instagram'||k==='facebook')&&fcOf(k)&&!(fcAgg(k)&&fcAgg(k).status==='sent'));
    if(needMeta.length&&metaInfo&&metaInfo.extras&&metaInfo.extras.comments===false)
      html+='<div style="color:var(--amber)">⚠ '+needMeta.map(netName).join(' і ')+' ще не дали дозволу на коментарі: пост вийде, а коментар - ні. <a href="#" data-fcperm="1" style="color:var(--brand)">💬 Дозволити коментарі</a></div>';
    // пост уже вийшов, а коментаря нема (дописали пізніше, не було дозволу, збій) - можна надіслати
    // (по кожній публікації: пост вийшов двома акаунтами - коментар потрібен під обома)
    const missing=sentTo.filter(x=>FC_NETS.includes(x.net)&&fcOf(x.net)&&!(x.comment&&(x.comment.status==='sent'||x.comment.status==='sending')));
    if(missing.length) html+='<div style="margin-top:6px"><button class="dashbtn" id="cmpFcSend">↻ Надіслати коментар ('+[...new Set(missing.map(x=>netName(x.net)+(multi(x.net)?' · '+accName(x.net,x.account):'')))].join(', ')+')</button></div>';
    const st=ov.querySelector('#cmpFcState'); st.innerHTML=html;
    const pb=st.querySelector('[data-fcperm]'); if(pb) pb.onclick=(e)=>{ e.preventDefault(); connectPopup('/api/integrations/meta/connect?add=comments'); };
    const sb=st.querySelector('#cmpFcSend'); if(sb) sb.onclick=sendComments; }
  // поки коментар «надсилається» (а не чекає запланованого повтору) - перечитуємо стан, до ~45 с
  async function pollComments(){
    for(let i=0;i<15;i++){ let st=null; try{ st=await api('/posts/'+postId+'/publish-state'); }catch(e){ return; }
      cmStates=st.comments||[]; if(st.sentTo) sentTo=st.sentTo; if(st.links) sentLinks=st.links; renderPrev();
      if(!cmStates.some(x=>x.status==='sending'||(x.status==='pending'&&!x.error))) return;
      await new Promise(r=>setTimeout(r,3000)); } }
  async function sendComments(){ const b=ov.querySelector('#cmpFcSend'); if(b) b.disabled=true; setMsg('💬 надсилаю коментар…');
    try{ await saveDraft(); const r=await api('/posts/'+postId+'/first-comment/send',{method:'POST'});
      if(!r.queued||!r.queued.length){ setMsg('нема чого надсилати'+(r.sent&&r.sent.length?' (коментар уже під постом)':''),'var(--muted)'); return; }
      await pollComments();
      const bad=sentTo.filter(x=>r.queued.includes(x.net)&&x.comment&&x.comment.status!=='sent');
      setMsg(bad.length?'⚠ '+bad.map(x=>netName(x.net)+(multi(x.net)?' · '+accName(x.net,x.account):'')+': '+(x.comment.error||'ще надсилається')).join('; '):'💬 коментар під постом ✓', bad.length?'var(--danger)':'var(--brand)');
    }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } finally{ renderPrev(); } }
  const collabIn=ov.querySelector('#cmpCollab'); collabIn.value=collabList().map(u=>'@'+u).join(', ');
  collabIn.addEventListener('input',()=>{ const r=parseCollab(collabIn.value); C.instagram=C.instagram||{on:false};
    if(r.ok.length) C.instagram.collaborators=r.ok; else delete C.instagram.collaborators; renderPrev(); });
  const fcTa=ov.querySelector('#cmpFc'); fcTa.value=fcMaster; fcTa.addEventListener('input',()=>{ fcMaster=fcTa.value; renderPrev(); });
  ov.querySelector('#cmpFcHash').onclick=async(e)=>{ const b=e.target; b.disabled=true; setMsg('# добираю хештеги в коментар…'); aiBusy('# Добираю хештеги…');
    try{ const r=await api('/posts/'+postId+'/hashtags',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:master})}); const tags=(r.hashtags||[]).join(' ');
      if(tags){ fcMaster=(fcMaster.trim()?fcMaster.trimEnd()+'\n':'')+tags; fcTa.value=fcMaster; renderPrev(); setMsg('хештеги - у першому коментарі ✓','var(--brand)'); } else setMsg('не знайшлося тегів'); }
    catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } finally{ b.disabled=false; aiDone(); } };
  txt.addEventListener('input',()=>{ master=txt.value; renderPrev(); });
  ov.querySelector('#cmpRubric').onchange=(e)=>{ rubric=e.target.value; };
  renderChips(); renderMedia(); renderPrev();
  // чи дав Meta дозвіл на коментарі (для попередження ДО публікації); оновлюється, щойно людина дала
  // дозвіл у вікні Meta просто з композера
  onMeta=()=>api('/integrations/meta').then(x=>{ metaInfo=x; renderFc(); }).catch(()=>{});
  onMeta(); document.addEventListener('kg-meta',onMeta);
  // ----- дії: хештеги / фото / переписати -----
  ov.querySelector('#cmpHash').onclick=async(e)=>{ const b=e.target; b.disabled=true; setMsg('# добираю хештеги…'); aiBusy('# Добираю хештеги…'); try{ const r=await api('/posts/'+postId+'/hashtags',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:master})}); const tags=(r.hashtags||[]).join(' '); if(tags){ master=(master.trimEnd()+'\n\n'+tags); txt.value=master; renderPrev(); setMsg('готово ✓','var(--brand)'); } else setMsg('не знайшлося тегів'); }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } finally{ b.disabled=false; aiDone(); } };
  ov.querySelector('#cmpRewrite').onclick=async(e)=>{ const instruction=prompt('Що змінити? (порожньо = переписати іншими словами, голос збережеться)'); if(instruction===null) return; const b=e.target; b.disabled=true; setMsg('✍ переписую…'); aiBusy('✍ Переписую пост…'); try{ await api('/posts/'+postId,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:master})}); const r=await api('/posts/'+postId+'/regenerate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({instruction})}); master=r.content||master; txt.value=master; renderPrev(); if(r.unscheduled) opts.slotId=null; setMsg(r.unscheduled?'готово ✓ Текст новий, тож пост знято з розкладу - заплануй знову':'готово ✓','var(--brand)'); rememberVoiceRule(instruction); }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } finally{ b.disabled=false; aiDone(); } };
  ov.querySelector('#cmpHook').onclick=async(e)=>{ const b=e.target; b.disabled=true; setMsg('🪝 шукаю кульмінацію…'); aiBusy('🪝 Складаю 3 варіанти відкриття з кульмінації…');
    try{ const r=await api('/posts/'+postId+'/hooks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:master})});
      const hooks=[...(r.hooks||[])]; if(r.soft) hooks.push(r.soft);
      if(!hooks.length){ setMsg('не вдалося скласти варіанти','var(--danger)'); return; }
      const hv=document.createElement('div'); hv.className='modal'; hv.style.zIndex='90'; // понад композером (.cmp-ov z-index:80)
      hv.innerHTML='<div class="modal-card" style="max-width:540px;padding:20px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:16px">🪝 Обери відкриття</b><button class="icon" id="hkX" style="margin-left:auto">✕</button></div>'
        +(r.culmination?'<div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">💎 Кульмінація матеріалу: <b style="color:var(--ink2)">'+esc(r.culmination)+'</b></div>':'')
        +hooks.map((h,i)=>'<div class="card" data-h="'+i+'" style="cursor:pointer;margin-bottom:8px;padding:12px 14px;font-size:13.5px;line-height:1.5">'+(r.soft&&i===hooks.length-1?'<span class="ptag" style="margin-right:6px">🕊 м\'який місток</span>':'')+esc(h)+'</div>').join('')
        +((r.remove&&r.remove.length)?'<div style="font-size:12px;color:var(--danger);margin-top:8px">✂ Видалити з тексту (хук-артефакти): '+r.remove.map(x=>'«'+esc(x)+'»').join(', ')+'</div>':'')
        +'<div class="hint">Клік замінює перший абзац поста. Поточний перший рядок зникне.</div></div>';
      document.body.appendChild(hv); const hclose=()=>hv.remove();
      hv.addEventListener('click',ev=>{ if(ev.target===hv) hclose(); }); hv.querySelector('#hkX').onclick=hclose;
      hv.querySelectorAll('[data-h]').forEach(c=>c.onclick=()=>{ const h=hooks[+c.dataset.h]; const parts=master.split('\n\n'); parts[0]=h; master=parts.join('\n\n'); txt.value=master; renderPrev(); hclose(); setMsg('гачок замінено ✓ (не забудь зберегти)','var(--brand)'); });
      setMsg('');
    }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } finally{ b.disabled=false; aiDone(); } };
  ov.querySelector('#cmpAudit').onclick=async(e)=>{ const b=e.target; b.disabled=true; setMsg('🔍 шукаю AI-сліди…'); aiBusy('🔍 Шукаю сліди AI у тексті…');
    let busy=true; // лічильник банера: гасимо рівно те, що запалили (відмова в confirm гасила двічі)
    try{ const r=await api('/posts/'+postId+'/ai-audit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:master})}); const f=r.findings||[];
      if(!f.length){ setMsg('чисто - слідів AI не знайдено ✓','var(--brand)'); return; }
      aiDone(); busy=false;
      const doFix=confirm('🔍 Знайдено AI-слідів: '+f.length+'\n\n'+f.map(x=>'• '+x.pattern+': «'+x.quote+'»').join('\n')+'\n\n🧹 Виправити точково? (замінюються ЛИШЕ знайдені фрагменти, решта тексту не рухається)');
      if(!doFix){ setMsg('знайдено слідів: '+f.length+' (не виправлено)','var(--danger)'); return; }
      setMsg('🧹 точкова правка (до 2 проходів)…'); aiBusy('🧹 Точково прибираю AI-сліди…'); busy=true;
      const rr=await api('/posts/'+postId+'/deai-fix',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:master})});
      master=rr.content||master; txt.value=master; renderPrev();
      setMsg((rr.remaining&&rr.remaining.length)?('прибрано; лишилось слідів: '+rr.remaining.length+' (запусти ще раз)'):'сліди прибрано, текст чистий ✓','var(--brand)');
    }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } finally{ b.disabled=false; if(busy) aiDone(); } };
  // обкладинку міняє фото-редактор: перечитуємо список кадрів (кадри каруселі лишаються на місці)
  ov.querySelector('#cmpPhoto').onclick=()=>{ if(isVideo()&&!confirm('У пості відео. Замінити його фото?')) return;
    openPhotoTool(postId, full.image_prompt||'', async()=>{ try{ const f2=await api('/posts/'+postId+'/full'); setMedia(f2.media); }catch(_){ } renderMedia(); renderPrev(); }); };
  ov.querySelector('#cmpAddSlides').onclick=addSlides;
  ov.querySelector('#cmpVideo').onclick=async()=>{
    // у сторіс відео - просто ще один кадр (фото поруч можна)
    if(isStory()){ if(media.length>=10){ setMsg('у сторіс уже 10 кадрів','var(--danger)'); return; }
      const vid=await pickVideo(); if(!vid) return;
      setMsg('⚡ додаю відео-кадр…');
      try{ const r=await api('/posts/'+postId+'/slides',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mediaIds:[vid]})}); setMedia(r.media); renderMedia(); renderPrev(); setMsg('⚡ відео-кадр додано ✓','var(--brand)'); }
      catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); }
      return; }
    if(media.length&&!isVideo()&&!confirm('Відео замінить фото поста ('+media.length+'). Відео публікується окремим постом, без фото поруч. Продовжити?')) return;
    const id=await pickVideo(); if(!id) return;
    setMsg('🎬 ставлю відео…');
    try{ const r=await api('/posts/'+postId+'/video',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({mediaId:id})});
      setMedia(r.media); renderMedia(); renderPrev(); setMsg('🎬 відео в пості ✓','var(--brand)'); }
    catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } };
  const slTxt=ov.querySelector('#cmpSlidesTxt'); slTxt.value=slidesText; slTxt.addEventListener('input',()=>{ slidesText=slTxt.value; });
  const fmtSel=ov.querySelector('#cmpFormat');
  // перехід у сторіс вимикає мережі без сторіс (і вертає їх, якщо формат змінили назад)
  if(fmtSel) fmtSel.addEventListener('change',()=>{
    // знімок УСІХ мереж: повернення формату вертає рівно той вибір, що був до сторіс
    if(isStory()&&!storySnap){ storySnap={}; NETS.forEach(n=>{ storySnap[n[0]]=!!(C[n[0]]&&C[n[0]].on); });
      // WhatsApp сам не вмикаємо: у час публікації бот пише людині - це її свідомий вибір
      NETS.forEach(n=>{ const k=n[0]; if(sentSet.has(k)) return; if(STORY_NETS.includes(k)){ if(k!=='whatsapp'&&netConn(k,true)){ C[k]=C[k]||{text:''}; C[k].on=true; } else if(C[k]&&!netConn(k,true)) C[k].on=false; } else if(C[k]) C[k].on=false; }); }
    else if(!isStory()&&storySnap){ NETS.forEach(n=>{ const k=n[0]; if(sentSet.has(k)) return; if(storySnap[k]){ C[k]=C[k]||{text:''}; C[k].on=true; } else if(C[k]) C[k].on=false; }); storySnap=null; }
    renderChips(); renderMedia(); renderPrev(); renderCarBlock(); });
  ov.querySelector('#cmpCarBuild').onclick=async(e)=>{ const b=e.target; b.disabled=true; setMsg('🎨 збираю слайди…');
    try{ await saveDraft();
      const r=await api('/posts/'+postId+'/carousel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({theme:ov.querySelector('#cmpCarTheme').value,accent:ov.querySelector('#cmpCarAccent').value})});
      setMedia(r.media); if(typeof r.slides_text==='string'){ slidesText=r.slides_text; slTxt.value=slidesText; }
      if(r.captionChanged&&typeof r.content==='string'){ master=r.content; txt.value=master; NETS.forEach(n=>{ if(C[n[0]]&&typeof C[n[0]].text==='string') C[n[0]].text=''; }); }
      if(fmtSel&&!isStory()) fmtSel.value='carousel'; pvIdx.instagram=0; pvIdx.st_instagram=0; pvIdx.st_facebook=0; renderChips(); renderMedia(); renderPrev();
      setMsg('✓ '+r.count+' кадрів'+(isStory()?' сторіс':'')+(r.captionChanged?' · текст поста тепер підпис під каруселлю':'')+(r.truncated&&r.truncated.length?' · ⚠ на кадрах '+r.truncated.join(', ')+' текст обрізано - скороти їх':''),(r.truncated&&r.truncated.length)?'var(--danger)':'var(--brand)');
    }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } finally{ b.disabled=false; } };
  // ----- зберегти / адаптувати / публікувати / планувати -----
  async function saveDraft(){ const iv=ov.querySelector('#cmpIntent'), fv=ov.querySelector('#cmpFormat');
    await api('/posts/'+postId,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:master,rubric,intent:iv?iv.value:'',slides_text:slidesText,first_comment:fcMaster,...(fv?{format:fv.value}:{})})});
    savedMaster=master; savedFc=fcMaster;
    await api('/posts/'+postId+'/channels',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({channels:C})}); }
  ov.querySelector('#cmpSave').onclick=async(e)=>{ const b=e.target; b.disabled=true; setMsg('💾 зберігаю…'); try{ await saveDraft(); setMsg('чернетку збережено ✓','var(--brand)'); try{await loadStudioPosts();}catch(_){} }catch(err){ setMsg('⚠ '+err.message,'var(--danger)'); } finally{ b.disabled=false; } };
  // формат «Карусель», а кадрів ще нема: інакше сценарій «Слайд 1…Слайд 10» піде підписом під одним фото
  const carouselNotBuilt=()=>{ const fv=ov.querySelector('#cmpFormat'); return fv&&fv.value==='carousel'&&media.length<2; };
  const carGuard=()=>(isStory()&&!media.length)?confirm('У сторіс немає жодного кадру - публікація не вийде. Додай фото/відео або «🎨 Зібрати кадри».\n\nВсе одно продовжити?'):!carouselNotBuilt()||confirm('Це карусель, але кадрів ще не зібрано (є '+media.length+').\n\nНатисни «🎨 Зібрати слайди» - тоді сценарій стане кадрами, а текст поста підписом.\n\nОпублікувати як звичайний пост?');
  // «Facebook (Rozum.one)» - коли в публікації кілька акаунтів мережі, результат називає кожен
  const resLbl=(x)=>x.channel+(x.accountName?' ('+x.accountName+')':'');
  const onSent=(l,st)=>{ sentLinks=l; if(st&&st.comments) cmStates=st.comments; if(st&&st.sentTo) sentTo=st.sentTo; if(st&&st.accounts) sentAccs=st.accounts; renderChips(); renderPrev(); };
  // ⏳ TikTok обробляє відео кілька хвилин: поки композер відкритий, перечитуємо стан публікації - і
  // посилання на пост зʼявляється саме, без перевідкриття (до 6 хв, потім допише сторож на сервері)
  let procTimer=null;
  function watchProcessing(){ if(procTimer||!sentTo.some(x=>x.state==='processing')) return; const t0=Date.now();
    procTimer=setInterval(async()=>{
      if(!document.body.contains(ov)||Date.now()-t0>6*60*1000){ clearInterval(procTimer); procTimer=null; return; }
      try{ const st=await api('/posts/'+postId+'/publish-state'); (st.sent||[]).forEach(k=>sentSet.add(k)); onSent(st.links||{},st); }catch(e){}
      if(!sentTo.some(x=>x.state==='processing')){ clearInterval(procTimer); procTimer=null; } },8000); }
  watchProcessing();
  ov.querySelector('#cmpNow').onclick=async(e)=>{ const todo=NETS.map(n=>n[0]).filter(k=>C[k]&&C[k].on&&!netDone(k)); if(!todo.length){ setMsg('усі обрані канали вже опубліковано','var(--danger)'); return; } if(!carGuard()) return; const vb=vidBlock(); if(vb){ setMsg('⚠ '+vb,'var(--danger)'); return; } const b=e.target; b.disabled=true;
    try{
      // Авто-перепаковка мереж без власної версії - АЛЕ лише поки адаптацією не почала керувати
      // людина. Щойно юзер підлаштував (чи вернув ↺) хоч одну мережу вручну, прев'ю = істина:
      // мережі, які він лишив зі своїм текстом, їдуть саме зі своїм текстом.
      // у сторіс підпису немає - пакувати текст під мережі нема чого (і платити за це теж)
      // гілка Threads пакується з майстер-тексту на сервері (threadsSplit) - під 500 символів її не ріжемо
      // TikTok не пакуємо: туди йде рівно той підпис, що людина бачила в прев'ю (вимога TikTok)
      const missing=(C.manual_adapt||isStory())?[]:todo.filter(k=>k!=='tiktok'&&!hasOwn(k)&&!(k==='threads'&&C.threads&&C.threads.thread));
      if(missing.length){ setMsg('✨ пакую під канали…'); aiBusy('✨ Пакую пост під кожну мережу…');
        // ⚠️ aiBusy/aiDone - ЛІЧИЛЬНИК: без парного aiDone саме тут банер «Публікую в канали…»
        // лишався висіти назавжди, бо _aiN ніколи не падав до нуля (finally нижче гасить лише СВІЙ виклик)
        try{
          await api('/posts/'+postId,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:master})});
          const ra=await api('/posts/'+postId+'/adapt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({channels:missing})});
          // беремо ЛИШЕ новий текст для мереж, які пакували; вибір мереж і прапорці (гілка, нумерація)
          // лишаються локальні. Раніше тут копіювались УСІ збережені мережі - і пост ішов у мережу,
          // яку людина щойно вимкнула, а режим гілки губився
          missing.forEach(k=>{ const v=ra.channels&&ra.channels[k]; if(v&&v.text) C[k]={...(C[k]||{}),on:true,text:v.text}; }); renderPrev();
        } finally { aiDone(); } }
    }catch(_){ /* адаптація не критична - публікуємо майстер-текстом */ }
    setMsg('📣 публікую…'); aiBusy('📣 Публікую в канали…'); try{ await saveDraft(); const res=await runPublish(postId,setMsg); const sentRes=res.filter(x=>x.status==='sent'); const ok=sentRes.map(resLbl); const err=res.filter(x=>x.status==='error'); sentRes.forEach(x=>sentSet.add(x.channel)); await refreshSentState(postId,sentSet,onSent); renderChips(); renderPrev(); watchProcessing();
      // 💬 перший коментар: окремий рядок - пост уже в мережі, навіть якщо коментар ні
      const cm=res.filter(x=>x.comment); const cmBad=cm.filter(x=>x.comment.status!=='sent');
      const cmTxt=cm.length?(' · 💬 '+cm.map(x=>resLbl(x)+(x.comment.status==='sent'?' ✓':x.comment.status==='pending'?' ⏳':' ⚠')).join(', ')):'';
      // TikTok «ще обробляє» і «у чернетках» - не попередження, а що відбувається далі: ⏳ / 📥 замість ⚠
      const INFO_RX=/ще обробляє відео|відео в чернетках TikTok/;
      const noteAll=res.filter(x=>x.status==='sent'&&x.note);
      const infos=noteAll.filter(x=>INFO_RX.test(x.note)).map(x=>(/обробляє/.test(x.note)?'⏳ ':'📥 ')+x.note);
      const notes=noteAll.filter(x=>!INFO_RX.test(x.note)).map(x=>resLbl(x)+': '+x.note);
      setMsg((ok.length?'✓ '+ok.join(', '):'')+cmTxt+(infos.length?' · '+infos.join(' · '):'')+(err.length?' ⚠ '+err.map(x=>resLbl(x)+': '+x.error).join('; '):'')+(cmBad.length?' · коментар: '+cmBad.map(x=>resLbl(x)+': '+(x.comment.error||'надсилається')).join('; '):'')+(notes.length?' · ⚠ '+notes.join('; '):''), (err.length||cmBad.some(x=>x.comment.status==='failed'))?'var(--danger)':notes.length?'var(--amber)':'var(--brand)');
      if(cmStates.some(x=>x.status==='sending'||(x.status==='pending'&&!x.error))) pollComments(); if(ok.length&&!err.length) flash('Опубліковано ✓ Якщо пост залетить - 🔥 на картці дасть 5 кутів продовження'); try{await loadStudioPosts();}catch(_){} }catch(e2){ setMsg('⚠ '+e2.message,'var(--danger)');
      // навіть при збої частина мереж могла пройти - перечитуємо ФАКТИЧНИЙ стан, щоб інтерфейс
      // не показував «не опубліковано» на пості, який уже вийшов
      try{ await refreshSentState(postId,sentSet,onSent); }catch(_){ }
    } finally{ b.disabled=false; aiDone(); } };
  // ⏰ найкращий час з власної статистики: перша обрана мережа, по якій даних досить (кнопка - лише коли є що радити)
  loadBestTimes().then(()=>{ const bb=ov.querySelector('#cmpBest'); if(bb&&((BestT&&BestT.items)||[]).some(x=>x.times&&x.times.length)) bb.style.display=''; }).catch(()=>{});
  ov.querySelector('#cmpBest').onclick=()=>{ const on=NETS.map(n=>n[0]).filter(k=>C[k]&&C[k].on&&!netDone(k));
    for(const k of on){ const accs=C[k].accounts||[]; const ts=bestTimesFor(k,accs.length===1?accs[0]:accs.length?null:undefined); if(!ts.length) continue;
      const nb=nextBestLocal(ts); if(!nb) continue;
      ov.querySelector('#cmpDate').value=nb.date; ov.querySelector('#cmpTime').value=nb.time;
      setMsg('⏰ '+(AN_LABEL[k]||k)+': найкращий час з твоєї статистики - '+ts.join(', '),'var(--brand)'); return; }
    setMsg('для обраних мереж ще нема статистики, щоб радити час (треба 10+ постів, старших за 2 доби)','var(--muted)'); };
  ov.querySelector('#cmpSched').onclick=async(e)=>{ const d=ov.querySelector('#cmpDate').value, t=ov.querySelector('#cmpTime').value; if(!d||!t){ setMsg('вкажи дату й час','var(--danger)'); return; } const todo=NETS.map(n=>n[0]).filter(k=>C[k]&&C[k].on&&!netDone(k)); if(!todo.length){ setMsg('немає каналів для планування (усі вже опубліковано)','var(--danger)'); return; } if(!carGuard()) return; const vb=vidBlock(); if(vb){ setMsg('⚠ '+vb,'var(--danger)'); return; } const b=e.target; b.disabled=true; setMsg('🗓 зберігаю…'); const at=zonedToUTCISO(d,t); try{ await saveDraft(); if(opts.slotId){ await scheduleApi('/schedule/'+opts.slotId,'PUT',{scheduledAt:at}); } else { await scheduleApi('/schedule','POST',{postId,scheduledAt:at}); } setMsg('заплановано ✓ ('+todo.join(', ')+')','var(--brand)'); try{await loadPublish();}catch(_){} try{await loadStudioPosts();}catch(_){} setTimeout(close,1000); }catch(e2){ setMsg('⚠ '+e2.message,'var(--danger)'); b.disabled=false; } };
}
// двокроковий редактор фото поста: крок 1 - джерело (галерея/завантаження/генерація) + формат (кроп),
// крок 2 - текст на фото (шрифт/місце/фон, безкоштовне перенакладання) + перегенерація з коментарем
async function openPhotoTool(postId, initPrompt, onDone){
  let full={}; try{ full=await api('/posts/'+postId+'/full'); }catch(e){}
  let aspect=full.format==='story'?'9:16':'4:5', fn=full.media_filename||null, hasBase=!!full.has_base, headline=full.headline||'';
  let lastPrompt=(initPrompt||full.image_prompt||'').trim();
  let canRegen=!!(fn&&hasBase&&lastPrompt); // «перегенерувати» має сенс лише коли є промт
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='90';
  ov.innerHTML='<div class="modal-card" style="max-width:560px;padding:20px" id="ptCard"></div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); });
  const card=ov.querySelector('#ptCard');
  const header=(t)=>'<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px"><b style="font-size:16px">'+t+'</b><button class="icon" id="ptX" style="margin-left:auto">✕</button></div>';
  const prevHtml=()=>fn?'<img src="/media/'+esc(fn)+'" style="width:100%;max-height:320px;object-fit:contain;border-radius:10px;border:1px solid var(--line);background:var(--surface2)">':'';

  function step1(){
    card.innerHTML=header('🖼 Фото · крок 1: джерело')
      +'<div style="font-size:12px;color:var(--muted);margin-bottom:6px">Формат зображення <span class="qh" title="Один формат працює в усіх мережах - різні розміри вручну не потрібні. 4:5 рекомендуємо: він займає найбільше місця в стрічці Instagram/Facebook і коректно виглядає всюди.">?</span></div>'
      +'<div style="display:flex;gap:6px" id="ptAsp">'+[['4:5','📱 Для стрічки','вертикальне, займає найбільше місця (рекоменд.)'],['1:1','⬛ Квадрат','універсальне, компактне'],['16:9','🖥 Широке','для обкладинок/десктопу'],['9:16','⚡ Сторіс','на весь екран телефона - для сторіс']].map(a=>'<button class="aspchip'+(a[0]===aspect?' on':'')+'" data-a="'+a[0]+'" title="'+a[2]+'" style="flex:1;min-width:96px;display:flex;flex-direction:column;gap:1px;padding:8px 6px;line-height:1.2"><span>'+a[1]+'</span><span style="font-size:10px;opacity:.6">'+a[0]+'</span></button>').join('')+'</div>'
      +'<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button class="ghost" id="ptGallery" style="flex:1;min-width:110px">📎 З галереї</button><button class="ghost" id="ptUpload" style="flex:1;min-width:110px">⬆ Завантажити</button><button class="ghost" id="ptStock" style="flex:1;min-width:110px" title="Безкоштовні фото Pexels під тему поста">🖼 Зі стоку</button><button class="primary" id="ptGenBtn" style="flex:1;min-width:110px">🎨 Згенерувати</button></div>'
      +'<input type="file" id="ptFile" accept="image/*" style="display:none">'
      +'<div id="ptGenBox" style="display:none;margin-top:12px"><label class="fl">Опис зображення (промт)</label><textarea id="ptPrompt" class="txt" rows="3" placeholder="Що на зображенні…">'+esc(lastPrompt)+'</textarea><div class="btnrow" style="margin-top:10px"><button class="primary" id="ptGen">🎨 Малювати (коштує)</button></div></div>'
      +(fn?'<div class="btnrow" style="margin-top:12px"><button class="ghost" id="ptToText">✍ Поточне фото → додати текст</button></div>':'')
      +'<div id="ptMsg" style="font-size:12px;color:var(--muted);margin-top:8px;min-height:16px"></div>'
      +'<div class="hint" style="margin-top:6px">Фото з галереї чи з комп\'ютера буде обітнуто під обраний формат. Генерація малює нову картинку (коштує).</div>';
    card.querySelector('#ptX').onclick=close;
    const msg=card.querySelector('#ptMsg');
    const err=(e)=>{ msg.style.color='var(--danger)'; msg.textContent='⚠ '+e.message; };
    card.querySelectorAll('#ptAsp .aspchip').forEach(c=>c.onclick=()=>{ aspect=c.dataset.a; card.querySelectorAll('#ptAsp .aspchip').forEach(x=>x.classList.toggle('on',x===c)); });
    card.querySelector('#ptGallery').onclick=async()=>{ const sel=await chooseMedia(); if(!sel||!sel.id){ if(sel&&sel.id===null){ try{ await api('/posts/'+postId+'/media',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mediaId:null})}); fn=null; hasBase=false; if(onDone)onDone(null); close(); }catch(e){ err(e); } } return; }
      cropStep(sel.id, sel.filename); };
    card.querySelector('#ptUpload').onclick=()=>card.querySelector('#ptFile').click();
    card.querySelector('#ptFile').onchange=async(e)=>{ const file=e.target.files&&e.target.files[0]; if(!file) return; msg.style.color='var(--muted)'; msg.textContent='завантаження…';
      try{ const fd=new FormData(); fd.append('file',file); const r=await fetch('/api/media',{method:'POST',body:fd,credentials:'same-origin'}); const j=await r.json(); if(!r.ok||j.error) throw new Error(j.error||('HTTP '+r.status)); const up=(j.saved||[])[0]; if(!up) throw new Error('файл не збережено');
        cropStep(up.id, up.url.replace('/media/','')); }catch(e2){ err(e2); } };
    card.querySelector('#ptStock').onclick=()=>stockStep();
    card.querySelector('#ptGenBtn').onclick=()=>{ const b=card.querySelector('#ptGenBox'); b.style.display=b.style.display==='none'?'block':'none'; if(b.style.display==='block') card.querySelector('#ptPrompt').focus(); };
    card.querySelector('#ptGen').onclick=async(e)=>{ const b=e.target; b.disabled=true; lastPrompt=card.querySelector('#ptPrompt').value.trim(); msg.style.color='var(--muted)'; msg.textContent='малюю зображення… (10-30с)'; aiBusy('🎨 Малюю зображення… (10-30с)');
      try{ const r=await api('/posts/'+postId+'/image',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:lastPrompt,aspect})}); fn=r.filename; hasBase=true; canRegen=true; headline=''; if(onDone)onDone(fn); step2(); }catch(e2){ err(e2); b.disabled=false; } finally{ aiDone(); } };
    const tt=card.querySelector('#ptToText'); if(tt) tt.onclick=()=>step2();
  }

  // СТОК Pexels: AI підбирає запит під тему поста → 3 безкоштовні фото на вибір → кроп під формат
  function stockStep(){
    card.innerHTML=header('🖼 Фото · зі стоку')+'<div id="stBody" style="min-height:120px;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:13px">🖼 Підбираю фото під тему поста…</div>'
      +'<div class="btnrow" style="margin-top:12px"><button class="ghost" id="stBack">← Інше джерело</button><button class="ghost" id="stMore" style="display:none">🔄 Інші варіанти</button></div>'
      +'<div class="hint" style="margin-top:6px">Безкоштовні фото з фотостоку Pexels. Обране буде обітнуто під формат '+aspect+'.</div>';
    card.querySelector('#ptX').onclick=close;
    card.querySelector('#stBack').onclick=()=>step1();
    const body=card.querySelector('#stBody');
    const load=async()=>{
      body.style.display='flex'; body.innerHTML='🖼 Підбираю фото під тему поста…';
      try{
        const r=await api('/posts/'+postId+'/stock-photos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({aspect})});
        const ph=r.photos||[];
        if(!ph.length){ body.innerHTML='нічого не знайшлося - спробуй «🎨 Згенерувати»'; return; }
        body.style.display='grid'; body.style.gridTemplateColumns='repeat(3,1fr)'; body.style.gap='8px';
        body.innerHTML=ph.map((p,i)=>'<div class="stPick" data-i="'+i+'" style="cursor:pointer;border-radius:9px;overflow:hidden;border:1px solid var(--line)"><img src="'+esc(p.thumb)+'" style="width:100%;height:150px;object-fit:cover;display:block" title="'+esc(p.alt||'')+'"><div style="font-size:10.5px;color:var(--faint);padding:3px 6px">📷 '+esc(p.photographer||'Pexels')+'</div></div>').join('');
        card.querySelector('#stMore').style.display='inline-flex';
        body.querySelectorAll('.stPick').forEach(el=>el.onclick=async()=>{ const p=ph[+el.dataset.i];
          body.style.display='flex'; body.innerHTML='✂ обтинаю під формат…';
          try{ const rr=await api('/posts/'+postId+'/stock-photo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:p.url,aspect})});
            fn=rr.filename; hasBase=true; canRegen=false; headline=''; if(onDone)onDone(fn); step2(); }
          catch(e){ body.innerHTML='⚠ '+esc(e.message); } });
      }catch(e){ body.innerHTML='⚠ '+esc(e.message); }
    };
    card.querySelector('#stMore').onclick=load;
    load();
  }

  // РУЧНИЙ КРОП: рамка з пропорцією формату - тягнеш мишкою/пальцем, розмір повзунком.
  // «⚡ Авто» = розумний центр-кроп, як раніше. Що в рамці - те і буде фото поста.
  function cropStep(mediaId, srcFn){
    card.innerHTML=header('🖼 Фото · кадрування '+aspect)
      +'<div style="font-size:12px;color:var(--muted);margin-bottom:8px">Пересунь рамку на потрібне місце. Що в рамці - те лишиться.</div>'
      +'<div id="cwrap" style="position:relative;user-select:none;touch-action:none;display:flex;justify-content:center;background:var(--surface2);border-radius:10px;overflow:hidden">'
        +'<img id="cimg" src="/media/'+esc(srcFn)+'" style="max-width:100%;max-height:380px;display:block" draggable="false">'
        +'<div id="cframe" style="position:absolute;border:2px solid var(--brand);box-shadow:0 0 0 9999px rgba(0,0,0,.45);cursor:move;border-radius:4px"></div>'
      +'</div>'
      +'<div style="display:flex;gap:10px;align-items:center;margin-top:10px"><span style="font-size:12px;color:var(--muted)">Розмір рамки</span><input type="range" id="csize" min="30" max="100" value="100" style="flex:1"></div>'
      +'<div class="btnrow" style="margin-top:12px"><button class="ghost" id="cBack">← Інше фото</button><button class="ghost" id="cAuto" title="Розумний автоматичний кроп по центру уваги">⚡ Авто</button><button class="primary" id="cSave">✂ Обрізати так</button></div>'
      +'<div id="cMsg" style="font-size:12px;color:var(--muted);margin-top:6px;min-height:16px"></div>';
    card.querySelector('#ptX').onclick=close;
    const img=card.querySelector('#cimg'), frame=card.querySelector('#cframe');
    const dims={'1:1':[1,1],'4:5':[4,5],'16:9':[16,9],'9:16':[9,16]}; const d=dims[aspect]||[1,1]; const ratio=d[0]/d[1]; // ширина/висота рамки
    let fx=0,fy=0,fw=0;
    const layout=()=>{ const iw=img.clientWidth, ih=img.clientHeight; const fh=fw/ratio;
      fx=Math.max(0,Math.min(iw-fw,fx)); fy=Math.max(0,Math.min(ih-fh,fy));
      frame.style.left=(img.offsetLeft+fx)+'px'; frame.style.top=(img.offsetTop+fy)+'px'; frame.style.width=fw+'px'; frame.style.height=fh+'px'; };
    const initFrame=()=>{ const iw=img.clientWidth, ih=img.clientHeight; if(!iw||!ih) return;
      fw=Math.min(iw, ih*ratio); fx=(iw-fw)/2; fy=(ih-fw/ratio)/2; layout(); };
    img.onload=initFrame; if(img.complete) setTimeout(initFrame,0);
    card.querySelector('#csize').oninput=(e)=>{ const iw=img.clientWidth, ih=img.clientHeight; const maxW=Math.min(iw, ih*ratio);
      const cx=fx+fw/2, cy=fy+(fw/ratio)/2; fw=Math.max(40,maxW*(+e.target.value/100)); fx=cx-fw/2; fy=cy-(fw/ratio)/2; layout(); };
    let drag=null;
    frame.addEventListener('pointerdown',e=>{ drag={sx:e.clientX,sy:e.clientY,fx,fy}; frame.setPointerCapture(e.pointerId); e.preventDefault(); });
    frame.addEventListener('pointermove',e=>{ if(!drag) return; fx=drag.fx+(e.clientX-drag.sx); fy=drag.fy+(e.clientY-drag.sy); layout(); });
    frame.addEventListener('pointerup',()=>{ drag=null; });
    const doAttach=async(crop)=>{ const m=card.querySelector('#cMsg'); m.style.color='var(--muted)'; m.textContent='обтинаю…';
      try{ const body={mediaId,aspect}; if(crop) body.crop=crop;
        const r=await api('/posts/'+postId+'/media',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        fn=r.filename; hasBase=true; canRegen=false; headline=''; if(onDone)onDone(fn); step2(); }
      catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } };
    card.querySelector('#cAuto').onclick=()=>doAttach(null);
    card.querySelector('#cSave').onclick=()=>{ const iw=img.clientWidth, ih=img.clientHeight; if(!iw||!ih||!fw){ doAttach(null); return; }
      doAttach({x:fx/iw, y:fy/ih, w:fw/iw, h:(fw/ratio)/ih}); };
    card.querySelector('#cBack').onclick=()=>step1();
  }

  function step2(){
    const firstLine=(full.content||'').split('\n').map(s=>s.trim()).find(Boolean)||'';
    card.innerHTML=header('🖼 Фото · крок 2: текст')
      +'<div id="ptPrev">'+prevHtml()+'</div>'
      +(canRegen?'<div style="display:flex;gap:8px;margin-top:10px"><input class="txt" id="ptRegenNote" placeholder="Що змінити? (напр.: світліше, без людей)" style="flex:1"><button class="ghost" id="ptRegen">🔁 Перегенерувати</button></div>':'')
      +'<label class="fl" style="margin-top:12px">Текст на фото <span style="font-weight:400;color:var(--faint)">(ключове слово можна виділити *зірочками* - воно стане акцентним)</span></label>'
      +'<div style="display:flex;gap:8px"><input class="txt" id="ptHead" placeholder="Короткий заголовок" value="'+esc(headline||firstLine.slice(0,48))+'" style="flex:1"><button class="ghost" id="ptSuggest" title="Заголовок, що ДОПОВНЮЄ пост, а не повторює його">✨ Підказати</button></div>'
      +'<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px;align-items:flex-end">'
        +'<label style="font-size:12px;color:var(--muted)">Стиль<br><select id="ptPreset" class="txt" style="width:auto;padding:6px 9px;margin-top:2px">'+[['minimal','Мінімал (низ + градієнт)'],['quote','Цитата (центр, великими)'],['cover','Обкладинка (затемнення + акцент)'],['plate','Плашка']].map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')+'</select></label>'
        +'<label style="font-size:12px;color:var(--muted)">Шрифт<br><select id="ptFont" class="txt" style="width:auto;padding:6px 9px;margin-top:2px">'+[['sans','Звичайний'],['serif','Із засічками'],['mono','Моно']].map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')+'</select></label>'
        +'<label style="font-size:12px;color:var(--muted)">Місце<br><select id="ptPos" class="txt" style="width:auto;padding:6px 9px;margin-top:2px">'+[['bottom','Внизу'],['center','По центру'],['top','Вгорі']].map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')+'</select></label>'
        +'<label style="font-size:12px;color:var(--muted)">Акцент<br><select id="ptAccent" class="txt" style="width:auto;padding:6px 9px;margin-top:2px">'+[['','без акценту'],['#F6C444','🟡 жовтий'],['#7FD1FF','🔵 блакитний'],['#FF8FA3','🩷 рожевий'],['#9BE58B','🟢 зелений']].map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')+'</select></label>'
      +'</div>'
      +'<div id="ptCoverExtra" style="display:none;gap:8px;margin-top:8px;flex-wrap:wrap">'
        +'<input class="txt" id="ptKick" placeholder="надзаголовок (напр.: ЕСЕ · 5 ХВИЛИН)" style="flex:1;min-width:150px">'
        +'<input class="txt" id="ptSub" placeholder="підзаголовок одним реченням" style="flex:2;min-width:200px">'
      +'</div>'
      +'<div id="ptMsg2" style="font-size:12px;color:var(--muted);margin-top:8px;min-height:16px"></div>'
      +'<div class="btnrow" style="margin-top:12px;flex-wrap:wrap"><button class="ghost" id="ptBack">← Інше фото</button><button id="ptApply">✍ Накласти текст</button><button class="ghost" id="ptClear"'+(headline?'':' style="display:none"')+'>Прибрати текст</button><button class="primary" id="ptDone">Готово</button></div>'
      +'<div class="hint" style="margin-top:6px">Текст накладається без нової генерації - безкоштовно, пробуй стилі скільки завгодно.</div>';
    card.querySelector('#ptX').onclick=close;
    const msg=card.querySelector('#ptMsg2');
    const setPrev=()=>{ card.querySelector('#ptPrev').innerHTML=prevHtml(); };
    const err=(e)=>{ msg.style.color='var(--danger)'; msg.textContent='⚠ '+e.message; };
    card.querySelector('#ptBack').onclick=()=>step1();
    card.querySelector('#ptDone').onclick=()=>{ if(onDone)onDone(fn); close(); try{loadGuide(true);}catch(e){} };
    card.querySelector('#ptSuggest').onclick=async(e)=>{ const b=e.target; b.disabled=true; msg.style.color='var(--muted)'; msg.textContent='✨ добираю заголовок…';
      try{ const r=await api('/posts/'+postId+'/headline',{method:'POST'}); if(r.headline){ card.querySelector('#ptHead').value=r.headline; msg.style.color='var(--brand)'; msg.textContent='заголовок доповнює пост, не дублює ✓'; } else msg.textContent=''; }
      catch(e2){ err(e2); } finally{ b.disabled=false; } };
    // пресети стилю: обираєш «як має виглядати» - решта параметрів підлаштовується (можна докрутити вручну)
    const PRESETS={minimal:{pos:'bottom',bg:'gradient',align:'left',upper:false,size:'md',extra:false},
      quote:{pos:'center',bg:'none',align:'center',upper:true,size:'lg',extra:false},
      cover:{pos:'top',bg:'tint',align:'left',upper:true,size:'lg',extra:true,defAccent:'#F6C444'},
      plate:{pos:'bottom',bg:'plate',align:'left',upper:false,size:'md',extra:false}};
    let preset='minimal';
    card.querySelector('#ptPreset').onchange=(e)=>{ preset=e.target.value; const p=PRESETS[preset];
      card.querySelector('#ptPos').value=p.pos;
      card.querySelector('#ptCoverExtra').style.display=p.extra?'flex':'none';
      if(p.defAccent&&!card.querySelector('#ptAccent').value) card.querySelector('#ptAccent').value=p.defAccent; };
    card.querySelector('#ptApply').onclick=async(e)=>{ const b=e.target; b.disabled=true; msg.style.color='var(--muted)'; msg.textContent='накладаю текст…'; aiBusy('✍ Накладаю текст на фото…');
      try{ const p=PRESETS[preset]||PRESETS.minimal;
        const body={headline:card.querySelector('#ptHead').value,overlay:true,
          position:card.querySelector('#ptPos').value,font:card.querySelector('#ptFont').value,
          bg:p.bg,align:p.align,upper:p.upper,size:p.size,
          accent:card.querySelector('#ptAccent').value||'',
          kicker:p.extra?(card.querySelector('#ptKick').value||''):'',
          subtitle:p.extra?(card.querySelector('#ptSub').value||''):''};
        const r=await api('/posts/'+postId+'/image-text',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        fn=r.filename; headline=body.headline; setPrev(); card.querySelector('#ptClear').style.display=''; if(onDone)onDone(fn); msg.style.color='var(--brand)'; msg.textContent='готово ✓ (спробуй інший стиль - це безкоштовно)'; }
      catch(e2){ err(e2); } finally{ b.disabled=false; aiDone(); } };
    card.querySelector('#ptClear').onclick=async(e)=>{ const b=e.target; b.disabled=true; msg.style.color='var(--muted)'; msg.textContent='прибираю текст…';
      try{ const r=await api('/posts/'+postId+'/image-text',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({headline:'',overlay:false})}); fn=r.filename; headline=''; setPrev(); b.style.display='none'; if(onDone)onDone(fn); msg.style.color='var(--brand)'; msg.textContent='текст прибрано ✓'; }
      catch(e2){ err(e2); } finally{ b.disabled=false; } };
    const rg=card.querySelector('#ptRegen'); if(rg) rg.onclick=async(e)=>{ const b=e.target; b.disabled=true; const note=(card.querySelector('#ptRegenNote').value||'').trim();
      msg.style.color='var(--muted)'; msg.textContent='перемальовую… (10-30с)'; aiBusy('🔁 Перемальовую зображення… (10-30с)');
      try{ const p=lastPrompt+(note?('. Зміни: '+note):''); const r=await api('/posts/'+postId+'/image',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:p,aspect})});
        fn=r.filename; lastPrompt=p; headline=''; setPrev(); card.querySelector('#ptClear').style.display='none'; if(onDone)onDone(fn); msg.style.color='var(--brand)'; msg.textContent='готово ✓ (текст наклади заново)'; card.querySelector('#ptRegenNote').value=''; }
      catch(e2){ err(e2); } finally{ b.disabled=false; aiDone(); } };
  }

  if(fn&&hasBase) step2(); else step1();
}
function openDayScheduler(iso){
  const posts=(Pub&&Pub.bank)?Pub.bank:[];
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='62';
  const list=posts.length?posts.map(p=>'<div class="card" data-id="'+p.id+'" style="cursor:pointer;margin-bottom:8px">'+esc((p.content||'').replace(/\n+/g,' ').slice(0,90))+'…</div>').join(''):'<div class="empty">Немає затверджених постів. Затвердь пост у «Студії».</div>';
  ov.innerHTML='<div class="modal-card" style="max-width:560px;padding:20px"><b>Що запланувати на '+iso+'?</b><div style="margin-top:12px">'+list+'</div><div class="btnrow"><button class="ghost" id="dsClose">Закрити</button></div></div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); });
  ov.querySelector('#dsClose').onclick=close;
  ov.querySelectorAll('.card[data-id]').forEach(c=>c.onclick=()=>{ close(); openComposer(c.dataset.id,{scheduledAt:zonedToUTCISO(iso,'11:00')}); });
}

// ---------- прогін ----------
function updRunLabel(){ const rl=$('runLabel'); if(rl) rl.textContent = runId ? ('Прогін '+runId.slice(0,8)) : 'Новий прогін'; const lh=$('lockHint'); if(lh) lh.textContent = runId ? 'Прогін створено з цього транскрипту. «Новий прогін», щоб почати з іншого тексту.' : ''; }
async function refresh(){ if(!runId) return; const d=await api('/runs/'+runId); applyState(d); }
async function ensureRun(){
  const transcript=$('transcript').value.trim();
  if(transcript){ const r=await api('/sources',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transcript})}); if(r.error) throw new Error(r.error); runId=r.runId; localStorage.setItem('kg_run',runId); $('transcript').value=''; updRunLabel(); return runId; }
  if(runId) return runId;
  throw new Error('Спершу вставте транскрипт у вкладці «Джерела».');
}
function setBusy(b){ busy=b; document.querySelectorAll('#pipe button, #runAll, #genPostsBtn, #studioMore').forEach(x=>x.disabled=b); const sb=$('stopBtn'); if(sb){ sb.style.display=b?'block':'none'; if(!b) sb.textContent='⛔ Зупинити'; } }
function ideaOpts(){ return { count: Math.max(1,Math.min(12,(+($('ideaCount')&&$('ideaCount').value))||6)), rubrics: [...document.querySelectorAll('.ideaRub:checked')].map(c=>c.value) }; }
function renderIdeaRubrics(){ const o=$('ideaRubrics'); if(!o) return; o.innerHTML = Rubrics.length ? Rubrics.map(r=>'<label class="rchip"><input type="checkbox" class="ideaRub" value="'+esc(r.name)+'" checked> '+esc(r.emoji||'')+' '+esc(r.name)+'</label>').join('') : '<div class="empty">нема рубрик</div>'; o.querySelectorAll('.rchip').forEach(l=>{ const cb=l.querySelector('input'); const upd=()=>l.classList.toggle('on',cb.checked); upd(); cb.addEventListener('change',upd); }); }
async function run(n){
  if(busy) return; setBusy(true); aiBusy('⚙️ Виконую крок конвеєра…');
  try{ await ensureRun(); badge(n,'run','<span class="spin"></span> генерую'); stepEl(n).classList.remove('stale');
    const body=n===1?JSON.stringify(ideaOpts()):null;
    await api('/runs/'+runId+'/steps/'+STEP[n]+'/run', body?{method:'POST',headers:{'Content-Type':'application/json'},body}:{method:'POST'}); await refresh();
  }catch(e){ badge(n,'stale','помилка'); const o=$('o'+n); if(o) o.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; }
  finally{ setBusy(false); aiDone(); }
}
async function runFrom(startN){
  if(busy) return; setBusy(true); aiBusy('⚙️ Проганяю конвеєр (кілька кроків, зачекай)…');
  try{ await ensureRun(); for(const k of ORDER.slice(ORDER.indexOf(startN))) badge(k,'run','<span class="spin"></span> у черзі');
    const body=startN===1?JSON.stringify(ideaOpts()):null;
    await api('/runs/'+runId+'/run-from/'+STEP[startN], body?{method:'POST',headers:{'Content-Type':'application/json'},body}:{method:'POST'});
  }catch(e){ flash('⚠ '+e.message); }
  finally{ try{ await refresh(); }catch(_){} setBusy(false); aiDone(); }
}
async function genPosts(){
  if(busy) return;
  let rid; try{ rid=await ensureRun(); }catch(e){ try{ const r=await api('/generate/from-brand',{method:'POST'}); rid=r.runId; runId=rid; localStorage.setItem('kg_run',rid); updRunLabel(); }catch(e2){ go('brand'); flash('Спершу заповни Базу бренду (ніша й аудиторія).'); return; } }
  setBusy(true); setLayout('studio');
  const cnt=Number(($('ideaCount')||{}).value)||6;
  aiBusy('✨ Генерую '+cnt+' чорновиків у твоєму голосі…');
  try{ const r=await runAiJob('/runs/'+rid+'/generate-lite',{count:cnt}); await refresh(); flash('Готово - '+(r.count||0)+' чорновиків на перегляд. Відкрий чорновик, підлаштуй під канали й заплануй.'); loadTasks(); }
  catch(e){ flash('⚠ '+e.message); try{await refresh();}catch(_){} }
  finally{ setBusy(false); aiDone(); }
}
$('genPostsBtn').onclick=openAddMaterial; // топбар: завжди «＋ Додати матеріал» (генерація живе в діях матеріалів/ідей)
async function genIdeas(){
  if(busy) return;
  let rid; try{ rid=await ensureRun(); }catch(e){ try{ const r=await api('/generate/from-brand',{method:'POST'}); rid=r.runId; runId=rid; localStorage.setItem('kg_run',rid); updRunLabel(); }catch(e2){ go('brand'); flash('Спершу заповни Базу бренду (ніша й аудиторія).'); return; } }
  const m=$('ideasMsg'); if(m){ m.style.color='var(--muted)'; m.innerHTML='<span class="spin"></span> думаю…'; } setBusy(true); aiBusy('💡 Шукаю контент-ідеї…');
  const cnt=Number(($('ideaCount')||{}).value)||6;
  try{ const r=await api('/runs/'+rid+'/ideas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({count:cnt})}); renderIdeaList(r.ideas||[]); if(m)m.textContent=''; }
  catch(e){ if(m){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } }
  finally{ setBusy(false); aiDone(); }
}
function renderIdeaList(ideas){
  const el=$('ideaList'); if(!el) return;
  if(!ideas.length){ el.innerHTML='<div class="empty">Ідей нема - спробуй ще.</div>'; $('ideasToPosts').style.display='none'; return; }
  el.innerHTML=ideas.map(it=>'<label class="rchip on ideaChip" style="display:flex;gap:8px;align-items:flex-start;text-align:left;width:100%;padding:9px 12px;font-weight:500;line-height:1.4;margin-bottom:5px"><input type="checkbox" class="ideaCb" data-idea="'+esc(it.idea)+'" checked><span class="ideaCk" style="font-weight:800">✓</span><span style="flex:1">'+esc(it.idea)+'</span></label>').join('');
  el.querySelectorAll('.ideaChip').forEach(l=>{ const cb=l.querySelector('input'); const upd=()=>{ l.classList.toggle('on',cb.checked); const ck=l.querySelector('.ideaCk'); if(ck) ck.style.visibility=cb.checked?'visible':'hidden'; }; upd(); cb.addEventListener('change',upd); });
  $('ideasToPosts').style.display='block';
}
if($('genIdeas')) $('genIdeas').onclick=genIdeas;
// 🧵 тейки для Threads: N коротких чернеток з Банку ідей/щоденника (падають у глобальний пул Студії)
if($('takesCfg')) $('takesCfg').onclick=()=>{ selectView('settings'); setSTab('channels'); };
// ✍️ «Новий пост»: порожня чернетка одразу в композері - текст пише людина, фото чи відео додає сама
if($('newPost')) $('newPost').onclick=async()=>{ const b=$('newPost'); b.disabled=true;
  try{ const r=await api('/posts/blank',{method:'POST'}); await openComposer(r.id,{blank:true}); try{ await loadStudioPosts(); }catch(_){ } }
  catch(e){ flash('⚠ '+e.message); } finally{ b.disabled=false; } };
if($('genTakes')) $('genTakes').onclick=async()=>{ const b=$('genTakes'), m=$('takesMsg'); b.disabled=true; m.style.color='var(--muted)'; m.textContent='пишу тейки…'; aiBusy('🧵 Пишу тейки для Threads…');
  try{ const r=await api('/posts/threads-takes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({count:5})});
    m.style.color='var(--brand)'; m.textContent='+'+r.created+' чернеток ✓'; try{ await loadStudioPosts(); }catch(_){ } }
  catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; }
  finally{ b.disabled=false; aiDone(); setTimeout(()=>{ m.textContent=''; },5000); } };
if($('ideasToPosts')) $('ideasToPosts').onclick=async()=>{
  const picked=Array.from(document.querySelectorAll('#ideaList .ideaCb:checked')).map(c=>c.dataset.idea).filter(Boolean);
  if(!picked.length){ flash('Обери хоча б одну ідею'); return; }
  if(busy||!runId) return; setBusy(true); setLayout('studio'); aiBusy('✨ Створюю пости з обраних ідей…');
  try{ const r=await runAiJob('/runs/'+runId+'/generate-lite',{ideas:picked}); await refresh(); flash('Готово - '+(r.count||0)+' постів на перегляд.'); loadTasks(); }
  catch(e){ flash('⚠ '+e.message); }
  finally{ setBusy(false); aiDone(); }
};
if($('viewPrompt')) $('viewPrompt').onclick=async()=>{ try{ const cnt=Number(($('ideaCount')||{}).value)||6; const r=await api('/generate/prompt-preview?count='+cnt); const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='70'; ov.innerHTML='<div class="modal-card" style="max-width:680px;padding:20px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b>Спільний промт генерації · '+esc(r.model||'')+'</b><button class="icon" id="vpX" style="margin-left:auto">✕</button></div><pre style="white-space:pre-wrap;font-size:12.5px;line-height:1.5;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:12px;max-height:60vh;overflow:auto;margin:0">'+esc(r.system||'')+'</pre></div>'; document.body.appendChild(ov); const close=()=>ov.remove(); ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#vpX').onclick=close; }catch(e){ flash('⚠ '+e.message); } };
function renderLegacyPlan(){ // СТАРИЙ конвеєрний план (#o7/S.plan) - не плутати з renderPlan() скелета вкладки «План»
  const o=$('o7'); if(!o) return;
  if(!S.plan.length){ o.innerHTML='<div class="empty">План з\'явиться тут. Затверджені пости підуть у Банк (вкладка Публікація).</div>'; return; }
  o.innerHTML=S.plan.map(p=>{ const prev=((p.content||p.title||'')).replace(/\n+/g,' ').slice(0,140); return '<div class="card"><div>'+esc(prev)+'…</div><small style="color:var(--muted)">'+esc(p.type||'пост')+'</small></div>'; }).join('');
}

// ---------- Публікація ----------
async function loadPublish(){ try{ const [bank,slots]=await Promise.all([api('/bank'),api('/schedule')]); Pub.bank=bank||[]; Pub.slots=slots||[]; renderBank(); renderCal(); }catch(e){} }
// 🏦 Банк: 3 перемикачі замість тьмяніння (раніше «вже в календарі» й «опубліковані» виглядали
// однаково приглушеними, і розділити їх було ніяк). Нові = затверджені, ще не в календарі й не в мережі.
let BankTab='new';
function renderBank(){
  const o=$('bank'); if(!o) return; const sch=new Set(Pub.slots.map(s=>s.post_id));
  const isPub=(p)=>!!p.sent, inCal=(p)=>sch.has(p.id)&&!p.sent;
  const groups={ new:Pub.bank.filter(p=>!isPub(p)&&!inCal(p)), cal:Pub.bank.filter(inCal), pub:Pub.bank.filter(isPub) };
  if($('btNew')) $('btNew').textContent=groups.new.length;
  if($('btCal')) $('btCal').textContent=groups.cal.length;
  if($('btPub')) $('btPub').textContent=groups.pub.length;
  document.querySelectorAll('#bankTabs .tab').forEach(x=>x.classList.toggle('on',x.dataset.bt===BankTab));
  const HINT={ new:canDo('publish')?'Перетягни картку на день у календарі (час за замовч. 09:00) або «AI-розподіл».':'Затверджені пости, яких ще нема в календарі. Ставить їх у календар редактор чи власник.',
    cal:'Ці пости вже стоять у календарі й вийдуть автоматично у свій час.',
    pub:'Уже опубліковані - лишаються як історія публікацій і аналітика.' };
  if($('bankHint')) $('bankHint').textContent=HINT[BankTab]||'';
  const show=groups[BankTab]||[];
  if(!show.length){ o.innerHTML='<div class="empty">'+(BankTab==='new'?'Порожньо. Затвердь пости в Чорновиках - вони зʼявляться тут.':'Тут поки нічого.')+'</div>'; return; }
  o.innerHTML='';
  show.forEach(p=>{ const placed=BankTab!=='new';
    const c=document.createElement('div'); c.className='chip'+(placed?' placed':'');
    c.draggable=BankTab==='new'&&canDo('publish'); c.dataset.post=p.id;   // тягнути в календар має сенс лише для «нових»
    c.innerHTML='<b>'+esc((p.content||'').replace(/\n+/g,' ').slice(0,46))+'</b><small>'+(p.source_title?esc(p.source_title):'джерело')+(BankTab==='cal'?' · у календарі':(BankTab==='pub'?' · ✈️ опубліковано':''))+'</small>';
    if(BankTab==='new') c.addEventListener('dragstart',ev=>ev.dataTransfer.setData('text/plain','post:'+p.id));
    o.appendChild(c);
  });
}
document.querySelectorAll('#bankTabs .tab').forEach(x=>x.onclick=()=>{ BankTab=x.dataset.bt; renderBank(); });
function calMonday(){ // «сьогодні» за поясом воркспейсу (TZ), якір - полудень UTC, щоб DST не зсував дату
  const [Y,M,D]=locDate(new Date()).split('-').map(Number);
  const d=new Date(Date.UTC(Y,M-1,D,12,0,0));
  const day=(d.getUTCDay()+6)%7; d.setUTCDate(d.getUTCDate()-day); return d;
}
// режими календаря: «тиждень» (7 високих колонок, повний контент дня) і «місяць» (класична сітка); CalOff - зсув ‹›
let CalMode=localStorage.getItem('kg_calmode')||'week', CalOff=0;
const MONTHS_UK=['Січень','Лютий','Березень','Квітень','Травень','Червень','Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];
function addDaysISO(d,n){ const x=new Date(d); x.setUTCDate(x.getUTCDate()+n); return x; }
function isoOf(d){ return d.toISOString().slice(0,10); }
function renderCal(){
  const wrap=$('cal'); if(!wrap) return; wrap.innerHTML='';
  const byDay={}; Pub.slots.forEach(s=>{ if(!s.scheduled_at) return; const iso=locDate(s.scheduled_at); (byDay[iso]=byDay[iso]||[]).push(s); });
  const todayIso=locDate(new Date());
  // діапазон днів за режимом
  let days=[], label='', dims=new Set();
  if(CalMode==='month'){
    const [Y,M]=locDate(new Date()).split('-').map(Number);
    const first=new Date(Date.UTC(Y, M-1+CalOff, 1, 12));
    label=MONTHS_UK[first.getUTCMonth()]+' '+first.getUTCFullYear();
    const start=addDaysISO(first, -((first.getUTCDay()+6)%7)); // понеділок тижня з 1-м числом
    const last=new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth()+1, 0, 12));
    const end=addDaysISO(last, 6-((last.getUTCDay()+6)%7));    // неділя тижня з останнім числом
    for(let d=new Date(start); d<=end; d=addDaysISO(d,1)){ const iso=isoOf(d); days.push(iso); if(d.getUTCMonth()!==first.getUTCMonth()) dims.add(iso); }
  } else {
    const start=addDaysISO(calMonday(), CalOff*7);
    for(let i=0;i<7;i++) days.push(isoOf(addDaysISO(start,i)));
    const f=days[0].split('-'), l=days[6].split('-');
    label=(+f[2])+'.'+(+f[1])+' – '+(+l[2])+'.'+(+l[1])+'.'+l[0];
  }
  // панель навігації
  const head=document.createElement('div'); head.className='calhead';
  head.innerHTML='<button class="ghost" id="calPrev" style="padding:5px 12px">‹</button><b>'+esc(label)+'</b><button class="ghost" id="calNext" style="padding:5px 12px">›</button>'
    +'<button class="ghost" id="calToday" style="padding:5px 12px">Сьогодні</button><span style="flex:1"></span>'
    +'<div style="display:flex;gap:4px"><button class="'+(CalMode==='week'?'primary':'ghost')+'" id="calWeekB" style="padding:5px 12px">Тиждень</button><button class="'+(CalMode==='month'?'primary':'ghost')+'" id="calMonthB" style="padding:5px 12px">Місяць</button></div>';
  wrap.appendChild(head);
  head.querySelector('#calPrev').onclick=()=>{ CalOff--; renderCal(); };
  head.querySelector('#calNext').onclick=()=>{ CalOff++; renderCal(); };
  head.querySelector('#calToday').onclick=()=>{ CalOff=0; renderCal(); };
  head.querySelector('#calWeekB').onclick=()=>{ CalMode='week'; CalOff=0; localStorage.setItem('kg_calmode','week'); renderCal(); };
  head.querySelector('#calMonthB').onclick=()=>{ CalMode='month'; CalOff=0; localStorage.setItem('kg_calmode','month'); renderCal(); };
  // тиждень = погодинна сітка з вертикальним скролом (пости стоять на своєму часі)
  if(CalMode==='week'){ renderWeekGrid(wrap, days, byDay, todayIso); return; }
  // сітка (місяць)
  const cal=document.createElement('div'); cal.className='cal'+(CalMode==='week'?' week':''); wrap.appendChild(cal);
  ['Пн','Вт','Ср','Чт','Пт','Сб','Нд'].forEach(d=>{const h=document.createElement('div');h.className='dow';h.textContent=d;cal.appendChild(h);});
  const maxTxt=CalMode==='week'?70:18; // тиждень показує повний контент дня, місяць - компактні чіпи
  for(const iso of days){
    const cell=document.createElement('div'); cell.className='day'+(dims.has(iso)?' dim':''); cell.dataset.iso=iso;
    if(iso===todayIso){ cell.style.borderColor='var(--brand)'; cell.style.boxShadow='inset 0 0 0 1px var(--brand)'; }
    const [,mmI,ddI]=iso.split('-'); cell.innerHTML='<div class="dn">'+(+ddI)+'.'+(+mmI)+(iso===todayIso?' <span style="color:var(--brand);font-weight:700">сьогодні</span>':'')+'</div>';
    (byDay[iso]||[]).sort((a,b)=>String(a.scheduled_at).localeCompare(String(b.scheduled_at))).forEach(s=>{
      const time=locHM(s.scheduled_at); const st=s.status;
      const icon=st==='posted'?' ✅':(st==='failed'?' ⚠️':(st==='posting'?' ⏳':''));
      const movable=(st==='planned'||st==='failed')&&canDo('publish');
      const ch=document.createElement('div'); ch.className='pchip'+(st==='failed'?' failed':'')+(st==='posted'?' posted':'');
      ch.title=(s.result||(st==='planned'?'заплановано':st))+(movable?' · тягни на інший день':'');
      ch.innerHTML='<b>'+time+icon+'</b> '+(s.repeat_of?'<span title="Повтор хіта з вічнозеленої черги">♻️</span> ':'')+chanIcons(s.channels)+' '+esc((s.content||'').replace(/\n+/g,' ').slice(0,maxTxt))
        +(st!=='posted'&&canDo('publish')?'<span class="pchip-x" data-del="'+s.id+'" title="Прибрати з календаря" style="float:right;margin-left:4px;padding:0 4px;border-radius:4px;color:var(--faint);cursor:pointer">✕</span>':'');
      // перетягування запланованого чіпа на інший день (час зберігається)
      if(movable){ ch.draggable=true; ch.addEventListener('dragstart',ev=>{ ev.dataTransfer.setData('text/plain','slot:'+s.id+':'+time); }); }
      ch.onclick=(ev)=>{ ev.stopPropagation();
        if(ev.target.dataset&&ev.target.dataset.del){ if(!confirm('Прибрати пост з календаря? (сам пост лишиться в Студії)')) return;
          api('/schedule/'+ev.target.dataset.del,{method:'DELETE'}).then(()=>loadPublish()).catch(e=>flash('⚠ '+e.message)); return; }
        openComposer(s.post_id,{scheduledAt:s.scheduled_at,slotId:s.id}); };
      cell.appendChild(ch);
    });
    // 📋 привиди-теми з ПЛАНУ: пунктирні картки (це ще НЕ пости) - клік генерує пост із теми
    (PlanAll||[]).filter(p=>String(p.slot_date||'').slice(0,10)===iso&&['empty','matched','drafted'].includes(p.status)).forEach(p=>{
      const g=document.createElement('div'); g.className='pchip ghost';
      const drafted=p.status==='drafted';
      g.title=drafted?'Чернетка готова - відкрити в композері':'Тема з плану (пост ще не створено). Клік = згенерувати пост'+(p.status==='matched'?' зі зметченого матеріалу':'');
      g.innerHTML='<b>'+(drafted?'✍️ чернетка':'📋 тема')+'</b> '+((p.format&&p.format!=='post'&&FMT_META[p.format])?FMT_META[p.format][0]+' ':'')+((p.channel&&p.channel!=='all')?(CP_ICON[p.channel]||'')+' ':'')+esc(String(p.theme||p.rubric||'').replace(/\n+/g,' ').slice(0,maxTxt));
      g.onclick=async(ev)=>{ ev.stopPropagation();
        if(drafted&&p.post_id){ openComposer(p.post_id); return; }
        if(!canDo('draft')){ flash('Тема з плану - пост ще не створено'); return; }
        const from=p.match_source_id?'material':'theme';
        if(!confirm('Згенерувати пост із теми «'+String(p.theme||'').slice(0,80)+'»'+(from==='material'?' (є підібраний матеріал)':'')+'?')) return;
        aiBusy('✨ Генерую пост із теми плану…');
        try{ await api('/plan/slots/'+p.id+'/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({from})}); await loadPlan(); renderCal(); flash('Чернетка готова - у Чорновиках і на цій даті ✓'); }
        catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } };
      cell.appendChild(g);
    });
    cell.addEventListener('dragover',ev=>{ev.preventDefault();cell.classList.add('over');});
    cell.addEventListener('dragleave',()=>cell.classList.remove('over'));
    cell.addEventListener('drop',async ev=>{ev.preventDefault();cell.classList.remove('over');const d=ev.dataTransfer.getData('text/plain');
      try{
        if(d.indexOf('post:')===0){ await scheduleApi('/schedule','POST',{postId:d.slice(5),scheduledAt:zonedToUTCISO(iso,'09:00')}); await loadPublish(); return; }
        if(d.indexOf('slot:')===0){ const rest=d.slice(5); const sep=rest.indexOf(':'); const slotId=sep>0?rest.slice(0,sep):rest; const time=sep>0?rest.slice(sep+1):'09:00';
          await scheduleApi('/schedule/'+slotId,'PUT',{scheduledAt:zonedToUTCISO(iso,time||'09:00')}); await loadPublish(); return; }
      }catch(e){ flash('⚠ '+e.message); } });
    cell.addEventListener('click',ev=>{ if(ev.target.closest('.pchip')||!canDo('publish')) return; openDayScheduler(iso); });
    cal.appendChild(cell);
  }
}
// Тижнева ПОГОДИННА сітка: колонка годин + 7 днів, чіпи стоять на своєму часі, скрол по вертикалі.
// Дроп чіпа/поста на колонку ставить і ДЕНЬ, і ЧАС (з кроком 15 хв). Теми з плану (без часу) - у смузі зверху.
function renderWeekGrid(wrap, days, byDay, todayIso){
  const HPX=52, DOWS=['Пн','Вт','Ср','Чт','Пт','Сб','Нд'];
  const twk=document.createElement('div'); twk.className='twk'; wrap.appendChild(twk);
  // шапка: дні
  const head=document.createElement('div'); head.className='twk-head';
  head.innerHTML='<div></div>'+days.map((iso,i)=>{ const [,mm,dd]=iso.split('-');
    return '<div class="dh'+(iso===todayIso?' today':'')+'">'+DOWS[i]+' '+(+dd)+'.'+(+mm)+'</div>'; }).join('');
  twk.appendChild(head);
  // смуга «без часу»: привиди-теми з плану (пост ще не створено / чернетка без слота в календарі)
  const ghosts={}; let anyGhost=false;
  days.forEach(iso=>{ ghosts[iso]=(PlanAll||[]).filter(p=>String(p.slot_date||'').slice(0,10)===iso&&['empty','matched','drafted'].includes(p.status)); if(ghosts[iso].length) anyGhost=true; });
  if(anyGhost){
    const ad=document.createElement('div'); ad.className='twk-allday';
    ad.innerHTML='<div style="font-size:9.5px;color:var(--faint);display:flex;align-items:center;justify-content:center">план</div>';
    days.forEach(iso=>{ const c=document.createElement('div'); c.className='ad';
      ghosts[iso].forEach(p=>{ const drafted=p.status==='drafted';
        const g=document.createElement('div'); g.className='pchip ghost'; g.style.position='static';
        g.title=drafted?'Чернетка готова - відкрити в композері':'Тема з плану (пост ще не створено). Клік = згенерувати пост'+(p.status==='matched'?' зі зметченого матеріалу':'');
        g.innerHTML='<b>'+(drafted?'✍️':'📋')+'</b> '+((p.channel&&p.channel!=='all')?(CP_ICON[p.channel]||'')+' ':'')+esc(String(p.theme||p.rubric||'').replace(/\n+/g,' ').slice(0,26));
        g.onclick=async(ev)=>{ ev.stopPropagation();
          if(drafted&&p.post_id){ openComposer(p.post_id); return; }
          if(!canDo('draft')){ flash('Тема з плану - пост ще не створено'); return; }
          const from=p.match_source_id?'material':'theme';
          if(!confirm('Згенерувати пост із теми «'+String(p.theme||'').slice(0,80)+'»'+(from==='material'?' (є підібраний матеріал)':'')+'?')) return;
          aiBusy('✨ Генерую пост із теми плану…');
          try{ await api('/plan/slots/'+p.id+'/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({from})}); await loadPlan(); renderCal(); flash('Чернетка готова - у Чорновиках і на цій даті ✓'); }
          catch(e){ flash('⚠ '+e.message); } finally{ aiDone(); } };
        c.appendChild(g); });
      ad.appendChild(c); });
    twk.appendChild(ad);
  }
  // скрол-зона з годинами
  const sc=document.createElement('div'); sc.className='twk-scroll'; twk.appendChild(sc);
  const grid=document.createElement('div'); grid.className='twk-grid'; sc.appendChild(grid);
  const hoursCol=document.createElement('div'); hoursCol.className='twk-hours';
  for(let h=0;h<24;h++){ const l=document.createElement('div'); l.className='hl'; l.textContent=(h<10?'0':'')+h+':00'; hoursCol.appendChild(l); }
  grid.appendChild(hoursCol);
  const yToTime=(y)=>{ const mins=Math.max(0,Math.min(23*60+45, Math.round(y/HPX*60/15)*15)); const h=Math.floor(mins/60), m=mins%60; return (h<10?'0':'')+h+':'+(m<10?'0':'')+m; };
  days.forEach(iso=>{
    const col=document.createElement('div'); col.className='twk-col'+(iso===todayIso?' today':''); col.style.height=(24*HPX)+'px'; col.dataset.iso=iso;
    let lastBottom=-9;
    (byDay[iso]||[]).sort((a,b)=>String(a.scheduled_at).localeCompare(String(b.scheduled_at))).forEach(s=>{
      const time=locHM(s.scheduled_at); const st=s.status;
      const icon=st==='posted'?' ✅':(st==='failed'?' ⚠️':(st==='posting'?' ⏳':''));
      const movable=(st==='planned'||st==='failed')&&canDo('publish');
      const ch=document.createElement('div'); ch.className='pchip'+(st==='failed'?' failed':'')+(st==='posted'?' posted':'');
      ch.title=(s.result||(st==='planned'?'заплановано':st))+(movable?' · тягни на інший день/час':'');
      ch.innerHTML='<b>'+time+icon+'</b> '+(s.repeat_of?'<span title="Повтор хіта з вічнозеленої черги">♻️</span> ':'')+chanIcons(s.channels)+' '+esc((s.content||'').replace(/\n+/g,' ').slice(0,60))
        +(st!=='posted'&&canDo('publish')?'<span class="pchip-x" data-del="'+s.id+'" title="Прибрати з календаря" style="float:right;margin-left:4px;padding:0 4px;border-radius:4px;color:var(--faint);cursor:pointer">✕</span>':'');
      const [hh,mm]=time.split(':').map(Number);
      let top=(hh*60+mm)/60*HPX;
      if(top<lastBottom+2) top=lastBottom+2; // чіпи на близький час не накладаються
      ch.style.top=top+'px';
      if(movable){ ch.draggable=true; ch.addEventListener('dragstart',ev=>{ ev.dataTransfer.setData('text/plain','slot:'+s.id+':'+time); }); }
      ch.onclick=(ev)=>{ ev.stopPropagation();
        if(ev.target.dataset&&ev.target.dataset.del){ if(!confirm('Прибрати пост з календаря? (сам пост лишиться в Студії)')) return;
          api('/schedule/'+ev.target.dataset.del,{method:'DELETE'}).then(()=>loadPublish()).catch(e=>flash('⚠ '+e.message)); return; }
        openComposer(s.post_id,{scheduledAt:s.scheduled_at,slotId:s.id}); };
      col.appendChild(ch);
      lastBottom=top+(ch.offsetHeight||42);
    });
    col.addEventListener('dragover',ev=>{ev.preventDefault();col.classList.add('over');});
    col.addEventListener('dragleave',()=>col.classList.remove('over'));
    col.addEventListener('drop',async ev=>{ ev.preventDefault(); col.classList.remove('over');
      const d=ev.dataTransfer.getData('text/plain');
      const time=yToTime(ev.clientY-col.getBoundingClientRect().top); // час = точка дропу (крок 15 хв)
      try{
        if(d.indexOf('post:')===0){ await scheduleApi('/schedule','POST',{postId:d.slice(5),scheduledAt:zonedToUTCISO(iso,time)}); await loadPublish(); return; }
        if(d.indexOf('slot:')===0){ const rest=d.slice(5); const sep=rest.indexOf(':'); const slotId=sep>0?rest.slice(0,sep):rest;
          await scheduleApi('/schedule/'+slotId,'PUT',{scheduledAt:zonedToUTCISO(iso,time)}); await loadPublish(); return; }
      }catch(e){ flash('⚠ '+e.message); } });
    col.addEventListener('click',ev=>{ if(ev.target.closest('.pchip')||!canDo('publish')) return; openDayScheduler(iso); });
    grid.appendChild(col);
  });
  // лінія «зараз» у сьогоднішньому дні
  if(days.includes(todayIso)){
    const nowHM=locHM(new Date()); const [nh,nm]=nowHM.split(':').map(Number);
    const line=document.createElement('div'); line.className='twk-now'; line.style.top=((nh*60+nm)/60*HPX)+'px';
    grid.appendChild(line);
    sc.scrollTop=Math.max(0,(nh-2)*HPX); // відкриваємось біля поточного часу
  } else { sc.scrollTop=7.5*HPX; } // інший тиждень - від ~7:30 ранку
}
// ---------- wiring ----------
document.querySelectorAll('[data-run]').forEach(b=>b.onclick=()=>run(+b.dataset.run));
document.querySelectorAll('[data-from]').forEach(b=>b.onclick=()=>runFrom(+b.dataset.from));
$('runAll').onclick=async()=>{ await runFrom(1); setLayout('studio'); flash('Готово - переглянь і затвердь пости.'); };
$('stopBtn').onclick=async()=>{ if(!runId) return; $('stopBtn').textContent='⛔ зупиняю…'; try{ await api('/runs/'+runId+'/cancel',{method:'POST'}); }catch(e){} };
$('sampleBtn').onclick=()=>{ $('transcript').value=SAMPLE; };
$('toCreate').onclick=async()=>{
  const transcript=$('transcript').value.trim();
  if(!transcript){ flash('Спершу вставте транскрипт або імпортуйте джерело.'); return; }
  try{ const r=await api('/sources',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transcript})}); if(r.error) throw new Error(r.error);
    runId=r.runId; localStorage.setItem('kg_run',runId);
    ['o1','o3','o4','o5','o6','o7'].forEach(id=>{const e=$(id); if(e) e.innerHTML='<div class="empty">-</div>';});
    ORDER.forEach(n=>{badge(n,'','очікує');stepEl(n).classList.remove('done','stale');});
    $('transcript').value=''; updRunLabel(); go('create'); setLayout('pipeline'); refresh().catch(()=>{});
  }catch(e){ flash('Помилка: '+e.message); }
};
$('autopilotBtn').onclick=async()=>{
  const transcript=$('transcript').value.trim();
  if(!transcript){ flash('Спершу вставте транскрипт або імпортуйте джерело.'); return; }
  if(!confirm('Автопілот прожене ВСЮ кишку (кілька AI-викликів, ~1-2 хв) і покладе пости на підтвердження. Продовжити?')) return;
  const btn=$('autopilotBtn'); const old=btn.textContent; btn.disabled=true; btn.textContent='🟢 працюю…';
  try{ const r=await api('/sources',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transcript})}); if(r.error) throw new Error(r.error);
    runId=r.runId; localStorage.setItem('kg_run',runId); $('transcript').value=''; updRunLabel();
    go('create'); setLayout('studio'); ORDER.forEach(n=>badge(n,'run','<span class="spin"></span> у черзі'));
    await api('/runs/'+runId+'/autopilot',{method:'POST'}); await refresh(); flash('Готово! Перегляньте й затвердьте пости у «Студії».');
  }catch(e){ flash('Помилка: '+e.message); try{ await refresh(); }catch(_){} }
  finally{ btn.disabled=false; btn.textContent=old; }
};
$('aiDistribute').onclick=async()=>{ if(!confirm('Перерозподілити всі незапощені пости за розкладом зі Стратегії (а мережі, де є твоя статистика, - у їхню найкращу годину)? Затверджені пости, що вже стоять у календарі, буде перекладено; незатверджені й частково опубліковані лишаться на своїх місцях.')) return; const m=$('pubMsg'); m.style.color='var(--muted)'; m.textContent='розподіляю…'; aiBusy('🗓 Розподіляю пости по календарю за стратегією…'); try{ const r=await api('/schedule/auto',{method:'POST'}); m.style.color='var(--brand)'; const bu=Object.entries(r.bestTime||{});
    m.textContent='розподілено: '+r.count+(r.kept?' · лишились на місці: '+r.kept:'')+(bu.length?' · ⏰ '+bu.map(([n,ts])=>(AN_LABEL[n]||n)+' о '+ts.join(', ')).join('; ')+' - найкращий час з твоєї статистики':''); await loadPublish(); }catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; }finally{ aiDone(); } };
$('reloadPub').onclick=()=>loadPublish();
$('newRun').onclick=()=>{
  if(busy) return;
  if(runId && !confirm('Почати новий прогін? Поточні результати лишаться на сервері, але зникнуть з екрана.')) return;
  runId=null; localStorage.removeItem('kg_run'); S={plan:[],schedule:{}};
  ['o1','o3','o4','o5','o6','o7'].forEach(id=>{const e=$(id); if(e) e.innerHTML='<div class="empty">-</div>';});
  $('transcript').value='';
  ORDER.forEach(n=>{badge(n,'','очікує');stepEl(n).classList.remove('done','stale');});
  renderStudio(); renderInbox(); renderStudioSteps({}); renderSourceCard(null);
  updRunLabel();
};
$('logoutBtn').onclick=async()=>{ try{ await api('/auth/logout',{method:'POST'}); }catch(e){} location.href='/login'; };

// ---------- Telegram / Threads / Meta ----------
// 📣 кілька каналів і груп Telegram у бренді: список (основні - куди пост іде без вибору), «＋ Додати
// канал» за @назвою (бот має бути там адміном - сервер перевіряє одразу), «＋ Через бота» для приватного
// каналу без назви (переслати боту пост) і «Прибрати» з попередженням про пости, що обрали цей канал
function renderTgChats(c){ const box=$('tgChatsBox'); if(!box) return; box.style.display=c.hasToken?'':'none'; if(!c.hasToken) return;
  const list=c.chats||[];
  $('tgChats').innerHTML=list.length?list.map(t=>'<div class="acc-row"><span class="nm">'+esc(t.name)+'</span><span class="sub">'+(t.kind==='group'?'група':'канал')+(t.username?' · @'+esc(t.username):'')+'</span>'+(t.main?'<span class="tag">основн'+(t.kind==='group'?'а':'ий')+'</span>':'')
    +(t.posts?'<span class="sub">'+t.posts+' '+anPlural(t.posts,'пост чекає','пости чекають','постів чекають')+' на нього</span>':'')+'<span class="sp"></span>'
    +'<button class="ghost" data-tgrm="'+esc(t.id)+'" data-nm="'+esc(t.name)+'" data-n="'+(t.posts||0)+'">Прибрати</button></div>').join('')
    :'<div class="hint">Каналу ще нема - додай нижче.</div>';
  const via=$('tgChatViaBot'); if(via) via.style.display=(c.sharedBot&&(c.sharedDm!==false||c.usesShared===false))?'':'none';
  $('tgChats').querySelectorAll('[data-tgrm]').forEach(b=>b.onclick=async()=>{ const n=+b.dataset.n;
    if(!confirm('Прибрати «'+b.dataset.nm+'» з бренду? Бот перестане туди публікувати (уже опубліковане лишиться в каналі).'+(n?'\n\n'+n+' '+anPlural(n,'пост обрав','пости обрали','постів обрали')+' саме цей канал - туди вони не вийдуть, поки не обереш інший.':''))) return;
    b.disabled=true;
    try{ const r=await api('/integrations/telegram/chats/remove',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chatId:b.dataset.tgrm})});
      flash('Канал прибрано'+(r.result==='main'?' · основним став наступний':''));
      await loadTelegram(); loadChanStatus(); }catch(e){ flash('⚠ '+e.message); b.disabled=false; } }); }
if($('tgChatAdd')) $('tgChatAdd').onclick=async()=>{ const m=$('tgChatMsg'), v=$('tgChatIn').value.trim();
  if(!v){ m.style.color='var(--danger)'; m.textContent='впиши @назву каналу'; return; }
  m.style.color='var(--muted)'; m.textContent='перевіряю…'; $('tgChatAdd').disabled=true;
  try{ const r=await api('/integrations/telegram/chats',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat:v})}); $('tgChatIn').value='';
    m.style.color='var(--brand)'; m.textContent=r.result==='added'?'✓ «'+r.chat.name+'» додано':r.result==='main'?'✓ «'+r.chat.name+'» підключено основним':'«'+r.chat.name+'» уже в бренді';
    await loadTelegram(); loadChanStatus(); }
  catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } finally{ $('tgChatAdd').disabled=false; } };
if($('tgChatViaBot')) $('tgChatViaBot').onclick=async()=>{ const m=$('tgChatMsg'); m.style.color='var(--muted)'; m.textContent='…';
  try{ const r=await api('/integrations/telegram/connect-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({add:true})});
    m.style.color='var(--ink2)'; m.innerHTML='1) Відкрий <a href="'+esc(r.link)+'" target="_blank" rel="noopener"><b>@'+esc(r.bot)+'</b></a> → Start. 2) Додай бота адміном у новий канал. 3) Перешли боту будь-який пост цього каналу - він додасться до бренду, основний лишиться. Потім онови сторінку.';
    window.open(r.link,'_blank'); }
  catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } };
// Чому спільний бот тут не приймає повідомлень і що робити. Адміну - головний шлях: дати цьому середовищу
// ОКРЕМОГО спільного бота в «Ключах провайдерів» (бета не забирає бота з .env, бо той самий працює на
// проді); решті - власний бот бренду.
function renderTgSharedOff(c,off){ const box=$('tgSharedOff'); if(!box) return; box.style.display=off?'block':'none'; if(!off) return;
  const bot=c.bot?'@'+esc(c.bot):'спільний бот';
  const why=c.sharedWhy==='foreign'?'⚠️ '+bot+' зараз працює на <b>'+esc(c.sharedHost||'іншому сервісі')+'</b>: туди веде його вебхук, тож тут він повідомлень не приймає.'
    :c.sharedWhy==='dead'?'⚠️ Telegram не визнає токен спільного бота '+bot+' - його перевипустили в @BotFather.'
    :'⚠️ У цьому середовищі спільний бот '+bot+' <b>не приймає повідомлень</b>: той самий бот працює на основному сервісі, і бета його не забирає. Публікація в уже підключений канал працює, а підключення через бота й DM-фічі - ні.';
  const fix=c.admin
    ?'<div style="margin-top:6px;color:var(--ink2)">Як виправити: дай цьому середовищу окремого спільного бота - <b>Налаштування → Профіль → 🔑 Ключі провайдерів → 🤖 Telegram-бот</b>, токен бота, якого не використовує основний сервіс (@BotFather → /mybots → бот → API Token). Бета одразу візьме його собі для всіх брендів.'+(c.sharedWhy==='foreign'?' Щоб забрати саме цього бота, встав його токен там же й підтвердь «забрати».':'')+' <button class="ghost" id="tgOpenKeys" style="margin-left:4px">🔑 Відкрити ключі</button></div>'
    :'<div style="margin-top:6px;color:var(--ink2)">Як виправити: свій бот бренду в «⚙️ Розширені налаштування» (@BotFather → /newbot → токен сюди) - він одразу візьме на себе всі DM-фічі саме тут. Або попроси адміністратора дати цьому середовищу окремого спільного бота.</div>';
  box.innerHTML=why+fix;
  const k=$('tgOpenKeys'); if(k) k.onclick=()=>{ selectView('settings','profile'); setTimeout(()=>{ const p=$('admKeysPanel'); if(p) p.scrollIntoView({behavior:'smooth',block:'start'}); },250); };
}
// 📲 Сторіс у профілі Telegram (Telegram Business): з яким профілем працює бренд і як підключити
async function loadTgStory(){ const box=$('tgStory'); if(!box) return; let v=null; try{ v=await api('/integrations/tgstory'); }catch(e){ box.innerHTML=''; return; }
  const b=v.brand, bot=v.bot?'@'+v.bot:'наш бот';
  const steps='<ol style="margin:6px 0 0 18px;padding:0;font-size:13px;line-height:1.7">'
    +(v.linked?'':'<li>Спершу «🤖 Підключити наш бот» вище й Start - так бот знає, що це ти.</li>')
    +'<li>Telegram на телефоні → Налаштування → <b>Telegram Business</b> → <b>Чат-боти</b>.</li>'
    +'<li>Впиши <b>'+esc(bot)+'</b>. Доступ до чатів - «Лише обрані» і нічого не обирай: бот не читає твоїх чатів.</li>'
    +'<li>Увімкни право <b>«Керування історіями»</b> (Manage stories) → «Додати».</li>'
    +'<li>Бот напише тобі «📲 Telegram Business підключено» - і сторіс цього бренду підуть у твій профіль.</li></ol>';
  let html='';
  if(b) html+='<div class="acc-row"><span class="nm">'+esc(b.label)+'</span><span class="sub">'+(b.enabled?(b.can_stories?'✅ сторіс підуть сюди':'⚠ без права на сторіс - Telegram Business → Чат-боти → бот → «Керування історіями»'):'⚠ бот відключено від Telegram Business')+'</span><button class="ghost" id="tgStoryOff" style="margin-left:auto">Відʼєднати від бренду</button></div>';
  const other=(v.mine||[]).filter(m=>!m.here&&m.enabled);
  if(other.length) html+=other.map(m=>'<div class="acc-row"><span class="nm">'+esc(m.label)+'</span><span class="sub">твій профіль'+(m.can_stories?'':' · ⚠ без права на сторіс')+'</span><button class="ghost" data-tguse="'+esc(m.id)+'" style="margin-left:auto">Використати тут</button></div>').join('');
  if(!b) html+=(other.length?'':'<div class="hint">Ще не підключено. Як:</div>')+steps;
  else html+='<details class="disc" style="margin-top:6px"><summary>Як підключити інший профіль</summary><div style="padding:0 12px 10px">'+steps+'</div></details>';
  box.innerHTML=html;
  const off=$('tgStoryOff'); if(off) off.onclick=async()=>{ if(!confirm('Сторіс бренду більше не йтимуть у цей профіль Telegram. Відʼєднати?')) return; try{ await api('/integrations/tgstory/off',{method:'POST'}); loadTgStory(); flash('відʼєднано'); }catch(e){ flash('⚠ '+e.message); } };
  box.querySelectorAll('[data-tguse]').forEach(x=>x.onclick=async()=>{ x.disabled=true; try{ const r=await api('/integrations/tgstory/use',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:x.dataset.tguse})}); flash('📲 сторіс бренду підуть у '+r.label); loadTgStory(); }catch(e){ flash('⚠ '+e.message); x.disabled=false; } });
  const rb=document.createElement('div'); rb.id='tgRelay'; rb.style.marginTop='10px'; box.appendChild(rb); loadTgRelay(); }
// 🤖 Свій бот, що вже працює деінде (Telegram Business зайнятий ним): Holos тримає токен лише для сторіс,
// вебхук бота не чіпає, а бот сам пересилає підключення й (за бажанням) власні повідомлення людини
function relayAgo(t){ if(!t) return ''; const m=Math.round((Date.now()-new Date(t).getTime())/60000); return m<1?'щойно':m<60?m+' хв тому':m<1440?Math.round(m/60)+' год тому':Math.round(m/1440)+' дн тому'; }
async function loadTgRelay(){ const box=$('tgRelay'); if(!box) return; const $r=(id)=>box.querySelector('#'+id); let v=null; try{ v=(await api('/integrations/tgrelay')).relay; }catch(e){ box.innerHTML=''; return; }
  if(!box.isConnected) return;
  if(!v){
    box.innerHTML='<details class="disc"><summary>🤖 Telegram Business уже зайнятий твоїм ботом?</summary><div style="padding:4px 14px 12px">'
      +'<div class="hint" style="line-height:1.6">Telegram дає підключити до Business лише одного бота. Якщо там уже твій бот (відповідає людям тощо), відключати його не треба: сторіс ставитиме він. Holos не чіпає його вебхук і не забирає повідомлень - бот сам пересилає Holos лише підключення Business, а за бажанням і твої власні повідомлення для ідей. Повідомлення клієнтів Holos не приймає.</div>'
      +'<div class="fld" style="margin-top:8px"><label class="fl">Токен твого бота (з @BotFather)</label><input class="txt" type="password" id="relayToken" placeholder="123456789:AAH…" autocomplete="off"></div>'
      +'<div class="btnrow"><button class="primary" id="relayAdd">Підключити без перехоплення</button></div><div id="relayMsg" class="out"></div></div></details>';
    $r('relayAdd').onclick=async()=>{ const b=$r('relayAdd'); b.disabled=true; try{ const r=await api('/integrations/tgrelay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:$r('relayToken').value})}); flash('🤖 @'+r.bot+' підключено - тепер додай дві змінні в .env бота'+(r.canBusiness?'':' (у @BotFather увімкни боту Business Mode)')); loadTgRelay(); }catch(e){ $r('relayMsg').innerHTML='<div class="card" style="color:var(--danger)">⚠ '+esc(e.message)+'</div>'; b.disabled=false; } };
    return; }
  const conn=v.conn;
  const state=conn?(conn.enabled?(conn.can_stories?'✅ Telegram Business: '+esc(conn.label)+' - сторіс підуть через цього бота':'⚠ у бота нема права на сторіс: Telegram Business → Чат-боти → бот → «Керування історіями»'):'⚠ бот відключено від Telegram Business')
    :(v.lastSeen?'бот уже звʼязувався ('+relayAgo(v.lastSeen)+'), але підключення Business ще не переслав':'бот ще нічого не пересилав - додай у .env бота дві змінні нижче й перезапусти його');
  const envTxt=v.url?('HOLOS_RELAY_URL='+v.url+'\nHOLOS_RELAY_SECRET='+v.secret):'';
  box.innerHTML='<div class="card" style="padding:10px 12px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>🤖 Свій бот @'+esc(v.bot)+'</b><span class="sub" style="color:var(--muted)">Holos його не перехоплює'+(v.lastSeen?' · писав '+relayAgo(v.lastSeen):'')+'</span><button class="ghost" id="relayOff" style="margin-left:auto">Відʼєднати</button></div>'
    +'<div style="margin-top:6px;font-size:13px">'+state+'</div>'
    +(envTxt?'<div class="hint" style="margin-top:8px">Дві змінні в <code>.env</code> бота на сервері (не в чат):</div><pre id="relayEnv" style="white-space:pre-wrap;word-break:break-all;font-size:12px;margin:4px 0 0;padding:8px;border-radius:8px;background:var(--bg2,rgba(0,0,0,.05))">'+esc(envTxt)+'</pre><div class="btnrow" style="margin-top:4px"><button class="ghost" id="relayCopy">⧉ Скопіювати</button></div>':'')
    +'<label style="display:flex;gap:8px;align-items:flex-start;margin-top:10px;font-size:13px;line-height:1.5"><input type="checkbox" id="relayIdeas"'+(v.ideas?' checked':'')+(v.url?'':' disabled')+'> <span><b>💡 Ідеї для постів з моїх повідомлень.</b> Бот пересилає твої власні повідомлення. Щовечора о 21:00 Holos бере з них 0-3 думки для постів у Банк ідей, а сам текст стирає (не пізніше ніж за 48 год).'+(v.ideas&&v.notes?' У черзі до вечора: '+v.notes+'.':'')+'</span></label>'
    +'<label style="display:flex;gap:8px;align-items:flex-start;margin-top:8px;font-size:13px;line-height:1.5"><input type="checkbox" id="relayClients"'+(v.clients?' checked':'')+(v.url?'':' disabled')+'> <span><b>👥 І питання клієнтів (знеособлено).</b> Бот пересилатиме й повідомлення клієнтів. Holos ще до збереження вирізає з них телефони, пошти, посилання, ніки й номери, а в ідеї бере лише теми, про які клієнти питають, без цитат, імен і подробиць. Текст стирається так само. Дані клієнтів - твоя відповідальність: згадай це у своїй політиці приватності. Бот дізнається про галочку з першого ж повідомлення, яке ти напишеш.'+(v.clients&&v.clientNotes?' Питань у черзі: '+v.clientNotes+'.':'')+'</span></label>'
    +((v.ideas||v.clients)&&(v.notes||v.clientNotes)&&v.url?'<div class="btnrow" style="margin-top:6px"><button class="ghost" id="relayNow">💡 Зібрати ідеї зараз</button></div>':'')+'</div>';
  const cp=$r('relayCopy'); if(cp) cp.onclick=()=>{ try{ navigator.clipboard.writeText(envTxt); flash('Скопійовано - встав у .env бота'); }catch(e){} };
  $r('relayOff').onclick=async()=>{ if(!confirm('Holos більше не ставитиме сторіс через цього бота й не братиме ідей із твоїх повідомлень. Сам бот працює далі. Відʼєднати?')) return; try{ await api('/integrations/tgrelay/off',{method:'POST'}); loadTgStory(); flash('відʼєднано'); }catch(e){ flash('⚠ '+e.message); } };
  const rn=$r('relayNow'); if(rn) rn.onclick=async()=>{ rn.disabled=true; rn.textContent='⏳ шукаю думки…'; try{ const r=await api('/integrations/tgrelay/ideas-now',{method:'POST'}); flash(r.ideas.length?'💡 '+r.ideas.length+' ідеї в Банку ідей':'з '+r.notes+' повідомлень постів не вийшло - текст стерто'); loadTgRelay(); }catch(e){ flash('⚠ '+e.message); rn.disabled=false; rn.textContent='💡 Зібрати ідеї зараз'; } };
  const ci=$r('relayIdeas'); if(ci) ci.onchange=async()=>{ try{ await api('/integrations/tgrelay/ideas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({on:ci.checked})}); flash(ci.checked?'💡 ідеї з твоїх повідомлень - щовечора':'вимкнено, черга стерта'); loadTgRelay(); }catch(e){ flash('⚠ '+e.message); ci.checked=!ci.checked; } };
  const cc=$r('relayClients'); if(cc) cc.onchange=async()=>{ if(cc.checked&&!confirm('Бот пересилатиме Holos і повідомлення твоїх клієнтів. Holos знеособлює їх до збереження, бере лише теми питань і стирає текст не пізніше ніж за 48 год. Увімкнути?')){ cc.checked=false; return; } try{ await api('/integrations/tgrelay/ideas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clients:cc.checked})}); flash(cc.checked?'👥 питання клієнтів - теж у вечірні ідеї':'вимкнено, питання клієнтів стерто'); loadTgRelay(); }catch(e){ flash('⚠ '+e.message); cc.checked=!cc.checked; } }; }
async function loadTelegram(){ loadTgStory(); try{ const c=await api('/integrations/telegram'); renderTgChats(c); $('tgChannel').value=c.channelChatId||''; $('tgGroup').value=c.groupChatId||''; if(c.hasToken) $('tgToken').placeholder='•••••••• (токен збережено - лиши порожнім, щоб не міняти)'; if($('tgSharedBox')) $('tgSharedBox').style.display=c.sharedBot?'block':'none';
  // спільний бот є, але його DM мертві на цьому інстансі (бета) - кажемо це ДО кліку, а кнопку
  // підключення глушимо: інакше вона видає посилання, яке нікуди не веде
  // (бренд із власним живим ботом від цього не залежить - у нього «Підключити наш бот» веде у свого бота)
  const off=c.sharedBot&&c.usesShared!==false&&c.sharedDm===false; renderTgSharedOff(c,off);
  if($('tgConnectBot')){ $('tgConnectBot').disabled=!!off; $('tgConnectBot').title=off?'У цьому середовищі спільний бот не приймає повідомлень - див. пояснення вище':''; } if($('tgConnMsg')&&c.channelTitle) $('tgConnMsg').innerHTML='✅ підключено: <b>'+esc(c.channelTitle)+'</b>'
    // канал підключав попередній спільний бот: він публікує далі, а тут - як перейти на нового
    +(c.formerBot?'<div class="hint">🔁 Канал підключено через попереднього бота <b>@'+esc(c.formerBot)+'</b> - він і далі публікує. Щоб перейти на <b>@'+esc(c.bot||'')+'</b>: натисни «Підключити наш бот», додай його адміном у канал і перешли йому будь-який пост.</div>':''); }catch(e){} }
if($('tgConnectBot')) $('tgConnectBot').onclick=async()=>{ const m=$('tgConnMsg'); m.style.color='var(--muted)'; m.textContent='…'; try{ const r=await api('/integrations/telegram/connect-link',{method:'POST'}); const steps=$('tgBotSteps'); if(steps){ steps.style.display='block'; steps.innerHTML='1) Відкрий <a href="'+r.link+'" target="_blank"><b>@'+esc(r.bot)+'</b></a> → натисни <b>Start</b>.<br>2) Додай бота <b>адміном</b> у свій канал.<br>3) Перешли боту будь-який пост із каналу.<br>Потім онови цю сторінку - канал зʼявиться тут.'; } m.textContent=''; window.open(r.link,'_blank'); }catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } };
async function loadThreads(){
  try{ const c=await api('/integrations/threads'); const st=$('thStatus'), conn=$('thConnect'), dis=$('thDisconnect'), add=$('thAdd'), box=$('thAccs'); if(!st) return;
    if(!c.configured){ st.textContent='🕓 Підключення Threads тимчасово недоступне.'; [conn,dis,add,box].forEach(b=>b&&(b.style.display='none')); return; }
    const accs=c.accounts||[];
    if(c.hasToken){
      st.innerHTML=accs.length>1?'✅ Підключено акаунтів: <b>'+accs.length+'</b> - пост іде основним, інший обираєш у композері':'✅ Підключено'+(c.username?(' як <b>@'+esc(c.username)+'</b>'):'');
      if(conn)conn.style.display='none'; if(dis){ dis.style.display='inline-flex'; dis.textContent=accs.length>1?'Відключити всі':'Відключити'; } if(add)add.style.display='inline-flex'; if($('thStratBox'))$('thStratBox').style.display='';
      // 👥 кілька акаунтів (особистий і компанії): список лише коли їх більше одного
      if(box){ box.style.display=accs.length>1?'':'none';
        box.innerHTML=accs.length>1?accs.map(a=>'<div class="acc-row"><span class="nm">@'+esc(a.username||a.userId)+'</span>'+(a.main?'<span class="tag">основний</span>':'')
          +(a.posts?'<span class="sub">'+a.posts+' '+anPlural(a.posts,'пост чекає','пости чекають','постів чекають')+' на нього</span>':'')+'<span class="sp"></span>'
          +(a.main?'':'<button class="ghost" data-thmain="'+esc(a.userId)+'" title="Нові пости без явного вибору підуть цим акаунтом">Зробити основним</button>')
          +'<button class="ghost" data-thrm="'+esc(a.userId)+'" data-nm="'+esc(a.username||'')+'" data-n="'+(a.posts||0)+'">Прибрати</button></div>').join(''):'';
        box.querySelectorAll('[data-thmain]').forEach(b=>b.onclick=async()=>{ b.disabled=true; try{ await api('/integrations/threads/accounts/main',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:b.dataset.thmain})}); flash('Основний акаунт Threads змінено ✓'); await loadThreads(); loadChanStatus(); }catch(e){ flash('⚠ '+e.message); b.disabled=false; } });
        box.querySelectorAll('[data-thrm]').forEach(b=>b.onclick=async()=>{ const n=+b.dataset.n;
          if(!confirm('Прибрати @'+b.dataset.nm+' з бренду?'+(n?'\n\n'+n+' '+anPlural(n,'пост обрав','пости обрали','постів обрали')+' саме цей акаунт - вони не вийдуть, поки не обереш у них інший.':'')+'\n\nКоментарі й статистика вже опублікованих ним постів теж зупиняться (їх бачить лише він).')) return;
          try{ await api('/integrations/threads/accounts/remove',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:b.dataset.thrm})}); await loadThreads(); loadChanStatus(); }catch(e){ flash('⚠ '+e.message); } }); }
    }
    else { st.textContent='Не підключено.'; if(conn)conn.style.display='inline-flex'; if(dis)dis.style.display='none'; if(add)add.style.display='none'; if(box)box.style.display='none'; if($('thStratBox'))$('thStratBox').style.display='none'; }
  }catch(e){}
}
$('thDisconnect').onclick=async()=>{ if(!confirm($('thDisconnect').textContent==='Відключити всі'?'Відключити всі акаунти Threads від бренду?':'Відключити Threads?')) return; try{ await api('/integrations/threads/disconnect',{method:'POST'}); await loadThreads(); }catch(e){} };
if($('thAdd')) $('thAdd').onclick=()=>openThreadsConnect(true);
// Threads не віддає списку акаунтів (на відміну від FB-сторінок): підключається той профіль,
// під яким ти залогінений у threads.net. Тому перед OAuth - крок «який акаунт підключаємо».
// add=true - ДОДАТИ ще один акаунт у бренд (особистий і компанії), основний лишається як був.
function openThreadsConnect(add){
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='70';
  ov.innerHTML='<div class="modal-card" style="max-width:480px;padding:20px">'
    +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:16px">🧵 '+(add?'Який акаунт Threads додаємо?':'Який Threads підключаємо?')+'</b><button class="icon" id="tcX" style="margin-left:auto">✕</button></div>'
    +'<div style="font-size:13px;color:var(--ink2);line-height:1.6">Підключиться акаунт, під яким ти <b>зараз залогінений у Threads</b> у цьому браузері. '+(add?'Щоб додати інший (наприклад, акаунт компанії поруч з особистим), спершу перемкнись у Threads на нього.':'Якщо акаунтів кілька - спершу перемкнись на потрібний.')+'</div>'
    +'<div class="btnrow" style="margin-top:14px;flex-wrap:wrap">'
    +'<a class="btn ghost" href="https://www.threads.net/settings" target="_blank" rel="noopener">🔄 Перемкнути акаунт у Threads</a>'
    +'<button class="primary" id="tcGo" style="margin-left:auto">✓ Так, підключити цей</button></div>'
    +'<div class="hint" style="margin-top:8px">Перемкнув? Повернись сюди і натисни «Підключити цей». У вікні авторизації Threads теж можна змінити акаунт.'+(add?' Якщо підключиться той, що вже є в бренді, - він просто отримає свіжий доступ.':'')+'</div></div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#tcX').onclick=close;
  ov.querySelector('#tcGo').onclick=()=>{ close(); connectPopup('/api/integrations/threads/connect'+(add===true?'?add=1':'')); };
  return false;
}
async function loadLinkedin(){
  try{ const c=await api('/integrations/linkedin'); const st=$('liStatus'), conn=$('liConnect'), dis=$('liDisconnect'); if(!st) return;
    if(!c.configured){ st.textContent='🕓 Скоро: чекаємо схвалення застосунку від LinkedIn.'; if(conn)conn.style.display='none'; if(dis)dis.style.display='none'; return; }
    if(c.hasToken&&c.expired){ st.innerHTML='⚠ Токен протух (60 днів) - перепідключи.'; if(conn){conn.style.display='inline-flex'; conn.textContent='🔄 Перепідключити';} if(dis)dis.style.display='inline-flex'; }
    else if(c.hasToken){ st.innerHTML='✅ Підключено'+(c.name?(' як <b>'+esc(c.name)+'</b>'):''); if(conn)conn.style.display='none'; if(dis)dis.style.display='inline-flex'; }
    else { st.textContent='Не підключено.'; if(conn)conn.style.display='inline-flex'; if(dis)dis.style.display='none'; }
  }catch(e){}
}
if($('liDisconnect')) $('liDisconnect').onclick=async()=>{ if(!confirm('Відключити LinkedIn?')) return; try{ await api('/integrations/linkedin/disconnect',{method:'POST'}); await loadLinkedin(); }catch(e){} };
async function loadYoutube(){
  try{ const c=await api('/integrations/youtube'); const st=$('ytStatus'), conn=$('ytConnect'), dis=$('ytDisconnect'); if(!st) return;
    if(!c.configured){ st.textContent='🕓 Підключення YouTube тимчасово недоступне.'; if(conn)conn.style.display='none'; if(dis)dis.style.display='none'; return; }
    if(c.hasToken){ st.innerHTML='✅ Підключено'+(c.name?(' канал <b>'+esc(c.name)+'</b>'):'')+' · відео-пости йдуть туди з композера, бота й Claude'; if(conn){ conn.style.display='inline-flex'; conn.textContent='🔄 Інший канал'; } if(dis)dis.style.display='inline-flex'; }
    else { st.textContent='Не підключено.'; if(conn)conn.style.display='inline-flex'; if(dis)dis.style.display='none'; }
  }catch(e){}
}
if($('ytDisconnect')) $('ytDisconnect').onclick=async()=>{ if(!confirm('Відключити YouTube?')) return; try{ await api('/integrations/youtube/disconnect',{method:'POST'}); await loadYoutube(); }catch(e){} };
async function loadTiktok(){
  try{ const c=await api('/integrations/tiktok'); const st=$('ttStatus'), conn=$('ttConnect'), dis=$('ttDisconnect'); if(!st) return;
    // ключів застосунку TikTok ще нема: адміну - куди їх вставити (до перевірки TikTok - ключі Sandbox), решті - «скоро»
    if(!c.configured){
      if(c.admin){ st.innerHTML=L('🔑 Ключів застосунку TikTok тут ще нема. Встав <b>Client key</b> і <b>Client secret</b> у Налаштування → Профіль → 🔑 Ключі провайдерів → 🌐 Застосунки мереж. Поки TikTok не перевірив застосунок - ключі <b>Sandbox</b> (developers.tiktok.com → твій застосунок → Sandbox).','🔑 TikTok app keys are not set here yet: Settings → Profile → Provider keys → Network apps.')+' <button class="ghost" id="ttOpenKeys" style="margin-left:4px">'+L('🔑 Відкрити ключі','🔑 Open keys')+'</button>';
        const k=$('ttOpenKeys'); if(k) k.onclick=()=>{ selectView('settings','profile'); setTimeout(()=>{ const p=$('admKeysPanel'); if(p) p.scrollIntoView({behavior:'smooth',block:'start'}); },250); }; }
      else st.textContent=L('🕓 Скоро: чекаємо схвалення застосунку від TikTok.','🕓 Coming soon.');
      if(conn)conn.style.display='none'; if(dis)dis.style.display='none'; return; }
    const sb=c.sandbox?'<div style="margin-top:6px;font-size:12px;color:var(--amber)">'+L('🧪 Тестовий режим TikTok (Sandbox): підключитись можуть лише TikTok-акаунти зі списку Target users застосунку, а поки TikTok не перевірив Holos - відео виходять лише з «Хто бачить: Лише я», і сам акаунт TikTok має бути приватним.','Sandbox: until TikTok approves the app, videos can be posted only to a private account and are visible only to you (“Only me”).')+'</div>':'';
    if(c.hasToken){ st.innerHTML='✅ '+L('Підключено як ','Connected as ')+(c.avatar?'<img class="ttav" src="'+esc(c.avatar)+'" alt="" onerror="this.remove()">':'')+'<b>'+esc(c.name||'TikTok')+'</b>'+(c.username?' <span style="color:var(--muted)">@'+esc(c.username)+'</span>':'')
      +(c.direct?L(' · пряма публікація і чернетки',' · direct posting and drafts'):L(' · поки лише чернетки в TikTok (пряма публікація для Holos ще не ввімкнена)',' · drafts only (direct posting is not enabled yet)'))+sb;
      if(conn){ conn.style.display='inline-flex'; conn.textContent=L('🔄 Підключити заново','🔄 Reconnect TikTok'); } if(dis)dis.style.display='inline-flex'; }
    else { st.innerHTML=L('Не підключено.','Not connected.')+sb; if(conn){ conn.style.display='inline-flex'; conn.textContent=L('🔗 Підключити TikTok','🔗 Connect TikTok'); } if(dis)dis.style.display='none'; }
  }catch(e){}
}
if($('ttDisconnect')) $('ttDisconnect').onclick=async()=>{ if(!confirm(L('Відключити TikTok?','Disconnect TikTok?'))) return; try{ await api('/integrations/tiktok/disconnect',{method:'POST'}); await loadTiktok(); }catch(e){} };
// 🎥 персональна b-roll бібліотека (вставки з автором у рілсах)
async function loadBroll(){
  const list=$('brollList'); if(!list) return;
  try{ const rows=await api('/media'); const br=(rows||[]).filter(m=>m.source==='broll');
    list.innerHTML=br.length?br.map(m=>'<div style="position:relative;border:1px solid var(--line);border-radius:9px;overflow:hidden;width:110px"><video src="/media/'+esc(m.filename)+'" style="width:110px;height:150px;object-fit:cover;display:block" muted preload="metadata"></video><button class="icon brDel" data-id="'+m.id+'" title="Видалити" style="position:absolute;top:4px;right:4px;background:rgba(0,0,0,.55);color:#fff;border-radius:6px">✕</button></div>').join('')
      :'<div style="font-size:12.5px;color:var(--faint)">Поки порожньо - завантаж перші відео з собою в кадрі.</div>';
    list.querySelectorAll('.brDel').forEach(b=>b.onclick=async()=>{ if(!confirm('Видалити це відео з бібліотеки?')) return; try{ await api('/media/'+b.dataset.id,{method:'DELETE'}); loadBroll(); }catch(e){ flash('⚠ '+e.message); } });
  }catch(e){}
}
if($('brollUpload')) $('brollUpload').onclick=async()=>{ const inp=$('brollFile'), msg=$('brollMsg'); const files=inp&&inp.files; if(!files||!files.length){ msg.textContent='обери відео-файли'; return; }
  msg.textContent='завантаження…';
  const r=await uploadInBatches(files,'/api/media?source=broll',(d,t,p)=>{ msg.textContent=upMsg(d,t,p); });
  msg.textContent=r.failed.length?uploadReport(r):'✓ додано '+r.saved.length; inp.value=''; loadBroll(); };
async function loadMeta(){
  try{ const c=await api('/integrations/meta'); const st=$('mtStatus'), conn=$('mtConnect'), dis=$('mtDisconnect'), stats=$('mtStats'); if(!st) return;
    if(!c.configured){ st.textContent='🕓 Підключення Facebook/Instagram тимчасово недоступне.'; [conn,dis,stats].forEach(b=>b&&(b.style.display='none')); return; }
    const accs=c.accounts||[];
    if(c.hasToken){ st.innerHTML=accs.length>1?'✅ Підключено Сторінок: <b>'+accs.length+'</b> - пост іде основною, іншу обираєш у композері':'✅ Підключено'+(c.pageName?(' · FB: <b>'+esc(c.pageName)+'</b>'):'')+(c.igUsername?(' · IG: <b>@'+esc(c.igUsername)+'</b>'):''); if(conn)conn.style.display='none'; if(dis){ dis.style.display='inline-flex'; dis.textContent=accs.length>1?'Відключити всі':'Відключити'; } if(stats)stats.style.display='inline-flex'; if($('mtVoice'))$('mtVoice').style.display=c.igUsername?'inline-flex':'none'; renderMetaAccs(accs); }
    else { st.textContent='Не підключено.'; if(conn)conn.style.display='inline-flex'; if(dis)dis.style.display='none'; if(stats)stats.style.display='none'; if($('mtVoice'))$('mtVoice').style.display='none'; if($('mtAccs'))$('mtAccs').style.display='none'; }
    // ➕ розширені дозволи - окремим вікном Meta, лише коли потрібні: базове підключення від них не залежить
    const ex=$('mtExtras');
    if(ex){ if(!c.hasToken){ ex.style.display='none'; }
      else { const ext=c.extras||{};
        const row2=(key,title,why,btn)=>{ const v=ext[key];
          return '<div class="card" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:9px 12px;margin-top:6px"><span style="font-size:13px"><b>'+title+'</b> <span style="color:var(--muted)">- '+why+'</span></span><span style="flex:1"></span>'
            +(v===true?'<span style="color:var(--brand);font-weight:700;font-size:12.5px">✓ дозволено</span>'
              :'<button class="ghost" data-mtadd="'+key+'" style="font-size:12.5px">'+btn+'</button>')+'</div>'; };
        ex.style.display='';
        ex.innerHTML=row2('comments','💬 Перший коментар','коментар під постом в Instagram і Facebook одразу після публікації','💬 Дозволити коментарі')
          +row2('insights','📈 Перегляди постів Facebook','скільки людей побачили кожен допис - в Аналітиці','📈 Дозволити статистику')
          +row2('inbox','📥 Коментарі людей у Facebook','читати й відповідати на коментарі під дописами Сторінки в «💬 Коментарі» (Instagram уже працює з «Дозволити коментарі»)','📥 Дозволити читати коментарі')
          +'<div class="hint" style="margin-top:4px">Відкриється вікно Meta: залиш галочки увімкненими. Поки Meta не схвалила застосунок, це працює для власника застосунку й запрошених тестерів.</div>';
        ex.querySelectorAll('[data-mtadd]').forEach(b=>b.onclick=()=>connectPopup('/api/integrations/meta/connect?add='+b.dataset.mtadd)); } }
  }catch(e){}
}
$('mtDisconnect').onclick=async()=>{ if(!confirm($('mtDisconnect').textContent==='Відключити всі'?'Відключити всі Сторінки Facebook (і їхній Instagram) від бренду?':'Відключити Facebook/Instagram?')) return; try{ await api('/integrations/meta/disconnect',{method:'POST'}); await loadMeta(); }catch(e){} };
// 👥 Сторінки бренду (особиста й компанії, кожна зі своїм Instagram) + ті, що доступні з входу Meta
async function renderMetaAccs(accs){
  const box=$('mtAccs'); if(!box) return;
  let avail=[]; try{ const pages=await api('/integrations/meta/pages'); avail=(Array.isArray(pages)?pages:[]).filter(p=>!p.added); }catch(e){ /* вхід Meta протух - список доданих усе одно покажемо */ }
  const row=(p)=>'<div class="acc-row"><span class="nm">'+esc(p.pageName)+'</span>'+(p.igUsername?'<span class="sub">IG @'+esc(p.igUsername)+'</span>':'<span class="sub">без Instagram</span>')+(p.main?'<span class="tag">основна</span>':'')
    +(p.posts?'<span class="sub">'+p.posts+' '+anPlural(p.posts,'пост чекає','пости чекають','постів чекають')+' на неї</span>':'')+'<span class="sp"></span>'
    +(p.main?'':'<button class="ghost" data-mtmain="'+esc(p.pageId)+'" title="Нові пости без явного вибору підуть сюди">Зробити основною</button>')
    +(accs.length>1?'<button class="ghost" data-mtrm="'+esc(p.pageId)+'" data-nm="'+esc(p.pageName)+'" data-n="'+(p.posts||0)+'">Прибрати</button>':'')+'</div>';
  box.style.display='';
  box.innerHTML=(accs.length>1?'<div class="acc-h">СТОРІНКИ В БРЕНДІ</div>'+accs.map(row).join(''):'')
    +(avail.length?'<div class="acc-h">ЩЕ МОЖНА ДОДАТИ (доступні з твого входу в Meta)</div>'+avail.map(p=>'<div class="acc-row avail"><span class="nm">'+esc(p.name)+'</span>'+(p.ig?'<span class="sub">IG @'+esc(p.ig)+'</span>':'<span class="sub">без Instagram</span>')+'<span class="sp"></span><button class="ghost" data-mtadd="'+esc(p.id)+'">＋ Додати до бренду</button></div>').join(''):'')
    +'<div class="hint" style="margin:2px 0 0">Потрібної Сторінки нема в списку? <a href="#" data-mtmore="1" style="color:var(--brand)">＋ Ще Сторінка</a> - у вікні Meta відміть її галочкою (особисті профілі й групи Facebook через API не публікуються - лише Сторінки).</div>';
  box.querySelectorAll('[data-mtadd]').forEach(b=>b.onclick=async()=>{ b.disabled=true; try{ await api('/integrations/meta/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pageId:b.dataset.mtadd})}); flash('Сторінку додано ✓ - обирай її в композері'); await loadMeta(); loadChanStatus(); }catch(e){ flash('⚠ '+e.message); b.disabled=false; } });
  box.querySelectorAll('[data-mtmain]').forEach(b=>b.onclick=async()=>{ b.disabled=true; try{ await api('/integrations/meta/accounts/main',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pageId:b.dataset.mtmain})}); flash('Основну Сторінку змінено ✓'); await loadMeta(); loadChanStatus(); }catch(e){ flash('⚠ '+e.message); b.disabled=false; } });
  box.querySelectorAll('[data-mtrm]').forEach(b=>b.onclick=async()=>{ const n=+b.dataset.n;
    if(!confirm('Прибрати Сторінку «'+b.dataset.nm+'» (і її Instagram) з бренду?'+(n?'\n\n'+n+' '+anPlural(n,'пост обрав','пости обрали','постів обрали')+' саме її - вони не вийдуть, поки не обереш у них іншу.':'')+'\n\nКоментарі й статистика вже опублікованих нею постів теж зупиняться.')) return;
    try{ await api('/integrations/meta/accounts/remove',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pageId:b.dataset.mtrm})}); await loadMeta(); loadChanStatus(); }catch(e){ flash('⚠ '+e.message); } });
  const more=box.querySelector('[data-mtmore]'); if(more) more.onclick=(e)=>{ e.preventDefault(); connectPopup('/api/integrations/meta/connect'); };
}
$('mtVoice').onclick=async()=>{ const b=$('mtVoice'); const o=b.textContent; b.disabled=true; b.textContent='…читаю пости'; aiBusy('📸 Читаю пости Instagram і виводжу голос бренду…'); try{ const r=await api('/integrations/meta/import-voice',{method:'POST'}); flash('✨ Голос, нішу й мову виведено з '+r.count+' постів IG'); if(r.derived&&typeof renderDerived==='function') renderDerived(r.derived); await loadSettings(); }catch(e){ flash('⚠ '+e.message); } finally{ b.disabled=false; b.textContent=o; aiDone(); } };
$('mtStats').onclick=async()=>{ const o=$('mtStatsOut'); o.innerHTML='<div class="empty"><span class="spin"></span> завантаження…</div>';
  try{ const s=await api('/integrations/meta/stats');
    const one=(x)=>(x.facebook?('<div class="card">📘 <b>'+esc(x.facebook.name||x.pageName||'FB')+'</b>: '+(x.facebook.followers_count||x.facebook.fan_count||0)+' підписників</div>'):'')+(x.instagram?('<div class="card">📸 <b>@'+esc(x.instagram.username||'')+'</b>: '+(x.instagram.followers_count||0)+' підписників · '+(x.instagram.media_count||0)+' постів</div>'):'');
    const all=[s].concat(s.extra||[]).map(one).join(''); // 👥 кожна Сторінка бренду окремо
    o.innerHTML=all||'<div class="empty">Немає даних.</div>'; }catch(e){ o.innerHTML='<div class="card" style="color:var(--danger)">⚠ '+esc(e.message)+'</div>'; } };
$('tgSave').onclick=async()=>{ try{ const body={botToken:$('tgToken').value,channelChatId:$('tgChannel').value,groupChatId:$('tgGroup').value};
  // бот уже працює деінде: власним ботом Holos забере йому всі повідомлення - лише свідомо
  const put=(b)=>api('/integrations/telegram',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
  let r; try{ r=await put(body); }catch(e){ if(e.status===409&&e.body&&e.body.conflict&&confirm(e.message+'\n\nЗабрати бота все одно?')) r=await put(Object.assign({},body,{force:true})); else throw e; }
  $('tgToken').value=''; $('tgToken').placeholder='•••••••• (токен збережено)';
  $('tgResult').innerHTML=r.dmReady?('<div class="card" style="color:var(--brand)">✅ Власний бот <b>@'+esc(r.ownBot)+'</b> підключено повністю: публікація + асистент у DM (щоденник, дайджест, ідеї). Напиши боту /start із посилання «Підключити бот».</div>')
    :(r.warn?('<div class="card" style="color:var(--amber)">⚠ '+esc(r.warn)+'</div>'):'<div class="card" style="color:var(--brand)">Збережено ✓</div>'); }
  catch(e){ $('tgResult').innerHTML='<div class="card" style="color:var(--danger)">⚠ '+esc(e.message)+'</div>'; } };
$('tgTest').onclick=async()=>{ $('tgResult').innerHTML='<div class="empty"><span class="spin"></span> перевіряю…</div>';
  try{ const r=await api('/integrations/telegram/test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({botToken:$('tgToken').value,channelChatId:$('tgChannel').value,groupChatId:$('tgGroup').value})});
    const line=(label,c)=>{ if(!c) return '<div class="card"><b>'+label+':</b> <span style="color:var(--muted)">не вказано</span></div>'; if(!c.ok) return '<div class="card"><b>'+label+':</b> <span style="color:var(--danger)">⚠ '+esc(c.error||'недоступно')+'</span></div>'; return '<div class="card"><b>'+label+':</b> <span style="color:var(--brand)">✓ '+esc(c.title)+'</span> '+(c.isAdmin?'<span style="color:var(--brand)">· бот адмін</span>':'<span style="color:var(--amber)">· бот НЕ адмін</span>')+'</div>'; };
    $('tgResult').innerHTML='<div class="card" style="color:var(--brand)">Бот: @'+esc(r.bot.username||'?')+' ✓</div>'+line('Канал',r.channel)+line('Група',r.group);
  }catch(e){ $('tgResult').innerHTML='<div class="card" style="color:var(--danger)">⚠ '+esc(e.message)+'</div>'; }
};

// ---------- модель + промпт на кожен крок (Конвеєр) ----------
const STEP_BY_SEC = {s1:'extract_ideas', s3:'drafts', s4:'tone', s5:'format', s6:'deai', s7:'strategy'};
const MODELS = [['anthropic/claude-sonnet-4.5','Claude Sonnet 4.5 (якість)'],['anthropic/claude-sonnet-4.6','Claude Sonnet 4.6'],['anthropic/claude-haiku-4.5','Claude Haiku 4.5 (швидко)'],['openai/gpt-4o-mini','GPT-4o mini (дешево)'],['anthropic/claude-opus-4.5','Claude Opus 4.5 (макс)']];
async function loadPrompts(){
  let cfg=[]; try{ cfg=await api('/prompts'); }catch(e){ return; }
  const byStep=Object.fromEntries(cfg.map(c=>[c.step_key,c]));
  for(const sec in STEP_BY_SEC){
    const step=STEP_BY_SEC[sec]; const ctl=document.querySelector('#'+sec+' .btnrow'); const body=document.querySelector('#'+sec+' .stepbody');
    if(!ctl || !body || ctl.querySelector('.stepModel')) continue;
    const cur=byStep[step]||{model:'',content:''};
    const sel=document.createElement('select'); sel.className='stepModel'; sel.dataset.step=step; sel.style.cssText='width:auto;min-width:150px;font-size:12px;padding:6px 8px';
    let opts=MODELS.slice(); if(cur.model && !opts.some(m=>m[0]===cur.model)) opts.unshift([cur.model,cur.model]);
    sel.innerHTML=opts.map(m=>'<option value="'+m[0]+'"'+(m[0]===cur.model?' selected':'')+'>'+m[1]+'</option>').join('');
    sel.onchange=()=>savePrompt(step); ctl.appendChild(sel);
    const det=document.createElement('details'); det.style.cssText='margin:10px 0 0;border:1px dashed var(--line2);border-radius:9px';
    det.innerHTML='<summary style="cursor:pointer;padding:8px 12px;font-size:12px;color:var(--muted)">✎ Промпт кроку</summary><div style="padding:0 12px 12px"><textarea class="stepPrompt" data-step="'+step+'" style="min-height:90px"></textarea><div class="btnrow"><button class="savePrompt" data-step="'+step+'">Зберегти промпт</button><button class="resetPrompt ghost" data-step="'+step+'">↺ Стандартний</button></div></div>';
    det.querySelector('textarea').value=cur.content||'';
    det.querySelector('.savePrompt').onclick=()=>savePrompt(step);
    det.querySelector('.resetPrompt').onclick=()=>resetPrompt(step);
    const out=body.querySelector('.out'); body.insertBefore(det, out);
  }
}
async function savePrompt(step){ const sel=document.querySelector('.stepModel[data-step="'+step+'"]'); const ta=document.querySelector('.stepPrompt[data-step="'+step+'"]'); if(!sel||!ta) return; try{ await api('/prompts/'+step,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:sel.value,content:ta.value})}); flashSaved(); }catch(e){ flash('Не вдалося зберегти промпт: '+e.message); } }
async function resetPrompt(step){ if(!confirm('Повернути стандартний промпт цього кроку? Твої правки тут зітруться.')) return; try{ await api('/prompts/'+step,{method:'DELETE'}); const cfg=await api('/prompts'); const c=cfg.find(x=>x.step_key===step)||{model:'',content:''}; const sel=document.querySelector('.stepModel[data-step="'+step+'"]'); const ta=document.querySelector('.stepPrompt[data-step="'+step+'"]'); if(ta) ta.value=c.content||''; if(sel){ if(c.model && !Array.from(sel.options).some(o=>o.value===c.model)){ const op=document.createElement('option'); op.value=c.model; op.textContent=c.model; sel.appendChild(op); } sel.value=c.model; } flashSaved(); }catch(e){ flash('Не вдалося скинути: '+e.message); } }
// ---------- RSS ----------
// людський підпис джерела замість внутрішнього URL (rsshub-адреси й instagram:маркер)
// ---------- 🧪 порівняння моделей (Інструменти) ----------
// Питання Олега: «яка модель дасть кращий контент - чи це взагалі промт?». Єдиний спосіб відповісти -
// прогнати ОДИН матеріал через ОДИН промт кількома моделями і прочитати результати поруч. Тому:
// • промт будує сервер звичайним buildLitePrompt і віддає моделям дослівно (єдина змінна - модель);
// • назви моделей сховані до оцінки (гучне імʼя інакше вирішує за тебе);
// • порядок колонок перемішується (позиція теж впливає на оцінку);
// • біля кожної - токени, час і ціна, бо «краще» без ціни не є рішенням.
let _abReady=false, _abCat=[], _abReveal=false;
function abPriceLabel(m){ return (m.in||m.out)?(' - $'+m.in+'/$'+m.out):' - ціна невідома'; }
function abModelOptions(sel){
  const byVendor={};
  _abCat.forEach(m=>{ const v=m.id.split('/')[0]; (byVendor[v]=byVendor[v]||[]).push(m); });
  return '<option value="">- не використовувати</option>'
    +Object.keys(byVendor).sort().map(v=>'<optgroup label="'+esc(v)+'">'
      +byVendor[v].map(m=>'<option value="'+esc(m.id)+'"'+(m.id===sel?' selected':'')+'>'+esc(m.id)+esc(abPriceLabel(m))+'</option>').join('')
      +'</optgroup>').join('');
}
function fillAbSources(){ const src=$('abSource'); if(!src) return;
  // матеріали: беремо вже завантажену стрічку, щоб не робити зайвий запит
  const mats=(Mats||[]).slice(0,40), cur=src.value;
  src.innerHTML=(mats.length?mats.map(m=>'<option value="'+esc(m.id)+'">'+esc((matType(m)||'')+' · '+String(m.title||'без назви').slice(0,70))+'</option>').join('')
    :'<option value="">- нема матеріалів: додай хоч один у «Створення → Матеріали»</option>');
  if(cur&&mats.some(m=>m.id===cur)) src.value=cur; }
async function loadAbTest(){
  // список матеріалів оновлюємо щоразу: відкриття #/tools одразу після старту бачило ще порожню
  // стрічку, а прапорець нижче більше не пускав сюди - і лишалось «нема матеріалів» назавжди
  fillAbSources();
  if(_abReady) return; _abReady=true;
  const box=$('abModels'), src=$('abSource'); if(!box||!src) return;
  let cat={models:[],live:false,current:'',spend:{calls:0,cost:0}};
  try{ cat=await api('/models/catalog'); }catch(e){}
  _abCat=cat.models||[];
  const msg=$('abCatMsg');
  if(msg) msg.textContent=(cat.live?('каталог OpenRouter · '+_abCat.length+' моделей'):'каталог недоступний - показую лише ті, що вже вживаються')
    +(cat.spend&&cat.spend.calls?(' · на експерименти витрачено $'+(cat.spend.cost||0).toFixed(4)+' за '+cat.spend.calls+' викл.'):'');
  // 4 слоти: перший - те, на чому працюєш зараз (база порівняння), решту обираєш сам
  box.innerHTML=[0,1,2,3].map(i=>'<select class="abModel txt" data-i="'+i+'" style="font-size:12.5px">'+abModelOptions(i===0?cat.current:'')+'</select>').join('');
  const main=$('abMain');
  if(main){ main.innerHTML=abModelOptions(cat.current);
    main.onchange=async()=>{ const mm=$('abMainMsg');
      if(!main.value){ mm.textContent='порожньо = дефолт '+(cat.defaultModel||''); }
      try{ await api('/settings/main_model',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:main.value})});
        mm.style.color='var(--brand)'; mm.textContent='збережено ✓ вся генерація постів іде на '+(main.value||cat.defaultModel);
      }catch(e){ mm.style.color='var(--danger)'; mm.textContent='⚠ '+e.message; } }; }
}
function abRenderOut(r){
  const box=$('abOut'); if(!box) return;
  const NAMES=['А','Б','В','Г'];
  const cols=r.variants.map((v,i)=>{
    const label=_abReveal?esc(v.model):('Варіант '+NAMES[i]);
    const tok=v.prompt_tokens+v.completion_tokens
      ? (v.prompt_tokens+' → '+v.completion_tokens+' токенів · '+(v.ms/1000).toFixed(1)+'с'
         +(v.costKnown?(' · $'+v.cost.toFixed(5)):' · ціна невідома'))
      : ((v.ms/1000).toFixed(1)+'с');
    const body=v.ok
      ? v.posts.map(p=>'<div class="post" style="margin-bottom:8px;white-space:pre-wrap">'+esc(p.text)+'</div>'
          +(p.rubric?'<div style="font-size:11px;color:var(--faint);margin:-4px 0 10px">🏷 '+esc(p.rubric)+' · '+esc(p.intent)+' · '+p.text.replace(/\n/g,'').length+' симв.</div>':'')).join('')
      : '<div style="font-size:12.5px;color:var(--danger)">⚠ '+esc(v.error||'без результату')+'</div>';
    return '<div style="flex:1;min-width:280px;border:1px solid var(--line);border-radius:var(--r);padding:12px">'
      +'<div style="display:flex;align-items:baseline;gap:8px;margin-bottom:8px"><b style="font-size:13.5px">'+label+'</b>'
      +'<span style="font-size:11px;color:var(--muted)">'+esc(tok)+'</span></div>'+body+'</div>';
  }).join('');
  box.innerHTML='<div style="font-size:12px;color:var(--muted);margin-bottom:8px">Матеріал: <b>'+esc(r.material.title)+'</b> ('+r.material.chars+' симв.) · промт '+r.prompt.chars+' симв. - однаковий для всіх</div>'
    +'<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start">'+cols+'</div>'
    +'<div class="btnrow" style="margin-top:10px;flex-wrap:wrap"><button class="ghost" id="abReveal">'+(_abReveal?'🙈 Сховати назви':'👁 Показати, які це моделі')+'</button>'
    +'<button class="ghost" id="abPrompt">📄 Показати промт</button></div>'
    +'<div style="font-size:11.5px;color:var(--faint);margin-top:8px">⚠ Один прогін - це один зразок, не вирок: моделі відповідають по-різному щоразу. Якщо різниця невелика, прожени ще раз (можна вказати ОДНУ Й ТУ САМУ модель у двох слотах - побачиш, наскільки вона розходиться сама з собою; якщо цей розкид схожий на розкид між моделями, справа не в моделі).</div>';
  $('abReveal').onclick=()=>{ _abReveal=!_abReveal; abRenderOut(r); };
  $('abPrompt').onclick=()=>{
    const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='90';
    ov.innerHTML='<div class="modal-card" style="max-width:820px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b>📄 Промт, який отримали ВСІ моделі</b><button class="icon" id="apX" style="margin-left:auto">✕</button></div>'
      +'<pre style="white-space:pre-wrap;font-size:12px;line-height:1.5;max-height:66vh;overflow:auto;margin:0;color:var(--ink2)">'+esc(r.prompt.system)+'</pre></div>';
    document.body.appendChild(ov);
    ov.querySelector('#apX').onclick=()=>ov.remove();
    ov.addEventListener('click',e=>{ if(e.target===ov) ov.remove(); });
  };
}
if($('abRun')) $('abRun').onclick=async()=>{
  const models=[...document.querySelectorAll('#abModels .abModel')].map(s=>s.value).filter(Boolean);
  const uniq=[...new Set(models)];
  const msg=$('abMsg'), btn=$('abRun');
  if(models.length<2){ msg.style.color='var(--danger)'; msg.textContent='обери щонайменше дві моделі'; return; }
  const sourceId=$('abSource').value;
  if(!sourceId){ msg.style.color='var(--danger)'; msg.textContent='нема матеріалу для прогону'; return; }
  const cnt=+$('abCount').value||1;
  if(!confirm('Прогнати '+models.length+' модел(і) × '+cnt+' пост(и)? Це РЕАЛЬНІ виклики - вони коштують грошей'+(uniq.length<models.length?' (одна модель обрана двічі - це навмисно можна, щоб побачити її власний розкид)':'')+'.')) return;
  btn.disabled=true; msg.style.color='var(--muted)'; msg.textContent='генерую паралельно…'; aiBusy('🧪 Проганяю той самий матеріал '+models.length+' моделями…');
  try{
    const r=await runAiJob('/ab/generate',{sourceId,models,count:cnt},(sec)=>{ msg.textContent='генерую паралельно… '+sec+'с'; });
    // перемішуємо колонки: позиція теж впливає на оцінку, а ми хочемо оцінку ТЕКСТУ
    for(let i=r.variants.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); const t=r.variants[i]; r.variants[i]=r.variants[j]; r.variants[j]=t; }
    _abReveal=false; abRenderOut(r);
    const okN=r.variants.filter(v=>v.ok).length;
    msg.style.color=okN===r.variants.length?'var(--brand)':'var(--amber)';
    msg.textContent='готово: '+okN+' з '+r.variants.length+' моделей дали результат';
  }catch(e){ msg.style.color='var(--danger)'; msg.textContent='⚠ '+e.message; }
  finally{ btn.disabled=false; aiDone(); }
};

function rssNiceUrl(f){
  let m=f.url.match(/\/telegram\/channel\/([A-Za-z0-9_]+)/); if(m) return '✈️ t.me/'+m[1];
  m=f.url.match(/\/threads\/([A-Za-z0-9_.]+)/); if(m) return '🧵 @'+m[1];
  m=f.url.match(/^instagram:([A-Za-z0-9_.]+)/); if(m) return '📸 @'+m[1];
  return f.url;
}
async function loadRss(){
  const o=$('rssList'); if(!o) return;
  try{ const feeds=await api('/sources/rss');
    if(!feeds.length){ o.innerHTML='<div class="empty">Поки немає стрічок.</div>'; return; }
    o.innerHTML=feeds.map(f=>{ const broken=!!f.last_error;
      return '<div class="card" data-id="'+f.id+'"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><div style="min-width:0;flex:1">'
      +'<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b style="font-size:13.5px">'+esc(f.title||f.url)+'</b>'+(broken?'<span class="ptag" style="color:var(--danger);border-color:var(--danger)" title="'+esc(f.last_error)+'">⚠ джерело недоступне</span>':'')+'</div>'
      +(f.title?'<div style="word-break:break-all;font-size:11.5px;color:var(--faint)">'+esc(rssNiceUrl(f))+'</div>':'')
      +'<div style="font-size:12px;color:var(--muted)">'+(f.last_pulled_at?('останнє: '+new Date(f.last_pulled_at).toLocaleString()):'ще не тягнулось')+'</div></div>'
      +'<div class="btnrow" style="margin:0;flex-wrap:nowrap"><label class="rchip"><input type="checkbox" class="rssActive" '+(f.active?'checked':'')+'> активна</label><label class="rchip"><input type="checkbox" class="rssAutoT" '+(f.auto_run?'checked':'')+'> авто</label><button class="ghost rssPull" title="підтягнути зараз">↓</button><button class="rssDel">🗑</button></div></div></div>'; }).join('');
    o.querySelectorAll('.card[data-id]').forEach(c=>{ const id=c.dataset.id;
      c.querySelectorAll('.rchip').forEach(l=>{ const cb=l.querySelector('input'); l.classList.toggle('on',cb.checked); cb.addEventListener('change',()=>l.classList.toggle('on',cb.checked)); });
      c.querySelector('.rssActive').addEventListener('change',e=>api('/sources/rss/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({active:e.target.checked})}).catch(()=>{}));
      c.querySelector('.rssAutoT').addEventListener('change',e=>{ if(e.target.checked && !confirm(AUTORUN_WARN)){ e.target.checked=false; return; } api('/sources/rss/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({autoRun:e.target.checked})}).catch(()=>{}); });
      c.querySelector('.rssPull').onclick=async(ev)=>{ const b=ev.target; b.disabled=true; b.textContent='…'; try{ const r=await api('/sources/rss/'+id+'/pull',{method:'POST'}); b.textContent='+'+r.created; await loadRss(); await loadRecent(); }catch(e){ b.textContent='⚠'; flash(e.message); } finally{ setTimeout(()=>{b.disabled=false;b.textContent='↓';},1500); } };
      c.querySelector('.rssDel').onclick=async()=>{ if(!confirm('Видалити стрічку?'))return; try{ await api('/sources/rss/'+id,{method:'DELETE'}); await loadRss(); }catch(e){ flash(e.message); } };
    });
  }catch(e){ o.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; }
}
// «Додати джерело» = 2 кроки: Знайти (резолв + прев'ю останніх постів) → Підключити (збереження + перший fetch)
const RSS_PLACEHOLDER={news:'тема або ключові слова, напр.: готельний бізнес Чехія',telegram:'@канал або t.me/канал (публічний)',instagram:'@сторінка або instagram.com/сторінка (бізнес/креатор)',threads:'@профіль або threads.net/@профіль',rss:'https://example.com/feed.xml (або просто адреса сайту - фід знайду сам)'};
if($('rssType')) $('rssType').onchange=()=>{ const t=$('rssType').value;
  $('rssUrl').placeholder=RSS_PLACEHOLDER[t]||RSS_PLACEHOLDER.rss;
  $('rssLang').style.display=t==='news'?'':'none'; };
if($('rssFind')) $('rssFind').onclick=async()=>{ const input=$('rssUrl').value.trim(); const m=$('rssMsg'); const pv=$('rssPreview');
  if(!input){ m.style.color='var(--danger)'; m.textContent=$('rssType').value==='news'?'Введи тему':'Встав @назву або посилання'; return; }
  m.style.color='var(--muted)'; m.textContent='шукаю джерело…'; pv.style.display='none'; const b=$('rssFind'); b.disabled=true;
  try{ const r=await api('/sources/rss/resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:$('rssType').value,input,lang:$('rssLang').value})});
    m.textContent='';
    pv.style.display='block';
    pv.innerHTML='<div class="card" style="border-color:var(--brand)"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>Знайдено: '+esc(r.title)+'</b>'+(r.note?'<span class="ptag">'+esc(r.note)+'</span>':'')+'</div>'
      +'<div style="font-size:12.5px;color:var(--ink2);margin-top:8px">Останні пости:</div>'
      +'<ul style="margin:6px 0 0 18px;font-size:12.5px;line-height:1.6;color:var(--muted)">'+(r.preview||[]).map(p=>'<li>'+esc(p.title)+'</li>').join('')+'</ul>'
      +'<div class="btnrow" style="margin-top:12px"><label class="rchip"><input type="checkbox" id="rssAuto"> авто-генерація чорновиків</label><button class="primary" id="rssConnect">✓ Підключити</button><button class="ghost" id="rssCancel">Скасувати</button></div></div>';
    pv.querySelector('#rssCancel').onclick=()=>{ pv.style.display='none'; pv.innerHTML=''; };
    pv.querySelector('#rssConnect').onclick=async(ev)=>{ const cb=pv.querySelector('#rssAuto'); if(cb.checked && !confirm(AUTORUN_WARN)) cb.checked=false;
      const cbtn=ev.target; cbtn.disabled=true; m.style.color='var(--muted)'; m.textContent='підключаю…';
      try{ const add=await api('/sources/rss',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:r.feedUrl,title:r.title,autoRun:cb.checked,kind:r.kind||'rss'})});
        m.textContent='тягну перші пости…';
        try{ const pull=await api('/sources/rss/'+add.id+'/pull',{method:'POST'}); m.style.color='var(--brand)'; m.textContent='підключено ✓ '+(pull.created?('+'+pull.created+' у Матеріалах'):''); }
        catch(_){ m.style.color='var(--brand)'; m.textContent='підключено ✓ (пости підтягнуться протягом 15 хв)'; }
        $('rssUrl').value=''; pv.style.display='none'; pv.innerHTML=''; await loadRss(); try{await loadRecent();}catch(_){}
      }catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; cbtn.disabled=false; } };
  }catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } finally{ b.disabled=false; } };

// ---------- останні джерела ----------
async function loadRecent(){
  const o=$('recList'); if(!o) return;
  try{ const rows=await api('/sources/recent');
    if(!rows.length){ o.innerHTML='<div class="empty">Поки порожньо.</div>'; return; }
    const ICON={rss:'📡',fireflies:'🎙️',manual:'📝',diary:'📔',bot:'🤖',idea:'💡',topic:'✍️',plan:'📅',meeting:'🎤',takes:'🧵',gdrive:'📁'};
    // «Відкрити» веде в САМ матеріал (повний текст у стрічці Матеріалів), а не в Студію з порожнім
    // контекстом - тестер бачив лише заголовки й «перекидає на меню створення і все».
    o.innerHTML=rows.map(s=>'<div class="card" data-run="'+s.run_id+'" data-src="'+s.id+'" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><div style="min-width:0"><div>'+(ICON[s.origin]||'📄')+' '+esc(s.title||'(без назви)')+'</div><div style="font-size:12px;color:var(--muted)">'+esc(ORIGIN_LABEL[s.origin]||s.origin||'')+' · '+new Date(s.created_at).toLocaleString()+(s.excerpt?(' · '+esc(s.excerpt)):'')+'</div></div><button class="ghost recOpen" title="Відкрити повний текст у Матеріалах">Відкрити</button></div>').join('');
    o.querySelectorAll('.card[data-run]').forEach(c=>{ c.querySelector('.recOpen').onclick=async()=>{ runId=c.dataset.run; localStorage.setItem('kg_run',runId); updRunLabel(); await openMaterialDeep(c.dataset.src); }; });
  }catch(e){ o.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; }
}
$('recReload').onclick=()=>loadRecent();

// ---------- 🖼 медіатека ----------
// Окрема сторінка (Створення → 🖼 Медіатека, запит Олега 10.10): таблиця чи плитки, фільтри, своя назва
// файлу, мережі, куди він уже вийшов, і мʼякий архів. Дані - одним запитом (/media/library), фільтри й
// пошук рахує сам кабінет. Архів лише ховає файл зі списку й вибору фото: пости, публікації, статистика
// й повтори хітів лишаються як були.
let MediaSel=null; // null = звичайний режим; Set(id) = вибрані файли (порядок вибору = порядок монтажу)
let MediaLib=null; // {items, stats, archiveDays, disk}
const ML={state:'all',kind:'all',net:'',q:'',limit:150,
  view:(()=>{ try{ return localStorage.getItem('kg_mlview')||'table'; }catch(e){ return 'table'; } })()};
const ML_STATE={free:['🆓','Вільне','ще ні в якому пості'],montage:['🎬','У монтажі','пішло в змонтоване відео, яке ще ні в якому пості'],draft:['📝','У чернетці','стоїть у пості, який ще ніде не вийшов'],planned:['🗓','У розкладі','стоїть у запланованому пості'],published:['✈️','Вийшло','уже опубліковано, і ще стоїть у чернетці'],done:['✅','Відпрацьоване','усі пости з ним уже вийшли, далі нічого не заплановано']};
const ML_SRC={upload:'завантажено',gdrive:'Google Drive',diary:'щоденник',bot:'з бота',ai:'AI',pexels:'сток',broll:'b-roll',montage:'змонтовано'};
const ML_KIND={image:'Фото',video:'Відео',audio:'Голос'};
const ML_FILTERS=[['all','Усі'],['free','🆓 Невикористані'],['used','🧩 Використані'],['sent','✈️ Опубліковані'],['archived','📦 Архів']];
const ML_DAYS=[[0,'вимкнено'],[10,'через 10 днів'],[15,'через 15 днів'],[30,'через 30 днів'],[60,'через 60 днів']];
function fmtBytes(n){ n=Number(n)||0; if(n<1048576) return Math.max(1,Math.round(n/1024))+' КБ'; if(n<1073741824) return (n/1048576).toFixed(n<10485760?1:0).replace('.',',')+' МБ'; return (n/1073741824).toFixed(1).replace('.',',')+' ГБ'; }
const mlNetName=(k)=>(NETS.find(n=>n[0]===k)||[k,k])[1];
function mlNet(k,t){ return '<span class="mlnet" style="--c:var('+(NETVAR[k]||'--muted')+')" title="'+esc(t||mlNetName(k))+'"><svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="'+(NETICON[k]||'')+'"></path></svg>'+esc(mlNetName(k))+'</span>'; }
function mlMatch(x,f){ const arch=!!x.archived_at;
  if(f==='archived') return arch; if(arch) return false;
  if(f==='free') return x.state==='free'; if(f==='used') return x.state!=='free'; if(f==='sent') return (x.sent||[]).length>0; return true; }
function mlVisible(){ const qq=ML.q.trim().toLowerCase();
  return ((MediaLib&&MediaLib.items)||[]).filter(x=>mlMatch(x,ML.state)&&(ML.kind==='all'||x.kind===ML.kind)&&(!ML.net||(x.sent||[]).includes(ML.net))
    &&(!qq||String(x.title||'').toLowerCase().includes(qq)||String(x.original_name||'').toLowerCase().includes(qq))); }
function mlDays(iso){ const d=Math.ceil((Date.parse(iso)-Date.now())/86400000); return d<=0?'сьогодні':d===1?'завтра':'через '+d+' дн.'; }
function mlDate(iso){ return iso?new Date(iso).toLocaleDateString('uk-UA',{day:'2-digit',month:'2-digit',year:'2-digit'}):''; }
function mlNoun(n,a,b,c){ const m=n%10, h=n%100; return n+' '+(m===1&&h!==11?a:m>=2&&m<=4&&(h<12||h>14)?b:c); }
function mlState(x){ const s=ML_STATE[x.state]||ML_STATE.free;
  if(x.archived_at) return '<span class="mlst arch" title="Лише сховано зі списку й вибору фото: пости, публікації й статистика не змінились">📦 В архіві з '+mlDate(x.archived_at)+(x.archived_by==='auto'?' (сам)':'')+'</span>';
  let h='<span class="mlst st-'+x.state+'" title="'+esc(s[2])+'">'+s[0]+' '+s[1]+'</span>';
  if(x.state==='planned'&&x.nextAt) h+='<div class="mlsub">⏳ '+esc(new Date(x.nextAt).toLocaleString('uk-UA',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+'</div>';
  if(x.state==='done'&&(x.archive_keep||x.archive_due)) h+='<div class="mlsub">'+(x.archive_keep?'📌 не ховати':'📦 в архів '+mlDays(x.archive_due))+'</div>';
  return h; }
function mlPosts(x){ const p=x.posts||[]; if(!p.length) return '';
  return '<div class="mlsub">'+mlNoun(p.length,'пост','пости','постів')+': '+p.slice(0,3).map(id=>'<a href="#/post/'+esc(id)+'" class="mlpost" title="Відкрити пост">#'+esc(String(id).slice(0,8))+'</a>').join(' ')+(p.length>3?' +'+(p.length-3):'')+'</div>'; }
function mlNets(x){ const sent=x.sent||[];
  const s=sent.map(k=>mlNet(k,'Вийшло в '+mlNetName(k)+(x.lastPub?' · востаннє '+mlDate(x.lastPub):''))).join('');
  const w=(x.waiting||[]).filter(k=>!sent.includes(k));
  return s+(w.length?'<div class="mlsub">⏳ ще: '+w.map(k=>esc(mlNetName(k))).join(', ')+'</div>':'')+(!s&&!w.length?'<span class="mlsub">-</span>':''); }
function mlMeta(x){ return [ML_KIND[x.kind]||x.kind, x.width&&x.height?x.width+'×'+x.height:'', x.duration?fmtDur(x.duration):'', x.size?fmtBytes(x.size):''].filter(Boolean).join(' · '); }
function mlPic(x,on,h){ return x.kind==='audio'
  ?'<div class="audtile" title="Запис голосу - озвучка й музика для монтажу" style="height:'+h+'px;width:'+h+'px;border-radius:8px;background:var(--surface2);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:'+Math.round(h/3.4)+'px'+(on?';outline:3px solid var(--brand)':'')+'">🎙<span style="font-size:12px;color:var(--muted)">'+(fmtDur(x.duration)||'голос')+'</span></div>'
  :'<img loading="lazy" src="/thumb/'+esc(x.filename)+'" alt="'+esc(x.title||x.original_name||'')+'" onerror="this.style.opacity=.3" style="height:'+h+'px;min-width:'+Math.round(h*0.66)+'px;max-width:'+Math.round(h*1.8)+'px;object-fit:cover;border-radius:8px;background:var(--surface2)'+(on?';outline:3px solid var(--brand)':'')+'">'; }
async function loadMedia(){
  const o=$('mediaGrid'); if(!o) return;
  try{ MediaLib=await api('/media/library'); }
  catch(e){ o.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; return; }
  const n=(MediaLib.items||[]).filter(x=>!x.archived_at).length;
  const b=$('mediaTabCount'); if(b) b.textContent=n?String(n):'';
  if(MediaSel){ const ids=new Set((MediaLib.items||[]).map(x=>x.id)); [...MediaSel].forEach(id=>{ if(!ids.has(id)) MediaSel.delete(id); }); }
  renderMlHead(); renderMlFilters(); renderMlList();
}
function renderMlHead(){
  const s=MediaLib.stats||{}, d=MediaLib.disk, st=$('mlStats'), ar=$('mlArchiveRow');
  if(st) st.innerHTML='<div><b>'+mlNoun(s.files||0,'файл','файли','файлів')+'</b> · '+fmtBytes(s.bytes)+' на сервері</div>'
    +(s.archived?'<div>📦 в архіві '+s.archived+' ('+fmtBytes(s.archivedBytes)+')</div>':'')
    +(d?'<div title="Бачить лише адмін сервісу">💽 диск сервера: вільно '+fmtBytes(d.free)+' з '+fmtBytes(d.total)+'</div>':'');
  if(!ar) return;
  const days=Number(MediaLib.archiveDays)||0;
  ar.innerHTML='<span style="font-weight:700">📦 Автоархів</span> '
    +(canDo('publish')?'<select id="mlArchDays">'+ML_DAYS.map(([v,l])=>'<option value="'+v+'"'+(v===days?' selected':'')+'>'+l+'</option>').join('')+'</select>':'<b>'+esc((ML_DAYS.find(x=>x[0]===days)||[0,'вимкнено'])[1])+'</b>')
    +' <span class="mlsub" style="display:inline">після останньої публікації. Відпрацьоване - усі пости з файлом уже вийшли й далі нічого не заплановано - саме йде в Архів. Це лише прибирає його зі списку й вибору фото: файл, пости, публікації, статистика й повтори хітів лишаються. Знадобиться знову - повернеться саме.</span>';
  const sel=$('mlArchDays'); if(sel) sel.onchange=async()=>{ sel.disabled=true;
    try{ const r=await api('/media/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({archive_days:Number(sel.value)})});
      flash('📦 Автоархів: '+(r.archiveDays?'через '+r.archiveDays+' днів':'вимкнено')+(r.archived?' · відкладено '+r.archived:'')+(r.restored?' · повернуто '+r.restored:''));
      await loadMedia(); }catch(e){ flash('⚠ '+e.message); sel.disabled=false; } };
}
function renderMlFilters(){
  const box=$('mlFilters'); if(!box) return;
  const all=(MediaLib&&MediaLib.items)||[];
  const cnt=f=>all.filter(x=>mlMatch(x,f)).length;
  const nets=[...new Set(all.flatMap(x=>x.sent||[]))];
  box.innerHTML='<div class="ftabs" id="mlState">'+ML_FILTERS.map(([k,l])=>'<div class="ftab'+(ML.state===k?' on':'')+'" data-f="'+k+'">'+l+' <span class="badge">'+cnt(k)+'</span></div>').join('')+'</div>'
    +'<div class="mlctl">'
    +'<select id="mlKind" title="Тип файлу"><option value="all">Усі типи</option>'+Object.entries(ML_KIND).map(([k,l])=>'<option value="'+k+'"'+(ML.kind===k?' selected':'')+'>'+l+'</option>').join('')+'</select>'
    +'<select id="mlNetSel" title="Куди вже вийшло"><option value="">Вийшло: будь-куди</option>'+NETS.filter(n=>nets.includes(n[0])||ML.net===n[0]).map(n=>'<option value="'+n[0]+'"'+(ML.net===n[0]?' selected':'')+'>✈️ '+n[1]+'</option>').join('')+'</select>'
    +'<input id="mlSearch" class="txt" type="search" placeholder="🔍 Пошук за назвою чи файлом" value="'+esc(ML.q)+'">'
    +'<div class="mlview"><button class="ghost'+(ML.view==='table'?' on':'')+'" data-v="table" title="Таблиця">☰ Таблиця</button><button class="ghost'+(ML.view==='tiles'?' on':'')+'" data-v="tiles" title="Плитки">▦ Плитки</button></div>'
    +'</div>';
  box.querySelectorAll('#mlState .ftab').forEach(t=>t.onclick=()=>{ ML.state=t.dataset.f; ML.limit=150; renderMlFilters(); renderMlList(); });
  $('mlKind').onchange=(e)=>{ ML.kind=e.target.value; ML.limit=150; renderMlList(); };
  $('mlNetSel').onchange=(e)=>{ ML.net=e.target.value; ML.limit=150; renderMlList(); };
  $('mlSearch').oninput=(e)=>{ ML.q=e.target.value; ML.limit=150; renderMlList(); };
  box.querySelectorAll('.mlview button').forEach(b=>b.onclick=()=>{ ML.view=b.dataset.v; try{ localStorage.setItem('kg_mlview',ML.view); }catch(e){} renderMlFilters(); renderMlList(); });
}
function mlSelBar(vis){
  if(!canDo('draft')) return '';
  const sel=MediaSel, inArch=ML.state==='archived';
  if(!sel) return '<div class="mlbar"><button class="ghost" id="mSelOn">☑️ Вибрати кілька</button><span class="mlsub" style="display:inline">змонтувати відео, відкласти в архів чи видалити</span></div>';
  const lib=(MediaLib&&MediaLib.items)||[];
  const clips=[...sel].filter(id=>{ const it=lib.find(x=>x.id===id); return it&&it.kind!=='audio'; }).length;
  return '<div class="mlbar"><button class="ghost" id="mSelAll">Вибрати всі ('+vis.length+')</button>'
    +'<button id="mSelMont"'+(clips?'':' disabled')+' title="Склеїти обрані відео й фото (у порядку, як обирав) у сторіс чи рілс 9:16 із субтитрами">🎬 Змонтувати ('+clips+')</button>'
    +'<button class="ghost" id="mSelArch"'+(sel.size?'':' disabled')+'>'+(inArch?'↩ Повернути з архіву':'📦 В архів')+' ('+sel.size+')</button>'
    +'<button class="danger need-publish" id="mSelDel"'+(sel.size?'':' disabled')+'>🗑 Видалити обрані ('+sel.size+')</button>'
    +'<button class="ghost" id="mSelOff">Скасувати</button></div>';
}
function renderMlList(){
  const o=$('mediaGrid'); if(!o||!MediaLib) return;
  const all=MediaLib.items||[];
  if(!all.length){ MediaSel=null; o.innerHTML='<div class="empty">Порожньо. Завантаж фото чи відео кнопкою вище, надішли боту або підключи папку Google Drive (Інструменти).</div>'; return; }
  const vis=mlVisible(), shown=vis.slice(0,ML.limit), sel=MediaSel;
  const ord=(id)=>sel&&sel.has(id)?[...sel].indexOf(id)+1:0;
  const more=vis.length>shown.length?'<div class="btnrow"><button class="ghost" id="mlMore">Показати ще ('+(vis.length-shown.length)+')</button></div>':'';
  const empty=!vis.length?'<div class="empty">'+(ML.state==='archived'?'В архіві порожньо.':'Нічого не знайдено - зміни фільтр чи пошук.')+'</div>':'';
  if(ML.view==='tiles'){
    o.innerHTML=mlSelBar(vis)+empty+'<div class="mltiles">'+shown.map(x=>{ const on=sel&&sel.has(x.id), n=ord(x.id), s=ML_STATE[x.state]||ML_STATE.free;
      return '<div class="mltile" style="position:relative;cursor:'+(sel?'pointer':'default')+'" data-id="'+x.id+'" title="'+esc((x.title||x.original_name||'')+' · '+(x.archived_at?'в архіві':s[1]))+'">'
        +mlPic(x,on,90)
        +(x.kind==='video'?'<span class="vbadge">▶ '+fmtDur(x.duration)+'</span>':'')
        +(n&&x.kind!=='audio'?'<span style="position:absolute;bottom:4px;left:4px;min-width:20px;height:20px;border-radius:10px;background:var(--brand);color:#fff;font-size:12px;display:flex;align-items:center;justify-content:center;padding:0 5px">'+n+'</span>':'')
        +(sel?'<span style="position:absolute;top:4px;left:4px;width:20px;height:20px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:13px;background:'+(on?'var(--brand)':'rgba(0,0,0,.55)')+';color:#fff">'+(on?'✓':'')+'</span>'
             :!canDo('publish')?'':'<button class="mediaDel" title="Видалити файл" style="position:absolute;top:2px;right:2px;background:rgba(0,0,0,.6);border:none;color:#fff;border-radius:6px;cursor:pointer;font-size:12px;padding:1px 6px">✕</button>')
        +'<span class="mltstate" title="'+esc(x.archived_at?'в архіві':s[1])+'">'+(x.archived_at?'📦':s[0])+'</span>'
        +'</div>'; }).join('')+'</div>'+more;
  } else {
    const ro=!canDo('draft');
    o.innerHTML=mlSelBar(vis)+empty+(shown.length?'<div class="mltwrap"><table class="mltab"><thead><tr>'+(ro?'':'<th class="mlc"></th>')+'<th></th><th>Назва і файл</th><th>Додано</th><th>Стан і пости</th><th>Вийшло в</th><th></th></tr></thead><tbody>'
      +shown.map(x=>{ const on=sel&&sel.has(x.id), n=ord(x.id);
        return '<tr data-id="'+x.id+'" class="'+(on?'on':'')+(x.archived_at?' arch':'')+'">'
          +(ro?'':'<td class="mlc"><input type="checkbox" class="mlChk"'+(on?' checked':'')+' aria-label="Вибрати">'+(n&&x.kind!=='audio'?'<b class="mlord">'+n+'</b>':'')+'</td>')
          +'<td class="mlpic">'+(x.kind==='audio'?mlPic(x,on,56):'<a href="/media/'+esc(x.filename)+'" target="_blank" rel="noopener" title="Відкрити файл">'+mlPic(x,on,56)+'</a>')+(x.kind==='video'?'<span class="vbadge">▶ '+fmtDur(x.duration)+'</span>':'')+'</td>'
          +'<td class="mlname"><input class="txt mlTitle" maxlength="120" value="'+esc(x.title||'')+'" placeholder="'+esc(x.original_name||'Без назви')+' - назви файл"'+(ro?' readonly':'')+'>'
            +'<div class="mlsub" title="'+esc(x.original_name||x.filename)+'">'+esc(x.original_name||x.filename)+' · '+esc(mlMeta(x))+(x.kind==='image'&&x.alt_text?' · ALT ✓':'')+'</div></td>'
          +'<td class="mladd">'+mlDate(x.created_at)+'<div class="mlsub">'+esc(ML_SRC[x.source]||x.source)+'</div></td>'
          +'<td class="mluse">'+mlState(x)+mlPosts(x)+'</td>'
          +'<td class="mlnets">'+mlNets(x)+'</td>'
          +'<td class="mlact">'
            +(!ro&&x.kind==='image'?'<button class="ghost mlAlt" title="Опис фото для незрячих і пошуку (іде в Instagram і LinkedIn)">ALT'+(x.alt_text?' ✓':'')+'</button>':'')
            +(!ro?'<button class="ghost mlArch" title="'+(x.archived_at?'Повернути в медіатеку':'Відкласти в архів: файл, пости й статистика лишаються')+'">'+(x.archived_at?'↩':'📦')+'</button>':'')
            +(canDo('publish')?'<button class="ghost mediaDel" title="Видалити файл назавжди">🗑</button>':'')
          +'</td></tr>'; }).join('')+'</tbody></table></div>':'')+more;
  }
  // події
  const m=$('mlMore'); if(m) m.onclick=()=>{ ML.limit+=150; renderMlList(); };
  const toggle=(id)=>{ if(!MediaSel) MediaSel=new Set(); if(MediaSel.has(id)) MediaSel.delete(id); else MediaSel.add(id); renderMlList(); };
  const on=$('mSelOn'); if(on) on.onclick=()=>{ MediaSel=new Set(); renderMlList(); };
  const off=$('mSelOff'); if(off) off.onclick=(e)=>{ e.stopPropagation(); MediaSel=null; renderMlList(); };
  const allB=$('mSelAll'); if(allB) allB.onclick=(e)=>{ e.stopPropagation(); vis.forEach(x=>MediaSel.add(x.id)); renderMlList(); };
  const mont=$('mSelMont'); if(mont) mont.onclick=(e)=>{ e.stopPropagation(); const lib=MediaLib.items||[]; const ids=[...MediaSel].filter(id=>{ const it=lib.find(x=>x.id===id); return it&&it.kind!=='audio'; }); if(ids.length) openMontage(ids,lib); };
  const arch=$('mSelArch'); if(arch) arch.onclick=async(e)=>{ e.stopPropagation(); if(!MediaSel.size) return; arch.disabled=true;
    const back=ML.state==='archived';
    try{ const r=await api('/media/archive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:[...MediaSel],archive:!back})});
      flash(back?'↩ Повернуто: '+r.changed:'📦 В архіві: '+r.changed+' (пости й статистика не змінились)'); MediaSel=null; await loadMedia(); }catch(err){ flash('⚠ '+err.message); arch.disabled=false; } };
  const del=$('mSelDel'); if(del) del.onclick=async(e)=>{ e.stopPropagation(); if(!MediaSel.size) return;
    const used=[...MediaSel].filter(id=>{ const it=(MediaLib.items||[]).find(x=>x.id===id); return it&&(it.posts||[]).length; }).length;
    if(!confirm('Видалити '+MediaSel.size+' файл(ів) назавжди?'+(used?' '+used+' з них стоять у постах - там вони відкріпляться, і повтор хіта вийде без них. Щоб лише прибрати зі списку, краще 📦 В архів.':' Пости не зламаються.'))) return;
    del.disabled=true; try{ const r=await api('/media/bulk-delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:[...MediaSel]})}); flash('🗑 Видалено: '+r.deleted); MediaSel=null; await loadMedia(); }catch(err){ flash('⚠ '+err.message); del.disabled=false; } };
  o.querySelectorAll('[data-id]').forEach(c=>{ const id=c.dataset.id, x=(MediaLib.items||[]).find(i=>i.id===id); if(!x) return;
    // у режиму вибору клік по плитці чи рядку (не по полю й кнопці) - вибрати
    c.onclick=(e)=>{ if(!MediaSel) return; if(e.target.closest('input,button,a,select,textarea')) return; toggle(id); };
    const chk=c.querySelector('.mlChk'); if(chk) chk.onchange=()=>toggle(id);
    const t=c.querySelector('.mlTitle'); if(t&&!t.readOnly){
      t.onkeydown=(e)=>{ if(e.key==='Enter'){ e.preventDefault(); t.blur(); } if(e.key==='Escape'){ t.value=x.title||''; t.blur(); } };
      t.onchange=async()=>{ try{ const r=await api('/media/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:t.value})}); x.title=r.title; t.value=r.title||''; t.classList.add('saved'); setTimeout(()=>t.classList.remove('saved'),1200); }catch(e){ flash('⚠ '+e.message); } }; }
    const alt=c.querySelector('.mlAlt'); if(alt) alt.onclick=()=>mlAltEdit(x);
    const ab=c.querySelector('.mlArch'); if(ab) ab.onclick=async()=>{ ab.disabled=true;
      try{ await api('/media/archive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:[id],archive:!x.archived_at})});
        flash(x.archived_at?'↩ Повернуто в медіатеку':'📦 В архіві: файл, пости й статистика лишились'); await loadMedia(); }catch(e){ flash('⚠ '+e.message); ab.disabled=false; } };
    const d=c.querySelector('.mediaDel'); if(d) d.onclick=async(e)=>{ e.stopPropagation(); const np=(x.posts||[]).length;
      if(!confirm(np?'Файл стоїть у '+mlNoun(np,'пості','постах','постах')+': там він відкріпиться, і повтор хіта вийде без нього. Видалити назавжди? (Щоб лише прибрати зі списку - 📦 В архів.)':'Видалити файл назавжди?')) return;
      try{ await api('/media/'+id,{method:'DELETE'}); await loadMedia(); }catch(err){ flash(err.message); } };
  });
}
// ALT: опис фото для незрячих і пошуку - іде в Instagram і LinkedIn
function mlAltEdit(x){
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='95';
  ov.innerHTML='<div class="modal-card" style="max-width:460px;padding:20px"><b>Опис фото (ALT)</b><div style="display:flex;gap:12px;margin:12px 0"><img src="/thumb/'+esc(x.filename)+'" style="height:90px;border-radius:8px"><textarea id="mlAltT" rows="4" maxlength="1000" placeholder="1-2 речення: що на фото. Для незрячих і пошуку; іде в Instagram і LinkedIn." style="flex:1">'+esc(x.alt_text||'')+'</textarea></div><div class="btnrow"><button class="ghost" id="mlAltC">Скасувати</button><button class="primary" id="mlAltS">Зберегти</button></div></div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); });
  ov.querySelector('#mlAltC').onclick=close;
  ov.querySelector('#mlAltS').onclick=async()=>{ try{ const r=await api('/media/'+x.id+'/alt',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({alt_text:ov.querySelector('#mlAltT').value})}); x.alt_text=r.alt_text; close(); renderMlList(); flash(r.alt_text?'✓ Опис збережено':'Опис прибрано'); }catch(e){ flash('⚠ '+e.message); } };
  setTimeout(()=>{ const t=ov.querySelector('#mlAltT'); if(t) t.focus(); },50);
}
// 🎬 Монтаж: обрані кліпи й фото (у порядку вибору) → сторіс чи рілс 9:16 із субтитрами. Робота йде на
// сервері 1-2 хв (runAiJob полить), результат - нове відео в медіатеці й затверджений пост у композері.
async function openMontage(ids, lib){
  let caps={tts:false,stt:false,vision:false}; try{ caps=await api('/montage/caps'); }catch(e){}
  // 🎬 v3: шаблони, гачок, фінальна картка, паузи, стиль субтитрів - типові значення зі стилю відео бренду
  const bst=caps.style||{}, tpls=caps.templates||[], subs=caps.subStyles||[], endP=caps.endPreview||null;
  const voices=(lib||[]).filter(x=>x.kind==='audio');
  const items=ids.map(id=>(lib||[]).find(x=>x.id===id)).filter(Boolean);
  const total=items.reduce((a,x)=>a+(x.kind==='image'?3:Math.min(Number(x.duration)||0,20)),0);
  const opt=(v,l,dis,why)=>'<option value="'+v+'"'+(dis?' disabled':'')+'>'+l+(dis&&why?' - '+why:'')+'</option>';
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='95';
  ov.innerHTML='<div class="modal-card" style="max-width:560px;padding:20px"><b>🎬 Змонтувати відео</b>'
    +'<div style="font-size:13px;color:var(--muted);margin:6px 0 12px">'+items.length+' '+(items.length===1?'кліп':'кліпів')+' у порядку вибору, ≈'+(fmtDur(total)||'0:00')+'. Вертикально 9:16; горизонтальні кадри стануть посередині на розмитому тлі.</div>'
    +'<div style="display:flex;gap:8px;overflow-x:auto;margin-bottom:12px">'+items.map((x,i)=>'<div style="position:relative;flex:none"><img src="/thumb/'+esc(x.filename)+'" style="height:70px;border-radius:6px"><span style="position:absolute;top:3px;left:3px;background:rgba(0,0,0,.6);color:#fff;border-radius:5px;font-size:11px;padding:0 4px">'+(i+1)+'</span></div>').join('')+'</div>'
    +(tpls.length?'<label style="font-size:13px">🧩 Шаблон</label><div id="mntTpl" class="mntTpl">'+tpls.map((x,i)=>'<button type="button" class="mntTplBtn'+(i===0?' on':'')+'" data-t="'+esc(x.id)+'"'+(x.id==='before_after'&&items.length<2?' disabled title="потрібно щонайменше 2 кліпи"':'')+'><b>'+esc(x.label)+'</b><span>'+esc(x.hint)+'</span></button>').join('')+'</div>':'')
    +'<div id="mntBaRow" style="display:none;font-size:13px;margin:0 0 10px">↔️ Скільки перших кліпів - «до»: <input type="number" class="txt" id="mntBa" min="1" max="'+Math.max(1,items.length-1)+'" value="'+Math.max(1,Math.ceil(items.length/2))+'" style="width:72px;padding:6px 10px;display:inline-block"> <span id="mntBaHint" style="color:var(--muted)"></span></div>'
    +'<label style="font-size:13px">Формат</label><div class="btnrow" style="margin:4px 0 10px;justify-content:flex-start"><label><input type="radio" name="mntFmt" value="story" checked> ⚡ Сторіс (Instagram, Facebook, Telegram, WhatsApp)</label><label><input type="radio" name="mntFmt" value="reel"> 🎞 Рілс</label></div>'
    +'<label style="font-size:13px" for="mntSrc">Текст на відео</label>'
    +'<select id="mntSrc" style="width:100%;margin:4px 0 8px">'
    +opt('auto','🔊 Субтитри з того, що говорять у кліпах (мовчать - AI підпише кадри)',!caps.stt&&!caps.vision,'не підключено розшифровку')
    +opt('captions','📝 AI-підписи з того, що в кадрі',!caps.vision,'не підключено модель')
    +opt('voiceover','🗣 AI напише озвучку з кадрів і прочитає голосом',!caps.tts||!caps.vision,'не підключено AI-голос (ElevenLabs)')
    +opt('own','✍ Мій текст'+(caps.tts?' (прочитає AI-голос)':' (стане підписами)'),false)
    +opt('audio','🎙 Моє голосове з медіатеки',!voices.length,'записів голосу ще нема')
    +opt('none','Без тексту',false)
    +'</select>'
    +'<textarea id="mntText" rows="4" placeholder="Текст для відео: що сказати чи підписати. Кілька речень - розкладуться по кліпах." style="width:100%;display:none"></textarea>'
    +'<select id="mntAudio" style="width:100%;display:none">'+voices.map(v=>'<option value="'+esc(v.id)+'">🎙 '+esc(fmtDur(v.duration)||'голос')+' · '+esc(new Date(v.created_at).toLocaleString('uk-UA',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+(v.original_name?' · '+esc(v.original_name):'')+'</option>').join('')+'</select>'
    +'<label id="mntCutRow" style="font-size:13px;display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="mntCut"'+(bst.cut!==false?' checked':'')+'> ✂️ Вирізати паузи й «еее» там, де говорять</label>'
    +'<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">'
    +'<label style="font-size:13px;flex:1;min-width:180px">🪝 Гачок на перші секунди<select id="mntHook" style="width:100%;margin-top:4px"><option value="auto">AI напише з тексту ролика</option><option value="own">Свій текст…</option><option value="off">Без гачка</option></select>'
    +'<input id="mntHookText" class="txt" maxlength="60" placeholder="3-7 слів, напр.: Ріжемо бетон за один день" style="width:100%;margin-top:4px;display:none"></label>'
    +'<label style="font-size:13px;flex:1;min-width:180px">🔤 Субтитри<select id="mntSub" style="width:100%;margin-top:4px">'+subs.map(x=>'<option value="'+esc(x.id)+'"'+(x.id===(bst.subtitle||'classic')?' selected':'')+' title="'+esc(x.hint)+'">'+esc(x.label)+'</option>').join('')+'</select></label></div>'
    +'<label style="font-size:13px;display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" id="mntEnd"'+(endP&&bst.end!==false?' checked':'')+(endP?'':' disabled')+'> 🏁 Фінальна картка: '+(endP?'«'+esc([endP.title,endP.sub].filter(Boolean).join(' · '))+'»':'<span style="color:var(--muted)">нема що показати - назва й нік бренду в Бренд → Візуал → «🎬 Стиль відео»</span>')+'</label>'
    // 🌐 мови субтитрів зі «Стилю відео»: які версії зробить монтаж
    +(()=>{ const sp=bst.speech||caps.brandLang||'uk', lg=bst.langs||{}, ex=Object.keys(lg).filter(n=>lg[n]&&lg[n]!==sp);
      const NU={instagram:'Instagram',facebook:'Facebook',telegram:'Telegram',whatsapp:'WhatsApp',threads:'Threads',linkedin:'LinkedIn',youtube:'YouTube',tiktok:'TikTok'};
      const vers=[...new Set(ex.map(n=>lg[n]))];
      return '<div id="mntLangs" style="font-size:12.5px;color:var(--muted);margin-top:8px">🌐 Субтитри мовою, якою говориш ('+esc(LANGN[sp]||sp)+')'
        +(ex.length?'; '+ex.map(n=>esc(NU[n]||n)+' - '+esc(LANGN[lg[n]]||lg[n])).join(', ')+' - ще '+vers.length+' '+(vers.length===1?'версія':'версії')+' ролика':'')
        +'. Змінити - Бренд → Візуал → «🎬 Стиль відео».</div>'; })()
    +'<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">'
    +'<label style="font-size:13px;flex:1;min-width:180px">✨ Переходи між кліпами<select id="mntTr" style="width:100%;margin-top:4px"><option value="">Як у шаблоні</option>'
    +[['fade','Плавні (перетікання)'],['slide','Зсув'],['zoom','Наближення'],['flash','Спалах'],['mix','Мікс - щоразу інший'],['none','Без переходів (різкий стик)']].map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+'</select></label>'
    +'<label style="font-size:13px;flex:1;min-width:180px">🎵 Фонова музика<select id="mntMusic" style="width:100%;margin-top:4px"><option value="">Без музики</option>'
    +voices.map(v=>'<option value="t:'+esc(v.id)+'">🎵 '+esc(v.original_name||('трек '+(fmtDur(v.duration)||'')))+'</option>').join('')
    +[['upbeat','☀️ Бадьора'],['calm','🌿 Спокійна'],['inspiring','✨ Натхненна'],['energetic','⚡ Енергійна'],['warm','☕ Тепла']].map(([v,l])=>opt('m:'+v,'AI: '+l,!caps.music,'не підключено ElevenLabs')).join('')
    +'</select></label></div>'
    +'<div class="hint" style="margin-top:4px">AI-музика генерується під ролик (ElevenLabs, ~$0.15 за хвилину); свій трек - mp3 з медіатеки (завантаж його, як фото). Під голосом музика сама притихає.</div>'
    +'<label style="font-size:13px;display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" id="mntSmart" checked> 🎯 Брати з кліпів найкращі моменти (різкі, світлі, без трясіння), а не середину</label>'
    +'<div id="mntMsg" style="font-size:13px;color:var(--muted);min-height:18px;margin-top:8px"></div>'
    +'<div class="btnrow"><button class="ghost" id="mntCancel">Скасувати</button><button id="mntGo">🎬 Змонтувати</button></div></div>';
  document.body.appendChild(ov);
  const src=ov.querySelector('#mntSrc'), txt=ov.querySelector('#mntText'), aud=ov.querySelector('#mntAudio'), msg=ov.querySelector('#mntMsg'), go=ov.querySelector('#mntGo');
  const hookSel=ov.querySelector('#mntHook'), hookTxt=ov.querySelector('#mntHookText'), baIn=ov.querySelector('#mntBa');
  let tpl='standard';
  hookSel.value=bst.hook===false?'off':'auto';
  const first=[...src.options].find(o=>!o.disabled); if(first) src.value=first.value;
  const baHint=()=>{ const n=items.length, b=Math.min(Math.max(1,Number(baIn.value)||1),Math.max(1,n-1)), sp=(a,z)=>a===z?String(a):a+'-'+z;
    ov.querySelector('#mntBaHint').textContent='ДО: '+sp(1,b)+' · ПІСЛЯ: '+sp(b+1,n); };
  const sync=()=>{ txt.style.display=src.value==='own'?'block':'none'; aud.style.display=src.value==='audio'?'block':'none';
    ov.querySelector('#mntCutRow').style.display=src.value==='auto'&&tpl!=='process'?'flex':'none';
    hookTxt.style.display=hookSel.value==='own'?'block':'none';
    ov.querySelector('#mntBaRow').style.display=tpl==='before_after'?'block':'none'; baHint(); };
  src.onchange=sync; hookSel.onchange=()=>{ sync(); if(hookSel.value==='own') hookTxt.focus(); }; baIn.oninput=baHint;
  ov.querySelectorAll('.mntTplBtn').forEach(b=>{ b.onclick=()=>{ if(b.disabled) return; tpl=b.dataset.t;
    ov.querySelectorAll('.mntTplBtn').forEach(x=>x.classList.toggle('on',x===b));
    // «говорю в камеру» - текст зі звуку кліпів (там і ріжуться паузи)
    if(tpl==='talking'&&!src.querySelector('option[value="auto"]').disabled) src.value='auto';
    sync(); }; });
  sync();
  let busy=false;
  const close=()=>{ if(!busy) ov.remove(); };
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); });
  ov.querySelector('#mntCancel').onclick=close;
  go.onclick=async()=>{
    const format=(ov.querySelector('input[name="mntFmt"]:checked')||{}).value||'story';
    const v=src.value, body={clips:ids.map(id=>({id})), format};
    if(v==='auto'){ body.voice='clips'; body.autoCaptions=true; }
    else if(v==='captions'){ body.voice='none'; body.aiText='captions'; }
    else if(v==='voiceover'){ body.voice='tts'; body.aiText='voiceover'; }
    else if(v==='own'){ const t=txt.value.trim(); if(!t){ msg.textContent='Напиши текст для відео.'; txt.focus(); return; } body.ownText=t; }
    else if(v==='audio'){ body.voice='audio'; body.audio=aud.value; }
    else body.voice='none';
    const tr=ov.querySelector('#mntTr').value; if(tr) body.transition=tr;
    body.smart=ov.querySelector('#mntSmart').checked;
    body.template=tpl;
    if(tpl==='before_after') body.beforeCount=Number(baIn.value)||null;
    const hv=hookSel.value;
    if(hv==='own'){ const h=hookTxt.value.trim(); if(!h){ msg.textContent='Напиши свій гачок (3-7 слів) або обери «AI напише».'; hookTxt.focus(); return; } body.hook=h; }
    else body.hook=hv!=='off';
    body.endCard=ov.querySelector('#mntEnd').checked;
    if(v==='auto') body.cutPauses=ov.querySelector('#mntCut').checked;
    body.subStyle=ov.querySelector('#mntSub').value||null;
    const mu=ov.querySelector('#mntMusic').value;
    if(mu.startsWith('t:')) body.music=mu.slice(2); else if(mu.startsWith('m:')) body.musicMood=mu.slice(2);
    if(body.music&&body.music===body.audio){ msg.textContent='Цей запис уже озвучка - для музики обери інший трек.'; return; }
    busy=true; go.disabled=true; msg.textContent='⏳ Монтую… зазвичай 1-2 хвилини';
    try{
      const r=await runAiJob('/montage',body,(sec)=>{ msg.textContent='⏳ Монтую… '+sec+' с'; });
      busy=false; ov.remove();
      flash('🎬 Готово: '+(fmtDur(r&&r.duration)||'')+(r&&r.cut?' · ✂️ паузи -'+r.cut.saved+' с':'')+(r&&r.hook?' · 🪝 «'+r.hook+'»':'')+((r&&r.warnings&&r.warnings.length)?' · ⚠ '+r.warnings.join('; '):''));
      MediaSel=null; loadMedia();
      if(r&&r.postId) openComposer(r.postId);
    }catch(e){ busy=false; go.disabled=false; msg.textContent='⚠ '+e.message; }
  };
}
// Завантаження пачкою: сервер приймає до 10 файлів за запит, а nginx - до 20 МБ тіла запиту
// (client_max_body_size), тож ділимо на порції: до 10 файлів і до 18 МБ (запас на обгортку
// multipart). Раніше 30 фото йшли одним запитом: зберігались перші 10, решта падала з «reach files
// limit»; а порція в 40 МБ цілком відбивалась nginx-ом (413) - 10 фото з телефона по 4 МБ не
// заливались жодне. Файл, більший за порцію, іде сам.
const UPLOAD_BATCH_BYTES=18*1024*1024;
// ⬆ Відео й файли, більші за порцію, - ЧАСТИНАМИ по 8 МБ: відео з телефона важить сотні МБ, а nginx
// пропускає до 20 МБ за запит. Сервер тримає зібране на диску, тож обрив шматка - це повтор, а не
// «почни з нуля»: сервер сам каже, з якого байта продовжити (received).
const CHUNK_BYTES=8*1024*1024;
// тривалість відео «0:42» / «12:05»; невідома - порожньо
function fmtDur(sec){ const n=Math.round(Number(sec)||0); if(!n) return ''; return Math.floor(n/60)+':'+String(n%60).padStart(2,'0'); }
async function uploadChunked(file, url, onPct){
  const uid='c'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
  const base=url.replace('/api/media','/api/media/chunk'), sep=base.includes('?')?'&':'?';
  let off=0, tries=0;
  for(;;){
    let r=null, j={};
    try{ r=await fetch(base+sep+'uid='+uid+'&size='+file.size+'&offset='+off,{method:'PUT',credentials:'same-origin',body:file.slice(off,Math.min(off+CHUNK_BYTES,file.size)),
           headers:{'Content-Type':'application/octet-stream','X-File-Name':encodeURIComponent(file.name)}});
         j=await r.json().catch(()=>({})); }
    catch(e){ if(++tries>=5) throw new Error('немає звʼязку з сервером'); await new Promise(x=>setTimeout(x,3000)); continue; }
    if(r.ok&&j.done) return j.saved;
    if(r.ok&&typeof j.received==='number'){ off=j.received; tries=0; if(onPct) onPct(Math.floor(off*100/file.size)); continue; }
    if(r.status===409&&typeof j.received==='number'){ off=j.received; if(++tries>=5) throw new Error(j.error||'не вдалось'); continue; }
    if(r.status===429||r.status>=500){ if(++tries>=5) throw new Error(j.error||('HTTP '+r.status)); await new Promise(x=>setTimeout(x,3000)); continue; }
    throw new Error(j.error||('HTTP '+r.status));
  }
}
async function uploadInBatches(files, url, onProgress){
  const all=[...files];
  const isBig=(f)=>f.size>UPLOAD_BATCH_BYTES||/^video\//.test(f.type||'')||/\.(mov|mp4|m4v|webm)$/i.test(f.name||'');
  const list=all.filter(f=>!isBig(f)), big=all.filter(isBig), batches=[]; let cur=[], bytes=0;
  for(const f of list){ if(cur.length&&(cur.length>=10||bytes+f.size>UPLOAD_BATCH_BYTES)){ batches.push(cur); cur=[]; bytes=0; } cur.push(f); bytes+=f.size; }
  if(cur.length) batches.push(cur);
  const saved=[], failed=[];
  for(const f of big){
    if(onProgress) onProgress(saved.length+failed.length, all.length, 0);
    try{ saved.push(await uploadChunked(f,url,(p)=>{ if(onProgress) onProgress(saved.length+failed.length, all.length, p); })); }
    catch(e){ failed.push({name:f.name,error:e.message}); }
  }
  for(const b of batches){
    if(onProgress) onProgress(saved.length+failed.length, all.length);
    const fd=new FormData(); b.forEach(f=>fd.append('file',f));
    try{ const r=await fetch(url,{method:'POST',body:fd,credentials:'same-origin'}); const j=await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j.error||(r.status===413?'завеликий файл: сервер приймає до 20 МБ за раз':'HTTP '+r.status));
      saved.push(...(j.saved||[])); failed.push(...(j.failed||[]));
    }catch(e){ b.forEach(f=>failed.push({name:f.name,error:e.message})); }   // порція впала цілком - позначаємо кожен її файл
  }
  return {saved, failed, total:all.length};
}
function upMsg(d,t,p){ return 'завантаження… '+d+' з '+t+(p!=null?' · '+p+'%':''); }
// dup - той самий файл уже лежав у медіатеці: сервер не робить копію, а віддає наявний
function uploadReport(r){ const dup=r.saved.filter(x=>x.dup).length, dupTxt=dup?' (з них '+dup+' уже були в медіатеці)':'';
  return r.failed.length
  ? '⚠ завантажено '+r.saved.length+' з '+r.total+dupTxt+'. Не вдалось: '+r.failed.slice(0,3).map(x=>(x.name?x.name+' - ':'')+x.error).join('; ')+(r.failed.length>3?' …':'')
  : 'завантажено: '+r.saved.length+dupTxt; }
// 🖼 медіатека переїхала з Налаштувань у Створення - у Джерелах лишилась кнопка туди
if($('mediaGoLib')) $('mediaGoLib').onclick=()=>selectView('create','media');
$('mediaUpload').onclick=async()=>{
  const f=$('mediaFile').files; const m=$('mediaMsg'); if(!f||!f.length){ m.style.color='var(--danger)'; m.textContent='Обери файл(и)'; return; }
  m.style.color='var(--muted)'; m.textContent='завантаження…';
  const r=await uploadInBatches(f,'/api/media',(d,t,p)=>{ m.textContent=upMsg(d,t,p); });
  $('mediaFile').value=''; m.style.color=r.failed.length?'var(--danger)':'var(--brand)'; m.textContent=uploadReport(r);
  await loadMedia();
};

// ---------- Google Drive ----------

// ---------- 🏢 кабінети (бренди): перемикач у меню аватара + доступи в Профілі ----------
// Активний кабінет живе в СЕСІЇ на сервері, тож після перемикання просто перезавантажуємо сторінку:
// так гарантовано оновляться всі 20+ списків, а не половина, яку ми згадали б оновити руками.
let Wss=[], WsActive='', WsHome='';
async function loadWorkspaces(){
  try{ const r=await api('/workspaces'); Wss=r.items||[]; WsActive=r.active||''; WsHome=r.home||''; ROLE=r.role||'owner'; applyRoleUI(); renderWsSwitch(WsActive); renderDangerZone();
    const t=$('wsTitle'), cur=Wss.find(w=>w.id===WsActive); if(t&&cur&&!t.value) t.value=cur.title||''; }catch(e){}
}
// 👥 роль в активному бренді → що показати. Справжня перевірка - на сервері (кожна дія, якої роль не
// дозволяє, отримає людську відмову); тут лише не підсовуємо кнопок, які все одно відмовлять.
function applyRoleUI(){
  const b=document.body;
  b.classList.toggle('ro-draft',!canDo('draft')); b.classList.toggle('ro-publish',!canDo('publish'));
  b.classList.toggle('ro-manage',!canDo('manage')); b.classList.toggle('ro-owner',ROLE!=='owner');
  const chip=$('roleChip'), u=ROLE_UI[ROLE]||ROLE_UI.viewer;
  if(chip){ chip.style.display=ROLE==='owner'?'none':''; chip.textContent=u[0]+' '+u[1]; chip.onclick=()=>{ selectView('settings'); setSTab('team'); }; }
  // розділи, які змінює лише власник і «Повний доступ»: видно, але без кнопок і з поясненням угорі
  const lock=(el,text)=>{ if(!el) return; el.classList.add('ro-lockable');
    let bn=el.querySelector(':scope > .rolelock');
    if(canDo('manage')){ if(bn) bn.remove(); return; }
    if(!bn){ bn=document.createElement('div'); bn.className='rolelock'; el.prepend(bn); }
    bn.innerHTML='<span>🔒</span><span>'+esc(text)+' Твоя роль - '+u[0]+' '+esc(u[1])+'.</span>';
    el.querySelectorAll('input:not(.rl-keep),textarea,select').forEach(f=>{ f.readOnly=true; if(f.tagName==='SELECT'||f.type==='checkbox'||f.type==='radio') f.disabled=true; }); };
  lock(document.querySelector('.viewsec[data-view="brand"]'),'Голос, візуал і стратегію бренду змінює власник або людина з повним доступом.');
  lock($('setChannels'),'Підключення мереж і каналів змінює власник або людина з повним доступом. Свій Telegram до бота - у вкладці «👥 Команда».');
  lock($('rssPanel'),'Стрічки-джерела налаштовує власник або людина з повним доступом.');
  lock($('linksPanel'),'Короткі посилання й сторінку в біо налаштовує власник або людина з повним доступом.');
}
// 👥 Команда бренду: хто має доступ і з якою роллю, запрошення, «Що може кожна роль»
let TeamRoles=[];
const tmDay=(d)=>{ try{ return new Date(d).toLocaleDateString('uk-UA',{day:'numeric',month:'short'}); }catch(e){ return ''; } };
async function loadTeam(){
  const list=$('teamList'); if(!list) return;
  let r; try{ r=await api('/workspaces/team'); }catch(e){ list.innerHTML='<div class="hint">⚠ '+esc(e.message)+'</div>'; return; }
  TeamRoles=r.roles||[];
  if($('teamBrand')) $('teamBrand').textContent='«'+(r.brand&&r.brand.title||'')+'»';
  const roleOpt=(sel)=>TeamRoles.filter(x=>x.key!=='owner').map(x=>'<option value="'+x.key+'"'+(x.key===sel?' selected':'')+'>'+x.icon+' '+esc(x.label)+'</option>').join('');
  const add=$('teamAdd'); if(add) add.style.display=r.manage?'':'none';
  const rs=$('teamRole'); if(rs&&!rs.options.length){ rs.innerHTML=roleOpt('editor'); }
  const hint=()=>{ const x=TeamRoles.find(t=>t.key===(rs&&rs.value)); if($('teamRoleHint')) $('teamRoleHint').textContent=x?(x.icon+' '+x.label+': '+x.hint+'.'):''; };
  if(rs){ rs.onchange=hint; hint(); }
  const me=r.me||{};
  list.innerHTML='<div style="font-size:11px;font-weight:800;letter-spacing:.06em;color:var(--faint);margin:4px 0 2px">ЛЮДИ</div>'+(r.members||[]).map(m=>{
    const ri=TeamRoles.find(t=>t.key===m.role)||{icon:'',label:m.role};
    const editable=r.manage&&m.role!=='owner'&&!m.you;
    return '<div class="tmrow"><span class="tmmail">'+esc(m.email)+(m.you?' <span class="tmtag">це ти</span>':'')+'</span>'
      +(editable?'<select class="txt tmSel" data-uid="'+esc(m.user_id)+'">'+roleOpt(m.role)+'</select><button class="icon tmDel" data-uid="'+esc(m.user_id)+'" data-mail="'+esc(m.email)+'" title="Прибрати з бренду" style="color:var(--danger)">✕</button>'
        :'<span class="tmrole">'+ri.icon+' '+esc(ri.label)+'</span>')
      +'</div>'; }).join('')
    +(!r.manage?'<div class="hint" style="margin-top:10px">'+esc((ROLE_UI[me.role]||['',''])[0]+' '+((TeamRoles.find(t=>t.key===me.role)||{}).label||''))+': '+esc((TeamRoles.find(t=>t.key===me.role)||{}).hint||'')+'. Командою керує власник бренду.</div>':'');
  list.querySelectorAll('.tmSel').forEach(sel=>sel.onchange=async()=>{ try{ await api('/workspaces/members/'+sel.dataset.uid,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:sel.value})}); flash('Роль змінено ✓'); }catch(e){ flash('⚠ '+e.message); loadTeam(); } });
  list.querySelectorAll('.tmDel').forEach(b=>b.onclick=async()=>{ if(!confirm('Прибрати '+b.dataset.mail+' з бренду? Доступ зникне одразу (і в боті теж).')) return;
    try{ await api('/workspaces/members/'+b.dataset.uid,{method:'DELETE'}); flash('Прибрано'); loadTeam(); }catch(e){ flash('⚠ '+e.message); } });
  const inv=$('teamInvites');
  if(inv){ const items=r.invites||[];
    inv.innerHTML=items.length?'<div style="font-size:11px;font-weight:800;letter-spacing:.06em;color:var(--faint);margin:14px 0 2px">ЗАПРОШЕННЯ (ЩЕ НЕ ПРИЙНЯЛИ)</div>'+items.map(i=>{ const ri=TeamRoles.find(t=>t.key===i.role)||{icon:'',label:i.role};
      return '<div class="tmrow"><span class="tmmail">'+esc(i.email)+'</span><span class="tmrole">'+ri.icon+' '+esc(ri.label)+'</span><span class="tmtag">'+(i.expired?'⌛ прострочене':'надіслано '+tmDay(i.created_at))+'</span>'
        +'<button class="icon tiRe" data-id="'+esc(i.id)+'" title="Надіслати лист ще раз">↻</button><button class="icon tiX" data-id="'+esc(i.id)+'" title="Скасувати запрошення" style="color:var(--danger)">✕</button></div>'; }).join(''):'';
    inv.querySelectorAll('.tiRe').forEach(b=>b.onclick=async()=>{ b.disabled=true; try{ const x=await api('/workspaces/invites/'+b.dataset.id+'/resend',{method:'POST'}); flash(x.message||'Надіслано'); loadTeam(); }catch(e){ flash('⚠ '+e.message); b.disabled=false; } });
    inv.querySelectorAll('.tiX').forEach(b=>b.onclick=async()=>{ if(!confirm('Скасувати запрошення? Посилання з листа перестане діяти.')) return; try{ await api('/workspaces/invites/'+b.dataset.id,{method:'DELETE'}); loadTeam(); }catch(e){ flash('⚠ '+e.message); } }); }
  // що може кожна роль - таблиця, щоб обирати, а не вгадувати
  const tr=$('teamRoles');
  if(tr){ const rows=[['Бачити пости, план, календар, аналітику',0],['Писати чернетки, генерувати, медіа',1],['Затверджувати, публікувати, планувати, відповідати на коментарі',2],['Канали, налаштування бренду, джерела',3],['Додавати людей і змінювати їм ролі',3],['Видалити бренд',4]];
    const cols=['viewer','author','editor','admin','owner'];
    tr.innerHTML='<table class="rolegrid"><tr><th></th>'+cols.map(k=>'<th title="'+esc((TeamRoles.find(t=>t.key===k)||{}).hint||'')+'">'+(ROLE_UI[k]||['',''])[0]+'<br><span style="font-weight:600">'+esc((ROLE_UI[k]||['',''])[1])+'</span></th>').join('')+'</tr>'
      +rows.map(rw=>'<tr><td>'+esc(rw[0])+'</td>'+cols.map(k=>'<td>'+(ROLE_RANK[k]>=rw[1]?'✓':'-')+'</td>').join('')+'</tr>').join('')+'</table>'
      +'<div class="hint" style="margin-top:8px">Автор надсилає пост кнопкою «📨 На затвердження» - редактори й власник отримують повідомлення в бот (або лист) і затверджують чи повертають з коментарем.</div>'; }
  const lv=$('teamLeave'); if(lv) lv.style.display=(me.role&&me.role!=='owner')?'':'none';
}
if($('teamInvite')) $('teamInvite').onclick=async()=>{
  const email=($('teamEmail').value||'').trim(), role=$('teamRole').value, m=$('teamMsg'), b=$('teamInvite');
  if(!email){ m.textContent='Введи пошту людини'; m.style.color='var(--danger)'; return; }
  b.disabled=true; m.textContent='надсилаю…'; m.style.color='var(--muted)';
  try{ const r=await api('/workspaces/invite',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,role})});
    m.textContent='✓ '+(r.message||'Готово'); m.style.color='var(--brand)'; $('teamEmail').value=''; loadTeam(); }
  catch(e){ m.textContent='⚠ '+e.message; m.style.color='var(--danger)'; }
  finally{ b.disabled=false; }
};
if($('teamLeaveBtn')) $('teamLeaveBtn').onclick=async()=>{
  const cur=Wss.find(w=>w.id===WsActive); if(!confirm('Покинути бренд «'+(cur?cur.title:'')+'»? Повернути доступ зможе лише власник.')) return;
  try{ await api('/workspaces/leave',{method:'POST'}); alert('Ти покинув(ла) бренд. Повертаю в основний кабінет.'); location.reload(); }catch(e){ flash('⚠ '+e.message); }
};
if($('teamBotBtn')) $('teamBotBtn').onclick=async()=>{
  const m=$('teamBotMsg');
  try{ const r=await api('/integrations/telegram/connect-link',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}); window.open(r.link,'_blank'); if(m) m.textContent='Відкрив Telegram - натисни там «Start».'; }
  catch(e){ if(m) m.textContent='⚠ '+e.message; }
};
if($('wsTeamBtn')) $('wsTeamBtn').onclick=()=>{ selectView('settings'); setSTab('team'); };
// Небезпечна зона знає, ДЕ ти стоїш. Раніше в ній була лише «Видалити акаунт», і людина, яка хотіла
// прибрати бренд, натиснула саме її: акаунт пішов на видалення, а її вилогінило. Тепер у бренді
// першою стоїть «Видалити бренд», а кнопка акаунта чесно каже, що забирає з собою ВСІ бренди.
function brandsGoingWithAccount(){ return Wss.filter(w=>w.role==='owner'); }
function renderDangerZone(){
  const box=$('wsDelBox'), cur=Wss.find(w=>w.id===WsActive);
  const inBrand=!!(cur&&WsHome&&cur.id!==WsHome&&cur.role==='owner');
  if(box){ box.style.display=inBrand?'':'none'; if(inBrand&&$('wsDelName')) $('wsDelName').textContent='«'+cur.title+'»'; }
  const own=brandsGoingWithAccount(), hint=$('accDelHint'), btn=$('accDelete');
  if(hint) hint.textContent='Видалення акаунта: вихід на всіх пристроях, а через 14 днів акаунт зітреться остаточно'
    +(own.length>1?(' разом з усіма брендами, де ти власник ('+own.map(w=>'«'+w.title+'»').join(', ')+')'):'')
    +'. Передумаєш - просто увійди протягом цього часу.';
  if(btn) btn.textContent=own.length>1?'Видалити акаунт і всі бренди':'Видалити акаунт';
}
if($('wsDelBtn')) $('wsDelBtn').onclick=async()=>{
  const cur=Wss.find(w=>w.id===WsActive); if(!cur) return;
  const typed=prompt('Видалити бренд «'+cur.title+'» назавжди?\n\nЗітруться його матеріали, пости, календар, медіа й підключення мереж. Скасувати це не можна. Акаунт і інші бренди лишаться.\n\nЩоб підтвердити, введи назву бренду:','');
  if(typed==null) return;
  try{ await api('/workspaces/delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:cur.id,confirm:typed})});
    alert('Бренд «'+cur.title+'» видалено. Повертаю тебе в основний кабінет.'); location.reload(); }
  catch(e){ alert('⚠ '+e.message); }
};
function renderWsSwitch(active){
  const box=$('wsSwitch'), list=$('wsList'); if(!box||!list) return;
  if(Wss.length<2){ box.style.display='none'; return; }   // один кабінет - жодного зайвого вибору
  box.style.display='';
  list.innerHTML=Wss.map(w=>'<div class="umitem" data-ws="'+esc(w.id)+'" style="display:flex;gap:8px;align-items:center">'
    +'<span style="width:14px;color:var(--brand)">'+(w.id===active?'✓':'')+'</span>'
    +'<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(w.title)+'</span>'
    +'<span style="font-size:10px;color:var(--faint)" title="Твоя роль у бренді">'+((ROLE_UI[w.role]||ROLE_UI.viewer)[0]+' '+(w.role==='owner'?'власник':(ROLE_UI[w.role]||ROLE_UI.viewer)[1].toLowerCase()))+'</span></div>').join('')
    +'<div class="umitem" id="wsAddMenu" style="color:var(--brand)">＋ Додати бренд</div>';
  const add=$('wsAddMenu'); if(add) add.onclick=addBrand;
  list.querySelectorAll('[data-ws]').forEach(el=>el.onclick=async()=>{
    if(el.dataset.ws===active) return;
    try{ await api('/workspaces/switch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:el.dataset.ws})}); location.reload(); }
    catch(e){ flash('⚠ '+e.message); }
  });
}
async function addBrand(){
  const title=(prompt('Назва нового бренду:','')||'').trim(); if(!title) return;
  try{ await api('/workspaces',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title})}); location.reload(); }
  catch(e){ flash('⚠ '+e.message); }
}
if($('wsAddBtn')) $('wsAddBtn').onclick=addBrand;
if($('wsTitleSave')) $('wsTitleSave').onclick=async()=>{
  try{ await api('/workspaces/title',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:$('wsTitle').value})});
    flash('Назву збережено'); loadWorkspaces(); }catch(e){ flash('⚠ '+e.message); }
};

// ---- 🔗 Посилання і сторінка в біо: короткі посилання з лічильником переходів + holos.rozum.one/@адреса ----
const lkPlural=(n,a,b,c)=>{ const m10=n%10,m100=n%100; return m10===1&&m100!==11?a:(m10>=2&&m10<=4&&(m100<10||m100>=20)?b:c); };
const lkNet=(n)=>n==='bio'?'сторінка в біо':(AN_LABEL[n]||n||'вручну');
let BioRows=[];
function renderBioRows(){
  const box=$('bioLinks'); if(!box) return;
  box.innerHTML=BioRows.map((l,i)=>'<div class="bioRow" data-i="'+i+'" style="display:flex;gap:6px;align-items:center">'
    +'<input class="txt bioE" value="'+esc(l.emoji||'')+'" placeholder="🔗" maxlength="4" style="width:48px;padding:6px 8px;text-align:center">'
    +'<input class="txt bioT" value="'+esc(l.title||'')+'" placeholder="Назва кнопки" maxlength="80" style="flex:1;min-width:110px;padding:6px 9px">'
    +'<input class="txt bioU" value="'+esc(l.url||'')+'" placeholder="https://…" style="flex:2;min-width:150px;padding:6px 9px">'
    +'<button class="icon bioX" title="Прибрати">✕</button></div>').join('')
    ||'<div class="hint" style="margin:0">Кнопок ще нема - «＋ Посилання»: сайт, запис, прайс, Telegram-канал…</div>';
  box.querySelectorAll('.bioRow').forEach(r=>{ const i=+r.dataset.i;
    r.querySelector('.bioE').oninput=(e)=>{ BioRows[i].emoji=e.target.value; };
    r.querySelector('.bioT').oninput=(e)=>{ BioRows[i].title=e.target.value; };
    r.querySelector('.bioU').oninput=(e)=>{ BioRows[i].url=e.target.value; };
    r.querySelector('.bioX').onclick=()=>{ BioRows.splice(i,1); renderBioRows(); }; });
}
async function loadLinks(){
  if(!$('linksPanel')) return;
  let r; try{ r=await api('/links'); }catch(e){ $('lkStats').innerHTML='<div class="hint">⚠ '+esc(e.message)+'</div>'; return; }
  $('lkAuto').checked=!!r.settings.auto; $('lkUtm').checked=!!r.settings.utm;
  const st=r.stats, b=r.bio;
  const nets=Object.entries(st.byNet||{}).sort((x,y)=>y[1]-x[1]);
  const where=(u)=>{ try{ const x=new URL(u); return x.hostname.replace(/^www\./,'')+(x.pathname.length>1?x.pathname:''); }catch(e){ return u; } };
  const rows=(st.top||[]).filter(x=>x.total>0||x.kind!=='bio').slice(0,12);
  $('lkStats').innerHTML='<div style="font-size:13px"><b>'+st.total+'</b> '+lkPlural(st.total,'перехід','переходи','переходів')+' за '+st.days+' днів'
      +(nets.length?' · '+nets.map(([n,c])=>esc(lkNet(n))+' '+c).join(' · '):'')
      +(b.enabled?' · сторінку в біо переглянули '+st.bioViews+' '+lkPlural(st.bioViews,'раз','рази','разів'):'')+'</div>'
    +(rows.length?'<div style="margin-top:6px">'+rows.map(x=>'<div class="lkRow" style="display:flex;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line);font-size:12.5px;flex-wrap:wrap">'
        +'<code style="font-size:11.5px">/s/'+esc(x.code)+'</code><button class="icon lkCp" data-u="'+esc(x.short)+'" title="Копіювати коротке посилання">⧉</button>'
        +'<span style="flex:1;min-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(x.url)+'">→ '+esc(where(x.source))+(x.postTitle?' <span style="color:var(--faint)">· «'+esc(x.postTitle)+'»</span>':x.title?' <span style="color:var(--faint)">· '+esc(x.title)+'</span>':'')+'</span>'
        +'<span style="color:var(--faint);font-size:11.5px">'+esc(lkNet(x.network))+'</span>'
        +'<b title="за '+st.days+' днів · усього '+x.total+'">'+x.clicks+'</b></div>').join('')+'</div>'
      :'<div class="hint" style="margin:4px 0 0">'+(r.settings.auto?'Коротких посилань ще нема - зʼявляться з першим постом, де є посилання.':'Увімкни короткі посилання вище - і тут буде видно, куди переходять і з якої мережі.')+'</div>');
  $('lkStats').querySelectorAll('.lkCp').forEach(x=>x.onclick=()=>{ try{ navigator.clipboard.writeText(x.dataset.u); flash('Скопійовано'); }catch(e){} });
  $('bioBase').textContent=location.host+'/@';
  $('bioOn').checked=!!b.enabled; $('bioSlug').value=b.slug||''; $('bioTitle').value=b.title||''; $('bioText').value=b.bio||''; $('bioPosts').checked=b.showPosts!==false;
  BioRows=(b.links||[]).map(l=>({ id:l.id, title:l.title, url:l.url, emoji:l.emoji||'' })); renderBioRows();
  const url=b.enabled&&b.slug?location.origin+'/@'+b.slug:'';
  $('bioOpen').style.display=url?'':'none'; $('bioCopy').style.display=url?'':'none'; if(url){ $('bioOpen').href=url; $('bioCopy').onclick=()=>{ try{ navigator.clipboard.writeText(url); flash('Адресу скопійовано - встав її в біо'); }catch(e){} }; }
}
if($('lkAuto')){
  const saveLk=async()=>{ try{ await api('/links/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({auto:$('lkAuto').checked,utm:$('lkUtm').checked})}); flash('Збережено'); loadLinks(); }catch(e){ flash('⚠ '+e.message); } };
  $('lkAuto').onchange=saveLk; $('lkUtm').onchange=saveLk;
  $('bioAdd').onclick=()=>{ if(BioRows.length>=20){ flash('До 20 посилань'); return; } BioRows.push({title:'',url:'',emoji:''}); renderBioRows(); const r=$('bioLinks').lastElementChild; if(r&&r.querySelector) r.querySelector('.bioT').focus(); };
  $('bioSave').onclick=async()=>{ const m=$('bioMsg'); m.style.color='var(--muted)'; m.textContent='зберігаю…';
    try{ await api('/links/bio',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({ enabled:$('bioOn').checked, slug:$('bioSlug').value, title:$('bioTitle').value, bio:$('bioText').value, showPosts:$('bioPosts').checked, links:BioRows })});
      await loadLinks(); m.style.color='var(--brand)'; m.textContent=$('bioOn').checked?'✓ збережено - сторінка відкрита за адресою '+location.host+'/@'+$('bioSlug').value.trim().toLowerCase().replace(/^@/,''):'✓ збережено (сторінка поки закрита)'; }
    catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } };
  $('lkShorten').onclick=async()=>{ const o=$('lkShortOut'); try{ const r=await api('/links/shorten',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:$('lkUrl').value})});
      o.innerHTML='<code>'+esc(r.short)+'</code> <button class="ghost" id="lkOutCp" style="padding:3px 9px;font-size:12px">⧉ Копіювати</button>'; $('lkOutCp').onclick=()=>{ try{ navigator.clipboard.writeText(r.short); flash('Скопійовано'); }catch(e){} }; loadLinks(); }
    catch(e){ o.innerHTML='<span style="color:var(--danger)">⚠ '+esc(e.message)+'</span>'; } };
}
// ---------- 🔌 MCP: кабінет як інструмент Claude ----------
// Адреса конектора = пароль від кабінету, тому: показуємо лише власнику, копіюємо кнопкою (щоб не
// виділяли мишкою й не губили символ), перевипуск через підтвердження - стара адреса мре одразу.
async function loadMcp(){
  const inp=$('mcpUrl'); if(!inp) return;
  try{
    const c=await api('/integrations/mcp');
    inp.value=c.url||'';
    $('mcpOauthUrl').value=c.oauthUrl||''; renderMcpApps(c.apps||[]);
    $('mcpCreate').textContent=c.connected?'🔄 Перевипустити адресу':'Створити адресу';
    $('mcpRevoke').style.display=c.connected?'':'none';
    const m=$('mcpMsg');
    if(m) m.textContent=!c.connected?'':(c.lastUsed?('Claude звертався: '+new Date(c.lastUsed).toLocaleString('uk-UA')+' · інструментів: '+c.tools):'Ще жодного звернення - підключи конектор у Claude (інструментів: '+c.tools+')');
  }catch(e){}
}
// Сервіси, яким людина дозволила вхід через OAuth: кожен відключається окремо
function renderMcpApps(apps){
  const box=$('mcpApps'); if(!box) return;
  const day=t=>new Date(t).toLocaleString('uk-UA');
  box.innerHTML=apps.map(a=>'<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line)"><div style="flex:1;min-width:0;overflow-wrap:anywhere"><b>'+esc(a.name)+'</b> <span style="font-size:12px;color:var(--muted)">'+esc(a.host)+'<br>'+(a.lastUsed?'звертався: '+day(a.lastUsed):'підключено: '+day(a.createdAt)+', ще не звертався')+'</span></div><button class="ghost" type="button" data-id="'+esc(a.id)+'">Відключити</button></div>').join('');
  box.querySelectorAll('button').forEach((b,i)=>b.onclick=async()=>{
    if(!confirm('Відключити '+apps[i].name+'? Доступ зникне одразу, кабінет лишиться як є.')) return;
    try{ await api('/integrations/mcp/apps/'+b.dataset.id+'/revoke',{method:'POST'}); await loadMcp(); flash('Відключено'); }catch(e){ flash('⚠ '+e.message); }
  });
}
// Muse не всюди має форму для адреси - найнадійніше попросити його в чаті, тому даємо готовий текст
function openMuseHow(){
  const url=$('mcpOauthUrl').value;
  const ask='Create a Custom Connector named "Holos" for this remote MCP server. Transport: Streamable HTTP. URL: '+url+' . Authentication: OAuth with dynamic client registration and PKCE (no API key, no client secret). Use the built-in connector sign-in, then list the available tools.';
  const ov=document.createElement('div'); ov.className='modal';
  ov.innerHTML='<div class="modal-card" style="max-width:600px;padding:20px;max-height:86vh;overflow:auto">'
    +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b style="font-size:16px">🔌 Як підключити Holos до Muse</b><button class="icon" id="muX" style="margin-left:auto" aria-label="Закрити">✕</button></div>'
    +'<ol style="font-size:13px;line-height:1.65;padding-left:18px;margin:12px 0">'
    +'<li>Відкрий новий чат у Muse і встав текст нижче. Якщо в тебе є <b>Settings → Connectors → Add custom connector</b>, можна вставити лише адресу там.</li>'
    +'<li>Muse покаже посилання для входу. Увійди в Holos і натисни <b>Дозволити</b>.</li>'
    +'<li>Перевір: напиши «<i>покажи мої чернетки в Holos</i>».</li></ol>'
    +'<div class="fld"><label class="fl" for="muAsk">Текст для Muse</label><textarea class="txt" id="muAsk" readonly rows="6" style="font-size:12px"></textarea></div>'
    +'<button class="primary" type="button" id="muCopy" style="margin-top:8px">Копіювати текст</button>'
    +'<div class="hint" style="margin-top:12px">Якщо Muse просить API-ключ, напиши йому, що Holos входить через OAuth. ChatGPT та інші сервіси: додай власний конектор (MCP) з тією самою адресою і входом OAuth.</div></div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.querySelector('#muAsk').value=ask;
  ov.querySelector('#muCopy').onclick=()=>{ navigator.clipboard.writeText(ask); flash('Текст скопійовано'); };
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#muX').onclick=close;
}
if($('mcpOauthCopy')) $('mcpOauthCopy').onclick=()=>{ navigator.clipboard.writeText($('mcpOauthUrl').value); flash('Адресу скопійовано'); };
if($('mcpMuseHow')) $('mcpMuseHow').onclick=openMuseHow;
function openMcpHow(){
  const url=($('mcpUrl')&&$('mcpUrl').value)||'(спершу створи адресу)';
  const ov=document.createElement('div'); ov.className='modal';
  ov.innerHTML='<div class="modal-card" style="max-width:600px;padding:20px;max-height:86vh;overflow:auto">'
    +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b style="font-size:16px">🔌 Як підключити кабінет до Claude</b><button class="icon" id="mhX" style="margin-left:auto">✕</button></div>'
    +'<div class="hint">Працює на підписці Claude Pro/Max - окремо за API платити не треба.</div>'
    +'<ol style="font-size:13px;line-height:1.65;padding-left:18px;margin:12px 0">'
    +'<li><b>Скопіюй адресу</b> з панелі (кнопка «Копіювати»).</li>'
    +'<li>У Claude: <b>Settings → Connectors → Add custom connector</b>, встав адресу, натисни Add.</li>'
    +'<li>У чаті увімкни конектор <b>Holos</b> (іконка інструментів під полем вводу).</li>'
    +'<li>Перевір: напиши «<i>покажи мої чернетки</i>».</li>'
    +'</ol>'
    +'<div class="fld"><label class="fl">Claude Code (у терміналі) - одна команда</label><input class="txt" readonly style="font-size:12px" value="claude mcp add --transport http holos '+esc(url)+'"></div>'
    +'<div class="ph" style="margin:14px 0 6px">Що просити в чаті</div>'
    +'<div style="font-size:13px;line-height:1.7">'
    +'• «<i>візьми голос мого бренду і напиши 3 пости про X, збережи чернетками</i>» - пише сам Claude, наші AI-кредити не витрачаються;<br>'
    +'• «<i>що в мене в чернетках?</i>», «<i>покажи матеріали</i>»;<br>'
    +'• «<i>опублікуй #a1b2c3d4 в telegram</i>», «<i>заплануй на завтра 9:00</i>»;<br>'
    +'• «<i>що вийшло за місяць?</i>» - аналітика з посиланнями.'
    +'</div>'
    +'<div class="hint" style="margin-top:12px">⚠️ Адреса = доступ до кабінету: не публікуй її і не вставляй у чужі чати. Якщо десь засвітилась - тисни «Перевипустити адресу», стара помре одразу.</div>'
    +'</div>';
  document.body.appendChild(ov); const close=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#mhX').onclick=close;
}
if($('mcpCopy')) $('mcpCopy').onclick=()=>{ const v=$('mcpUrl').value; if(v){ navigator.clipboard.writeText(v); flash('Адресу скопійовано'); } };
if($('mcpCreate')) $('mcpCreate').onclick=async()=>{
  const had=!!$('mcpUrl').value;
  if(had&&!confirm('Перевипустити адресу? Стара перестане працювати одразу - у Claude доведеться додати конектор заново.')) return;
  try{ const r=await api('/integrations/mcp/rotate',{method:'POST'}); $('mcpUrl').value=r.url; await loadMcp(); flash(had?'Нова адреса готова':'Адресу створено'); openMcpHow(); }
  catch(e){ flash('⚠ '+e.message); }
};
if($('mcpRevoke')) $('mcpRevoke').onclick=async()=>{
  if(!confirm('Відключити Claude? Адреса перестане працювати, кабінет лишиться як є.')) return;
  try{ await api('/integrations/mcp/revoke',{method:'POST'}); await loadMcp(); flash('Відключено'); }catch(e){ flash('⚠ '+e.message); }
};
if($('mcpHow')) $('mcpHow').onclick=()=>openMcpHow();
async function loadGdrive(){
  const st=$('gdStatus'); if(!st) return;
  try{ const c=await api('/integrations/gdrive'); const conn=$('gdConnect'), dis=$('gdDisconnect'), box=$('gdFolderBox');
    if(!c.configured){ st.textContent='🕓 Підключення Google Drive тимчасово недоступне.'; [conn,dis].forEach(b=>b&&(b.style.display='none')); if(box)box.style.display='none'; return; }
    if(c.connected){ st.innerHTML='✅ Підключено'+(c.email?(' ('+esc(c.email)+')'):''); if(conn)conn.style.display='none'; if(dis)dis.style.display='inline-flex'; if(box)box.style.display='block'; loadGdriveFolders(); }
    else { st.textContent='Не підключено.'; if(conn)conn.style.display='inline-flex'; if(dis)dis.style.display='none'; if(box)box.style.display='none'; }
  }catch(e){}
}
async function loadGdriveFolders(){
  const o=$('gdList'); if(!o) return;
  try{ const folders=await api('/sources/gdrive');
    if(!folders.length){ o.innerHTML='<div class="empty">Папок ще немає.</div>'; return; }
    o.innerHTML=folders.map(f=>'<div class="card" data-id="'+f.id+'"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><div style="min-width:0;flex:1"><div style="word-break:break-all">'+esc(f.name||f.folder_id)+'</div><div style="font-size:12px;color:var(--muted)">'+(f.last_pulled_at?('останнє: '+new Date(f.last_pulled_at).toLocaleString()):'ще не тягнулось')+(f.last_error?(' · ⚠ '+esc(f.last_error)):'')+'</div></div><div class="btnrow" style="margin:0;flex-wrap:nowrap"><label class="rchip"><input type="checkbox" class="gdActive" '+(f.active?'checked':'')+'> активна</label><button class="ghost gdPull">↓</button><button class="gdDel">🗑</button></div></div></div>').join('');
    o.querySelectorAll('.card[data-id]').forEach(c=>{ const id=c.dataset.id;
      c.querySelectorAll('.rchip').forEach(l=>{ const cb=l.querySelector('input'); l.classList.toggle('on',cb.checked); cb.addEventListener('change',()=>l.classList.toggle('on',cb.checked)); });
      c.querySelector('.gdActive').addEventListener('change',e=>api('/sources/gdrive/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({active:e.target.checked})}).catch(()=>{}));
      c.querySelector('.gdPull').onclick=async(ev)=>{ const b=ev.target; b.disabled=true; b.textContent='…'; try{ const r=await api('/sources/gdrive/'+id+'/pull',{method:'POST'}); b.textContent='+'+r.created; await loadGdriveFolders(); await loadMedia(); }catch(e){ b.textContent='⚠'; flash(e.message); } finally{ setTimeout(()=>{b.disabled=false;b.textContent='↓';},1500); } };
      c.querySelector('.gdDel').onclick=async()=>{ if(!confirm('Видалити папку?'))return; try{ await api('/sources/gdrive/'+id,{method:'DELETE'}); await loadGdriveFolders(); }catch(e){ flash(e.message); } };
    });
  }catch(e){ o.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; }
}
let _pickerReady=false;
function loadPickerApi(cb){ if(_pickerReady){cb();return;} if(typeof gapi==='undefined'){ flash('Google API ще вантажиться - спробуй за мить'); return; } gapi.load('picker',()=>{ _pickerReady=true; cb(); }); }
$('gdPick').onclick=async()=>{
  const m=$('gdMsg'); m.style.color='var(--muted)'; m.textContent='відкриваю вибір…';
  let cfg; try{ cfg=await api('/integrations/gdrive/picker-token'); }catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; return; }
  loadPickerApi(()=>{
    m.textContent='';
    const view=new google.picker.DocsView(google.picker.ViewId.FOLDERS).setSelectFolderEnabled(true).setMimeTypes('application/vnd.google-apps.folder');
    const picker=new google.picker.PickerBuilder().setOAuthToken(cfg.token).setDeveloperKey(cfg.apiKey).setAppId(cfg.appId).addView(view)
      .setCallback(async(d)=>{ if(d.action===google.picker.Action.PICKED){ const f=d.docs[0];
        try{ const r=await api('/sources/gdrive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({folderId:f.id,name:f.name})});
          m.style.color='var(--brand)'; m.textContent=(r.duplicate?'папка вже додана':'додано: '+(f.name||''))+' - тягну…'; await loadGdriveFolders();
          try{ await api('/sources/gdrive/'+r.id+'/pull',{method:'POST'}); await loadGdriveFolders(); await loadMedia(); m.textContent='готово ✓'; }catch(e){ m.textContent='папку додано; фото підтягнуться за розкладом'; }
        }catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; }
      } }).build();
    picker.setVisible(true);
  });
};
$('gdDisconnect').onclick=async()=>{ if(!confirm('Відключити Google Drive?')) return; try{ await api('/integrations/gdrive/disconnect',{method:'POST'}); await loadGdrive(); }catch(e){} };

// ---------- Fireflies ----------
async function openTranscriberModal(){
  let cfg={}; try{ cfg=await api('/integrations/transcription'); }catch(e){}
  const PROVS=[['fireflies','Fireflies'],['grain','Grain'],['meetgeek','MeetGeek']];
  const HINTS={fireflies:'Fireflies → Settings → Developer Settings → API Key.',grain:'Grain → Settings → API → Personal Access Token.',meetgeek:'MeetGeek → Settings → API → ключ.'};
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='76';
  ov.innerHTML='<div class="modal-card" style="max-width:520px;padding:20px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:17px">🎙 Транскрибатор</b><button class="icon" id="trX" style="margin-left:auto">✕</button></div>'
    +'<label class="fl">Сервіс</label><select id="trProv">'+PROVS.map(p=>'<option value="'+p[0]+'"'+((cfg.provider||'fireflies')===p[0]?' selected':'')+'>'+p[1]+'</option>').join('')+'</select>'
    +'<div class="fld" style="margin-top:8px"><label class="fl">API-ключ</label><input class="txt" type="password" id="trKey" placeholder="'+(cfg.hasKey?'•••••••• (збережено)':'встав ключ')+'"></div>'
    +'<div class="hint" id="trHint" style="margin-top:6px"></div>'
    +'<div class="btnrow" style="margin-top:10px"><button class="primary" id="trSave">Підключити</button><button class="ghost" id="trImport">📥 Імпортувати зустріч</button><span id="trMsg" style="font-size:12px;color:var(--muted)"></span></div>'
    +'<div id="trList" style="margin-top:8px"></div></div>';
  document.body.appendChild(ov); const close=()=>ov.remove(); ov.addEventListener('click',e=>{ if(e.target===ov) close(); }); ov.querySelector('#trX').onclick=close;
  const q=(s)=>ov.querySelector(s); const setHint=()=>{ q('#trHint').textContent=HINTS[q('#trProv').value]||''; }; setHint(); q('#trProv').onchange=setHint;
  q('#trSave').onclick=async()=>{ const m=q('#trMsg'); m.style.color='var(--muted)'; m.textContent='…'; try{ await api('/integrations/transcription',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:q('#trProv').value,apiKey:q('#trKey').value})}); m.style.color='var(--brand)'; m.textContent='збережено ✓'; if(typeof loadTasks==='function') loadTasks(); }catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } };
  q('#trImport').onclick=async()=>{ const el=q('#trList'); el.innerHTML='<div class="empty"><span class="spin"></span> завантаження…</div>'; try{ const l=await api('/transcription/list'); if(!l.length){ el.innerHTML='<div class="empty">Немає зустрічей.</div>'; return; } el.innerHTML=''; l.forEach(t=>{ const d=document.createElement('div'); d.className='card'; d.style.cssText='cursor:pointer;margin-bottom:6px'; d.innerHTML='<b>'+esc(t.title||'Без назви')+'</b>'; d.onclick=async()=>{ el.innerHTML='<div class="empty"><span class="spin"></span> імпорт…</div>'; try{ const r=await api('/transcription/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:t.id})}); runId=r.runId; localStorage.setItem('kg_run',runId); close(); if($('onboarding')) $('onboarding').style.display='none'; go('create'); setLayout('studio'); await refresh(); flash('Імпортовано: '+(r.title||'')); if(typeof loadTasks==='function') loadTasks(); }catch(e){ el.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; } }; el.appendChild(d); }); }catch(e){ el.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; } };
}
if($('ffImport')) $('ffImport').onclick=openTranscriberModal;
async function loadFF(){ loadMeeting(); try{ const c=await api('/integrations/transcription'); if(c.hasKey) $('ffKey').placeholder='•••••••• (ключ збережено)'; if($('ffHook')) $('ffHook').value=c.webhookUrl||''; if(c.hasSecret&&$('ffSecret')) $('ffSecret').placeholder='•••••••• (секрет збережено)'; if($('ffAuto')) $('ffAuto').checked=!!c.autoRun; }catch(e){} }
// ---------- 🎤 Свій транскрибатор (Vymova тощо) ----------
// Ключа провайдера тут немає свідомо: сервіс шле весь транскрипт у тілі, тож приймачу нема куди
// й нема чим ходити назад. Пароль - сам URL, тому поруч із ним завжди стоїть «перевипустити».
async function loadMeeting(){
  if(!$('mtUrl')) return;
  try{
    const c=await api('/integrations/meeting');
    $('mtUrl').value=c.url||'';
    if(c.hasSecret) $('mtSecret').placeholder='•••••••• (підпис увімкнено)';
    $('mtAuto').checked=c.auto!==false;
    if(c.imported) $('mtMsg').textContent='зустрічей імпортовано: '+c.imported;
    const p=c.pull||{};
    if($('mtPullUrl')) $('mtPullUrl').value=p.url||'';
    if(p.hasToken&&$('mtPullToken')) $('mtPullToken').placeholder='•••••••• (токен збережено)';
    if($('mtPullState')) $('mtPullState').innerHTML = p.url&&p.hasToken
      ? ('Звірка увімкнена. Остання перевірка: '+(p.at?new Date(p.at).toLocaleString('uk-UA'):'ще не було')+' · дійшли до запису #'+(p.after||0)+'.')
      : 'Звірка вимкнена - працює лише вебхук.';
  }catch(e){ $('mtMsg').textContent='⚠ '+e.message; }
}
// Звірка: перевірка й ручний прохід - щоб не чекати годину й одразу бачити, що не так.
// Токен беремо з поля, ЯКЩО його щойно ввели; інакше сервер візьме збережений.
async function mtPull(testOnly){
  const st=$('mtPullState'); st.style.color='var(--muted)'; st.textContent='…';
  try{
    const r=await api('/integrations/meeting/pull',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({url:$('mtPullUrl').value.trim(),token:$('mtPullToken').value.trim(),testOnly:!!testOnly})});
    st.style.color='var(--brand)'; st.textContent=r.message||'готово';
    if(!testOnly){ if(curView==='create') loadMaterials(); setTimeout(loadMeeting,1200); }
  }catch(e){ st.style.color='var(--danger)'; st.textContent='⚠ '+e.message; }
}
if($('mtPullTest')) $('mtPullTest').onclick=()=>mtPull(true);
if($('mtPullNow')) $('mtPullNow').onclick=()=>mtPull(false);
if($('mtPullOff')) $('mtPullOff').onclick=async()=>{
  if(!confirm('Вимкнути погодинну звірку? Лишиться тільки вебхук.')) return;
  try{ await api('/integrations/meeting',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({clearPull:true})});
    $('mtPullUrl').value=''; $('mtPullToken').value=''; await loadMeeting(); }catch(e){ $('mtPullState').textContent='⚠ '+e.message; }
};
if($('mtCopy')) $('mtCopy').onclick=()=>{ const v=$('mtUrl').value; if(v){ navigator.clipboard.writeText(v); flashSaved(); } };
if($('mtRotate')) $('mtRotate').onclick=async()=>{
  if(!confirm('Перевипустити адресу? Стара одразу перестане приймати зустрічі - не забудь оновити її у своєму сервісі.')) return;
  try{ await api('/integrations/meeting',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({rotate:true})}); await loadMeeting(); $('mtMsg').style.color='var(--brand)'; $('mtMsg').textContent='нова адреса ✓ встав її у свій сервіс'; }
  catch(e){ $('mtMsg').style.color='var(--danger)'; $('mtMsg').textContent='⚠ '+e.message; }
};
if($('mtSave')) $('mtSave').onclick=async()=>{
  try{ await api('/integrations/meeting',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret:$('mtSecret').value,auto:$('mtAuto').checked,pullUrl:$('mtPullUrl').value.trim(),pullToken:$('mtPullToken').value.trim()})});
    $('mtSecret').value=''; $('mtMsg').style.color='var(--brand)'; $('mtMsg').textContent='збережено ✓'; await loadMeeting(); }
  catch(e){ $('mtMsg').style.color='var(--danger)'; $('mtMsg').textContent='⚠ '+e.message; }
};
if($('mtNoSig')) $('mtNoSig').onclick=async()=>{
  try{ await api('/integrations/meeting',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({clearSecret:true})});
    $('mtSecret').placeholder='секрет для HMAC - лише якщо твій сервіс уміє його слати';
    $('mtMsg').style.color='var(--brand)'; $('mtMsg').textContent='підпис вимкнено - працює лише токен в адресі'; await loadMeeting(); }
  catch(e){ $('mtMsg').style.color='var(--danger)'; $('mtMsg').textContent='⚠ '+e.message; }
};
$('ffHookCopy').onclick=()=>{ const v=$('ffHook').value; if(v){ navigator.clipboard.writeText(v); flashSaved(); } };
$('ffSave').onclick=async()=>{ try{ await api('/integrations/transcription',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey:$('ffKey').value,webhookSecret:$('ffSecret').value,autoRun:$('ffAuto').checked})}); $('ffKey').value=''; $('ffSecret').value=''; $('ffMsg').style.color='var(--brand)'; $('ffMsg').textContent='збережено ✓'; await loadFF(); }catch(e){ $('ffMsg').style.color='var(--danger)'; $('ffMsg').textContent='⚠ '+e.message; } };
$('ffNoSig').onclick=async()=>{ if(!confirm('Прибрати webhook-підпис? Вебхук прийматиметься лише за секретним токеном в URL - найнадійніше, якщо секрет не збігається з Fireflies.')) return; try{ await api('/integrations/transcription',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({clearSecret:true})}); $('ffMsg').style.color='var(--brand)'; $('ffMsg').textContent='підпис прибрано - вебхук тепер прийме ✓'; await loadFF(); }catch(e){ $('ffMsg').style.color='var(--danger)'; $('ffMsg').textContent='⚠ '+e.message; } };
if($('ffAuto')) $('ffAuto').onchange=(e)=>{ if(e.target.checked && !confirm(AUTORUN_WARN)) e.target.checked=false; };
$('ffTest').onclick=async()=>{ $('ffMsg').style.color='var(--muted)'; $('ffMsg').textContent='перевіряю…'; try{ const l=await api('/transcription/list'); $('ffMsg').style.color='var(--brand)'; $('ffMsg').textContent='ОК, зустрічей: '+l.length; }catch(e){ $('ffMsg').style.color='var(--danger)'; $('ffMsg').textContent='⚠ '+e.message; } };
$('ffImport').onclick=async()=>{
  const ov=document.createElement('div'); ov.className='modal'; ov.style.zIndex='60';
  ov.innerHTML='<div class="modal-card" style="max-width:560px;padding:20px"><b>Імпорт із Fireflies</b><div id="ffList" class="out"><div class="empty"><span class="spin"></span> завантаження…</div></div><div class="btnrow"><button class="ghost" id="ffClose">Закрити</button></div></div>';
  document.body.appendChild(ov); const close=()=>ov.remove(); ov.addEventListener('click',e=>{if(e.target===ov)close();}); ov.querySelector('#ffClose').onclick=close;
  try{ const l=await api('/transcription/list'); const el=ov.querySelector('#ffList');
    if(!l.length){ el.innerHTML='<div class="empty">Немає зустрічей (або ще обробляються).</div>'; return; }
    el.innerHTML='';
    l.forEach(t=>{ const d=document.createElement('div'); d.className='card'; d.style.cursor='pointer'; const dt=t.date?new Date(+t.date).toISOString().slice(0,10):''; d.innerHTML='<b>'+esc(t.title||'Без назви')+'</b> <small style="color:var(--muted)"> '+dt+'</small>';
      d.onclick=async()=>{ el.innerHTML='<div class="empty"><span class="spin"></span> імпорт…</div>'; try{ const r=await api('/transcription/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:t.id})}); runId=r.runId; localStorage.setItem('kg_run',runId); $('transcript').value=''; close(); updRunLabel(); go('create'); setLayout('studio'); await refresh(); flash('Імпортовано: '+(r.title||'')+'. Тепер «Згенерувати пости».'); }catch(e){ el.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; } };
      el.appendChild(d); });
  }catch(e){ ov.querySelector('#ffList').innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; }
};

// ---------- Акаунт ----------
async function loadAccount(){
  try{ const a=await api('/account'); const mb=(a.media.bytes/1048576).toFixed(1);
    $('accInfo').innerHTML='Email: <b>'+esc(a.email||'')+'</b>'+(a.emailVerified?' ✓':' (не підтверджено)')+' · Медіа: '+a.media.count+' файлів ('+mb+' МБ)'+(a.hasPassword?'':' · вхід лише через Google');
    if(a.admin && $('admKeysPanel')){ $('admKeysPanel').style.display=''; loadAdminKeys(); loadAdminSpend(); loadAdminHealth(); loadAdminAlerts(); }
  }catch(e){ $('accInfo').textContent='-'; }
}

// ---------- 🔔 Сповіщення про збої (адмін) ----------
// Куди йдуть сповіщення, що зараз відкрите і кнопки: тест, звіт, тиша. Самі правила - на сервері (alerts-plan.ts).
async function loadAdminAlerts(){
  const box=$('admAlerts'); if(!box) return;
  // панель перемальовують і відкриття Налаштувань, і кнопки; відповідь старішого запиту, що прийшла пізніше,
  // не має затирати новішу (і вже набране в полях)
  const seq=loadAdminAlerts._n=(loadAdminAlerts._n||0)+1;
  try{
    const r=await api('/admin/alerts'); if(seq!==loadAdminAlerts._n) return; const st=r.settings||{}; const ch=r.channels||{};
    const muted=st.muteUntil && new Date(st.muteUntil)>new Date();
    const tgLine=ch.tg&&ch.tg.chats
      ? '✓ Telegram: @'+esc(ch.tg.bot||'бот')+' пише тобі в приват'+(ch.tg.chats>1?' ('+ch.tg.chats+' чати)':'')
      : '⚠ Telegram: твій Telegram не привʼязано до твого кабінету - Налаштування → Канали → «Підключити наш бот» і Start. Поки що - лише пошта.';
    const mailLine=(ch.email&&ch.email.ok)?'✓ Пошта: '+esc((ch.email.to||[]).join(', ')||'-'):'⚠ Пошта: RESEND_API_KEY не заданий - листи не підуть';
    const fo=r.failover||{};
    let h='<div class="hint" style="line-height:1.7;margin-bottom:8px">'+tgLine+'<br>'+mailLine
      +(r.buddy&&r.buddy.url?'<br>👀 Стежу за сусіднім сервером: <code>'+esc(r.buddy.url)+'</code>'+(r.buddy.fails?' - <b style="color:var(--danger)">'+r.buddy.fails+' невдач поспіль</b>':' - відповідає'):'')
      +'<br>🛟 Запасний маршрут AI: '+(fo.on?(fo.via?'увімкнено - якщо в провайдера закінчаться кошти, виклики підуть через '+esc(fo.via):'увімкнено, але запасного провайдера нема (потрібні ключі OpenAI і OpenRouter)'):'вимкнено')
      +(muted?'<br>🔕 <b>Тиша до '+esc(new Date(st.muteUntil).toLocaleString('uk-UA',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+'</b> - сповіщення чекають, потім прийдуть':'')+'</div>';
    const cb=(id,on,label,tip)=>'<label style="display:inline-flex;gap:6px;align-items:center;margin:0 14px 6px 0" title="'+esc(tip||'')+'"><input type="checkbox" id="'+id+'"'+(on?' checked':'')+'>'+label+'</label>';
    h+='<div>'+cb('alTg',st.tg!==false,'Telegram')+cb('alMail',st.email!==false,'Пошта','Критичне, «вирішено» і все, що не дійшло в Telegram')+cb('alMailAll',!!st.emailAll,'пошта і на попередження')
      +cb('alDigest',st.digest!==false,'Звіт раз на добу о')+'<input class="txt" id="alHour" style="width:52px;padding:4px 6px" value="'+esc(String(st.digestHour??9))+'">:00 '
      +cb('alFo',st.failover!==false,'🛟 Запасний маршрут AI','OpenRouter без коштів → OpenAI напряму і навпаки; тобі - сповіщення')+'</div>';
    h+='<div style="display:flex;gap:10px;flex-wrap:wrap;margin:6px 0">'
      +'<label class="hint">Пошта для сповіщень <input class="txt" id="alEmails" style="width:260px;padding:4px 6px" value="'+esc((st.emails&&st.emails.length?st.emails:(ch.email&&ch.email.to)||[]).join(', '))+'"></label>'
      +'<label class="hint">Попередити, коли на OpenRouter менше $ <input class="txt" id="alOrLow" style="width:64px;padding:4px 6px" value="'+esc(String(st.orLow??2))+'"></label></div>';
    h+='<div class="btnrow" style="margin:4px 0 10px"><button class="primary" id="alSave">💾 Зберегти</button><button class="ghost" id="alTest">📨 Надіслати тест</button><button class="ghost" id="alDigestNow">🗒 Звіт зараз</button><button class="ghost" id="alProbe">🔄 Перевірити зараз</button>'
      +(muted?'<button class="ghost" id="alUnmute">🔔 Зняти тишу</button>':'<button class="ghost" id="alMute">🔕 Тиша 8 год</button>')+'</div>';
    const open=r.open||[];
    if(open.length){
      h+='<div style="font-size:12.5px">'+open.map(a=>'<div class="alRow" data-id="'+esc(String(a.id))+'" style="padding:6px 0;border-top:1px solid var(--line2)"><div style="display:flex;gap:8px;align-items:center">'
        +'<span>'+(a.severity==='critical'?'🔴':'🟠')+'</span><b style="flex:1">'+esc(a.title)+'</b><span style="color:var(--faint)">×'+a.count+' · з '+esc(new Date(a.first_at).toLocaleString('uk-UA',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+(a.notified_at?'':' · ще не надіслано')+'</span>'
        +'<button class="ghost alOk" style="padding:2px 8px">✓ Вирішено</button></div>'
        +(a.hint?'<div class="hint" style="margin:3px 0 0 24px">'+esc(a.hint)+'</div>':'')+'</div>').join('')+'</div>';
    } else h+='<div class="hint">Зараз нічого відкритого - усе гаразд.</div>';
    box.innerHTML=h; box.dataset.v=String(seq);
    const body=()=>({tg:$('alTg').checked,email:$('alMail').checked,emailAll:$('alMailAll').checked,digest:$('alDigest').checked,digestHour:$('alHour').value.trim(),failover:$('alFo').checked,emails:$('alEmails').value,orLow:$('alOrLow').value.trim()});
    const put=async(b)=>api('/admin/alerts',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
    $('alSave').onclick=async()=>{ try{ await put(body()); flashSaved(); loadAdminAlerts(); }catch(e){ alert('⚠ '+e.message); } };
    $('alTest').onclick=async()=>{ const b=$('alTest'); b.disabled=true; try{ await put(body()); const t=await api('/admin/alerts/test',{method:'POST'});
      flash('Тест: '+(t.tg?'Telegram ✓':'Telegram ✗')+' · '+(t.email?'пошта ✓ ('+(t.to||[]).join(', ')+')':'пошта ✗')+(t.err?' - '+t.err:'')); }catch(e){ alert('⚠ '+e.message); } b.disabled=false; };
    $('alDigestNow').onclick=async()=>{ try{ const t=await api('/admin/alerts/digest',{method:'POST'}); flash(t.text?(t.sent?'Звіт надіслано':'Звіт зібрано, але не надіслано'):'За добу нема про що звітувати - тиша'); }catch(e){ alert('⚠ '+e.message); } };
    $('alProbe').onclick=async()=>{ const b=$('alProbe'); b.disabled=true; try{ await api('/admin/alerts/probe',{method:'POST'}); flash('Перевірено'); loadAdminAlerts(); }catch(e){ alert('⚠ '+e.message); b.disabled=false; } };
    if($('alMute')) $('alMute').onclick=async()=>{ try{ await put({muteHours:8}); loadAdminAlerts(); }catch(e){ alert('⚠ '+e.message); } };
    if($('alUnmute')) $('alUnmute').onclick=async()=>{ try{ await put({muteHours:0}); loadAdminAlerts(); }catch(e){ alert('⚠ '+e.message); } };
    box.querySelectorAll('.alRow').forEach(row=>{ row.querySelector('.alOk').onclick=async()=>{ try{ const x=await api('/admin/alerts/'+row.getAttribute('data-id')+'/resolve',{method:'POST'});
      if(x&&x.snoozed) flash('Притишено на добу: це автоматична перевірка - вона сама закриє проблему, коли все мине'); loadAdminAlerts(); }catch(e){ alert('⚠ '+e.message); } }; });
  }catch(e){ if(seq===loadAdminAlerts._n) box.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; }
}

// ---------- Стан сервісу (адмін) ----------
// Моніторингу не було зовсім: про сплеск помилок дізнавались від користувача. Тут - зріз за добу
// з того, що вже лежить у БД (app_log, llm_usage, job) плюс останні бекапи, якщо тека змонтована.
async function loadAdminHealth(){
  const box=$('admHealth'); if(!box) return;
  try{
    const h=await api('/admin/health');
    const errs=(h.errors||[]).slice(0,8);
    let out='<div class="grid2" style="gap:10px;margin-bottom:8px">'
      +'<div class="card"><b style="font-size:20px;color:'+((h.errorCount||0)>0?'var(--danger)':'var(--brand)')+'">'+(h.errorCount||0)+'</b><div class="hint">помилок за добу'+((h.warnCount||0)?' · '+h.warnCount+' попереджень':'')+'</div></div>'
      +'<div class="card"><b style="font-size:20px">$'+Number(h.spendToday||0).toFixed(2)+'</b><div class="hint">витрачено на AI сьогодні, усі кабінети</div></div>'
      +'<div class="card"><b style="font-size:20px;color:'+((h.lostJobs||0)?'var(--amber)':'inherit')+'">'+(h.runningJobs||0)+' / '+(h.lostJobs||0)+'</b><div class="hint">джоб зараз біжить / втрачено при рестарті за добу</div></div>'
      +'<div class="card"><b style="font-size:14px">'+(h.lastBackup?esc(h.lastBackup):'не видно')+'</b><div class="hint">останній бекап'+(h.lastBackup?'':' - тека не змонтована або ще жодного')+'</div></div></div>';
    if(errs.length) out+='<div style="font-size:12.5px">'+errs.map(e=>'<div style="display:flex;gap:8px;padding:3px 0;border-top:1px solid var(--line2)"><span style="color:'+(e.level==='error'?'var(--danger)':'var(--amber)')+';min-width:44px">'+esc(e.level)+'</span><span style="min-width:90px;color:var(--muted)">'+esc(e.scope)+'</span><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(e.message)+'">'+esc(e.message)+'</span><span style="color:var(--faint)">×'+e.n+'</span></div>').join('')+'</div>';
    else out+='<div class="hint">За добу - жодної помилки в журналі.</div>';
    out+=spaceHealthLine(h.space);
    out+=seoHealthLine(h.seo);
    out+='<div class="hint" style="margin-top:8px">Прод і бета стежать один за одним (див. «🔔 Сповіщення про збої»). Якщо ляже весь сервер разом - сказати буде нікому: для цього зовнішня перевірка (UptimeRobot / Better Stack на <code>/health</code>), одна дія в їхньому кабінеті.</div>';
    box.innerHTML=out;
  }catch(e){ box.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; }
}
// 💾 Місце: тека бекапів і диск (ті самі пороги, що й у сповіщеннях: тека понад 8 ГБ, вільно менше 15 ГБ).
// 19.11 тека бекапів виросла до 21 ГБ непомітно - тепер видно тут і приходить сповіщенням.
function fmtGb(b){ const g=Math.max(0,Number(b)||0)/1073741824; if(g>0&&g<0.05) return '<0,1 ГБ'; return (g>=100?String(Math.round(g)):String(Math.round(g*10)/10).replace('.',','))+' ГБ'; }
function spaceHealthLine(sp){
  if(!sp||(!sp.backups&&!sp.disk)) return '';
  const parts=[];
  if(sp.backups){
    const b=sp.backups, over=b.bytes>b.limit;
    const top=(b.groups||[]).slice(0,3).map(g=>esc(g.group)+' '+g.files+' шт. '+fmtGb(g.bytes)).join(', ');
    parts.push('<span'+(over?' style="color:var(--amber)"':'')+'>тека бекапів '+fmtGb(b.bytes)+' (межа '+fmtGb(b.limit)+')'+(top?': '+top:'')+'</span>');
  }
  if(sp.disk){
    const d=sp.disk, low=d.free<d.min;
    parts.push('<span'+(low?' style="color:var(--amber)"':'')+'>на диску вільно '+fmtGb(d.free)+' із '+fmtGb(d.total)+(low?' (менше '+fmtGb(d.min)+')':'')+'</span>');
  }
  return '<div class="hint" style="margin-top:8px"><b>💾 Місце.</b> '+parts.join(' · ')+'. Медіа беті - 3 останні архіви, медіа проду й бази - 15 днів.</div>';
}
// 🔎 Пошуковики (seo.ts): дати сторінок у sitemap і чи прийняв IndexNow. Google - окремо, у Search Console.
function seoHealthLine(seo){
  if(!seo) return '';
  const pages=seo.pages||[]; const last=pages.map(p=>p.lastmod).sort().pop();
  let t='<b>🔎 Пошуковики.</b> Карта сайту: '+pages.length+' стор.'+(last?' (зміни від '+esc(fmtDay(last))+')':'')+'. ';
  if(!seo.indexNow) t+='IndexNow тут вимкнено: цей сервіс закритий для пошуковиків (бета).';
  else{
    const p=seo.ping;
    if(!p) t+='IndexNow: ще не надсилали.';
    else if(p.status===200||p.status===202) t+='IndexNow ✓ '+esc(new Date(p.at).toLocaleString('uk-UA',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+': повідомлено '+(p.urls||[]).length+' стор. (Bing, Seznam, Yandex…)';
    else t+='<span style="color:var(--amber)">IndexNow не прийняв ('+(p.status||'немає відповіді')+(p.error?': '+esc(String(p.error).slice(0,80)):'')+') - повторимо сам.</span>';
    if(pages.some(x=>!x.notified)) t+=' Чекає: '+pages.filter(x=>!x.notified).map(x=>esc(x.path)).join(', ')+'.';
  }
  return '<div class="hint" style="margin-top:8px">'+t+' Google бере сторінки з Search Console (домен rozum.one підтверджено).</div>';
}
// ---------- Витрати по кабінетах (адмін) ----------
// Стеля на кабінет живе на `workspace`, а не в settings_block: інакше кожен підняв би її собі сам.
async function loadAdminSpend(){
  const box=$('admSpend'); if(!box) return;
  try{
    const r=await api('/admin/spend'); const d=r.defaults||{};
    let h='<div class="hint" style="margin-bottom:8px">Дефолт із .env: день <b>$'+Number(d.day).toFixed(2)+'</b> · місяць <b>$'+Number(d.month).toFixed(2)+'</b> · до '+d.callsPerMin+' викликів/хв. Порожнє поле = дефолт, 0 = без обмеження.</div>';
    // 🤖 Стан сайдкара підписки. Показуємо ЗАВЖДИ, бо «чому мої генерації раптом платні» без цього
    // рядка діагностується лише в логах: фолбек на API навмисно тихий для користувача.
    const c=r.cli||{};
    h+='<div id="admCli" class="hint" style="margin-bottom:10px;padding:8px 10px;border:1px solid var(--line);border-radius:8px">🤖 <b>Claude через підписку (CLI)</b>: '
      +(c.up?'<span style="color:var(--ok,#2e7d32)">сайдкар живий</span>'+(c.tokenSet?'':' <b style="color:#c62828">але токен не заданий</b>')+(c.queued?' · у черзі '+c.queued:'')
           :'<span style="color:var(--faint)">не підключений</span> <span style="color:var(--faint)">('+esc(c.error||'сервісу немає на цьому інстансі')+')</span>')
      +(c.cooldown?'<br>⏸ '+esc(c.cooldown):'')
      +'<br><span style="color:var(--faint)">Дозвіл дається кабінету поштучно: токен підписки належить людині, а квота спільна. Вимкнено - кабінет працює через API, як і раніше.</span></div>';
    h+='<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><tr style="color:var(--muted);text-align:left"><th style="padding:4px 6px">Кабінет</th><th style="padding:4px 6px">Сьогодні</th><th style="padding:4px 6px">Місяць</th><th style="padding:4px 6px">Стеля день</th><th style="padding:4px 6px">Стеля місяць</th><th style="padding:4px 6px" title="Claude через підписку замість оплати токенів API">🤖 CLI</th><th></th></tr>';
    for(const w of (r.workspaces||[])){
      h+='<tr data-ws="'+esc(w.id)+'" style="border-top:1px solid var(--line)"><td style="padding:5px 6px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(w.id)+'">'+esc(w.emails||'(без користувача)')+'</td>'
        +'<td style="padding:5px 6px;font-variant-numeric:tabular-nums">$'+Number(w.day||0).toFixed(3)+' <span style="color:var(--faint)">('+(w.calls||0)+')</span></td>'
        +'<td style="padding:5px 6px;font-variant-numeric:tabular-nums">$'+Number(w.month||0).toFixed(2)+'</td>'
        +'<td style="padding:5px 6px"><input class="txt sDay" style="width:80px;padding:4px 6px" value="'+(w.spend_cap_day!=null?esc(String(w.spend_cap_day)):'')+'" placeholder="'+Number(d.day).toFixed(0)+'"></td>'
        +'<td style="padding:5px 6px"><input class="txt sMon" style="width:80px;padding:4px 6px" value="'+(w.spend_cap_month!=null?esc(String(w.spend_cap_month)):'')+'" placeholder="'+Number(d.month).toFixed(0)+'"></td>'
        +'<td style="padding:5px 6px;text-align:center"><input type="checkbox" class="sCli"'+(w.cli_enabled?' checked':'')+'></td>'
        +'<td style="padding:5px 6px"><button class="ghost sSave" style="padding:4px 10px">Зберегти</button></td></tr>';
    }
    box.innerHTML=h+'</table></div>';
    box.querySelectorAll('tr[data-ws]').forEach(tr=>{ tr.querySelector('.sSave').onclick=async()=>{
      const ws=tr.getAttribute('data-ws');
      try{
        await api('/admin/spend/'+ws,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({day:tr.querySelector('.sDay').value.trim(),month:tr.querySelector('.sMon').value.trim()})});
        await api('/admin/cli/'+ws,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled:tr.querySelector('.sCli').checked})});
        flashSaved(); loadAdminSpend();
      }
      catch(e){ alert('⚠ '+e.message); } }; });
  }catch(e){ box.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; }
}
// ---------- Ключі провайдерів (адмін) ----------
// Значення сюди НЕ приходить - лише «стоїть/не стоїть», джерело і хвіст із 4 символів.
// Тому поле завжди порожнє: воно для ВВЕДЕННЯ нового ключа, а не для редагування наявного.
const KEYGRP={text:'📝 Тексти',image:'🖼 Зображення',video:'🎬 Відео та озвучка',bot:'🤖 Telegram-бот',social:'🌐 Застосунки мереж (TikTok, LinkedIn)',other:'Інше'};
async function loadAdminKeys(){
  const box=$('admKeys'); if(!box) return;
  box.innerHTML='<div class="empty">…</div>';
  try{
    const r=await api('/admin/keys');
    const groups={};
    for(const k of r.keys){ (groups[k.group]=groups[k.group]||[]).push(k); }
    let h='';
    if(r.kie.ready) h+='<div class="hint" style="margin-bottom:10px">kie.ai: ключ працює'+(r.kie.credits!=null?' · баланс <b>'+r.kie.credits+'</b> кредитів (≈ $'+(r.kie.credits*0.005).toFixed(2)+')':'')+'</div>';
    for(const g of Object.keys(KEYGRP)){
      const list=groups[g]; if(!list||!list.length) continue;
      h+='<div style="font-weight:700;font-size:13px;margin:12px 0 6px">'+KEYGRP[g]+'</div>';
      for(const k of list){
        const badge = k.source==='admin' ? '<span style="color:var(--brand)">✓ з адмінки ····'+esc(k.tail)+'</span>'
          : k.source==='env' ? '<span style="color:var(--muted)">✓ з .env ····'+esc(k.tail)+'</span>'
          : '<span style="color:var(--amber)">не заданий</span>';
        h+='<div class="card" style="margin-bottom:8px" data-key="'+esc(k.name)+'">'
          +'<div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline;flex-wrap:wrap">'
          +'<b>'+esc(k.label)+'</b> '+badge+'</div>'
          +'<div class="hint" style="margin:4px 0 8px">'+esc(k.hint)+' <code>'+esc(k.name)+'</code></div>'
          +'<div class="btnrow"><input class="txt" type="password" placeholder="вставити новий ключ" autocomplete="off" style="flex:1;min-width:180px">'
          +'<button class="primary kSave">Зберегти</button>'
          +(k.source==='admin'?'<button class="ghost kDel">Прибрати</button>':'')
          +'<span class="kMsg" style="font-size:12px;color:var(--muted)"></span></div></div>';
      }
    }
    box.innerHTML=h||'<div class="empty">Немає керованих ключів.</div>';
    box.querySelectorAll('.card').forEach(c=>{
      const name=c.getAttribute('data-key'), inp=c.querySelector('input'), msg=c.querySelector('.kMsg');
      c.querySelector('.kSave').onclick=async()=>{
        const v=inp.value.trim(); if(!v){ msg.style.color='var(--danger)'; msg.textContent='порожньо'; return; }
        msg.style.color='var(--muted)'; msg.textContent='…';
        const put=(force)=>api('/admin/keys/'+name,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(force?{value:v,force:true}:{value:v})});
        try{ let r;
          try{ r=await put(false); }
          catch(e){ // бот працює на іншому сервісі: забирати - лише свідомо
            if(!(e.status===409&&e.body&&e.body.foreign)) throw e;
            if(!confirm(e.message)){ msg.style.color='var(--muted)'; msg.textContent='не змінено'; return; }
            r=await put(true); }
          inp.value=''; if(r&&r.bot) flash('✅ Спільний бот тепер @'+r.bot+(r.dm===false?' · повідомлень тут він поки не приймає (див. Канали → Telegram)':''));
          loadAdminKeys(); if(r&&r.bot) loadTelegram(); }
        catch(e){ msg.style.color='var(--danger)'; msg.textContent='⚠ '+e.message; }
      };
      const del=c.querySelector('.kDel');
      if(del) del.onclick=async()=>{ if(!confirm('Прибрати ключ з адмінки? Повернеться значення з .env, якщо воно там є.')) return;
        try{ const r=await api('/admin/keys/'+name,{method:'DELETE'}); if(r&&r.bot) flash('Спільний бот знову @'+r.bot); loadAdminKeys(); }catch(e){ alert('⚠ '+e.message); } };
    });
  }catch(e){ box.innerHTML='<div class="empty">⚠ '+esc(e.message)+'</div>'; }
}
$('accPwSave').onclick=async()=>{ const m=$('accPwMsg'); m.style.color='var(--muted)'; m.textContent='…'; try{ await api('/account/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword:$('accCurPw').value,newPassword:$('accNewPw').value})}); $('accCurPw').value=''; $('accNewPw').value=''; m.style.color='var(--brand)'; m.textContent='пароль змінено ✓'; }catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } };
$('accEmailSave').onclick=async()=>{ const m=$('accEmailMsg'); m.style.color='var(--muted)'; m.textContent='…'; try{ await api('/account/email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:$('accNewEmail').value,password:$('accEmailPw').value})}); $('accEmailPw').value=''; $('accNewEmail').value=''; m.style.color='var(--brand)'; m.textContent='Лист надіслано на нову адресу. Пошта зміниться, щойно відкриєш посилання з нього.'; }catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; } };
$('accExport').onclick=()=>{ window.location.href='/api/account/export'; };
$('accDelete').onclick=async()=>{ const own=brandsGoingWithAccount(), cur=Wss.find(w=>w.id===WsActive);
  const inBrand=!!(cur&&WsHome&&cur.id!==WsHome&&cur.role==='owner');
  const email=prompt('Видалення АКАУНТА'+(own.length>1?' разом з усіма брендами: '+own.map(w=>'«'+w.title+'»').join(', '):'')+'.\n\n'
    +(inBrand?'Хочеш прибрати лише бренд «'+cur.title+'»? Скасуй і натисни «🗑 Видалити бренд».\n\n':'')
    +'Тебе вилогінить на всіх пристроях, а через 14 днів усе зітреться остаточно (увійди, щоб скасувати).\n\nВведи свій email для підтвердження:'); if(!email) return; try{ const r=await api('/account/delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmEmail:email})}); alert(r.message||'Акаунт заплановано до видалення.'); location.href='/login'; }catch(e){ alert('⚠ '+e.message); } };
$('accReset').onclick=async()=>{ const c=prompt('Це СОТРЕ весь контент: бренд, стратегію, рубрики, джерела, пости, календар, медіа - і поверне онбординг. Канали лишаться підключені.\n\nВведи RESET для підтвердження:'); if(!c) return; try{ const r=await api('/account/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:c})}); alert(r.message||'Готово.'); location.href='/app'; }catch(e){ alert('⚠ '+e.message); } };

// ---------- Стратегія ----------
let STRAT = { data:{}, status:"none" };
const WEEK=[['mon','Пн'],['tue','Вт'],['wed','Ср'],['thu','Чт'],['fri','Пт'],['sat','Сб'],['sun','Нд']];
function renderStrategy(){
  const d=STRAT.data||{}, st=STRAT.status;
  $('stratStatus').textContent = st==='applied'?'застосовано':(st==='draft'?'чернетка':'нема');
  const o=$('stratView'); if(!o) return;
  if(!d || !Object.keys(d).length){ o.innerHTML='<div class="empty">Натисни «Згенерувати».</div>'; return; }
  const rubs=(d.rubrics||[]).map(r=>esc(r.emoji||'')+' '+esc(r.name||'')+' '+esc(Number(r.share)||0)+'%').join(' · ');
  const themes=(d.monthly_themes||[]).map(t=>esc(typeof t==='string'?t:((t&&t.themes)||[]).join(', '))).filter(Boolean).join(' · ');
  const sel=new Set((d.best_days||[]).map(x=>String(x).toLowerCase().slice(0,3)));
  const times=(Array.isArray(d.times)&&d.times.length?d.times:['11:00']).join(', ');
  o.innerHTML='<div class="card"><b>Рубрики:</b> '+(rubs||'-')+'</div>'
    +'<div class="card"><b>🗓️ Розклад постингу</b><div class="hint" style="margin:6px 0">Дні й час підібрані під нішу та канал. Скоригуй - планувальник бере саме це.</div>'
      +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">'+WEEK.map(w=>'<label class="rchip"><input type="checkbox" class="stDay" value="'+w[0]+'"'+(sel.has(w[0])?' checked':'')+'> '+w[1]+'</label>').join('')+'</div>'
      +'<label style="font-size:12px;color:var(--muted)">Час (HH:MM, через кому = кілька на день): <input id="stTimes" class="txt" value="'+esc(times)+'" style="width:170px;display:inline-block;padding:7px 9px"></label>'
      +'<div class="btnrow"><button class="primary" id="saveSched">Зберегти розклад</button><span id="schedMsg" style="font-size:12px;color:var(--muted)"></span></div>'
      +(d.schedule_rationale?'<div class="hint" style="margin-top:8px">💡 '+esc(d.schedule_rationale)+'</div>':'')+'</div>'
    +'<div class="card"><b>Частота:</b> '+esc((d.frequency&&d.frequency.posts_per_week)||'?')+' пост/тиж · <b>Канали:</b> '+esc((d.channels||[]).join(', ')||'-')+'</div>'
    +(themes?'<div class="card"><b>Теми:</b> '+themes+'</div>':'');
  o.querySelectorAll('.stDay').forEach(cb=>{ const l=cb.closest('.rchip'); l.classList.toggle('on',cb.checked); cb.addEventListener('change',()=>l.classList.toggle('on',cb.checked)); });
  const sb=$('saveSched'); if(sb) sb.onclick=saveSchedule;
}
async function saveSchedule(){
  const days=[...document.querySelectorAll('.stDay:checked')].map(c=>c.value);
  const times=(($('stTimes')||{}).value||'').split(',').map(s=>s.trim()).filter(s=>/^\d{1,2}:\d{2}$/.test(s));
  STRAT.data=STRAT.data||{}; STRAT.data.best_days=days; STRAT.data.times=times;
  const m=$('schedMsg'); if(m){m.style.color='var(--muted)'; m.textContent='зберігаю…';}
  try{ await api('/strategy',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:STRAT.data})}); if(m){m.style.color='var(--brand)'; m.textContent='збережено ✓';} }
  catch(e){ if(m){m.style.color='var(--danger)'; m.textContent='⚠ '+e.message;} }
}
async function loadStrategy(){ try{ STRAT=await api('/strategy'); }catch(e){ STRAT={data:{},status:'none'}; } renderStrategy(); }
$('genStrat').onclick=async()=>{ const m=$('stratMsg'); m.style.color='var(--muted)'; m.textContent='генерую…'; aiBusy('🧠 Генерую стратегію бренду…'); try{ const r=await api('/strategy/generate',{method:'POST'}); STRAT={data:r.data,status:r.status||'applied'}; renderStrategy(); await loadRubrics(); await loadSettings(); m.style.color='var(--brand)'; m.textContent='готово - рубрики застосовано ✓'; }catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; }finally{ aiDone(); } };
// ---------- Контент-план по каналах (v2) ----------
function renderChannelPlan(rows){ const o=$('cpView'); if(!o) return; if(!rows||!rows.length){ o.innerHTML='<div class="empty">Порожньо.</div>'; return; }
  o.innerHTML='<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">'
    +'<thead><tr style="text-align:left;color:var(--muted)"><th style="padding:6px 8px">День</th><th>Пілер</th><th>H-H-H</th><th>Воронка</th><th>Формат</th><th>Гачок</th><th>CTA</th><th>KPI</th></tr></thead><tbody>'
    +rows.map(r=>'<tr style="border-top:1px solid var(--line)"><td style="padding:6px 8px">'+esc(String(r.day??''))+'</td><td>'+esc(r.pillar||'')+'</td><td>'+esc(r.hhh||'')+'</td><td>'+esc(r.funnel||'')+'</td><td>'+esc(r.format||'')+'</td><td><b>'+esc(r.hook||'')+'</b><div style="color:var(--muted)">'+esc(r.message||'')+'</div></td><td>'+esc(r.cta||'')+'</td><td>'+esc(r.kpi||'')+'</td></tr>').join('')
    +'</tbody></table></div>';
}
async function loadChannelPlan(){ const ch=($('cpChannel')||{}).value||'telegram'; try{ const r=await api('/channel-plan/'+ch); renderChannelPlan(r.rows); }catch(e){ renderChannelPlan([]); } }
if($('cpChannel')) $('cpChannel').onchange=loadChannelPlan;
if($('cpGen')) $('cpGen').onclick=async()=>{ const m=$('cpMsg'); const ch=$('cpChannel').value; m.style.color='var(--muted)'; m.textContent='будую план для '+(CP_LABEL[ch]||ch)+'…'; aiBusy('📅 Будую контент-план для '+(CP_LABEL[ch]||ch)+'…');
  try{ const r=await api('/channel-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({channel:ch,horizon:+$('cpHorizon').value||30,posts_per_week:+$('cpPpw').value||4})}); renderChannelPlan(r.rows); m.style.color='var(--brand)'; m.textContent='готово ✓ ('+(r.rows||[]).length+' пунктів)'; }
  catch(e){ m.style.color='var(--danger)'; m.textContent='⚠ '+e.message; }finally{ aiDone(); } };

// ---------- Рубрики ----------
const RUB_COLORS = ['var(--brand)','var(--tg)','var(--amber)','var(--ig)','var(--fb)','var(--brand2)','var(--danger)'];
function rubSum(){ return Rubrics.reduce((a,r)=>a+(+r.share||0),0); }
function renderRubBar(){ const s=rubSum(); const el=$('rubSum'); el.textContent='сума: '+s+'%'+(s===100?' ✓':' (бажано 100%)'); el.style.color=s===100?'var(--brand)':'var(--amber)'; $('rubBar').innerHTML=Rubrics.map((r,i)=>'<div style="width:'+(+r.share||0)+'%;background:'+RUB_COLORS[i%RUB_COLORS.length]+'"></div>').join(''); }
function renderRubrics(){
  const list=$('rubList'); if(!list) return; renderRubBar(); list.innerHTML='';
  Rubrics.forEach((r,i)=>{ const c=document.createElement('div'); c.className='card'; c.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap';
    c.innerHTML='<input class="txt" style="width:46px;text-align:center" data-f="emoji" value="'+esc(r.emoji||'')+'"><input class="txt" style="flex:1;min-width:110px" data-f="name" value="'+esc(r.name||'')+'" placeholder="Назва"><input class="txt" style="flex:2;min-width:150px" data-f="description" value="'+esc(r.description||'')+'" placeholder="Опис тем"><input class="txt" type="number" min="0" max="100" style="width:62px" data-f="share" value="'+(+r.share||0)+'"><span style="color:var(--muted)">%</span><button class="ghost" data-rm="'+i+'" style="padding:8px 11px">✕</button>';
    c.querySelectorAll('[data-f]').forEach(inp=>inp.oninput=()=>{ Rubrics[i][inp.dataset.f]= inp.dataset.f==='share'?(+inp.value||0):inp.value; if(inp.dataset.f==='share') renderRubBar(); });
    c.querySelector('[data-rm]').onclick=()=>{ Rubrics.splice(i,1); renderRubrics(); };
    list.appendChild(c);
  });
}
async function loadRubrics(){ try{ Rubrics=await api('/rubrics')||[]; }catch(e){ Rubrics=[]; } renderRubrics(); renderIdeaRubrics(); }
$('addRubric').onclick=()=>{ Rubrics.push({name:'',emoji:'',description:'',share:0}); renderRubrics(); };
$('saveRubrics').onclick=async()=>{ try{ await api('/rubrics',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({rubrics:Rubrics})}); flashSaved(); flash('Рубрики збережено ✓'); }catch(e){ flash('Не вдалося зберегти рубрики: '+e.message); } };

// ---------- онбординг ----------
const OB_STEPS=[
  {title:'Звідки взяти твій голос?', desc:'Найшвидше - з твоїх постів: або з Instagram, або вставиш їх текстом на наступному кроці. Тисни «Далі», щоб пропустити.', key:'connect', type:'connect'},
  {title:'Про що ваш бренд і для кого?', desc:'Кілька речень про те, чим ти займаєшся і для кого. Ми використаємо це як контекст у кожному пості.', key:'marketing_context', ph:'Ніша + аудиторія: хто ви, для кого пишете, який результат даєте…', req:true},
  {title:'Ваш голос - встав 3-5 своїх постів', desc:'За ними AI виведе твій тон голосу, щоб тексти звучали як ти, а не як AI.', key:'voice_examples', ph:'Приклади постів, щоб AI вивів ваш стиль…'},
  {title:'Перше джерело (необовʼязково)', desc:'Встав транскрипт сесії або просто думку - і ми одразу покажемо готові пости.', key:'__transcript', ph:'Встав транскрипт/нотатку - зробимо перший контент…'},
];
let obIdx=0;
function showOnboarding(){ obIdx=0; $('onboarding').style.display='grid'; renderOb(); }
function renderOb(){
  const s=OB_STEPS[obIdx];
  $('obStep').textContent='Крок '+(obIdx+1)+' з '+OB_STEPS.length;
  $('obTitle').textContent=s.title; $('obDesc').textContent=s.desc;
  if(s.key==='voice_examples' && obVoiceImported) $('obDesc').textContent='✅ Голос уже виведено з твого Instagram. Можеш одразу «Далі» - або додай ще приклади постів.';
  $('obBar').style.width=((obIdx+1)/OB_STEPS.length*100)+'%';
  $('obBack').style.display=obIdx>0?'inline-flex':'none';
  $('obNext').textContent=obIdx===OB_STEPS.length-1?'Завершити ✨':'Далі →';
  $('obMsg').textContent='';
  const oc=$('obConnect');
  if(s.type==='connect'){
    $('obInput').style.display='none'; oc.style.display='block'; renderObConnect(oc);
  } else {
    $('obInput').style.display=''; oc.style.display='none';
    $('obInput').placeholder=s.ph||''; $('obInput').value=s._val||'';
  }
  const oe=$('obExtra'); if(oe){ if(s.key==='__transcript'){ oe.style.display='block'; oe.innerHTML='<button class="ghost" id="obTrBtn" style="font-size:13px">🎙 Підключити транскрибатор</button>'; const tb=$('obTrBtn'); if(tb) tb.onclick=openTranscriberModal; } else { oe.style.display='none'; oe.innerHTML=''; } }
}
$('obBack').onclick=()=>{ OB_STEPS[obIdx]._val=$('obInput').value; if(obIdx>0){obIdx--;renderOb();} };
$('obSkip').onclick=async()=>{ OB_STEPS[obIdx]._val=($('obInput').style.display!=='none'?$('obInput').value:''); await finishOnboarding(); };
$('obNext').onclick=async()=>{
  const s=OB_STEPS[obIdx]; const val=$('obInput').value.trim(); s._val=val;
  if(s.req && !val){ $('obMsg').textContent='Заповніть це поле'; return; }
  if(s.key==='marketing_context'){ await saveSetting('marketing_context',val); if($('mkt'))$('mkt').value=val; }
  else if(s.key==='voice_examples'){ await saveSetting('voice_examples',val); if($('voiceExamples'))$('voiceExamples').value=val; }
  if(obIdx<OB_STEPS.length-1){ obIdx++; renderOb(); return; }
  await finishOnboarding();
};
// завершити онбординг тим, що ВЖЕ маємо (включно з «Пропустити»): голос/бренд → run → генерація
async function finishOnboarding(){
  if($('obNext')) $('obNext').disabled=true;
  // одразу видимий стан «працюємо» на всю модалку, а не сірий рядок унизу, який виглядає як зависання
  const obCard=$('onboarding').querySelector('.modal-card');
  if(obCard) obCard.innerHTML='<div style="padding:44px;text-align:center">'
    +'<div style="font-size:40px;line-height:1;animation:obPulse 1.2s ease-in-out infinite">✨</div>'
    +'<h2 style="font-size:20px;font-weight:600;margin:14px 0 8px">Налаштовую твій кабінет</h2>'
    +'<div style="color:var(--muted);font-size:13.5px">Виводжу голос бренду і готую стратегію…</div>'
    +'<div style="margin-top:18px"><span class="spin"></span></div></div>';
  const valByKey=(k)=>{ const x=OB_STEPS.find(o=>o.key===k); return ((x&&x._val)||'').trim(); };
  try{ if(valByKey('voice_examples')){ try{ await api('/brand/derive-voice',{method:'POST'}); }catch(e){} }
       try{ await api('/strategy/generate',{method:'POST'}); }catch(e){}
       await saveSetting('onboarded','1');
       await loadSettings(); await loadStrategy(); await loadRubrics();
  }catch(e){}
  // run з транскрипту, інакше з Бази бренду (вона вже містить голос з IG, якщо підключав)
  const tr=valByKey('__transcript'); let rid=null;
  try{ const r=tr?await api('/sources',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transcript:tr})}):await api('/generate/from-brand',{method:'POST'}); rid=r.runId; }catch(e){}
  if(rid){ runId=rid; localStorage.setItem('kg_run',rid); updRunLabel(); await runOnbProgress(rid); }
  $('onboarding').style.display='none';
  go('create'); setLayout('studio'); try{ await refresh(); }catch(e){}
  flash(rid?'Готово - ось твої перші пости 🎉':'Готово! Додай джерело й натисни «Згенерувати пости».');
}
async function runOnbProgress(rid){
  const cnt=Number(($('ideaCount')||{}).value)||6;
  const card=$('onboarding').querySelector('.modal-card');
  if(card) card.innerHTML='<div style="padding:34px"><h2 style="font-size:21px;font-weight:600;margin:0 0 14px;text-align:center">Готуємо твій старт ✨</h2>'
    +'<div style="display:flex;flex-direction:column;gap:11px;font-size:14px;color:var(--ink2)">'
    +'<div>📝 Генеруємо перші <b>'+cnt+' постів</b> у твоєму голосі</div>'
    +'<div>🎨 Малюємо до них <b>зображення у стилі бренду</b></div>'
    +'<div>📷 Далі зможеш підключити <b>свій банк фото</b> й покращувати зображення для постів</div>'
    +'<div>🔗 У <b>Налаштуваннях</b> підключиш інші соцмережі (Telegram, Facebook, Threads)</div>'
    +'<div>📥 У <b>Джерелах</b> додаси інші джерела контенту (транскрипти, RSS, фото з Google Drive)</div>'
    +'</div><div style="text-align:center;margin-top:20px"><span class="spin"></span> <span style="color:var(--muted);font-size:13px">зачекай ~30-60 секунд…</span></div></div>';
  const minWait=new Promise(z=>setTimeout(z,3500)); // щоб встиг прочитати тези
  try{ await Promise.all([ runAiJob('/runs/'+rid+'/generate-lite',{count:cnt,images:true,provider:'gemini'}), minWait ]); }catch(e){ await minWait; }
}

// ---------- OAuth у поп-апі (кабінет не закривається) ----------
// Чому не підключилось - людською. Сервер шле лише код причини (src/oauthwhy.ts): до цього
// людина бачила «Не вдалося підключити Threads» без пояснення, хоча Threads назвав причину дослівно
// (тестер не був у списку Threads Testers) - і тиснула «Підключити» знову, бо зробити нічого не могла.
// Тексти ФІКСОВАНІ: з адреси беремо лише код, тож чужим посиланням сюди нічого не підсунеш.
function oauthFailText(net, why){
  const name=net==='threads'?'Threads':'Instagram/Facebook';
  if(why==='tester') return name+' не пустив цей акаунт: застосунок Holos ще проходить перевірку Meta, і поки підключатись можуть лише запрошені тестувальники.\n\n'
    +'Що зробити: попроси адміністратора Holos додати тебе в тестувальники, прийми запрошення '
    +(net==='threads'?'в Threads (Налаштування → Акаунт → Дозволи вебсайтів → Запрошення; англ. Settings → Account → Website permissions → Invites)':'(прийде сповіщення у Facebook або на developers.facebook.com)')
    +' і підключи ще раз.';
  // адресу цього сайту не додано в налаштуваннях застосунку Meta («URL Blocked»): лагодить адмін, а не людина -
  // раніше тут стояло «скасовано, натисни «Дозволити»», і людина шукала власну помилку (28.09, бета на новій адресі)
  if(why==='redirect') return (net==='threads'?'Threads не прийняв':'Meta не прийняла')+' адресу цього сайту ('+location.host+'): її ще не додано в налаштуваннях застосунку Holos у Meta. Натискати «Підключити» ще раз не допоможе - напиши адміністратору Holos.\n\n'
    +'Для адміністратора: developers.facebook.com → застосунок → '+(net==='threads'?'Use cases → Access the Threads API → Settings → Redirect Callback URLs':'Facebook Login for Business → Settings → Valid OAuth Redirect URIs')
    +' → додати '+location.origin+'/api/integrations/'+(net==='threads'?'threads':'meta')+'/callback';
  if(why==='denied') return 'Підключення скасовано у вікні '+name+'. Спробуй ще раз і натисни «Дозволити».';
  if(why==='session') return 'Підключення загубилось дорогою: вікно '+name+' відкрилось в іншому браузері чи вкладці, і повернення не впізнало твій кабінет. Спробуй ще раз у цьому ж браузері.';
  if(why==='retry') return 'Код підключення протух, поки вікно було відкрите. Просто спробуй ще раз.';
  return 'Не вдалося підключити '+name+'.\n\nСпробуй ще раз. Якщо повториться - напиши адміністратору Holos: причину записано в журнал сервісу.';
}
// 👥 що саме сталося після входу в Threads: новий акаунт, додатковий, оновлений доступ чи новий основний
function threadsOkText(acc,how){ const a=acc?'@'+acc:'Threads';
  return how==='added'?a+' додано до бренду ✓ Основний не змінився - цей акаунт обирай для поста в композері.'
    :how==='refreshed'?a+': доступ оновлено ✓'
    :how==='main'?a+' тепер основний акаунт Threads ✓ Попередній лишився в бренді, якщо з нього вже публікували - його можна прибрати в Каналах.'
    :a+' підключено ✓'; }
function connectPopup(url){ try{ const w=Math.min(620,screen.width||620), h=Math.min(740,screen.height||740); const x=Math.max(0,((screen.width||w)-w)/2), y=Math.max(0,((screen.height||h)-h)/2); const p=window.open(url,'oauth_connect','width='+w+',height='+h+',left='+x+',top='+y); if(!p) location.href=url; }catch(e){ location.href=url; } return false; }
window.addEventListener('message',(ev)=>{ if(ev.origin!==location.origin) return; const d=ev.data||{}; if(!d.oauth) return;
  if(d.meta!=null){ try{loadMeta();}catch(e){} try{loadChanStatus();}catch(e){} try{ document.dispatchEvent(new CustomEvent('kg-meta')); }catch(e){} const cs=(typeof OB_STEPS!=='undefined')&&OB_STEPS[obIdx];
    // збій пояснюємо ЗАВЖДИ, і в онбордингу теж: раніше там крок просто перемальовувався мовчки
    if(d.meta==='error') alert(oauthFailText('meta',d.why));
    if($('onboarding')&&$('onboarding').style.display!=='none'&&cs&&cs.type==='connect'){ obVoiceImported=false; renderOb(); } else if(d.meta!=='error') flash(d.meta==='ok'?'Instagram/Facebook підключено ✓':'Немає FB-Сторінки під цим акаунтом (потрібна Сторінка, де ти адмін).'); }
  if(d.threads!=null){ try{loadThreads();}catch(e){} try{loadChanStatus();}catch(e){} if(d.threads==='ok') flash(threadsOkText(d.acc,d.how)); else alert(oauthFailText('threads',d.why)); }
  if(d.linkedin!=null){ try{loadLinkedin();}catch(e){} try{loadChanStatus();}catch(e){} flash(d.linkedin==='ok'?'LinkedIn підключено ✓':'Не вдалося підключити LinkedIn.'); }
  if(d.youtube!=null){ try{loadYoutube();}catch(e){} try{loadChanStatus();}catch(e){}
    if(d.youtube==='ok') flash('YouTube підключено ✓'); else if(d.why==='nochannel') alert('У цього акаунта Google ще нема каналу YouTube.\n\nСтвори канал на youtube.com (аватар → «Створити канал») і натисни «Підключити YouTube» ще раз - або обери в Google інший акаунт, де канал уже є.'); else flash('Не вдалося підключити YouTube.'); }
  if(d.tiktok!=null){ try{loadTiktok();}catch(e){} try{loadChanStatus();}catch(e){} flash(d.tiktok==='ok'?'TikTok підключено ✓':'Не вдалося підключити TikTok.'); }
  if(d.gdrive!=null){ try{loadGdrive();}catch(e){} flash(d.gdrive==='ok'?'Google Drive підключено ✓':'Не вдалося підключити Google Drive.'); }
});
async function renderObConnect(oc){
  oc.innerHTML='<div style="font-size:13px;color:var(--muted)">Перевіряю підключення…</div>';
  let st={}; try{ st=await api('/channels/status'); }catch(e){}
  if(!(st&&st.instagram)){
    // До схвалення App Review Meta OAuth проходить лише тестерам. Показувати стороннім
    // «Підключити Instagram» першою кнопкою = перший же дотик до сервісу закінчується помилкою.
    // Тож поки META_PUBLIC не задано, головна дія - текст, Instagram - друга і з чесною поміткою.
    const igBtn='<button class="btn'+(st.metaPublic?' primary':'')+'" style="display:inline-flex" onclick="return connectPopup(\'/api/integrations/meta/connect\')">📸 Підключити Instagram</button>';
    const igHint=st.metaPublic
      ? '<div style="font-size:12.5px;color:var(--muted);margin-top:8px">Відкриється в окремому вікні - кабінет не закриється. Після підключення автоматично виведемо твій голос.</div>'
      : '<div style="font-size:12.5px;color:var(--muted);margin-top:8px">Підключення Instagram зараз працює лише для запрошених тестерів - ми чекаємо на схвалення Meta. Голос так само добре виводиться з твоїх текстів.</div>';
    const txtBtn='<button class="btn'+(st.metaPublic?'':' primary')+'" id="obNoIg" style="display:inline-flex">✍️ Розповісти про бренд текстом</button>'
      +'<div style="font-size:12px;color:var(--faint);margin-top:6px">На наступних кроках опишеш бренд і вставиш 3-5 своїх постів - голос виведемо з них.</div>';
    oc.innerHTML = st.metaPublic
      ? igBtn+igHint+'<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">'+txtBtn+'</div>'
      : txtBtn+'<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">'+igBtn+igHint+'</div>';
    const ni=$('obNoIg'); if(ni) ni.onclick=()=>{ obIdx=1; renderOb(); };
    return; }
  let pages=[]; try{ pages=await api('/integrations/meta/pages'); }catch(e){}
  let html='<div style="padding:12px;border-radius:10px;background:var(--brand-soft);color:var(--brand);font-weight:600">✅ Instagram підключено</div>';
  if(pages.length>1) html+='<label style="display:block;font-size:12.5px;color:var(--ink2);margin:10px 0 4px">Акаунт для цього бренду:</label><select id="obIgSel" style="width:100%">'+pages.map(p=>'<option value="'+p.id+'"'+(p.current?' selected':'')+'>'+esc(p.name)+(p.ig?(' · IG @'+esc(p.ig)):'')+'</option>').join('')+'</select>';
  html+='<div id="obIgMsg" style="font-size:13px;color:var(--muted);margin-top:8px"></div>';
  oc.innerHTML=html;
  const doImport=async()=>{ const m=$('obIgMsg'); if(m)m.innerHTML='<span class="spin"></span> Вивчаю твої пости (голос, ніша, мова)…'; try{ const r=await api('/integrations/meta/import-voice',{method:'POST'}); if(r.marketing_context){ const st=OB_STEPS.find(o=>o.key==='marketing_context'); if(st) st._val=r.marketing_context; } if(r.language){ ensureLangOption(r.language); if($('langSel')) $('langSel').value=r.language; } if(m)m.textContent='✨ Голос, нішу й мову ('+(r.language||'?')+') виведено з '+r.count+' постів.'; }catch(e){ if(m)m.textContent='Не вдалося прочитати пости: '+e.message; } };
  if($('obIgSel')) $('obIgSel').onchange=async(e)=>{ const m=$('obIgMsg'); if(m)m.textContent='Перемикаю акаунт…'; try{ await api('/integrations/meta/select',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pageId:e.target.value})}); obVoiceImported=true; await doImport(); }catch(err){ if(m)m.textContent='⚠ '+err.message; } };
  if(!obVoiceImported){ obVoiceImported=true; await doImport(); }
}

// ---------- прогресивне розкриття: другорядні «професійні» панелі згорнуті ----------
// Фідбек Олега «сервіс виглядає важким»: просунуті панелі (ДНК, паспорт голосу, магніти, сходи,
// CTA, формат, b-roll) за замовчуванням - один рядок-заголовок; клік розгортає. Дані не чіпаються.
(function(){
  const FOLD=['🧬','🪪','🧲','🪜','📮 Конверсійні','📏','🎥'];
  document.querySelectorAll('.panel .ph').forEach(ph=>{
    const t=(ph.textContent||'').trim();
    if(!FOLD.some(f=>t.startsWith(f))) return;
    const panel=ph.closest('.panel'); if(!panel||panel.querySelector('.pfh')) return;
    const sum=document.createElement('div'); sum.className='pfh';
    sum.innerHTML='<span>'+esc(t.split('\n')[0].slice(0,60))+'</span><span style="margin-left:auto;color:var(--faint);font-size:12px;font-weight:400">налаштувати ▾</span>';
    sum.onclick=()=>{ panel.classList.remove('folded'); sum.style.display='none'; };
    panel.prepend(sum); panel.classList.add('folded');
  });
})();

// ---------- 🦉 Розум: сова-провідник ----------
// Обчислює «наступний крок» (сервер), летить до потрібної кнопки, показує репліку з дією.
// Idle: сидить на «R», кліпає, вдягає/знімає окуляри, інколи жартує. Реагує на зміну розділу й дії.
const GUIDE_JOKES=['🦉 Мудра сова не постить у неділю ввечері. Ну, майже.','🦉 Кажуть, я схожа на логотип. Це комплімент?','🦉 Пораджу як друг: спершу цінність, потім продаж.','🦉 *поправляє окуляри* Готовий до контенту?','🦉 Пам-пам… я тут, якщо загубишся.'];
function owlLog(tip,event){ try{ api('/guide/log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tip,event})}); }catch(e){} }
function owlEmote(e){ const o=owlEl(); if(o) o.dataset.emote=e||'idle'; }
function owlBlink(){ const o=owlEl(); if(!o||o.dataset.emote==='sleep') return; o.classList.add('owl-blink'); setTimeout(()=>o.classList.remove('owl-blink'),140); }
function owlSpecs(on){ const o=owlEl(); if(o) o.classList.toggle('owl-specs',on!==false); }
function owlPerch(on){ const o=owlEl(); if(o) o.classList.toggle('owl-perch',!!on); }
// координати гнізда (домашня точка) - завжди ліворуч-внизу, над мобільною нижньою навігацією
function owlNestXY(){ const mobile=window.innerWidth<=700; const mx=mobile?12:20, mb=mobile?74:84;
  return { left:mx, top:window.innerHeight-mb-84 }; }
// підбір боку бульбашки (щоб не вилазила за екран, коли сова близько до краю)
function owlUpdateBubbleSide(leftPx){ const b=$('owlBubble'); if(!b) return;
  const bw=window.innerWidth<=700?210:250;
  b.classList.toggle('flip', leftPx+76+bw > window.innerWidth-10); }
// пряме позиціювання (без польоту) - для першої появи й під час перетягування
function owlMoveTo(left,top){ const o=owlEl(); if(!o) return;
  o.style.right='auto'; o.style.bottom='auto'; o.style.left=left+'px'; o.style.top=top+'px';
  owlUpdateBubbleSide(left);
  const b=$('owlBubble'); if(b) b.classList.toggle('below', top<170);
}
// короткий політ (розправлені крила, активний змах) від поточної точки до нової
function owlFlyTo(left,top,cb){ const o=owlEl(); if(!o) return;
  o.classList.add('owl-flying'); owlMoveTo(left,top);
  clearTimeout(o._flyT); o._flyT=setTimeout(()=>{ o.classList.remove('owl-flying'); if(cb) cb(); },620);
}
// координати цілі для селектора кнопки (з відступами від країв екрана)
function owlTargetXY(sel){ const el=sel&&document.querySelector(sel);
  if(!el||!el.offsetParent) return null;
  const r=el.getBoundingClientRect(), ow=76, oh=84;
  const left=Math.max(10,Math.min(window.innerWidth-ow-10, r.left+r.width/2-ow/2));
  const top=Math.max(10,Math.min(window.innerHeight-oh-10, r.bottom+8));
  return { left, top };
}
// долетіти до цілі селектора (чи в гніздо, якщо цілі нема на екрані) - не літає повторно в ту саму точку
function owlPosition(sel){ const o=owlEl(); const t=owlTargetXY(sel); const xy=t||owlNestXY();
  if(o){ o.dataset.atHome=t?'0':'1';
    const curL=parseFloat(o.style.left)||0, curT=parseFloat(o.style.top)||0;
    if(Math.round(curL)!==Math.round(xy.left)||Math.round(curT)!==Math.round(xy.top)) owlFlyTo(xy.left,xy.top);
  }
  owlPerch(!t);
  return xy.top<170?'below':'above';
}
// повернутися в гніздо (самостійно): якщо вже вдома - просто сідає, інакше короткий політ назад
function owlGoHome(after){ const o=owlEl(); if(!o){ if(after) after(); return; }
  if(o.dataset.atHome==='1'){ owlPerch(true); if(after) after(); return; }
  const n=owlNestXY(); owlFlyTo(n.left,n.top,()=>{ o.dataset.atHome='1'; owlPerch(true); if(after) after(); });
}
function owlHideBubble(fly){ const b=$('owlBubble'); if(b) b.style.display='none'; if(fly!==false) owlGoHome(); }
function owlShowTip(idx){ const o=owlEl(); if(!o||!Guide.tips.length) return;
  Guide.i=((idx==null?Guide.i:idx)%Guide.tips.length+Guide.tips.length)%Guide.tips.length;
  const t=Guide.tips[Guide.i];
  const firstReveal = (o.style.display==='none'||!o.style.display);
  const b=$('owlBubble'), tx=$('owlText'), acts=$('owlActs');
  const reveal=()=>{
    owlEmote(t.emote);
    const pos=owlPosition(t.target);
    b.classList.toggle('below',pos==='below');
    tx.textContent=t.text;
    const a=t.action||{};
    acts.innerHTML='<button id="owlDo">'+esc(a.label||'Гаразд')+'</button>';
    b.style.display='block'; Guide.shownAt=Date.now(); owlLog(t.id,'shown');
    const doBtn=$('owlDo'); if(doBtn) doBtn.onclick=()=>owlAct(t);
    $('owlNext').style.display=Guide.tips.length>1?'':'none';
  };
  if(firstReveal){
    // перша поява: матеріалізується в гнізді, даємо браузеру намалювати кадр - і аж тоді летить (інакше «телепорт» без анімації)
    const n=owlNestXY(); owlMoveTo(n.left,n.top); o.dataset.atHome='1'; o.style.display='block'; owlPerch(true);
    requestAnimationFrame(()=>requestAnimationFrame(reveal));
  } else reveal();
}
async function owlAct(t){ const a=t.action||{}; owlLog(t.id,'clicked'); owlHop();
  if(a.do==='takes'){ owlHideBubble(); if($('genTakes')){ selectView('create'); setCTab('posts'); setTimeout(()=>$('genTakes').click(),200); } return; }
  if(a.do==='addmaterial'){ owlHideBubble(); if(typeof openAddMaterial==='function') openAddMaterial(); return; }
  // вкладку тепер ставить сам selectView (маршрутизатор знає всі розділи) - без setTimeout-хаку
  // і без розгалуження по мережах; заодно працює й для Бренду, якого в старому переліку не було
  if(a.view) selectView(a.view, a.tab);
  owlHideBubble(); setTimeout(()=>loadGuide(),900); // спершу летить у гніздо, тоді - до наступного кроку
}
function owlHop(){ const o=owlEl(); if(!o) return; o.classList.add('owl-hop'); setTimeout(()=>o.classList.remove('owl-hop'),500); }
// silent=true: тихо освіжити дані з сервера (після дій юзера поза совою - затвердив/додав фото/запланував),
// без непроханого вильоту; якщо зараз показана підказка, що вже нерелевантна - тихо перейти на актуальну чи сховати.
async function loadGuide(silent){ if(!Guide.on) return;
  const prevId=Guide.tips[Guide.i]&&Guide.tips[Guide.i].id;
  let r; try{ r=await api('/guide/next'); }catch(e){ return; }
  if(r.off){ Guide.on=false; const o=owlEl(); if(o&&!silent) o.style.display='none'; return; }
  Guide.tips=r.tips||[];
  const b=$('owlBubble'), bubbleOpen=b&&b.style.display!=='none';
  if(silent){
    if(!bubbleOpen) return; // нічого не показано - просто освіжили масив на майбутнє
    if(!Guide.tips.length){ owlHideBubble(); return; }
    if(!Guide.tips.some(t=>t.id===prevId)){ Guide.i=0; owlShowTip(0); }
    return;
  }
  if(!Guide.tips.length){ const o=owlEl(); if(!o) return;
    if(o.style.display==='none'||!o.style.display){ const n=owlNestXY(); owlMoveTo(n.left,n.top); o.dataset.atHome='1'; o.style.display='block'; }
    else owlGoHome();
    owlEmote('sleep'); return; }
  Guide.i=0; owlShowTip(0);
}
// idle-петлі: кліпання, окуляри, рідкісний жарт (лише коли підказки нема й сова вдома)
function owlIdleLoops(){
  setInterval(owlBlink, 4200+Math.random()*2600);
  setInterval(()=>{ const o=owlEl(); if(o&&o.style.display!=='none') owlSpecs(!o.classList.contains('owl-specs')); }, 22000);
  setInterval(()=>{ const o=owlEl(), b=$('owlBubble'); if(!o||o.style.display==='none'||o.dataset.atHome!=='1') return;
    if(b&&b.style.display==='none'&&Math.random()<0.5){
      const tx=$('owlText'), acts=$('owlActs'); tx.textContent=GUIDE_JOKES[Math.floor(Math.random()*GUIDE_JOKES.length)]; acts.innerHTML=''; owlHop();
      b.classList.remove('below'); owlUpdateBubbleSide(owlNestXY().left); b.style.display='block'; $('owlNext').style.display='none';
      setTimeout(()=>{ if(b) b.style.display='none'; },6000);
    } }, 45000);
}
// перетягування: пороговий рух відрізняє drag від кліку (клік лишається на toggle бульбашки)
function owlEnableDrag(){
  const body=$('owlBody'), o=owlEl(); if(!body||!o) return;
  let sx=0,sy=0,ol=0,ot=0,active=false,moved=false;
  const xy=(e)=>({x:e.clientX,y:e.clientY});
  const onMove=(e)=>{ if(!active) return; const p=xy(e); const dx=p.x-sx, dy=p.y-sy;
    if(!moved&&(Math.abs(dx)>6||Math.abs(dy)>6)){ moved=true; o.classList.add('owl-dragging'); clearTimeout(o._flyT); o.classList.remove('owl-flying'); }
    if(!moved) return;
    const nl=Math.max(6,Math.min(window.innerWidth-82,ol+dx)), nt=Math.max(6,Math.min(window.innerHeight-90,ot+dy));
    owlMoveTo(nl,nt); o.dataset.atHome='0';
  };
  const onUp=()=>{ active=false; o.classList.remove('owl-dragging'); document.removeEventListener('pointermove',onMove); document.removeEventListener('pointerup',onUp);
    if(moved){ o._suppressClick=true; setTimeout(()=>{ o._suppressClick=false; },80); } };
  body.addEventListener('pointerdown',(e)=>{ if(e.button!=null&&e.button!==0) return;
    const r=o.getBoundingClientRect(); sx=e.clientX; sy=e.clientY; ol=r.left; ot=r.top; active=true; moved=false;
    document.addEventListener('pointermove',onMove); document.addEventListener('pointerup',onUp);
  });
}
function owlInit(){ const o=owlEl(); if(!o||o._wired) return; o._wired=true;
  $('owlBody').onclick=()=>{ if(o._suppressClick) return; const b=$('owlBubble'); if(b.style.display==='none'){ if(Guide.tips.length) owlShowTip(Guide.i); else loadGuide(); } else owlHideBubble(); };
  $('owlBubbleX').onclick=()=>owlHideBubble();
  $('owlNext').onclick=()=>owlShowTip(Guide.i+1);
  // єдиний перемикач увімк/вимк лишився в меню аватара (по кліку на саму сову вона просто ховається в гніздо, не вимикається)
  const umgState=$('umGuideState');
  const setGuideState=(on)=>{ if(umgState) umgState.textContent=on?'увімк.':'вимк.'; };
  const umg=$('umGuide'); if(umg) umg.onclick=()=>{ const um=$('userMenu'); if(um) um.style.display='none';
    if(Guide.on){ Guide.on=false; owlHideBubble(false); o.style.display='none'; setGuideState(false);
      api('/guide/log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tip:'menu',event:'off'})}).catch(()=>{}); flash('Помічника вимкнено. Увімкнути знову - в меню аватара.'); }
    else{ Guide.on=true; const n=owlNestXY(); owlMoveTo(n.left,n.top); o.dataset.atHome='1'; o.style.display='block'; setGuideState(true);
      api('/guide/log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tip:'menu',event:'on'})}).catch(()=>{}); loadGuide(); flash('🦉 Помічник Розум увімкнено'); }
  };
  owlSpecs(true); owlEnableDrag(); owlIdleLoops();
  window.addEventListener('resize',()=>{ if(o.style.display==='none') return;
    if(Guide.tips.length&&$('owlBubble').style.display!=='none'){ const t=Guide.tips[Guide.i]; if(t) owlMoveTo((owlTargetXY(t.target)||owlNestXY()).left,(owlTargetXY(t.target)||owlNestXY()).top); return; }
    if(o.dataset.atHome==='1'){ const n=owlNestXY(); owlMoveTo(n.left,n.top); }
  });
}

// ---------- init ----------
(async()=>{
  try{ const _q=new URLSearchParams(location.search); if(window.opener && window.opener!==window && (_q.has('meta')||_q.has('threads')||_q.has('gdrive')||_q.has('linkedin')||_q.has('youtube')||_q.has('tiktok'))){ window.opener.postMessage({oauth:true, meta:_q.get('meta'), threads:_q.get('threads'), gdrive:_q.get('gdrive'), linkedin:_q.get('linkedin'), youtube:_q.get('youtube'), tiktok:_q.get('tiktok'), why:_q.get('why'), acc:_q.get('acc'), how:_q.get('how')}, location.origin); document.body.innerHTML='<div style="padding:40px;text-align:center;font-family:sans-serif;color:#333">Готово ✓ Можна закрити це вікно.</div>'; try{window.close();}catch(e){} return; } }catch(e){}
  setTheme(localStorage.getItem('kg_theme')||'light');
  // маркер БЕТИ: щоб завжди було видно, в якому середовищі ти (прод не зачіпає)
  if(location.hostname.startsWith('beta.')){ document.title='[BETA] '+document.title;
    const bb=document.createElement('div'); bb.textContent='BETA';
    bb.style.cssText='position:fixed;bottom:76px;right:12px;z-index:95;background:#e67e22;color:#fff;font-weight:800;font-size:11px;padding:4px 10px;border-radius:20px;letter-spacing:.06em;box-shadow:0 2px 8px rgba(0,0,0,.25);pointer-events:none';
    document.body.appendChild(bb); }
  // після входу повертаємо адресу, з якою людина прийшла (див. catch нижче: #/post/<id> з бота)
  try{ const nx=sessionStorage.getItem('kg_next'); if(nx){ sessionStorage.removeItem('kg_next'); if(!location.hash&&/^#\/[\w\/-]{1,160}$/.test(nx)) history.replaceState(null,'','/app'+nx); } }catch(_){ }
  // Пріоритет: АДРЕСА (#/publish/plan) → останній розділ із localStorage → «Сьогодні».
  // Саме адреса головна: оновлення сторінки, «назад», закладка й надісланий комусь лінк повертають
  // РІВНО той екран, а не дефолтну вкладку розділу.
  if(!applyRoute()){
    const _views=['today','create','publish','brand','strategy','sources','analytics','settings','tools'];
    const _lastView=localStorage.getItem('kg_view');
    const _lastTab=localStorage.getItem('kg_ctab');
    selectView(_views.includes(_lastView)?_lastView:'today', _lastView==='create'?_lastTab:undefined);
  }
  setLayout('studio',true); renderCountChips(); // вкладку з адреси (#/create/ideas) не перебиваємо
  renderStudio(); renderInbox(); renderStudioSteps({}); renderSourceCard(null);
  try{ const me=await api('/auth/me'); $('userEmail').textContent=me.email; if(me.email) $('avatar').textContent=(me.email[0]||'О').toUpperCase(); }
  // посилання з бота, відкрите без входу (вбудований браузер Telegram): адресу памʼятаємо до входу
  catch(e){ try{ if(location.hash) sessionStorage.setItem('kg_next',location.hash); }catch(_){ } location.href='/login'; return; }
  // 👥 посилання «Відкрити бренд» з листа (/app?ws=<id>) і повернення з запрошення (/invite/<токен>)
  { const _p=new URLSearchParams(location.search); const _ws=_p.get('ws'), _inv=_p.get('invite'), _joined=_p.get('joined');
    if(_ws||_inv||_joined){ history.replaceState(null,'','/app'+location.hash);
      if(_ws&&/^[0-9a-f-]{36}$/i.test(_ws)){ try{ const w=await api('/workspaces'); if(w.active!==_ws&&(w.items||[]).some(x=>x.id===_ws)){ await api('/workspaces/switch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:_ws})}); location.reload(); return; } if(!(w.items||[]).some(x=>x.id===_ws)) flash('До цього бренду в тебе вже немає доступу.'); }catch(_){ } }
      if(_joined) setTimeout(()=>flash('👥 Готово: ти в бренді. Перемкнути бренд - у меню аватара.'),600);
      if(_inv==='mismatch') setTimeout(()=>alert('Запрошення в бренд надіслано на '+(_p.get('to')||'іншу пошту')+', а ти увійшов(ла) іншим акаунтом. Вийди (меню аватара → Вийти) і відкрий посилання з листа ще раз - зареєструйся чи увійди саме з тією поштою.'),300);
      if(_inv==='expired') setTimeout(()=>alert('Це запрошення прострочене. Попроси надіслати його ще раз - у Holos: Налаштування → «👥 Команда» → ↻.'),300);
      if(_inv==='invalid') setTimeout(()=>alert('Запрошення не знайдено: можливо, його скасували або надіслали новим листом.'),300); } }
  await loadSettings();
  await loadTelegram(); loadThreads(); loadMeta(); loadLinkedin(); loadYoutube(); loadTiktok();
  const _sp=new URLSearchParams(location.search); const _thq=_sp.get('threads'), _mtq=_sp.get('meta'), _gdq=_sp.get('gdrive');
  if(_thq||_mtq||_gdq) history.replaceState(null,'',location.pathname);
  if(_thq){ go('settings'); alert(_thq==='ok'?threadsOkText(_sp.get('acc'),_sp.get('how')):oauthFailText('threads',_sp.get('why'))); }
  if(_mtq){ go('settings'); alert(_mtq==='ok'?'Facebook/Instagram підключено ✓':(_mtq==='nopage'?'Немає FB-Сторінки під цим акаунтом (потрібна Сторінка, де ти адмін).':oauthFailText('meta',_sp.get('why')))); }
  if(_gdq){ go('sources'); alert(_gdq==='ok'?'Google Drive підключено ✓':'Не вдалося підключити Google Drive.'); }
  await loadPrompts();
  const _rubP=loadRubrics(); loadStrategy(); loadFF(); loadMcp(); const _wsP=loadWorkspaces(); loadRss(); loadRecent(); loadMedia(); loadGdrive(); loadImageProvider(); loadSttProvider(); loadTasks(); loadStudioPosts(); loadGoalCta(); loadMagnets();
  const _matsP=loadMaterials().then(()=>{ try{ fillAbSources(); }catch(_){ } }); // стрічка + лічильник
  // ⚠️ вкладку Створення тут БІЛЬШЕ НЕ смикаємо: раніше цей рядок безумовно кликав setCTab і
  // перебивав адресу (#/create/ideas відкривався й одразу з'їжджав на Чорновики). Початкову вкладку
  // тепер ставить applyRoute/фолбек вище; сюди лишився лише сам завантажувач плану.
  loadPlan();
  await loadChanStatus();
  try{ await Promise.all([_matsP,_rubP]); }catch(_){ }
  _bootDone();
  setTimeout(loadTopComments,2500); // 💬 N угорі - не заважає першому малюванню (живі виклики мереж)
  // онбординг бренду - лише тим, хто може налаштовувати бренд (власник і «Повний доступ»): редактор чи
  // автор у ще не налаштованому бренді бачать кабінет як є, а не майстер, який усе одно не збережеться
  try{ await _wsP; }catch(_){ }
  let _onb=true; try{ const st=await api('/settings'); if(!st.some(r=>r.key==='onboarded')&&canDo('manage')){ _onb=false; showOnboarding(); } }catch(e){}
  // 🦉 сова-провідник (лише після онбордингу; не заважає першому налаштуванню)
  if(_onb){ try{ owlInit(); setTimeout(loadGuide,1500); }catch(e){} }
  updRunLabel();
  if(runId){ try{ await refresh(); }catch(e){ runId=null; localStorage.removeItem('kg_run'); updRunLabel(); } }
  loadPublish();
})();

// ===== 🎬 English captions for Meta App Review =====
// Meta вимагає в скрінкасті англійський інтерфейс або англійські субтитри, а кабінет - український.
// Режим /app?review=en показує вгорі смугу англійською: що на екрані й який дозвіл тут працює. Тож
// монтувати субтитри не треба - вони вже в кадрі, а рецензент Meta, відкривши кабінет за тим самим
// посиланням, бачить ті самі пояснення. Вимкнути - ✕ або /app?review=off.
const REVIEW_KEY='kg_review_en';
const REVIEW_TXT={
  default:'Holos by Rozum: a content studio for small businesses. The user writes posts in their own brand voice and publishes them to their own Facebook Page and Instagram account.',
  today:'Home. Holos helps a small business write posts in its own voice and publish them to its own Facebook Page and Instagram account. The “Коменти” (Comments) tile opens the inbox of comments people left under the user\'s own posts.',
  create:'Drafts: posts prepared for the user\'s own channels. “Редагувати” (Edit) opens the post editor, where the user reviews the text and publishes it.',
  publish:'Calendar: approved posts are scheduled here and published at the chosen time to the user\'s own Facebook Page and Instagram account (pages_manage_posts, instagram_content_publish).',
  brand:'Brand voice: learned from the captions of the user\'s own recent Instagram posts (instagram_basic), so new posts sound like the user.',
  analytics:'Analytics of the user\'s own published posts: views, reach, likes, comments, shares, saves and new followers per post, plus follower counts (instagram_manage_insights, read_insights, pages_read_engagement).',
  settings:'Settings of the user\'s workspace.',
  tools:'Tools of the user\'s workspace.',
  channelsOff:'Settings → Channels. “Підключити” (Connect) in the Facebook + Instagram card opens Facebook Login; the user picks which of their Pages and linked Instagram account the app may use (pages_show_list, instagram_basic).',
  channelsOn:'Connected: the user\'s Facebook Page and linked Instagram account; the Page list shows all Pages the user manages (pages_show_list). “Дозволити коментарі” (Allow comments) requests instagram_manage_comments + pages_manage_engagement; “Дозволити статистику” (Allow statistics) requests read_insights; “Дозволити читати коментарі” (Allow reading comments) requests pages_read_user_content to show people’s comments under the Page’s posts in the Comments inbox.',
  composer:'Post editor. Left: post text, networks (Instagram, Facebook…) and an optional first comment. Right: preview per network. “Опублікувати зараз” (Publish now) posts to the user\'s own Page (pages_manage_posts) and Instagram (instagram_content_publish), then adds the first comment (pages_manage_engagement, instagram_manage_comments).',
  comments:'Comments inbox: comments other people left under the user\'s own recent Instagram posts (instagram_manage_comments), Facebook Page posts (pages_read_user_content) and Threads posts. Holos suggests a draft; the user edits it and clicks “Відповісти” (Reply) to answer from their own account (instagram_manage_comments, pages_manage_engagement). “Пропустити” (Skip) hides a comment without replying.',
  composerSent:'Published. “↗ Відкрити пост” (Open post) opens the live post; under each network the editor shows whether the first comment was posted (✓).',
};
// TikTok (?review=tiktok): той самий рядок пояснень, але про TikTok, і весь інтерфейс шляху запису -
// англійською (UI_LANG, словник I18N_EN нижче). Рецензент TikTok шукає на відео конкретні елементи
// (нік автора, «Who can view this video», «Allow users to», «Disclose video content», Music Usage
// Confirmation) - українською він їх не впізнав би.
const REVIEW_TXT_TT={
  default:'Holos by Rozum (holos.rozum.one): a content studio for small businesses and creators. People connect their own TikTok account and post their own videos to it.',
  today:'Home of the user’s Holos workspace. Videos are posted to the user’s own TikTok account from the post editor.',
  create:'Drafts: posts the user prepared. “New post” starts an empty post; “Edit” opens the post editor, where the user adds their own video and posts it to TikTok.',
  publish:'Calendar: approved posts are published at the time the user picks. A TikTok post scheduled here keeps the TikTok settings the user chose in the post editor.',
  brand:'Brand settings of the user’s workspace.',
  analytics:'Statistics of the user’s own published posts.',
  settings:'Settings of the user’s workspace.',
  tools:'Tools of the user’s workspace.',
  channelsOff:'Settings → Channels → TikTok. “Connect TikTok” opens TikTok Login Kit: the user logs in to TikTok and authorizes Holos (user.info.basic, video.upload, video.publish).',
  channelsOn:'TikTok is connected through Login Kit. Holos shows the display name and avatar of the connected TikTok account (user.info.basic), so the user always knows which account their videos go to. “Reconnect TikTok” runs Login Kit again; “Disconnect” removes the access.',
  composer:'Post editor with the user’s own video. The TikTok section calls creator_info and shows the creator’s nickname, “Who can view this video” with no default, Comment / Duet / Stitch off until the user allows them, content disclosure and the Music Usage Confirmation. “Post now” uses Direct Post (video.publish); “Send to TikTok drafts” uploads to the TikTok inbox (video.upload). Nothing is sent before the user clicks “Publish now”.',
  composerSent:'Sent to TikTok. TikTok processes the video for a few minutes; Holos checks the post status and shows “Open post” with the link when it is ready. In draft mode the video waits in the user’s TikTok inbox.',
  comments:'Comments inbox for the user’s own posts.',
};
function reviewMode(){
  const q=new URLSearchParams(location.search).get('review');
  try{ if(q==='en'||q==='meta') localStorage.setItem(REVIEW_KEY,'1'); if(q==='tiktok') localStorage.setItem(REVIEW_KEY,'tiktok'); if(q==='off') localStorage.removeItem(REVIEW_KEY);
    const v=localStorage.getItem(REVIEW_KEY); return v==='1'?'meta':v==='tiktok'?'tiktok':''; }
  catch(e){ return (q==='en'||q==='meta')?'meta':q==='tiktok'?'tiktok':''; }
}
function reviewWanted(){ return !!reviewMode(); }
function reviewKey(){
  const tt=reviewMode()==='tiktok';
  if(document.querySelector('.cmModal')) return 'comments';
  const cmp=document.querySelector('.cmp-ov');
  if(cmp) return /Відкрити пост|Open post|TikTok is processing|TikTok inbox/.test((cmp.querySelector('#cmpPrev')||{}).textContent||'')?'composerSent':'composer';
  if(curView==='settings'&&sTab==='channels'){ const st=$(tt?'ttStatus':'mtStatus'); return st&&/Підключено|Connected/.test(st.textContent)?'channelsOn':'channelsOff'; }
  return (tt?REVIEW_TXT_TT:REVIEW_TXT)[curView]?curView:'default';
}
function startReviewCaptions(){
  if(!reviewWanted()||$('reviewBar')) return;
  document.documentElement.classList.add('review-on');
  const bar=document.createElement('div'); bar.id='reviewBar'; bar.lang='en'; bar.setAttribute('role','note');
  bar.innerHTML='<span class="rv-en">EN</span><span id="reviewTxt"></span><button id="reviewOff" title="Hide English captions" aria-label="Hide English captions">✕</button>';
  document.body.appendChild(bar);
  const fit=()=>document.documentElement.style.setProperty('--rvh',bar.offsetHeight+'px');
  try{ new ResizeObserver(fit).observe(bar); }catch(e){ window.addEventListener('resize',fit); }
  // екран міняється і кліком, і з коду (композер, вкладки, підключення) - дешевше раз на 0,6 с звірити
  const TXT=reviewMode()==='tiktok'?REVIEW_TXT_TT:REVIEW_TXT;
  let last=''; const tick=()=>{ const k=reviewKey(); if(k!==last){ last=k; $('reviewTxt').textContent=TXT[k]||TXT.default; fit(); } };
  tick(); const timer=setInterval(tick,600);
  $('reviewOff').onclick=()=>{ try{ localStorage.removeItem(REVIEW_KEY); }catch(e){} clearInterval(timer); bar.remove(); document.documentElement.classList.remove('review-on'); };
  // TikTok: Канали - одразу до картки TikTok (на відео її видно без гортання)
  if(reviewMode()==='tiktok'){ let shown=false; setInterval(()=>{ const on=curView==='settings'&&sTab==='channels', p=$('ttStatus')&&$('ttStatus').closest('.panel');
    if(on&&p&&!shown){ shown=true; p.classList.add('rv-focus'); p.scrollIntoView({behavior:'smooth',block:'center'}); } if(!on) shown=false; },500); }
}
startReviewCaptions();

// ===== 🌐 English UI: інтерфейс шляху запису відео для перевірок мереж =====
// Вмикається /app?review=tiktok (або ?lang=en), вимикається ?review=off. Перекладаємо лише ТЕКСТ
// ІНТЕРФЕЙСУ: точні фрази зі словника I18N_EN і кілька шаблонів I18N_RX (фрази з числами). Текст постів,
// прев'ю й поля вводу не чіпаємо (EN_SKIP) - там слова людини. Композер і списки перемальовуються щоразу,
// тож нові вузли ловить MutationObserver. Тексти зі змінними в коді - L(ua,en).
const I18N_EN={
  "Сьогодні":"Today",
  "Створення":"Create",
  "Публікація":"Publish",
  "Бренд і стратегія":"Brand & strategy",
  "Бренд":"Brand",
  "Аналітика":"Analytics",
  "Налаштування":"Settings",
  "Інструменти":"Tools",
  "Заповнення профілю - натисни, щоб побачити задачі":"Profile completeness - click to see the tasks",
  "У базі бренду є суперечності, через які пости виходять слабкішими. Бренд → Голос → «Перевірка контексту»":"The brand base has contradictions that make posts weaker. Brand → Voice → “Context check”",
  "Додати контент будь-коли: текст, ідею, посилання, стрічку":"Add content any time: text, an idea, a link, a feed",
  "＋ Додати матеріал":"＋ Add material",
  "Акаунт і налаштування":"Account and settings",
  "Готово ✓ Можна закрити це вікно.":"Done ✓ You can close this window.",
  "TikTok підключено ✓":"TikTok connected ✓",
  "Не вдалося підключити TikTok.":"Could not connect TikTok.",
  "Профіль, канали публікації та джерела":"Profile, publishing channels and sources",
  "👤 Профіль":"👤 Profile",
  "🔗 Канали":"🔗 Channels",
  "📥 Джерела":"📥 Sources",
  "Підключи другий канал":"Connect a second channel",
  "Показати":"Show",
  "Сховати":"Hide",
  "📮 Конверсійні заклики (CTA)":"📮 Calls to action (CTA)",
  "налаштувати ▾":"configure ▾",
  "📏 Формат постів у мережах":"📏 Post format per network",
  "Найпростіше - підключи свій канал до":"The easiest way: connect your channel to",
  "нашого бота":"our bot",
  "(без створення власного):":"(no need to create your own):",
  "🔑 Відкрити ключі":"🔑 Open keys",
  "🤖 Підключити наш бот":"🤖 Connect our bot",
  "✅ підключено:":"✅ connected:",
  "Канали й групи бренду":"Brand channels and groups",
  "- куди публікує бот. Пост без вибору йде в основні, інші обираєш галочками в композері (можна в кілька одразу).":"- where the bot posts. A post without a choice goes to the main ones; tick others in the post editor (several at once is fine).",
  "основний":"main",
  "Прибрати":"Remove",
  "канал":"channel",
  "група":"group",
  "@назва_каналу або t.me/назва":"@channel_name or t.me/name",
  "＋ Додати канал":"＋ Add channel",
  "＋ Через бота":"＋ Via the bot",
  "Спершу додай бота":"First add the bot as an",
  "адміністратором":"administrator",
  "у новий канал (з правом публікувати) - інакше Telegram не пустить його туди писати.":"of the new channel (with the right to post) - otherwise Telegram won’t let it post there.",
  "⚙️ Розширені налаштування (власний бот)":"⚙️ Advanced settings (own bot)",
  "Власний бот:":"Own bot:",
  "•••••••• (токен збережено - лиши порожнім, щоб не міняти)":"•••••••• (token saved - leave empty to keep it)",
  "Канал (chat id або @username)":"Channel (chat id or @username)",
  "@my_channel або -1001234567890":"@my_channel or -1001234567890",
  "Група (chat id)":"Group (chat id)",
  "Зберегти":"Save",
  "Перевірити з'єднання":"Test connection",
  "🎙 Розшифровка голосових у щоденник":"🎙 Voice note transcription (diary)",
  "Якщо обраний сервіс не відповість, розшифровка автоматично піде другим - надиктовану думку не можна повторити, тож текст важливіший за вірність налаштуванню.":"If the chosen service does not respond, the other one transcribes the voice note automatically.",
  "Публікуй пости з фото у свій Threads-профіль прямо звідси. Підключення - одна кнопка, вхід через твій акаунт Threads.":"Post to your Threads profile right from here. Connecting takes one button and your Threads login.",
  "🕓 Підключення Threads тимчасово недоступне.":"🕓 Connecting Threads is temporarily unavailable.",
  "Зробити основним":"Make main",
  "Зробити основною":"Make main",
  "Відключити всі":"Disconnect all",
  "Відключити":"Disconnect",
  "✓ дозволено":"✓ allowed",
  "Не підключено.":"Not connected.",
  "✅ Підключено":"✅ Connected",
  "✅ Підключено як":"✅ Connected as",
  "✅ Підключено канал":"✅ Connected channel",
  "✅ Підключено акаунтів:":"✅ Accounts connected:",
  "✅ Підключено Сторінок:":"✅ Pages connected:",
  "· відео-пости йдуть туди з композера, бота й Claude":"· video posts go there from the editor, the bot and Claude",
  "- пост іде основним, інший обираєш у композері":"- posts go to the main one; choose another in the post editor",
  "- пост іде основною, іншу обираєш у композері":"- posts go to the main one; choose another in the post editor",
  "Постинг від імені твого профілю (до 3000 символів, з фото). Токен живе 60 днів - потім перепідключення однією кнопкою.":"Posts on behalf of your profile (up to 3000 characters, with photos). Access lasts 60 days, then you reconnect with one button.",
  "🕓 Скоро: чекаємо схвалення застосунку від LinkedIn.":"🕓 Coming soon: waiting for LinkedIn to approve the app.",
  "⚠ Токен протух (60 днів) - перепідключи.":"⚠ Access expired (60 days) - reconnect.",
  "🔄 Перепідключити":"🔄 Reconnect",
  "Відео-пости йдуть на твій канал: вертикальне до 3 хв YouTube сам робить Shorts. Назва, «хто бачить», «для дітей» і позначка AI - у композері.":"Video posts go to your channel; YouTube turns vertical videos up to 3 min into Shorts. Title, visibility, “made for kids” and the AI label are set in the post editor.",
  "🕓 Підключення YouTube тимчасово недоступне.":"🕓 Connecting YouTube is temporarily unavailable.",
  "🔄 Інший канал":"🔄 Another channel",
  "Відео-пости йдуть у TikTok одразу (обираєш у композері, хто бачить, коментарі, Duet, Stitch) або чернеткою: тоді відео чекає в застосунку TikTok, і ти публікуєш його сам.":"Video posts go to TikTok right away (in the post editor you choose who can view the video and whether comments, Duet and Stitch are allowed) or as a draft that waits in the TikTok app until you post it yourself.",
  "Постинг у FB-Сторінку + аналітика FB/IG. IG-публікація потребує фото. Сторінок у бренді може бути кілька (особиста й компанії) - кожна зі своїм Instagram; для кожного поста обираєш, куди.":"Posting to your Facebook Page and Instagram, plus analytics. A brand can have several Pages, each with its own Instagram; you choose where each post goes.",
  "🕓 Підключення Facebook/Instagram тимчасово недоступне.":"🕓 Connecting Facebook/Instagram is temporarily unavailable.",
  "🔗 Підключити":"🔗 Connect",
  "🔗 Підключити TikTok":"🔗 Connect TikTok",
  "🔗 Підключити YouTube":"🔗 Connect YouTube",
  "🔗 Підключити Threads":"🔗 Connect Threads",
  "🔗 Підключити LinkedIn":"🔗 Connect LinkedIn",
  "Відключити TikTok?":"Disconnect TikTok?",
  "Переглянь і затвердь готові пости":"Review and approve ready posts",
  "📥 Матеріали":"📥 Materials",
  "📝 Чорновики":"📝 Drafts",
  "💡 Ідеї":"💡 Ideas",
  "До календаря →":"To calendar →",
  "Активні":"Active",
  "На перегляд":"To review",
  "Затверджені":"Approved",
  "✈️ Опубліковані":"✈️ Published",
  "Порожній пост: напиши текст сам, додай фото чи відео й обери мережі":"Empty post: write the text yourself, add a photo or video and choose networks",
  "✍️ Новий пост":"✍️ New post",
  "🧵 Порція коротких тейків для Threads з Банку ідей і щоденника - дешевий полігон: що залетить, розвинемо в гілку чи рілс":"🧵 A batch of short takes for Threads",
  "🧵 5 тейків":"🧵 5 takes",
  "Налаштування Threads: стратегія, щоденна автопорція тейків":"Threads settings",
  "Обрати для масових дій":"Select for bulk actions",
  "Готово до перегляду":"Ready to review",
  "Доопрацювати":"Needs work",
  "Затверджено":"Approved",
  "Затвердити":"Approve",
  "✈️ Опубліковано":"✈️ Published",
  "Редагувати зображення":"Edit image",
  "Відео-пост: відкрити в композері":"Video post: open in the editor",
  "Відео":"Video",
  "📝 пост":"📝 post",
  "🖼 карусель":"🖼 carousel",
  "🎬 рілс":"🎬 reel",
  "⚡ сторіс":"⚡ story",
  "📝 Пост":"📝 Post",
  "🖼 Карусель":"🖼 Carousel",
  "🎬 Рілс":"🎬 Reel",
  "⚡ Сторіс":"⚡ Story",
  "звичайний текстовий пост":"a regular text post",
  "кілька слайдів, які читач перегортає - найкраще збирає збереження":"several slides the reader swipes through",
  "короткий вертикальний відео-сценарій - найкраще охоплення":"a short vertical video",
  "ефемерний кадр на 24 години":"a frame that disappears in 24 hours",
  "🌱 знайомство":"🌱 awareness",
  "🤝 прогрів":"🤝 nurture",
  "💰 продаж":"💰 sale",
  "цінність новій аудиторії, без продажу":"value for a new audience, no selling",
  "будує довіру, мʼякий заклик":"builds trust, soft call to action",
  "прямий оффер за сходами":"a direct offer",
  "🔌 з Claude":"🔌 from Claude",
  "🤖 з бота":"🤖 from the bot",
  "✍️ вручну":"✍️ manual",
  "🎙 транскрипт":"🎙 transcript",
  "✨ з бренду":"✨ from the brand",
  "📅 з плану":"📅 from the plan",
  "📔 щоденник":"📔 diary",
  "🧵 тейк":"🧵 take",
  "💡 з ідеї":"💡 from an idea",
  "🎤 зустріч":"🎤 meeting",
  "♻️ повтор":"♻️ repeat",
  "♻️ у черзі":"♻️ queued",
  "Повтор хіта з вічнозеленої черги: той самий пост зі свіжим першим рядком":"A repeat of a hit from the evergreen queue",
  "У вічнозеленій черзі: повертатиметься через кілька тижнів зі свіжим першим рядком":"In the evergreen queue",
  "🎯 Директор: не веде до цілі":"🎯 Director: does not lead to the goal",
  "🎯 Директор: частково веде до цілі":"🎯 Director: partly leads to the goal",
  "Видалити пост":"Delete post",
  "Ще: AI-інструменти й дії":"More: AI tools and actions",
  "Редагувати, запланувати чи опублікувати":"Edit, schedule or publish",
  "✍ Редагувати":"✍ Edit",
  "🏷 Всі рубрики":"🏷 All rubrics",
  "📦 Всі джерела":"📦 All sources",
  "🎨 Всі формати":"🎨 All formats",
  "Є перший коментар - піде одразу після публікації":"Has a first comment - posted right after publishing",
  "Перший коментар уже під постом":"The first comment is under the post",
  "Перший коментар не вийшов - відкрий пост: там причина і «Надіслати коментар»":"The first comment failed - open the post to see why",
  "Поки порожньо. Додай джерело у «Джерела» і натисни «Згенерувати».":"Nothing here yet.",
  "✍ Композер":"✍ Post editor",
  "← Назад":"← Back",
  "Закрити":"Close",
  "Канали":"Networks",
  "Підлаштувати текст саме під цю мережу (решта мереж не зміняться)":"Adapt the text for this network only (other networks stay as they are)",
  "мережа не підключена - клік, щоб зняти її з поста":"network not connected - click to remove it from the post",
  "не підключено":"not connected",
  "лише для відео-поста: прикріпи відео («🎬 Відео»)":"video posts only: attach a video (“🎬 Video”)",
  "Вернути мій текст (прибрати окрему версію для цієї мережі)":"Restore my text for this network",
  "Опублікувати серією повʼязаних постів: перший = гачок, далі відповіді автора":"Publish as a thread of connected posts",
  "🧵 Гілкою":"🧵 As a thread",
  "серія повʼязаних постів у Threads":"a series of connected posts on Threads",
  "Нумерувати частини серії: 2/ 3/ 4/…":"Number the parts: 2/ 3/ 4/…",
  "#⃣ Нумерація":"#⃣ Numbering",
  "Рубрика":"Rubric",
  "без рубрики":"no rubric",
  "Намір керує закликом: знайомство - без продажу, прогрів - мʼякий, продаж - повний CTA":"Intent drives the call to action: awareness - no selling, nurture - soft, sale - full CTA",
  "Намір":"Intent",
  "Формат = як упаковано контент. Впливає на структуру тексту при перегенерації.":"Format = how the content is packaged.",
  "Формат":"Format",
  "🤖 ПОМІЧНИКИ ТЕКСТУ":"🤖 TEXT ASSISTANTS",
  "Перепише текст; можна вказати, що саме змінити":"Rewrites the text; you can say what to change",
  "✍ Переписати":"✍ Rewrite",
  "3 варіанти сильнішого відкриття з кульмінації":"3 stronger openings",
  "🪝 Гачок":"🪝 Hook",
  "Знайти і точково прибрати сліди AI":"Find and remove AI traces",
  "🔍 AI-сліди":"🔍 AI traces",
  "5-8 релевантних хештегів у кінець тексту":"5-8 relevant hashtags at the end of the text",
  "# Хештеги":"# Hashtags",
  "💬 ПЕРШИЙ КОМЕНТАР":"💬 FIRST COMMENT",
  "Одразу після публікації під постом зʼявиться коментар від тебе. Хештеги - в Instagram, посилання - в LinkedIn і Facebook (посилання в самому тексті там ріже охоплення), заклик - у Threads (відповіддю). Порожньо - без коментаря.":"Right after publishing, your comment appears under the post. Empty - no comment.",
  "Хештеги, посилання чи заклик - піде коментарем від тебе одразу після публікації":"Hashtags, a link or a call to action - posted as your comment right after publishing",
  "5-8 хештегів у коментар, а не в текст поста":"5-8 hashtags in the comment instead of the post text",
  "# Хештеги в коментар":"# Hashtags in comment",
  "Співавтори (collab): кожен отримає запрошення в Instagram, і після згоди пост зʼявиться і в його профілі, і в стрічці його підписників. До 3 акаунтів. Опис фото для незрячих (alt-текст) - кнопка ALT на кожному фото нижче.":"Collaborators: each one gets an invite in Instagram; once accepted, the post appears on their profile too. Up to 3 accounts.",
  "👥 Співавтори: @партнер, @друг (до 3, необовʼязково)":"👥 Collaborators: @partner, @friend (up to 3, optional)",
  "Співавтори - необовʼязково.":"Collaborators - optional.",
  "🖼 МЕДІА":"🖼 MEDIA",
  "Обкладинка: з галереї, з компʼютера, зі стоку чи AI-генерація, текст на фото":"Cover: from the gallery, your computer, stock or AI, text on the photo",
  "🎨 Обкладинка":"🎨 Cover",
  "Кілька фото в одному пості: Instagram і Threads - карусель, Facebook - галерея, Telegram - альбом":"Several photos in one post",
  "＋ Кадри каруселі":"＋ Carousel frames",
  "Власне відео: Instagram - Reels, Facebook - відео Сторінки, Threads, Telegram, LinkedIn, YouTube, TikTok":"Your own video: Instagram Reels, Facebook, Threads, Telegram, LinkedIn, YouTube, TikTok",
  "🎬 Відео":"🎬 Video",
  "Прибрати відео":"Remove video",
  "🖼 Обкладинка Reels":"🖼 Reels cover",
  "Її видно в сітці профілю Instagram (там кадр 3:4 - головне тримай посередині).":"Shown in your Instagram profile grid (3:4 - keep the main thing in the middle).",
  "🎞 Кадр із відео":"🎞 Frame from the video",
  "🖼 Фото з медіатеки":"🖼 Photo from the library",
  "Instagram візьме кадр сам":"Instagram picks a frame itself",
  "✅ Цей кадр":"✅ This frame",
  "Прев'ю · мобільний":"Preview · mobile",
  "Обери канал ліворуч.":"Choose a network on the left.",
  "ваш_профіль":"your_profile",
  "порожньо":"empty",
  "більше":"more",
  "…більше":"…more",
  "… ще":"… more",
  "Показати повністю":"Show more",
  "Видалити пост назавжди":"Delete post permanently",
  "ЧЕРНЕТКА":"DRAFT",
  "💾 Зберегти":"💾 Save",
  "✅ Затвердити":"✅ Approve",
  "✅ Затверджено":"✅ Approved",
  "ПУБЛІКАЦІЯ":"PUBLISHING",
  "Дата":"Date",
  "Час":"Time",
  "Підставити найближчий найкращий час з твоєї статистики для обраних мереж":"Use the next best time from your statistics",
  "🗓 Запланувати":"🗓 Schedule",
  "📣 Опублікувати зараз":"📣 Publish now",
  "↗ Відкрити пост":"↗ Open post",
  "↗ Відкрити":"↗ Open",
  "🎬 ставлю відео…":"🎬 attaching the video…",
  "🎬 відео в пості ✓":"🎬 video attached ✓",
  "💾 зберігаю…":"💾 saving…",
  "чернетку збережено ✓":"draft saved ✓",
  "📣 публікую…":"📣 publishing…",
  "✨ пакую під канали…":"✨ adapting for networks…",
  "✨ Пакую пост під кожну мережу…":"✨ Adapting the post for each network…",
  "📣 Публікую в канали…":"📣 Publishing to your channels…",
  "Опубліковано ✓ Якщо пост залетить - 🔥 на картці дасть 5 кутів продовження":"Published ✓",
  "усі обрані канали вже опубліковано":"all selected networks are already published",
  "🌐 увімкнено всі підключені мережі - збережи чи запланувай":"🌐 all connected networks are on - save or schedule",
  "Закрити композер? Незбережені зміни в тексті загубляться.":"Close the editor? Unsaved changes to the text will be lost.",
  "вкажи дату й час":"set the date and time",
  "✅ Затверджено - пост готовий до календаря":"✅ Approved - the post is ready for the calendar",
  "⬆ Завантажити з компʼютера":"⬆ Upload from computer",
  "Скасувати":"Cancel",
  "Відео в медіатеці ще нема - завантаж кнопкою вище.":"No videos in the library yet - upload one with the button above.",
  "завантаження…":"uploading…",
  "це не відео - тут приймаємо MP4, MOV, WebM":"this is not a video - MP4, MOV and WebM are accepted",
  "🔁 Канал підключено через попереднього бота":"🔁 This channel was connected through the previous bot",
  "- він і далі публікує. Щоб перейти на":"- it keeps posting. To switch to",
  ": натисни «Підключити наш бот», додай його адміном у канал і перешли йому будь-який пост.":": click “Connect our bot”, add it as an admin of the channel and forward it any post.",
  "→ токен. 2. Додай бота":"→ token. 2. Add the bot as an",
  "адміном":"admin",
  "у канал і групу. 3. Встав токен; канал -":"of the channel and group. 3. Paste the token; channel -",
  "або id; група - числовий id. 4. «Перевірити».":"or id; group - numeric id. 4. “Test”.",
  "не приймає повідомлень":"does not receive messages",
  ": той самий бот працює на основному сервісі, і бета його не забирає. Публікація в уже підключений канал працює, а підключення через бота й DM-фічі - ні.":": the same bot runs on the main service. Posting to a connected channel works; connecting through the bot does not.",
  "Як виправити: дай цьому середовищу окремого спільного бота -":"How to fix: give this environment its own shared bot -",
  "Налаштування → Профіль → 🔑 Ключі провайдерів → 🤖 Telegram-бот":"Settings → Profile → 🔑 Provider keys → 🤖 Telegram bot",
  ", токен бота, якого не використовує основний сервіс (@BotFather → /mybots → бот → API Token). Бета одразу візьме його собі для всіх брендів.":", the token of a bot the main service does not use.",
  "У цьому середовищі спільний бот не приймає повідомлень - див. пояснення вище":"In this environment the shared bot does not receive messages - see above"
};
// фрази з числами й тексти сервера посеред рядка (результат публікації)
const I18N_RX=[
  [/^Авто \((.+) першим\)$/,'Auto ($1 first)'],
  [/^(.+) - нема ключа$/,'$1 - no key'],
  [/^⚠️ У цьому середовищі спільний бот (@\S+)$/,'⚠️ In this environment the shared bot $1'],
  [/^До календаря \((\d+)\) →$/,'To calendar ($1) →'],
  [/^🔍 AI-сліди: (\d+)$/,'🔍 AI traces: $1'],
  [/^📖 Сторителлінг: (.+)$/,'📖 Storytelling: $1'],
  [/^(\d+) симв\.$/,'$1 chars'],
  [/^Карусель: (\d+) кадр\S*$/,'Carousel: $1 frames'],
  [/^Формат: (.+)$/,(m,a)=>'Format: '+(I18N_EN[a]||a)],
  [/^Намір поста: (.+)$/,(m,a)=>'Post intent: '+(I18N_EN[a]||a)],
  [/^канал · /,'channel · '],
  [/^група · /,'group · '],
  [/^(\d+) (?:пост чекає|пости чекають|постів чекають)(?: на нього)?$/,'$1 waiting for it'],
  [/^📣 публікую… (\d+)с$/,'📣 publishing… $1s'],
  [/^завантаження… (\d+)%$/,'uploading… $1%'],
  [/^завантаження… (\d+) з (\d+)$/,'uploading… $1 of $2'],
  [/^Відкрити пост у (.+)$/,'Open the post on $1'],
  [/^Відео замінить фото поста \((\d+)\)\. Відео публікується окремим постом, без фото поруч\. Продовжити\?$/,'The video will replace the post photos ($1): a video is posted on its own. Continue?'],
  [/TikTok ще обробляє відео - посилання зʼявиться, щойно він закінчить \(зазвичай кілька хвилин\)/g,'TikTok is processing the video - it may take a few minutes to appear on your profile; the link appears when it is ready'],
  [/відео в чернетках TikTok: відкрий TikTok \(сповіщення про чернетку або Профіль → Чернетки\), встав підпис і натисни «Опублікувати» - підпис TikTok у чернетку не переносить/g,'the video is in your TikTok drafts: open TikTok (draft notification or Profile → Drafts), paste the caption and tap Post - TikTok does not carry the caption over'],
  [/пряма публікація в TikTok ще не ввімкнена для Holos - відео пішло в чернетки TikTok/g,'direct posting is not enabled for this account - the video went to your TikTok drafts'],
  [/TikTok ще не перевірив застосунок Holos, а до того пряма публікація можлива лише в приватний акаунт - відео пішло в чернетки TikTok/g,'until TikTok approves Holos, direct posting works only for a private account - the video went to your TikTok drafts'],
  [/TikTok ще не перевірив застосунок Holos: до аудиту пряма публікація можлива лише в приватний акаунт/g,'until TikTok approves Holos, direct posting works only for a private account']
];
const EN_SKIP='.phone-txt,.notr,textarea,[contenteditable],.cmText,.ptext,.pc-text,.mat-text';
function enStr(s){
  if(typeof s!=='string'||!/[А-ЩЬЮЯЄІЇҐа-щьюяєіїґʼ]/.test(s)) return null;
  const k=s.trim(), hit=I18N_EN[k];
  if(hit!=null) return s.replace(k,()=>hit);
  // шаблони - по обрізаному рядку (пробіли довкола лишаються як були); ()=> - щоб «$» у тексті не став підстановкою
  let r=k; for(const [rx,to] of I18N_RX) r=r.replace(rx,to);
  return r!==k?s.replace(k,()=>r):null; }
function enOne(n){
  if(n.nodeType===3){ const p=n.parentElement; if(!p||p.closest(EN_SKIP)) return; const v=enStr(n.nodeValue); if(v!=null&&v!==n.nodeValue) n.nodeValue=v; return; }
  if(n.nodeType!==1) return;
  for(const a of ['title','placeholder','aria-label']){ const v=n.getAttribute(a); if(v){ const t=enStr(v); if(t!=null&&t!==v) n.setAttribute(a,t); } } }
function enTree(root){ if(!root) return; enOne(root); if(root.nodeType!==1) return;
  const w=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT); let c; while((c=w.nextNode())) enOne(c); }
function startEnglish(){
  if(UI_LANG!=='en') return;
  document.documentElement.lang='en'; document.title='Holos - content studio';
  enTree(document.body);
  new MutationObserver(ms=>{ for(const m of ms){
    if(m.type==='childList') m.addedNodes.forEach(enTree);
    else if(m.type==='characterData') enOne(m.target);
    else if(m.type==='attributes') enOne(m.target); } })
    .observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','placeholder','aria-label']});
  // діалоги браузера (підтвердження видалення, незбережені зміни) - тими самими словами
  const cf=window.confirm.bind(window), al=window.alert.bind(window), pr=window.prompt.bind(window);
  window.confirm=(m)=>cf(enStr(String(m))??m); window.alert=(m)=>al(enStr(String(m))??m); window.prompt=(m,d)=>pr(enStr(String(m))??m,d);
}
startEnglish();
