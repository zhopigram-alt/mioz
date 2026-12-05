const $ = id => document.getElementById(id);
const A = window.Android;
const LANGS = { en: 'انگلیسی', es: 'اسپانیایی', ar: 'عربی', zh: 'چینی', hi: 'هندی', fr: 'فرانسوی' };
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const HINTS = { news: 'قالب خبر', interview: 'قالب مصاحبه', stats: 'قالب آمار', story: 'قالب استوری اینستاگرام', post: 'قالب پست اینستاگرام' };

const store = {
  get(k) { try { return A ? A.load(k) : localStorage.getItem(k) || ''; } catch { return ''; } },
  set(k, v) { try { A ? A.save(k, v) : localStorage.setItem(k, v); } catch {} }
};
const pick = { engine: store.get('engine') || 'auto', lang: 'auto', mode: 'auto' };
let seq = Date.now() % 100000, active = null;
const handlers = {};

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), 4000);
}
window.onNative = (id, type, data) => handlers[id] && handlers[id](type, data);

// One-shot native call that resolves with the first reply
function ask(fn) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    handlers[id] = (type, data) => { delete handlers[id]; type === 'error' ? reject(new Error(data)) : resolve(data); };
    if (active) active.cancels.push(() => { delete handlers[id]; reject(new Error('cancel')); });
    fn(id);
  });
}

for (const group of ['engine', 'lang', 'mode']) {
  const box = $(group);
  const paint = () => box.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === pick[group]));
  box.onclick = e => {
    const v = e.target.dataset.v; if (!v) return;
    pick[group] = v; paint(); if (group === 'engine') store.set('engine', v);
  };
  paint();
}

function settings() {
  const provider = store.get('provider') || 'gemini';
  return {
    provider,
    key: store.get('key_' + provider),
    model: store.get('model_' + provider) || (provider === 'gemini' ? GEMINI_MODEL : ''),
    url: provider === 'gemini' ? GEMINI : store.get('url'),
    prompt: store.get('prompt') || window.DEFAULT_PROMPT
  };
}

function online(userText, onText) {
  const s = settings();
  if (!s.key || !s.model || !s.url) return Promise.reject(new Error('اول کلید API و مدل رو تو تنظیمات وارد کن'));
  const body = { model: s.model, stream: true, messages: [{ role: 'system', content: s.prompt }, { role: 'user', content: userText }] };
  if (s.provider === 'gemini') body.reasoning_effort = 'low';
  return new Promise((resolve, reject) => {
    const id = ++seq; let out = '';
    handlers[id] = (type, data) => {
      if (type === 'chunk') { out += data; onText(out); return; }
      delete handlers[id];
      if (type === 'done' && out.trim()) resolve(out);
      else reject(new Error(data || 'پاسخی دریافت نشد'));
    };
    active.cancels.push(() => { delete handlers[id]; A.cancel(); reject(new Error('cancel')); });
    A.online(id, s.url, s.key, JSON.stringify(body));
  });
}

async function offline(text) {
  let from = pick.lang;
  if (from === 'auto') from = (await ask(id => A.detect(id, text))).split('-')[0];
  if (!LANGS[from]) throw new Error('زبان متن تشخیص داده نشد، خودت انتخابش کن');
  const p = Rules.plan(text, pick.mode);
  const parts = [p.head, ...p.lines];
  const run = async list => JSON.parse(await ask(id => A.offline(id, from, JSON.stringify(list))));
  const guarded = parts.map(Rules.protect);
  const first = await run(guarded.map(g => g.text));
  const done = first.map((t, i) => Rules.restore(t, guarded[i].map));
  // If a name token got damaged, translate that line again without tokens so nothing is lost
  const bad = done.map((d, i) => d.ok ? -1 : i).filter(i => i >= 0);
  if (bad.length) (await run(bad.map(i => parts[i]))).forEach((t, k) => done[bad[k]] = { text: t });
  const [head, ...lines] = done.map(d => d.text);
  return Rules.render(p, head, lines);
}

function show(text, badge) {
  $('result').classList.remove('hidden');
  $('output').value = text;
  $('badge').textContent = badge;
}
function busy(on) {
  $('go').classList.toggle('busy', on);
  $('go').textContent = on ? 'توقف' : 'ترجمه کن';
  $('newTitle').disabled = on;
}

async function translate() {
  if (active) { active.cancels.forEach(c => c()); return; }
  const text = $('input').value.trim();
  if (!text) return toast('اول متن رو وارد کن');
  if (!A) return toast('ترجمه فقط داخل برنامه اندروید کار میکنه');
  active = { cancels: [] }; busy(true);
  const start = performance.now();
  const time = () => ((performance.now() - start) / 1000).toFixed(1) + ' ثانیه';
  let engine = pick.engine;
  if (engine === 'auto') engine = navigator.onLine && settings().key ? 'online' : 'offline';
  try {
    let out, note = '';
    if (engine === 'online') {
      const hints = [];
      if (pick.mode !== 'auto') hints.push(HINTS[pick.mode] + ' رو اجرا کن');
      if ($('combine').checked) hints.push('این متن‌ها رو ترکیبشون کن');
      const request = (hints.length ? 'دستور من: ' + hints.join('، ') + '\n\nمتن:\n' : '') + text;
      show('', 'در حال ترجمه آنلاین');
      try {
        out = Rules.clean(await online(request, t => { $('output').value = t; }));
      } catch (e) {
        if (e.message === 'cancel' || pick.engine !== 'auto') throw e;
        toast(e.message); engine = 'offline'; note = 'سرویس آنلاین جواب نداد، ';
      }
    }
    if (engine === 'offline') {
      if ($('combine').checked) toast('ترکیب خبرها فقط تو حالت آنلاین انجام میشه');
      out = await offline(text);
    }
    const label = engine === 'online' ? 'آنلاین' : note + 'آفلاین (Google Translate)، قبل از انتشار بازبینی کن';
    show(out, label + ' • ' + time());
    addHistory(out);
  } catch (e) {
    if (e.message !== 'cancel') toast(e.message);
    if (!$('output').value) $('result').classList.add('hidden');
    else $('badge').textContent = '⚠️ این خروجی ناقصه';
  }
  active = null; busy(false);
}

async function newTitle() {
  if (active) return;
  const old = $('output').value;
  if (!A || !old) return;
  active = { cancels: [] }; busy(true);
  try {
    const title = await online('تیتر این خبر رو تغییر بده. فقط تیتر جدید رو بده\n\nمتن اصلی:\n' + $('input').value + '\n\nخروجی فعلی:\n' + old, () => {});
    const lines = old.split('\n'); lines[0] = Rules.clean(title).split('\n')[0];
    $('output').value = lines.join('\n');
  } catch (e) { if (e.message !== 'cancel') toast(e.message); }
  active = null; busy(false);
}

function history() { try { return JSON.parse(store.get('history')) || []; } catch { return []; } }
function addHistory(t) { store.set('history', JSON.stringify([t, ...history()].slice(0, 30))); drawHistory(); }
function drawHistory() {
  $('history').replaceChildren(...history().map(t => {
    const b = document.createElement('button'); b.className = 'item'; b.textContent = t.split('\n')[0];
    b.onclick = () => { show(t, 'از تاریخچه'); scrollTo({ top: 0, behavior: 'smooth' }); };
    return b;
  }));
}

async function drawPacks() {
  let have = [];
  if (A) have = JSON.parse(await ask(id => A.models(id)));
  $('packs').replaceChildren(...Object.entries(LANGS).map(([code, name]) => {
    const b = document.createElement('button'); b.type = 'button';
    const ready = have.includes('fa') && (have.includes(code) || code === 'en');
    b.textContent = (ready ? '✅ ' : '⬇️ ') + name; b.classList.toggle('on', ready);
    b.onclick = async () => {
      if (!A) return;
      b.textContent = '⏳ ' + name;
      try { await ask(id => A.download(id, code)); toast('بسته ' + name + ' آماده‌ست'); } catch (e) { toast(e.message); }
      drawPacks();
    };
    return b;
  }));
}

function fillProvider() {
  const p = $('provider').value;
  $('key').value = store.get('key_' + p);
  $('model').value = store.get('model_' + p) || (p === 'gemini' ? GEMINI_MODEL : '');
  $('urlBox').classList.toggle('hidden', p !== 'custom');
}
$('openSettings').onclick = () => {
  $('provider').value = settings().provider; fillProvider();
  $('url').value = store.get('url'); $('prompt').value = settings().prompt;
  $('settings').showModal(); drawPacks();
};
$('provider').onchange = fillProvider;
$('resetPrompt').onclick = () => { $('prompt').value = window.DEFAULT_PROMPT; };
$('saveSettings').onclick = () => {
  const p = $('provider').value;
  store.set('provider', p); store.set('key_' + p, $('key').value.trim()); store.set('model_' + p, $('model').value.trim());
  store.set('url', $('url').value.trim());
  store.set('prompt', $('prompt').value.trim() === window.DEFAULT_PROMPT.trim() ? '' : $('prompt').value);
  $('settings').close(); toast('ذخیره شد');
};
$('go').onclick = translate;
$('newTitle').onclick = newTitle;
$('paste').onclick = async () => {
  const t = A ? A.paste() : await navigator.clipboard.readText().catch(() => '');
  if (t) $('input').value = ($('combine').checked && $('input').value ? $('input').value + '\n\n---\n\n' : '') + t;
};
$('clear').onclick = () => { $('input').value = ''; $('output').value = ''; $('result').classList.add('hidden'); };
$('copy').onclick = () => { A ? A.copy($('output').value) : navigator.clipboard.writeText($('output').value); toast('کپی شد'); };
$('share').onclick = () => { A ? A.share($('output').value) : navigator.share?.({ text: $('output').value }); };
window.onShared = () => { const t = A && A.takeShared(); if (t) $('input').value = t; };
onShared();
drawHistory();
