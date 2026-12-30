// Toda a API do app em uma função. Guarda os dados em Postgres (DATABASE_URL).
const { Pool } = require('pg');
const webpush = require('web-push');
const c = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(c.scrypt);

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const pool = url ? new Pool({ connectionString: url, max: 3 }) : null;
const q = (s, p) => pool.query(s, p);
let pronto;
const preparar = () => (pronto ||= q(`
 create table if not exists usuarios(id int primary key default 1 check(id=1), email text not null, senha text not null);
 create table if not exists sessoes(hash text primary key, expira timestamptz not null);
 create table if not exists docs(caminho text primary key, dados jsonb not null);
 create table if not exists aparelhos(endpoint text primary key, dados jsonb not null);
 create table if not exists enviados(chave text primary key, em timestamptz default now());
 create table if not exists tentativas(em timestamptz default now());
 create table if not exists chaves(nome text primary key, valor text not null);
 insert into docs values('config/geral','{"diaVencimento":15}') on conflict do nothing;`)
 .catch(e => { pronto = null; throw e; }));

const sha = s => c.createHash('sha256').update(s).digest('hex');
class Erro extends Error { constructor(st, m) { super(m); this.st = st; } }
const txt = (v, n) => String(v ?? '').trim().slice(0, n);
const PRAZO = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$/;
const agoraSP = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).replace(' ', 'T').slice(0, 16);
const dia = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;

async function corpo(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  let s = ''; for await (const p of req) { s += p; if (s.length > 3e5) throw new Erro(413, 'Muito grande'); }
  try { return s ? JSON.parse(s) : {}; } catch { throw new Erro(400, 'Pedido inválido'); }
}
const cookie = req => /(?:^|;\s*)sessao=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
async function logado(req) {
  const t = cookie(req); if (!t) return false;
  return (await q('select 1 from sessoes where hash=$1 and expira>now()', [sha(t)])).rowCount > 0;
}
async function abrirSessao(req, res) {
  const t = c.randomBytes(32).toString('base64url');
  await q('delete from sessoes where expira<now()');
  await q("insert into sessoes values($1, now()+interval '180 days')", [sha(t)]);
  const s = /^(localhost|127\.)/.test(req.headers.host || '') ? '' : ' Secure;';
  res.setHeader('Set-Cookie', `sessao=${t}; Path=/; HttpOnly;${s} SameSite=Lax; Max-Age=15552000`);
}
async function cifrar(s) { const sal = c.randomBytes(16); return sal.toString('hex') + ':' + (await scrypt(s, sal, 64)).toString('hex'); }
async function confere(s, g) { const [a, b] = g.split(':'); return c.timingSafeEqual(await scrypt(s, Buffer.from(a, 'hex'), 64), Buffer.from(b, 'hex')); }

async function chavesPush() {
  let r = await q("select valor from chaves where nome='vapid'");
  if (!r.rowCount) {
    await q("insert into chaves values('vapid',$1) on conflict do nothing", [JSON.stringify(webpush.generateVAPIDKeys())]);
    r = await q("select valor from chaves where nome='vapid'");
  }
  return JSON.parse(r.rows[0].valor);
}
async function enviar(msg) {
  const ap = (await q('select * from aparelhos')).rows; if (!ap.length) return 0;
  const k = await chavesPush(); let ok = 0;
  await Promise.all(ap.map(async a => {
    try {
      await webpush.sendNotification(a.dados, JSON.stringify(msg), { TTL: 86400, urgency: 'high', timeout: 8000,
        vapidDetails: { subject: process.env.APP_URL || 'https://vercel.com', publicKey: k.publicKey, privateKey: k.privateKey } });
      ok++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await q('delete from aparelhos where endpoint=$1', [a.endpoint]);
      else console.error('push', e.statusCode || e.message);
    }
  }));
  return ok;
}
// Um único aviso por prazo, quando faltam 7 dias ou menos.
async function avisar() {
  const agora = agoraSP(), hoje = dia(agora);
  const docs = Object.fromEntries((await q('select * from docs')).rows.map(r => [r.caminho, r.dados]));
  const lista = [];
  for (const [p, d] of Object.entries(docs)) if (p.startsWith('itens/') && !d.feito && d.prazo >= agora && dia(d.prazo) - hoje <= 7)
    lista.push({ chave: p + '|' + d.prazo, falta: dia(d.prazo) - hoje, titulo: d.titulo, corpo: [d.disciplina, `até ${d.prazo.slice(8, 10)}/${d.prazo.slice(5, 7)} às ${d.prazo.slice(11).replace(':', 'h')}`].filter(Boolean).join(', '), url: '/#prazos' });
  const v = +docs['config/geral']?.diaVencimento || 0;
  if (v) for (const i of [0, 1]) {
    const b = new Date(Date.UTC(+agora.slice(0, 4), +agora.slice(5, 7) - 1 + i, 1)), m = b.toISOString().slice(0, 7);
    const ult = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0)).getUTCDate();
    const venc = m + '-' + String(Math.min(v, ult)).padStart(2, '0'), falta = dia(venc) - hoje;
    if (falta >= 0 && falta <= 7 && !docs['mensalidades/' + m]?.pago) lista.push({ chave: 'mens|' + venc, falta, titulo: 'Mensalidade da faculdade', corpo: `vence em ${venc.slice(8)}/${venc.slice(5, 7)}`, url: '/#mensalidades' });
  }
  let n = 0;
  for (const x of lista) {
    // Reserva antes de enviar, para duas execuções juntas não repetirem o aviso.
    if (!(await q('insert into enviados(chave) values($1) on conflict do nothing', [x.chave])).rowCount) continue;
    const quando = x.falta === 0 ? 'Hoje' : x.falta === 1 ? 'Amanhã' : `Faltam ${x.falta} dias`;
    if (await enviar({ titulo: `${quando}: ${x.titulo}`, corpo: x.corpo, url: x.url, tag: x.chave })) n++;
    else await q('delete from enviados where chave=$1', [x.chave]);
  }
  return n;
}

const rotas = {
  async 'GET estado'(req) { return { temConta: (await q('select 1 from usuarios')).rowCount > 0, logado: await logado(req) }; },
  async 'POST criar'(req, res, b) {
    const email = txt(b.email, 200).toLowerCase(), senha = String(b.senha || '');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Erro(400, 'Confira o e-mail.');
    if (senha.length < 8 || senha.length > 200) throw new Erro(400, 'A senha precisa ter pelo menos 8 caracteres.');
    if (!(await q('insert into usuarios(email,senha) values($1,$2) on conflict do nothing', [email, await cifrar(senha)])).rowCount) throw new Erro(403, 'Este app já tem dona.');
    await abrirSessao(req, res); return { ok: true };
  },
  async 'POST entrar'(req, res, b) {
    await q("delete from tentativas where em<now()-interval '15 minutes'");
    if ((await q('select count(*)::int n from tentativas')).rows[0].n >= 10) throw new Erro(429, 'Muitas tentativas. Espere 15 minutos.');
    const u = (await q('select * from usuarios')).rows[0], ok = u && await confere(String(b.senha || '').slice(0, 200), u.senha);
    if (!ok || u.email !== txt(b.email, 200).toLowerCase()) { await q('insert into tentativas default values'); throw new Erro(401, 'E-mail ou senha não conferem.'); }
    await abrirSessao(req, res); return { ok: true };
  },
  // Recebe os prazos da extensão do Chrome, com o código de conexão.
  async 'POST sync'(req, res, b) {
    const t = /^Bearer ([\w-]{20,})$/.exec(req.headers.authorization || '')?.[1];
    if (!t || !(await q("select 1 from chaves where nome='extensao' and valor=$1", [sha(t)])).rowCount) throw new Erro(401, 'Código de conexão inválido. Gere outro no app.');
    const ds = Array.isArray(b.disciplinas) ? b.disciplinas.slice(0, 60) : [], is = Array.isArray(b.itens) ? b.itens.slice(0, 200) : [];
    if (!ds.length) throw new Erro(400, 'Nenhuma disciplina recebida.');
    const link = id => 'https://etepead.grupoa.education/plataforma/course/' + id, con = await pool.connect(); let novos = 0;
    try {
      await con.query('begin'); await con.query("delete from docs where caminho like 'disciplinas/%'");
      for (const d of ds) { const id = txt(d.id, 20); if (!/^\d+$/.test(id)) continue;
        await con.query('insert into docs values($1,$2) on conflict(caminho) do update set dados=excluded.dados', ['disciplinas/' + id, { nome: txt(d.nome, 150), progresso: Math.max(0, Math.min(100, Math.round(+d.progresso || 0))), encerra: /^\d{4}-\d\d-\d\d$/.test(d.encerra) ? d.encerra : '', link: link(id) }]); }
      for (const x of is) { const id = txt(x.curso, 20), titulo = txt(x.titulo, 160); if (!/^\d+$/.test(id) || !titulo || !PRAZO.test(x.prazo)) continue;
        const p = 'itens/p' + sha(id + '|' + titulo).slice(0, 16), a = (await con.query('select dados from docs where caminho=$1', [p])).rows[0]?.dados; if (!a) novos++;
        await con.query('insert into docs values($1,$2) on conflict(caminho) do update set dados=excluded.dados', [p, { ...a, titulo, disciplina: txt(x.disciplina, 150), tipo: x.tipo === 'Prova' ? 'Prova' : 'Atividade', prazo: x.prazo, nota: txt(x.nota, 300), link: link(id), origem: 'portal', feito: !!(a?.feito || x.concluido) }]); }
      await con.query("update docs set dados=dados||jsonb_build_object('ultimaConferencia',$1::text) where caminho='config/geral'", [agoraSP()]);
      await con.query('commit');
    } catch (e) { await con.query('rollback'); throw e; } finally { con.release(); }
    await avisar(); return { ok: true, itens: is.length, novos };
  },
  async 'GET cron'(req) {
    if (process.env.CRON_SECRET && req.headers.authorization !== 'Bearer ' + process.env.CRON_SECRET) throw new Erro(401, 'Não autorizado');
    await avisar(); return { ok: true };
  },
};
const privadas = {
  async 'GET dados'() { return { docs: (await q('select * from docs')).rows, extensao: (await q("select 1 from chaves where nome='extensao'")).rowCount > 0 }; },
  async 'POST sair'(req, res) { await q('delete from sessoes where hash=$1', [sha(cookie(req))]); res.setHeader('Set-Cookie', 'sessao=; Path=/; HttpOnly; Max-Age=0'); return { ok: true }; },
  async 'POST gravar'(req, res, b) {
    const p = txt(b.caminho, 80), d = b.dados || {}; let m;
    if ((m = /^mensalidades\/(\d{4}-(0[1-9]|1[0-2]))$/.exec(p))) { await por(p, { pago: !!d.pago, pagoEm: txt(d.pagoEm, 16) }); return { ok: true }; }
    if (p === 'config/geral') { const v = Math.round(+d.diaVencimento); if (!(v >= 1 && v <= 31)) throw new Erro(400, 'Dia inválido.'); const a = await ler(p); await por(p, { ...a, diaVencimento: v }); return { ok: true }; }
    if (!/^itens\/[\w-]{1,40}$/.test(p)) throw new Erro(400, 'Pedido inválido');
    const a = await ler(p);
    if (b.op === 'delete') { if (a && a.origem !== 'manual') throw new Erro(403, 'Prazos do portal não podem ser excluídos.'); await q('delete from docs where caminho=$1', [p]); return { ok: true }; }
    if (b.op === 'update' && !a) throw new Erro(404, 'Prazo não encontrado.');
    const n = { ...a }; if ('feito' in d) { n.feito = !!d.feito; n.feitoEm = txt(d.feitoEm, 16); }
    if (!a || a.origem === 'manual') { n.origem = 'manual'; n.feito = !!n.feito;
      for (const [k, t] of [['titulo', 120], ['disciplina', 100]]) if (k in d) n[k] = txt(d[k], t);
      if ('tipo' in d) n.tipo = ['Prova', 'Atividade'].includes(d.tipo) ? d.tipo : 'Outro'; if ('prazo' in d) n.prazo = d.prazo;
      if (!n.titulo || !PRAZO.test(n.prazo)) throw new Erro(400, 'Confira o nome e a data.'); }
    await por(p, n); return { ok: true };
  },
  async 'GET chave-push'() { return { chave: (await chavesPush()).publicKey }; },
  async 'POST aparelho'(req, res, b) {
    let h; try { h = new URL(b.endpoint); } catch { throw new Erro(400, 'Aparelho inválido'); }
    // Só serviços de notificação conhecidos, para o servidor não chamar endereços quaisquer.
    if (h.protocol !== 'https:' || !/(^|\.)(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(h.hostname) || !b.keys?.p256dh || !b.keys?.auth) throw new Erro(400, 'Aparelho inválido');
    await q('insert into aparelhos values($1,$2) on conflict(endpoint) do update set dados=excluded.dados', [b.endpoint, { endpoint: b.endpoint, keys: { p256dh: b.keys.p256dh, auth: b.keys.auth } }]); return { ok: true };
  },
  async 'POST testar'() { return { enviados: await enviar({ titulo: 'Avisos ligados', corpo: 'Você vai ser avisada 7 dias antes de cada prazo.', url: '/', tag: 'teste' }) }; },
  async 'POST codigo'() { const t = c.randomBytes(24).toString('base64url'); await q("insert into chaves values('extensao',$1) on conflict(nome) do update set valor=excluded.valor", [sha(t)]); return { codigo: t }; },
};
const ler = async p => (await q('select dados from docs where caminho=$1', [p])).rows[0]?.dados;
const por = (p, d) => q('insert into docs values($1,$2) on conflict(caminho) do update set dados=excluded.dados', [p, d]);

module.exports = async (req, res) => {
  const u = new URL(req.url, 'http://x'), rota = u.searchParams.get('rota') || u.pathname.replace(/^\/api\/?/, ''), k = req.method + ' ' + rota;
  const fim = (st, o) => { res.statusCode = st; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  if (rota === 'sync') { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type'); if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); } }
  try {
    if (!pool) throw new Erro(503, 'Falta ligar o banco de dados (DATABASE_URL) na Vercel.');
    const priv = Object.hasOwn(privadas, k), f = priv ? privadas[k] : Object.hasOwn(rotas, k) && rotas[k]; if (!f) throw new Erro(404, 'Não existe');
    if (req.method === 'POST' && !/^application\/json/.test(req.headers['content-type'] || '')) throw new Erro(415, 'Formato inválido');
    await preparar(); if (priv && !await logado(req)) throw new Erro(401, 'Entre de novo.');
    fim(200, await f(req, res, req.method === 'POST' ? await corpo(req) : {}));
  } catch (e) { if (!e.st) console.error(e); fim(e.st || 500, { erro: e.st ? e.message : 'Algo deu errado. Tente de novo.' }); }
};
