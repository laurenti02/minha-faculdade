{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let db=null,itens=[],discs=[],pagos={},cfg={},loaded=false,editId=null,undoFn=null,tm;
const D=s=>new Date(String(s).slice(0,16)+':00-03:00'),H=36e5,p2=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const mid=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()),days=(d,n)=>Math.round((mid(d)-mid(n))/864e5);
const fmt=d=>d.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
const hora=d=>d.getHours()+'h'+p2(d.getMinutes());
const left=(d,n)=>{const x=days(d,n);return x<=0?'Hoje':x===1?'Amanhã':x+' dias'};
const tick='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" aria-hidden="true"><path d="M5 13l5 5L19 7"/></svg>';
const link=u=>/^https:\/\//.test(u||'')?`<a href="${esc(u)}" target="_blank" rel="noopener">Abrir no portal</a>`:'';
function row(x,n){const d=D(x.prazo),late=d<n,x7=days(d,n)<=7;
 return `<article class="it ${x.feito?'ok':''}"><button class="ck" data-ck="${esc(x.id)}" aria-pressed="${!!x.feito}" aria-label="${x.feito?'Desmarcar':'Marcar como feita'}: ${esc(x.titulo)}">${tick}</button><div><h3>${esc(x.titulo)}</h3><p class="m">${esc([x.tipo,x.disciplina].filter(Boolean).join(' · '))}</p><p>${esc(fmt(d))}, ${hora(d)}</p>${x.nota?`<p class="m">${esc(x.nota)}</p>`:''}<div class="a">${link(x.link)}${x.origem==='manual'?`<button data-ed="${esc(x.id)}">Editar</button>`:''}</div></div>${x.feito?'':`<span class="left ${x7&&!late?'now':''}">${late?'Encerrou':left(d,n)}</span>`}</article>`}
function meses(){const n=new Date(),v=+cfg.diaVencimento||0,ini=cfg.primeiroMes||key(n).slice(0,7);if(!v)return[];const [y,m]=ini.split('-').map(Number),out=[];
 for(let i=0;i<60&&out.length<6;i++){const l=new Date(y,m+i,0).getDate(),d=new Date(y,m-1+i,Math.min(v,l),23,59),k=key(d).slice(0,7);if(d<n&&pagos[k]?.pago&&days(n,d)>31)continue;out.push({k,d,pago:!!pagos[k]?.pago})}return out}
function draw(){if(!loaded)return;const n=new Date(),s=[...itens].filter(x=>x.prazo).sort((a,b)=>D(a.prazo)-D(b.prazo));
 const pend=s.filter(x=>!x.feito&&D(x.prazo)>=n),late=s.filter(x=>!x.feito&&D(x.prazo)<n).reverse(),done=s.filter(x=>x.feito).reverse(),ms=meses();
 $('pend').innerHTML=pend.map(x=>row(x,n)).join('')||'<p class="empty">Nada pendente. Quando sair uma prova ou entrega nova, ela aparece aqui.</p>';
 $('late').innerHTML=late.map(x=>row(x,n)).join('');$('lateBox').hidden=!late.length;$('done').innerHTML=done.map(x=>row(x,n)).join('');$('doneBox').hidden=!done.length;
 const all=[...pend.map(x=>({t:x.titulo,d:D(x.prazo),h:1})),...ms.filter(m=>!m.pago&&m.d>=n).map(m=>({t:'Mensalidade',d:m.d}))].sort((a,b)=>a.d-b.d),a=all[0];
 if(a){const h=(a.d-n)/H,x=days(a.d,n);const [q,u]=h<1?[Math.max(1,Math.floor(h*60)),'min']:h<48?[Math.floor(h),Math.floor(h)===1?'hora':'horas']:[x,'dias'];
  $('num').innerHTML=q+'<span>'+u+'</span>';const same=all.filter(z=>+z.d===+a.d);$('what').textContent=same.length>1?same.map(z=>z.t).join(' e '):a.t;$('when').textContent='Até '+fmt(a.d)+(a.h?', '+hora(a.d):'')}
 else{$('num').textContent='Livre';$('what').textContent='Nenhum prazo pendente';$('when').textContent=''}
 $('week').innerHTML=[0,1,2,3,4,5,6].map(i=>{const d=new Date(n.getFullYear(),n.getMonth(),n.getDate()+i),c=all.filter(z=>key(z.d)===key(d)).length;return `<div class="${c?'has':''}" title="${c} prazo(s)">${d.toLocaleDateString('pt-BR',{weekday:'short'}).slice(0,3)}<b>${d.getDate()}</b></div>`}).join('');
 $('disc').innerHTML=[...discs].sort((a,b)=>String(a.encerra||'9').localeCompare(String(b.encerra||'9'))).map(x=>{const p=Math.max(0,Math.min(100,+x.progresso||0));return `<article class="di"><div><h3>${esc(x.nome)}</h3><b>${p}%</b></div><div class="bar" style="display:block"><i style="width:${p}%"></i></div><div><span class="m">${x.encerra?'Encerra em '+esc(String(x.encerra).slice(0,10).split('-').reverse().join('/')):'Sem data limite'}</span><span class="m">${link(x.link)}</span></div></article>`}).join('')||'<p class="empty">As disciplinas aparecem depois que você conectar a extensão do Chrome.</p>';
 $('vencTxt').textContent=cfg.diaVencimento?'Vencem todo dia '+cfg.diaVencimento+'.':'';
 $('mens').innerHTML=ms.map(m=>{const x=days(m.d,n),nm=m.d.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});return `<article class="it ${m.pago?'ok':''}"><button class="ck" data-pg="${m.k}" aria-pressed="${m.pago}" aria-label="${m.pago?'Desmarcar':'Marcar como paga'}: ${nm}">${tick}</button><div><h3>${nm[0].toUpperCase()+nm.slice(1)}</h3><p>${fmt(m.d)}</p></div>${m.pago?'<span class="m">Paga</span>':`<span class="left ${x<=7?'now':''}">${x<0?'Venceu':left(m.d,n)}</span>`}</article>`}).join('');
 $('sync').textContent=cfg.ultimaConferencia?'Portal conferido em '+D(cfg.ultimaConferencia).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})+'. Ele é conferido quando você usa o app ou o portal no Chrome do computador.':''}
function toast(t,u){$('tt').textContent=t;undoFn=u||null;$('undo').hidden=!u;$('toast').hidden=false;clearTimeout(tm);tm=setTimeout(()=>$('toast').hidden=true,7000)}
async function save(fn,msg,u){if(!db)return toast('Sem conexão. Nada foi salvo.');try{await fn();toast(msg,u)}catch(e){toast(e.message||'Não deu para salvar. Tente de novo.')}}
const now=()=>{const d=new Date();return key(d)+'T'+p2(d.getHours())+':'+p2(d.getMinutes())};
document.addEventListener('click',e=>{const c=e.target.closest('[data-ck]'),g=e.target.closest('[data-pg]'),d=e.target.closest('[data-ed]');
 if(c){const x=itens.find(i=>i.id===c.dataset.ck),v=!x.feito,set=y=>db.doc('itens/'+x.id).update({feito:y,feitoEm:y?now():''});save(()=>set(v),v?'Marcada como feita':'Voltou para pendentes',()=>save(()=>set(!v),'Desfeito'))}
 if(g){const k=g.dataset.pg,v=!pagos[k]?.pago,set=y=>db.doc('mensalidades/'+k).set({pago:y,pagoEm:y?now():''});save(()=>set(v),v?'Mensalidade marcada como paga':'Mensalidade em aberto',()=>save(()=>set(!v),'Desfeito'))}
 if(d)open(itens.find(i=>i.id===d.dataset.ed))});
const F=['titulo','disciplina','tipo','dia','hora'];
function open(x){editId=x?.id||null;const v=x?{...x,dia:x.prazo.slice(0,10),hora:x.prazo.slice(11,16)}:{tipo:'Prova',hora:'23:59'};F.forEach(i=>$(i).value=v[i]||'');$('dt').textContent=x?'Editar prazo':'Novo prazo';$('del').hidden=!x;if(!$('dlg').open)$('dlg').showModal()}
$('add').onclick=()=>open();$('cancel').onclick=()=>$('dlg').close();$('undo').onclick=()=>undoFn?.();
$('f').onsubmit=e=>{e.preventDefault();const v={titulo:$('titulo').value.trim(),disciplina:$('disciplina').value.trim(),tipo:$('tipo').value,prazo:$('dia').value+'T'+$('hora').value};if(!v.titulo)return;const id=editId;$('dlg').close();save(()=>id?db.doc('itens/'+id).update(v):db.doc('itens/m'+Date.now()).set({...v,origem:'manual',feito:false}),'Prazo salvo')};
$('del').onclick=()=>{const {id,...x}=itens.find(i=>i.id===editId);$('dlg').close();save(()=>db.doc('itens/'+id).delete(),'Prazo excluído',()=>save(()=>db.doc('itens/'+id).set(x),'Desfeito'))};
function view(){const h=location.hash.slice(1),v=['prazos','disciplinas','mensalidades'].includes(h)?h:'prazos';document.querySelectorAll('main section').forEach(s=>s.hidden=s.id!=='v-'+v);document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))}
addEventListener('hashchange',()=>{view();scrollTo(0,0)});view();

async function api(rota,dados){let r;try{r=await fetch('/api/'+rota,dados?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados)}:{cache:'no-store'})}catch(e){throw new Error('Sem internet. Tente de novo.')}
 const j=await r.json().catch(()=>({}));if(!r.ok){if(r.status===401&&rota!=='entrar')porta(true);throw new Error(j.erro||'Algo deu errado. Tente de novo.')}return j}
const gravar=(caminho,op,dados)=>api('gravar',{caminho,op,dados}).then(carregar);
let temExt=false,temAviso=false;
db={doc:p=>({update:d=>gravar(p,'update',d),set:d=>gravar(p,'set',d),delete:()=>gravar(p,'delete')})};
async function carregar(){const j=await api('dados'),de=c=>j.docs.filter(d=>d.caminho.startsWith(c+'/')).map(d=>({...d.dados,id:d.caminho.split('/')[1]}));
 itens=de('itens');discs=de('disciplinas');pagos=Object.fromEntries(de('mensalidades').map(x=>[x.id,x]));cfg=de('config')[0]||{};temExt=j.extensao;loaded=true;draw();dica()}
function dica(){const t=!temAviso&&!cfg.ultimaConferencia?'Falta ligar os avisos e conectar a extensão do Chrome.':!temAviso?'Os avisos estão desligados neste aparelho.':!cfg.ultimaConferencia?'Conecte a extensão do Chrome para trazer seus prazos da ETEP.':'';$('dica').hidden=!t;$('dicat').textContent=t;$('ext').textContent=cfg.ultimaConferencia?'Conectada. '+$('sync').textContent.split('. ')[0]+'.':temExt?'Código gerado. Falta a primeira leitura do portal.':'Traz provas, entregas e disciplinas do portal. Sua senha da ETEP não é lida.';
 $('avb').textContent=temAviso?'Enviar aviso de teste':'Ligar avisos'}
function porta(conta){$('app').hidden=true;$('porta').hidden=false;$('pf').dataset.r=conta?'entrar':'criar';$('pt').textContent=conta?'Entre para ver seus prazos.':'Crie seu acesso. Use uma senha nova, diferente da senha da ETEP.';$('pb').textContent=conta?'Entrar':'Criar acesso';$('senha').autocomplete=conta?'current-password':'new-password'}
const abrir=async()=>{$('porta').hidden=true;$('app').hidden=false;await verAviso();try{await carregar()}catch(e){if(!loaded){$('num').textContent='Ops';$('what').textContent=e.message}}};
$('pf').onsubmit=async e=>{e.preventDefault();$('pe').textContent='';$('pb').disabled=true;try{await api($('pf').dataset.r,{email:$('email').value,senha:$('senha').value});$('senha').value='';await abrir()}catch(x){$('pe').textContent=x.message}$('pb').disabled=false};
async function verAviso(){try{const r=await navigator.serviceWorker.getRegistration(),s=await r?.pushManager?.getSubscription();temAviso=!!s&&Notification.permission==='granted'}catch(e){temAviso=false}}
async function ligar(){if(!('serviceWorker'in navigator&&'PushManager'in window))throw new Error('Este navegador não recebe avisos. Abra no Chrome do celular.');
 if(await Notification.requestPermission()!=='granted')throw new Error('Os avisos estão bloqueados. Libere nas configurações do site, no Chrome.');
 const r=await navigator.serviceWorker.ready,{chave}=await api('chave-push'),b=atob(chave.replace(/-/g,'+').replace(/_/g,'/'));
 const s=await r.pushManager.getSubscription()||await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(b,c=>c.charCodeAt(0))});await api('aparelho',s.toJSON());temAviso=true}
const acao=(id,f)=>$(id).onclick=async()=>{$(id).disabled=true;try{await f()}catch(e){$('ajd').close();toast(e.message)}$(id).disabled=false};
acao('avb',async()=>{await ligar();const r=await api('testar',{});dica();$('avt').textContent=r.enviados?'Avisos ligados. Enviei um de teste agora.':'Não consegui enviar o teste. Tente de novo.'});
acao('gc',async()=>{const r=await api('codigo',{});$('cod').value=location.origin+'|'+r.codigo;$('codb').hidden=false});
acao('cc',async()=>{await navigator.clipboard.writeText($('cod').value);$('cc').textContent='Copiado'});
acao('dvb',async()=>{await gravar('config/geral','update',{diaVencimento:+$('dv').value});$('ajd').close();toast('Dia salvo')});
acao('sair',async()=>{const r=await navigator.serviceWorker?.getRegistration();await (await r?.pushManager?.getSubscription())?.unsubscribe();await api('sair',{});location.reload()});
const ajustes=()=>{$('dv').value=cfg.diaVencimento||15;$('codb').hidden=true;dica();$('ajd').showModal()};$('aj').onclick=$('dicab').onclick=ajustes;$('ajf').onclick=()=>$('ajd').close();
// Conversa com a extensão, quando ela está instalada neste Chrome.
let lendo=false;document.addEventListener('mf-estado',e=>{let s={};try{s=JSON.parse(e.detail)}catch(x){}const era=lendo;lendo=!!s.lendo&&Date.now()-s.em<18e4;$('at').hidden=false;$('at').disabled=lendo;$('ats').textContent=lendo||s.erro?String(s.texto||''):'';if(era&&!lendo&&loaded){carregar().catch(()=>{});if(!s.erro)toast('Prazos atualizados')}});
$('at').onclick=()=>{$('at').disabled=true;$('ats').textContent='Começando a leitura…';document.dispatchEvent(new CustomEvent('mf-atualizar'))};document.dispatchEvent(new CustomEvent('mf-ola'));
setInterval(()=>{if(!document.hidden&&loaded&&!document.querySelector('dialog[open]'))carregar().catch(()=>{})},60000);
navigator.serviceWorker?.register('/sw.js').catch(()=>{});
setInterval(draw,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&loaded)carregar().catch(()=>{})});
(async()=>{try{const e=await api('estado');e.logado?await abrir():porta(e.temConta)}catch(e){porta(true);$('pe').textContent=e.message}})();
}
