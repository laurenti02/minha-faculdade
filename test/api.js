// Precisa de DATABASE_URL apontando para um banco VAZIO de teste e do servidor local: node dev.js
const assert = require('assert'), B = process.env.BASE || 'http://localhost:3000'; let ck = '';
const f = async (m, r, b, h = {}) => { const x = await fetch(B + '/api/' + r, { method: m, headers: { ...(b ? { 'Content-Type': 'application/json' } : {}), cookie: ck, ...h }, body: b && JSON.stringify(b) }); const s = x.headers.get('set-cookie'); if (s) ck = s.split(';')[0]; return { st: x.status, j: await x.json() }; };
(async () => {
  assert.equal((await f('GET', 'dados')).st, 401);
  assert.equal((await f('POST', 'criar', { email: 'a@b.co', senha: 'curta' })).st, 400);
  assert.equal((await f('POST', 'criar', { email: 'a@b.co', senha: 'senha-teste-1' })).st, 200);
  assert.equal((await f('POST', 'criar', { email: 'x@b.co', senha: 'senha-teste-2' })).st, 403);
  const { codigo } = (await f('POST', 'codigo', {})).j, au = { Authorization: 'Bearer ' + codigo };
  const env = { disciplinas: [{ id: '1', nome: 'Eng', progresso: 15, encerra: '2099-01-01' }], itens: [{ curso: '1', titulo: 'Prova X', tipo: 'Prova', prazo: '2099-01-01T23:59' }] };
  assert.equal((await f('POST', 'sync', env, { Authorization: 'Bearer ' + 'x'.repeat(32) })).st, 401);
  assert.equal((await f('POST', 'sync', env, au)).j.novos, 1);
  let d = (await f('GET', 'dados')).j.docs, it = d.find(x => x.caminho.startsWith('itens/'));
  assert.equal((await f('POST', 'gravar', { caminho: it.caminho, op: 'update', dados: { feito: true, titulo: 'hack' } })).st, 200);
  assert.equal((await f('POST', 'gravar', { caminho: it.caminho, op: 'delete' })).st, 403);
  env.itens[0].prazo = '2099-02-01T23:59'; assert.equal((await f('POST', 'sync', env, au)).j.novos, 0);
  d = (await f('GET', 'dados')).j.docs; it = d.find(x => x.caminho.startsWith('itens/')).dados;
  assert.deepEqual([it.feito, it.titulo, it.prazo], [true, 'Prova X', '2099-02-01T23:59']);
  assert.equal((await f('POST', 'gravar', { caminho: 'itens/m1', op: 'set', dados: { titulo: 'Meu', prazo: '2099-13-01T10:00' } })).st, 400);
  assert.equal((await f('POST', 'gravar', { caminho: 'itens/m1', op: 'set', dados: { titulo: 'Meu', prazo: '2099-12-01T10:00' } })).st, 200);
  assert.equal((await f('POST', 'gravar', { caminho: 'itens/m1', op: 'delete' })).st, 200);
  assert.equal((await f('POST', 'gravar', { caminho: 'mensalidades/2027-01', op: 'set', dados: { pago: true } })).st, 200);
  assert.equal((await f('POST', 'aparelho', { endpoint: 'https://localhost/x', keys: { p256dh: 'a', auth: 'b' } })).st, 400);
  assert.equal((await f('GET', 'cron')).st, 200); await f('POST', 'sair', {}); assert.equal((await f('GET', 'dados')).st, 401);
  for (let i = 0; i < 10; i++) assert.equal((await f('POST', 'entrar', { email: 'a@b.co', senha: 'errada-errada' })).st, 401);
  assert.equal((await f('POST', 'entrar', { email: 'a@b.co', senha: 'senha-teste-1' })).st, 429); console.log('api ok');
})().catch(e => { console.error(e); process.exit(1); });
