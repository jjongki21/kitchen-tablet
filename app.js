'use strict';
/* =========================================================
   주방 태블릿 — 장보기 목록 + 요리(레시피 고르기 · 여러 요리 동시 진행) + 음성 조작
   ========================================================= */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const nospace = (s) => s.replace(/\s+/g, '');
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩';

/* ---------------- 저장 ---------------- */
const STORE_KEY = 'kitchen-tablet-v1';

// 예전에 앱에 기본으로 들어 있던 레시피. 이제는 넣지 않고, 이미 쓰던 기기에서
// 사용자가 손대지 않은(내용이 그대로인) 것만 찾아 지우는 데 쓴다.
const OLD_SEED_RECIPES = [
  {
    title: '김치찌개', favorite: true,
    ingredients: ['신김치 2컵', '돼지고기 200g', '두부 반 모', '대파 1대', '양파 반 개', '고춧가루 1큰술', '다진 마늘 1큰술'],
    steps: ['김치와 돼지고기를 한입 크기로 썬다', '냄비에 기름을 두르고 돼지고기를 볶는다', '김치를 넣고 3분 더 볶는다', '물 3컵을 붓고 센 불에서 끓인다', '고춧가루와 다진 마늘을 넣고 중불에서 10분 끓인다', '두부와 양파를 넣고 5분 더 끓인다', '대파를 넣고 불을 끈다'],
  },
  {
    title: '계란말이', favorite: true,
    ingredients: ['계란 4개', '대파 약간', '당근 약간', '소금 약간', '식용유'],
    steps: ['계란을 풀고 소금으로 간한다', '대파와 당근을 잘게 다져 계란물에 섞는다', '팬을 약불로 1분 예열하고 기름을 얇게 두른다', '계란물을 1/3 붓고 반쯤 익으면 돌돌 만다', '남은 계란물을 나눠 부으며 반복한다', '도마에 올려 2분 식힌 뒤 썬다'],
  },
  {
    title: '된장찌개',
    ingredients: ['된장 2큰술', '애호박 1/3개', '두부 반 모', '감자 1개', '양파 반 개', '청양고추 1개', '멸치 육수 3컵'],
    steps: ['감자, 애호박, 양파, 두부를 깍둑 썬다', '육수에 된장을 풀고 끓인다', '감자를 넣고 5분 끓인다', '애호박과 양파를 넣고 3분 끓인다', '두부와 청양고추를 넣고 2분 더 끓인다'],
  },
  {
    title: '제육볶음',
    ingredients: ['돼지 앞다리살 400g', '양파 1개', '대파 1대', '고추장 2큰술', '고춧가루 1큰술', '간장 1큰술', '설탕 1큰술', '다진 마늘 1큰술'],
    steps: ['양념 재료를 모두 섞는다', '고기에 양념을 버무려 10분 재운다', '양파와 대파를 썬다', '센 불에 고기를 5분 볶는다', '채소를 넣고 3분 더 볶는다', '참기름을 두르고 마무리한다'],
  },
  {
    title: '흰쌀밥',
    ingredients: ['쌀 2컵', '물 2컵'],
    steps: ['쌀을 물이 맑아질 때까지 3번 씻는다', '30분 불린다', '물을 맞추고 취사 버튼을 누른다', '취사가 끝나면 10분 뜸 들인 뒤 섞는다'],
  },
];

/* ---------------- 분류 ---------------- */
// 기본 분류 (보여주는 순서). 편집 화면에서 새 분류를 직접 만들 수도 있다.
const CATEGORIES = ['밥·면', '국·찌개', '반찬', '메인요리', '간식·디저트', '기타'];
/** 분류가 없는 레시피는 이름으로 짐작한다 (처음 한 번만, 이후엔 편집에서 바꿀 수 있다) */
function guessCategory(title = '') {
  const t = nospace(title);
  if (/(찌개|전골|국$|탕$|국밥$)/.test(t) && !/국수/.test(t)) return '국·찌개';
  if (/(덮밥|볶음밥|비빔밥|김밥|주먹밥|밥$|면$|국수|파스타|스파게티|라면|우동|냉면|칼국수|죽$|리조또)/.test(t)) return '밥·면';
  if (/(케이크|쿠키|빵|디저트|떡|푸딩|와플|팬케이크|머핀|샐러드)/.test(t)) return '간식·디저트';
  if (/(말이|나물|무침|조림|장아찌|김치|전$|부침|볶음$|멸치|어묵|계란찜)/.test(t) && !/(제육|불고기|오징어볶음|닭)/.test(t)) return '반찬';
  if (/(볶음|구이|찜|튀김|스테이크|불고기|갈비|수육|보쌈|닭|커틀릿|까스)/.test(t)) return '메인요리';
  return '기타';
}
const catOf = (r) => r.category || '기타';
/** 기본 분류 + 레시피에 쓰인 분류 (순서: 기본 → 직접 만든 것 → 기타) */
function allCategories() {
  const used = new Set(state.recipes.map(catOf));
  const custom = [...used].filter((c) => !CATEGORIES.includes(c)).sort((a, b) => a.localeCompare(b, 'ko'));
  return [...CATEGORIES.slice(0, -1), ...custom, '기타'];
}

function defaultState() {
  return {
    shopping: [],
    recipes: [],
    session: { items: [], focus: 0 },
    settings: { wakeWord: true, wakeName: '요리야', tts: true, keepAwake: true },
    view: 'home',
    deletedShared: [], // PC에서 등록한 레시피 중 태블릿에서 지운 것 (다시 받지 않음)
  };
}

/** 예전 기본 레시피 중 고치지 않은 것만 한 번 지운다 (사용자가 고친 것은 남긴다) */
function removeOldSeeds(s) {
  if (s.oldSeedsRemoved) return;
  const key = (r) => [r.title, ...(r.ingredients || []), '|', ...(r.steps || [])].join('\n');
  const seeds = new Set(OLD_SEED_RECIPES.map(key));
  const gone = new Set(s.recipes.filter((r) => !r.shared && seeds.has(key(r))).map((r) => r.id));
  s.recipes = s.recipes.filter((r) => !gone.has(r.id));
  if (s.session?.items) {
    s.session.items = s.session.items.filter((i) => !gone.has(i.rid));
    s.session.focus = Math.min(s.session.focus || 0, Math.max(0, s.session.items.length - 1));
  }
  s.oldSeedsRemoved = true;
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && s.recipes) {
      // 분류가 생기기 전에 저장된 레시피는 이름으로 분류를 붙여 준다
      s.recipes.forEach((r) => { if (!r.category) r.category = guessCategory(r.title); });
      removeOldSeeds(s);
      return { ...defaultState(), ...s, settings: { ...defaultState().settings, ...s.settings } };
    }
  } catch (_) {}
  return defaultState();
}
let state = load();
const saveLocal = () => localStorage.setItem(STORE_KEY, JSON.stringify(state));
const save = () => { saveLocal(); cloud?.localChanged(); };
let cloud = null; // 아래 "함께 쓰기"에서 만든다
let cloudStatus = { text: '', ok: false };
const recipeById = (id) => state.recipes.find((r) => r.id === id);

/* ---------------- 시간 파싱 ---------------- */
const NATIVE = { 열다섯: 15, 스무: 20, 서른: 30, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 한: 1, 두: 2, 세: 3, 네: 4, 열: 10 };
function koNum(s) {
  if (/^\d+$/.test(s)) return +s;
  if (NATIVE[s] != null) return NATIVE[s];
  const d = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
  let total = 0, cur = 0;
  for (const ch of s) {
    if (ch === '십') { total += (cur || 1) * 10; cur = 0; } else cur = d[ch] || 0;
  }
  return total + cur;
}
const NUM_RE = '(\\d+|열다섯|스무|서른|다섯|여섯|일곱|여덟|아홉|[한두세네열]|[일이삼사오육칠팔구십]+)';
/** "5분", "1분 30초", "삼 분 반" → 초. digitsOnly=true면 숫자만 인정(레시피 본문용). */
function parseDuration(text, digitsOnly = false) {
  const n = nospace(text);
  const num = digitsOnly ? '(\\d+)' : NUM_RE;
  let sec = 0, found = false, m;
  if ((m = n.match(new RegExp(num + '시간')))) { sec += koNum(m[1]) * 3600; found = true; }
  if ((m = n.match(new RegExp(num + '분(반)?')))) { sec += koNum(m[1]) * 60 + (m[2] ? 30 : 0); found = true; }
  if ((m = n.match(new RegExp(num + '초')))) { sec += koNum(m[1]); found = true; }
  return found && sec > 0 ? sec : 0;
}
const stepTimer = (text) => parseDuration(text, true);
const fmt = (sec) => {
  sec = Math.max(0, Math.ceil(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
};
const fmtKo = (sec) => {
  sec = Math.max(0, Math.ceil(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return [m ? m + '분' : '', s ? s + '초' : ''].filter(Boolean).join(' ') || '0초';
};

/* ---------------- 알림음 / 읽어주기 ---------------- */
let audioCtx = null;
function beep(freq = 880, dur = 0.15, times = 1) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const t = audioCtx.currentTime + i * (dur + 0.12);
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = freq; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.02);
    }
  } catch (_) {}
}

let speaking = false, speakGuard, nowSpeaking = null;
function speak(text, after) {
  if (!state.settings.tts || !window.speechSynthesis) { after?.(); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ko-KR'; u.rate = 1.0;
  const ko = speechSynthesis.getVoices().find((v) => v.lang.startsWith('ko'));
  if (ko) u.voice = ko;
  speaking = true; nowSpeaking = u; pauseRecognition();
  const done = () => {
    // 새 말이 끼어들어 끊긴 말의 끝 신호는 무시한다 (새 말을 읽는 도중에 마이크가 켜져 제 목소리를 듣지 않도록)
    if (nowSpeaking !== u) return;
    nowSpeaking = null; clearTimeout(speakGuard);
    speaking = false; after?.(); updateMic(); resumeRecognition();
  };
  u.onend = done; u.onerror = done;
  // 안드로이드 Chrome은 가끔 onend를 안 보내서 듣기가 영영 멈춘다 → 넉넉한 시간이 지나면 강제로 끝낸다
  clearTimeout(speakGuard);
  speakGuard = setTimeout(done, 2500 + text.length * 180);
  updateMic();
  speechSynthesis.speak(u);
}

let toastTimer;
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

/* ---------------- 화면 전환 ---------------- */
function go(view) {
  if (view === 'cook') view = state.session.items.length ? 'session' : 'library';
  state.view = view; save(); render();
  return true;
}

function render() {
  for (const v of ['home', 'library', 'session']) $('#view-' + v).classList.toggle('active', state.view === v);
  const tab = state.view === 'home' ? 'home' : 'cook';
  $$('.nav button').forEach((b) => b.classList.toggle('active', b.dataset.view === tab));
  const n = state.session.items.length;
  $('#sessionBadge').hidden = !n; $('#sessionBadge').textContent = n;
  if (state.view === 'home') renderHome();
  if (state.view === 'library') renderLibrary();
  if (state.view === 'session') renderSession();
}

/* ---------------- 장보기 ---------------- */
function addShopping(names) {
  const added = [];
  for (let name of names) {
    name = name.trim();
    if (!name) continue;
    const ex = state.shopping.find((i) => nospace(i.name) === nospace(name));
    if (ex) { if (ex.checked) { ex.checked = false; added.push(ex.name); } continue; }
    state.shopping.push({ id: uid(), name, checked: false, checkedAt: 0 });
    added.push(name);
  }
  save(); render();
  return added;
}
function setChecked(id, checked) {
  const it = state.shopping.find((i) => i.id === id);
  if (!it) return;
  it.checked = checked; it.checkedAt = checked ? Date.now() : 0;
  save(); render();
}

function renderHome() {
  const todo = state.shopping.filter((i) => !i.checked);
  const done = state.shopping.filter((i) => i.checked).sort((a, b) => b.checkedAt - a.checkedAt).slice(0, 16);
  $('#view-home').innerHTML = `
    <h1>사야 할 것 <small>${todo.length}개</small></h1>
    ${cloud && !cloud.user ? '<button class="ghost cloud-hint" data-login="1">🔗 로그인하면 다른 기기와 목록을 함께 써요</button>' : ''}
    <form class="add-row" id="addForm">
      <input id="addInput" placeholder="직접 입력 (쉼표로 여러 개)" autocomplete="off">
      <button class="primary">추가</button>
    </form>
    ${todo.length ? `<div class="shop-grid">${todo.map((i) => `
      <div class="shop-item" data-check="${i.id}">
        <span class="box"></span><span class="name">${esc(i.name)}</span>
        <button class="del" data-del="${i.id}" aria-label="삭제">✕</button>
      </div>`).join('')}</div>`
      : `<div class="empty">살 것이 없어요. "요리야, 우유 추가해줘"라고 말해보세요.</div>`}
    ${done.length ? `
      <div class="section-title">최근에 산 것 · 누르면 다시 추가 <button class="link" id="clearDone">기록 지우기</button></div>
      <div class="chips">${done.map((i) => `<button class="chip" data-uncheck="${i.id}">${esc(i.name)}</button>`).join('')}</div>` : ''}
  `;
}

/* ---------------- 레시피 고르기 ---------------- */
const selected = new Set();
let libCat = 'all'; // 'all' | 'fav' | 분류 이름

function renderLibrary() {
  const inSession = new Set(state.session.items.map((i) => i.rid));
  const sorted = [...state.recipes].sort((a, b) => (b.favorite - a.favorite) || (b.lastUsed - a.lastUsed) || a.title.localeCompare(b.title, 'ko'));
  const n = state.session.items.length;
  const cats = allCategories().filter((c) => sorted.some((r) => catOf(r) === c));
  if (libCat !== 'all' && libCat !== 'fav' && !cats.includes(libCat)) libCat = 'all';
  const favCount = sorted.filter((r) => r.favorite).length;
  const card = (r) => `
        <div class="recipe-card ${selected.has(r.id) ? 'selected' : ''}" data-pick="${r.id}">
          <span class="sel-mark">${selected.has(r.id) ? '✓' : ''}</span>
          <h3>${r.favorite ? '★ ' : ''}${esc(r.title)}</h3>
          ${inSession.has(r.id) ? '<div class="in-session">● 요리 중</div>' : ''}
          <button class="edit" data-edit="${r.id}" aria-label="편집">✎</button>
        </div>`;
  const newCard = `<button class="recipe-card new" data-import="1">🔗 주소로 등록</button><button class="recipe-card new" data-edit="new">＋ 직접 입력</button>`;
  if (!sorted.length) {
    $('#view-library').innerHTML = `
      <h1>무엇을 만들까요?</h1>
      <div class="empty">아직 레시피가 없어요. 레시피 주소를 넣거나 직접 입력해서 만들어 보세요.</div>
      <div class="recipe-grid" style="margin-top:14px">${newCard}</div>`;
    return;
  }
  let body;
  if (libCat === 'all') {
    // 전체: 분류마다 제목을 달고 나눠 보여준다
    body = cats.map((c) => `
      <h2 class="cat-title">${esc(c)} <small>${sorted.filter((r) => catOf(r) === c).length}</small></h2>
      <div class="recipe-grid">${sorted.filter((r) => catOf(r) === c).map(card).join('')}</div>`).join('')
      + `<div class="recipe-grid" style="margin-top:14px">${newCard}</div>`;
  } else {
    const list = libCat === 'fav' ? sorted.filter((r) => r.favorite) : sorted.filter((r) => catOf(r) === libCat);
    body = `<div class="recipe-grid">${list.map(card).join('')}${newCard}</div>`;
  }
  const chip = (key, label, count) => `<button class="cat-chip ${libCat === key ? 'active' : ''}" data-cat="${esc(key)}">${esc(label)}${count != null ? ` <small>${count}</small>` : ''}</button>`;
  $('#view-library').innerHTML = `
    <div class="lib-head"><h1>무엇을 만들까요? <small>여러 개를 골라 함께 요리할 수 있어요</small></h1><button class="ghost" data-import="1">🔗 주소로 등록</button></div>
    ${n ? `<button class="ghost" data-go="session" style="margin-bottom:12px">← 요리 중인 ${n}개로 돌아가기</button>` : ''}
    <div class="cat-bar">
      ${chip('all', '전체', sorted.length)}
      ${favCount ? chip('fav', '★ 즐겨찾기', favCount) : ''}
      ${cats.map((c) => chip(c, c, sorted.filter((r) => catOf(r) === c).length)).join('')}
    </div>
    <div class="lib-body">${body}</div>
    ${selected.size ? `
      <div class="select-bar">
        <b>${selected.size}개 선택</b>
        <button class="link" style="color:#cfc4b8" id="clearSel">선택 해제</button>
        <span class="spacer"></span>
        <button class="primary" id="openPrep">재료 확인하고 ${n ? '요리에 추가' : '요리 시작'}</button>
      </div>` : ''}
  `;
}

function startCooking(ids) {
  let added = 0;
  for (const rid of ids) {
    if (state.session.items.some((i) => i.rid === rid)) continue;
    state.session.items.push({ rid, step: 0, timerEnd: null, timerTotal: 0, alarm: false });
    const r = recipeById(rid); if (r) r.lastUsed = Date.now();
    added++;
  }
  if (added) state.session.focus = state.session.items.length - added;
  selected.clear();
  go('session');
  return added;
}

function openPrep() {
  const ids = [...selected];
  const items = [];
  for (const id of ids) {
    const r = recipeById(id);
    r.ingredients.forEach((ing) => items.push({ ing, from: r.title }));
  }
  $('#prepList').innerHTML = items.length
    ? items.map((x, i) => `<button type="button" class="prep-item" data-i="${i}">${esc(x.ing)}<small>${esc(x.from)}</small></button>`).join('')
    : '<div class="empty">등록된 재료가 없어요.</div>';
  const dlg = $('#prepDlg');
  dlg.onclose = () => {
    if (dlg.returnValue !== 'start') return;
    const missing = $$('.prep-item.missing', dlg).map((b) => ingredientName(items[+b.dataset.i].ing));
    if (missing.length) { addShopping(missing); toast(`장보기에 ${missing.length}개 추가했어요`); }
    startCooking(ids);
  };
  dlg.returnValue = '';
  dlg.showModal();
}
/** "돼지고기 200g" → "돼지고기", "신김치 2컵" → "신김치" */
function ingredientName(ing) {
  return ing.replace(/\s*[\d½¼/.~]+.*$/, '').replace(/\s*(약간|조금|반\s*(개|모|대)?|한\s*줌)$/, '').trim() || ing;
}

/* ---------------- 레시피 편집 ---------------- */
function markCatChips() {
  const v = $('#editorForm').category.value.trim();
  $$('#catChips [data-setcat]').forEach((b) => b.classList.toggle('active', b.dataset.setcat === v));
}
/** draft: 주소로 등록할 때 미리 채워 둘 내용 */
function openEditor(id, draft) {
  // 새 레시피는 지금 보고 있는 분류로 시작한다
  const startCat = libCat !== 'all' && libCat !== 'fav' ? libCat : '';
  const r = id === 'new' ? { title: '', ingredients: [], steps: [], favorite: libCat === 'fav', category: startCat, ...draft } : recipeById(id);
  const f = $('#editorForm');
  f.title.value = r.title; f.ingredients.value = r.ingredients.join('\n'); f.steps.value = r.steps.join('\n'); f.favorite.checked = !!r.favorite;
  f.category.value = r.category || '';
  $('#catChips').innerHTML = allCategories().map((c) => `<button type="button" class="cat-chip" data-setcat="${esc(c)}">${esc(c)}</button>`).join('');
  f.category.oninput = markCatChips;
  markCatChips();
  $('#editorTitle').textContent = draft ? '확인하고 저장하세요' : id === 'new' ? '새 레시피' : '레시피 편집';
  $('#editorNote').textContent = draft?.note || '';
  $('#deleteRecipe').hidden = id === 'new';
  $('#deleteRecipe').onclick = async () => {
    if (!(await ask(`'${r.title}' 레시피를 삭제할까요?`, '삭제'))) return;
    state.recipes = state.recipes.filter((x) => x.id !== id);
    if (r.shared) state.deletedShared = [...(state.deletedShared || []), id];
    state.session.items = state.session.items.filter((i) => i.rid !== id);
    selected.delete(id);
    save(); $('#editorDlg').close(); render();
  };
  const dlg = $('#editorDlg');
  dlg.onclose = () => {
    if (dlg.returnValue !== 'save') return;
    const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
    const data = { title: f.title.value.trim(), ingredients: lines(f.ingredients.value), steps: lines(f.steps.value), favorite: f.favorite.checked };
    if (!data.title) return;
    // 분류를 비워 두면 이름으로 짐작한다
    data.category = f.category.value.trim() || guessCategory(data.title);
    if (id === 'new') state.recipes.push({ id: uid(), lastUsed: 0, source: r.source || '', ...data });
    else if (recipeById(id)) Object.assign(recipeById(id), data);
    else state.recipes.push({ ...r, ...data }); // 고치는 사이 다른 기기에서 지운 경우
    save(); render();
  };
  dlg.returnValue = '';
  dlg.showModal();
}

/* ---------------- 요리 세션 ---------------- */
/** 진행 중인 요리에서 레시피가 지워진 것을 뺀다 (다른 기기에서 지우면 생긴다). 남아 있으면 음성 명령과 타이머가 오류로 멈춘다 */
function pruneSession() {
  const S = state.session, now = S.items[S.focus];
  const items = S.items.filter((i) => recipeById(i.rid));
  if (items.length === S.items.length) return;
  S.items = items;
  S.focus = Math.max(0, items.indexOf(now));
  save();
  $('#sessionBadge').hidden = !items.length; $('#sessionBadge').textContent = items.length;
}

function renderSession() {
  const S = state.session;
  pruneSession();
  if (!S.items.length) {
    $('#view-session').innerHTML = `<div class="empty" style="margin:auto">진행 중인 요리가 없어요.<br><br><button class="primary" data-go="library">레시피 고르기</button></div>`;
    return;
  }
  S.focus = Math.min(Math.max(0, S.focus), S.items.length - 1);
  const n = Math.min(S.items.length, 3);
  $('#view-session').innerHTML = `
    <div class="cols" style="--n:${n}">
      ${S.items.map((it, idx) => colHtml(it, idx)).join('')}
    </div>
    <div class="session-foot">
      <span>${S.items.length > 3 ? '◀ 옆으로 밀어서 다른 요리 보기 ▶' : '요리를 누르면 음성 명령 대상이 돼요'}</span>
      <span><button class="ghost" data-go="library">＋ 요리 추가</button>
      <button class="ghost" id="endSession">모두 끝내기</button></span>
    </div>`;
  $$('.col', $('#view-session')).forEach(scrollToCurrent);
  updateTimers();
}

function colHtml(it, idx) {
  const r = recipeById(it.rid);
  const finished = it.step >= r.steps.length;
  return `
  <section class="col ${idx === state.session.focus ? 'focused' : ''} ${it.alarm ? 'alarm' : ''}" data-col="${idx}">
    <header class="col-head">
      <span class="num">${idx + 1}</span>
      <h2>${esc(r.title)}</h2>
      <span class="prog">${Math.min(it.step + 1, r.steps.length)}/${r.steps.length}</span>
      <button class="ings-btn" data-ings="${idx}">재료</button>
      <button class="x" data-remove="${idx}" aria-label="이 요리 빼기">✕</button>
    </header>
    <div class="timer-bar" data-timer="${idx}"></div>
    <div class="ings-pop" data-ings="${idx}"><b>재료</b> ${esc(r.ingredients.join(' · '))}<span class="close">닫기 ✕</span></div>
    <ol class="steps">
      ${r.steps.map((s, i) => `<li class="step ${i < it.step ? 'done' : i === it.step ? 'current' : i <= it.step + 2 ? 'next' : ''}" data-step="${idx}:${i}"><span class="n">${i + 1}</span><span>${esc(s)}</span></li>`).join('')}
      ${finished ? '<li class="finished">완성! 🎉</li>' : ''}
    </ol>
    <footer class="col-foot">
      <button data-prev="${idx}">◀ 이전</button>
      ${finished ? `<button class="next" data-remove="${idx}">요리 빼기</button>` : `<button class="next" data-next="${idx}">다음 ▶</button>`}
    </footer>
  </section>`;
}

function scrollToCurrent(col) {
  const list = $('.steps', col);
  const cur = $('.step.current', col) || $('.finished', col);
  // 지금 단계를 맨 위에 붙여서, 그 아래로 다음 단계들이 최대한 많이 보이게 한다
  if (list && cur) list.scrollTop = cur.offsetTop - list.offsetTop - 4;
}

function setFocus(idx, scroll = true) {
  const S = state.session;
  if (idx < 0 || idx >= S.items.length) return false;
  S.focus = idx; save();
  $$('.col').forEach((c) => c.classList.toggle('focused', +c.dataset.col === idx));
  if (scroll) $(`.col[data-col="${idx}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  return true;
}

function moveStep(idx, delta, announce = false) {
  const it = state.session.items[idx];
  if (!it) return false;
  const r = recipeById(it.rid);
  it.step = Math.max(0, Math.min(r.steps.length, it.step + delta));
  state.session.focus = idx;
  save(); renderSession(); setFocus(idx);
  if (announce) readStep(idx);
  return true;
}
function readStep(idx) {
  const it = state.session.items[idx];
  if (!it) return;
  speak(stepText(it));
}
function stepText(it) {
  const r = recipeById(it.rid);
  return it.step >= r.steps.length ? `${r.title} 완성이에요.` : `${r.title}, ${it.step + 1}단계. ${r.steps[it.step]}`;
}

function startTimer(idx, sec) {
  const it = state.session.items[idx];
  if (!it || !sec) return false;
  it.timerEnd = Date.now() + sec * 1000; it.timerTotal = sec; it.alarm = false;
  save(); renderSession();
  return true;
}
function cancelTimer(idx) {
  const it = state.session.items[idx];
  if (!it) return false;
  it.timerEnd = null; it.alarm = false;
  save(); renderSession();
  return true;
}

function updateTimers() {
  pruneSession();
  const S = state.session;
  S.items.forEach((it, idx) => {
    const r = recipeById(it.rid);
    const bar = $(`[data-timer="${idx}"]`);
    if (it.timerEnd) {
      const left = (it.timerEnd - Date.now()) / 1000;
      if (left <= 0 && !it.alarm) {
        it.alarm = true; save();
        beep(988, 0.25, 4);
        speak(`${r.title} 타이머가 끝났어요.`);
        $(`.col[data-col="${idx}"]`)?.classList.add('alarm');
        // 장보기 화면 등 다른 화면에서는 어느 요리인지 글로도 알린다
        if (state.view !== 'session') toast(`⏰ ${r.title} 타이머 끝!`, 6000);
        setFocus(idx); // 알람이 울린 요리를 명령 대상으로 → "타이머 꺼"만 말해도 꺼진다
      }
      if (bar) bar.innerHTML = left > 0
        ? `<span class="time">⏱ ${fmt(left)}</span><button class="cancel" data-cancel="${idx}">취소</button>`
        : `<span class="time done">⏰ 시간 됐어요!</span><button class="start" data-cancel="${idx}" style="flex:none">확인</button>`;
    } else if (bar) {
      const sec = it.step < r.steps.length ? stepTimer(r.steps[it.step]) : 0;
      // 타이머가 없는 단계에서는 줄을 비워 숨긴다 (단계 목록 공간을 넓히려고)
      const html = sec ? `<button class="start" data-start="${idx}:${sec}">⏱ ${fmtKo(sec)} 타이머 시작</button>` : '';
      if (bar.dataset.html !== html) { bar.innerHTML = html; bar.dataset.html = html; }
      return;
    }
    if (bar) bar.dataset.html = '';
  });
}
setInterval(updateTimers, 500);

/* ---------------- 음성 명령 해석 ---------------- */
function runCommand(raw) {
  pruneSession();
  const t = raw.replace(/[.?!]/g, ' ').trim();
  const n = nospace(t);
  if (!n) return false;
  const S = state.session;

  // 1) 화면 이동
  if (/^(장보기|쇼핑|살거|살것|홈)(화면|목록)?(보여줘|열어줘|으로|로)?(가자|가줘)?$/.test(n) || /장보기(화면|목록)(보여|열어|으로|로)/.test(n)) { go('home'); return 'ok'; }
  if (/(요리|레시피)(화면|목록|보관함)?(보여|열어|으로|로|가자|가줘)|^요리화면$|^레시피$/.test(n) && !/(추가|하자|만들자)/.test(n)) { go('cook'); return 'ok'; }

  // 2) 장보기 추가: "우유랑 대파 추가해줘", "계란 사야 돼"
  let m = t.match(/^(.*?)\s*(을|를)?\s*(장보기\s*(목록)?에|목록에)?\s*(추가|사야|적어|넣어)/);
  if (m && m[1].trim() && !/타이머/.test(n)) {
    const names = splitItems(m[1]);
    // 레시피 이름이면 요리에 추가로 처리 ("제육볶음 추가")
    const recs = matchRecipes(nospace(m[1]));
    if (recs.length && recs.length === names.length && /추가/.test(m[5])) {
      const k = startCooking(recs.map((r) => r.id));
      toast(k ? `${recs.map((r) => r.title).join(', ')} 요리를 시작해요` : '이미 요리 중이에요');
      return 'ok';
    }
    const added = addShopping(names);
    toast(added.length ? `🛒 ${added.join(', ')} 추가` : '이미 목록에 있어요');
    if (added.length) speak(`${added.join(', ')} 추가했어요.`);
    return 'ok';
  }
  // 3) 장보기 체크: "우유 샀어"
  m = t.match(/^(.*?)\s*(샀어|샀다|샀음|샀고|체크|지워)/);
  if (m && m[1].trim()) {
    const names = splitItems(m[1]);
    const hits = [];
    for (const nm of names) {
      const it = state.shopping.find((i) => !i.checked && (nospace(i.name).includes(nospace(nm)) || nospace(nm).includes(nospace(i.name))));
      if (it) { it.checked = true; it.checkedAt = Date.now(); hits.push(it.name); }
    }
    save(); render();
    toast(hits.length ? `✓ ${hits.join(', ')} 체크` : '목록에서 찾지 못했어요');
    return 'ok';
  }

  // 4) 요리 시작: "김치찌개랑 계란말이 하자"
  if (/(하자|만들자|할래|시작하자|요리하자|해먹자|먹자)$/.test(n)) {
    const recs = matchRecipesLoose(t);
    if (recs.length) {
      startCooking(recs.map((r) => r.id));
      speak(`${recs.map((r) => r.title).join(', ')} 시작할게요.`);
      return 'ok';
    }
  }

  // 5) 요리 중 명령
  if (!S.items.length) return false;

  // 모든 타이머: "타이머 다 알려줘", "타이머 모두 꺼"
  if (/타이머/.test(n) && /(전부|모든|모두|전체|다알려|다얼마|다남|다말해|다읽어|다꺼|다취소)/.test(n)) {
    if (/(취소|꺼|끄|멈춰|정지|그만)/.test(n)) {
      const k = S.items.filter((x) => x.timerEnd).length;
      S.items.forEach((x) => { x.timerEnd = null; x.alarm = false; });
      save(); if (state.view === 'session') renderSession();
      toast(k ? `타이머 ${k}개를 모두 껐어요` : '켜진 타이머가 없어요');
      return 'ok';
    }
    readAllTimers();
    return 'ok';
  }

  const target = findTarget(n);
  if (target.ambiguous) {
    const names = target.ambiguous.map((i) => recipeById(S.items[i].rid).title).join(', ');
    toast(`어느 요리인지 헷갈려요: ${names}`, 4000);
    speak(`${names} 중에 어느 요리인지 이름을 조금 더 말해 주세요.`);
    return 'ok';
  }
  let idx = target.idx;
  const rest = target.rest;
  const cookCmd = /(타이머|다음|넘겨|다했어|다됐어|이전|뒤로|전단계|다시|읽어|뭐였지|뭐라고|재료|얼마|남았|오른쪽|왼쪽|완성)/.test(rest);
  if (cookCmd && state.view !== 'session') go('session');

  if (/타이머|얼마|남았/.test(rest)) {
    if (/(취소|꺼|끄|멈춰|정지|그만|확인)/.test(rest)) {
      // 이름 없이 "타이머 꺼"라고 하면 울리고 있는 알람부터 끈다
      const ringing = S.items.map((x, i) => (x.alarm ? i : -1)).filter((i) => i >= 0);
      if (target.implicit && ringing.length) {
        ringing.forEach((i) => { S.items[i].timerEnd = null; S.items[i].alarm = false; });
        save(); renderSession(); setFocus(ringing[0]);
        toast(`${ringing.map((i) => recipeById(S.items[i].rid).title).join(', ')} 알람을 껐어요`);
        return 'ok';
      }
      cancelTimer(idx); toast(`${recipeById(S.items[idx].rid).title} 타이머 취소`); return 'ok';
    }
    const it = S.items[idx], r = recipeById(it.rid);
    if (/(얼마|남았)/.test(rest)) {
      if (it.timerEnd && it.timerEnd > Date.now()) speak(`${r.title} ${fmtKo((it.timerEnd - Date.now()) / 1000)} 남았어요.`);
      else speak(`${r.title}에는 켜진 타이머가 없어요.`);
      return 'ok';
    }
    const sec = parseDuration(rest) || (it.step < r.steps.length ? stepTimer(r.steps[it.step]) : 0);
    if (!sec) { toast('몇 분인지 말해주세요. 예: "타이머 5분"'); return 'ok'; }
    startTimer(idx, sec); setFocus(idx);
    speak(`${r.title} ${fmtKo(sec)} 타이머 시작.`);
    return 'ok';
  }
  const it = S.items[idx], r = recipeById(it.rid);
  if (/재료/.test(rest)) { setFocus(idx); speak(`${r.title} 재료는 ${r.ingredients.join(', ')} 이에요.`); return 'ok'; }
  if (/(다음|넘겨|다했어|다됐어)/.test(rest)) { moveStep(idx, 1, true); return 'ok'; }
  if (/(이전|뒤로|전단계)/.test(rest)) { moveStep(idx, -1, true); return 'ok'; }
  if (/(다시|읽어|뭐였지|뭐라고|몇단계)/.test(rest)) { setFocus(idx); readStep(idx); return 'ok'; }
  if (/완성/.test(rest)) { it.step = r.steps.length; save(); renderSession(); setFocus(idx); speak(`${r.title} 완성!`); return 'ok'; }
  if (/오른쪽/.test(rest)) { setFocus(Math.min(S.focus + 1, S.items.length - 1)); return 'ok'; }
  if (/왼쪽/.test(rest)) { setFocus(Math.max(S.focus - 1, 0)); return 'ok'; }
  if (!target.implicit) { go('session'); setFocus(idx); readStep(idx); return 'ok'; }
  return false;
}

function splitItems(s) {
  return s.replace(/(장보기|목록)(에|좀)?/g, ' ').replace(/\s(좀)\s?/g, ' ')
    .split(/\s*(?:,|이랑|랑|하고|그리고|및)\s*/)
    .map((x) => x.trim().replace(/(을|를)$/, '').trim())
    .filter(Boolean);
}
/** 레시피 이름을 그대로 말했을 때만 (장보기 "계란 추가"와 헷갈리지 않도록) */
function matchRecipes(n) {
  return state.recipes.filter((r) => n.includes(nospace(r.title)));
}

/** a와 b에 함께 들어 있는 가장 긴 연속 글자 (a 쪽 글자를 돌려준다) */
function commonPart(a, b) {
  let best = 0, end = 0;
  const dp = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    for (let j = b.length; j >= 1; j--) {
      dp[j] = a[i - 1] === b[j - 1] ? dp[j - 1] + 1 : 0;
      if (dp[j] > best) { best = dp[j]; end = i; }
    }
  }
  return a.slice(end - best, end);
}
// 이름을 비교할 때 빼는 명령어 (이 말들이 요리 이름과 겹쳐 잘못 고르지 않도록)
const CMD_WORDS = /(타이머|다음|넘겨|다했어|다됐어|이전|뒤로|전단계|다시|읽어줘|읽어|뭐였지|뭐라고|몇단계|재료|뭐야|얼마|남았어|남았|취소|꺼줘|꺼|멈춰|정지|그만|확인|오른쪽|왼쪽|완성|시작|해줘|줘)/g;

/**
 * 이름의 일부만 말해도 그 요리를 찾는다 ("덮밥 다음", "찌개 타이머 5분").
 * 두 글자 이상 겹치는 부분이 가장 긴 요리를 고르고, 똑같이 겹치면 헷갈린다고 알린다.
 * @returns {{idx:number, part:string}|{ambiguous:number[]}|null}
 */
function bestNameMatch(n, titles) {
  const probe = n.replace(CMD_WORDS, ' ');
  let best = [], bestLen = 1;
  titles.forEach((title, i) => {
    // 명령어를 뺀 조각마다 비교해서, 명령어를 사이에 두고 글자가 이어 붙는 일을 막는다
    let part = '';
    for (const piece of probe.split(' ')) {
      const p = commonPart(piece, nospace(title));
      if (p.length > part.length) part = p;
    }
    if (part.length > bestLen) { best = [{ idx: i, part }]; bestLen = part.length; }
    else if (part.length === bestLen) best.push({ idx: i, part });
  });
  if (!best.length) return null;
  if (best.length === 1) return best[0];
  return { ambiguous: best.map((b) => b.idx) };
}

/** "덮밥이랑 찌개 하자"처럼 여러 요리의 이름 일부로 레시피를 찾는다 */
function matchRecipesLoose(text) {
  const titles = state.recipes.map((r) => r.title);
  const found = [];
  const parts = nospace(text).replace(/(하자|만들자|할래|시작하자|요리하자|해먹자|먹자)$/, '').split(/,|이랑|랑|하고|그리고|및/);
  for (const part of parts) {
    if (!part) continue;
    const exact = state.recipes.filter((r) => part.includes(nospace(r.title)));
    if (exact.length) { found.push(...exact); continue; }
    const m = bestNameMatch(part, titles);
    if (m && !m.ambiguous) found.push(state.recipes[m.idx]);
  }
  return [...new Set(found)];
}

function findTarget(n) {
  const S = state.session;
  const ords = [[/(첫번째|첫째|1번)/, 0], [/(두번째|둘째|2번)/, 1], [/(세번째|셋째|3번)/, 2], [/(네번째|넷째|4번)/, 3], [/(다섯번째|5번)/, 4]];
  for (const [re, i] of ords) if (re.test(n) && S.items[i]) return { idx: i, rest: n.replace(re, '') };
  const titles = S.items.map((it) => recipeById(it.rid).title);
  // 이름 전체를 말했으면 그게 우선
  let full = -1, len = 0;
  titles.forEach((t, i) => { const tn = nospace(t); if (n.includes(tn) && tn.length > len) { full = i; len = tn.length; } });
  if (full >= 0) return { idx: full, rest: n.replace(nospace(titles[full]), '') };
  const m = bestNameMatch(n, titles);
  if (m?.ambiguous) {
    // 헷갈리는 후보 중에 지금 선택된 요리가 있으면 그걸로
    if (m.ambiguous.includes(S.focus)) return { idx: S.focus, rest: n };
    return { ambiguous: m.ambiguous };
  }
  if (m) return { idx: m.idx, rest: n.replace(m.part, '') };
  return { idx: S.focus, rest: n, implicit: true };
}

function readAllTimers() {
  const S = state.session, now = Date.now();
  const lines = [];
  S.items.forEach((it) => {
    if (!it.timerEnd) return;
    const title = recipeById(it.rid).title;
    lines.push(it.timerEnd > now ? `${title} ${fmtKo((it.timerEnd - now) / 1000)}` : `${title} 시간 끝남`);
  });
  if (!lines.length) { speak('켜진 타이머가 없어요.'); toast('켜진 타이머가 없어요'); return; }
  toast('⏱ ' + lines.join(' · '), 6000);
  speak(lines.join(', ') + ' 남았어요.');
}

/* ---------------- 음성 인식 ---------------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const IS_ANDROID = /Android/i.test(navigator.userAgent);
let rec = null, wantListen = false, listening = false, awakeUntil = 0, restartTimer;
// 진단용 (설정 화면에 보여준다)
const voiceDiag = { starts: 0, results: 0, revived: 0, lastHeard: '', lastError: '', lastErrorAt: 0, log: [] };
function voiceLog(what) {
  voiceDiag.log.push(`${new Date().toTimeString().slice(0, 8)} ${what}`);
  if (voiceDiag.log.length > 20) voiceDiag.log.shift();
}

/* 호출어 비교: 소리가 같은 모음을 하나로 본다.
   "대지야"는 인식기가 "돼지야", "데지야", "대지아"로 적기 쉬워서 글자 그대로 비교하면 거의 안 맞는다. */
const VOWEL_GROUP = { 5: 1, 10: 1, 11: 1, 15: 1, 3: 1, 7: 1, 2: 0, 6: 4 }; // ㅔㅙㅚㅞㅒㅖ→ㅐ, ㅑ→ㅏ, ㅕ→ㅓ
function soundKey(ch) {
  const c = ch.charCodeAt(0) - 0xac00;
  if (c < 0 || c > 11171) return ch;
  const L = Math.floor(c / 588), V = Math.floor((c % 588) / 28), T = c % 28;
  return String.fromCharCode(0xac00 + (L * 21 + (VOWEL_GROUP[V] ?? V)) * 28 + T);
}
/** text 안에서 호출어를 찾아 그 뒤의 말을 돌려준다. 없으면 null */
function stripWake(text) {
  const wake = nospace(state.settings.wakeName || '요리야').split('').map(soundKey).join('');
  const chars = [], pos = [];
  [...text].forEach((ch, i) => { if (!/\s/.test(ch)) { chars.push(soundKey(ch)); pos.push(i); } });
  const at = chars.join('').indexOf(wake);
  if (at < 0) return null;
  const endPos = pos[at + wake.length - 1];
  return [...text].slice(endPos + 1).join('').replace(/^[\s,.!?]+/, '');
}

const VOICE_ERRORS = {
  'not-allowed': '마이크 권한이 꺼져 있어요. 주소창 왼쪽 자물쇠 → 권한 → 마이크를 허용해 주세요.',
  'service-not-allowed': '음성 인식을 쓸 수 없어요. Chrome 설정 → 사이트 설정 → 마이크를 확인해 주세요.',
  'audio-capture': '마이크를 찾지 못했어요. 다른 앱이 마이크를 쓰고 있는지 확인해 주세요.',
  'network': '음성 인식 서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.',
  'language-not-supported': '이 기기에서 한국어 음성 인식을 쓸 수 없어요. "Google 음성 인식 및 합성" 앱을 확인해 주세요.',
};

/* 음성 인식기는 끝났다는 신호(end)를 안 보내거나, 다시 켜기에 실패한 채 멈추는 일이 있다(특히 안드로이드 태블릿).
   그래서 마지막 신호가 온 때를 적어 두고, 너무 오래 조용하면 인식기를 새로 만든다. */
let starting = false;      // 켜 달라고 했고 아직 start 신호를 못 받음
let recEventAt = 0;        // 마지막 신호가 온 때
let recPatience = 0;       // 다음 신호를 기다려 주는 시간(ms). 0이면 끝없이 기다린다
let failedStarts = 0;      // 잇달아 켜지지 않은 횟수. 느린 기기일 수 있으니 그만큼 더 오래 기다린다
let deafSince = 0;         // 듣지 못하고 있는 때부터 (화면에 사실대로 보여주려고)
let partialText = '';      // 아직 끝나지 않은 말. 끝맺음 없이 인식이 끊겨도 잃어버리지 않게 둔다
let finalText = '';        // 이번 듣기에서 이미 처리한 말 (같은 말이 또 와도 두 번 실행하지 않게)
let freshWake = 0;         // 호출어만 들은 때 → 다시 듣기 시작한 때부터 시간을 잰다

function ensureRec() {
  if (rec || !SR) return;
  const r = rec = new SR();
  r.lang = 'ko-KR';
  // 안드로이드 Chrome은 continuous 모드에서 결과가 중복되거나 멈추는 일이 있어, 한 마디씩 듣고 다시 시작한다
  r.continuous = !IS_ANDROID;
  // 말하는 도중의 글자도 받아서 화면에 보여준다 (마이크가 듣고 있는지 바로 알 수 있게). 명령은 끝난 말로만 실행한다.
  r.interimResults = true;
  r.maxAlternatives = 3;
  const on = (name, patience, fn) => {
    r['on' + name] = (e) => {
      if (r !== rec) return; // 버린 인식기가 뒤늦게 보낸 신호
      recEventAt = Date.now(); recPatience = IS_ANDROID ? patience : 0;
      // start 신호 없이 소리나 결과부터 오는 기기도 있다. 그것도 켜진 것으로 본다
      if (!/^(end|error|audioend)$/.test(name)) { starting = false; listening = true; failedStarts = 0; }
      if (name !== 'result') voiceLog(name + (e?.error ? ` ${e.error}` : ''));
      fn?.(e);
    };
  };
  on('start', 15000, () => {
    partialText = finalText = ''; voiceDiag.starts++;
    if (Date.now() - freshWake < 20000) stayAwake(8000);
    freshWake = 0; updateMic();
  });
  on('audiostart', 15000);
  on('speechstart', 15000);
  on('speechend', 5000);
  on('audioend', 5000);
  on('end', 0, () => {
    starting = listening = false; updateMic();
    if (wantListen && !speaking) { clearTimeout(restartTimer); restartTimer = setTimeout(safeStart, 250); }
    takePartial();
  });
  on('error', 5000, (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return; // 조용했거나 우리가 멈춘 것
    voiceDiag.lastError = e.error; voiceDiag.lastErrorAt = Date.now();
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'language-not-supported') {
      wantListen = false; updateMic();
    }
    toast(VOICE_ERRORS[e.error] || `음성 인식 오류: ${e.error}`, 6000);
  });
  on('result', 5000, (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      let alts = [...e.results[i]].map((a) => a.transcript.trim()).filter(Boolean);
      if (!e.results[i].isFinal) {
        const partial = alts[0];
        if (!partial || (finalText && nospace(finalText).startsWith(nospace(partial)))) continue;
        partialText = partial;
        showHeard(`${partial} …`, false);
        // 호출어가 들리면 말이 끝나기 전에 바로 반응한다
        if (state.settings.wakeWord && stripWake(partial) !== null) showWake();
        // 기다리는 시간 안에 말을 시작했으면, 말이 끝날 때까지 더 기다린다
        const left = awakeUntil - Date.now();
        if (left > 0 && left < 5000) stayAwake(5000);
        continue;
      }
      if (!alts.length && partialText) alts = [partialText]; // 끝맺음이 빈 채로 오는 기기가 있다
      partialText = '';
      if (IS_ANDROID) {
        recPatience = 2500; // 한 마디가 끝났으니 곧 end가 와야 한다
        if (!alts.length || (finalText && nospace(finalText) === nospace(alts[0]))) continue;
        finalText = alts[0];
      }
      voiceDiag.results++; voiceLog(`들음 “${alts[0] || ''}”`);
      handleUtterance(alts);
    }
  });
}
/** 끝맺음 없이 끊긴 말이 있으면 그 말로 실행한다 */
function takePartial() {
  const text = partialText;
  partialText = '';
  if (text && wantListen && !speaking) { voiceLog(`끊긴 말 “${text}”`); handleUtterance([text]); }
}
function safeStart() {
  if (!rec || listening || starting || speaking || !wantListen) return;
  starting = true; recEventAt = Date.now(); recPatience = 8000 * 2 ** Math.min(failedStarts, 2); // 8초 → 16초 → 32초
  try { rec.start(); } catch (e) { voiceLog(`켜기 실패 ${e.name || ''}`); reviveRec(); }
}
function pauseRecognition() { partialText = ''; if (rec && (listening || starting)) try { rec.abort(); } catch (_) {} }
function resumeRecognition() { if (wantListen) { clearTimeout(restartTimer); restartTimer = setTimeout(safeStart, 300); } }
/** 멈춘 인식기를 버리고 새로 만든다 */
function reviveRec() {
  const old = rec;
  if (!listening) failedStarts++;
  rec = null; starting = listening = false;
  try { old?.abort(); } catch (_) {}
  voiceDiag.revived++; voiceLog('멈춰서 다시 만듦');
  ensureRec(); recEventAt = Date.now(); recPatience = 0; updateMic();
  clearTimeout(restartTimer); restartTimer = setTimeout(safeStart, 700);
  takePartial();
}
setInterval(() => {
  updateMic();
  if (!rec || !wantListen || speaking || document.visibilityState !== 'visible') return;
  const quiet = Date.now() - recEventAt;
  if (!listening && !starting) { if (quiet > 2000) safeStart(); } // 다시 켜기를 놓쳤다
  else if (recPatience && quiet > recPatience) reviveRec();
}, 500);

function toggleListening() {
  if (!SR) { toast('이 브라우저는 음성 인식을 지원하지 않아요. 안드로이드 Chrome에서 열어주세요.', 4000); return; }
  wantListen = !wantListen;
  if (wantListen) { ensureRec(); safeStart(); beep(660, 0.08); }
  else { awakeUntil = freshWake = 0; clearTimeout(restartTimer); pauseRecognition(); }
  updateMic();
}

function updateMic() {
  const b = $('#micBtn');
  const awake = state.settings.wakeWord && Date.now() < awakeUntil;
  // 한 마디마다 껐다 켜는 짧은 틈은 빼고, 정말로 듣지 못하고 있으면 사실대로 보여준다
  if (!wantListen || speaking || listening) deafSince = 0;
  else deafSince = deafSince || Date.now();
  const deaf = deafSince && Date.now() - deafSince > 1500;
  b.classList.toggle('on', wantListen);
  b.classList.toggle('awake', wantListen && awake);
  b.classList.toggle('speaking', speaking);
  $('#micLabel').textContent = !wantListen ? '음성 꺼짐'
    : speaking ? '말하는 중'
    : deaf ? (failedStarts ? '마이크가 안 켜져요' : '마이크 켜는 중…')
    : awake ? '말씀하세요'
    : state.settings.wakeWord ? `"${state.settings.wakeName}" 대기` : '듣는 중';
}

function showHeard(text, ok) {
  const h = $('#heard');
  h.textContent = `“${text}”`;
  h.classList.toggle('ok', !!ok);
}

/* 호출어를 알아들었을 때: 화면 가운데에 크게 띄우고, 소리와 진동으로도 알린다 */
let wakeShownAt = 0, wakeHideTimer;
function showWake(command) {
  const o = $('#wakeOverlay');
  const fresh = Date.now() - wakeShownAt > 1500; // 같은 말에 여러 번 반응하지 않게
  wakeShownAt = Date.now();
  $('#wakeText').textContent = command ? `“${command}”` : '네! 말씀하세요';
  o.classList.toggle('cmd', !!command);
  o.hidden = false;
  if (fresh && !command) { beep(880, 0.12); beep(1320, 0.12); navigator.vibrate?.(120); }
  clearTimeout(wakeHideTimer);
  wakeHideTimer = setTimeout(() => (o.hidden = true), command ? 1800 : 8000);
}
function showThinking() {
  const o = $('#wakeOverlay');
  $('#wakeText').textContent = '생각하고 있어요…';
  o.classList.remove('cmd'); o.hidden = false;
  clearTimeout(wakeHideTimer);
  wakeHideTimer = setTimeout(() => (o.hidden = true), 25000);
}
function hideWake() { clearTimeout(wakeHideTimer); $('#wakeOverlay').hidden = true; }

/* ---------------- Claude가 판단하기 ----------------
   짧고 분명한 명령은 지금처럼 바로 실행하고, 나머지 말은 서버의 Claude에게 보내 무엇을 할지 정한다.
   로그인하지 않았거나 인터넷이 끊겼으면 예전처럼 규칙으로만 알아듣는다. */
const FILLER = /(번째|단계|알려줘|알려|말해줘|말해|켜줘|켜|맞춰줘|맞춰|끄|모두|전부|좀|이제|다|을|를|은|는|이|가|으로|로|에|요|해)/g;
/** 규칙만으로 틀림없이 알아들을 수 있는 말인가 */
function isPlainCommand(raw) {
  const t = raw.replace(/[.?!]/g, ' ').trim(), n = nospace(t);
  if (/^(장보기|쇼핑|홈|요리|레시피)(화면|목록|보관함)?(보여줘|열어줘|으로|로)?(가자|가줘)?$/.test(n)) return true;
  const has = (a, b) => a.includes(b) || b.includes(a);
  let m = t.match(/^(.+?)\s*(?:장보기\s*(?:목록)?에|목록에)?\s*(추가|적어|넣어|사야)\s*(해|해줘|줘|돼|해주세요|해요|된다|해야 돼)?$/);
  if (m) return !/(뭐|무엇|어떻|어떤|얼마|대신|언제|왜|몇|말고|빼고|타이머|아까|그거|필요|없)/.test(m[1]) && splitItems(m[1]).every((x) => x.split(/\s+/).length <= 2 && x.length <= 10);
  m = t.match(/^(.+?)\s*(샀어|샀다|샀음|체크|체크해줘)$/);
  if (m) return splitItems(m[1]).every((x) => state.shopping.some((i) => !i.checked && has(nospace(i.name), nospace(x))));
  m = n.match(/^(.+?)(하자|만들자|시작하자|요리하자|해먹자|먹자)$/);
  if (m) return m[1].split(/,|이랑|랑|하고|그리고|및/).filter(Boolean).every((x) => state.recipes.filter((r) => has(nospace(r.title), x)).length === 1);
  if (!state.session.items.length || (/\d+(분|초|시간)/.test(n) && !/타이머/.test(n))) return false;
  const target = findTarget(n);
  if (target.ambiguous) return false;
  const left = target.rest.replace(CMD_WORDS, '').replace(new RegExp(NUM_RE + '(시간|분반|분|초)', 'g'), '').replace(FILLER, '');
  return !left;
}

const aiTalk = []; // 최근 주고받은 말 ("아까 그거"를 알아듣도록)
let aiRun = 0, aiOffUntil = 0, aiLastError = '';
const aiReady = () => !!cloud?.user && navigator.onLine && Date.now() > aiOffUntil;

/** Claude에게 보여줄 지금 상황. 답이 오는 사이 목록이 바뀌어도 되게 번호가 가리키는 것도 함께 돌려준다. */
function aiState() {
  const recipes = state.recipes.map((r) => r.id), dishes = state.session.items.map((i) => i.rid);
  const now = Date.now(), lines = [];
  lines.push(`지금 화면: ${state.view === 'home' ? '장보기' : state.view === 'session' ? '요리 중' : '레시피 고르기'}`);
  lines.push(`살 것: ${state.shopping.filter((i) => !i.checked).map((i) => i.name).join(', ') || '없음'}`);
  lines.push('', dishes.length ? '진행 중인 요리:' : '진행 중인 요리: 없음');
  state.session.items.forEach((it, i) => {
    const r = recipeById(it.rid);
    if (!r) return;
    const timer = !it.timerEnd ? '없음' : it.timerEnd > now ? `${fmtKo((it.timerEnd - now) / 1000)} 남음` : '끝나서 울리는 중';
    lines.push(`[요리 ${i + 1}] ${r.title}${i === state.session.focus ? ' (지금 선택됨)' : ''} · 타이머: ${timer} · ${it.step >= r.steps.length ? '모든 단계 끝남' : `지금 ${it.step + 1}단계`}`);
    lines.push(`재료: ${r.ingredients.join(', ')}`, ...r.steps.map((s, k) => `${k + 1}단계: ${s}`));
  });
  lines.push('', '레시피 목록 (번호. 이름 | 분류 | 재료):');
  state.recipes.forEach((r, i) => lines.push(`${i + 1}. ${r.title} | ${catOf(r)} | ${r.ingredients.map(ingredientName).join(', ')}`));
  return { text: lines.join('\n'), recipes, dishes };
}

/** Claude가 정한 동작을 실행한다. 읽어 줄 말을 돌려준다. */
async function runActions(actions, seen) {
  const S = state.session, say = [];
  const find = (name) => state.shopping.find((i) => !i.checked && nospace(i.name) === nospace(name))
    || state.shopping.find((i) => !i.checked && nospace(i.name).includes(nospace(name)));
  for (const a of actions) {
    const idx = S.items.findIndex((i) => i.rid === seen.dishes[a.dish - 1]), it = S.items[idx];
    const needsDish = /_step$|_dish$|^timer_start$/.test(a.type) || (a.type === 'timer_cancel' && a.dish);
    if (needsDish && !it) { say.push('그 요리를 찾지 못했어요.'); continue; }
    if (needsDish) { if (state.view !== 'session') go('session'); S.focus = idx; }
    const r = it && recipeById(it.rid);
    switch (a.type) {
      case 'shopping_add': { const added = addShopping(a.names); toast(added.length ? `🛒 ${added.join(', ')} 추가` : '이미 목록에 있어요'); break; }
      case 'shopping_check': {
        const hits = a.names.map(find).filter(Boolean);
        hits.forEach((i) => setChecked(i.id, true));
        toast(hits.length ? `✓ ${hits.map((i) => i.name).join(', ')} 체크` : '목록에서 찾지 못했어요');
        break;
      }
      case 'shopping_remove': {
        const hits = a.names.map(find).filter(Boolean);
        if (hits.length && await askByVoice(`장보기 목록에서 ${hits.map((i) => i.name).join(', ')} 항목을 뺄까요?`, '빼기')) {
          state.shopping = state.shopping.filter((i) => !hits.some((h) => h.id === i.id)); save(); render();
          say.push('목록에서 뺐어요.');
        }
        break;
      }
      case 'start_cooking': startCooking(a.recipes.map((k) => seen.recipes[k - 1]).filter((id) => id && recipeById(id))); break;
      case 'next_step': moveStep(idx, 1); say.push(stepText(it)); break;
      case 'previous_step': moveStep(idx, -1); say.push(stepText(it)); break;
      case 'go_to_step': moveStep(idx, Math.max(1, a.step) - 1 - it.step); say.push(stepText(it)); break;
      case 'read_step': setFocus(idx); say.push(stepText(it)); break;
      case 'finish_dish': moveStep(idx, r.steps.length); break;
      case 'remove_dish':
        if (await askByVoice(`${r.title} 요리를 화면에서 뺄까요?`, '빼기')) {
          S.items = S.items.filter((i) => i !== it); save();
          if (S.items.length) renderSession(); else go('cook');
          say.push(`${r.title} 요리를 뺐어요.`);
        }
        break;
      case 'end_all':
        if (S.items.length && await askByVoice('진행 중인 요리를 모두 끝낼까요?', '모두 끝내기')) { S.items = []; save(); go('home'); say.push('요리를 모두 끝냈어요.'); }
        break;
      case 'timer_start': startTimer(idx, Math.min(a.seconds, 24 * 3600)); setFocus(idx); break;
      case 'timer_cancel':
        if (it) cancelTimer(idx);
        else { S.items.forEach((x) => { x.timerEnd = null; x.alarm = false; }); save(); if (state.view === 'session') renderSession(); }
        break;
      case 'show_shopping': go('home'); break;
      case 'show_cooking': go('cook'); break;
    }
  }
  return say;
}

/** 확인 창을 띄우고 소리로도 묻는다. "응" / "아니"로 대답할 수 있다. */
let voiceAsk = false;
function askByVoice(message, okLabel) {
  voiceAsk = true; hideWake();
  const answer = ask(message, okLabel);
  speak(message, () => stayAwake(12000));
  return answer.finally(() => { voiceAsk = false; awakeUntil = 0; updateMic(); });
}
/** 호출어 없이도 잠깐 다음 말을 듣는다 */
function stayAwake(ms) { awakeUntil = Date.now() + ms; updateMic(); setTimeout(updateMic, ms + 100); }

async function askClaude(texts) {
  const run = ++aiRun, seen = aiState();
  awakeUntil = 0; updateMic();
  showHeard(texts[0], true); showThinking();
  let r;
  try {
    r = await cloud.think({ said: texts, state: seen.text, history: aiTalk.filter((h) => Date.now() - h.at < 180000).map(({ said, reply }) => ({ said, reply })) });
  } catch (e) {
    if (run !== aiRun) return;
    aiLastError = e.message;
    // 키가 없거나 충전 금액이 떨어졌으면 한동안 부르지 않는다
    if (e.code) { aiOffUntil = Date.now() + 10 * 60 * 1000; toast(`${e.message} 기본 명령만 알아들어요`, 5000); }
    hideWake();
    const ok = texts.find((t) => runCommand(t));
    if (ok) showWake(`✓ ${ok}`);
    else if (!e.code) toast(e.message, 4000);
    return;
  }
  if (run !== aiRun) return; // 그 사이 새로 말했으면 예전 답은 버린다
  aiLastError = '';
  hideWake();
  if (!r.understood && !r.actions.length && !r.reply) { toast(`"${texts[0]}" — 잘 모르겠어요`); return; }
  const say = await runActions(r.actions, seen);
  const text = [r.actions.some((a) => /^(shopping_remove|remove_dish|end_all)$/.test(a.type)) ? '' : r.reply, ...say].filter(Boolean).join(' ');
  aiTalk.push({ said: texts[0], reply: text, at: Date.now() });
  if (aiTalk.length > 4) aiTalk.shift();
  if (!text) return;
  toast(text, Math.min(12000, 3000 + text.length * 80));
  speak(text, () => { if (r.expects_answer) stayAwake(10000); });
}

/** 처리하다 오류가 나도 조용히 멈추지 않고, 무엇이 잘못됐는지 보여주고 다음 말을 계속 듣는다 */
function handleUtterance(alts) {
  try { pruneSession(); hearUtterance(alts); } catch (e) { voiceFailed(e); }
}
function voiceFailed(e) {
  console.error(e);
  voiceDiag.lastError = `앱 오류: ${e?.message || e}`; voiceDiag.lastErrorAt = Date.now();
  voiceLog(voiceDiag.lastError);
  awakeUntil = 0; hideWake(); updateMic();
  toast('명령을 처리하다 문제가 생겼어요. 다시 말해 주세요', 5000);
}
function hearUtterance(alts) {
  if (!alts.length) return;
  voiceDiag.lastHeard = alts[0];
  const s = state.settings;
  let woke = false;
  // 소리로 물어본 확인 창에 대답하는 중
  if (voiceAsk && $('#askDlg').open) {
    const n = nospace(stripWake(alts[0]) ?? alts[0]).replace(/[.?!,]/g, '');
    const no = /^(아니|안돼|안해|취소|그만|됐어|노)|지마|말고|말아/.test(n), yes = /^(응|어$|네|예$|그래|좋아|맞아|해줘|빼|끝내|오케이)/.test(n);
    showHeard(alts[0], no || yes);
    if (no || yes) $('#askDlg').close(yes ? 'ok' : 'cancel');
    return;
  }
  // 호출어를 끄면 주변 말이 모두 들어오므로, 그때는 Claude에게 보내지 않는다
  // 호출어만 말했으면("요리야") 다른 후보에 붙은 잡음은 보지 않고, 아래에서 다음 말을 기다린다
  const onlyWake = s.wakeWord && stripWake(alts[0]) === '';
  if (!onlyWake && aiReady() && (s.wakeWord || Date.now() < awakeUntil)) {
    const awake = Date.now() < awakeUntil;
    const texts = alts.map((a) => (s.wakeWord ? stripWake(a) : null) ?? (awake ? a : null)).filter(Boolean);
    if (texts.length) {
      const plain = texts.find((t) => isPlainCommand(t));
      aiRun++;
      if (plain && runCommand(plain)) { awakeUntil = 0; updateMic(); showHeard(plain, true); showWake(`✓ ${plain}`); beep(1175, 0.06); return; }
      askClaude([...new Set(texts)]).catch(voiceFailed);
      return;
    }
  }
  for (const raw of alts) {
    let text = raw;
    if (s.wakeWord) {
      const after = stripWake(text);
      if (after !== null) {
        woke = true;
        text = after;
        if (!text) {
          stayAwake(8000); freshWake = Date.now();
          showHeard(raw, true);
          showWake();
          return;
        }
      } else if (Date.now() > awakeUntil) continue;
      else woke = true;
    }
    if (runCommand(text)) { awakeUntil = 0; updateMic(); showHeard(raw, true); showWake(`✓ ${text}`); beep(1175, 0.06); return; }
  }
  if (!s.wakeWord || woke) { showHeard(alts[0], false); hideWake(); toast(`"${alts[0]}" — 잘 모르겠어요`); awakeUntil = 0; updateMic(); }
  // 호출어 없이 들린 말도 흐리게 보여줘서, 인식은 되고 있다는 걸 알 수 있게 한다
  else showHeard(`${alts[0]}  (호출어 "${s.wakeName}"를 못 들었어요)`, false);
}

/* ---------------- 화면 꺼짐 방지 ---------------- */
let wakeLock = null;
async function requestWakeLock() {
  if (!state.settings.keepAwake || !('wakeLock' in navigator) || wakeLock) return;
  try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => (wakeLock = null)); } catch (_) {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { requestWakeLock(); resumeRecognition(); } });

/* ---------------- 이벤트 ---------------- */
document.addEventListener('pointerdown', () => { requestWakeLock(); if (audioCtx?.state === 'suspended') audioCtx.resume(); }, { capture: true });

$('.nav').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) go(b.dataset.view); });
$('#micBtn').addEventListener('click', toggleListening);
$('#settingsBtn').addEventListener('click', openSettings);

/* ---------------- 확인 창 ----------------
   브라우저 기본 confirm()은 안드로이드 Chrome에서 전체화면을 풀어버려서, 앱 안의 창을 쓴다 */
function ask(message, okLabel = '확인') {
  const dlg = $('#askDlg');
  $('#askMsg').textContent = message;
  $('#askOk').textContent = okLabel;
  dlg.returnValue = '';
  // 설정 창 위에서도 뜰 수 있게 모달로 연다
  dlg.showModal();
  return new Promise((resolve) => dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true }));
}

/* ---------------- 전체화면 ---------------- */
// 홈 화면에 추가한 앱은 처음부터 전체화면이라 버튼을 숨긴다
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
const canFull = !!document.documentElement.requestFullscreen && !installed;
function updateFullBtn() {
  const b = $('#fullBtn');
  b.hidden = !canFull;
  const on = !!document.fullscreenElement;
  b.textContent = on ? '🗗' : '⛶';
  b.setAttribute('aria-label', on ? '전체화면 끝내기' : '전체화면');
}
$('#fullBtn').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch (_) { toast('이 브라우저에서는 전체화면을 쓸 수 없어요'); }
});
document.addEventListener('fullscreenchange', () => { updateFullBtn(); requestWakeLock(); });
updateFullBtn();

document.addEventListener('submit', (e) => {
  if (e.target.id !== 'addForm') return;
  e.preventDefault();
  const v = $('#addInput').value;
  addShopping(v.split(','));
  $('#addInput')?.focus();
});

document.addEventListener('click', (e) => {
  const d = (k) => e.target.closest(`[data-${k}]`)?.dataset[k];
  let v;
  if ((v = d('go'))) return go(v);
  // 장보기
  if ((v = d('del'))) { state.shopping = state.shopping.filter((i) => i.id !== v); save(); return render(); }
  if ((v = d('check'))) return setChecked(v, true);
  if ((v = d('uncheck'))) return setChecked(v, false);
  if (e.target.id === 'clearDone') { state.shopping = state.shopping.filter((i) => !i.checked); save(); return render(); }
  // 레시피
  if (d('close')) return e.target.closest('dialog').close();
  if (d('login')) return openLogin();
  if (d('import')) return openImport();
  if ((v = d('edit'))) return openEditor(v);
  if ((v = d('pick'))) { selected.has(v) ? selected.delete(v) : selected.add(v); return renderLibrary(); }
  if (e.target.id === 'clearSel') { selected.clear(); return renderLibrary(); }
  if ((v = d('cat')) != null) { libCat = v; renderLibrary(); $('#view-library').scrollTop = 0; return; }
  if ((v = d('setcat')) != null) { $('#editorForm').category.value = v; return markCatChips(); }
  if (e.target.id === 'openPrep') return openPrep();
  if (e.target.closest('.prep-item')) return e.target.closest('.prep-item').classList.toggle('missing');
  // 세션
  if ((v = d('ings')) != null) { $(`.col[data-col="${v}"]`)?.classList.toggle('show-ings'); return; }
  if ((v = d('next'))) return moveStep(+v, 1);
  if ((v = d('prev'))) return moveStep(+v, -1);
  if ((v = d('start'))) { const [i, sec] = v.split(':').map(Number); return startTimer(i, sec); }
  if ((v = d('cancel'))) return cancelTimer(+v);
  if ((v = d('remove')) != null) {
    state.session.items.splice(+v, 1); save();
    return state.session.items.length ? renderSession() : go('cook');
  }
  if ((v = d('step'))) { const [ci, si] = v.split(':').map(Number); state.session.items[ci].step = si; state.session.focus = ci; save(); return renderSession(); }
  if (e.target.id === 'endSession') {
    ask('진행 중인 요리를 모두 끝낼까요?', '모두 끝내기').then((ok) => {
      if (ok) { state.session.items = []; save(); go('home'); }
    });
    return;
  }
  if ((v = d('col')) != null) {
    const it = state.session.items[+v];
    if (it?.alarm) cancelTimer(+v);
    setFocus(+v, false);
  }
});

/* ---------------- 설정 ---------------- */
function openSettings() {
  const f = $('#settingsForm'), s = state.settings;
  f.wakeWord.checked = s.wakeWord; f.wakeName.value = s.wakeName; f.tts.checked = s.tts; f.keepAwake.checked = s.keepAwake;
  renderVoiceDiag(); renderCloudBox();
  $('#settingsDlg').showModal();
}

async function renderVoiceDiag() {
  let perm = '알 수 없음';
  try {
    const p = await navigator.permissions.query({ name: 'microphone' });
    perm = { granted: '허용됨 ✅', denied: '차단됨 ❌ (주소창 자물쇠 → 권한 → 마이크 허용)', prompt: '아직 묻지 않음 (🎤를 누르면 물어봐요)' }[p.state] || p.state;
  } catch (_) {}
  const koVoice = window.speechSynthesis?.getVoices().some((v) => v.lang.startsWith('ko'));
  const ago = (t) => (t ? `${Math.round((Date.now() - t) / 1000)}초 전` : '');
  const rows = [
    ['음성 인식 지원', SR ? '예 ✅' : '아니요 ❌ (안드로이드 Chrome에서 열어 주세요)'],
    ['보안 연결(HTTPS)', isSecureContext ? '예 ✅' : '아니요 ❌ (https 주소로 열어야 마이크를 쓸 수 있어요)'],
    ['마이크 권한', perm],
    ['지금 상태', !wantListen ? '꺼짐 (🎤를 눌러 켜요)' : speaking ? '말하는 중' : listening ? '듣는 중 ✅' : '다시 시작하는 중'],
    ['듣기 시작한 횟수 / 알아들은 말', `${voiceDiag.starts}번 / ${voiceDiag.results}번`],
    ['멈춰서 다시 켠 횟수', `${voiceDiag.revived}번`],
    ['마지막으로 들은 말', voiceDiag.lastHeard ? `“${voiceDiag.lastHeard}”` : '없음'],
    ['마지막 오류', voiceDiag.lastError ? `${voiceDiag.lastError} (${ago(voiceDiag.lastErrorAt)})` : '없음'],
    ['Claude가 판단하기', !cloud?.user ? '꺼짐 (로그인하면 켜져요)' : aiLastError ? `안 됨 ❌ ${aiLastError}` : '켜짐 ✅'],
    ['한국어 읽어주기 음성', koVoice ? '있음 ✅' : '없음 (읽어주기가 안 될 수 있어요)'],
    ['기기', IS_ANDROID ? '안드로이드' : '안드로이드 아님'],
    ['최근 기록', voiceDiag.log.join(' → ') || '없음'],
  ];
  $('#voiceDiag').innerHTML = rows.map(([k, v]) => `<li><b>${esc(k)}</b>: ${esc(v)}</li>`).join('');
}
$('#settingsDlg').addEventListener('close', () => {
  const f = $('#settingsForm');
  Object.assign(state.settings, { wakeWord: f.wakeWord.checked, wakeName: f.wakeName.value.trim() || '요리야', tts: f.tts.checked, keepAwake: f.keepAwake.checked });
  save(); updateMic();
  if (state.settings.keepAwake) requestWakeLock(); else wakeLock?.release();
});
$('#cmdTestBtn').addEventListener('click', () => {
  const v = $('#cmdTest').value.trim();
  if (!v) return;
  const said = (stripWake(v) ?? v).trim();
  $('#settingsDlg').close(); // 결과가 보이도록
  stayAwake(1000); handleUtterance([said]);
  $('#cmdTest').value = '';
});
$('#resetData').addEventListener('click', async () => {
  // 함께 쓰는 중이면 DB는 건드리지 않고 이 기기만 비운 뒤 다시 받는다
  const shared = !!state.base;
  if (!(await ask(shared ? '이 기기의 설정과 진행 중인 요리를 지우고, 목록과 레시피는 다시 받아와요. 초기화할까요?'
    : '장보기 목록, 레시피, 진행 중인 요리가 모두 처음 상태로 돌아가요. 초기화할까요?', '초기화'))) return;
  if (shared && !cloud?.user) return toast('다시 받아오려면 먼저 로그인해 주세요');
  state = defaultState();
  if (shared) state.base = { shopping: {}, recipes: {} };
  saveLocal(); cloud?.refresh(); $('#settingsDlg').close(); render();
});

/* ---------------- 시계 / 시작 ---------------- */
function tickClock() {
  const d = new Date();
  $('#clock').textContent = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
}
setInterval(tickClock, 10000); tickClock();
if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => {};

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

/* ---------------- 함께 쓰기 (Supabase) ---------------- */
function renderCloudBox() {
  const on = !!cloud?.user;
  $('#cloudState').textContent = on ? `${cloudStatus.ok ? '✅' : '⏳'} ${cloudStatus.text}` : '이 기기에서만 쓰는 중이에요';
  $('#cloudBtn').textContent = on ? '로그아웃' : '로그인';
}
function openLogin() {
  $('#loginErr').textContent = '';
  if (!$('#loginDlg').open) $('#loginDlg').showModal();
}
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, btn = e.submitter || $('#loginBtn');
  btn.disabled = true; $('#loginErr').textContent = '';
  try {
    await cloud.signIn(f.email.value.trim(), f.password.value);
    $('#loginDlg').close(); toast('로그인했어요. 목록을 맞추고 있어요');
  } catch (err) { $('#loginErr').textContent = err.message; }
  f.password.value = ''; btn.disabled = false;
});
$('#cloudBtn').addEventListener('click', async () => {
  if (!cloud?.user) { $('#settingsDlg').close(); return openLogin(); }
  if (await ask('이 기기에서 로그아웃할까요? 다시 로그인할 때까지 다른 기기와 목록이 맞춰지지 않아요.', '로그아웃')) { await cloud.signOut(); renderCloudBox(); }
});

/** 다른 기기에서 바뀐 내용을 화면에 반영한다. 입력하던 글자는 지키고, 요리 화면은 레시피가 바뀔 때만 다시 그린다. */
function renderRemote(kinds) {
  if (state.view === 'home' && kinds.includes('shopping')) {
    const el = $('#addInput'), text = el?.value, focused = document.activeElement === el;
    renderHome();
    if (text) $('#addInput').value = text;
    if (focused) $('#addInput').focus();
  }
  if (!kinds.includes('recipes')) return;
  for (const id of selected) if (!recipeById(id)) selected.delete(id);
  pruneSession();
  if (state.view !== 'home') render();
}

/* 주소로 등록 */
let importRun = 0;
function openImport() {
  if (!cloud?.user) { toast('주소로 등록하려면 먼저 로그인해 주세요'); return openLogin(); }
  const f = $('#importForm');
  f.reset(); $('#importMsg').textContent = ''; $('#importBtn').disabled = false;
  $('#importDlg').showModal();
}
$('#importDlg').addEventListener('close', () => { importRun++; }); // 닫으면 늦게 온 결과는 버린다
$('#importForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, text = f.text.value.trim();
  let url = f.url.value.trim();
  if (!url && !text) { $('#importMsg').textContent = '레시피 주소나 글을 넣어 주세요.'; return; }
  if (url && !/^[a-z]+:\/\//i.test(url)) url = 'https://' + url;
  const run = ++importRun, started = Date.now();
  const tick = () => { $('#importMsg').textContent = `정리하고 있어요… ${Math.round((Date.now() - started) / 1000)}초 (보통 1분 안에 끝나요)`; };
  $('#importBtn').disabled = true; tick();
  const timer = setInterval(() => (run === importRun ? tick() : clearInterval(timer)), 1000);
  try {
    const r = await cloud.organize(text ? { text } : { url });
    if (run !== importRun) return;
    $('#importDlg').close();
    openEditor('new', {
      title: r.title, category: r.category, ingredients: r.ingredients, steps: r.steps, source: url,
      note: [r.servings, r.note].filter(Boolean).join(' · '),
    });
  } catch (err) {
    if (run === importRun) $('#importMsg').textContent = err.message;
  } finally {
    clearInterval(timer);
    if (run === importRun) $('#importBtn').disabled = false;
  }
});

cloud = createCloud({
  state: () => state,
  save: saveLocal,
  changed: renderRemote,
  status: (text, ok) => {
    if (/등록되지 않았어요/.test(text) && text !== cloudStatus.text) toast(text, 5000);
    cloudStatus = { text, ok };
    renderCloudBox();
    if (state.view === 'home' && !!$('.cloud-hint') === !!cloud?.user) renderRemote(['shopping']);
  },
});

/* ---------------- PC에서 등록한 레시피 받기 (로그인하기 전 기기만) ---------------- */
// PC의 레시피 등록 도구가 recipes.json에 넣고 올리면, 태블릿이 여기서 받아 합친다.
// 이미 있는 레시피(태블릿에서 고친 것 포함)는 건드리지 않고, 새 레시피만 추가한다.
async function syncShared() {
  if (location.protocol === 'file:' || state.base) return; // 함께 쓰기 시작한 기기는 DB에서 받는다
  try {
    const res = await fetch('recipes.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (state.base) return;
    const have = new Set(state.recipes.map((r) => r.id));
    const deleted = new Set(state.deletedShared || []);
    const added = [];
    for (const r of data.recipes || []) {
      if (!r.id || have.has(r.id) || deleted.has(r.id) || !r.title) continue;
      state.recipes.push({
        id: r.id, title: String(r.title),
        ingredients: (r.ingredients || []).map(String), steps: (r.steps || []).map(String),
        favorite: false, lastUsed: 0, shared: true, source: r.source || '',
        category: r.category ? String(r.category) : guessCategory(String(r.title)),
      });
      added.push(r.title);
    }
    if (added.length) {
      save();
      if (state.view === 'library') renderLibrary();
      toast(`📥 새 레시피: ${added.join(', ')}`, 4000);
    }
  } catch (_) { /* 오프라인이면 다음에 */ }
}
syncShared();
setInterval(syncShared, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncShared(); });

if (!['home', 'library', 'session'].includes(state.view)) state.view = 'home';
render(); updateMic();

// 테스트/디버그용
window.kitchen = { isPlainCommand, runCommand, handleUtterance, stripWake, voiceDiag, state: () => state };
