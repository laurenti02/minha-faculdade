// Liga o app à extensão: atualiza ao abrir, atende o botão Atualizar e mostra o andamento.
const contar = async () => { const { estado, codigo } = await chrome.storage.local.get(['estado', 'codigo']);
  if (codigo) document.dispatchEvent(new CustomEvent('mf-estado', { detail: JSON.stringify(estado || {}) })); };
const pedir = tipo => chrome.runtime.sendMessage({ tipo }).catch(() => {});
document.addEventListener('mf-atualizar', () => pedir('agora'));
document.addEventListener('mf-ola', contar);
document.addEventListener('visibilitychange', () => { if (!document.hidden) pedir('app'); });
chrome.storage.onChanged.addListener(contar); contar(); if (!document.hidden) pedir('app');
