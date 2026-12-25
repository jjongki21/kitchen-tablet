'use strict';
/* 장보기와 레시피를 Supabase DB로 모든 기기와 함께 쓴다.
   - 화면은 늘 이 기기의 사본(state)을 쓰고, 바뀐 것만 DB와 주고받는다. 그래서 인터넷이 끊겨도 쓸 수 있다.
   - state.base에 "마지막으로 DB와 맞춘 모습"을 두고, 그것과 비교해 이 기기에서 바뀐 것을 찾는다.
   아래 키는 공개해도 되는 키다. 데이터는 DB 규칙(RLS)이 지켜서, 허락된 계정으로 로그인해야만 보인다. */
const CLOUD_URL = 'https://upnvgvmgcvucclwiqgam.supabase.co';
const CLOUD_KEY = 'sb_publishable_lvLDHFQ4gWwizXwQl_7D1Q_HLgE1qJq';

const TABLES = {
  shopping: {
    table: 'kitchen_shopping',
    toRow: (i) => ({ name: i.name, checked: !!i.checked, checked_at: i.checkedAt || 0 }),
    toItem: (r) => ({ name: r.name, checked: r.checked, checkedAt: r.checked_at }),
  },
  recipes: {
    table: 'kitchen_recipes',
    toRow: (r) => ({
      title: r.title, category: r.category || '기타', ingredients: r.ingredients || [], steps: r.steps || [],
      favorite: !!r.favorite, last_used: r.lastUsed || 0, source: r.source || '',
    }),
    toItem: (r) => ({
      title: r.title, category: r.category, ingredients: r.ingredients, steps: r.steps,
      favorite: r.favorite, lastUsed: r.last_used, source: r.source,
    }),
  },
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pick = (row, keys) => Object.fromEntries(keys.map((k) => [k, row[k]]));

/** DB에서 받은 줄을 이 기기의 목록에 합친다. 이 기기에서 바꾼 칸은 지키고, 나머지는 DB를 따른다. 화면이 바뀌면 true */
function mergeRows(kind, serverRows, s) {
  const { toRow, toItem } = TABLES[kind];
  const base = s.base[kind], server = new Map(serverRows.map((r) => [r.id, r]));
  const local = new Map(s[kind].map((i) => [i.id, i]));
  let changed = false;
  for (const [id, item] of local) {
    const mine = toRow(item), row = server.get(id), old = base[id];
    if (!row) {
      if (!old) continue; // 이 기기에서 새로 만든 것 → 곧 올린다
      delete base[id];
      if (same(mine, old)) { local.delete(id); changed = true; } // 다른 기기에서 지웠다
      continue; // 여기서 고친 것이 있으면 지우지 않고 다시 올린다
    }
    const theirs = pick(row, Object.keys(mine)), merged = { ...theirs };
    if (old) for (const k of Object.keys(mine)) if (!same(mine[k], old[k])) merged[k] = mine[k];
    if (!same(merged, mine)) {
      Object.assign(item, toItem(merged));
      if (!same({ ...merged, last_used: 0 }, { ...mine, last_used: 0 })) changed = true;
    }
    base[id] = theirs;
  }
  for (const row of serverRows) {
    if (local.has(row.id) || base[row.id]) continue; // base에만 있으면 이 기기에서 지운 것 → 곧 DB에서도 지운다
    const item = { id: row.id, ...toItem(row) };
    base[row.id] = toRow(item);
    local.set(row.id, item);
    changed = true;
  }
  for (const id of Object.keys(base)) if (!server.has(id) && !local.has(id)) delete base[id];
  s[kind] = [...local.values()];
  return changed;
}

/** 이 기기에서 바뀐 것: 새로 넣을 줄, 고칠 칸, 지울 id */
function findChanges(kind, s) {
  const { toRow } = TABLES[kind], base = s.base[kind];
  const out = { insert: [], update: [], remove: [] }, ids = new Set();
  for (const item of s[kind]) {
    ids.add(item.id);
    const row = toRow(item), old = base[item.id];
    if (!old) out.insert.push({ id: item.id, ...row });
    else {
      const keys = Object.keys(row).filter((k) => !same(row[k], old[k]));
      if (keys.length) out.update.push({ id: item.id, patch: pick(row, keys) });
    }
  }
  out.remove = Object.keys(base).filter((id) => !ids.has(id));
  return out;
}

/** 처음 연결할 때 이 기기에만 있던 것을 추린다.
    seeds: 예전에 PC로 등록한 recipes.json. DB가 비어 있을 때만 통째로 옮긴다. */
function prepareFirstJoin(s, cloudShopping, cloudRecipes, seeds) {
  const flat = (t) => t.replace(/\s+/g, '');
  const names = new Set(cloudShopping.map((r) => flat(r.name)));
  s.shopping = s.shopping.filter((i) => !names.has(flat(i.name)));
  const seedOf = new Map(seeds.map((r) => [r.id, r])), inCloud = new Map(cloudRecipes.map((r) => [r.id, r]));
  const content = (r) => [r.title, r.category || '', r.ingredients || [], r.steps || []];
  if (!cloudRecipes.length) {
    const have = new Set([...s.recipes.map((r) => r.id), ...(s.deletedShared || [])]);
    for (const r of seeds) if (!have.has(r.id)) s.recipes.push({ ...r, favorite: false, lastUsed: 0 });
  } else {
    // 이미 옮긴 뒤라면 이 기기에서 만들었거나 고친 것만 남긴다 (나머지는 DB 것을 받는다)
    s.recipes = s.recipes.filter((r) => {
      const seed = seedOf.get(r.id);
      return !r.shared || r.favorite || !seed || !same(content(r), content(seed));
    });
  }
  s.base = { shopping: {}, recipes: {} };
  // 이 기기에서 고친 칸만 남기고, 안 고친 칸은 DB를 따르도록 기준을 원본으로 둔다
  for (const r of s.recipes) {
    const seed = seedOf.get(r.id);
    if (seed && inCloud.has(r.id)) s.base.recipes[r.id] = TABLES.recipes.toRow({ ...seed, lastUsed: r.lastUsed });
  }
  s.deletedShared = [];
}

/** hooks: { state(), save(), changed(kinds), status(text, ok) } */
function createCloud(hooks, client = window.supabase?.createClient(CLOUD_URL, CLOUD_KEY)) {
  let user = null, running = false, again = false, timer, channel, retry;

  async function fetchAll(table) {
    const rows = [];
    for (;;) { // 한 번에 1000줄까지만 오므로 끝까지 받는다 (덜 받으면 지워진 것으로 착각한다)
      const { data, error } = await client.from(table).select('*').order('created_at').order('id').range(rows.length, rows.length + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) return rows;
    }
  }

  async function push(kind, s) {
    const t = client.from(TABLES[kind].table), base = s.base[kind], ch = findChanges(kind, s);
    const must = ({ error }) => { if (error) throw error; };
    if (ch.insert.length) {
      must(await t.upsert(ch.insert));
      for (const { id, ...row } of ch.insert) base[id] = row;
    }
    for (const { id, patch } of ch.update) {
      must(await client.from(TABLES[kind].table).update(patch).eq('id', id));
      base[id] = { ...base[id], ...patch };
    }
    for (let i = 0; i < ch.remove.length; i += 100) {
      const ids = ch.remove.slice(i, i + 100);
      must(await client.from(TABLES[kind].table).delete().in('id', ids));
      ids.forEach((id) => delete base[id]);
    }
  }

  async function syncOnce() {
    // 허락된 계정인지 먼저 확인한다. 아니면 DB가 "빈 목록"을 돌려줘서 모두 지워진 것처럼 보인다.
    const { data: member, error } = await client.rpc('kitchen_is_member');
    if (error) throw error;
    if (member !== true) { hooks.status('이 계정은 아직 주방 앱에 등록되지 않았어요', false); return; }
    const [shopping, recipes] = [await fetchAll('kitchen_shopping'), await fetchAll('kitchen_recipes')];
    let s = hooks.state();
    if (!s.base) {
      const res = await fetch('recipes.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('recipes.json ' + res.status);
      const seeds = (await res.json()).recipes || [];
      s = hooks.state();
      prepareFirstJoin(s, shopping, recipes, seeds);
    }
    const changed = [mergeRows('shopping', shopping, s) && 'shopping', mergeRows('recipes', recipes, s) && 'recipes'].filter(Boolean);
    hooks.save();
    if (changed.length) hooks.changed(changed);
    await push('shopping', s);
    await push('recipes', s);
    hooks.save();
    hooks.status('다른 기기와 함께 쓰는 중', true);
  }

  async function sync() {
    if (!user) return;
    if (running) { again = true; return; }
    running = true;
    clearTimeout(retry);
    try {
      do { again = false; await syncOnce(); } while (again && user);
    } catch (e) {
      console.warn('sync', e);
      hooks.status(navigator.onLine ? '연결이 잠시 안 돼요. 곧 다시 맞출게요' : '인터넷이 끊겼어요. 연결되면 맞출게요', false);
      retry = setTimeout(sync, 15000);
    } finally { running = false; }
  }
  /** 서버 기능을 부른다. 실패하면 화면에 보여줄 문구를 담은 오류를 던진다. */
  async function invoke(name, body, timeout) {
    const { data, error } = await client.functions.invoke(name, { body, ...(timeout && { signal: AbortSignal.timeout(timeout) }) });
    if (!error) return data;
    let info = {};
    try { info = await error.context.json(); } catch (_) {}
    throw Object.assign(new Error(info.error || '서버에 연결하지 못했어요. 인터넷을 확인하고 다시 시도해 주세요.'), { code: info.code });
  }
  const soon = (ms = 400) => { clearTimeout(timer); timer = setTimeout(sync, ms); };

  function setUser(next) {
    if (next?.id === user?.id) return;
    user = next;
    if (channel) { client.removeChannel(channel); channel = null; }
    if (!user) { hooks.status('', false); return; }
    hooks.status('맞추는 중…', false);
    channel = client.channel('kitchen');
    for (const { table } of Object.values(TABLES)) channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => soon(200));
    channel.subscribe((st) => { if (st === 'SUBSCRIBED') soon(0); });
    soon(0);
  }

  if (client) {
    // 이 안에서 바로 client를 부르면 멈출 수 있어서 한 박자 늦춘다
    client.auth.onAuthStateChange((_e, session) => setTimeout(() => setUser(session?.user || null), 0));
    window.addEventListener('online', () => soon(0));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(0); });
    setInterval(sync, 5 * 60 * 1000);
  }

  return {
    get user() { return user; },
    /** 저장할 때마다 불린다. DB에 보낼 것이 있을 때만 맞춘다. */
    localChanged() {
      const s = hooks.state();
      if (!user || !s.base) return;
      if (Object.keys(TABLES).some((k) => { const c = findChanges(k, s); return c.insert.length || c.update.length || c.remove.length; })) soon();
    },
    async signIn(email, password) {
      if (!client) throw new Error('인터넷에 연결한 뒤 앱을 다시 열어 주세요.');
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw new Error(/invalid login/i.test(error.message) ? '이메일이나 비밀번호가 맞지 않아요.' : `로그인하지 못했어요 (${error.message})`);
    },
    refresh: () => soon(0),
    signOut: () => client.auth.signOut({ scope: 'local' }), // 이 기기만 로그아웃
    organize: (body) => invoke('kitchen-organize', body),
    think: (body) => invoke('kitchen-voice', body, 20000),
  };
}
if (typeof module !== 'undefined') module.exports = { mergeRows, findChanges, prepareFirstJoin, createCloud };
