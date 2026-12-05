// Themes, light/dark mode and text size. Shared by the app and the web version.
(function () {
  const THEMES = [
    ['royal', 'سلطنتی', '#f2b705', '#1d4fb8'],
    ['emerald', 'زمرد', '#10b981', '#047857'],
    ['ruby', 'یاقوت', '#f43f5e', '#be123c'],
    ['violet', 'بنفش', '#a78bfa', '#6d28d9'],
    ['sunset', 'غروب', '#fb923c', '#c2410c']
  ];
  const MODES = [['auto', 'خودکار'], ['light', 'روشن'], ['dark', 'تاریک']];
  const SIZES = [['s', 'کوچک'], ['m', 'متوسط'], ['l', 'بزرگ']];
  const get = k => { try { return (window.Android ? Android.load(k) : localStorage.getItem(k)) || ''; } catch { return ''; } };
  const set = (k, v) => { try { window.Android ? Android.save(k, v) : localStorage.setItem(k, v); } catch {} };
  const dark = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : { matches: false };
  const s = { theme: get('theme') || 'royal', mode: get('mode') || 'auto', size: get('size') || 'm' };
  if (!THEMES.some(t => t[0] === s.theme)) s.theme = 'royal';

  function apply() {
    const r = document.documentElement;
    const isDark = s.mode === 'dark' || (s.mode === 'auto' && dark.matches);
    r.dataset.theme = s.theme; r.dataset.mode = isDark ? 'dark' : 'light'; r.dataset.size = s.size;
    const bg = getComputedStyle(r).getPropertyValue('--bg').trim();
    const meta = document.querySelector('meta[name=theme-color]'); if (meta && bg) meta.content = bg;
    try { window.Android && Android.bars && Android.bars(bg, !isDark); } catch {}
  }
  apply();
  dark.addEventListener && dark.addEventListener('change', apply);

  window.Look = {
    mount(box) {
      const group = (title, items, key, render) => {
        const wrap = document.createElement('div'); wrap.className = 'look-group';
        const h = document.createElement('h3'); h.textContent = title; wrap.append(h);
        const row = document.createElement('div'); row.className = 'look-row'; wrap.append(row);
        items.forEach(it => {
          const b = document.createElement('button'); b.type = 'button'; b.dataset.v = it[0];
          render(b, it); b.onclick = () => { s[key] = it[0]; set(key, it[0]); apply(); paint(); };
          row.append(b);
        });
        box.append(wrap);
      };
      group('رنگ برنامه', THEMES, 'theme', (b, t) => {
        b.className = 'swatch'; b.style.setProperty('--a', t[2]); b.style.setProperty('--b', t[3]);
        b.innerHTML = '<i></i><span>' + t[1] + '</span>';
      });
      group('حالت نمایش', MODES, 'mode', (b, m) => { b.className = 'pill'; b.textContent = m[1]; });
      group('اندازه نوشته', SIZES, 'size', (b, z) => { b.className = 'pill'; b.textContent = z[1]; });
      const paint = () => box.querySelectorAll('button').forEach(b => {
        const key = b.closest('.look-group').querySelector('h3').textContent;
        const cur = key === 'رنگ برنامه' ? s.theme : key === 'حالت نمایش' ? s.mode : s.size;
        b.classList.toggle('on', b.dataset.v === cur);
      });
      paint();
    }
  };
})();
