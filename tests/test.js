const assert = require('assert');
const R = require('../app/src/main/assets/www/rules.js');

assert.strictEqual(R.clean('او می‌گوید «۷۰» گل.'), 'او میگوید 70 گل');
assert.strictEqual(R.colloquial('او می‌خواهد تیم را ترک کند.'), 'او میخواد تیم رو ترک کند');
assert.strictEqual(R.colloquial('ایران و استان'), 'ایران و استان');

const gl = R.glossary('Mbappe and Tchouaméni met Rodrygo at Camp Nou, Various, and a Release Clause');
assert.deepStrictEqual(gl.map(x => x[1]).sort(), ['اسپاتیفای نیوکمپ','اورلین شوامنی','بند فسخ','رودریگو','کیلیان امباپه'].sort());
assert.deepStrictEqual(R.glossary('Fede Valverde and rodri').map(x => x[1]).sort(), ['رودری','فدریکو والورده','فده'].sort());
assert.ok(R.offlinePrompt('Rodri signs').includes('Rodri = رودری'));
assert.ok(R.offlinePrompt('Hello').endsWith('Hello'));

assert.strictEqual(R.findSource('Real Madrid want him. [@MarcaNews]\n🔗 Madrid Xtra (@MadridXtra)').source, '');
assert.strictEqual(R.findSource('🚨 Fabrizio Romano: Real Madrid are interested.').source, 'فابریتزیو رومانو 🏅');
assert.strictEqual(R.findSource('Madrid are monitoring him. [Marca]').source, 'مارکا 🥈');
assert.strictEqual(R.findSource('Real Madrid scored a great goal as expected.').source, '');

const p = R.plan('Real Madrid open talks\nThe club is monitoring options.\n@FabrizioRomano', 'auto');
assert.strictEqual(p.mode, 'news');
assert.strictEqual(R.render(p, 'تیتر', ['متن.']), '‼️ تیتر ‼️\n\nفابریتزیو رومانو 🏅\n\n🟡 متن');
assert.strictEqual(R.plan('Carvajal\nWhen did you decide?\nAt the end of the season.', 'auto').mode, 'interview');
console.log('all tests passed');
