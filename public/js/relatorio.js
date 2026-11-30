// Relatório da aula: acerto por tema, questões para revisar e desempenho por aluno.
import { esc, cls, store, download } from './dom.js';
import { TEMAS } from './ui.js';

const pctOf = (c, t) => (t ? Math.round((100 * c) / t) : 0);
const meter = (p) => `<div class="meter" title="${p}%"><i class="${p < 50 ? 'low' : p < 75 ? 'mid' : ''}" style="width:${p}%"></i></div>`;
const temaLabel = (t) => (TEMAS[t] ? `${TEMAS[t][0]} ${TEMAS[t][1]}` : t);

export function reportHtml(rel, { historico = [], players = [], live = true } = {}) {
  if (!rel || !rel.respostas) return `<div class="card center stack"><div style="font-size:40px">📊</div><h3>O relatório aparece aqui</h3>
    <p class="muted">Assim que a turma começar a responder, você vê o acerto por tema, as questões que mais erraram e o desempenho de cada aluno.</p></div>`;
  const total = rel.temas.reduce((s, t) => s + t.total, 0);
  const certas = rel.temas.reduce((s, t) => s + t.certas, 0);
  const revisar = rel.questoes.filter((q) => q.total >= 1 && pctOf(q.certas, q.total) < 70).slice(0, 15);
  const bem = rel.questoes.filter((q) => q.total >= 2 && pctOf(q.certas, q.total) >= 90).length;
  const online = Object.fromEntries(players.map((p) => [p.pid, p]));
  const alunos = [...rel.alunos].sort((a, b) => pctOf(a.certas, a.total) - pctOf(b.certas, b.total));

  return `<div class="stack">
    <div class="row no-print">${live ? '<button class="btn sm cyan" data-a="csv">⬇️ Baixar planilha (CSV)</button>' : '<button class="btn sm cyan" data-a="csv-resumo">⬇️ Baixar resumo (CSV)</button>'}
      <button class="btn sm" data-a="imprimir">🖨️ Imprimir</button><span class="muted" style="font-size:13px">O relatório também fica salvo neste navegador.</span></div>
    <div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">
      <div class="card stat"><div class="v">${rel.alunos.length}</div><div class="k">alunos responderam</div></div>
      <div class="card stat"><div class="v">${rel.respostas}</div><div class="k">respostas</div></div>
      <div class="card stat"><div class="v" style="color:${pctOf(certas, total) >= 70 ? 'var(--green)' : 'var(--orange)'}">${pctOf(certas, total)}%</div><div class="k">de acerto geral</div></div>
      <div class="card stat"><div class="v">${historico.length}</div><div class="k">jogos na aula</div></div>
    </div>

    <div class="card"><h3>Acerto por tema</h3><div class="stack">
      ${rel.temas.sort((a, b) => pctOf(a.certas, a.total) - pctOf(b.certas, b.total)).map((t) => `<div class="row"><b style="width:190px">${esc(temaLabel(t.tema))}</b><div style="flex:1">${meter(pctOf(t.certas, t.total))}</div><span style="width:110px;text-align:right">${pctOf(t.certas, t.total)}% · ${t.total} resp.</span></div>`).join('')}
    </div></div>

    <div class="card"><h3>🔍 Para revisar com a turma</h3>
      <p class="muted" style="margin-top:0">As questões com menos acerto, com a resposta certa, o erro mais comum e a explicação, prontas para discutir.${bem ? ` ${bem} questão${bem > 1 ? 'ões' : ''} teve mais de 90% de acerto.` : ''}</p>
      <div class="stack">${revisar.length ? revisar.map((q) => {
        const p = pctOf(q.certas, q.total);
        return `<div class="${cls('card soft review', p >= 50 && 'mid')}">
          <div class="row between"><span class="pill">${esc(q.jogo)}</span><span class="pill">${esc(temaLabel(q.tema))}</span><b>${p}% acertaram (${q.certas}/${q.total})</b></div>
          <p style="font-weight:800;margin:8px 0">${esc(q.pergunta)}</p>
          ${q.certa ? `<div>✅ <b>Certa:</b> ${esc(q.certa)}</div>` : ''}
          ${q.erroComum ? `<div>❌ <b>Erro mais comum:</b> ${esc(q.erroComum)}</div>` : ''}
          ${q.exp ? `<div class="exp" style="margin-top:8px">${esc(q.exp)}</div>` : ''}
        </div>`;
      }).join('') : '<p class="muted">Nenhuma questão abaixo de 70% de acerto até agora. 👏</p>'}</div>
    </div>

    <div class="card"><h3>👩‍🎓 Por aluno</h3><p class="muted" style="margin-top:0">Ordenado de quem mais precisa de ajuda para quem foi melhor.</p>
      <div class="scroll-x"><table class="t"><tr><th>Aluno</th><th>Acerto</th><th></th><th>Respostas</th><th>Tempo médio</th><th>Tema para reforçar</th></tr>
      ${alunos.map((a) => {
        const p = pctOf(a.certas, a.total);
        const fraco = Object.entries(a.temas).filter(([, v]) => v[1] >= 2).sort((x, y) => x[1][0] / x[1][1] - y[1][0] / y[1][1])[0];
        return `<tr><td><b>${esc(a.name)}</b>${online[a.pid] && !online[a.pid].connected ? ' <span class="dim">(saiu)</span>' : ''}</td>
          <td style="min-width:110px">${meter(p)}</td><td>${p}%</td><td>${a.certas}/${a.total}</td>
          <td>${a.mediaMs != null ? (a.mediaMs / 1000).toFixed(1).replace('.', ',') + ' s' : '—'}</td>
          <td>${fraco && fraco[1][0] / fraco[1][1] < 0.7 ? `${esc(temaLabel(fraco[0]))} (${pctOf(fraco[1][0], fraco[1][1])}%)` : '<span class="dim">—</span>'}</td></tr>`;
      }).join('')}</table></div>
    </div>

    ${historico.length ? `<div class="card"><h3>🏆 Jogos da aula</h3><div class="list">${historico.map((h) => `<div class="li"><b>${esc(h.nome)}</b><span class="muted">${new Date(h.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span><span class="spacer"></span><span>${h.ranking.slice(0, 3).map((r, i) => `${['🥇', '🥈', '🥉'][i]} ${esc(r.name)}`).join(' ')}</span></div>`).join('')}</div></div>` : ''}
  </div>`;
}

// ---------------------------------------------------------------- relatórios salvos no navegador
const KEY = 'roda-relatorios';
let lastSave = 0;

export function saveReport(s, force = false) {
  const rel = s.professor?.relatorio;
  if (!rel?.respostas) return;
  const t = Date.now();
  if (!force && t - lastSave < 8000) return;
  lastSave = t;
  const all = store.get(KEY, {});
  all[s.sala.code + '-' + new Date().toISOString().slice(0, 10)] = { code: s.sala.code, data: new Date().toISOString(), relatorio: rel, historico: s.professor.historico };
  const keys = Object.keys(all).sort((a, b) => all[b].data.localeCompare(all[a].data));
  for (const k of keys.slice(20)) delete all[k];
  store.set(KEY, all);
}

export const savedReports = () => Object.entries(store.get(KEY, {})).map(([id, r]) => ({ id, ...r })).sort((a, b) => b.data.localeCompare(a.data));
export function deleteReport(id) { const all = store.get(KEY, {}); delete all[id]; store.set(KEY, all); }

export function summaryCsv(rel, name) {
  const esc2 = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const lines = ['﻿ALUNOS', ['aluno', 'respostas', 'certas', 'acerto_%', 'tempo_medio_s'].join(';')];
  for (const a of rel.alunos) lines.push([a.name, a.total, a.certas, pctOf(a.certas, a.total), a.mediaMs != null ? (a.mediaMs / 1000).toFixed(1).replace('.', ',') : ''].map(esc2).join(';'));
  lines.push('', 'QUESTOES', ['jogo', 'tema', 'pergunta', 'certa', 'erro_mais_comum', 'acerto_%', 'respostas'].join(';'));
  for (const q of rel.questoes) lines.push([q.jogo, temaLabel(q.tema), q.pergunta, q.certa, q.erroComum, pctOf(q.certas, q.total), q.total].map(esc2).join(';'));
  download(name, lines.join('\r\n'));
}
