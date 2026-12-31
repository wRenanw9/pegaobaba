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
    // jogos novos guardam quem estava em quadra; nos antigos, usa o time como está agora
    let salvos = jogo['escalacao_' + lado];
    let nomes = (Array.isArray(salvos) && salvos.length) ? [...salvos] : (typeof jogadoresDoTimeEmQuadra === 'function' ? jogadoresDoTimeEmQuadra(idTime) : []).map(x => x.nome);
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
    const chip = (n, id) => `<button type="button" class="lp-chip" onclick="lancarCartaoHistorico(${JSON.stringify(n).replace(/"/g, '&quot;')}, ${id})">${escapeHTML(n)}</button>`;
    let doJogo = [...nomesDoTimeNoJogo(jogo, jogo.equipe_a_id, 'a'), ...nomesDoTimeNoJogo(jogo, jogo.equipe_b_id, 'b')];
    let todosDoDia = typeof nomesDaRodada === 'function' ? nomesDaRodada() : [];
    let lado = (id, l, nome) => { let lista = nomesDoTimeNoJogo(jogo, id, l); let outros = todosDoDia.filter(n => !doJogo.includes(n));
        return `<p class="kicker-perfil">${escapeHTML(nome)}</p><div class="lp-chips">${lista.map(n => chip(n, id)).join('') || '<span class="pres-dica">Sem jogadores.</span>'}</div>
        ${outros.length ? `<details class="cartao-outros"><summary>+ Outro jogador do dia</summary><div class="lp-chips">${outros.map(n => chip(n, id)).join('')}</div></details>` : ''}`; };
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

// =====================================================================
// PAREDÃO DO DIA: o ADM escolhe quem precisou ir para o gol e fez boas defesas.
// Fica guardado no marcador de formato da rodada (1º item dos jogos, tipo 'modo'),
// que todo o app já ignora como jogo. Vale para a conquista 🧤 Paredão.
// =====================================================================
function marcadorDaRodada(criar) {
    let jogos = window.jogosDaRodada || []; let m = jogos.find(j => j && j.tipo === 'modo');
    if (!m && criar) { m = { tipo: 'modo', modo: 'rei' }; jogos.unshift(m); }
    return m;
}
function paredaoDoDia() { let m = marcadorDaRodada(false); return (m && Array.isArray(m.paredao)) ? m.paredao : []; }
function htmlParedaoDia() {
    let temJogo = (window.jogosDaRodada || []).some(j => j && j.tipo !== 'modo' && j.tipo !== 'ajuste'); let lista = paredaoDoDia();
    if (!temJogo && !lista.length) return '';
    let nomes = lista.length ? lista.map(n => `<strong>${escapeHTML(n)}</strong>`).join(', ') : '<span style="color:var(--text-muted);">ninguém ainda</span>';
    let botao = (window.isModoPublico || !currentUser) ? '' : `<button type="button" class="btn-small btn-acao-outline" onclick="abrirParedao()">${lista.length ? 'Alterar' : 'Escolher'}</button>`;
    return `<div class="paredao-dia"><span>🧤 Paredão do dia: ${nomes}</span>${botao}</div>`;
}
function nomesDaRodada() {
    let nomes = new Set();
    (window.timesSorteadosObjs || []).forEach(t => { (t.jogadores || []).forEach(j => j && j.nome && nomes.add(j.nome)); (t.coringas || []).forEach(c => c && c.jogador && c.jogador.nome && nomes.add(c.jogador.nome)); });
    (window.reservasSorteados || []).forEach(j => j && j.nome && nomes.add(j.nome));
    paredaoDoDia().forEach(n => nomes.add(n));
    return [...nomes].sort((a, b) => a.localeCompare(b));
}
function abrirParedao() {
    if (window.isModoPublico || !currentUser) return; window.paredaoEdit = [...paredaoDoDia()];
    let m = document.getElementById('modal-paredao');
    if (!m) { m = document.createElement('div'); m.id = 'modal-paredao'; m.className = 'modal-overlay modal-perfil'; m.style.display = 'none';
        m.onclick = (e) => { if (e.target === m) fecharParedao(); };
        m.innerHTML = '<div class="modal-content perfil-content" role="dialog" aria-modal="true" aria-label="Paredão do dia"><button type="button" class="perfil-fechar" onclick="fecharParedao()" aria-label="Fechar">✕</button><div id="paredao-conteudo"></div></div>';
        document.body.appendChild(m); }
    renderizarParedao(); m.style.display = 'flex'; m.scrollTop = 0;
}
function fecharParedao() { let m = document.getElementById('modal-paredao'); if (m) m.style.display = 'none'; }
function renderizarParedao() {
    let box = document.getElementById('paredao-conteudo'); if (!box) return; let sel = window.paredaoEdit || [];
    let chips = nomesDaRodada().map(n => `<button type="button" class="lp-chip${sel.includes(n) ? ' marcado' : ''}" onclick="alternarParedao(${JSON.stringify(n).replace(/"/g, '&quot;')})">${sel.includes(n) ? '🧤 ' : ''}${escapeHTML(n)}</button>`).join('');
    box.innerHTML = `<h3 class="ficha-nome" style="font-size:24px;">🧤 Paredão do dia</h3>
        <p class="pres-dica" style="margin-top:0;">Toque em quem precisou ir para o gol e fez boas defesas. Pode escolher mais de um. Vale para a conquista <b>Paredão</b>.</p>
        <div class="lp-chips">${chips || '<span class="pres-dica">Sorteie os times primeiro.</span>'}</div>
        <button type="button" class="btn-salvar-conv" style="margin-top:14px;" onclick="salvarParedao(this)">💾 Salvar</button>`;
}
function alternarParedao(n) { let s = window.paredaoEdit || []; let i = s.indexOf(n); if (i >= 0) s.splice(i, 1); else s.push(n); window.paredaoEdit = s; renderizarParedao(); }
async function salvarParedao(btn) {
    let sel = [...(window.paredaoEdit || [])]; let m = marcadorDaRodada(sel.length > 0); if (!m) { fecharParedao(); return; }
    let antes = m.paredao; if (sel.length) m.paredao = sel; else delete m.paredao;
    if (btn) { btn.disabled = true; btn.innerText = 'Salvando...'; }
    let ok = await gravarPartida({ jogos_json: window.jogosDaRodada });
    if (!ok) { if (antes) m.paredao = antes; else delete m.paredao; if (btn) { btn.disabled = false; btn.innerText = '💾 Salvar'; } return alert('Não foi possível salvar. Verifique a internet e tente de novo.'); }
    if (typeof salvarEstadoCompleto === 'function') salvarEstadoCompleto();
    if (window.rankEstado) { window.rankEstado.dados = null; window.rankBabas = null; }
    fecharParedao(); atualizarListaJogosDaRodada();
}
