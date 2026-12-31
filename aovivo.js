// =====================================================================
// AO VIVO no perfil do jogador: a aba aparece só quando há baba rolando
// (rodada sorteada nas últimas horas) e se atualiza sozinha a cada 20 segundos.
// =====================================================================

window.babaAoVivo = null; let timerAoVivo = null;

async function verificarBabaAoVivo() {
    if (!window.modoPerfilPessoal || !window.meuCodigo) return;
    let d = null; try { const r = await db.rpc('baba_do_dia', { codigo: window.meuCodigo }); if (!r.error) d = rankParse(r.data); } catch (e) {}
    window.babaAoVivo = d && d.id ? d : null;
    let btn = document.querySelector('.pp-aba[data-aba="aovivo"]'); if (btn) btn.style.display = window.babaAoVivo ? '' : 'none';
    let aba = document.getElementById('pp-aba-aovivo');
    if (!window.babaAoVivo && aba && aba.classList.contains('active')) mudarAbaPessoal('perfil');
    renderizarAoVivo();
}
function iniciarAoVivo() { verificarBabaAoVivo(); if (!timerAoVivo) timerAoVivo = setInterval(verificarBabaAoVivo, 20000); }

function renderizarAoVivo() {
    let box = document.getElementById('pp-aovivo'); let d = window.babaAoVivo; if (!box || !d) return;
    let times = rankParse(d.times) || []; let jogos = (rankParse(d.jogos) || []).filter(j => j && j.tipo !== 'modo');
    // para a página "Ver em campo"
    window.timesSorteadosObjs = times.map(t => ({ ...t, id: typeof t.id === 'string' ? Number(t.id) : t.id }));
    let cor = (t) => (typeof getCorHex === 'function' ? getCorHex(t.corBase) : 'var(--gold)');
    let nomeTime = (id, fallback) => { let t = times.find(x => String(x.id) === String(id)); return t ? t.nome : fallback; };

    // classificação e artilharia do dia
    let tab = {}, art = {};
    const linha = (id, nome) => tab[id] = tab[id] || { nome, pts: 0, j: 0, v: 0, e: 0, d: 0, sg: 0 };
    jogos.forEach(j => {
        if (j.tipo === 'ajuste') { if (j.jogador) art[j.jogador] = (art[j.jogador] || 0) + (Number(j.gols) || 0); return; }
        (j.gols_a || []).concat(j.gols_b || []).forEach(n => { if (n) art[n] = (art[n] || 0) + 1; });
        let a = linha(j.equipe_a_id, nomeTime(j.equipe_a_id, j.equipe_a_nome)), b = linha(j.equipe_b_id, nomeTime(j.equipe_b_id, j.equipe_b_nome));
        let ga = (j.gols_a || []).length, gb = (j.gols_b || []).length; a.j++; b.j++; a.sg += ga - gb; b.sg += gb - ga;
        if (ga > gb) { a.v++; a.pts += 3; b.d++; } else if (gb > ga) { b.v++; b.pts += 3; a.d++; } else { a.e++; b.e++; a.pts++; b.pts++; }
    });
    let classif = Object.values(tab).sort((x, y) => y.pts - x.pts || y.sg - x.sg || y.v - x.v);
    let artil = Object.entries(art).filter(([, g]) => g > 0).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, 10);

    let n = 0;
    let listaJogos = jogos.filter(j => j.tipo !== 'ajuste').map(j => { n++;
        let gols = (arr) => (typeof formatarGolsResumo === 'function' ? formatarGolsResumo((arr || []).filter(Boolean)) : (arr || []).join(', '));
        let cart = (id) => (j.cartoes || []).filter(c => c.time === id).map(c => `${(typeof EMOJI_CARTAO !== 'undefined' && EMOJI_CARTAO[c.cor]) || ''} ${escapeHTML(c.nome)}`).join(', ');
        let ga = gols(j.gols_a), gb = gols(j.gols_b), ca = cart(j.equipe_a_id), cb = cart(j.equipe_b_id);
        return `<div class="av-jogo"><div class="av-jogo-n">Partida ${n}</div>
            <div class="av-placar"><span>${escapeHTML(nomeTime(j.equipe_a_id, j.equipe_a_nome))}</span><b>${(j.gols_a || []).length} x ${(j.gols_b || []).length}</b><span>${escapeHTML(nomeTime(j.equipe_b_id, j.equipe_b_nome))}</span></div>
            ${(ga || gb) ? `<div class="av-det"><span>${ga ? '⚽ ' + ga : ''}</span><span>${gb ? '⚽ ' + gb : ''}</span></div>` : ''}
            ${(ca || cb) ? `<div class="av-det"><span>${ca}</span><span>${cb}</span></div>` : ''}</div>`;
    }).reverse().join('');

    box.innerHTML = `
        <div class="av-topo"><span class="av-bolinha"></span> AO VIVO <small>atualiza sozinho</small></div>
        <div class="card-secao-stats"><div class="header-secao-stats"><span>📋 Jogos de hoje</span></div><div style="padding:10px 12px;">
            ${listaJogos || '<p class="rank-vazio">Nenhum jogo terminou ainda.</p>'}</div></div>
        ${classif.length ? `<div class="card-secao-stats"><div class="header-secao-stats"><span>🏆 Classificação do dia</span></div><div style="overflow-x:auto;">
            <table class="tabela-stats"><thead><tr><th>Time</th><th>PTS</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th></tr></thead><tbody>
            ${classif.map(c => `<tr><td style="text-align:left;">${escapeHTML(c.nome)}</td><td><b>${c.pts}</b></td><td>${c.j}</td><td>${c.v}</td><td>${c.e}</td><td>${c.d}</td><td>${c.sg}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
        ${artil.length ? `<div class="card-secao-stats"><div class="header-secao-stats"><span>⚽ Artilheiros do dia</span></div>
            <table class="tabela-stats"><tbody>${artil.map(([nm, g]) => `<tr><td style="text-align:left;">${escapeHTML(nm)}</td><td style="width:60px;"><b>${g}</b></td></tr>`).join('')}</tbody></table></div>` : ''}
        <div class="card-secao-stats"><div class="header-secao-stats"><span>👕 Times</span></div><div class="av-times">
            ${times.map(t => `<div class="av-time" style="border-top-color:${cor(t)};"><div class="av-time-nome" style="color:${cor(t)};">${escapeHTML(t.nome)}</div>
                <div class="av-time-jog">${(t.jogadores || []).map(j => escapeHTML(j.nome)).concat((t.coringas || []).map(c => '🎭 ' + escapeHTML(c.jogador && c.jogador.nome))).join(' · ')}</div>
                <button type="button" class="btn-ver-campo" onclick="abrirTimeCampo(${Number(t.id)})">⚽ Ver em campo</button></div>`).join('') || '<p class="rank-vazio" style="padding:10px;">Times ainda não sorteados.</p>'}
        </div></div>`;
}

// As janelas (modais) ficavam dentro do app do organizador, que fica escondido no perfil do jogador.
// Move todas para o fim da página, assim abrem em qualquer modo (ex.: "Ver em campo" no perfil).
document.addEventListener('DOMContentLoaded', () => { document.querySelectorAll('.modal-overlay').forEach(m => document.body.appendChild(m)); });
