const $ = i => document.getElementById(i), s = chrome.storage.local;
const ver = async () => { const { codigo, estado } = await s.get(['codigo', 'estado']); $('c').hidden = !!codigo; $('o').hidden = !codigo; if (estado) { $('m').textContent = estado.texto; $('m').className = estado.erro ? 'e' : ''; } };
$('s').onclick = async () => { const k = $('k').value.trim(); if (!/^https?:\/\/[^|\/\s]+\|[\w-]{20,}$/.test(k)) { $('m').textContent = 'Código incompleto. Copie de novo no app.'; $('m').className = 'e'; return; } await s.set({ codigo: k }); chrome.runtime.sendMessage({ tipo: 'agora' }); ver(); };
$('a').onclick = () => chrome.runtime.sendMessage({ tipo: 'agora' });
$('t').onclick = async () => { await s.remove(['codigo', 'estado', 'ultima', 'tentou']); $('k').value = ''; $('m').textContent = 'Gere o código no app, em Ajustes.'; $('m').className = ''; ver(); };
chrome.storage.onChanged.addListener(ver); ver();
