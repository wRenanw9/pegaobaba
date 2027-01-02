// =====================================================================
// EDITAR JOGO NO HISTÓRICO: o ADM lança ou tira gols, assistências e cartões de um jogo
// já registrado, inclusive depois de finalizar o baba (enquanto não fizer um novo sorteio).
// =====================================================================

function abrirCartaoHistorico(index) {
    if (window.isModoPublico || !currentUser) return; let jogo = window.jogosDaRodada[index]; if (!jogo || jogo.tipo) return;
    window.cartaoHist = { index, acao: 'gol', cor: 'amarelo' }; renderizarCartaoHistorico();
    let m = document.getElementById('modal-cartao-hist'); if (m) { m.style.display = 'flex'; m.scrollTop = 0; }
}
function fecharCartaoHistorico() { let m = document.getElementById('modal-cartao-hist'); if (m) m.style.display = 'none'; window.cartaoHist = null; }

function nomesDoTimeNoJogo(jogo, idTime, lado) {
    // jogos novos guardam quem estava em quadra; nos antigos, usa o time como está agora
    let salvos = jogo['escalacao_' + lado];
    let nomes = (Array.isArray(salvos) && salvos.length) ? [...salvos] : (typeof jogadoresDoTimeEmQuadra === 'function' ? jogadoresDoTimeEmQuadra(idTime) : []).map(x => x.nome);
    // garante quem fez gol ou deu assistência nesse jogo, mesmo que o time tenha mudado depois
    (jogo['gols_' + lado] || []).concat(jogo['assist_' + lado] || []).forEach(n => { if (n && n !== 'Gol Contra' && !nomes.includes(n)) nomes.push(n); });
    return nomes.sort((a, b) => a.localeCompare(b));
}

const qHist = (n) => JSON.stringify(n).replace(/"/g, '&quot;');
function renderizarCartaoHistorico() {
    let m = document.getElementById('modal-cartao-hist');
    if (!m) { m = document.createElement('div'); m.id = 'modal-cartao-hist'; m.className = 'modal-overlay modal-perfil'; m.style.display = 'none';
        m.onclick = (e) => { if (e.target === m) fecharCartaoHistorico(); };
        m.innerHTML = '<div class="modal-content perfil-content" role="dialog" aria-modal="true" aria-label="Editar jogo"><button type="button" class="perfil-fechar" onclick="fecharCartaoHistorico()" aria-label="Fechar">✕</button><div id="cartao-hist-conteudo"></div></div>';
        document.body.appendChild(m); }
    let st = window.cartaoHist; let jogo = st && window.jogosDaRodada[st.index]; if (!jogo) return fecharCartaoHistorico();
    let box = document.getElementById('cartao-hist-conteudo');
    const acoes = [['gol', '⚽ Gol'], ['assist', '🅰️ Assistência'], ['cartao', '🟨 Cartão']];
    const cores = [['amarelo', '🟨 Amarelo'], ['azul', '🟦 Azul'], ['vermelho', '🟥 Vermelho']];
    const chip = (n, id, l) => `<button type="button" class="lp-chip" onclick="lancarNoHistorico(${qHist(n)}, ${id}, '${l}')">${escapeHTML(n)}</button>`;
    let doJogo = [...nomesDoTimeNoJogo(jogo, jogo.equipe_a_id, 'a'), ...nomesDoTimeNoJogo(jogo, jogo.equipe_b_id, 'b')];
    let todosDoDia = typeof nomesDaRodada === 'function' ? nomesDaRodada() : [];
    let lado = (id, l, nome) => { let lista = nomesDoTimeNoJogo(jogo, id, l); let outros = todosDoDia.filter(n => !doJogo.includes(n));
        let contra = st.acao === 'gol' ? `<button type="button" class="lp-chip lp-chip-contra" onclick="lancarNoHistorico('Gol Contra', ${id}, '${l}')">Gol contra (a favor)</button>` : '';
        return `<p class="kicker-perfil">${escapeHTML(nome)}</p><div class="lp-chips">${lista.map(n => chip(n, id, l)).join('') || '<span class="pres-dica">Sem jogadores.</span>'}${contra}</div>
        ${outros.length ? `<details class="cartao-outros"><summary>+ Outro jogador do dia</summary><div class="lp-chips">${outros.map(n => chip(n, id, l)).join('')}</div></details>` : ''}`; };
    // o que já está lançado neste jogo, com opção de tirar
    const nomeTime = (l) => escapeHTML(l === 'a' ? jogo.equipe_a_nome : jogo.equipe_b_nome);
    let gols = ['a', 'b'].flatMap(l => (jogo['gols_' + l] || []).map((n, i) => `<div class="lp-conv">⚽ <strong>${escapeHTML(n)}</strong> <small>${nomeTime(l)}</small><button type="button" class="lp-x" onclick="tirarDoHistorico('gols_${l}', ${i})">✕ tirar</button></div>`)).join('');
    let ass = ['a', 'b'].flatMap(l => (jogo['assist_' + l] || []).map((n, i) => `<div class="lp-conv">🅰️ <strong>${escapeHTML(n)}</strong> <small>${nomeTime(l)}</small><button type="button" class="lp-x" onclick="tirarDoHistorico('assist_${l}', ${i})">✕ tirar</button></div>`)).join('');
    let cart = (jogo.cartoes || []).map((c, i) => `<div class="lp-conv">${EMOJI_CARTAO[c.cor] || ''} <strong>${escapeHTML(c.nome)}</strong> <small>${escapeHTML(c.time === jogo.equipe_a_id ? jogo.equipe_a_nome : jogo.equipe_b_nome)}</small><button type="button" class="lp-x" onclick="tirarDoHistorico('cartoes', ${i})">✕ tirar</button></div>`).join('');
    box.innerHTML = `<h3 class="ficha-nome" style="font-size:24px;">✏️ Editar jogo</h3>
        <p class="pres-dica" style="margin-top:0; font-size:15px;"><strong>${escapeHTML(jogo.equipe_a_nome)} ${(jogo.gols_a || []).length} x ${(jogo.gols_b || []).length} ${escapeHTML(jogo.equipe_b_nome)}</strong></p>
        <p class="kicker-perfil">1. O que lançar</p>
        <div class="cartao-cores">${acoes.map(([k, t]) => `<button type="button" class="cartao-cor${st.acao === k ? ' ativo' : ''}" onclick="window.cartaoHist.acao='${k}'; renderizarCartaoHistorico()">${t}</button>`).join('')}</div>
        ${st.acao === 'cartao' ? `<div class="cartao-cores" style="margin-top:6px;">${cores.map(([k, t]) => `<button type="button" class="cartao-cor${st.cor === k ? ' ativo' : ''}" onclick="window.cartaoHist.cor='${k}'; renderizarCartaoHistorico()">${t}</button>`).join('')}</div>` : ''}
        ${st.acao === 'gol' ? '<p class="pres-dica">O placar deste jogo muda, mas a fila de times e o vencedor já definidos no dia não mudam.</p>' : ''}
        <p class="kicker-perfil">2. Toque no jogador</p>
        ${lado(jogo.equipe_a_id, 'a', jogo.equipe_a_nome)}${lado(jogo.equipe_b_id, 'b', jogo.equipe_b_nome)}
        ${gols ? `<p class="kicker-perfil">Gols</p>${gols}` : ''}${ass ? `<p class="kicker-perfil">Assistências</p>${ass}` : ''}${cart ? `<p class="kicker-perfil">Cartões</p>${cart}` : ''}`;
}

// Grava o jogo (e a artilharia do dia). Se a internet falhar, desfaz na tela.
async function salvarJogoHistorico(jogo, mudar, msgErro) {
    let antes = JSON.stringify(jogo); mudar(jogo);
    let ok = await gravarPartida({ jogos_json: window.jogosDaRodada, artilheiros_json: calcularArtilheiros(window.jogosDaRodada) });
    if (ok === false) { Object.keys(jogo).forEach(k => delete jogo[k]); Object.assign(jogo, JSON.parse(antes)); alert(msgErro || 'Não foi possível salvar. Verifique a internet e tente de novo.'); }
    salvarEstadoCompleto(); atualizarListaJogosDaRodada(); renderizarCartaoHistorico();
    if (window.rankEstado) { window.rankEstado.dados = null; window.rankBabas = null; } // o ranking recalcula na próxima abertura
}
async function lancarNoHistorico(nome, idTime, lado) {
    let st = window.cartaoHist; let jogo = st && window.jogosDaRodada[st.index]; if (!jogo) return;
    if (st.acao === 'gol') return salvarJogoHistorico(jogo, j => { j['gols_' + lado] = [...(j['gols_' + lado] || []), nome]; }, 'Não foi possível salvar o gol.');
    if (st.acao === 'assist') { if (nome === 'Gol Contra') return; return salvarJogoHistorico(jogo, j => { j['assist_' + lado] = [...(j['assist_' + lado] || []), nome]; }, 'Não foi possível salvar a assistência.'); }
    return salvarJogoHistorico(jogo, j => { j.cartoes = [...(j.cartoes || []), { nome, cor: st.cor, time: idTime }]; }, 'Não foi possível salvar o cartão.');
}
async function tirarDoHistorico(campo, i) {
    let st = window.cartaoHist; let jogo = st && window.jogosDaRodada[st.index]; if (!jogo) return;
    let item = (jogo[campo] || [])[i]; if (item === undefined) return;
    let nome = typeof item === 'string' ? item : item.nome; let tipo = campo.startsWith('gols') ? 'o gol' : campo.startsWith('assist') ? 'a assistência' : 'o cartão';
    if (!confirm(`Tirar ${tipo} de ${nome}?`)) return;
    await salvarJogoHistorico(jogo, j => { j[campo] = (j[campo] || []).filter((_, k) => k !== i); });
}
// nomes antigos (compatibilidade)
function lancarCartaoHistorico(nome, idTime) { let st = window.cartaoHist; if (st) st.acao = 'cartao'; let jogo = st && window.jogosDaRodada[st.index]; return lancarNoHistorico(nome, idTime, jogo && idTime === jogo.equipe_b_id ? 'b' : 'a'); }
function tirarCartaoHistorico(i) { return tirarDoHistorico('cartoes', i); }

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
// Garçom do dia: quem deu mais assistências na rodada (empate = todos). Automático.
function garconsDoDia(jogos) {
    let cont = {}; (jogos || window.jogosDaRodada || []).forEach(j => { if (!j || j.tipo) return; [...(j.assist_a || []), ...(j.assist_b || [])].forEach(n => { if (n) cont[n] = (cont[n] || 0) + 1; }); });
    let max = Math.max(0, ...Object.values(cont)); if (!max) return null;
    return { nomes: Object.keys(cont).filter(n => cont[n] === max).sort((a, b) => a.localeCompare(b)), assist: max };
}
// Artilheiro do dia: quem fez mais gols na rodada (empate = todos). Automático.
function artilheirosDoDia(jogos) {
    let art = typeof calcularArtilheiros === 'function' ? calcularArtilheiros(jogos || window.jogosDaRodada || []) : {};
    let max = Math.max(0, ...Object.values(art)); if (!max) return null;
    return { nomes: Object.keys(art).filter(n => art[n] === max).sort((a, b) => a.localeCompare(b)), gols: max };
}
function htmlArtilheiroDia() {
    let a = artilheirosDoDia(); if (!a) return '';
    return `<div class="paredao-dia"><span>🥅 Artilheiro do dia: ${a.nomes.map(n => `<strong>${escapeHTML(n)}</strong>`).join(', ')} · ${a.gols} ${a.gols === 1 ? 'gol' : 'gols'}</span></div>`;
}
function htmlGarcomDia() {
    let a = garconsDoDia(); if (!a) return '';
    return `<div class="paredao-dia"><span>🤝 Garçom do dia: ${a.nomes.map(n => `<strong>${escapeHTML(n)}</strong>`).join(', ')} · ${a.assist} ${a.assist === 1 ? 'assistência' : 'assistências'}</span></div>`;
}
function htmlParedaoDia() {
    let temJogo = (window.jogosDaRodada || []).some(j => j && j.tipo !== 'modo' && j.tipo !== 'ajuste'); let lista = paredaoDoDia();
    if (!temJogo && !lista.length) return htmlArtilheiroDia() + htmlGarcomDia();
    let nomes = lista.length ? lista.map(n => `<strong>${escapeHTML(n)}</strong>`).join(', ') : '<span style="color:var(--text-muted);">ninguém ainda</span>';
    let botao = (window.isModoPublico || !currentUser) ? '' : `<button type="button" class="btn-small btn-acao-outline" onclick="abrirParedao()">${lista.length ? 'Alterar' : 'Escolher'}</button>`;
    return htmlArtilheiroDia() + htmlGarcomDia() + `<div class="paredao-dia"><span>🧤 Paredão do dia: ${nomes}</span>${botao}</div>`;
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
