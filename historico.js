// =====================================================================
// CARTÕES NO HISTÓRICO: o ADM lança ou tira cartões de um jogo já registrado,
// inclusive depois de finalizar o baba (enquanto não fizer um novo sorteio).
// =====================================================================

function abrirCartaoHistorico(index) {
    if (window.isModoPublico || !currentUser) return; let jogo = window.jogosDaRodada[index]; if (!jogo || jogo.tipo) return;
    window.cartaoHist = { index, cor: 'amarelo' }; renderizarCartaoHistorico();
    let m = document.getElementById('modal-cartao-hist'); if (m) { m.style.display = 'flex'; m.scrollTop = 0; }
}
function fecharCartaoHistorico() { let m = document.getElementById('modal-cartao-hist'); if (m) m.style.display = 'none'; window.cartaoHist = null; }

function nomesDoTimeNoJogo(jogo, idTime, lado) {
    let nomes = (typeof jogadoresDoTimeEmQuadra === 'function' ? jogadoresDoTimeEmQuadra(idTime) : []).map(x => x.nome);
    // garante quem fez gol ou deu assistência nesse jogo, mesmo que o time tenha mudado depois
    (jogo['gols_' + lado] || []).concat(jogo['assist_' + lado] || []).forEach(n => { if (n && !nomes.includes(n)) nomes.push(n); });
    return nomes.sort((a, b) => a.localeCompare(b));
}

function renderizarCartaoHistorico() {
    let m = document.getElementById('modal-cartao-hist');
    if (!m) { m = document.createElement('div'); m.id = 'modal-cartao-hist'; m.className = 'modal-overlay modal-perfil'; m.style.display = 'none';
        m.onclick = (e) => { if (e.target === m) fecharCartaoHistorico(); };
        m.innerHTML = '<div class="modal-content perfil-content" role="dialog" aria-modal="true" aria-label="Cartões do jogo"><button type="button" class="perfil-fechar" onclick="fecharCartaoHistorico()" aria-label="Fechar">✕</button><div id="cartao-hist-conteudo"></div></div>';
        document.body.appendChild(m); }
    let st = window.cartaoHist; let jogo = st && window.jogosDaRodada[st.index]; if (!jogo) return fecharCartaoHistorico();
    let box = document.getElementById('cartao-hist-conteudo');
    let cores = [['amarelo', '🟨 Amarelo'], ['azul', '🟦 Azul'], ['vermelho', '🟥 Vermelho']];
    let lado = (id, l, nome) => `<p class="kicker-perfil">${escapeHTML(nome)}</p><div class="lp-chips">${nomesDoTimeNoJogo(jogo, id, l).map(n =>
        `<button type="button" class="lp-chip" onclick="lancarCartaoHistorico(${JSON.stringify(n).replace(/"/g, '&quot;')}, ${id})">${escapeHTML(n)}</button>`).join('') || '<span class="pres-dica">Sem jogadores.</span>'}</div>`;
    let atuais = (jogo.cartoes || []).map((c, i) => `<div class="lp-conv">${EMOJI_CARTAO[c.cor] || ''} <strong>${escapeHTML(c.nome)}</strong> <small>${escapeHTML(c.time === jogo.equipe_a_id ? jogo.equipe_a_nome : jogo.equipe_b_nome)}</small><button type="button" class="lp-x" onclick="tirarCartaoHistorico(${i})">✕ tirar</button></div>`).join('');
    box.innerHTML = `<h3 class="ficha-nome" style="font-size:24px;">🟨 Cartões do jogo</h3>
        <p class="pres-dica" style="margin-top:0;">${escapeHTML(jogo.equipe_a_nome)} ${jogo.gols_a.length} x ${jogo.gols_b.length} ${escapeHTML(jogo.equipe_b_nome)}</p>
        <p class="kicker-perfil">1. Cor do cartão</p>
        <div class="cartao-cores">${cores.map(([k, t]) => `<button type="button" class="cartao-cor${st.cor === k ? ' ativo' : ''}" onclick="window.cartaoHist.cor='${k}'; renderizarCartaoHistorico()">${t}</button>`).join('')}</div>
        <p class="kicker-perfil">2. Toque no jogador</p>
        ${lado(jogo.equipe_a_id, 'a', jogo.equipe_a_nome)}${lado(jogo.equipe_b_id, 'b', jogo.equipe_b_nome)}
        ${atuais ? `<p class="kicker-perfil">Cartões lançados</p>${atuais}` : ''}`;
}

async function salvarCartoesHistorico(jogo, novos) {
    let antes = jogo.cartoes; jogo.cartoes = novos;
    let ok = await gravarPartida({ jogos_json: window.jogosDaRodada });
    if (ok === false) { jogo.cartoes = antes; alert('Não foi possível salvar o cartão. Verifique a internet e tente de novo.'); }
    salvarEstadoCompleto(); atualizarListaJogosDaRodada(); renderizarCartaoHistorico();
    if (window.rankEstado) window.rankEstado.dados = null; // o ranking recalcula na próxima abertura
}
async function lancarCartaoHistorico(nome, idTime) {
    let st = window.cartaoHist; let jogo = st && window.jogosDaRodada[st.index]; if (!jogo) return;
    await salvarCartoesHistorico(jogo, [...(jogo.cartoes || []), { nome, cor: st.cor, time: idTime }]);
}
async function tirarCartaoHistorico(i) {
    let st = window.cartaoHist; let jogo = st && window.jogosDaRodada[st.index]; if (!jogo) return;
    let c = (jogo.cartoes || [])[i]; if (!c || !confirm(`Tirar o cartão de ${c.nome}?`)) return;
    await salvarCartoesHistorico(jogo, jogo.cartoes.filter((_, k) => k !== i));
}
