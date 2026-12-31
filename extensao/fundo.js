importScripts('ler.js');
const BASE = 'https://etepead.grupoa.education/plataforma/', guarda = chrome.storage.local;
let rodando = false;
const estado = (texto, erro = false, lendo = false) => guarda.set({ estado: { texto, erro, lendo, em: Date.now() } });
const hoje = () => new Date().toLocaleDateString('sv-SE');
// Segue assim que o endereço muda; quem espera o conteúdo aparecer são as funções de ler.js.
async function ir(tab, url) {
  await new Promise((ok, no) => {
    const t = setTimeout(() => { chrome.tabs.onUpdated.removeListener(f); no(new Error('O portal não abriu. Entre no portal da ETEP e tente de novo.')); }, 45000);
    const f = (id, m, aba) => { if (id === tab && (m.url || m.status === 'complete') && aba.url?.startsWith(url)) { clearTimeout(t); chrome.tabs.onUpdated.removeListener(f); ok(); } };
    chrome.tabs.onUpdated.addListener(f); chrome.tabs.update(tab, { url }).catch(no);
  });
}
const rodar = async (tab, func, args = []) => (await chrome.scripting.executeScript({ target: { tabId: tab }, injectImmediately: true, func, args }))[0]?.result;
async function atualizar() {
  if (rodando) return; rodando = true; let tab;
  try {
    const { codigo } = await guarda.get('codigo'); if (!codigo) throw new Error('Cole o código de conexão primeiro.');
    const [app, chave] = codigo.split('|'); await guarda.set({ tentou: Date.now() }); await estado('Lendo suas disciplinas…', false, true);
    tab = (await chrome.tabs.create({ url: 'about:blank', active: false })).id;
    await ir(tab, BASE + 'my-enrollments/courses');
    const cursos = await rodar(tab, lerCursos); if (!cursos?.length) throw new Error('Não achei suas disciplinas. Entre no portal da ETEP e tente de novo.');
    const abertos = cursos.filter(x => x.encerra && x.encerra >= hoje()), alvo = abertos.filter(x => !x.institucional && x.progresso < 100).slice(0, 25), itens = []; let falhas = 0;
    for (const [i, x] of alvo.entries()) {
      await estado(`Lendo ${i + 1} de ${alvo.length}: ${x.nome}`, false, true);
      try { await ir(tab, BASE + 'course/' + x.id); const l = await rodar(tab, lerDisciplina, [x.id]); if (!l) falhas++; else itens.push(...l.filter(y => y.prazo >= hoje()).map(y => ({ ...y, disciplina: x.nome }))); } catch { falhas++; }
    }
    const lista = (abertos.some(x => !x.institucional) ? abertos.filter(x => !x.institucional) : cursos).map(({ id, nome, encerra, progresso }) => ({ id, nome, encerra, progresso }));
    if (alvo.length && falhas === alvo.length) throw new Error('Não consegui ler nenhuma disciplina. O portal pode ter mudado.');
    const r = await fetch(app + '/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + chave }, body: JSON.stringify({ disciplinas: lista, itens }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.erro || 'O app não respondeu.');
    if (!falhas) await guarda.set({ ultima: Date.now() });
    await estado(`${itens.length} prazo(s) enviados para o app.` + (falhas ? ` ${falhas} disciplina(s) não abriram; tente de novo.` : ''), falhas > 0);
  } catch (e) { await estado(e.message === 'Failed to fetch' ? 'Sem conexão com o app.' : e.message, true); }
  finally { rodando = false; if (tab) chrome.tabs.remove(tab).catch(() => {}); }
}
chrome.runtime.onMessage.addListener((m, de, resp) => {
  if (m.tipo === 'agora') atualizar();
  // Só lê enquanto você usa: a cada 30 minutos no portal e 10 minutos ao abrir o app.
  const pausa = { portal: 18e5, app: 6e5 }[m.tipo];
  if (pausa) guarda.get(['codigo', 'tentou']).then(s => { if (s.codigo && Date.now() - (s.tentou || 0) > pausa) atualizar(); });
  resp(true);
});
