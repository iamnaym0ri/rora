// node c.mjs eval|tap|mark "<js or note>" : talk to rec.mjs's control server
const [a, e] = process.argv.slice(2);
const r = await fetch('http://127.0.0.1:9339/' + a + '?e=' + encodeURIComponent(e || ''));
console.log(await r.text());
