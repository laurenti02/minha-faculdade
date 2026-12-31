// Avisa a extensão enquanto você usa o portal: ao abrir, ao trocar de página e ao voltar para a aba.
const avisar = () => { if (!document.hidden) chrome.runtime.sendMessage({ tipo: 'portal' }).catch(() => {}); };
let url = location.href; avisar();
document.addEventListener('visibilitychange', avisar);
setInterval(() => { if (location.href !== url) { url = location.href; avisar(); } }, 3000);
