const assert = require('assert');
const R = require('../app/src/main/assets/www/rules.js');

assert.strictEqual(R.clean('او می‌گوید «۷۰» گل.'), 'او میگوید 70 گل');
assert.strictEqual(R.colloquial('او می‌خواهد تیم را ترک کند.'), 'او میخواد تیم رو ترک کند');
assert.strictEqual(R.colloquial('ایران و استان'), 'ایران و استان');

const g = R.protect('Mbappe and Tchouaméni met Rodrygo, not Rodri, at Camp Nou. Various.');
assert.deepStrictEqual([...g.map].sort(), ['کیلیان امباپه','اورلین شوامنی','رودریگو','رودری','اسپاتیفای نیوکمپ'].map(x => x === 'کیلیان امباپه' ? 'کیلیان امباپه' : x).sort());
assert.ok(g.text.includes('Various'));
assert.ok(R.restore(g.text, g.map).ok);
assert.ok(!R.restore('lost', g.map).ok);

assert.strictEqual(R.findSource('Real Madrid want him. [@MarcaNews]\n🔗 Madrid Xtra (@MadridXtra)').source, '');
assert.strictEqual(R.findSource('🚨 Fabrizio Romano: Real Madrid are interested.').source, 'فابریتزیو رومانو 🏅');
assert.strictEqual(R.findSource('Madrid are monitoring him. [Marca]').source, 'مارکا 🥈');
assert.strictEqual(R.findSource('Real Madrid scored a great goal as expected.').source, '');

const p = R.plan('Real Madrid open talks\nThe club is monitoring options.\n@FabrizioRomano', 'auto');
assert.strictEqual(p.mode, 'news');
assert.strictEqual(R.render(p, 'تیتر', ['متن.']), '‼️ تیتر ‼️\n\nفابریتزیو رومانو 🏅\n\n🟡 متن');
assert.strictEqual(R.plan('Carvajal\nWhen did you decide?\nAt the end of the season.', 'auto').mode, 'interview');
console.log('all tests passed');
