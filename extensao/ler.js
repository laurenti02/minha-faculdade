// Funções que rodam na página do portal. Só leem a tela e abrem as seções; nunca clicam em prova ou em Iniciar.
async function lerCursos() {
  const espera = ms => new Promise(r => setTimeout(r, ms)), out = {};
  const links = () => [...document.querySelectorAll('a[href*="/plataforma/course/"][aria-label]')].filter(a => /^Ir para/.test(a.getAttribute('aria-label')));
  for (let i = 0; i < 40 && !links().length; i++) await espera(500);
  if (!links().length) return null;
  for (let pg = 0; pg < 6; pg++) {
    await espera(800);
    for (const a of links()) {
      const t = a.getAttribute('aria-label'), id = /course\/(\d+)/.exec(a.getAttribute('href'))?.[1], f = /Encerra: (\d\d)\/(\d\d)\/(\d{4})/.exec(t);
      if (id) out[id] = { id, nome: t.replace(/^Ir para (a )?disciplina /, '').split(/\. \d\d\. |\. Início|\. Progresso|\. Encerra/)[0].trim(), encerra: f ? `${f[3]}-${f[2]}-${f[1]}` : '', progresso: +(/Progresso do curso: (\d+)/.exec(t)?.[1] || 0), institucional: /\. 11\. INSTITUCIONAL/.test(t) };
    }
    const b = [...document.querySelectorAll('button[aria-label="Next page"]')].find(x => x.offsetParent);
    if (!b || b.disabled) break;
    const antes = links()[0]?.getAttribute('href'); b.click();
    for (let i = 0; i < 20 && links()[0]?.getAttribute('href') === antes; i++) await espera(300);
  }
  return Object.values(out);
}
async function lerDisciplina(id) {
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const secoes = () => [...document.querySelectorAll('button.v-expansion-panel-header')];
  for (let i = 0; i < 40 && !secoes().length; i++) await espera(500);
  if (!secoes().length || !location.pathname.includes('/course/' + id)) return null;
  for (const b of secoes()) if (b.getAttribute('aria-expanded') === 'false' && /AVALIA|ENTREGA|ATIVIDADE|PROVA|DESAFIO/i.test(b.innerText)) { b.click(); await espera(400); }
  await espera(2500);
  const out = [];
  for (const i of document.querySelectorAll('i[data-testid^="iconTopic-"]')) {
    let p = i; while (p && !p.querySelector('h3')) p = p.parentElement; if (!p) continue;
    const t = p.innerText.replace(/\s+/g, ' '), fim = /(Fim|Prazo): ?(\d\d)\/(\d\d)\/(\d{4}) - (\d\d:\d\d)/.exec(t); if (!fim) continue;
    const tent = /(\d+) de (\d+) tentativa/.exec(t), vale = /Vale: ?([\d.,]+)/.exec(t)?.[1];
    out.push({ curso: id, titulo: p.querySelector('h3').innerText.trim(), tipo: fim[1] === 'Fim' ? 'Prova' : 'Atividade', prazo: `${fim[4]}-${fim[3]}-${fim[2]}T${fim[5]}`,
      nota: [vale && `Vale ${vale}.`, tent && `${tent[1]} de ${tent[2]} tentativas usadas.`, fim[1] === 'Fim' && 'Confira também o calendário do portal: ele pode mostrar data ou hora anterior.'].filter(Boolean).join(' '),
      concluido: +(p.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow') || 0) >= 100 || /Ver resultados/i.test(t) || !!(tent && +tent[1] > 0) });
  }
  return out;
}
