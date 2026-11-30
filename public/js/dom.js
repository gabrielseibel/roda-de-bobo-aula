// Utilitários de tela: escape de HTML, "morph" (atualiza o DOM sem recriar tudo, para não
// perder o foco e o texto digitado), cronômetros vivos e avisos.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export const cls = (...xs) => xs.filter(Boolean).join(' ');

export function morph(target, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  patchChildren(target, tpl.content);
}

function sameNode(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false;
  if (a.nodeType === 1) return a.getAttribute('data-key') === b.getAttribute('data-key');
  return true;
}

function patchChildren(parent, next) {
  const a = [...parent.childNodes];
  const b = [...next.childNodes];
  for (let i = 0; i < b.length; i++) {
    const na = a[i], nb = b[i];
    if (!na) { parent.appendChild(nb); continue; }
    if (!sameNode(na, nb)) { parent.replaceChild(nb, na); continue; }
    if (na.nodeType !== 1) { if (na.nodeValue !== nb.nodeValue) na.nodeValue = nb.nodeValue; continue; }
    if (na.hasAttribute('data-static')) continue; // controlado por fora (ex.: o disco da roleta girando)
    patchAttrs(na, nb);
    const tag = na.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      syncField(na, nb);
      if (tag !== 'SELECT') continue;
    }
    patchChildren(na, nb);
  }
  for (let i = a.length - 1; i >= b.length; i--) parent.removeChild(a[i]);
}

function patchAttrs(a, b) {
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
}

/** Campos com data-sync seguem o servidor (se não estiverem em foco); os outros guardam o que o usuário digitou. */
function syncField(a, b) {
  if (!b.hasAttribute('data-sync') || document.activeElement === a) return;
  if (a.type === 'checkbox' || a.type === 'radio') a.checked = b.hasAttribute('checked');
  else if (a.tagName === 'TEXTAREA') a.value = b.textContent;
  else if (a.tagName === 'SELECT') {
    const sel = [...b.options].findIndex((o) => o.hasAttribute('selected'));
    if (sel >= 0) a.selectedIndex = sel;
  } else a.value = b.getAttribute('value') ?? '';
}

// ---------------------------------------------------------------- relógio
let offset = 0; // servidor - local
export function syncClock(serverNow) { if (serverNow) offset = serverNow - Date.now(); }
export const now = () => Date.now() + offset;

export function timerHtml(jogo, totalMs) {
  if (jogo.pausado) return `<div class="timer paused"><div class="bar"><i style="width:${pct(jogo.restante, totalMs)}%"></i></div><span class="secs">${Math.ceil((jogo.restante || 0) / 1000)}</span></div>`;
  if (!jogo.deadline) return '';
  return `<div class="timer" data-deadline="${jogo.deadline}" data-total="${totalMs}"><div class="bar"><i></i></div><span class="secs"></span></div>`;
}
const pct = (rest, total) => Math.max(0, Math.min(100, (100 * (rest || 0)) / (total || 1)));

let lastTick = {};
export function startTicker(onTick) {
  setInterval(() => {
    for (const el of document.querySelectorAll('[data-deadline]')) {
      const rest = Number(el.dataset.deadline) - now();
      const total = Number(el.dataset.total) || 15000;
      const secs = Math.max(0, Math.ceil(rest / 1000));
      const bar = el.querySelector('.bar i');
      if (bar) { bar.style.width = pct(rest, total) + '%'; bar.classList.toggle('low', rest < 5000); }
      const s = el.querySelector('.secs');
      if (s && s.textContent !== String(secs)) {
        s.textContent = secs;
        const key = el.dataset.deadline;
        if (secs <= 5 && secs > 0 && lastTick[key] !== secs) { lastTick[key] = secs; onTick?.(secs); }
      }
    }
  }, 200);
}

// ---------------------------------------------------------------- avisos
let toastTimer;
export function toast(msg, ok = false) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.className = cls('toast', ok && 'ok');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3800);
}

export function confetti(n = 80) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#ffd23f', '#ff4f8b', '#33e1d0', '#2fd27a', '#ff9f1c', '#9b5de5'];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i');
    c.className = 'confete';
    c.style.left = Math.random() * 100 + 'vw';
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = 2 + Math.random() * 2.5 + 's';
    c.style.animationDelay = Math.random() * 0.6 + 's';
    c.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 5500);
  }
}

export const store = {
  get(k, fallback = null) { try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* modo privado */ } },
};

export function download(name, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
