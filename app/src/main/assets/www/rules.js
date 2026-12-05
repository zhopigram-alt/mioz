// Fixed rules taken from the channel guidelines. Used by offline mode and output cleanup.
(function (root) {
  const NAMES = [
    ['Kylian Mbappé','کیلیان امباپه','Mbappé'],['Vinícius Júnior','وینیسیوس جونیور','Vinícius Jr','Vinícius','Vini Jr'],
    ['Jude Bellingham','جود بلینگهام','Bellingham'],['Thibaut Courtois','تیبو کورتوا','Courtois'],['Andriy Lunin','آندری لونین','Lunin'],
    ['Dani Carvajal','دنی کارواخال','Carvajal'],['Trent Alexander-Arnold','ترنت الکساندر-آرنولد','Alexander-Arnold','Trent'],
    ['Éder Militão','ادر میلیتائو','Militão'],['Antonio Rüdiger','آنتونیو رودیگر','Rüdiger'],['David Alaba','داوید آلابا','Alaba'],
    ['Fran García','فران گارسیا'],['Ferland Mendy','فرلان مندی','Mendy'],['Dean Huijsen','دین هویسن','Huijsen'],
    ['Raúl Asencio','رائول آسنسیو','Asencio'],['Aurélien Tchouaméni','اورلین شوامنی','Tchouaméni'],
    ['Federico Valverde','فدریکو والورده','Valverde'],['Fede','فده','Fidi'],['Eduardo Camavinga','ادواردو کاماوینگا','Camavinga'],
    ['Arda Güler','آردا گولر','Güler'],['Franco Mastantuono','فرانکو ماستانتونو','Mastantuono'],['Endrick','اندریک'],
    ['Rodrygo','رودریگو'],['Gonzalo García','گونزالو گارسیا'],['Bernardo Silva','برناردو سیلوا'],['Ibrahima Konaté','ابراهیما کوناته','Konaté'],
    ['Denzel Dumfries','دنزل دومفریس','Dumfries'],['Rodri','رودری'],['Marc Cucurella','مارک کوکوریا','Cucurella'],
    ['Federico Dimarco','فدریکو دیمارکو','Dimarco'],['Thiago Pitarch','تیاگو پیتارچ','Pitarch'],['Jacobo Ramón','خاکوبو رامون'],
    ['Jorge Cestero','خورخه سیسترو','Cestero'],['Sergio Martínez','سرخیو مارتینز'],['Sergio Camello','سرخیو کامیو','Camello'],
    ['Nuno Tavares','نونو تاوارس'],['Nico Schlotterbeck','نیکو اشلوتربک','Schlotterbeck'],['Cristiano Ronaldo','کریستیانو رونالدو'],
    ['José Mourinho','ژوزه مورینیو','Mourinho'],['Ronaldinho','رونالدینیو'],['Marcelo','مارسلو'],['Toni Kroos','تونی کروس','Kroos'],
    ['Erling Haaland','ارلینگ هالند','Haaland'],['JJ Gabriel','جی‌جی گابریل'],['Ali Barat','علی برات'],['Romário','روماریو'],
    ['Florentino Pérez','فلورنتینو پرز','Florentino'],['Xabi Alonso','ژابی آلونسو'],['Álvaro Arbeloa','آلوارو اربلوا','Arbeloa'],
    ['Mario Cortegana','ماریو کورتیگانا'],['Luis García Plaza','لوئیس گارسیا پلازا'],
    ['Camp Nou','اسپاتیفای نیوکمپ','Spotify Camp Nou'],['El Clásico','الکلاسیکو'],['Galácticos','کهکشانی'],['El Chiringuito','الچرنگیتو'],
    ['VAR','VAR'],['FIFA Days','فیفا دی']
  ];

  // [Persian name, medal, aliases...]  Order inside a medal = list order in the guidelines
  const SOURCES = [
    ['فابریتزیو رومانو','🏅','Fabrizio Romano','FabrizioRomano'],['دِ اتلتیک','🏅','The Athletic','TheAthletic'],['ماریو کورتیگانا','🏅','Mario Cortegana','MarioCortegana'],['گیلرمو ری','🏅','Guillermo Rai'],['دیوید اورنشتین','🏅','David Ornstein','David_Ornstein'],
    ['رودرا','🥇','Rodra'],['متئو مورتو','🥇','Matteo Moretto','MatteMoretto'],['خورخه پیکون','🥇','Jorge Picón'],['ESPN','🥇','ESPN'],['سرخیو کیرانته (DAZN)','🥇','Sergio Quirante'],['فلوریان پلاتنبرگ (اسکای اسپورت)','🥇','Florian Plettenberg','Plettigoal'],['تاچ‌لاین','🥇','Touchline'],['سانتی اونا (Foot Mercato)','🥇','Santi Aouna'],['بن جیکوبز','🥇','Ben Jacobs'],['جیانلوکا دی مارزیو (اسکای اسپورت)','🥇','Di Marzio','DiMarzio'],['فابریس هاوکینز','🥇','Fabrice Hawkins'],['اسکای اسپورت','🥇','Sky Sports','Sky Sport'],
    ['رومن مولینا','🥈','Romain Molina'],['رلوو','🥈','Relevo'],['خوزه فلیکس دیاز','🥈','José Félix Díaz'],['پپه آلوارز (الچرنگیتو)','🥈','Pepe Álvarez'],['کوپه','🥈','COPE'],['ملکور رویز','🥈','Melchor Ruiz'],['مارکا','🥈','Marca'],['آاس','🥈','Diario AS','@diarioas'],['الچرنگیتو','🥈','El Chiringuito','elchiringuitotv'],['گاردین','🥈','The Guardian'],['لکیپ','🥈',"L'Équipe",'L’Équipe'],['Goal','🥈','Goal.com'],['موندو دیپورتیوو','🥈','Mundo Deportivo'],['کادنا سر','🥈','Cadena SER'],['جون لاوین (ESPN)','🥈','Joon Laws','John Lavin'],['Fichajes.com','🥈','Fichajes.com'],['اوندا سرو','🥈','Onda Cero'],['دیلی میل','🥈','Daily Mail'],['TNT Sports','🥈','TNT Sports'],['اوکی‌دیاریو','🥈','OkDiario'],['ال ناسیونال','🥈','El Nacional'],['ال موندو','🥈','El Mundo'],['سان‌اسپورت','🥈','SunSport','Sun Sport'],['لو پاریزین','🥈','Le Parisien'],['ال کنفیدنسیال','🥈','El Confidencial'],['ABC','🥈','ABC'],['TEAMtalk','🥈','TEAMtalk'],['ال پایس','🥈','El País'],['ال دِبِاته','🥈','El Debate'],['بیلد','🥈','BILD'],['تلگراف','🥈','The Telegraph'],['RMC Sport','🥈','RMC Sport'],['The Objective','🥈','The Objective'],['نیکولو شیرا','🥈','Nicolò Schira','NicoSchira'],['کوریره دلو اسپورت','🥈','Corriere dello Sport'],
    ['Sport','🥉','Diario Sport'],['beIN Sports','🥉','beIN Sports'],['Defensa Central','🥉','Defensa Central'],['اکرم کونور','🥉','Ekrem Konur'],['A Bola','🥉','A Bola'],['TBR Football','🥉','TBR Football'],['Fichajes.net','🥉','Fichajes.net']
  ];

  // Accent-insensitive, whole-word, regex for a Latin term
  const fold = { a: 'aáàâäã', e: 'eéèêë', i: 'iíìîï', o: 'oóòôöõ', u: 'uúùûü', n: 'nñ', c: 'cç' };
  const base = ch => ch.normalize('NFD')[0].toLowerCase();
  function termRegex(term, flags) {
    const body = [...term].map(ch => {
      const f = fold[base(ch)];
      if (f) return '[' + f + f.toUpperCase() + ']';
      return /\p{L}/u.test(ch) ? '[' + ch.toLowerCase() + ch.toUpperCase() + ']' : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    return new RegExp('(?<![\\p{Script=Latin}\\d])' + body + '(?![\\p{Script=Latin}\\d])', flags);
  }

  const TERMS = [];
  NAMES.forEach(([en, fa, ...alias]) => [en, ...alias].forEach(t => TERMS.push([t, fa])));
  TERMS.sort((a, b) => b[0].length - a[0].length);

  const TERMS_FOOTBALL = [
    ['Transfer Window','پنجره نقل‌وانتقالات'],['Permanent Transfer','انتقال دائمی'],['Release Clause','بند فسخ'],['Buy-back Clause','بند بازخرید'],
    ['Add-ons','پاداش‌ها یا بندهای متغیر'],['Contract Extension','تمدید قرارداد'],['Medical Tests','تست‌های پزشکی'],['Starting XI','ترکیب اصلی'],
    ['Clean Sheet','کلین‌شیت'],['Hat-trick','هت‌تریک'],['Interested in','علاقه‌مند به جذب'],['Close to Signing','نزدیک به امضا'],['Initial Contact','تماس اولیه'],
    ['Negotiations','مذاکرات'],['Monitoring','زیر نظر گرفتن'],['Loan','انتقال قرضی'],['Injury','مصدومیت']
  ];

  // Spellings from the guidelines that appear in the text, handed to the offline model as a glossary
  function glossary(text) {
    const hits = [];
    for (const [term, fa] of [...TERMS, ...TERMS_FOOTBALL]) {
      const re = /^(VAR|Fede|Fidi|Trent)$/.test(term)
        ? new RegExp('(?<![\\p{L}\\d])' + term + '(?![\\p{L}\\d])', 'u') : termRegex(term, 'u');
      if (re.test(text) && !hits.some(h => h[1] === fa)) hits.push([term, fa]);
    }
    return hits;
  }

  // Instruction for the offline Hy-MT3 model (kept short: the full channel prompt does not fit a phone)
  function offlinePrompt(text) {
    const g = glossary(text).map(([en, fa]) => en + ' = ' + fa).join(' ; ');
    return 'Translate the following text into Persian (Farsi), in very casual spoken everyday Persian, the way people talk on a Telegram football channel. ' +
      'Not formal and not bookish. Write verbs joined together like میخواد، میکنه، میشه، میگه، میتونه and use رو instead of را. ' +
      'Keep the exact meaning, do not add or drop anything, and do not strengthen or weaken certainty (interest is not agreement, talks are not a deal). ' +
      'Use Western digits for numbers and no quotation marks. ' +
      (g ? 'Use exactly these spellings: ' + g + '. ' : '') +
      'Note that you should only output the translated result without any additional explanation:\n\n' + text;
  }

  // Source detection only looks at attribution positions, never invents one
  function findSource(text) {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    let found = null, rest = [];
    const rank = { '🏅': 0, '🥇': 1, '🥈': 2, '🥉': 3 };
    for (let line of lines) {
      const bare = /^(🔗|@|\[|\(|via\b|source\s*:|fuente\s*:|المصدر)/i.test(line) || /^[^.!?]{0,40}\(@\w+\)$/.test(line);
      const lead = line.match(/^[^\p{L}@\[]*[\[(]?@?([^:\]\)\n]{2,35})[\]\)]?\s*:\s*/u);
      const tail = line.match(/\s*[\[(]([^\[\]()]{2,35})[\])]\s*$/u);
      const zone = bare ? line : [lead && lead[1], tail && tail[1]].filter(Boolean).join(' | ');
      let hit = null;
      for (const s of SOURCES) if (zone && s.slice(2).some(a => termRegex(a, 'u').test(zone))) { hit = s; break; }
      if (hit) {
        if (!found || rank[hit[1]] < rank[found[1]]) found = hit;
        if (bare) continue;
        if (lead && hit.slice(2).some(a => termRegex(a, 'u').test(lead[1]))) line = line.slice(lead[0].length);
        else line = line.slice(0, tail.index);
      } else if (/^🔗/.test(line) || /^@\w+$/.test(line)) continue; // repost account, not a source
      if (line) rest.push(line);
    }
    return { source: found ? found[0] + ' ' + found[1] : '', body: rest.join('\n') };
  }

  const W = (s) => new RegExp('(?<![\\p{L}\\u200c])' + s + '(?![\\p{L}\\u200c])', 'gu');
  const SPOKEN = [
    ['می[\\u200c ]?خواهند','میخوان'],['می[\\u200c ]?خواهد','میخواد'],['می[\\u200c ]?کنند','میکنن'],['می[\\u200c ]?کند','میکنه'],
    ['می[\\u200c ]?شوند','میشن'],['می[\\u200c ]?شود','میشه'],['می[\\u200c ]?گویند','میگن'],['می[\\u200c ]?گوید','میگه'],
    ['می[\\u200c ]?توانند','میتونن'],['می[\\u200c ]?تواند','میتونه'],['می[\\u200c ]?توانم','میتونم'],['می[\\u200c ]?دانند','میدونن'],
    ['می[\\u200c ]?داند','میدونه'],['می[\\u200c ]?روند','میرن'],['می[\\u200c ]?رود','میره'],['می[\\u200c ]?دهد','میده'],
    ['می[\\u200c ]?باشد','هست'],['را','رو'],['آنها','اونا'],['آن[\\u200c ]ها','اونا'],['آن','اون'],['هستند','هستن'],['کرده[\\u200c ]اند','کردن'],
    ['شده[\\u200c ]اند','شدن'],['شده است','شده'],['کرده است','کرده'],['است','هست']
  ].map(([a, b]) => [W(a), b]);

  // Safe mechanical rules, applied to every output (online and offline)
  function clean(t) {
    return t
      .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[«»]/g, '')
      .replace(/(?<![\p{L}])(ن?می)‌/gu, '$1')
      .replace(/تشوامنی/g, 'شوامنی').replace(/پیتارش/g, 'پیتارچ')
      .replace(/[ \t]*(?<!\.)[.。۔][ \t]*$/gm, '')
      .trim();
  }
  function colloquial(t) {
    for (const [re, b] of SPOKEN) t = t.replace(re, b);
    return clean(t);
  }

  // Split source text into the parts of the chosen template
  function plan(text, mode) {
    const { source, body } = findSource(text);
    let lines = body.split('\n').map(l => l.replace(/^[\s🟡⚪🔻🎤•▪️\-–]+/u, '').trim()).filter(Boolean);
    if (mode === 'auto') {
      if (/^[^\n]{0,60}(instagram story|story)\b/i.test(body)) mode = 'story';
      else if (lines.some(l => /[?؟？]$/.test(l)) || /^["“]/.test(lines[0] || '')) mode = 'interview';
      else if (lines.length > 2 && lines.filter(l => /\d/.test(l) && l.length < 45).length >= lines.length - 1) mode = 'stats';
      else mode = 'news';
    }
    let head = '';
    const named = lines.length > 1 && lines[0].length < 60 && !/[.?!؟。？！]$/.test(lines[0]);
    if (mode === 'news') {
      if (lines.length > 1 && lines[0].length < 120) head = lines.shift();
      else head = (lines[0] || '').split(/(?<=[.!?؟])\s|(?<=[。！？])/)[0];
    } else if (named) head = lines.shift().replace(/:$/, '');
    return { mode, source, head, lines };
  }

  function render(p, head, lines) {
    head = colloquial(head).replace(/[?؟？!！]/g, '').trim();
    lines = lines.map(colloquial).filter(Boolean);
    if (p.mode === 'news') return [`‼️ ${head} ‼️`, p.source, ...lines.map(l => '🟡 ' + l)].filter(Boolean).join('\n\n');
    if (p.mode === 'stats') return [head && `📊 ${head} ‼️`, lines.map(l => '⚪ ' + l).join('\n')].filter(Boolean).join('\n\n');
    if (p.mode === 'story' || p.mode === 'post') {
      const kind = p.mode === 'story' ? 'استوری' : 'پست';
      return [head && `${kind} ${head} تو اینستاگرام`, ...lines.map(l => '🔻' + l)].filter(Boolean).join('\n');
    }
    return [head && '🎤 ' + head, ...lines.map(l => /[?؟]$/.test(l) ? `🎤 ${l.replace(/[?؟]+$/, '').trim()} ⁉️` : '🔻' + l)]
      .filter(Boolean).join('\n');
  }

  const api = { glossary, offlinePrompt, findSource, clean, colloquial, plan, render };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules = api;
})(this);
