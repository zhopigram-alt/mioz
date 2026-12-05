const $ = id => document.getElementById(id);
const A = window.Android;
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const HINTS = { news: 'قالب خبر', interview: 'قالب مصاحبه', stats: 'قالب آمار', story: 'قالب استوری اینستاگرام', post: 'قالب پست اینستاگرام' };

const store = {
  get(k) { try { return A ? A.load(k) : localStorage.getItem(k) || ''; } catch { return ''; } },
  set(k, v) { try { A ? A.save(k, v) : localStorage.setItem(k, v); } catch {} }
};
const pick = { engine: store.get('engine') || 'auto', mode: 'auto' };
let seq = Date.now() % 100000, active = null;
const handlers = {};

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), 4200);
}
window.onNative = (id, type, data) => handlers[id] && handlers[id](type, data);

// ---------- pickers ----------
const engineBox = $('engine');
function paintEngine() {
  const buttons = [...engineBox.querySelectorAll('button')];
  buttons.forEach(b => b.classList.toggle('on', b.dataset.v === pick.engine));
  engineBox.style.setProperty('--idx', Math.max(0, buttons.findIndex(b => b.dataset.v === pick.engine)));
}
engineBox.onclick = e => { const v = e.target.dataset.v; if (v) { pick.engine = v; store.set('engine', v); paintEngine(); } };
paintEngine();
$('mode').onclick = e => {
  const v = e.target.dataset.v; if (!v) return;
  pick.mode = v; $('mode').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
};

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

// ---------- online ----------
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

// ---------- offline (Hy-MT3 on the phone) ----------
// Each part (title, paragraph, answer...) is translated on its own so the channel template stays intact
function offlinePart(prompt, onText) {
  return new Promise((resolve, reject) => {
    const id = ++seq; let out = '';
    handlers[id] = (type, data) => {
      if (type === 'loading') { $('badge').textContent = 'در حال آماده‌سازی مدل، بار اول چند ثانیه طول میکشه'; return; }
      if (type === 'chunk') { out += data; onText(out); return; }
      delete handlers[id];
      if (type === 'done') resolve(out.trim());
      else reject(new Error(type === 'cancel' ? 'cancel' : data));
    };
    active.cancels.push(() => { delete handlers[id]; A.stopOffline(); reject(new Error('cancel')); });
    A.offline(id, prompt);
  });
}

async function offline(text) {
  const p = Rules.plan(text, pick.mode);
  const parts = [p.head, ...p.lines];
  const done = parts.map(() => '');
  const paint = () => show(Rules.render(p, done[0], done.slice(1)), 'در حال ترجمه آفلاین', true);
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i]) continue;
    done[i] = await offlinePart(Rules.offlinePrompt(parts[i]), t => { done[i] = t; paint(); });
    paint();
  }
  return Rules.render(p, done[0], done.slice(1));
}

// ---------- screen ----------
function show(text, badge, live) {
  $('result').classList.remove('hidden');
  $('output').value = text;
  $('badge').textContent = badge; $('badge').classList.toggle('live', !!live);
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
  let engine = pick.engine, note = '';
  if (engine === 'auto') engine = navigator.onLine && settings().key ? 'online' : 'offline';
  try {
    let out;
    if (engine === 'online') {
      const hints = [];
      if (pick.mode !== 'auto') hints.push(HINTS[pick.mode] + ' رو اجرا کن');
      if ($('combine').checked) hints.push('این متن‌ها رو ترکیبشون کن');
      const request = (hints.length ? 'دستور من: ' + hints.join('، ') + '\n\nمتن:\n' : '') + text;
      show('', 'در حال ترجمه آنلاین', true);
      try {
        out = Rules.clean(await online(request, t => { $('output').value = t; }));
      } catch (e) {
        if (e.message === 'cancel' || pick.engine !== 'auto') throw e;
        toast(e.message); engine = 'offline'; note = 'سرویس آنلاین جواب نداد، ';
      }
    }
    if (engine === 'offline') {
      if ($('combine').checked) toast('ترکیب خبرها فقط تو حالت آنلاین انجام میشه');
      show('', 'در حال ترجمه آفلاین', true);
      out = await offline(text);
    }
    show(out, (engine === 'online' ? 'آنلاین' : note + 'آفلاین (Hy-MT3)، قبل از انتشار بازبینی کن') + ' • ' + time());
    addHistory(out);
  } catch (e) {
    if (e.message !== 'cancel') toast(e.message);
    $('badge').classList.remove('live');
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

// ---------- offline model download ----------
const gb = n => (n / 1e9).toFixed(2);
function modelInfo() { try { return JSON.parse(A.modelInfo()); } catch { return {}; } }
function drawModel(info = modelInfo(), dl) {
  const ready = info.ready, busyDl = info.downloading || !!dl;
  const total = dl ? dl.total : 1.35e9, have = dl ? dl.done : info.bytes || 0;
  $('modelState').textContent = ready ? '✅ مدل آماده‌ست' : busyDl ? `در حال دانلود ${gb(have)} از ${gb(total)} گیگابایت`
    : have ? `دانلود نیمه‌کاره (${gb(have)} گیگابایت)` : 'مدل دانلود نشده';
  $('bar').classList.toggle('hidden', ready || !have);
  $('bar').firstElementChild.style.width = Math.min(100, have / total * 100) + '%';
  $('dlModel').classList.toggle('hidden', ready);
  $('dlModel').textContent = busyDl ? 'توقف دانلود' : have ? 'ادامه دانلود' : 'دانلود مدل (1.35 گیگابایت)';
  $('rmModel').classList.toggle('hidden', !ready && !have);
  const warn = [];
  if (info.ramGb && info.ramGb < 3.5) warn.push(`رم گوشی ${info.ramGb.toFixed(1)} گیگابایته. برای این مدل حداقل 4 گیگابایت پیشنهاد میشه و ممکنه برنامه بسته بشه`);
  if (!ready && info.freeGb && info.freeGb < 1.7) warn.push('جای خالی گوشی کمتر از 1.7 گیگابایته');
  $('ramWarn').textContent = warn.join('\n'); $('ramWarn').classList.toggle('hidden', !warn.length);
}
handlers[0] = (type, data) => {
  if (type === 'dl') { const d = JSON.parse(data); drawModel(modelInfo(), d); if (d.done >= d.total) drawModel(); }
  else if (type === 'dlerror') { toast(data); drawModel(); }
  else if (type === 'dlcancel') drawModel();
};
$('dlModel').onclick = () => {
  if (!A) return;
  if (modelInfo().downloading) { A.cancelDownload(); } else { A.downloadModel(); setTimeout(() => drawModel(modelInfo(), { done: modelInfo().bytes || 0, total: 1.35e9 }), 300); }
};
$('rmModel').onclick = () => { if (A && confirm('مدل آفلاین حذف بشه؟')) { A.deleteModel(); drawModel(); } };

// ---------- dialogs ----------
function fillProvider() {
  const p = $('provider').value;
  $('key').value = store.get('key_' + p);
  $('model').value = store.get('model_' + p) || (p === 'gemini' ? GEMINI_MODEL : '');
  $('urlBox').classList.toggle('hidden', p !== 'custom');
}
$('openSettings').onclick = () => {
  $('provider').value = settings().provider; fillProvider();
  $('url').value = store.get('url'); $('prompt').value = settings().prompt;
  $('settings').showModal(); if (A) drawModel();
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
Look.mount($('lookBox'));
$('openLook').onclick = () => $('look').showModal();
$('closeLook').onclick = () => $('look').close();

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
