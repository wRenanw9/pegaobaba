// --- FUNÇÕES DE SEGURANÇA E PERFORMANCE SÊNIOR ---

function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[&<>'"]/g, tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag));
}

function escapeJS(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"');
}

function safeParse(data) {
    if (typeof data === 'string') { try { return JSON.parse(data); } catch(e) { return data; } } return data;
}

function customConfirm(title, text, primaryText, secondaryText, primaryColor = 'var(--primary)') {
    return new Promise((resolve) => {
        let elTitle = document.getElementById('modal-confirm-title'); let elText = document.getElementById('modal-confirm-text'); let modal = document.getElementById('modal-confirm-custom');
        if (!modal || !elTitle || !elText) { resolve(confirm(text.replace(/<[^>]*>?/gm, ''))); return; }
        elTitle.innerText = title; elTitle.style.color = primaryColor; elText.innerHTML = text; 
        let btnP = document.getElementById('modal-confirm-btn-primary'); btnP.innerText = primaryText; btnP.style.background = primaryColor; btnP.onclick = () => { modal.style.display = 'none'; resolve(true); };
        let btnS = document.getElementById('modal-confirm-btn-secondary'); btnS.innerText = secondaryText; btnS.style.color = 'var(--dark)'; btnS.style.border = '1px solid var(--border)'; btnS.style.display = 'block'; btnS.onclick = () => { modal.style.display = 'none'; resolve(false); };
        modal.style.display = 'flex';
    });
}

function customAlert(title, text, btnText="Entendi", primaryColor='var(--primary)') {
    return new Promise((resolve) => {
        let elTitle = document.getElementById('modal-confirm-title'); let elText = document.getElementById('modal-confirm-text'); let modal = document.getElementById('modal-confirm-custom');
        if (!modal || !elTitle || !elText) { alert(text.replace(/<[^>]*>?/gm, '')); resolve(true); return; }
        elTitle.innerText = title; elTitle.style.color = primaryColor; elText.innerHTML = text;
        let btnP = document.getElementById('modal-confirm-btn-primary'); btnP.innerText = btnText; btnP.style.background = primaryColor; btnP.onclick = () => { modal.style.display = 'none'; resolve(true); };
        let btnS = document.getElementById('modal-confirm-btn-secondary'); if(btnS) btnS.style.display = 'none'; 
        modal.style.display = 'flex';
    });
}

function perguntarVencedorPenaltis(idA, nomeA, idB, nomeB) {
    return new Promise((resolve) => {
        let modal = document.getElementById('modal-penaltis');
        let btnA = document.getElementById('btn-penalti-a');
        let btnB = document.getElementById('btn-penalti-b');
        btnA.innerText = `⚽ ${escapeHTML(nomeA)}`;
        btnB.innerText = `⚽ ${escapeHTML(nomeB)}`;
        btnA.onclick = () => { modal.style.display = 'none'; resolve(idA); };
        btnB.onclick = () => { modal.style.display = 'none'; resolve(idB); };
        modal.style.display = 'flex';
    });
}

let db; let jogadores = []; let jogadorEdicaoId = null; let currentProfile = null; let currentUser = null; let supabaseChannel = null; let publicSyncInterval = null;
const coresTimes = ["Vermelho", "Azul", "Amarelo", "Verde", "Branco", "Preto", "Roxo", "Laranja"];
const emojisTimes = ["🔴", "🔵", "🟡", "🟢", "⚪", "⚫", "🟣", "🟠"];
const posMap = { "Atacante": "ATA", "Meia": "MEI", "Lateral": "LAT", "Zagueiro": "ZAG", "Goleiro": "GOL", "Linha": "LIN" };

function getCorHex(corBase) {
    const map = { "Vermelho": "#ef4444", "Azul": "#3b82f6", "Amarelo": "#d97706", "Verde": "#10b981", "Branco": "#64748b", "Preto": "#0f172a", "Roxo": "#8b5cf6", "Laranja": "#f97316" };
    return map[corBase] || "#4f46e5";
}

window.timesSorteadosObjs = []; window.reservasSorteados = []; window.partidaSalva = true; window.jogosDaRodada = []; window.filaEquipes = []; window.custosDaRodada = []; window.despesasMensaisGlobais = []; window.isModoPublico = false; window.dataPartidaAtual = null; window.partidaAtualId = null; window.codigoAcessoAtual = null; window.assistTempA = []; window.assistTempB = []; window.cartoesTemp = []; window.golsTempA = []; window.golsTempB = []; window.coringasAtivos = {}; window.modoCompeticaoAtual = 'rei'; window.faseTorneioTexto = ''; window.suprimirProximoEventoRealtime = false;
window.coringasUltimaPartida = []; window.coringasContagem = {}; window.coringasRecusaram = [];
window.cronometroRodando = false; window.cronometroInicioTimestamp = null; window.cronometroAcumuladoMs = 0; window.cronometroIntervalId = null;
const RODADA_EXPIRA_MS = 6 * 24 * 60 * 60 * 1000; // 6 dias: tempo até uma rodada/partida ser considerada expirada
function getTamanhoIdealTime() { return currentProfile && currentProfile.jogadores_por_time ? parseInt(currentProfile.jogadores_por_time) : 7; }

// Tema (claro/escuro/automático). Roda assim que o script carrega, antes de tudo, pra evitar "piscar" no tema errado.
function aplicarTema() { document.documentElement.setAttribute('data-theme', 'dark'); } // visual único: escuro com dourado
aplicarTema();

window.onload = async function() {
    try {
        let selTema = document.getElementById('select-tema'); if (selTema) { let temaAtual = 'auto'; try { temaAtual = localStorage.getItem('baba_tema') || 'auto'; } catch(e) {} selTema.value = temaAtual; }
        if(typeof supabaseUrl === 'undefined' || typeof supabaseKey === 'undefined') { alert("Erro crítico: config.js ausente."); return; }
        db = window.supabase.createClient(supabaseUrl, supabaseKey);
        const params = new URLSearchParams(window.location.search); const code = params.get('code') || params.get('jogador');
        if (!code) { let meu = null; try { meu = localStorage.getItem('baba_meu_codigo'); } catch(e) {} if (meu) { let inp = document.getElementById('codigo-baba-input'); if (inp) inp.value = meu;
            // Jogador que já entrou com o código pessoal neste aparelho: abre direto o perfil (se não houver ADM logado).
            let sessao = null; try { ({ data: { session: sessao } } = await db.auth.getSession()); } catch(e) {}
            if (!sessao && typeof abrirPerfilPessoal === 'function' && await abrirPerfilPessoal(meu)) return; } }
        if(code) { document.getElementById('codigo-baba-input').value = code; acessarModoPublico(); } 
        else { carregarEstadoCompleto(); if(checarReset24h()) limparEstadoRodada(); verificarSessao(); restaurarEstadoCronometro(); }
        
        setInterval(async () => {
            let dbStatus = document.getElementById('status-db'); if(!dbStatus || !db) return;
            // O Supabase não "estoura" erro quando cai a internet: ele devolve { error }. Por isso o teste olha o error.
            let semConexao = false; try { const { error } = await db.from('partidas').select('id').limit(1); semConexao = !!error; } catch(e) { semConexao = true; }
            if (semConexao) { if (dbStatus.innerText !== "Off-line") { window.textoStatusAntesOffline = dbStatus.innerText; dbStatus.innerText = "Off-line"; dbStatus.style.backgroundColor = "var(--danger)"; } }
            else {
                if (dbStatus.innerText === "Off-line") { dbStatus.innerText = (window.isModoPublico && window.textoStatusAntesOffline) ? window.textoStatusAntesOffline : "Online"; dbStatus.style.backgroundColor = "var(--supabase)"; }
                if (window.sincronizacaoPendente) sincronizarPartidaPendente();
            }
        }, 10000);
        window.addEventListener('online', () => { if (window.sincronizacaoPendente) sincronizarPartidaPendente(); });

    } catch(e) { console.error("Falha ao iniciar app:", e); }
};

function iniciarOuvinteRealtime(partidaId) {
    if (!partidaId) return;
    if (supabaseChannel) db.removeChannel(supabaseChannel);
    supabaseChannel = db.channel('partida_' + partidaId).on('postgres_changes', { event: '*', schema: 'public', table: 'partidas', filter: `id=eq.${partidaId}` }, payload => { if (window.suprimirProximoEventoRealtime) { window.suprimirProximoEventoRealtime = false; return; } const novaPartida = payload.new; if (novaPartida) processarDadosRecebidosNuvem(novaPartida); }).subscribe();
    if (window.isModoPublico && !publicSyncInterval) { publicSyncInterval = setInterval(async () => { if (!window.partidaAtualId) return; try { const { data: p, error } = await db.from('partidas').select('*').eq('id', window.partidaAtualId).single(); if (p) processarDadosRecebidosNuvem(p); else if (error && error.code === 'PGRST116') { clearInterval(publicSyncInterval); publicSyncInterval = null; processarDadosRecebidosNuvem({ codigo_acesso: null }); } } catch(e) {} }, 4000); }
}

function processarDadosRecebidosNuvem(novaPartida) {
    if (window.isModoPublico && !novaPartida.codigo_acesso) { customAlert("Fim de Jogo", "O organizador encerrou a rodada.", "Sair", "var(--text-muted)").then(() => sairModoPublico()); return; }
    if (novaPartida.jogos_json) window.jogosDaRodada = safeParse(novaPartida.jogos_json);
    if (novaPartida.artilheiros_json) window.artilheirosPub = safeParse(novaPartida.artilheiros_json);
    // Se a atualização não trouxer a fila (coluna não alterada), mantém a que já temos em vez de zerar.
    window.filaEquipes = (novaPartida.fila_json !== undefined) ? (safeParse(novaPartida.fila_json) || []) : (window.filaEquipes || []);
    
    window.modoCompeticaoAtual = modoDosJogos(window.jogosDaRodada);

    // Fila vazia normalmente significa "baba encerrado". Mas no torneio com todos os jogos feitos a fila fica vazia por definição:
    // nesse caso o baba continua visível (tabela completa e campeão) para quem acompanha pelo link.
    let qtdJogosValidos = window.jogosDaRodada.filter(j => j.tipo !== 'ajuste' && j.tipo !== 'modo').length;
    let torneioCompleto = (window.modoCompeticaoAtual === 'torneio' && qtdJogosValidos >= totalJogosTorneio());
    window.partidaSalva = (window.filaEquipes.length === 0 && window.jogosDaRodada.length > 0 && !torneioCompleto);

    if (novaPartida.times_json) { window.timesSorteadosObjs = safeParse(novaPartida.times_json) || []; window.coringasAtivos = {}; window.timesSorteadosObjs.forEach(t => { if (t.coringas && t.coringas.length > 0) window.coringasAtivos[t.id] = t.coringas; }); }
    window.reservasSorteados = safeParse(novaPartida.reservas_json) || []; hidratarJogadoresDaPartida();

    if (window.modoCompeticaoAtual === 'torneio') atualizarFilaTorneio();

    atualizarFilaUI(); renderizarSumula();
    let vEst = document.getElementById('view-estatisticas'); if (vEst && vEst.classList.contains('active')) renderizarPainelDoDia();
    let vFin = document.getElementById('view-financeiro'); if (vFin && vFin.classList.contains('active')) gerarRelatorioMensal();
}

// A partida é pública (quem tem o código lê tudo): nela vão só nome, posição e tipo de cada jogador.
// Nota, mensalidades e pagamento ficam apenas no elenco do organizador e voltam com hidratarJogadoresDaPartida().
function jogadorPublico(j) {
    if (!j) return j; let pub = { id: j.id, nome: j.nome, posicao: j.posicao, tipo: j.tipo };
    ['isDM', 'timeOrigemId', 'timeOrigemNome', 'timeSubstituindoId', 'emCampo'].forEach(k => { if (j[k] !== undefined) pub[k] = j[k]; });
    return pub;
}
function timesParaBanco() { return window.timesSorteadosObjs.map(t => ({ ...t, jogadores: t.jogadores.map(jogadorPublico), coringas: (t.coringas || []).map(c => ({ ...c, jogador: jogadorPublico(c.jogador) })) })); }
function reservasParaBanco() { return (window.reservasSorteados || []).map(jogadorPublico); }
function hidratarJogadoresDaPartida() {
    if (window.isModoPublico) return;
    const completar = (j) => { if (!j) return; let doElenco = jogadores.find(x => x.id === j.id); if (doElenco && j.nivel === undefined) j.nivel = doElenco.nivel; };
    window.timesSorteadosObjs.forEach(t => { t.jogadores.forEach(completar); (t.coringas || []).forEach(c => completar(c.jogador)); });
    (window.reservasSorteados || []).forEach(completar);
    for (let key in (window.coringasAtivos || {})) window.coringasAtivos[key].forEach(c => completar(c.jogador));
}

function calcularArtilheiros(jogos) {
    let artilheiros = {};
    (jogos || []).forEach(jogo => {
        if (jogo.tipo === 'ajuste') { artilheiros[jogo.jogador] = (artilheiros[jogo.jogador] || 0) + jogo.gols; }
        else if (jogo.tipo !== 'modo') { jogo.gols_a.forEach(n => { if (n !== 'Gol Contra') artilheiros[n] = (artilheiros[n] || 0) + 1; }); jogo.gols_b.forEach(n => { if (n !== 'Gol Contra') artilheiros[n] = (artilheiros[n] || 0) + 1; }); }
    });
    return artilheiros;
}

// Grava a partida no servidor conferindo o resultado. Se falhar (sem internet), a alteração fica neste aparelho,
// aparece um aviso e o app reenvia a partida inteira assim que a conexão voltar.
async function gravarPartida(campos) {
    if (!window.partidaAtualId) return true;
    // Com algo pendente, qualquer gravação leva a partida inteira (senão o aviso sumiria sem o placar ter sido enviado).
    if (window.sincronizacaoPendente && !window.partidaSalva) campos = { jogos_json: window.jogosDaRodada, artilheiros_json: calcularArtilheiros(window.jogosDaRodada), fila_json: window.filaEquipes, times_json: timesParaBanco(), reservas_json: reservasParaBanco(), ...campos };
    window.suprimirProximoEventoRealtime = true; let erro = null;
    try { ({ error: erro } = await db.from('partidas').update(campos).eq('id', window.partidaAtualId)); } catch(e) { erro = e; }
    if (erro) { window.suprimirProximoEventoRealtime = false; window.sincronizacaoPendente = true; mostrarAvisoSincronizacao(true); return false; }
    if (window.sincronizacaoPendente) { window.sincronizacaoPendente = false; mostrarAvisoSincronizacao(false); }
    return true;
}
async function sincronizarPartidaPendente() {
    if (!window.sincronizacaoPendente || window.sincronizandoAgora || !window.partidaAtualId || window.partidaSalva || window.isModoPublico) return;
    window.sincronizandoAgora = true;
    try { await gravarPartida({ jogos_json: window.jogosDaRodada, artilheiros_json: calcularArtilheiros(window.jogosDaRodada), fila_json: window.filaEquipes, times_json: timesParaBanco(), reservas_json: reservasParaBanco() }); }
    finally { window.sincronizandoAgora = false; }
}
function mostrarAvisoSincronizacao(pendente) {
    let aviso = document.getElementById('aviso-sincronizacao');
    if (!aviso) { aviso = document.createElement('div'); aviso.id = 'aviso-sincronizacao'; aviso.style.cssText = 'position:fixed; top:0; left:0; right:0; z-index:9999; padding:10px 14px; font-size:13px; font-weight:600; text-align:center; color:white; box-shadow:0 2px 6px rgba(0,0,0,0.2);'; document.body.appendChild(aviso); }
    if (pendente) { aviso.style.background = 'var(--danger)'; aviso.innerHTML = `⚠️ Sem conexão: a última alteração está só neste aparelho e os jogadores ainda não a veem. O app reenvia sozinho quando a internet voltar. <button onclick="sincronizarPartidaPendente()" style="margin-left:8px; width:auto; padding:4px 10px; font-size:12px; background:white; color:var(--danger); border-radius:6px;">Tentar agora</button>`; aviso.style.display = 'block'; }
    else { aviso.style.background = 'var(--supabase)'; aviso.innerHTML = '✅ Conexão de volta: tudo enviado ao servidor.'; aviso.style.display = 'block'; setTimeout(() => { if (!window.sincronizacaoPendente) aviso.style.display = 'none'; }, 3000); }
}

function salvarEstadoCompleto() {
    if(window.isModoPublico) return;
    try { localStorage.setItem('baba_full_state', JSON.stringify({ timesSorteadosObjs: window.timesSorteadosObjs, reservasSorteados: window.reservasSorteados, jogosDaRodada: window.jogosDaRodada, filaEquipes: window.filaEquipes, partidaSalva: window.partidaSalva, custosDaRodada: window.custosDaRodada, despesasMensaisGlobais: window.despesasMensaisGlobais, dataPartidaAtual: window.dataPartidaAtual, partidaAtualId: window.partidaAtualId, codigoAcessoAtual: window.codigoAcessoAtual, valorMensalistaAtual: document.getElementById('valor-mensalista').value, valorConvidadoAtual: document.getElementById('valor-convidado').value, golsTempA: window.golsTempA, golsTempB: window.golsTempB, assistTempA: window.assistTempA || [], assistTempB: window.assistTempB || [], cartoesTemp: window.cartoesTemp || [], coringasAtivos: window.coringasAtivos, coringasUltimaPartida: window.coringasUltimaPartida, coringasContagem: window.coringasContagem, coringasRecusaram: window.coringasRecusaram || [] })); } catch(e) {}
}

function carregarEstadoCompleto() {
    const saved = localStorage.getItem('baba_full_state');
    if(saved) {
        try {
            const state = JSON.parse(saved);
            window.timesSorteadosObjs = state.timesSorteadosObjs || []; window.reservasSorteados = state.reservasSorteados || []; window.jogosDaRodada = state.jogosDaRodada || []; window.filaEquipes = state.filaEquipes || []; window.partidaSalva = state.partidaSalva !== undefined ? state.partidaSalva : true; window.custosDaRodada = state.custosDaRodada || []; window.despesasMensaisGlobais = state.despesasMensaisGlobais || []; window.dataPartidaAtual = state.dataPartidaAtual || null; window.partidaAtualId = state.partidaAtualId || null; window.codigoAcessoAtual = state.codigoAcessoAtual || null; window.golsTempA = state.golsTempA || []; window.assistTempA = state.assistTempA || []; window.assistTempB = state.assistTempB || []; window.cartoesTemp = state.cartoesTemp || []; window.golsTempB = state.golsTempB || []; window.coringasAtivos = state.coringasAtivos || {}; window.coringasUltimaPartida = state.coringasUltimaPartida || []; window.coringasContagem = state.coringasContagem || {}; window.coringasRecusaram = state.coringasRecusaram || [];
            
            window.modoCompeticaoAtual = modoDosJogos(window.jogosDaRodada);
            if (window.modoCompeticaoAtual === 'torneio') atualizarFilaTorneio();

            let valMens = document.getElementById('valor-mensalista'); if(valMens && state.valorMensalistaAtual) valMens.value = state.valorMensalistaAtual;
            let valConv = document.getElementById('valor-convidado'); if(valConv && state.valorConvidadoAtual) valConv.value = state.valorConvidadoAtual;
            if(window.timesSorteadosObjs.length > 0) {
                if(window.codigoAcessoAtual) { exibirBoxCodigoSorteio(window.codigoAcessoAtual); let btnSum = document.getElementById('btn-ir-placares'); if(btnSum) { btnSum.style.display = 'block'; btnSum.innerText = window.partidaSalva ? "📝 Ver Súmula Anterior" : "📝 Preencher Súmula"; } iniciarOuvinteRealtime(window.partidaAtualId); }
                let resDiv = document.getElementById('resultado');
                if(resDiv) {
                    let coringasEmprestadosIds = []; for(let key in window.coringasAtivos) { window.coringasAtivos[key].forEach(c => coringasEmprestadosIds.push(c.jogador.id)); }
                    let resHtml = ""; 
                    window.timesSorteadosObjs.forEach((t) => {
                        let emoji = emojisTimes[coresTimes.indexOf(t.corBase)] || '⚽'; let corHex = getCorHex(t.corBase); let nomeEscaped = escapeHTML(t.nome);
                        let coringasTime = (window.coringasAtivos && window.coringasAtivos[t.id]) ? window.coringasAtivos[t.id] : [];
                        let forcaTime = t.jogadores.reduce((acc, j) => acc + (Number(j.nivel)||3), 0) + coringasTime.reduce((acc, c) => acc + (Number(c.jogador.nivel)||3), 0);
                        
                        let html = `<div class="team" style="border-top-color: ${corHex};"><div style="display:flex; align-items:center; flex-wrap:wrap; gap:5px; margin-bottom:10px;"><span style="font-size:18px; flex-shrink:0;">${emoji}</span><input type="text" value="${nomeEscaped}" onchange="atualizarNomeTime(${t.id}, this.value)" class="input-nome-time" placeholder="Nome do Time" style="color: ${corHex}; font-weight:bold; width:auto; flex:1 1 60px; min-width:0;" ${window.isModoPublico ? 'disabled' : ''}><span class="hidden-public" style="font-size:10px; background:var(--light); padding:3px 6px; border-radius:10px; border:1px solid var(--border); color:var(--text-muted); font-weight:bold; flex-shrink:0;" title="Soma do Nível Técnico">⭐ Força: ${forcaTime}</span></div><button type="button" class="btn-ver-campo" onclick="abrirTimeCampo(${t.id})">⚽ Ver em campo</button><ul>`;
                        
                        t.jogadores.forEach(j => { if(coringasEmprestadosIds.includes(j.id)) return; let posAbbr = posMap[j.posicao] || j.posicao; html += `<li><strong>${escapeHTML(j.nome)}</strong>${j.emCampo === false ? ' <span style="font-size:10px; color:var(--text-muted);">(banco)</span>' : ''} ${j.posicao!=='Linha'?`<span class="badge badge-posicao" style="display:inline-block; min-width:32px; text-align:center; font-size:9px;">${posAbbr}</span>`:''}</li>`; }); 
                        coringasTime.forEach(c => { let posAbbr = posMap[c.jogador.posicao] || c.jogador.posicao; html += `<li style="color: var(--primary); background: var(--tint-primary); margin-left: -5px; padding-left: 5px; border-radius: 4px;"><strong>🎭 ${escapeHTML(c.jogador.nome)}</strong> <span style="font-size:10px;">(do ${escapeHTML(c.timeOriginalNome)})</span> ${c.jogador.posicao!=='Linha'?`<span class="badge badge-posicao" style="display:inline-block; min-width:32px; text-align:center; font-size:9px;">${posAbbr}</span>`:''}</li>`; });
                        resHtml += html + `</ul></div>`;
                    });
                    if (window.reservasSorteados && window.reservasSorteados.length > 0) { let html = `<div class="team team-reservas"><h3 style="padding:5px; font-size:15px;">Reservas (Inativos)</h3><ul>`; window.reservasSorteados.forEach(j => html += `<li><strong>${escapeHTML(j.nome)}</strong> ${j.isDM ? '<span style="color:var(--danger); font-size:11px; font-weight:bold;">[DM]</span>' : ''}</li>`); resHtml += html + `</ul></div>`; }
                    resDiv.innerHTML = resHtml;
                }
                setTimeout(() => renderizarSumula(), 50);
            }
        } catch(e) { limparEstadoRodada(); }
    }
}

function limparEstadoRodada() { window.timesSorteadosObjs = []; window.reservasSorteados = []; window.jogosDaRodada = []; window.filaEquipes = []; window.custosDaRodada = []; window.assistTempA = []; window.assistTempB = []; window.cartoesTemp = []; window.golsTempA = []; window.golsTempB = []; window.coringasAtivos = {}; window.coringasUltimaPartida = []; window.coringasContagem = {}; window.coringasRecusaram = []; window.dataPartidaAtual = null; window.partidaAtualId = null; window.codigoAcessoAtual = null; window.partidaSalva = true; window.modoCompeticaoAtual = 'rei'; window.faseTorneioTexto = ''; localStorage.removeItem('baba_full_state'); }
// Limpeza semanal da lista de chegada. Não roda com baba em andamento (alguém marcou "Chegou" nas últimas 12 horas),
// para não apagar a ordem de chegada se a página recarregar no meio do jogo.
function checarReset24h() {
    let ultimoReset = localStorage.getItem('baba_last_reset'); let agora = Date.now();
    if (ultimoReset && (agora - parseInt(ultimoReset)) <= RODADA_EXPIRA_MS) return false;
    let estado = {}; try { estado = JSON.parse(localStorage.getItem('baba_presencas_temp')) || {}; } catch(e) {}
    if (Object.values(estado).some(e => e && e.presente && e.ordemChegada && (agora - e.ordemChegada) < 12 * 60 * 60 * 1000)) return false;
    localStorage.removeItem('baba_presencas_temp'); localStorage.setItem('baba_last_reset', agora); return true;
}
function mudarAba(viewId) { document.querySelectorAll('.page-view').forEach(el => el.classList.remove('active')); document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active')); let vId = document.getElementById(viewId); if(vId) vId.classList.add('active'); let navId = viewId.replace('view-', 'nav-'); if(viewId === 'view-admin') navId = 'nav-admin'; if(viewId === 'view-conta') navId = 'nav-conta'; let navEl = document.getElementById(navId); if(navEl) navEl.classList.add('active'); window.scrollTo(0, 0); if(viewId === 'view-estatisticas') carregarEstatisticasGerais(); if(viewId === 'view-placares') renderizarSumula(); if(viewId === 'view-financeiro') atualizarFinanceiro(); if(viewId === 'view-admin') carregarPainelAdmin(); }

async function verificarSessao() { try { const { data: { session } } = await db.auth.getSession(); if (session) { currentUser = session.user; await checarPerfilEValidade(session.user); } else mostrarLogin(); } catch(e) { mostrarLogin(); } }
async function criarConta() { const email = document.getElementById('auth-email').value; const password = document.getElementById('auth-password').value; const msg = document.getElementById('auth-msg'); if(password.length < 6) return msg.innerText = "A senha deve ter 6+ caracteres."; msg.innerText = "Processando..."; const { error } = await db.auth.signUp({ email, password }); if (error) { msg.style.color = "var(--danger)"; msg.innerText = error.message; } else { msg.style.color = "var(--primary)"; msg.innerHTML = "✅ Conta criada! Aguarde a liberação do acesso."; } }
async function fazerLogin() { const email = document.getElementById('auth-email').value; const password = document.getElementById('auth-password').value; const msg = document.getElementById('auth-msg'); msg.innerText = "Conectando..."; const { data, error } = await db.auth.signInWithPassword({ email, password }); if (error) { msg.style.color = "var(--danger)"; msg.innerText = "Credenciais inválidas."; return; } currentUser = data.user; await checarPerfilEValidade(data.user); }

async function checarPerfilEValidade(user) {
    let { data: profile, error } = await db.from('profiles').select('*').eq('id', user.id).single();
    if (error || !profile) { const { data: newProfile, error: insertError } = await db.from('profiles').insert([{ id: user.id, email: user.email, is_authorized: false, is_admin: false, nome_baba: "", jogadores_por_time: 7, despesas_mensais_json: [] }]).select().single(); if (insertError || !newProfile) { await db.auth.signOut(); alert("Erro ao carregar ou criar perfil."); mostrarLogin(); return; } profile = newProfile; }
    if (!profile.is_authorized) { await db.auth.signOut(); alert("Conta não autorizada."); mostrarLogin(); return; }
    if (!profile.is_admin && profile.subscription_expires_at) { if (profile.subscription_expires_at < new Date().toISOString().substring(0, 10)) { await db.auth.signOut(); alert(`Assinatura venceu em ${profile.subscription_expires_at.split('-').reverse().join('/')}.`); mostrarLogin(); return; } }
    currentProfile = profile; window.despesasMensaisGlobais = safeParse(profile.despesas_mensais_json) || []; mostrarApp();
}

async function fazerLogout() { await db.auth.signOut(); currentProfile = null; currentUser = null; if (supabaseChannel) db.removeChannel(supabaseChannel); if (publicSyncInterval) clearInterval(publicSyncInterval); localStorage.removeItem('baba_full_state'); localStorage.removeItem('baba_presencas_temp'); localStorage.removeItem('baba_last_reset'); limparEstadoRodada(); mostrarLogin(); }

function carregarPreferenciasFinanceiras() { if (!currentProfile) return; let vM = document.getElementById('valor-mensalista'); let vC = document.getElementById('valor-convidado'); if(vM && currentProfile.valor_padrao_mensalista != null) vM.value = currentProfile.valor_padrao_mensalista; if(vC && currentProfile.valor_padrao_convidado != null) vC.value = currentProfile.valor_padrao_convidado; }

function mostrarApp() { 
    window.isModoPublico = false; let authC = document.getElementById('auth-container'); if(authC) authC.style.display = 'none'; let appC = document.getElementById('app-container'); if(appC) { appC.style.display = 'block'; appC.classList.remove('public-mode'); } let btnSairP = document.getElementById('btn-sair-publico'); if(btnSairP) btnSairP.style.display = 'none';
    if (currentProfile && currentProfile.is_admin) { document.body.classList.add('is-master-admin'); let title = document.getElementById('top-bar-title'); if(title) title.innerText = "Painel Master"; mudarAba('view-admin'); } else {
        document.body.classList.remove('is-master-admin'); let title = document.getElementById('top-bar-title'); if(title) title.innerText = currentProfile.nome_baba || "Pega o Baba"; let nomeBaba = document.getElementById('nome-baba-input'); if(nomeBaba) nomeBaba.value = currentProfile.nome_baba || ""; let pixIn = document.getElementById('chave-pix-input'); if (pixIn) pixIn.value = currentProfile.chave_pix || ""; if (typeof preencherDiaBabaConta === 'function') preencherDiaBabaConta(); let jogTime = document.getElementById('jogadores-por-time-input'); if(jogTime) jogTime.value = currentProfile.jogadores_por_time || 7;
        if (currentProfile.escudo_url) { let tEsc = document.getElementById('top-bar-escudo'); if(tEsc) { tEsc.src = currentProfile.escudo_url; tEsc.style.display = 'block'; } let pEsc = document.getElementById('preview-escudo'); if(pEsc) { pEsc.src = currentProfile.escudo_url; pEsc.style.display = 'block'; } } else { let tEsc = document.getElementById('top-bar-escudo'); if(tEsc) tEsc.style.display = 'none'; let pEsc = document.getElementById('preview-escudo'); if(pEsc) pEsc.style.display = 'none'; }
        let orgEmail = document.getElementById('organizer-email-label'); if(orgEmail && currentUser) orgEmail.innerText = currentUser.email; 
        carregarPreferenciasFinanceiras(); carregarElencoDaNuvem(); mudarAba('view-sorteio');
    }
}

// Tela inicial: dois botões (ADM / Jogador); o escolhido abre a caixa de acesso.
// Código pessoal do jogador (dá acesso só para ver o próprio perfil)
function mensagemCodigoJogador(j) {
    let baba = (currentProfile && currentProfile.nome_baba) || 'Pega o Baba';
    return `⚽ ${j.nome}, este é o seu código pessoal do *${baba}*: *${j.codigo_jogador}*\n\nCom ele você vê sua carta, seus números e conquistas quando quiser (só para ver):\n${location.origin}${location.pathname}?jogador=${j.codigo_jogador}`;
}
async function mostrarCodigoJogador(id) {
    let j = jogadores.find(x => x.id === id); if (!j) return;
    if (!j.codigo_jogador) return customAlert("🔑 Código pessoal", "Este jogador ainda não tem código.<br><br>Rode o comando <strong>codigo_jogador.sql</strong> no Supabase e recarregue a página.", "Entendi", "var(--warning)");
    window.codigoJogadorAberto = j;
    await customAlert(`🔑 ${escapeHTML(j.nome)}`, `<div style="text-align:center;"><div style="font-size:12px; color:var(--text-muted);">Código pessoal (só para ver o perfil)</div>
        <div class="codigo-gerado-box" style="margin:10px 0 14px;">${escapeHTML(j.codigo_jogador)}</div>
        <div style="display:flex; gap:8px;"><button type="button" class="btn-acao-outline" style="flex:1;" onclick="copiarCodigoJogador(this)">📋 Copiar</button>
        <button type="button" class="btn-whatsapp" style="flex:1; padding:12px;" onclick="enviarCodigoJogador()">📱 WhatsApp</button></div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:10px;">O jogador digita o código na tela inicial, em "Jogador".</div></div>`, "Fechar", "var(--gold)");
}
function copiarCodigoJogador(btn) { let j = window.codigoJogadorAberto; if (!j) return; let txt = mensagemCodigoJogador(j).replace(/\*/g, ''); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => { if (btn) btn.innerText = '✅ Copiado'; }).catch(() => prompt('Copie o texto:', txt)); }
function enviarCodigoJogador() { let j = window.codigoJogadorAberto; if (!j) return; window.open(`https://wa.me/?text=${encodeURIComponent(mensagemCodigoJogador(j))}`, '_blank', 'noopener'); }

function escolherAcesso(qual) {
    let esc = document.getElementById('auth-escolha'), adm = document.getElementById('auth-adm'), jog = document.getElementById('auth-jogador'); if (!esc) return;
    esc.style.display = qual ? 'none' : ''; if (adm) adm.style.display = qual === 'adm' ? 'block' : 'none'; if (jog) jog.style.display = qual === 'jogador' ? 'block' : 'none';
    let campo = document.getElementById(qual === 'adm' ? 'auth-email' : 'codigo-baba-input'); if (qual && campo) setTimeout(() => campo.focus(), 50);
}
function mostrarLogin() { document.body.classList.remove('is-master-admin'); let authC = document.getElementById('auth-container'); if(authC) authC.style.display = 'block'; let appC = document.getElementById('app-container'); if(appC) appC.style.display = 'none'; }
async function salvarChavePix() {
    if (!currentUser) return; let chave = document.getElementById('chave-pix-input').value.trim();
    const { error } = await db.from('profiles').update({ chave_pix: chave || null }).eq('id', currentUser.id);
    if (error) alert(/chave_pix/.test(error.message || '') ? "Falta rodar o comando do banco (chave PIX) no Supabase." : "Erro ao salvar a chave PIX: " + error.message);
    else { alert(chave ? "✅ Chave PIX salva! Ela aparece no perfil pessoal de cada jogador." : "Chave PIX removida."); if (currentProfile) currentProfile.chave_pix = chave || null; }
}
async function salvarNomeBaba() { if (!currentUser) return; let novoNome = document.getElementById('nome-baba-input').value.trim(); const { error } = await db.from('profiles').update({ nome_baba: novoNome }).eq('id', currentUser.id); if (error) alert("Erro ao salvar nome: " + error.message); else { alert("✅ Nome do Baba atualizado com sucesso!"); let title = document.getElementById('top-bar-title'); if(title) title.innerText = escapeHTML(novoNome) || "Pega o Baba"; if(currentProfile) currentProfile.nome_baba = novoNome; } }
async function salvarJogadoresPorTime() { if (!currentUser) return; let qtd = parseInt(document.getElementById('jogadores-por-time-input').value) || 7; if (qtd < 3 || qtd > 15) return alert("Insira um número válido entre 3 e 15."); const { error } = await db.from('profiles').update({ jogadores_por_time: qtd }).eq('id', currentUser.id); if (error) alert("Erro ao salvar tamanho das equipes: " + error.message); else { alert("✅ Tamanho das equipes atualizado!"); if(currentProfile) currentProfile.jogadores_por_time = qtd; } }
async function salvarEscudoBaba() { if (!currentUser) return; const fileInput = document.getElementById('input-escudo-baba'); const file = fileInput.files[0]; if(!file) return alert("Por favor, selecione uma imagem no seu celular/computador."); const btn = document.getElementById('btn-salvar-escudo'); btn.innerText = "Enviando... Aguarde"; btn.disabled = true; if (currentProfile && currentProfile.escudo_url) { try { let urlAntiga = currentProfile.escudo_url; let partes = urlAntiga.split('/escudos/'); if (partes.length > 1) await db.storage.from('escudos').remove([partes[1]]); } catch (err) {} } const fileExt = file.name.split('.').pop(); const fileName = `${currentUser.id}_${Date.now()}.${fileExt}`; const { error } = await db.storage.from('escudos').upload(fileName, file, { upsert: true }); if (error) { alert("Erro ao enviar imagem: " + error.message); btn.innerText = "Fazer Upload da Imagem"; btn.disabled = false; return; } const escudoUrl = db.storage.from('escudos').getPublicUrl(fileName).data.publicUrl; const { error: errP } = await db.from('profiles').update({ escudo_url: escudoUrl }).eq('id', currentUser.id); if (errP) alert("Erro ao vincular escudo: " + errP.message); else { alert("✅ Escudo atualizado!"); if(currentProfile) currentProfile.escudo_url = escudoUrl; let tEsc = document.getElementById('top-bar-escudo'); if(tEsc) { tEsc.src = escudoUrl; tEsc.style.display = 'block'; } let pEsc = document.getElementById('preview-escudo'); if(pEsc) { pEsc.src = escudoUrl; pEsc.style.display = 'block'; } } btn.innerText = "Fazer Upload da Imagem"; btn.disabled = false; fileInput.value = ""; }
async function alterarSenhaOrganizador() { const novaSenha = document.getElementById('nova-senha-organizador').value; if(!novaSenha || novaSenha.length < 6) return alert("A senha deve ter pelo menos 6 caracteres."); const { error } = await db.auth.updateUser({ password: novaSenha }); if(error) alert("Erro ao alterar senha: " + error.message); else { alert("✅ Senha alterada!"); document.getElementById('nova-senha-organizador').value = ''; } }
async function zerarHistoricoAdmin() { if(!currentUser) return; let querZerar = await customConfirm("⚠️ Nova Temporada", "Isso vai apagar <strong>TODAS</strong> as partidas, súmulas, caixa, estatísticas, a lista do próximo baba, os convidados do elenco e o Campeão da semana.<br><br>Os mensalistas continuam no elenco.<br><br>Deseja continuar?", "Apagar Tudo", "Cancelar", "var(--danger)"); if(!querZerar) return; try { let dbStatus = document.getElementById('status-db'); if(dbStatus) dbStatus.innerText = "Limpando..."; const { data: partidas } = await db.from('partidas').select('id').eq('user_id', currentUser.id); if (partidas && partidas.length > 0) { const idsPartidas = partidas.map(p => p.id); await db.from('presencas').delete().in('partida_id', idsPartidas); await db.from('partidas').delete().in('id', idsPartidas); } await db.from('confirmacoes').delete().eq('user_id', currentUser.id); await db.from('jogadores').delete().eq('user_id', currentUser.id).eq('tipo', 'Convidado'); jogadores = jogadores.filter(j => j.tipo !== 'Convidado'); await db.from('profiles').update({ campeao_json: null }).eq('id', currentUser.id); if (currentProfile) currentProfile.campeao_json = null; let querZerarPagamentos = await customConfirm("💰 Zerar Pagamentos?", "Deseja zerar também a contabilidade mensal (Pendente/Pago) dos Mensalistas e as cobranças avulsas em aberto?", "Sim, zerar tudo", "Não, manter como está", "var(--supabase)"); if(querZerarPagamentos) { await db.from('jogadores').update({ pagamentos_json: {} }).eq('user_id', currentUser.id); try { await db.from('jogadores').update({ pagamentos_datas_json: {} }).eq('user_id', currentUser.id); } catch (e) {} } // cobranças avulsas: as pagas saem sempre (o caixa foi zerado); as em aberto só se zerar os pagamentos
 if (typeof cobrancasDe === 'function') { for (const jj of jogadores) { let lista = cobrancasDe(jj); let nova = querZerarPagamentos ? [] : lista.filter(c => !c.pago); if (nova.length !== lista.length) { await db.from('jogadores').update({ cobrancas_json: nova }).eq('id', jj.id); jj.cobrancas_json = nova; } } } localStorage.removeItem('baba_full_state'); localStorage.removeItem('baba_presencas_temp'); localStorage.removeItem('baba_last_reset'); window.despesasMensaisGlobais = []; await db.from('profiles').update({ despesas_mensais_json: [] }).eq('id', currentUser.id); await customAlert("✅ Concluído", "O histórico foi apagado com sucesso. O sistema será reiniciado.", "OK", "var(--primary)"); window.location.reload(); } catch (err) { alert("Erro ao limpar histórico: " + err.message); let dbStatus = document.getElementById('status-db'); if(dbStatus) dbStatus.innerText = "Online"; } }

async function carregarPainelAdmin() { if (!currentProfile || !currentProfile.is_admin) return; const container = document.getElementById('lista-organizadores-admin'); if(!container) return; container.innerHTML = "Carregando usuários..."; const { data: users, error } = await db.from('profiles').select('*').order('email'); if (error) { container.innerHTML = "Erro ao carregar usuários."; return; } if (!users || users.length === 0) { container.innerHTML = "Nenhum usuário cadastrado."; return; } window.usuariosAdmin = users; let htmlAdmin = ""; users.forEach(u => { let expDate = u.subscription_expires_at || ''; let btnExcluir = u.is_admin ? '' : `<button onclick="excluirUsuarioAdmin('${u.id}')" style="width:auto; margin:0 0 0 auto; padding:6px 10px; font-size:11px; background:var(--white); color:var(--danger); border:1px solid var(--danger);">🗑️ Excluir</button>`; htmlAdmin += `<div style="background: var(--light); padding: 12px; border-radius: 8px; border: 1px solid var(--border); margin-bottom: 10px; font-size: 13px;"><div style="font-weight: 700; margin-bottom: 5px;">${escapeHTML(u.email)} ${u.is_admin ? '(Master Admin)' : ''}</div><div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;"><label style="font-size: 11px;">Autorizado: <input type="checkbox" id="auth-${u.id}" ${u.is_authorized ? 'checked' : ''} onchange="atualizarAdminUser('${u.id}')"></label><label style="font-size: 11px;">Vencimento: <input type="date" id="date-${u.id}" value="${expDate}" style="width: auto; padding: 6px; margin: 0;" onchange="atualizarAdminUser('${u.id}')"></label><span id="msg-${u.id}" style="font-size: 11px; color: var(--supabase); font-weight: bold;"></span>${btnExcluir}</div></div>`; }); container.innerHTML = htmlAdmin; }
// Exclusão definitiva de um organizador (login, perfil, elenco, partidas, presenças e caixa), feita pela função
// excluir_organizador no banco, que só aceita chamada do administrador.
async function excluirUsuarioAdmin(uid) {
    let u = (window.usuariosAdmin || []).find(x => x.id === uid); if (!u) return;
    let conf = await customConfirm("🗑️ Excluir usuário", `Excluir <strong>${escapeHTML(u.email)}</strong> definitivamente?<br><br>Apaga o login e <strong>todos os dados</strong> dessa conta: elenco, partidas, súmulas, estatísticas e caixa. <strong>Não dá para desfazer.</strong><br><br>Se a ideia é só bloquear o acesso, desmarque "Autorizado".`, "Continuar", "Cancelar", "var(--danger)");
    if (!conf) return;
    let digitado = prompt(`Para confirmar, digite o e-mail do usuário:\n${u.email}`);
    if (digitado === null) return;
    if (digitado.trim().toLowerCase() !== (u.email || '').toLowerCase()) return alert("O e-mail digitado não confere. Nada foi excluído.");
    // O escudo fica no armazenamento de arquivos (fora das tabelas); tenta apagar antes, sem impedir a exclusão se falhar.
    if (u.escudo_url) { try { let partes = u.escudo_url.split('/escudos/'); if (partes.length > 1) await db.storage.from('escudos').remove([partes[1]]); } catch(e) {} }
    const { error } = await db.rpc('excluir_organizador', { alvo: uid });
    if (error) {
        let semFuncao = /excluir_organizador|function|schema cache/i.test(error.message || '') && !/administrador/i.test(error.message || '');
        return alert(semFuncao ? "A exclusão ainda não foi ativada no banco (falta rodar o comando SQL no Supabase). Nada foi excluído." : "Não foi possível excluir: " + error.message);
    }
    await customAlert("Usuário excluído", `<strong>${escapeHTML(u.email)}</strong> e todos os dados da conta foram apagados.`, "OK", "var(--supabase)");
    carregarPainelAdmin();
}
async function atualizarAdminUser(uid) { let isAuth = document.getElementById(`auth-${uid}`).checked; let expDate = document.getElementById(`date-${uid}`).value || null; let msgSpan = document.getElementById(`msg-${uid}`); const { error } = await db.from('profiles').update({ is_authorized: isAuth, subscription_expires_at: expDate }).eq('id', uid); if (error) alert("Erro ao atualizar: " + error.message); else { if(msgSpan) msgSpan.innerText = "Salvo!"; setTimeout(() => { if(msgSpan) msgSpan.innerText = ""; }, 2000); } }

async function acessarModoPublico() {
    const codigoInput = document.getElementById('codigo-baba-input'); const codigo = codigoInput ? codigoInput.value.trim().toUpperCase() : ""; if(!codigo) return alert("Digite um código válido."); window.codigoPublico = codigo; let authC = document.getElementById('auth-container'); if(authC) authC.style.display = 'none'; let appC = document.getElementById('app-container'); if(appC) { appC.style.display = 'block'; appC.classList.add('public-mode'); } let btnSairP = document.getElementById('btn-sair-publico'); if(btnSairP) btnSairP.style.display = 'block'; window.isModoPublico = true; let dbStatus = document.getElementById('status-db'); if(dbStatus) dbStatus.innerText = "Buscando Baba...";
    const { data: partida, error } = await db.from('partidas').select('*').eq('codigo_acesso', codigo).maybeSingle(); if(error || !partida) { if (typeof abrirPerfilPessoal === 'function' && await abrirPerfilPessoal(codigo)) return; alert("Código não encontrado. Confira o código do baba ou o seu código pessoal."); sairModoPublico(); return; }
    if (partida.user_id) { const { data: prof } = await db.from('profiles').select('despesas_mensais_json').eq('id', partida.user_id).single(); window.despesasMensaisGlobais = prof ? (safeParse(prof.despesas_mensais_json) || []) : []; }
    if (partida.created_at) { if (new Date().getTime() - new Date(partida.created_at).getTime() > RODADA_EXPIRA_MS) { await customAlert("⚠️ Rodada Expirada", "Este jogo já foi encerrado pelo organizador há muito tempo.", "Sair", "var(--text-muted)"); sairModoPublico(); return; } }
    let topTitle = document.getElementById('top-bar-title'); if(topTitle) topTitle.innerText = escapeHTML(partida.nome_baba) || "Pega o Baba"; if (partida.escudo_url) { let tEsc = document.getElementById('top-bar-escudo'); if(tEsc) { tEsc.src = partida.escudo_url; tEsc.style.display = 'block'; } } else { let tEsc = document.getElementById('top-bar-escudo'); if(tEsc) tEsc.style.display = 'none'; } window.partidaAtualId = partida.id; if(dbStatus) dbStatus.innerText = `Visualizando: ${escapeHTML(codigo)}`; window.custosDaRodada = safeParse(partida.custos_json) || []; let vConv = document.getElementById('valor-convidado'); if(vConv && partida.valor_por_convidado) vConv.value = partida.valor_por_convidado; let vMens = document.getElementById('valor-mensalista'); if(vMens && partida.valor_por_mensalista) vMens.value = partida.valor_por_mensalista; if(partida.data_sorteio) { let d = new Date(partida.data_sorteio); window.dataPartidaAtual = !isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'}) : partida.data_sorteio; }
    processarDadosRecebidosNuvem(partida); iniciarOuvinteRealtime(window.partidaAtualId); atualizarListaJogosDaRodada(); mudarAba('view-placares'); window.artilheirosPub = safeParse(partida.artilheiros_json) || {}; renderizarPainelDoDia(); window.history.pushState({}, '', `?code=${codigo}`);
}

function sairModoPublico() { if (supabaseChannel) db.removeChannel(supabaseChannel); if (publicSyncInterval) clearInterval(publicSyncInterval); window.history.pushState({}, '', window.location.pathname); window.location.reload(); }

async function carregarElencoDaNuvem() {
    if (!currentUser) return; let dbStatus = document.getElementById('status-db'); if(dbStatus) { dbStatus.innerText = "Sincronizando..."; dbStatus.style.backgroundColor = "var(--warning)"; }
    try {
        const { data, error } = await db.from('jogadores').select('*').eq('user_id', currentUser.id).order('nome', { ascending: true }); if (error) throw error;
        let estadoLocal = {}; try { estadoLocal = JSON.parse(localStorage.getItem('baba_presencas_temp')) || {}; } catch(e) { localStorage.removeItem('baba_presencas_temp'); }
        jogadores = data.map(j => ({ ...j, presente: estadoLocal[j.id]?.presente || false, ordemChegada: estadoLocal[j.id]?.ordemChegada || 0, pagou: estadoLocal[j.id]?.pagou || false, pagamentos_json: safeParse(j.pagamentos_json) || {} }));
        // A diária paga fica no caixa (banco), então vale em qualquer aparelho mesmo sem o registro local.
        jogadores.forEach(j => { if (j.tipo === 'Convidado' && diariaDoConvidado(j)) j.pagou = true; });
        if(dbStatus) { dbStatus.innerText = "Online"; dbStatus.style.backgroundColor = "var(--supabase)"; } atualizarListas(); atualizarFinanceiro(); if (typeof carregarListaPresenca === 'function') carregarListaPresenca(); await checarPartidaAtivaAdmin();
    } catch(err) { if(dbStatus) { dbStatus.innerText = "Off-line"; dbStatus.style.backgroundColor = "var(--danger)"; } }
}

async function checarPartidaAtivaAdmin() {
    if (!currentUser || window.isModoPublico) return;
    try {
        const { data: partidas, error } = await db.from('partidas').select('*').eq('user_id', currentUser.id).order('created_at', { ascending: false }).limit(1);
        if (!error && partidas && partidas.length > 0) {
            let p = partidas[0];
            if (p.created_at && (Date.now() - new Date(p.created_at).getTime()) <= RODADA_EXPIRA_MS) { 
                if (window.partidaAtualId === p.id && window.timesSorteadosObjs.length > 0) { let vPlac = document.getElementById('view-placares'); if(vPlac && vPlac.classList.contains('active')) renderizarSumula(); let vEst = document.getElementById('view-estatisticas'); if(vEst && vEst.classList.contains('active')) renderizarPainelDoDia(); let vFin = document.getElementById('view-financeiro'); if(vFin && vFin.classList.contains('active')) atualizarFinanceiro(); return; }
                window.partidaAtualId = p.id; window.codigoAcessoAtual = p.codigo_acesso; window.jogosDaRodada = safeParse(p.jogos_json) || []; window.custosDaRodada = safeParse(p.custos_json) || []; window.filaEquipes = safeParse(p.fila_json) || []; window.assistTempA = []; window.assistTempB = []; window.cartoesTemp = []; window.golsTempA = []; window.golsTempB = [];
                
                window.modoCompeticaoAtual = modoDosJogos(window.jogosDaRodada);

                if (p.times_json) { window.timesSorteadosObjs = safeParse(p.times_json) || []; window.coringasAtivos = {}; window.timesSorteadosObjs.forEach(t => { if(t.coringas && t.coringas.length > 0) window.coringasAtivos[t.id] = t.coringas; }); }
                window.reservasSorteados = safeParse(p.reservas_json) || []; hidratarJogadoresDaPartida();
                window.partidaSalva = (window.timesSorteadosObjs.length > 0 && window.filaEquipes.length === 0 && window.jogosDaRodada.length > 0);
                if (p.data_sorteio) { let d = new Date(p.data_sorteio); window.dataPartidaAtual = !isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'}) : p.data_sorteio; }
                
                if (window.modoCompeticaoAtual === 'torneio') atualizarFilaTorneio();

                if (window.timesSorteadosObjs.length > 0) { if(window.codigoAcessoAtual) exibirBoxCodigoSorteio(window.codigoAcessoAtual); let btnSum = document.getElementById('btn-ir-placares'); if(btnSum) { btnSum.style.display = 'block'; btnSum.innerText = window.partidaSalva ? "📝 Ver Súmula Anterior" : "📝 Preencher Súmula"; } }
                iniciarOuvinteRealtime(window.partidaAtualId); renderizarSumula(); renderizarPainelDoDia(); atualizarFinanceiro();
            }
        }
    } catch(e) {}
}

function prepararEdicao(indexArray) { const j = jogadores[indexArray]; let nomeInp = document.getElementById('nome'); if(nomeInp) nomeInp.value = j.nome; let tipoInp = document.getElementById('tipo'); if(tipoInp) tipoInp.value = j.tipo; let posInp = document.getElementById('posicao'); if(posInp) posInp.value = j.posicao; let nivInp = document.getElementById('nivel'); if(nivInp) nivInp.value = j.nivel; jogadorEdicaoId = j.id; let titForm = document.getElementById('titulo-form'); if(titForm) titForm.innerText = "Editando Jogador"; let cardForm = document.getElementById('card-formulario'); if(cardForm) cardForm.classList.add("editando"); let btnAd = document.getElementById('btn-adicionar'); if(btnAd) btnAd.innerText = "Salvar Alterações"; let btnCanc = document.getElementById('btn-cancelar-edicao'); if(btnCanc) btnCanc.style.display = "block"; window.scrollTo({ top: 0, behavior: 'smooth' }); }
function cancelarEdicao() { jogadorEdicaoId = null; let nomeInp = document.getElementById('nome'); if(nomeInp) nomeInp.value = ""; let tipoInp = document.getElementById('tipo'); if(tipoInp) tipoInp.value = "Mensalista"; let posInp = document.getElementById('posicao'); if(posInp) posInp.value = "Meia"; let nivInp = document.getElementById('nivel'); if(nivInp) nivInp.value = "3"; let titForm = document.getElementById('titulo-form'); if(titForm) titForm.innerText = "Adicionar ao Elenco"; let cardForm = document.getElementById('card-formulario'); if(cardForm) cardForm.classList.remove("editando"); let btnAd = document.getElementById('btn-adicionar'); if(btnAd) btnAd.innerText = "Incluir Jogador"; let btnCanc = document.getElementById('btn-cancelar-edicao'); if(btnCanc) btnCanc.style.display = "none"; }

// Datas no horário do aparelho (o toISOString puro usa o horário de Londres e, depois das 21h, já "vira" o dia/mês).
function dataLocalDe(data) { if (typeof data === 'string' && data.length <= 10) return data; let d = data ? new Date(data) : new Date(); if (isNaN(d.getTime())) return String(data).substring(0, 10); return (new Date(d.getTime() - d.getTimezoneOffset() * 60000)).toISOString().substring(0, 10); }
function hojeLocal() { return dataLocalDe(); }
function mesLocal() { return hojeLocal().substring(0, 7); }

// Lançamentos do caixa com papel especial: mensalidade de quem foi excluído do elenco e diária de convidado.
function ehHistoricoMensalidade(c) { return c.categoria === 'mensalidade' || (c.desc || '').startsWith('Mensalidade (histórico)'); }
function ehDiariaConvidado(c) { return c.categoria === 'diaria' || (c.desc || '').startsWith('Diária de convidado'); }

// Diária do convidado no baba atual (feita hoje ou ontem, para o baba que passa da meia-noite).
// Valor combinado com o jogador (desconto ou preço diferente); em branco, vale o padrão do baba.
function valorCombinado(j) { let v = j && j.valor_combinado; return (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v); }
function valorMensalidadeDe(j) { let c = valorCombinado(j); if (c !== null) return c; let el = document.getElementById('valor-mensalista'); return el ? (parseFloat(el.value) || 0) : 0; }
function valorDiariaDe(j) { let c = valorCombinado(j); if (c !== null) return c; let el = document.getElementById('valor-convidado'); return el ? (parseFloat(el.value) || 0) : 0; }
function diariaDoConvidado(jogador) {
    let ontem = dataLocalDe(Date.now() - 24 * 60 * 60 * 1000);
    return (window.despesasMensaisGlobais || []).find(c => ehDiariaConvidado(c) && c.jogador_id === jogador.id && (c.data || '') >= ontem) || null;
}

// Altera o caixa a partir da versão mais recente do banco, para não apagar o que outro aparelho lançou.
async function alterarCaixaNaNuvem(alterar) {
    const { data: prof, error: errLer } = await db.from('profiles').select('despesas_mensais_json').eq('id', currentUser.id).single();
    if (errLer || !prof) return errLer || new Error('Perfil não encontrado');
    let lista = safeParse(prof.despesas_mensais_json) || []; alterar(lista);
    const { error } = await db.from('profiles').update({ despesas_mensais_json: lista }).eq('id', currentUser.id);
    if (!error) window.despesasMensaisGlobais = lista;
    return error;
}

function arquivarHistoricoMensalidade(jogador) {
    if (!jogador || !jogador.pagamentos_json) return [];
    let elMens = document.getElementById('valor-mensalista'); let valorAtual = elMens ? (parseFloat(elMens.value) || 70) : 70;
    let entradas = [];
    for (let mesKeyHist in jogador.pagamentos_json) {
        let v = jogador.pagamentos_json[mesKeyHist]; if (!v) continue;
        let valorHistorico = typeof v === 'number' ? v : valorAtual;
        entradas.push({ id: Date.now() + entradas.length, desc: `Mensalidade (histórico) - ${jogador.nome}`, valor: valorHistorico, tipo: 'diario', operacao: 'entrada', data: mesKeyHist, categoria: 'mensalidade', jogador_nome: jogador.nome });
    }
    return entradas;
}

async function adicionarJogador() {
    if (!currentUser) return; const nomeInput = document.getElementById('nome'); const tipoInp = document.getElementById('tipo'); const posicaoInp = document.getElementById('posicao'); const nivelInp = document.getElementById('nivel'); if(!nomeInput || !tipoInp || !posicaoInp || !nivelInp) return;
    const tipo = tipoInp.value; const posicao = posicaoInp.value; const nivel = parseInt(nivelInp.value); const nome = nomeInput.value.trim().replace(/\s+/g, ' '); if (nome === "") return alert("Preencha o nome.");
    const nomeExiste = jogadores.some(j => { let nomeCadastrado = (j.nome || "").trim().toLowerCase(); return nomeCadastrado === nome.toLowerCase() && j.id !== jogadorEdicaoId; });
    if (nomeExiste) return await customAlert("Aviso", "Já existe um jogador cadastrado com este nome!", "OK", "var(--warning)");
    const btn = document.getElementById('btn-adicionar'); if(btn) { btn.innerText = "Processando..."; btn.disabled = true; }
    if (jogadorEdicaoId) {
        let jIndex = jogadores.findIndex(j => j.id === jogadorEdicaoId); let jogadorAntes = jIndex !== -1 ? jogadores[jIndex] : null;
        let precisaArquivar = jogadorAntes && jogadorAntes.tipo === 'Mensalista' && tipo !== 'Mensalista';
        let entradasArquivo = precisaArquivar ? arquivarHistoricoMensalidade(jogadorAntes) : [];
        let payloadUpdate = { nome, tipo, posicao, nivel }; if (entradasArquivo.length > 0) payloadUpdate.pagamentos_json = {};

        const { error } = await db.from('jogadores').update(payloadUpdate).eq('id', jogadorEdicaoId);
        if (!error) {
            if (entradasArquivo.length > 0 && currentUser) { const errArq = await alterarCaixaNaNuvem(lista => lista.push(...entradasArquivo)); if (errArq) console.error("Falha ao arquivar histórico financeiro:", errArq); }
            if (jIndex !== -1) { jogadores[jIndex].nome = nome; jogadores[jIndex].tipo = tipo; jogadores[jIndex].posicao = posicao; jogadores[jIndex].nivel = nivel; if (entradasArquivo.length > 0) jogadores[jIndex].pagamentos_json = {}; }
            cancelarEdicao(); atualizarListas(); atualizarFinanceiro();
        } else alert("Erro: " + error.message);
    } else { const { data, error } = await db.from('jogadores').insert([{ nome, tipo, posicao, nivel, pagamentos_json: {}, user_id: currentUser.id }]).select(); if (!error) { nomeInput.value = ""; nomeInput.focus(); jogadores.push({ ...data[0], presente: false, ordemChegada: 0, pagou: false }); atualizarListas(); } else alert("Erro: " + error.message); }
    if(btn) { btn.innerText = "Incluir Jogador"; btn.disabled = false; }
}

async function removerJogador(idNuvem, indexArray) {
    let jogador = jogadores[indexArray];
    let conf = await customConfirm("Excluir Jogador", `Tem certeza que deseja remover <strong>${escapeHTML(jogador.nome)}</strong> do elenco permanentemente?`, "Sim, remover", "Cancelar", "var(--danger)");
    if (!conf) return;

    // Antes de excluir, guarda no caixa o que essa pessoa já pagou, para o dinheiro não sumir do relatório.
    let entradasArquivo = [];
    if (jogador.tipo === 'Mensalista') { entradasArquivo = arquivarHistoricoMensalidade(jogador); }
    else if (jogador.tipo === 'Convidado' && jogador.pagou && !diariaDoConvidado(jogador)) {
        // Só para diária marcada antes de ela ir direto para o caixa (quando já está no caixa, continua lá).
        let valorDiaria = valorDiariaDe(jogador);
        if (valorDiaria > 0) { entradasArquivo.push({ id: Date.now(), desc: `Diária de convidado - ${jogador.nome}`, valor: valorDiaria, tipo: 'diario', operacao: 'entrada', data: hojeLocal(), categoria: 'diaria', jogador_id: jogador.id }); }
    }
    if (entradasArquivo.length > 0 && currentUser) {
        const errArq = await alterarCaixaNaNuvem(lista => lista.push(...entradasArquivo));
        if (errArq) return alert("Não foi possível preservar o histórico financeiro antes de remover. O jogador NÃO foi excluído — tente novamente.");
    }

    const { error } = await db.from('jogadores').delete().eq('id', idNuvem);
    if (!error) { jogadores.splice(indexArray, 1); salvarEstadoLocal(); atualizarListas(); atualizarFinanceiro(); } else alert("Erro ao remover: " + error.message);
}
function salvarEstadoLocal() { let estado = {}; jogadores.forEach(j => { if (j.presente || j.pagou) estado[j.id] = { presente: j.presente, ordemChegada: j.ordemChegada, pagou: j.pagou }; }); localStorage.setItem('baba_presencas_temp', JSON.stringify(estado)); }

async function marcarPresenca(indexArray) { if (typeof estaBloqueado === 'function' && estaBloqueado(jogadores[indexArray]) && !(await confirmarLiberacaoBloqueado(jogadores[indexArray]))) return; if (jogadores[indexArray].tipo === 'Convidado' && !jogadores[indexArray].pagou) return await customAlert("Pagamento Pendente", "O convidado precisa efetuar o pagamento da diária antes de entrar na lista de sorteio.", "Entendi", "var(--warning)"); jogadores[indexArray].presente = true; jogadores[indexArray].ordemChegada = Date.now(); salvarEstadoLocal(); atualizarListas(); }
async function marcarTodosPresentes() { let convidadosPendentes = 0; let countAdicionados = 0; let agora = Date.now(); let bloqueadosFora = []; jogadores.forEach((j) => { if (!j.presente && !j.afastado && typeof estaBloqueado === 'function' && estaBloqueado(j)) { bloqueadosFora.push(j.nome); return; } if (!j.presente && !j.afastado) { if (j.tipo === 'Convidado' && !j.pagou) convidadosPendentes++; else { j.presente = true; j.ordemChegada = agora++; countAdicionados++; } } }); if (countAdicionados > 0) { salvarEstadoLocal(); atualizarListas(); } if (bloqueadosFora.length) await customAlert("🔒 Bloqueados", `Ficaram de fora por cobrança pendente: <strong>${escapeHTML(bloqueadosFora.join(', '))}</strong>.<br><br>Para deixar jogar, toque no nome na lista de chegada e libere.`, "Entendi", "var(--warning)"); if (convidadosPendentes > 0) await customAlert("Aviso", `<strong>${convidadosPendentes} convidado(s)</strong> não adicionados pois precisam pagar a diária primeiro.`, "Entendi", "var(--warning)"); else if (countAdicionados === 0) await customAlert("Elenco Completo", "Todos os jogadores do elenco já estão prontos pro jogo!", "OK", "var(--primary)"); }
// Retirar da lista não desfaz o pagamento: a diária de quem foi embora mais cedo continua no caixa.
function desmarcarPresenca(indexArray) { jogadores[indexArray].presente = false; jogadores[indexArray].ordemChegada = 0; salvarEstadoLocal(); atualizarListas(); atualizarFinanceiro(); }
async function alternarMensalidade(idNuvem, indexArray, mesEscolhido) {
    const j = jogadores[indexArray]; const mesKey = mesEscolhido || mesLocal();
    if (!j.pagamentos_json) j.pagamentos_json = {}; let valorAntes = j.pagamentos_json[mesKey];
    if (j.pagamentos_json[mesKey]) { delete j.pagamentos_json[mesKey]; }
    else { let valorPagoAgora = valorMensalidadeDe(j); j.pagamentos_json[mesKey] = valorPagoAgora || true; }
    if (!j.pagamentos_datas_json || typeof j.pagamentos_datas_json !== 'object') j.pagamentos_datas_json = {};
    if (j.pagamentos_json[mesKey]) j.pagamentos_datas_json[mesKey] = hojeLocal(); else delete j.pagamentos_datas_json[mesKey];
    atualizarListas(); atualizarFinanceiro();
    let erro = null; try { ({ error: erro } = await db.from('jogadores').update({ pagamentos_json: j.pagamentos_json, pagamentos_datas_json: j.pagamentos_datas_json }).eq('id', idNuvem));
        if (erro && /pagamentos_datas_json/.test(erro.message || '')) ({ error: erro } = await db.from('jogadores').update({ pagamentos_json: j.pagamentos_json }).eq('id', idNuvem)); } catch(e) { erro = e; }
    if (erro) {
        // Desfaz na tela para não mostrar "Pago" (ou "Pendente") que o servidor não recebeu.
        if (valorAntes === undefined) delete j.pagamentos_json[mesKey]; else j.pagamentos_json[mesKey] = valorAntes;
        atualizarListas(); atualizarFinanceiro();
        alert(`Não foi possível salvar a mensalidade de ${j.nome}. Verifique a internet e tente de novo.`);
    }
}
// Diária do convidado vai direto para o caixa (banco) ao marcar "Pago" e sai dele ao desmarcar.
async function alternarPagamentoDiaria(indexArray) {
    const j = jogadores[indexArray]; if (!j || window.alterandoDiaria) return;
    let vaiPagar = !j.pagou;
    if (j.tipo === 'Convidado' && currentUser) {
        window.alterandoDiaria = true;
        try {
            let valorDiaria = valorDiariaDe(j);
            let ontem = dataLocalDe(Date.now() - 24 * 60 * 60 * 1000); let ehDoConvidado = (c) => ehDiariaConvidado(c) && c.jogador_id === j.id && (c.data || '') >= ontem;
            let erro = await alterarCaixaNaNuvem(lista => {
                for (let i = lista.length - 1; i >= 0; i--) if (ehDoConvidado(lista[i])) lista.splice(i, 1);
                if (vaiPagar && valorDiaria > 0) lista.push({ id: Date.now(), desc: `Diária de convidado - ${j.nome}`, valor: valorDiaria, tipo: 'diario', operacao: 'entrada', data: hojeLocal(), categoria: 'diaria', jogador_id: j.id, jogador_nome: j.nome, responsavel_id: j.responsavel_id || null });
            });
            if (erro) return alert("Não foi possível salvar a diária no caixa. Verifique a internet e tente de novo.");
        } finally { window.alterandoDiaria = false; }
    }
    j.pagou = vaiPagar;
    if (j.tipo === 'Convidado' && !j.pagou && j.presente) { j.presente = false; j.ordemChegada = 0; }
    salvarEstadoLocal(); atualizarListas(); atualizarFinanceiro();
}
async function zerarPresencas() { let conf = await customConfirm("Iniciar Nova Rodada", "Deseja preparar o aplicativo para um <strong>NOVO BABA</strong>?<br><br>Isso vai retirar todos da quadra e zerar as diárias.<br>(A Súmula atual continuará salva até você sortear).", "Sim, Iniciar Novo Baba", "Cancelar", "var(--primary)"); if(conf) { jogadores.forEach(j => { j.presente = false; j.ordemChegada = 0; j.pagou = (j.tipo === 'Convidado' && !!diariaDoConvidado(j)); }); salvarEstadoLocal(); atualizarListas(); atualizarFinanceiro(); let res = document.getElementById('resultado'); if(res) res.innerHTML = ""; } }
function filtrarElencoAdmin() { let inp = document.getElementById('busca-jogador-elenco'); if(!inp) return; let termo = inp.value.toLowerCase(); document.querySelectorAll('#lista-elenco-admin .linha-jogador').forEach(linha => { linha.style.display = linha.getAttribute('data-nome').toLowerCase().includes(termo) ? 'grid' : 'none'; }); }
function filtrarSorteioAusentes() { let inp = document.getElementById('busca-jogador-sorteio'); if(!inp) return; let termo = inp.value.toLowerCase(); document.querySelectorAll('#lista-aguardando .linha-jogador').forEach(linha => { linha.style.display = linha.getAttribute('data-nome').toLowerCase().includes(termo) ? 'grid' : 'none'; }); }
async function exportarElencoPorPosicao() { if (!jogadores || jogadores.length === 0) return await customAlert("Aviso", "Não há jogadores cadastrados no elenco.", "OK", "var(--warning)"); let grupos = { "Goleiro": [], "Zagueiro": [], "Lateral": [], "Meia": [], "Atacante": [], "Linha": [] }; jogadores.filter(j => !j.afastado).forEach(j => { let pos = j.posicao || "Linha"; if (!grupos[pos]) grupos[pos] = []; grupos[pos].push(j.nome); }); let nomeBaba = currentProfile && currentProfile.nome_baba ? currentProfile.nome_baba : "Pega o Baba"; let texto = `📋 *Resumo do Elenco - ${nomeBaba}*\n`; texto += `👥 Total de Jogadores: ${jogadores.filter(j => !j.afastado).length}\n\n`; const icones = { "Goleiro": "🧤", "Zagueiro": "🛡️", "Lateral": "🏃", "Meia": "🧠", "Atacante": "🎯", "Linha": "⚽" }; for (let pos in grupos) { if (grupos[pos].length > 0) { grupos[pos].sort((a, b) => a.localeCompare(b)); texto += `${icones[pos] || "⚽"} *${pos}s (${grupos[pos].length})*:\n`; grupos[pos].forEach(nome => { texto += `• ${nome}\n`; }); texto += `\n`; } } texto += `🔗 Gerado pelo app Pega o Baba`; let textoEncoded = encodeURIComponent(texto); let querCompartilhar = await customConfirm("📊 Elenco Exportado", "O resumo foi gerado com sucesso!<br><br>Escolha como deseja exportar:", "📱 WhatsApp", "📋 Copiar Texto", "var(--supabase)"); if (querCompartilhar) { window.open(`https://api.whatsapp.com/send?text=${textoEncoded}`, '_blank'); } else { try { await navigator.clipboard.writeText(texto); customAlert("Copiado!", "O resumo do elenco foi copiado para a área de transferência.", "OK", "var(--primary)"); } catch(err) { alert("Não foi possível copiar automaticamente para o seu dispositivo."); } } }

function atualizarListas() {
    const listaElenco = document.getElementById('lista-elenco-admin'); const listaAguardando = document.getElementById('lista-aguardando'); const listaPresentes = document.getElementById('lista-presentes');
    let htmlElenco = ""; let htmlAguardando = ""; let htmlPresentes = ""; let presentes = []; const mesKey = mesLocal();
    let todosOrdenados = [...jogadores].sort((a, b) => (!!a.afastado - !!b.afastado) || (a.nome || "").localeCompare(b.nome || ""));
    let htmlAfastados = ""; let qtdAfastados = 0;
    todosOrdenados.forEach((j) => {
        if (j.afastado) { qtdAfastados++; htmlAfastados += `<div class="linha-jogador grid-elenco linha-afastado" data-nome="${escapeHTML(j.nome || '')}"><div class="col-nome"><button type="button" class="btn-nome-jog" onclick="abrirFichaJogador('${j.id}')">${escapeHTML(j.nome || 'Sem Nome')}</button> <span class="selo-jog saiu">Afastado</span></div></div>`; return; }
        let indexArray = jogadores.findIndex(jog => jog.id === j.id); let isPago = j.tipo === 'Mensalista' ? !!(j.pagamentos_json && j.pagamentos_json[mesKey]) : j.pagou;
        let colorStyle = isPago ? 'color: inherit;' : 'color: var(--danger); font-weight: 700;'; let clickAction = j.tipo === 'Mensalista' ? `onclick="alternarMensalidade('${j.id}', ${indexArray})"` : `onclick="alternarPagamentoDiaria(${indexArray})"`;
        let publicDisabled = window.isModoPublico ? "" : clickAction; let cursorStyle = window.isModoPublico ? "" : "cursor: pointer;"; let tagConvidado = (j.tipo === 'Convidado' ? '<span class="badge badge-convidado">C</span>' : '') + ((typeof estaBloqueado === 'function' && estaBloqueado(j)) ? '<span title="Bloqueado: cobrança pendente">🔒</span>' : '');
        let posAbbr = posMap[j.posicao] || j.posicao; let tagPosicao = (j.posicao !== 'Goleiro' && j.posicao !== 'Linha') ? `<span class="badge badge-posicao" style="display: inline-block; min-width: 28px; text-align: center;">${posAbbr}</span>` : ''; let nomeSeguro = escapeHTML(j.nome || "Sem Nome");
        if(listaElenco) { let btnEdicao = `<button class="btn-small btn-acao-outline" onclick="prepararEdicao(${indexArray})">✏️</button>`; let btnExcluir = `<button class="btn-small btn-acao-outline" style="color:var(--danger); border-color:var(--danger);" onclick="removerJogador('${j.id}', ${indexArray})">X</button>`; btnEdicao = `<button class="btn-small btn-acao-outline" title="Código pessoal" onclick="mostrarCodigoJogador('${j.id}')">🔑</button> ` + btnEdicao; let btnMensal = j.tipo === 'Mensalista' ? (isPago ? `<button class="btn-small btn-pagou" onclick="alternarMensalidade('${j.id}', ${indexArray})">Pago</button>` : `<button class="btn-small btn-devendo" onclick="alternarMensalidade('${j.id}', ${indexArray})">Pendente</button>`) : `<span>Diária local</span>`; htmlElenco += `<div class="linha-jogador grid-elenco" data-nome="${nomeSeguro}"><div class="col-nome"><button type="button" class="btn-nome-jog" onclick="abrirFichaJogador('${j.id}')" title="Abrir a página do jogador">${tagConvidado}<span>${nomeSeguro}</span>${tagPosicao}<span class="seta-ficha">›</span></button></div><div class="col-status">${btnMensal}</div><div class="col-acoes"></div></div>`; }
        if(j.presente) presentes.push({ ...j, indexArray: indexArray, nomeView: nomeSeguro });
        else if(listaAguardando) { let btnAcoesAguardando = ''; if (j.tipo === 'Convidado') btnAcoesAguardando += isPago ? `<button class="btn-small btn-pagou" onclick="alternarPagamentoDiaria(${indexArray})">Pago</button>` : `<button class="btn-small btn-devendo" onclick="alternarPagamentoDiaria(${indexArray})">Pendente</button>`; htmlAguardando += `<div class="linha-jogador grid-aguardando" data-nome="${nomeSeguro}"><div class="col-nome" style="justify-content: space-between; width: 100%;"><div style="display:flex; align-items:center; gap:5px; overflow:hidden; flex: 1; min-width: 0; ${colorStyle} ${cursorStyle}" ${window.isModoPublico ? '' : `onclick="abrirFichaJogador('${j.id}')"`} title="${isPago ? 'Pago' : 'Pagamento pendente'} · toque para abrir a página do jogador">${tagConvidado} <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:block;">${nomeSeguro}</span></div>${tagPosicao ? `<div style="flex-shrink:0; margin-left: 5px;">${tagPosicao}</div>` : ''}</div><div class="col-status">${btnAcoesAguardando}</div><div class="col-acoes"><button class="btn-small btn-presente" onclick="marcarPresenca(${indexArray})">Chegou</button></div></div>`; }
    });
    presentes.sort((a, b) => { if (a.tipo === 'Mensalista' && b.tipo !== 'Mensalista') return -1; if (a.tipo !== 'Mensalista' && b.tipo === 'Mensalista') return 1; return a.ordemChegada - b.ordemChegada; });
    presentes.forEach((j, pos) => { let tagConvidado = j.tipo === 'Convidado' ? '<span class="badge badge-convidado">C</span>' : ''; let isPago = j.tipo === 'Mensalista' ? !!(j.pagamentos_json && j.pagamentos_json[mesKey]) : j.pagou; let colorStyle = isPago ? 'color: inherit;' : 'color: var(--danger); font-weight: 700;'; let clickAction = j.tipo === 'Mensalista' ? `onclick="alternarMensalidade('${j.id}', ${j.indexArray})"` : `onclick="alternarPagamentoDiaria(${j.indexArray})"`; let publicDisabled = window.isModoPublico ? "" : clickAction; let cursorStyle = window.isModoPublico ? "" : "cursor: pointer;"; let posAbbr = posMap[j.posicao] || j.posicao; let tagPosicao = (j.posicao !== 'Goleiro' && j.posicao !== 'Linha') ? `<span class="badge badge-posicao" style="display: inline-block; min-width: 28px; text-align: center;">${posAbbr}</span>` : ''; htmlPresentes += `<div class="linha-jogador grid-prontos"><div class="col-nome" style="justify-content: space-between; width: 100%;"><div style="display:flex; align-items:center; gap:5px; overflow:hidden; flex: 1; min-width: 0; ${colorStyle} ${cursorStyle}" ${window.isModoPublico ? '' : `onclick="abrirFichaJogador('${j.id}')"`} title="${isPago ? 'Pago' : 'Pagamento pendente'} · toque para abrir a página do jogador"><span class="badge" style="background: var(--accent-dark); color:white; flex-shrink:0;">${pos + 1}º</span> ${tagConvidado} <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:block;">${j.nomeView}</span></div>${tagPosicao ? `<div style="flex-shrink:0; margin-left: 5px;">${tagPosicao}</div>` : ''}</div><div class="col-acoes"><button class="btn-small btn-acao-outline hidden-public" style="color:var(--danger); border-color:var(--danger);" onclick="desmarcarPresenca(${j.indexArray})">Retirar</button></div></div>`; });
    if (qtdAfastados) htmlElenco += `<details class="elenco-afastados"><summary>⏸️ Afastados · ${qtdAfastados}</summary>${htmlAfastados}</details>`;
    if(listaElenco) listaElenco.innerHTML = htmlElenco; if(listaAguardando) listaAguardando.innerHTML = htmlAguardando; if(listaPresentes) listaPresentes.innerHTML = htmlPresentes; if (typeof atualizarResumosSorteio === 'function') atualizarResumosSorteio();
    let elTotalPres = document.getElementById('total-presentes'); if(elTotalPres) elTotalPres.innerText = presentes.length; let elTotalElenco = document.getElementById('total-elenco'); if(elTotalElenco) elTotalElenco.innerText = jogadores.length - qtdAfastados;
    let btnZerar = document.getElementById('btn-zerar'); if(btnZerar) btnZerar.style.display = "block"; filtrarElencoAdmin(); filtrarSorteioAusentes();
}

function embaralhar(array) { for (let i = array.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [array[i], array[j]] = [array[j], array[i]]; } return array; }

// Ajuste fino depois da distribuição: troca jogadores entre times enquanto isso diminuir a diferença de força.
// Só troca goleiro com goleiro e, com "equilibrar posições", jogador da mesma posição; nunca deixa mais desigual a divisão de
// Fora de Série (nota 6) e de craques (nota 5+). Critério: menor diferença entre o time mais forte e o mais fraco, depois a menor dispersão.// Time incompleto (vai receber coringa) entra na conta com cada vaga valendo a nota média dos jogadores de linha do sorteio.
// `fixo` (opcional) marca quem não pode mudar de time (ex.: convidados já colocados no último time).
function refinarEquilibrioTimes(times, equilibrarPosicoes, fixo) {
    const nota = (j) => Number(j.nivel) || 3;
    let linha = times.flat().filter(j => j.posicao !== 'Goleiro'); let mediaLinha = linha.length > 0 ? linha.reduce((acc, j) => acc + nota(j), 0) / linha.length : 3;
    let tamanhoMax = Math.max(...times.map(t => t.length));
    const soma = (t) => t.reduce((acc, j) => acc + nota(j), 0) + (tamanhoMax - t.length) * mediaLinha;
    const posicoesConhecidas = ["Goleiro", "Zagueiro", "Lateral", "Meia", "Atacante"];
    const grupoTroca = (j) => j.posicao === 'Goleiro' ? 'Goleiro' : (equilibrarPosicoes ? (posicoesConhecidas.includes(j.posicao) ? j.posicao : 'Linha') : 'Linha');
    const amplitude = (valores) => Math.max(...valores) - Math.min(...valores);
    const avaliar = (somas) => { let media = somas.reduce((a, b) => a + b, 0) / somas.length; return [Math.round(amplitude(somas) * 1000) / 1000, somas.reduce((acc, s) => acc + (s - media) ** 2, 0)]; };
    const melhor = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1] - 1e-9);
    const contar = (t, regra) => t.filter(regra).length; const ehFora = (j) => nota(j) >= 6; const ehCraque = (j) => nota(j) >= 5;

    let indices = []; times.forEach((t, i) => { if (t.length > 0) indices.push(i); });
    if (indices.length >= 2) {
        for (let rodada = 0; rodada < 200; rodada++) {
            let somas = indices.map(i => soma(times[i])); let atual = avaliar(somas);
            if (atual[0] === 0) break;
            let ampFora = amplitude(indices.map(i => contar(times[i], ehFora))); let ampCraque = amplitude(indices.map(i => contar(times[i], ehCraque)));
            let melhores = []; let melhorAval = atual;
            for (let a = 0; a < indices.length; a++) for (let b = a + 1; b < indices.length; b++) {
                let tA = times[indices[a]]; let tB = times[indices[b]];
                tA.forEach((x, ix) => tB.forEach((y, iy) => {
                    let delta = nota(x) - nota(y); if (delta === 0 || grupoTroca(x) !== grupoTroca(y) || (fixo && (fixo(x) || fixo(y)))) return;
                    let novasSomas = [...somas]; novasSomas[a] -= delta; novasSomas[b] += delta; let aval = avaliar(novasSomas);
                    if (!melhor(aval, melhorAval) && !(melhores.length > 0 && aval[0] === melhorAval[0] && Math.abs(aval[1] - melhorAval[1]) < 1e-9)) return;
                    // Confere se a troca não concentra Fora de Série ou craques num time.
                    let contagemApos = (regra) => indices.map((i, k) => contar(times[i], regra) - (k === a ? (regra(x) ? 1 : 0) - (regra(y) ? 1 : 0) : 0) + (k === b ? (regra(x) ? 1 : 0) - (regra(y) ? 1 : 0) : 0));
                    if (amplitude(contagemApos(ehFora)) > ampFora || amplitude(contagemApos(ehCraque)) > ampCraque) return;
                    if (melhor(aval, melhorAval)) { melhorAval = aval; melhores = []; }
                    melhores.push([a, ix, b, iy]);
                }));
            }
            if (melhores.length === 0) break;
            // Entre trocas igualmente boas, sorteia uma (o sorteio continua variando de uma rodada para outra).
            let [a, ix, b, iy] = melhores[Math.floor(Math.random() * melhores.length)]; let tA = times[indices[a]]; let tB = times[indices[b]];
            [tA[ix], tB[iy]] = [tB[iy], tA[ix]];
        }
    }
}

// Opção "Convidados no último time": os convidados vão para o(s) time(s) que entram por último na fila (os do fim da lista),
// trocando de lugar com mensalistas desses times. Prefere trocar pela mesma posição e nota mais parecida, para mexer pouco no equilíbrio.
// Devolve true se moveu alguém.
function levarConvidadosParaUltimosTimes(times, equilibrarPosicoes) {
    const ehConvidado = (j) => j.tipo === 'Convidado'; const nota = (j) => Number(j.nivel) || 3;
    const posicoesConhecidas = ["Goleiro", "Zagueiro", "Lateral", "Meia", "Atacante"];
    const grupo = (j) => j.posicao === 'Goleiro' ? 'Goleiro' : (equilibrarPosicoes ? (posicoesConhecidas.includes(j.posicao) ? j.posicao : 'Linha') : 'Linha');
    let totalConvidados = times.flat().filter(ehConvidado).length; if (totalConvidados === 0) return false;
    let destino = []; let vagas = 0;
    for (let i = times.length - 1; i >= 0 && vagas < totalConvidados; i--) { if (times[i].length === 0) continue; destino.push(i); vagas += times[i].length; }
    let moveu = false;
    times.forEach((t, i) => {
        if (destino.includes(i)) return;
        t.filter(ehConvidado).forEach(conv => {
            let opcoes = []; destino.forEach(d => times[d].forEach((m, im) => { if (!ehConvidado(m)) opcoes.push({ d, im, m }); }));
            if (opcoes.length === 0) return;
            // Goleiro só troca com goleiro; entre os demais, prefere a mesma posição.
            let mesmoGrupo = opcoes.filter(o => grupo(o.m) === grupo(conv));
            if (conv.posicao === 'Goleiro' || opcoes.every(o => o.m.posicao === 'Goleiro')) { if (mesmoGrupo.length === 0) return; opcoes = mesmoGrupo; }
            else { let semGoleiro = opcoes.filter(o => o.m.posicao !== 'Goleiro'); opcoes = mesmoGrupo.length > 0 ? mesmoGrupo : semGoleiro; }
            if (opcoes.length === 0) return;
            opcoes.sort((a, b) => Math.abs(nota(a.m) - nota(conv)) - Math.abs(nota(b.m) - nota(conv)));
            let { d, im, m } = opcoes[0]; let ic = t.indexOf(conv);
            t[ic] = m; times[d][im] = conv; moveu = true;
        });
    });
    return moveu;
}

// ---- BAVI: o organizador escolhe o time de cada jogador presente (não há sorteio) ----
function abrirMontagemBavi(presentes) {
    window.baviPresentes = presentes; window.baviEscolha = window.baviEscolha || {};
    // Rodada de BAVI em andamento (ex.: chegou mais gente): começa com os times como estão.
    let emAndamento = window.modoCompeticaoAtual === 'bavi' && !window.partidaSalva && window.timesSorteadosObjs.length === 2;
    window.baviBanco = window.baviBanco || {};
    if (emAndamento) window.timesSorteadosObjs.forEach(t => t.jogadores.forEach(j => { if (window.baviEscolha[j.id] === undefined) { window.baviEscolha[j.id] = t.id; if (j.emCampo === false) window.baviBanco[j.id] = true; } }));
    if (!window.baviNomes) window.baviNomes = emAndamento ? window.timesSorteadosObjs.map(t => t.nome) : ['Bahia', 'Vitória'];
    let btnP = document.getElementById('btn-ir-placares'); if (btnP) btnP.style.display = 'none';
    renderizarMontagemBavi();
}
function renderizarMontagemBavi() {
    let res = document.getElementById('resultado'); if (!res) return;
    let presentes = window.baviPresentes || []; let escolha = window.baviEscolha || {}; let nomes = window.baviNomes; let banco = window.baviBanco || {};
    const cores = [getCorHex('Azul'), getCorHex('Vermelho')];
    let resumo = [0, 1].map(t => { let lista = presentes.filter(j => escolha[j.id] === t); let porPos = {}; lista.forEach(j => { let p = posMap[j.posicao] || j.posicao; porPos[p] = (porPos[p] || 0) + 1; }); return `<div style="flex:1; min-width:0; border-top:4px solid ${cores[t]}; background:var(--light); border-radius:8px; padding:8px; text-align:center;"><div style="font-weight:800; color:${cores[t]}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHTML(nomes[t])}</div><div style="font-size:13px; font-weight:700;">${lista.length} jogador${lista.length === 1 ? '' : 'es'}</div><div style="font-size:11px; font-weight:700; color:${lista.filter(j => !banco[j.id]).length === getTamanhoIdealTime() ? 'var(--supabase)' : 'var(--danger)'};">${lista.filter(j => !banco[j.id]).length}/${getTamanhoIdealTime()} em campo · ${lista.filter(j => banco[j.id]).length} no banco</div><div style="font-size:11px; color:var(--text-muted);">⭐ Força ${lista.reduce((a, j) => a + (Number(j.nivel) || 3), 0)}${Object.keys(porPos).length ? ' · ' + Object.entries(porPos).map(([p, q]) => q + ' ' + p).join(', ') : ''}</div></div>`; }).join('');
    let semTime = presentes.filter(j => escolha[j.id] === undefined).length;
    let linhas = presentes.map(j => {
        let idJs = escapeJS(String(j.id)); let posAbbr = posMap[j.posicao] || j.posicao;
        let btn = (t) => { let ativo = escolha[j.id] === t; return `<button onclick="escolherTimeBavi('${idJs}', ${t})" style="width:auto; flex:1; margin:0; padding:8px 6px; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; background:${ativo ? cores[t] : 'var(--white)'}; color:${ativo ? 'white' : cores[t]}; border:1px solid ${cores[t]};">${ativo ? '✓ ' : ''}${escapeHTML(nomes[t])}</button>`; };
        let campo = escolha[j.id] === undefined ? '' : `<button onclick="alternarCampoBavi('${idJs}')" style="width:auto; flex-shrink:0; margin:0; padding:8px 6px; font-size:11px; background:var(--white); color:${banco[j.id] ? 'var(--text-muted)' : 'var(--supabase)'}; border:1px solid ${banco[j.id] ? 'var(--border)' : 'var(--supabase)'};">${banco[j.id] ? '🪑 Banco' : '🟢 Campo'}</button>`;
        return `<div style="display:flex; align-items:center; gap:6px; padding:6px 0; border-bottom:1px dashed var(--border);"><div style="flex:1 1 35%; min-width:0; font-size:14px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(j.nome)} ${j.tipo === 'Convidado' ? '<span class="badge badge-convidado">C</span>' : ''} <span class="badge badge-posicao" style="font-size:9px;">${escapeHTML(posAbbr)}</span></div><div style="display:flex; gap:6px; flex:1 1 65%; min-width:0;">${btn(0)}${btn(1)}${campo}</div></div>`;
    }).join('');
    res.innerHTML = `<div class="card" style="text-align:left;"><h2 style="margin-bottom:6px;">⚔️ Montar os times do BAVI</h2><p style="font-size:13px; color:var(--text-muted); margin:0 0 12px;">Toque no time de cada jogador e diga quem começa em campo (🟢) e quem fica no banco (🪑). Na súmula, as trocas são feitas com "Sai" / "Entra".</p>
        <div style="display:flex; gap:8px; margin-bottom:10px;"><input type="text" value="${escapeHTML(nomes[0])}" oninput="window.baviNomes[0] = this.value" onchange="renderizarMontagemBavi()" placeholder="Nome do time 1" style="margin:0; font-weight:700; color:${cores[0]};"><input type="text" value="${escapeHTML(nomes[1])}" oninput="window.baviNomes[1] = this.value" onchange="renderizarMontagemBavi()" placeholder="Nome do time 2" style="margin:0; font-weight:700; color:${cores[1]};"></div>
        <div style="display:flex; gap:8px; margin-bottom:12px;">${resumo}</div>
        ${linhas}
        ${semTime > 0 ? `<p style="font-size:12px; color:var(--warning); font-weight:700; margin:10px 0 0;">${semTime} jogador${semTime === 1 ? '' : 'es'} sem time: ${semTime === 1 ? 'fica' : 'ficam'} fora do BAVI (lista de reservas inativos).</p>` : ''}
        <button onclick="confirmarTimesBavi()" style="margin-top:14px; background:var(--supabase);">✅ Confirmar times do BAVI</button></div>`;
}
function escolherTimeBavi(idJogador, time) {
    let atual = window.baviEscolha[idJogador]; let id = (window.baviPresentes || []).find(j => String(j.id) === String(idJogador)); if (!id) return;
    if (atual === time) { delete window.baviEscolha[id.id]; delete window.baviBanco[id.id]; }
    else {
        window.baviEscolha[id.id] = time;
        // Começa em campo até completar o time; depois disso, entra no banco.
        let emCampo = (window.baviPresentes || []).filter(j => j.id !== id.id && window.baviEscolha[j.id] === time && !window.baviBanco[j.id]).length;
        if (emCampo >= getTamanhoIdealTime()) window.baviBanco[id.id] = true; else delete window.baviBanco[id.id];
    }
    renderizarMontagemBavi();
}
function alternarCampoBavi(idJogador) {
    let j = (window.baviPresentes || []).find(x => String(x.id) === String(idJogador)); if (!j) return;
    if (window.baviBanco[j.id]) delete window.baviBanco[j.id]; else window.baviBanco[j.id] = true;
    renderizarMontagemBavi();
}
async function confirmarTimesBavi() {
    let presentes = window.baviPresentes || []; let escolha = window.baviEscolha || {};
    let nomes = window.baviNomes.map((n, i) => (n || '').trim() || ['Time 1', 'Time 2'][i]);
    let times = [0, 1].map(t => presentes.filter(j => escolha[j.id] === t)); let semTime = presentes.filter(j => escolha[j.id] === undefined);
    if (times[0].length === 0 || times[1].length === 0) return await customAlert("Times incompletos", "Escolha pelo menos um jogador para cada time.", "OK", "var(--warning)");
    if (semTime.length > 0 && !(await customConfirm("Jogadores sem time", `<strong>${semTime.map(j => escapeHTML(j.nome)).join(', ')}</strong> ${semTime.length === 1 ? 'está' : 'estão'} sem time e não ${semTime.length === 1 ? 'entra' : 'entram'} no BAVI.<br><br>Confirmar mesmo assim?`, "Confirmar", "Voltar", "var(--warning)"))) return;
    // Rodada de BAVI já criada e sem partida jogada: atualiza os times na mesma partida (o código dos jogadores continua valendo).
    let manter = window.modoCompeticaoAtual === 'bavi' && window.partidaAtualId && !window.partidaSalva && window.timesSorteadosObjs.length === 2 && !baviEncerrado();
    if (!manter) { zerarRodadaParaNovosTimes(); window.jogosDaRodada = [{ tipo: 'modo', modo: 'bavi' }]; window.dataPartidaAtual = new Date().toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'}); }
    window.modoCompeticaoAtual = 'bavi';
    let banco = window.baviBanco || {};
    window.timesSorteadosObjs = [0, 1].map(t => ({ id: t, corBase: ['Azul', 'Vermelho'][t], nome: nomes[t], jogadores: times[t].map(j => ({ ...j, emCampo: !banco[j.id] })), coringas: [] }));
    window.reservasSorteados = semTime; window.filaEquipes = [0, 1];
    try { atualizarFinanceiro(); } catch(e) {}
    if (manter) await gravarPartida({ times_json: timesParaBanco(), reservas_json: reservasParaBanco(), fila_json: window.filaEquipes, quantidade_jogadores: presentes.length });
    else await criarPartidaInicialNoBanco();
    try { salvarEstadoCompleto(); } catch(e) {}
    renderizarResultadoSorteio();
    let btnSum = document.getElementById('btn-ir-placares'); if (btnSum) { btnSum.style.display = 'block'; btnSum.innerText = "📝 Preencher Súmula"; }
    renderizarSumula();
    let esc = document.getElementById('container-escalacao-toggled'); if (esc && (esc.style.display === 'none' || esc.style.display === '')) toggleEscalacao();
}

async function iniciarSorteioComSuspense() {
    let btnGerar = document.querySelector('button[onclick="iniciarSorteioComSuspense()"]');
    if (btnGerar && btnGerar.disabled) return;
    let presentes = jogadores.filter(j => j.presente && !j.afastado).sort((a, b) => { if (a.tipo === 'Mensalista' && b.tipo !== 'Mensalista') return -1; if (a.tipo !== 'Mensalista' && b.tipo === 'Mensalista') return 1; return a.ordemChegada - b.ordemChegada; });
    if (presentes.length < 2) return await customAlert("Aviso", "Adicione pelo menos 2 atletas na lista de Prontos.", "OK", "var(--warning)");
    let selFormato = document.getElementById('modo-competicao'); if (selFormato && selFormato.value === 'bavi') return abrirMontagemBavi(presentes);
    
    let isAppend = false;
    if (window.timesSorteadosObjs.length > 0 && !window.partidaSalva) {
        let jogadoresSemTime = presentes.filter(p => !window.timesSorteadosObjs.some(t => t.jogadores.some(tj => tj.id === p.id)) && !window.reservasSorteados.some(r => r.id === p.id));
        if (jogadoresSemTime.length === 0) {
            let conf = await customConfirm("Times Completos", "Todos os presentes já estão em quadra ou no banco.<br><br>Deseja APAGAR TUDO e refazer o sorteio do zero?", "Apagar e Refazer", "Cancelar", "var(--danger)");
            if(!conf) return;
        } else {
            let acao = await customConfirm("Jogadores Extras", `Você tem <strong>${jogadoresSemTime.length} jogador(es)</strong> recém-chegados.<br><br>O que deseja fazer?`, "➕ Preencher os times", "🔄 Apagar tudo e misturar", "var(--primary)");
            if(acao) { isAppend = true; presentes = jogadoresSemTime; if(presentes.length === 0) return; } 
            else { let confM = await customConfirm("Atenção", "Tem certeza que deseja APAGAR os times atuais e misturar todo mundo de novo? (Não apaga os jogos de hoje).", "Sim, Misturar", "Cancelar", "var(--danger)"); if(!confM) return; }
        }
    }

    let btnP = document.getElementById('btn-ir-placares'); if(btnP) btnP.style.display = 'none';
    let boxSorteio = document.getElementById('box-codigo-gerado-sorteio'); if(boxSorteio) { boxSorteio.style.display = 'none'; boxSorteio.innerHTML = ''; }
    let res = document.getElementById('resultado'); if(res) res.innerHTML = `<div style="text-align:center; padding:40px; font-weight:bold; color:var(--primary);">Processando Algoritmo...</div>`;
    if (btnGerar) btnGerar.disabled = true;
    setTimeout(() => { sortearTimes(presentes, isAppend); }, 1500);
}

// Classificação da fase de grupos (primeiros 6 jogos): pontos, saldo de gols e gols pró.
function calcularRankTorneio(validMatches, ids) {
    let stats = {};
    ids.forEach(id => stats[id] = {id: id, pts:0, v:0, e:0, d:0, gp:0, gc:0, sg:0});
    for(let i=0; i<6; i++) {
        let m = validMatches[i]; let ga = m.gols_a.length; let gb = m.gols_b.length;
        stats[m.equipe_a_id].gp += ga; stats[m.equipe_a_id].gc += gb; stats[m.equipe_b_id].gp += gb; stats[m.equipe_b_id].gc += ga;
        if(ga > gb) { stats[m.equipe_a_id].pts+=3; stats[m.equipe_a_id].v++; stats[m.equipe_b_id].d++; }
        else if(gb > ga) { stats[m.equipe_b_id].pts+=3; stats[m.equipe_b_id].v++; stats[m.equipe_a_id].d++; }
        else { stats[m.equipe_a_id].pts+=1; stats[m.equipe_b_id].pts+=1; stats[m.equipe_a_id].e++; stats[m.equipe_b_id].e++; }
    }
    ids.forEach(id => stats[id].sg = stats[id].gp - stats[id].gc);
    return Object.values(stats).sort((a,b) => { if(b.pts !== a.pts) return b.pts - a.pts; if(b.sg !== a.sg) return b.sg - a.sg; return b.gp - a.gp; });
}

// Torneios novos trazem no marcador inicial "terceiroLugar: true". Os antigos (sem o campo) continuam com 9 jogos.
function torneioTemTerceiro(jogosArr) { let marcador = (jogosArr || window.jogosDaRodada || []).find(j => j.tipo === 'modo'); return !!(marcador && marcador.terceiroLugar); }
function totalJogosTorneio(jogosArr) { return torneioTemTerceiro(jogosArr) ? 10 : 9; }
function getPerdedorJogo(m) { let v = getVencedorJogo(m); return v === m.equipe_a_id ? m.equipe_b_id : m.equipe_a_id; }

function getVencedorJogo(m) {
    if (m.gols_a.length > m.gols_b.length) return m.equipe_a_id;
    if (m.gols_b.length > m.gols_a.length) return m.equipe_b_id;
    if (m.penaltis_vencedor !== undefined && m.penaltis_vencedor !== null) return m.penaltis_vencedor;
    return m.vantagem_vencedor;
}

// Vantagem da pontuação: em empate nas semifinais e no 3º lugar, vence quem foi melhor na classificação da fase de grupos.
function getVantagemPontuacao(idA, idB) {
    let validMatches = window.jogosDaRodada.filter(j => j.tipo !== 'ajuste' && j.tipo !== 'modo'); let ids = window.timesSorteadosObjs.map(t => t.id);
    let rank = calcularRankTorneio(validMatches, ids); let posA = rank.findIndex(r => r.id === idA); let posB = rank.findIndex(r => r.id === idB);
    return posA <= posB ? idA : idB;
}

// Monta os jogos do torneio (6 de grupo + 2 semifinais + [3º lugar] + final), jogados ou ainda por acontecer.
function montarTabelaTorneio() {
    let validMatches = window.jogosDaRodada.filter(j => j.tipo !== 'ajuste' && j.tipo !== 'modo'); let count = validMatches.length;
    let ids = window.timesSorteadosObjs.map(t => t.id); if (ids.length < 4) return [];
    const nomeDe = (id) => { let t = window.timesSorteadosObjs.find(x => x.id === id); return t ? t.nome : '—'; };
    const [A, B, C, D] = ids; const confrontosGrupo = [[A,B], [C,D], [A,C], [B,D], [A,D], [B,C]];
    let rank = count >= 6 ? calcularRankTorneio(validMatches, ids) : null; let jogos = [];
    let terceiro = torneioTemTerceiro(); let total = totalJogosTorneio(); let idxFinal = total - 1;
    for (let i = 0; i < total; i++) {
        let nomeA, nomeB, rotulo;
        if (i < 6) { nomeA = nomeDe(confrontosGrupo[i][0]); nomeB = nomeDe(confrontosGrupo[i][1]); rotulo = 'Jogo ' + (i + 1); }
        else if (i === 6) { nomeA = rank ? nomeDe(rank[0].id) : '1º colocado'; nomeB = rank ? nomeDe(rank[3].id) : '4º colocado'; rotulo = 'Semi 1'; }
        else if (i === 7) { nomeA = rank ? nomeDe(rank[1].id) : '2º colocado'; nomeB = rank ? nomeDe(rank[2].id) : '3º colocado'; rotulo = 'Semi 2'; }
        else if (terceiro && i === 8) { nomeA = count > 6 ? nomeDe(getPerdedorJogo(validMatches[6])) : 'Perdedor da Semi 1'; nomeB = count > 7 ? nomeDe(getPerdedorJogo(validMatches[7])) : 'Perdedor da Semi 2'; rotulo = '3º lugar'; }
        else { nomeA = count > 6 ? nomeDe(getVencedorJogo(validMatches[6])) : 'Vencedor da Semi 1'; nomeB = count > 7 ? nomeDe(getVencedorJogo(validMatches[7])) : 'Vencedor da Semi 2'; rotulo = 'Final'; }
        let jogo = { num: i + 1, rotulo, nomeA, nomeB, jogado: false, atual: i === count };
        if (i < count) { let m = validMatches[i]; jogo.jogado = true; jogo.nomeA = m.equipe_a_nome; jogo.nomeB = m.equipe_b_nome; jogo.golsA = m.gols_a.length; jogo.golsB = m.gols_b.length; jogo.vencedorId = getVencedorJogo(m); jogo.idA = m.equipe_a_id; jogo.idB = m.equipe_b_id; jogo.penaltis = (m.penaltis_vencedor !== undefined && m.penaltis_vencedor !== null) ? (m.penaltis_vencedor === m.equipe_a_id ? m.equipe_a_nome : m.equipe_b_nome) : null; jogo.vantagem = (jogo.penaltis === null && m.gols_a.length === m.gols_b.length && m.vantagem_vencedor !== undefined && m.vantagem_vencedor !== null) ? (m.vantagem_vencedor === m.equipe_a_id ? m.equipe_a_nome : m.equipe_b_nome) : null; }
        jogos.push(jogo);
    }
    return jogos;
}

function atualizarTabelaTorneio() {
    const cont = document.getElementById('container-tabela-torneio'); if (!cont) return;
    if (window.modoCompeticaoAtual !== 'torneio' || window.partidaSalva === true || !window.timesSorteadosObjs || window.timesSorteadosObjs.length < 4) { cont.style.display = 'none'; cont.innerHTML = ''; return; }
    let encerrado = torneioEncerrado();
    if (encerrado && !window.tabelaFimAplicada) { window.tabelaTorneioAberta = false; window.tabelaFimAplicada = true; }
    else if (!encerrado && window.tabelaFimAplicada) { window.tabelaTorneioAberta = true; window.tabelaFimAplicada = false; }
    let jogos = montarTabelaTorneio(); let jogados = jogos.filter(j => j.jogado).length;
    let html = `<details class="tabela-torneio" ${window.tabelaTorneioAberta === false ? '' : 'open'} ontoggle="window.tabelaTorneioAberta = this.open"><summary>📅 Jogos do torneio <span>${Math.min(jogados, jogos.length)}/${jogos.length} jogados</span></summary>`;
    let faseAtual = '';
    jogos.forEach(j => {
        let fase = j.num <= 6 ? 'Fase de grupos' : 'Mata-mata'; if (fase !== faseAtual) { html += `<div class="tabela-torneio-fase">${fase}</div>`; faseAtual = fase; }
        let nomeA = `<span class="nome-time ${j.jogado && j.vencedorId === j.idA ? 'vencedor' : ''}">${escapeHTML(j.nomeA)}</span>`; let nomeB = `<span class="nome-time ${j.jogado && j.vencedorId === j.idB ? 'vencedor' : ''}">${escapeHTML(j.nomeB)}</span>`;
        let meio = j.jogado ? `<span class="placar-mini">${j.golsA} x ${j.golsB}</span>` : `<span class="vs">vs</span>`;
        let status = j.atual ? `<span class="jogo-status">⚡ Agora</span>` : '';
        let penaltis = j.penaltis ? `<div class="jogo-penaltis">✅ ${escapeHTML(j.penaltis)} venceu nos pênaltis</div>` : (j.vantagem ? `<div class="jogo-penaltis">⚖️ ${escapeHTML(j.vantagem)} vence pela vantagem da pontuação</div>` : '');
        html += `<div class="jogo-torneio ${j.atual ? 'atual' : ''} ${j.jogado ? 'jogado' : ''}"><span class="jogo-rotulo">${j.rotulo}</span><div class="jogo-times">${nomeA}${meio}${nomeB}</div>${status}${penaltis}</div>`;
    });
    html += `</details>`; cont.innerHTML = html; cont.style.display = 'block';
}

function atualizarFilaTorneio() {
    if(window.modoCompeticaoAtual !== 'torneio') return false;
    let validMatches = window.jogosDaRodada.filter(j => j.tipo !== 'ajuste' && j.tipo !== 'modo');
    let count = validMatches.length;
    let ids = window.timesSorteadosObjs.map(t => t.id);
    if(ids.length < 4) return false;

    let A = ids[0], B = ids[1], C = ids[2], D = ids[3];
    let faseStr = "";

    if (count === 0) { window.filaEquipes = [A, B, C, D]; faseStr = "Grupos (Jogo 1/6)"; }
    else if (count === 1) { window.filaEquipes = [C, D, A, C]; faseStr = "Grupos (Jogo 2/6)"; }
    else if (count === 2) { window.filaEquipes = [A, C, B, D]; faseStr = "Grupos (Jogo 3/6)"; }
    else if (count === 3) { window.filaEquipes = [B, D, A, D]; faseStr = "Grupos (Jogo 4/6)"; }
    else if (count === 4) { window.filaEquipes = [A, D, B, C]; faseStr = "Grupos (Jogo 5/6)"; }
    else if (count === 5) { window.filaEquipes = [B, C]; faseStr = "Grupos (Último Jogo)"; }
    else if (count >= 6) {
        let rank = calcularRankTorneio(validMatches, ids);

        if (count === 6) { window.filaEquipes = [rank[0].id, rank[3].id, rank[1].id, rank[2].id]; faseStr = "Semifinal 1"; }
        else if (count === 7) { window.filaEquipes = [rank[1].id, rank[2].id]; faseStr = "Semifinal 2"; }
        else if (count === 8 && torneioTemTerceiro()) {
            window.filaEquipes = [getPerdedorJogo(validMatches[6]), getPerdedorJogo(validMatches[7])]; faseStr = "🥉 Disputa de 3º lugar";
        }
        else if (count === totalJogosTorneio() - 1) {
            let w1 = getVencedorJogo(validMatches[6]); let w2 = getVencedorJogo(validMatches[7]);
            window.filaEquipes = [w1, w2]; faseStr = "🏆 Grande Final";
        }
        else { window.filaEquipes = []; faseStr = "🏆 Campeão Definido!"; }
    }
    window.faseTorneioTexto = faseStr;
    return true;
}

async function sortearTimes(presentesBrutos, isAppend) {
    try {
        if (!isAppend && supabaseChannel) { db.removeChannel(supabaseChannel); supabaseChannel = null; }
        
        let modoSel = document.getElementById('modo-sorteio'); let modo = modoSel ? modoSel.value : 'todos'; 
        let prioCb = document.getElementById('priorizar-ordem'); let priorizarOrdem = prioCb ? prioCb.checked : false;
        let eqPosCb = document.getElementById('equilibrar-posicoes'); let equilibrarPosicoes = eqPosCb ? eqPosCb.checked : true;
        let selCompeticao = document.getElementById('modo-competicao'); let modoComp = selCompeticao ? selCompeticao.value : 'rei';
        let convFimCb = document.getElementById('convidados-no-fim'); let convidadosNoFim = convFimCb ? convFimCb.checked : false;
        
        let incluiGoleiros = (modo === '14' || modo === 'todos');
        window.dataPartidaAtual = new Date().toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'});

        let jogadoresLivres = [...presentesBrutos]; let reservasNovas = [];
        if (!incluiGoleiros) { reservasNovas.push(...jogadoresLivres.filter(j => j.posicao === 'Goleiro')); jogadoresLivres = jogadoresLivres.filter(j => j.posicao !== 'Goleiro'); }

        let tamanhoIdeal = getTamanhoIdealTime();
        let limiteTimesInput = document.getElementById('limite-times-input'); let maxTimes = limiteTimesInput && limiteTimesInput.value ? parseInt(limiteTimesInput.value) : null;
        
        if (isAppend) {
            jogadoresLivres.sort((a, b) => (Number(b.nivel) || 3) - (Number(a.nivel) || 3));
            const getSomaNotasInc = (time) => time.jogadores.reduce((acc, j) => acc + (Number(j.nivel) || 3), 0);
            const getQtdCracksInc = (time) => time.jogadores.filter(j => (Number(j.nivel) || 3) >= 5).length;
            const getQtdPosInc = (time, pos) => time.jogadores.filter(j => j.posicao === pos).length;
            let incompletos = window.timesSorteadosObjs.filter(t => t.jogadores.length < tamanhoIdeal);
            while (jogadoresLivres.length > 0 && incompletos.length > 0) {
                let jogador = jogadoresLivres.shift();
                let elegiveis = incompletos;
                if ((Number(jogador.nivel) || 3) >= 6) { const seisInc = (t) => t.jogadores.filter(j => (Number(j.nivel) || 3) >= 6).length; let minSeis = Math.min(...elegiveis.map(seisInc)); elegiveis = elegiveis.filter(t => seisInc(t) === minSeis); }
                let minPos = Math.min(...elegiveis.map(t => getQtdPosInc(t, jogador.posicao))); let comMenosPos = elegiveis.filter(t => getQtdPosInc(t, jogador.posicao) === minPos);
                if (comMenosPos.length > 0) elegiveis = comMenosPos;
                if ((Number(jogador.nivel) || 3) >= 5 && elegiveis.length > 1) { let minCracks = Math.min(...elegiveis.map(getQtdCracksInc)); elegiveis = elegiveis.filter(t => getQtdCracksInc(t) === minCracks); }
                embaralhar(elegiveis); elegiveis.sort((a, b) => getSomaNotasInc(a) - getSomaNotasInc(b));
                elegiveis[0].jogadores.push(jogador);
                incompletos = window.timesSorteadosObjs.filter(t => t.jogadores.length < tamanhoIdeal);
            }
        }

        if (maxTimes && maxTimes > 0) {
            let maxTitularesPermitidos = 0;
            if (isAppend) { let timesRestantes = maxTimes - window.timesSorteadosObjs.length; maxTitularesPermitidos = timesRestantes > 0 ? timesRestantes * tamanhoIdeal : 0; } 
            else { maxTitularesPermitidos = maxTimes * tamanhoIdeal; }
            if (jogadoresLivres.length > maxTitularesPermitidos) { let cortados = jogadoresLivres.splice(maxTitularesPermitidos); reservasNovas.push(...cortados); }
        }

        let titulares = []; let maxTitulares = jogadoresLivres.length;
        if (modo === '12') maxTitulares = 12; else if (modo === '14') maxTitulares = 14;

        if (isAppend && (modo === '12' || modo === '14')) { reservasNovas.push(...jogadoresLivres); } 
        else if (!isAppend) { titulares = jogadoresLivres.slice(0, maxTitulares); reservasNovas.push(...jogadoresLivres.slice(maxTitulares)); } 
        else { titulares = jogadoresLivres; }

        let timesNovos = []; 
        if (titulares.length > 0) {
            let tamanhoPartida;
            if (priorizarOrdem) { tamanhoPartida = tamanhoIdeal; } else { tamanhoPartida = (modo === '12' || modo === '14') ? maxTitulares : titulares.length; }

            const getSomaNotas = (time) => time.reduce((acc, j) => acc + (Number(j.nivel) || 3), 0); const getQtdPosicao = (time, pos) => time.filter(j => j.posicao === pos).length; const getQtdCracks = (time) => time.filter(j => (Number(j.nivel) || 3) >= 5).length;
            
            for (let i = 0; i < titulares.length; i += tamanhoPartida) {
                let chunk = titulares.slice(i, i + tamanhoPartida); let numTimesNoChunk;
                if (priorizarOrdem || isAppend) { numTimesNoChunk = Math.max(1, Math.ceil(chunk.length / tamanhoIdeal)); } else if (modo === '12' || modo === '14') { numTimesNoChunk = 2; } else { numTimesNoChunk = Math.ceil(chunk.length / tamanhoIdeal); if (numTimesNoChunk < 2 && titulares.length >= 2) numTimesNoChunk = 2; }
                if (numTimesNoChunk === 0) continue;

                let capacities = []; let remaining = chunk.length;
                if (!priorizarOrdem && (modo === '12' || modo === '14')) { let half = Math.ceil(chunk.length / 2); capacities = [half, chunk.length - half]; } 
                else { for (let k = 0; k < numTimesNoChunk; k++) { if (remaining >= tamanhoIdeal) { capacities.push(tamanhoIdeal); remaining -= tamanhoIdeal; } else if (remaining > 0) { capacities.push(remaining); remaining = 0; } else { capacities.push(0); } } }
                // Salvaguarda: em grupos muito pequenos, o cálculo acima pode deixar um time com 0 vagas (e ele some do sorteio).
                // Isso só redistribui o mínimo pra garantir que todo time formado tenha ao menos 1 jogador; não mexe nos casos normais (ex: 7,7,3).
                for (let k = 0; k < capacities.length; k++) { while (capacities[k] === 0) { let maxIdx = capacities.indexOf(Math.max(...capacities)); if (capacities[maxIdx] <= 1) break; capacities[maxIdx]--; capacities[k]++; } }
                
                let goleirosChunk = embaralhar(chunk.filter(j => j.posicao === 'Goleiro')); let linhaChunk = embaralhar(chunk.filter(j => j.posicao !== 'Goleiro')); let timesLocais = Array.from({ length: numTimesNoChunk }, () => []);
                if (incluiGoleiros) { for (let t = 0; t < numTimesNoChunk; t++) { if (goleirosChunk.length > 0 && timesLocais[t].length < capacities[t]) { timesLocais[t].push(goleirosChunk.shift()); } } reservasNovas.push(...goleirosChunk); }

                // Jogadores "Fora de Série" (nota 6) são distribuídos primeiro, um por time. Só repetem no mesmo time se houver mais nota 6 do que times.
                const ehForaDeSerie = (j) => (Number(j.nivel) || 3) >= 6; const getQtdForaDeSerie = (time) => time.filter(ehForaDeSerie).length;
                let foraDeSerie = embaralhar(linhaChunk.filter(ehForaDeSerie)); linhaChunk = linhaChunk.filter(j => !ehForaDeSerie(j));
                foraDeSerie.forEach(jogador => {
                    let elegiveis = timesLocais.filter((t, index) => t.length < capacities[index]);
                    if (elegiveis.length === 0) { timesLocais[timesLocais.length - 1].push(jogador); return; }
                    let minSeis = Math.min(...elegiveis.map(getQtdForaDeSerie)); elegiveis = elegiveis.filter(t => getQtdForaDeSerie(t) === minSeis);
                    if (equilibrarPosicoes) { let minPos = Math.min(...elegiveis.map(t => getQtdPosicao(t, jogador.posicao))); elegiveis = elegiveis.filter(t => getQtdPosicao(t, jogador.posicao) === minPos); }
                    embaralhar(elegiveis); elegiveis.sort((a, b) => getSomaNotas(a) - getSomaNotas(b)); elegiveis[0].push(jogador);
                });

                if (equilibrarPosicoes) {
                    const posicoes = ["Zagueiro", "Lateral", "Meia", "Atacante", "Linha"]; const grupos = {}; posicoes.forEach(p => grupos[p] = []);
                    linhaChunk.forEach(j => { if (grupos[j.posicao]) grupos[j.posicao].push(j); else grupos["Linha"].push(j); });
                    posicoes.forEach(p => grupos[p].sort((a, b) => { let diffNivel = (Number(b.nivel) || 3) - (Number(a.nivel) || 3); if (diffNivel !== 0) return diffNivel; if (a.tipo === 'Mensalista' && b.tipo !== 'Mensalista') return -1; if (a.tipo !== 'Mensalista' && b.tipo === 'Mensalista') return 1; return 0; }));

                    posicoes.forEach(pos => {
                        grupos[pos].forEach(jogador => {
                            let elegiveis = timesLocais.filter((t, index) => t.length < capacities[index]);
                            if (elegiveis.length === 0) { timesLocais[timesLocais.length - 1].push(jogador); return; }
                            let minPos = Math.min(...elegiveis.map(t => getQtdPosicao(t, pos))); let menosPos = elegiveis.filter(t => getQtdPosicao(t, pos) === minPos);
                            if ((Number(jogador.nivel) || 3) >= 5 && menosPos.length > 1) { let minCracks = Math.min(...menosPos.map(t => getQtdCracks(t))); menosPos = menosPos.filter(t => getQtdCracks(t) === minCracks); }
                            embaralhar(menosPos); menosPos.sort((a, b) => getSomaNotas(a) - getSomaNotas(b)); menosPos[0].push(jogador);
                        });
                    });
                } else {
                    linhaChunk.sort((a, b) => (Number(b.nivel) || 3) - (Number(a.nivel) || 3));
                    linhaChunk.forEach(jogador => {
                        let elegiveis = timesLocais.filter((t, index) => t.length < capacities[index]);
                        if (elegiveis.length === 0) { timesLocais[timesLocais.length - 1].push(jogador); return; }
                        if ((Number(jogador.nivel) || 3) >= 5 && elegiveis.length > 1) { let minCracks = Math.min(...elegiveis.map(t => getQtdCracks(t))); elegiveis = elegiveis.filter(t => getQtdCracks(t) === minCracks); }
                        embaralhar(elegiveis); elegiveis.sort((a, b) => getSomaNotas(a) - getSomaNotas(b)); elegiveis[0].push(jogador);
                    });
                }

                refinarEquilibrioTimes(timesLocais, equilibrarPosicoes);
                if (convidadosNoFim && levarConvidadosParaUltimosTimes(timesLocais, equilibrarPosicoes)) refinarEquilibrioTimes(timesLocais, equilibrarPosicoes, j => j.tipo === 'Convidado');
                timesLocais = timesLocais.filter(t => t.length > 0); timesNovos.push(...timesLocais);
            }
        }

        if (!isAppend) {
            if (modoComp === 'torneio' && timesNovos.length !== 4) {
                await customAlert("Aviso", `O Modo Torneio exige exatamente 4 times. Foram formados ${timesNovos.length} times.\n\nO baba seguirá automaticamente no formato Rei da Quadra!`, "Entendi", "var(--warning)");
                modoComp = 'rei';
            }
            window.modoCompeticaoAtual = modoComp;
            zerarRodadaParaNovosTimes();
            if (modoComp === 'torneio') { let terceiroCb = document.getElementById('terceiro-lugar'); window.jogosDaRodada.push({ tipo: 'modo', modo: 'torneio', terceiroLugar: terceiroCb ? terceiroCb.checked : true }); }
        }

        let offsetId = isAppend ? window.timesSorteadosObjs.length : 0;
        timesNovos.forEach((timeArr, idx) => { 
            let globalIdx = idx + offsetId; let cor = coresTimes[globalIdx % coresTimes.length]; 
            timeArr.sort((a,b) => (Number(b.nivel)||3) - (Number(a.nivel)||3));
            let nomeCapitao = timeArr.length > 0 ? "Time de " + timeArr[0].nome.split(' ')[0] : cor;
            window.timesSorteadosObjs.push({ id: globalIdx, corBase: cor, nome: nomeCapitao, jogadores: timeArr, coringas: [] }); 
            if(isAppend && window.modoCompeticaoAtual !== 'torneio') window.filaEquipes.push(globalIdx); 
        });
        
        if (!isAppend) {
            if(window.modoCompeticaoAtual === 'torneio') { atualizarFilaTorneio(); } 
            else { window.filaEquipes = window.timesSorteadosObjs.map(t => t.id); }
        }
        
        window.reservasSorteados.push(...reservasNovas);

        try { atualizarFinanceiro(); } catch(e) {}
        
        if (isAppend) {
            let qJogadores = 0; window.timesSorteadosObjs.forEach(t => qJogadores += t.jogadores.length); if (window.reservasSorteados) qJogadores += window.reservasSorteados.length;
            await gravarPartida({ times_json: timesParaBanco(), fila_json: window.filaEquipes, quantidade_jogadores: qJogadores, reservas_json: reservasParaBanco() });
        } else { await criarPartidaInicialNoBanco(); }
        
        try { salvarEstadoCompleto(); } catch(e) {}
        
        renderizarResultadoSorteio();

        let btnSum = document.getElementById('btn-ir-placares'); if(btnSum) { btnSum.style.display = 'block'; btnSum.innerText = "📝 Preencher Súmula"; }
        if (isAppend) renderizarSumula();
        let btnGerarFim = document.querySelector('button[onclick="iniciarSorteioComSuspense()"]'); if (btnGerarFim) btnGerarFim.disabled = false;
    } catch (e) { console.error("Erro no sorteio:", e); customAlert("Erro", "Ocorreu um erro ao gerar os times. Verifique sua conexão e tente novamente.", "OK", "var(--danger)"); let res = document.getElementById('resultado'); if(res) res.innerHTML = ""; let btnGerarErro = document.querySelector('button[onclick="iniciarSorteioComSuspense()"]'); if (btnGerarErro) btnGerarErro.disabled = false; }
}

// Começo de uma rodada nova (sorteio ou BAVI): apaga times, súmula e partida atual da memória (o histórico no servidor fica).
function zerarRodadaParaNovosTimes() {
    window.timesSorteadosObjs = []; window.reservasSorteados = []; window.partidaSalva = false; window.partidaSalvaManual = false; window.jogosDaRodada = []; window.filaEquipes = []; window.assistTempA = []; window.assistTempB = []; window.cartoesTemp = []; window.golsTempA = []; window.golsTempB = []; window.partidaAtualId = null; window.codigoAcessoAtual = null; window.coringasAtivos = {}; window.sincronizacaoPendente = false; let avisoSinc = document.getElementById("aviso-sincronizacao"); if (avisoSinc) avisoSinc.style.display = "none"; window.coringasUltimaPartida = []; window.coringasContagem = {}; window.coringasRecusaram = [];
}

function renderizarResultadoSorteio() {
    let resDiv = document.getElementById('resultado');
    if(resDiv) {
        let coringasEmprestadosIds = []; for(let key in window.coringasAtivos) { window.coringasAtivos[key].forEach(c => coringasEmprestadosIds.push(c.jogador.id)); }
        let resHtml = ""; 
        window.timesSorteadosObjs.forEach((t) => {
            let emoji = emojisTimes[coresTimes.indexOf(t.corBase)] || '⚽'; let corHex = getCorHex(t.corBase); let nomeEscaped = escapeHTML(t.nome);
            let coringasTime = (t.coringas && t.coringas.length > 0) ? t.coringas : ((window.coringasAtivos && window.coringasAtivos[t.id]) ? window.coringasAtivos[t.id] : []);
            let forcaTime = t.jogadores.reduce((acc, j) => acc + (Number(j.nivel)||3), 0) + coringasTime.reduce((acc, c) => acc + (Number(c.jogador.nivel)||3), 0);

            let html = `<div class="team" style="border-top-color: ${corHex};"><div style="display:flex; align-items:center; flex-wrap:wrap; gap:5px; margin-bottom:10px;"><span style="font-size:18px; flex-shrink:0;">${emoji}</span><input type="text" value="${nomeEscaped}" onchange="atualizarNomeTime(${t.id}, this.value)" class="input-nome-time" placeholder="Nome do Time" style="color: ${corHex}; font-weight:bold; width:auto; flex:1 1 60px; min-width:0;" ${window.isModoPublico ? 'disabled' : ''}><span class="hidden-public" style="font-size:10px; background:var(--light); padding:3px 6px; border-radius:10px; border:1px solid var(--border); color:var(--text-muted); font-weight:bold; flex-shrink:0;" title="Soma do Nível Técnico">⭐ Força: ${forcaTime}</span></div><button type="button" class="btn-ver-campo" onclick="abrirTimeCampo(${t.id})">⚽ Ver em campo</button><ul>`;
            t.jogadores.forEach(j => { if(coringasEmprestadosIds.includes(j.id)) return; let posAbbr = posMap[j.posicao] || j.posicao; html += `<li><strong>${escapeHTML(j.nome)}</strong>${j.emCampo === false ? ' <span style="font-size:10px; color:var(--text-muted);">(banco)</span>' : ''} ${j.posicao!=='Linha'?`<span class="badge badge-posicao" style="display:inline-block; min-width:32px; text-align:center; font-size:9px;">${posAbbr}</span>`:''}</li>`; }); 
            coringasTime.forEach(c => { let posAbbr = posMap[c.jogador.posicao] || c.jogador.posicao; html += `<li style="color: var(--primary); background: var(--tint-primary); margin-left: -5px; padding-left: 5px; border-radius: 4px;"><strong>🎭 ${escapeHTML(c.jogador.nome)}</strong> <span style="font-size:10px;">(do ${escapeHTML(c.timeOriginalNome)})</span> ${c.jogador.posicao!=='Linha'?`<span class="badge badge-posicao" style="display:inline-block; min-width:32px; text-align:center; font-size:9px;">${posAbbr}</span>`:''}</li>`; });
            resHtml += html + `</ul></div>`;
        });
        if (window.reservasSorteados && window.reservasSorteados.length > 0) { let html = `<div class="team team-reservas"><h3 style="padding:5px; font-size:15px;">Reservas (Inativos)</h3><ul>`; window.reservasSorteados.forEach(j => html += `<li><strong>${escapeHTML(j.nome)}</strong> ${j.isDM ? '<span style="color:var(--danger); font-size:11px; font-weight:bold;">[DM]</span>' : ''}</li>`); resHtml += html + `</ul></div>`; }
        resDiv.innerHTML = resHtml;
    }
}

async function criarPartidaInicialNoBanco() {
    try {
        if (currentUser) { window.suprimirProximoEventoRealtime = true; await db.from('partidas').update({ codigo_acesso: null }).eq('user_id', currentUser.id); }
        let codigoAleatorio = Math.random().toString(36).substring(2, 8).toUpperCase();
        let valC = document.getElementById('valor-convidado'); let valorConv = valC ? parseFloat(valC.value) || 0 : 0; 
        let valM = document.getElementById('valor-mensalista'); let valorMens = valM ? parseFloat(valM.value) || 0 : 0;
        let qJogadoresEmQuadra = 0; window.timesSorteadosObjs.forEach(t => qJogadoresEmQuadra += t.jogadores.length); if (window.reservasSorteados) qJogadoresEmQuadra += window.reservasSorteados.length;
        
        window.suprimirProximoEventoRealtime = true;
        const { data: pData, error: errP } = await db.from('partidas').insert([{ quantidade_jogadores: qJogadoresEmQuadra, renda_convidados: 0, valor_por_convidado: valorConv, valor_por_mensalista: valorMens, custos_json: window.custosDaRodada, artilheiros_json: {}, jogos_json: window.jogosDaRodada, times_json: timesParaBanco(), fila_json: window.filaEquipes, reservas_json: reservasParaBanco(), codigo_acesso: codigoAleatorio, nome_baba: currentProfile ? currentProfile.nome_baba : "", escudo_url: currentProfile ? currentProfile.escudo_url : "", user_id: currentUser.id }]).select();
        if (errP) { console.error(errP); alert(`Erro de Conexão com o Banco de Dados: Não foi possível criar a partida no servidor. (${errP.message})`); return; }
        if (pData && pData.length > 0) { window.partidaAtualId = pData[0].id; window.codigoAcessoAtual = codigoAleatorio; } else { const { data: pFetch } = await db.from('partidas').select('id').eq('codigo_acesso', codigoAleatorio).single(); if (pFetch) { window.partidaAtualId = pFetch.id; window.codigoAcessoAtual = codigoAleatorio; } }
        iniciarOuvinteRealtime(window.partidaAtualId); exibirBoxCodigoSorteio(window.codigoAcessoAtual);
    } catch(err) { console.error("Erro ao gerar partida:", err.message); alert(`Falha crítica ao tentar salvar a partida.`); }
}

function gerarTextoWhatsAppEscalacao() {
    let texto = `🏆 *Escalação dos Times - Pega o Baba* ⚽\n\n`;
    window.timesSorteadosObjs.forEach(t => { texto += `*${t.nome}*:\n`; t.jogadores.forEach(j => { let posAbbr = posMap[j.posicao] || j.posicao; texto += `• ${j.nome} ${j.posicao !== 'Linha' ? '('+posAbbr+')' : ''}\n`; }); texto += `\n`; });
    if (window.reservasSorteados && window.reservasSorteados.length > 0) { texto += `*Reservas*:\n`; window.reservasSorteados.forEach(j => { texto += `• ${j.nome}\n`; }); texto += `\n`; }
    if(window.codigoAcessoAtual) { let link = `https://pegaobaba.vercel.app?code=${window.codigoAcessoAtual}`; texto += `🔗 Acompanhe o placar ao vivo: ${link}`; }
    return encodeURIComponent(texto);
}

async function gerarRelatorioMensal() {
    let filtroInput = document.getElementById('filtro-mes-relatorio'); let mesKey = filtroInput ? filtroInput.value : "";
    if (!mesKey) { let tzoffset = (new Date()).getTimezoneOffset() * 60000; mesKey = (new Date(Date.now() - tzoffset)).toISOString().substring(0, 7); if(filtroInput) filtroInput.value = mesKey; }
    let partes = mesKey.split('-'); let elMens = document.getElementById('valor-mensalista'); let valMens = elMens ? parseFloat(elMens.value) || 70 : 70; let elConv = document.getElementById('valor-convidado'); let defConv = elConv ? parseFloat(elConv.value) || 25 : 25;
    let partidasDoMes = []; let saldoAnterior = 0; 
    if(currentUser) { const { data: partidas } = await db.from('partidas').select('data_sorteio, created_at, valor_por_convidado, renda_convidados, custos_json').eq('user_id', currentUser.id); if(partidas) { partidas.forEach(p => { let dataRef = p.data_sorteio || p.created_at; if (!dataRef) return; let pMes = dataLocalDe(dataRef).substring(0, 7); if(pMes === mesKey) partidasDoMes.push(p); else if (pMes < mesKey) { let vConv = p.valor_por_convidado || defConv; saldoAnterior += ((p.renda_convidados || 0) * vConv); (safeParse(p.custos_json) || []).forEach(c => { saldoAnterior -= c.valor; }); } }); } }
    let mensalistas = jogadores.filter(j => j.tipo === 'Mensalista');
    mensalistas.forEach(j => { if(j.pagamentos_json) { for(let mKey in j.pagamentos_json) { let v = j.pagamentos_json[mKey]; if(mKey < mesKey && v) { saldoAnterior += (typeof v === 'number' ? v : valMens); } } } });
    // Cada lançamento (despesa ou entrada) vale uma única vez, no mês em que foi feito.
    (window.despesasMensaisGlobais || []).forEach(c => {
        let cMes = c.data ? c.data.substring(0, 7) : ""; if (!cMes || cMes >= mesKey) return;
        let op = c.operacao || 'saida';
        if (op === 'entrada') saldoAnterior += c.valor; else saldoAnterior -= c.valor;
    });

    let lancamentosDoMes = (window.despesasMensaisGlobais || []).filter(c => (c.data || '').substring(0, 7) === mesKey);
    // Mensalidades de quem já saiu do elenco continuam na seção de mensalidades (o valor ficou guardado no caixa ao excluir).
    let historicoMensalidades = lancamentosDoMes.filter(c => (c.operacao || 'saida') === 'entrada' && ehHistoricoMensalidade(c));

    let mensalistasLista = mensalistas.filter(j => !j.afastado || (j.pagamentos_json && j.pagamentos_json[mesKey]) || String(j.afastado_em || '').substring(0, 7) >= mesKey);
    let html = `<table class="relatorio-tabela"><tr><th colspan="2">👥 Mensalidades Pagas no Mês</th></tr>`; let totalMensalidades = 0;
    if(mensalistasLista.length === 0 && historicoMensalidades.length === 0) html += `<tr><td colspan="2" style="color:var(--text-muted);">Nenhum mensalista cadastrado.</td></tr>`;
    else { let htmlMensalistas = `<div class="grid-mensalistas">`; mensalistasLista.forEach(j => { let vPago = j.pagamentos_json && j.pagamentos_json[mesKey]; let pago = !!vPago; if(pago) totalMensalidades += (typeof vPago === 'number' ? vPago : valMens); let statusText = pago ? `<span style="color:var(--supabase); font-weight:bold;">✅ Pago</span>` : `<span style="color:var(--danger); font-weight:bold;">❌ Pendente</span>`; htmlMensalistas += `<div class="item-mensalista"><span>${escapeHTML(j.nome)}</span> <span>${statusText}</span></div>`; });
        historicoMensalidades.forEach(c => { totalMensalidades += c.valor; let nome = c.jogador_nome || (c.desc || '').replace(/^Mensalidade \(histórico\) - /, ''); htmlMensalistas += `<div class="item-mensalista"><span>${escapeHTML(nome)} <span style="color:var(--text-muted); font-size:10px;">(excluído)</span></span> <span><span style="color:var(--supabase); font-weight:bold;">✅ Pago</span></span></div>`; });
        htmlMensalistas += `</div>`; html += `<tr><td colspan="2" style="padding: 0;">${htmlMensalistas}</td></tr>`; }
    html += `<tr><td><strong>Subtotal Mensalidades:</strong></td><td style="text-align:right; font-weight:bold; color:var(--supabase);">R$ ${totalMensalidades.toFixed(2)}</td></tr><tr><th colspan="2" style="padding-top:12px;">🎟️ Arrecadação de Convidados (Por Rodada)</th></tr>`;
    let totalConvidados = 0; let linhasConvidados = [];
    // Rodadas antigas: o total de convidados era gravado só ao finalizar o baba.
    partidasDoMes.forEach(p => { let vConv = p.valor_por_convidado || defConv; let qtdConv = p.renda_convidados || 0; if (qtdConv <= 0) return; let subConv = qtdConv * vConv; totalConvidados += subConv; let dataRef = p.data_sorteio || p.created_at; linhasConvidados.push({ data: dataLocalDe(dataRef), qtd: qtdConv, valor: subConv, nomes: [] }); });
    // Diárias lançadas no caixa no momento do pagamento, agrupadas por dia.
    let diariasPorDia = {}; lancamentosDoMes.filter(c => (c.operacao || 'saida') === 'entrada' && ehDiariaConvidado(c)).forEach(c => { let dia = (c.data || '').substring(0, 10); if (!diariasPorDia[dia]) diariasPorDia[dia] = { data: dia, qtd: 0, valor: 0, nomes: [] }; diariasPorDia[dia].qtd++; diariasPorDia[dia].valor += c.valor; diariasPorDia[dia].nomes.push((c.desc || '').replace(/^Diária de convidado( \(excluído\))? - /, '')); totalConvidados += c.valor; });
    linhasConvidados.push(...Object.values(diariasPorDia)); linhasConvidados.sort((a, b) => a.data.localeCompare(b.data));
    if (linhasConvidados.length === 0) html += `<tr><td colspan="2" style="color:var(--text-muted);">Nenhuma diária de convidado neste mês.</td></tr>`;
    linhasConvidados.forEach(l => { let dataF = l.data.length >= 10 ? l.data.split('-').reverse().join('/') : l.data; let nomesHtml = l.nomes.length > 0 ? `<br><span style="color:var(--text-muted); font-size:10px;">${escapeHTML(l.nomes.join(', '))}</span>` : ''; html += `<tr><td>Rodada (${escapeHTML(dataF)}): ${l.qtd} convidado${l.qtd > 1 ? 's' : ''}${nomesHtml}</td><td style="text-align:right;">R$ ${l.valor.toFixed(2)}</td></tr>`; });
    html += `<tr><td><strong>Subtotal Convidados:</strong></td><td style="text-align:right; font-weight:bold; color:var(--supabase);">R$ ${totalConvidados.toFixed(2)}</td></tr>`;

    let totalCustos = 0; let totalEntradasExtras = 0; let htmlCustosDiarios = `<div class="grid-relatorio-custos">`; let htmlEntradasExtras = `<div class="grid-relatorio-custos">`; let temCustos = false; let temEntradaExtra = false;
    (window.despesasMensaisGlobais || []).forEach((c, indexReal) => {
        let dIso = c.data || ""; let cMes = dIso.substring(0, 7);
        let aplicaEsteMes = (cMes === mesKey) && !((c.operacao || 'saida') === 'entrada' && (ehHistoricoMensalidade(c) || ehDiariaConvidado(c)));
        if (aplicaEsteMes) { let dataBr = (c.data && c.data.length > 7) ? c.data.split('-').reverse().join('/') : ''; let dStr = dataBr ? ` <span style="color:var(--text-muted); font-size:10px;">(${dataBr})</span>` : ''; let idUnico = c.id || indexReal; let op = c.operacao || 'saida'; let descSafe = escapeHTML(c.desc);
            if (op === 'entrada') { totalEntradasExtras += c.valor; temEntradaExtra = true; htmlEntradasExtras += `<div class="item-custo-relatorio"><span>${descSafe}${dStr}</span> <span style="display:flex; align-items:center;"><strong class="valor-positivo" style="white-space:nowrap;">+ R$ ${c.valor.toFixed(2)}</strong> <button class="btn-excluir-mini no-print" style="margin-left:8px;" onclick="removerCusto(${idUnico}, ${indexReal})">X</button></span></div>`; } else { totalCustos += c.valor; temCustos = true; htmlCustosDiarios += `<div class="item-custo-relatorio"><span>${descSafe}${dStr}</span> <span style="display:flex; align-items:center;"><strong class="valor-negativo" style="white-space:nowrap;">- R$ ${c.valor.toFixed(2)}</strong> <button class="btn-excluir-mini no-print" style="margin-left:8px;" onclick="removerCusto(${idUnico}, ${indexReal})">X</button></span></div>`; }
        }
    });

    if(partidasDoMes.length > 0) { partidasDoMes.forEach(p => { let c_json = safeParse(p.custos_json) || []; c_json.forEach(c => { totalCustos += c.valor; temCustos = true; let rawDate = p.data_sorteio || p.created_at || ""; let dData = rawDate ? dataLocalDe(rawDate).split('-').reverse().join('/') : "Antigo"; htmlCustosDiarios += `<div class="item-custo-relatorio"><span>${escapeHTML(c.desc)} <span style="color:var(--text-muted); font-size:10px;">(${escapeHTML(dData)})</span></span> <strong class="valor-negativo" style="white-space:nowrap;">- R$ ${c.valor.toFixed(2)}</strong></div>`; }); }); }
    htmlCustosDiarios += `</div>`; htmlEntradasExtras += `</div>`;
    html += `<tr><th colspan="2" style="padding-top:12px;">📈 Entradas Extras (Manuais)</th></tr>`; if(temEntradaExtra) html += `<tr><td colspan="2" style="padding: 0 0 10px 0;">${htmlEntradasExtras}</td></tr>`; else html += `<tr><td colspan="2" style="color:var(--text-muted);">Nenhuma entrada extra neste mês.</td></tr>`;
    html += `<tr><td><strong>Subtotal Extras:</strong></td><td style="text-align:right; font-weight:bold; color:var(--supabase);">R$ ${totalEntradasExtras.toFixed(2)}</td></tr><tr><th colspan="2" style="padding-top:12px;">📉 Detalhamento de Despesas (Saídas)</th></tr>`;
    if(temCustos) html += `<tr><td colspan="2" style="padding: 0 0 10px 0;">${htmlCustosDiarios}</td></tr>`; else html += `<tr><td colspan="2" style="color:var(--text-muted);">Nenhuma despesa registrada no mês selecionado.</td></tr>`; html += `</table>`;

    let receitaTotal = totalMensalidades + totalConvidados + totalEntradasExtras; let saldoMensal = receitaTotal - totalCustos; let saldoTotalCaixa = saldoAnterior + saldoMensal;
    html += `<div style="margin-top: 20px; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); page-break-inside: avoid;"><div style="background: var(--accent-dark); color: white; padding: 12px 15px; text-align: center; font-weight: 700; font-size: 14px; text-transform: uppercase; -webkit-print-color-adjust: exact; print-color-adjust: exact;">💰 Resumo Financeiro (${partes[1]}/${partes[0]})</div><div style="padding: 15px; background: var(--white);"><div style="display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 13px;"><span style="color: var(--text-muted);">Entradas no Mês:</span><span style="font-weight: bold; color: var(--supabase);">+ R$ ${receitaTotal.toFixed(2)}</span></div><div style="display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 13px; border-bottom: 1px dashed var(--border); padding-bottom: 12px;"><span style="color: var(--text-muted);">Saídas no Mês:</span><span style="font-weight: bold; color: var(--danger);">- R$ ${totalCustos.toFixed(2)}</span></div><div style="display: flex; justify-content: space-between; font-size: 14px; font-weight: bold;"><span>Saldo do Mês:</span><span style="color: ${saldoMensal >= 0 ? 'var(--primary)' : 'var(--danger)'};">R$ ${saldoMensal.toFixed(2)}</span></div></div><div style="padding: 15px; background: var(--light); border-top: 1px solid var(--border); -webkit-print-color-adjust: exact; print-color-adjust: exact;"><div style="display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 12px; color: var(--text-muted);"><span>⏪ Saldo Anterior Acumulado:</span><span style="font-weight: bold; color: ${saldoAnterior >= 0 ? 'var(--supabase)' : 'var(--danger)'};">R$ ${saldoAnterior.toFixed(2)}</span></div><div style="display: flex; justify-content: space-between; align-items: center; font-size: 16px;"><span style="font-weight: 800; color: var(--dark);">🏦 CAIXA TOTAL:</span><span style="font-weight: 900; font-size: 18px; color: ${saldoTotalCaixa >= 0 ? 'var(--supabase)' : 'var(--danger)'};">R$ ${saldoTotalCaixa.toFixed(2)}</span></div></div></div>`;
    let elConteudo = document.getElementById('conteudo-relatorio-mensal'); if(elConteudo) elConteudo.innerHTML = html;
}

function exibirBoxCodigoSorteio(codigo) {
    let linkCompartilhamento = `https://pegaobaba.vercel.app?code=${codigo}`; let textoWpp = encodeURIComponent(`🏆 *Acompanhe nosso Baba ao Vivo!*\n\nVeja a súmula, artilharia e classificação da rodada pelo link:\n\n${linkCompartilhamento}\n\n_(Código de acesso direto: ${codigo})_`); let textoWppEscalacao = gerarTextoWhatsAppEscalacao(); let dataBoxStr = window.dataPartidaAtual || new Date().toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'}); let boxCod = document.getElementById('box-codigo-gerado-sorteio');
    if (boxCod) { boxCod.innerHTML = `<div style="font-size:13px; color:var(--text-muted); font-weight:700; margin-bottom:5px;">Código do jogo (${escapeHTML(dataBoxStr)}) para os jogadores</div><div style="color:var(--primary); font-size:28px; line-height:1; margin-bottom:15px;">${escapeHTML(codigo)}</div><div style="display: flex; flex-direction: column; gap: 8px;"><a href="https://api.whatsapp.com/send?text=${textoWppEscalacao}" target="_blank" class="btn-whatsapp">👥 Compartilhar Escalação no WhatsApp</a><a href="https://api.whatsapp.com/send?text=${textoWpp}" target="_blank" style="display:inline-block; background: var(--accent-dark); color:white; padding:12px 20px; border-radius:8px; text-decoration:none; font-size:14px; font-weight:bold; width:100%; box-sizing:border-box;">📱 Compartilhar Link Geral</a></div>`; boxCod.style.display = 'block'; }
}

function renderizarTimesNaTela() { if (window.timesSorteadosObjs && window.timesSorteadosObjs.length > 0) { let btnSum = document.getElementById('btn-ir-placares'); if(btnSum) { btnSum.style.display = 'block'; btnSum.innerText = window.partidaSalva ? "📝 Ver Súmula Anterior" : "📝 Preencher Súmula"; } } }

function atualizarNomeTime(id, novoNome) { let time = window.timesSorteadosObjs.find(t => t.id === id); if(time) time.nome = novoNome.trim() || time.corBase; salvarEstadoCompleto(); let vPlac = document.getElementById('view-placares'); if (vPlac && vPlac.classList.contains('active')) atualizarSelectsEquipes(); }

window.toggleEscalacao = function() {
    let el = document.getElementById('container-escalacao-toggled'); let btn = document.getElementById('btn-toggle-escalacao');
    if (el.style.display === 'none' || el.style.display === '') { el.style.display = 'block'; if(btn) { btn.innerHTML = '🙈 Ocultar Escalação das Equipes'; btn.setAttribute('aria-expanded', 'true'); } } else { el.style.display = 'none'; if(btn) { btn.innerHTML = '👁️ Mostrar Escalação das Equipes'; btn.setAttribute('aria-expanded', 'false'); } }
};

function formatarTempoCronometro(ms) { let totalSeg = Math.floor(ms / 1000); let min = Math.floor(totalSeg / 60); let seg = totalSeg % 60; return String(min).padStart(2, '0') + ':' + String(seg).padStart(2, '0'); }

function salvarEstadoCronometro() { try { localStorage.setItem('baba_cronometro', JSON.stringify({ rodando: window.cronometroRodando, inicio: window.cronometroInicioTimestamp, acumulado: window.cronometroAcumuladoMs })); } catch(e) {} }

function atualizarDisplayCronometro() {
    let display = document.getElementById('cronometro-display'); let btn = document.getElementById('btn-cronometro-toggle'); if (!display) return;
    let decorrido = window.cronometroAcumuladoMs + (window.cronometroRodando && window.cronometroInicioTimestamp ? (Date.now() - window.cronometroInicioTimestamp) : 0);
    display.innerText = formatarTempoCronometro(decorrido);
    if (btn) btn.innerHTML = window.cronometroRodando ? '⏸️ Pausar' : '▶️ Iniciar';
}

function iniciarPausarCronometro() {
    if (window.cronometroRodando) {
        window.cronometroAcumuladoMs += Date.now() - window.cronometroInicioTimestamp; window.cronometroInicioTimestamp = null; window.cronometroRodando = false;
        if (window.cronometroIntervalId) { clearInterval(window.cronometroIntervalId); window.cronometroIntervalId = null; }
    } else {
        window.cronometroInicioTimestamp = Date.now(); window.cronometroRodando = true;
        window.cronometroIntervalId = setInterval(atualizarDisplayCronometro, 1000);
    }
    atualizarDisplayCronometro(); salvarEstadoCronometro();
}

function zerarCronometro() {
    if (window.cronometroIntervalId) { clearInterval(window.cronometroIntervalId); window.cronometroIntervalId = null; }
    window.cronometroRodando = false; window.cronometroInicioTimestamp = null; window.cronometroAcumuladoMs = 0;
    atualizarDisplayCronometro(); salvarEstadoCronometro();
}

function restaurarEstadoCronometro() {
    try {
        let salvo = JSON.parse(localStorage.getItem('baba_cronometro')); if (!salvo) return;
        window.cronometroAcumuladoMs = salvo.acumulado || 0;
        if (salvo.rodando && salvo.inicio) { window.cronometroInicioTimestamp = salvo.inicio; window.cronometroRodando = true; window.cronometroIntervalId = setInterval(atualizarDisplayCronometro, 1000); }
    } catch(e) {}
    atualizarDisplayCronometro();
}

function renderizarSumula() {
    const container = document.getElementById('container-sumula'); const aviso = document.getElementById('aviso-sem-sorteio'); const dataLabel = document.getElementById('data-rodada-label'); const instrucoes = document.getElementById('texto-instrucoes-sumula');
    let hasValidMatch = window.jogosDaRodada.some(j => j.tipo !== 'modo');
    if((!window.timesSorteadosObjs || window.timesSorteadosObjs.length === 0) && !hasValidMatch) { if(container) container.style.display = 'none'; if(aviso) aviso.style.display = 'block'; if(dataLabel) dataLabel.innerText = ""; if(instrucoes) instrucoes.style.display = 'none'; return; }
    if(aviso) aviso.style.display = 'none'; if(container) container.style.display = 'block'; if(instrucoes) instrucoes.style.display = window.partidaSalva ? 'none' : 'block'; if(window.codigoAcessoAtual) exibirBoxCodigoSorteio(window.codigoAcessoAtual);
    if(dataLabel) { let dataExibicao = window.dataPartidaAtual || new Date().toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'}); dataLabel.innerText = `📅 Data da Rodada: ${escapeHTML(dataExibicao)}`; }
    if (window.timesSorteadosObjs && window.timesSorteadosObjs.length > 0 && window.filaEquipes.length === 0 && !window.partidaSalva) {
        if(window.modoCompeticaoAtual === 'torneio') { atualizarFilaTorneio(); } else { window.filaEquipes = window.timesSorteadosObjs.map(t => t.id); }
    }
    if (window.timesSorteadosObjs && window.timesSorteadosObjs.length > 0) { atualizarSelectsEquipes(); renderizarEscalacaoPublicaSumula(); }
    atualizarFilaUI(); atualizarPlacarTempUI(); atualizarListaJogosDaRodada();
}

function getQtdAtualTime(t) { let coringasTime = (t.coringas && t.coringas.length > 0) ? t.coringas : ((window.coringasAtivos && window.coringasAtivos[t.id]) ? window.coringasAtivos[t.id] : []); return t.jogadores.length + coringasTime.length; }

function alertaTimeIncompletoHtml(t, tamanhoIdeal, urgente) {
    let qtdAtual = getQtdAtualTime(t); if (window.isModoPublico || qtdAtual >= tamanhoIdeal) return '';
    let cor = urgente ? 'var(--danger)' : 'var(--warning)'; let tintVar = urgente ? 'var(--tint-danger)' : 'var(--tint-warning)'; let borda = urgente ? 'rgba(239,68,68,0.35)' : 'rgba(245,158,11,0.4)';
    return `<div style="background: ${tintVar}; border: 1px solid ${borda}; color: ${cor}; font-size: 13px; font-weight: 700; padding: 10px; border-radius: 8px; margin-bottom: 10px; display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap;">⚠️ ${escapeHTML(t.nome)} está com ${qtdAtual}/${tamanhoIdeal} jogadores<button onclick="sortearCoringasFila(${t.id})" style="background:${cor}; color:white; border:none; padding:6px 10px; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer;">🎭 Sortear Coringa</button></div>`;
}

function textoSorteioEmpate(jogo) {
    let primeiro = jogo.sorteio_empate === jogo.equipe_a_id ? jogo.equipe_a_nome : jogo.equipe_b_nome; let segundo = jogo.sorteio_empate === jogo.equipe_a_id ? jogo.equipe_b_nome : jogo.equipe_a_nome;
    if (jogo.criterio_empate === 'menos_jogos') {
        let n = (id) => (jogo.jogos_no_dia || {})[id]; let idSegundo = jogo.sorteio_empate === jogo.equipe_a_id ? jogo.equipe_b_id : jogo.equipe_a_id;
        return `⚖️ Empate — jogou menos hoje: <strong>${escapeHTML(primeiro)}</strong> (${n(jogo.sorteio_empate)}) volta antes do <strong>${escapeHTML(segundo)}</strong> (${n(idSegundo)})`;
    }
    return `🎲 Empate — sorteio (50% / 50%): <strong>${escapeHTML(primeiro)}</strong> volta antes do <strong>${escapeHTML(segundo)}</strong>`;
}

function atualizarFilaUI() {
    atualizarTabelaTorneio();
    const containerFila = document.getElementById('container-status-fila'); if(!containerFila) return;
    if(window.partidaSalva === true || !window.timesSorteadosObjs || window.timesSorteadosObjs.length === 0) { containerFila.style.display = 'none'; return; }
    if (window.modoCompeticaoAtual === 'bavi' && baviEncerrado()) {
        let c = getCampeaoBavi();
        containerFila.innerHTML = `<div style="background: var(--tint-warning); border: 1px solid rgba(245,158,11,0.4); border-radius: 12px; padding: 15px; margin-bottom: 20px; text-align:center;"><div style="font-size: 13px; font-weight: 800; color: var(--warning); text-transform: uppercase;">⚔️ BAVI encerrado</div><div style="font-size: 18px; font-weight: 900; color: var(--dark); margin-top: 6px;">${escapeHTML(c.jogo.equipe_a_nome)} ${c.placar} ${escapeHTML(c.jogo.equipe_b_nome)}</div><div style="font-size: 15px; font-weight: 800; color: var(--supabase); margin-top: 6px;">🏆 Campeão: ${escapeHTML(c.nome)}${c.penaltis ? ' (pênaltis)' : ''}</div></div>`;
        containerFila.style.display = 'block'; return;
    }
    if(window.filaEquipes.length === 0) {
        if (torneioEncerrado()) { containerFila.innerHTML = `<div style="background: var(--tint-warning); border: 1px solid rgba(245,158,11,0.4); border-radius: 12px; padding: 15px; margin-bottom: 20px; text-align:center;"><div style="font-size: 15px; font-weight: 800; color: var(--warning); text-transform: uppercase;">🏆 Torneio encerrado</div><div style="font-size: 12px; color: var(--text-muted); margin-top: 6px;">${window.isModoPublico ? 'Não há mais jogos definidos.' : 'Não há mais jogos definidos. Para guardar tudo, use "Finalizar Baba e Salvar Dados".'}</div></div>`; containerFila.style.display = 'block'; } 
        else { containerFila.style.display = 'none'; }
        return;
    }
    let timeA = window.timesSorteadosObjs.find(t => t.id === window.filaEquipes[0]); let timeB = window.timesSorteadosObjs.find(t => t.id === window.filaEquipes[1]); let proximoTime = window.timesSorteadosObjs.find(t => t.id === window.filaEquipes[2]); let restantesFila = window.filaEquipes.slice(3).map(id => window.timesSorteadosObjs.find(t => t.id === id)?.nome).filter(Boolean);
    let tamanhoIdeal = getTamanhoIdealTime();
    
    let html = `<div style="background: var(--white); border: 1px solid var(--border); border-radius: 12px; padding: 15px; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.02); text-align:center;">`;
    
    if(window.modoCompeticaoAtual === 'bavi') { html += `<div style="font-size: 13px; font-weight: 800; color: white; background: var(--warning); padding: 5px 12px; border-radius: 12px; margin-bottom: 12px; display: inline-block; text-transform: uppercase; letter-spacing: 0.5px;">⚔️ BAVI — partida única</div>`; }
    if(window.modoCompeticaoAtual === 'torneio' && window.faseTorneioTexto) { html += `<div style="font-size: 13px; font-weight: 800; color: white; background: var(--warning); padding: 5px 12px; border-radius: 12px; margin-bottom: 12px; display: inline-block; text-transform: uppercase; letter-spacing: 0.5px; text-shadow: 0px 1px 2px rgba(0,0,0,0.2); box-shadow: 0 2px 4px rgba(0,0,0,0.1);">${window.faseTorneioTexto}</div>`; }

    // Se a última partida terminou empatada, mostra a todos como o sorteio definiu a fila.
    let ultimoJogo = window.jogosDaRodada.filter(j => j.tipo !== 'ajuste' && j.tipo !== 'modo').pop();
    if (ultimoJogo && ultimoJogo.sorteio_empate !== undefined && ultimoJogo.sorteio_empate !== null) { html += `<div style="font-size: 12px; color: var(--text-muted); background: var(--light); border: 1px dashed var(--border); border-radius: 8px; padding: 8px; margin-bottom: 12px;">${textoSorteioEmpate(ultimoJogo)}</div>`; }

    if (timeA && timeB) {
        html += `<div style="font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; margin-bottom: 5px; display: flex; align-items: center; justify-content: center; gap: 5px;">⚡ Em Quadra Agora</div><div class="status-confronto"><span class="nome-time">${escapeHTML(timeA.nome)}</span><span class="vs">vs</span><span class="nome-time">${escapeHTML(timeB.nome)}</span></div>`;
        html += alertaTimeIncompletoHtml(timeA, tamanhoIdeal, true); html += alertaTimeIncompletoHtml(timeB, tamanhoIdeal, true);
    }
    if (proximoTime) { html += `<div style="font-size: 11px; font-weight: 700; color: var(--primary); text-transform: uppercase; margin-bottom: 5px; display: flex; align-items: center; justify-content: center; gap: 5px;">⏳ Próxima Equipe</div><div style="font-size: clamp(13px, 4vw, 16px); font-weight: 800; color: var(--primary); background: var(--tint-primary); padding: 10px 8px; border-radius: 8px; margin-bottom: 12px; white-space: nowrap;">🚀 ${escapeHTML(proximoTime.nome)}</div>`;
        html += alertaTimeIncompletoHtml(proximoTime, tamanhoIdeal, false);
    }
    if (restantesFila.length > 0) { html += `<div style="font-size: 11px; font-weight: 600; color: var(--text-muted); margin-bottom: 4px;">Aguardando na Fila:</div><div class="status-fila-lista">${restantesFila.map(n => `<span class="nome-time">${escapeHTML(n)}</span>`).join('<span>➔</span>')}</div>`; }
    html += `</div>`; containerFila.innerHTML = html; containerFila.style.display = 'block';
}

function renderizarEscalacaoPublicaSumula() {
    const containerEscalacao = document.getElementById('lista-escalacao-publica'); if(!containerEscalacao) return; let htmlEscalacao = ""; let tamanhoIdeal = getTamanhoIdealTime();
    let coringasEmprestadosIds = []; window.timesSorteadosObjs.forEach(t => { let cList = t.coringas || (window.coringasAtivos && window.coringasAtivos[t.id]) || []; cList.forEach(c => { if(c.jogador && c.jogador.id) coringasEmprestadosIds.push(c.jogador.id); }); });
            
    window.timesSorteadosObjs.forEach((t) => {
        let emoji = emojisTimes[coresTimes.indexOf(t.corBase)] || '⚽'; let corHex = getCorHex(t.corBase); let coringasTime = (t.coringas && t.coringas.length > 0) ? t.coringas : ((window.coringasAtivos && window.coringasAtivos[t.id]) ? window.coringasAtivos[t.id] : []); let qtdAtual = t.jogadores.length + coringasTime.length;
        let forcaTime = t.jogadores.reduce((acc, j) => acc + (Number(j.nivel)||3), 0) + coringasTime.reduce((acc, c) => acc + (Number(c.jogador.nivel)||3), 0);
        
        let html = `<div class="team" style="border-top-color: ${corHex}; position:relative;"><div style="display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between; gap:6px; margin-bottom:10px;"><div style="display:flex; align-items:center; gap:5px; min-width:0; flex:1 1 auto;"><span style="font-size:18px; flex-shrink:0;">${emoji}</span><input type="text" value="${escapeHTML(t.nome)}" onchange="atualizarNomeTime(${t.id}, this.value)" class="input-nome-time" placeholder="Nome do Time" style="color: ${corHex}; width:auto; font-weight:bold; flex:1 1 50px; min-width:0;" ${window.isModoPublico ? 'disabled' : ''}><span class="hidden-public" style="font-size:10px; background:var(--light); padding:3px 6px; border-radius:10px; border:1px solid var(--border); color:var(--text-muted); font-weight:bold; flex-shrink:0;" title="Soma do Nível Técnico">⭐ Força: ${forcaTime}</span></div>`;
        if(!window.isModoPublico && !window.partidaSalva) { let btnCoringaHtml = `<button onclick="sortearCoringasFila(${t.id})" class="btn-coringa-fila" style="background:var(--primary); color:white; border:none; padding:6px 10px; border-radius:4px; font-size:11px; cursor:pointer; font-weight:bold; flex-shrink:0; white-space:nowrap;">🎭 Coringa</button>`; if(qtdAtual < tamanhoIdeal && window.modoCompeticaoAtual !== 'bavi') { html += btnCoringaHtml; } }
        html += `</div><button type="button" class="btn-ver-campo" onclick="abrirTimeCampo(${t.id})">⚽ Ver em campo</button><ul>`;
        if (window.modoCompeticaoAtual === 'bavi') { html += listaEscalacaoBavi(t); } else {
        t.jogadores.forEach(j => { if(coringasEmprestadosIds.includes(j.id)) return; let posAbbr = posMap[j.posicao] || j.posicao; html += `<li><strong>${escapeHTML(j.nome)}</strong> ${j.posicao!=='Linha'?`<span class="badge badge-posicao" style="display:inline-block; min-width:32px; text-align:center; font-size:9px;">${posAbbr}</span>`:''}</li>`; }); 
        coringasTime.forEach(c => { let posAbbr = posMap[c.jogador.posicao] || c.jogador.posicao; let btnRecusou = (!window.isModoPublico && !window.partidaSalva) ? `<button onclick="recusarCoringa(${t.id}, '${escapeJS(String(c.jogador.id))}')" style="float:right; width:auto; margin:0 4px 0 0; padding:2px 8px; font-size:10px; background:var(--white); color:var(--danger); border:1px solid var(--danger); border-radius:4px;">✖ Recusou</button>` : ''; html += `<li style="color: var(--primary); background: var(--tint-primary); margin-left: -5px; padding-left: 5px; border-radius: 4px;">${btnRecusou}<strong>🎭 ${escapeHTML(c.jogador.nome)}</strong> <span style="font-size:10px;">(do ${escapeHTML(c.timeOriginalNome)})</span> ${c.jogador.posicao!=='Linha'?`<span class="badge badge-posicao" style="display:inline-block; min-width:32px; text-align:center; font-size:9px;">${posAbbr}</span>`:''}</li>`; });
        }
        htmlEscalacao += html + `</ul></div>`;
    });
    
    if (window.reservasSorteados && window.reservasSorteados.length > 0) { let htmlRes = `<div class="team team-reservas"><h3 style="padding:5px; font-size:15px;">Reservas (Inativos)</h3><ul>`; window.reservasSorteados.forEach(j => htmlRes += `<li><strong>${escapeHTML(j.nome)}</strong> ${j.isDM ? '<span style="color:var(--danger); font-size:11px; font-weight:bold;">[DM]</span>' : ''}</li>`); htmlEscalacao += htmlRes + `</ul></div>`; }
    containerEscalacao.innerHTML = htmlEscalacao;
}

function atualizarCoringasUI() { renderizarEscalacaoPublicaSumula(); }

// BAVI: escalação de um time em "Em campo" e "Banco". O organizador troca com "Sai" / "Entra"; quem acompanha pelo código só vê.
function listaEscalacaoBavi(t) {
    let tamanhoIdeal = getTamanhoIdealTime(); let podeTrocar = !window.isModoPublico && !window.partidaSalva;
    let emCampo = t.jogadores.filter(j => j.emCampo !== false); let banco = t.jogadores.filter(j => j.emCampo === false);
    const item = (j, acao) => { let posAbbr = posMap[j.posicao] || j.posicao; let btn = podeTrocar ? `<button onclick="substituirBavi(${t.id}, '${escapeJS(String(j.id))}')" style="float:right; width:auto; margin:0 4px 0 0; padding:2px 8px; font-size:10px; background:var(--white); color:${acao === 'sai' ? 'var(--danger)' : 'var(--supabase)'}; border:1px solid ${acao === 'sai' ? 'var(--danger)' : 'var(--supabase)'}; border-radius:4px;">${acao === 'sai' ? '⬇ Sai' : '⬆ Entra'}</button>` : ''; return `<li style="${acao === 'entra' ? 'color:var(--text-muted);' : ''}">${btn}<strong>${escapeHTML(j.nome)}</strong> ${j.posicao !== 'Linha' ? `<span class="badge badge-posicao" style="display:inline-block; min-width:32px; text-align:center; font-size:9px;">${posAbbr}</span>` : ''}</li>`; };
    let corContagem = emCampo.length === tamanhoIdeal ? 'var(--supabase)' : 'var(--danger)';
    let html = `<li style="font-size:11px; font-weight:800; text-transform:uppercase; color:${corContagem}; border-bottom:none; padding-bottom:2px;">🟢 Em campo (${emCampo.length}/${tamanhoIdeal})${emCampo.length > tamanhoIdeal ? ' — tire alguém' : emCampo.length < tamanhoIdeal ? ' — falta gente' : ''}</li>`;
    emCampo.forEach(j => html += item(j, 'sai'));
    if (banco.length > 0) { html += `<li style="font-size:11px; font-weight:800; text-transform:uppercase; color:var(--text-muted); border-bottom:none; padding:10px 0 2px;">🪑 Banco (${banco.length})</li>`; banco.forEach(j => html += item(j, 'entra')); }
    return html;
}
async function substituirBavi(idTime, idJogador) {
    let t = window.timesSorteadosObjs.find(x => x.id === idTime); let j = t && t.jogadores.find(x => String(x.id) === String(idJogador)); if (!j) return;
    j.emCampo = (j.emCampo === false); // banco → campo, campo → banco
    renderizarEscalacaoPublicaSumula(); salvarEstadoCompleto();
    await gravarPartida({ times_json: timesParaBanco() });
}

// Coringa que não quer jogar: sai do time (continua no time dele, sem ir para o DM) e já sorteia outro no lugar.
// Ele não é sorteado de novo até a próxima partida terminar.
async function recusarCoringa(idTime, idJogador) {
    let lista = (window.coringasAtivos && window.coringasAtivos[idTime]) || []; let c = lista.find(x => String(x.jogador.id) === String(idJogador)); if (!c) return;
    window.coringasAtivos[idTime] = lista.filter(x => x !== c);
    window.timesSorteadosObjs.forEach(t => { t.coringas = window.coringasAtivos[t.id] || []; });
    if (!window.coringasRecusaram) window.coringasRecusaram = []; window.coringasRecusaram.push(c.jogador.id);
    renderizarEscalacaoPublicaSumula(); salvarEstadoCompleto();
    let qtdAntes = window.coringasAtivos[idTime].length;
    await sortearCoringasFila(idTime);
    // Se não houve substituto (banco vazio), a saída do coringa ainda precisa chegar ao servidor (o sorteio já grava quando acha alguém).
    if ((window.coringasAtivos[idTime] || []).length === qtdAntes) await gravarPartida({ times_json: timesParaBanco() });
    renderizarEscalacaoPublicaSumula(); atualizarFilaUI();
}
// Botão "Recusou" dentro do aviso "Coringas Sorteados": fecha o aviso (como o "Continuar") e faz a troca.
function recusarCoringaPeloAviso(idTime, idJogador) {
    let btnContinuar = document.getElementById('modal-confirm-btn-primary'); if (btnContinuar) btnContinuar.click();
    setTimeout(() => recusarCoringa(idTime, idJogador), 300);
}

function atualizarSelectsEquipes() {
    let selA = document.getElementById('sumula_equipe_a'); let selB = document.getElementById('sumula_equipe_b'); if(!selA || !selB) return; let options = ''; window.timesSorteadosObjs.forEach((t) => { options += `<option value="${t.id}">${escapeHTML(t.nome)}</option>`; }); selA.innerHTML = options; selB.innerHTML = options;
    if (window.filaEquipes.length >= 2) { selA.value = window.filaEquipes[0]; selB.value = window.filaEquipes[1]; } 
    else if (selB.options.length > 1) { selA.selectedIndex = 0; selB.selectedIndex = 1; }
    atualizarNomesPlacar(); atualizarFilaUI();
}

function atualizarNomesPlacar() {
    [['sumula_equipe_a', 'placar-nome-a'], ['sumula_equipe_b', 'placar-nome-b']].forEach(([selId, nomeId]) => {
        let sel = document.getElementById(selId); let el = document.getElementById(nomeId); if (!sel || !el) return;
        el.textContent = (sel.options.length > 0 && sel.selectedIndex >= 0) ? sel.options[sel.selectedIndex].text : '—'; if (el.parentElement) el.parentElement.classList.toggle('longo', el.textContent.length > 19);
    });
}

function getPodioTorneio() {
    if (window.modoCompeticaoAtual !== 'torneio') return null;
    let validMatches = window.jogosDaRodada.filter(j => j.tipo !== 'ajuste' && j.tipo !== 'modo');
    let total = totalJogosTorneio(); if (validMatches.length < total) return null;
    const nomeDe = (id) => { let t = window.timesSorteadosObjs.find(x => x.id === id); return t ? t.nome : null; };
    let final = validMatches[total - 1]; let podio = { campeao: nomeDe(getVencedorJogo(final)), vice: nomeDe(getPerdedorJogo(final)), terceiro: null };
    if (torneioTemTerceiro()) podio.terceiro = nomeDe(getVencedorJogo(validMatches[8]));
    return podio;
}

function torneioEncerrado() { return getPodioTorneio() !== null; }

// Formato da rodada, gravado como primeiro item dos jogos ({ tipo: 'modo', modo: ... }); sem ele, Rei da Quadra.
function modoDosJogos(jogos) { let m = (jogos && jogos.length > 0 && jogos[0].tipo === 'modo') ? jogos[0].modo : null; return (m === 'torneio' || m === 'bavi') ? m : 'rei'; }
// BAVI: dois times definidos pelo organizador, uma partida só (empate vai para os pênaltis).
function baviEncerrado() { return window.modoCompeticaoAtual === 'bavi' && window.jogosDaRodada.some(j => j.tipo !== 'ajuste' && j.tipo !== 'modo'); }
function getCampeaoBavi() {
    if (!baviEncerrado()) return null;
    let jogo = window.jogosDaRodada.find(j => j.tipo !== 'ajuste' && j.tipo !== 'modo'); let id = getVencedorJogo(jogo); let t = window.timesSorteadosObjs.find(x => x.id === id);
    return t ? { nome: t.nome, placar: `${jogo.gols_a.length} x ${jogo.gols_b.length}`, penaltis: jogo.gols_a.length === jogo.gols_b.length, jogo } : null;
}
function competicaoEncerrada() { return torneioEncerrado() || baviEncerrado(); }

function getCampeaoTorneio() { let p = getPodioTorneio(); return p ? p.campeao : null; }

function limparGolsTemp(lado) { if(lado === 'A') { window.golsTempA = []; window.assistTempA = []; } else { window.golsTempB = []; window.assistTempB = []; } window.cartoesTemp = (window.cartoesTemp || []).filter(c => c.lado !== lado); atualizarPlacarTempUI(); salvarEstadoCompleto(); }

async function checarTimesCompletosParaJogo() {
    if (window.modoCompeticaoAtual === 'bavi') return true; // BAVI: times montados pelo organizador, sem coringa
    if(window.filaEquipes.length < 2) return true;
    let idA = window.filaEquipes[0]; let idB = window.filaEquipes[1]; let tA = window.timesSorteadosObjs.find(t=>t.id===idA); let tB = window.timesSorteadosObjs.find(t=>t.id===idB); if(!tA || !tB) return true;
    let tamanhoIdeal = getTamanhoIdealTime();
    let qA = tA.jogadores.length + (window.coringasAtivos[idA] ? window.coringasAtivos[idA].length : 0); let qB = tB.jogadores.length + (window.coringasAtivos[idB] ? window.coringasAtivos[idB].length : 0);
    
    if (qA < tamanhoIdeal || qB < tamanhoIdeal) {
        let nomes = []; if(qA < tamanhoIdeal) nomes.push(escapeHTML(tA.nome)); if(qB < tamanhoIdeal) nomes.push(escapeHTML(tB.nome));
        let querSortear = await customConfirm("⚠️ Partida Incompleta!", `A equipe <strong>${nomes.join(' e ')}</strong> está incompleta.<br><br>Sorteie o Coringa antes da bola rolar.`, "🎭 Ir Sortear Coringa", "⚠️ Forçar jogo incompleto", "var(--warning)");
        if (querSortear) { 
            let btnSanfona = document.getElementById('btn-toggle-escalacao'); let containerEsc = document.getElementById('container-escalacao-toggled');
            if (containerEsc && (containerEsc.style.display === 'none' || containerEsc.style.display === '')) toggleEscalacao();
            if (btnSanfona) btnSanfona.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return false; 
        } 
        return true; 
    } return true;
}

async function abrirModalGol(lado) {
    if (!(await checarTimesCompletosParaJogo())) return; 
    let selEq = document.getElementById(lado === 'A' ? 'sumula_equipe_a' : 'sumula_equipe_b'); if(!selEq) return alert("Erro: Caixa de equipe não encontrada na tela.");
    const selTimeId = parseInt(selEq.value); if(isNaN(selTimeId)) return alert("Nenhuma equipe em quadra! Gere o sorteio primeiro.");
    const timeObj = window.timesSorteadosObjs.find(t => t.id === selTimeId); if(!timeObj) return alert("Erro: Equipe não encontrada na memória do jogo.");
    const containerJogadores = document.getElementById('lista-jogadores-gol'); if(!containerJogadores) return alert("Lista de jogadores do modal não encontrada.");
    
    let titMod = document.getElementById('titulo-modal-gol'); if(titMod) titMod.innerText = `Gol do(a) ${timeObj.nome}`; textoFecharModalGol('Cancelar');
    let htmlBotoes = ""; let jogadoresTime = [...timeObj.jogadores].sort((a,b) => (a.emCampo === false) - (b.emCampo === false) || (a.nome||"").localeCompare(b.nome||""));
    jogadoresTime.forEach(j => { let banco = window.modoCompeticaoAtual === 'bavi' && j.emCampo === false; htmlBotoes += `<button class="btn-jogador-gol" ${banco ? 'style="opacity:0.6;"' : ''} onclick="registrarGol('${lado}', '${escapeJS(j.nome)}', ${selTimeId})">⚽ ${escapeHTML(j.nome)}${banco ? ' (banco)' : ''}</button>`; });

    let coringasTime = (timeObj.coringas && timeObj.coringas.length > 0) ? timeObj.coringas : ((window.coringasAtivos && window.coringasAtivos[selTimeId]) ? window.coringasAtivos[selTimeId] : []);
    coringasTime.forEach(c => { htmlBotoes += `<button class="btn-jogador-gol" style="background: var(--tint-primary); color:var(--primary); border-color:var(--primary);" onclick="registrarGol('${lado}', '${escapeJS(c.jogador.nome)}', ${selTimeId})">🎭 ${escapeHTML(c.jogador.nome)} (Coringa)</button>`; });
    htmlBotoes += `<button class="btn-jogador-gol" style="background: var(--tint-danger); color:var(--danger); border-color:var(--danger);" onclick="registrarGol('${lado}', 'Gol Contra')">⚠️ Gol Contra</button>`;
    
    containerJogadores.innerHTML = htmlBotoes; let modGol = document.getElementById('modal-gol'); if(modGol) modGol.style.display = 'flex'; else alert("Janela do Gol não encontrada no HTML!");
}

function fecharModalGol() { let modGol = document.getElementById('modal-gol'); if(modGol) modGol.style.display = 'none'; }
function registrarGol(lado, nomeJogador, idTime) {
    // O gol já fica valendo; depois pergunta a assistência (fechar a janela = gol sem assistência).
    let gols = lado === 'A' ? window.golsTempA : window.golsTempB; let assist = garantirAssistTemp(lado);
    gols.push(nomeJogador); assist.push(null); fecharModalGol(); atualizarPlacarTempUI(); salvarEstadoCompleto();
    if (nomeJogador !== 'Gol Contra') perguntarAssistencia(lado, gols.length - 1, nomeJogador, idTime);
}
function garantirAssistTemp(lado) {
    let k = lado === 'A' ? 'assistTempA' : 'assistTempB'; let gols = lado === 'A' ? window.golsTempA : window.golsTempB;
    if (!Array.isArray(window[k])) window[k] = []; while (window[k].length < gols.length) window[k].push(null); window[k].length = gols.length; return window[k];
}
function jogadoresDoTimeEmQuadra(idTime) {
    let t = window.timesSorteadosObjs.find(x => x.id === idTime); if (!t) return [];
    let lista = t.jogadores.map(j => ({ nome: j.nome, banco: window.modoCompeticaoAtual === 'bavi' && j.emCampo === false, coringa: false }));
    let cor = (t.coringas && t.coringas.length) ? t.coringas : ((window.coringasAtivos && window.coringasAtivos[idTime]) || []);
    cor.forEach(c => lista.push({ nome: c.jogador.nome, banco: false, coringa: true }));
    return lista.sort((a, b) => (a.banco - b.banco) || a.nome.localeCompare(b.nome));
}
function perguntarAssistencia(lado, indice, autor, idTime) {
    let cont = document.getElementById('lista-jogadores-gol'); let tit = document.getElementById('titulo-modal-gol'); if (!cont) return;
    if (tit) tit.innerText = `Assistência para ${autor}?`; textoFecharModalGol('Pular (sem assistência)');
    let html = `<button class="btn-jogador-gol" style="text-align:center;" onclick="definirAssistencia('${lado}', ${indice}, null)">Sem assistência</button>`;
    jogadoresDoTimeEmQuadra(idTime).filter(j => j.nome !== autor).forEach(j => { html += `<button class="btn-jogador-gol" ${j.banco ? 'style="opacity:0.6;"' : ''} onclick="definirAssistencia('${lado}', ${indice}, '${escapeJS(j.nome)}')">🅰️ ${escapeHTML(j.nome)}${j.coringa ? ' (Coringa)' : ''}${j.banco ? ' (banco)' : ''}</button>`; });
    cont.innerHTML = html; let m = document.getElementById('modal-gol'); if (m) m.style.display = 'flex';
}
function textoFecharModalGol(t) { let b = document.getElementById('btn-fechar-modal-gol'); if (b) b.innerText = t; }
function definirAssistencia(lado, indice, nome) { let a = garantirAssistTemp(lado); if (indice < a.length) a[indice] = nome; fecharModalGol(); atualizarPlacarTempUI(); salvarEstadoCompleto(); }

// Cartões da partida em andamento
const EMOJI_CARTAO = { amarelo: '🟨', azul: '🟦', vermelho: '🟥' };
function abrirModalCartao() {
    let cont = document.getElementById('lista-jogadores-gol'); let tit = document.getElementById('titulo-modal-gol'); if (!cont) return;
    let ids = ['A', 'B'].map(l => parseInt((document.getElementById(l === 'A' ? 'sumula_equipe_a' : 'sumula_equipe_b') || {}).value));
    if (ids.some(isNaN)) return alert("Nenhuma equipe em quadra! Gere o sorteio primeiro.");
    if (tit) tit.innerText = 'Qual cartão?'; textoFecharModalGol('Cancelar');
    cont.innerHTML = [['amarelo', '🟨 Amarelo'], ['azul', '🟦 Azul (2 min)'], ['vermelho', '🟥 Vermelho']].map(([c, r]) => `<button class="btn-jogador-gol" onclick="escolherJogadorCartao('${c}')">${r}</button>`).join('');
    let m = document.getElementById('modal-gol'); if (m) m.style.display = 'flex';
}
function escolherJogadorCartao(cor) {
    let cont = document.getElementById('lista-jogadores-gol'); let tit = document.getElementById('titulo-modal-gol'); if (!cont) return;
    if (tit) tit.innerText = `${EMOJI_CARTAO[cor]} Cartão para quem?`; let html = '';
    ['A', 'B'].forEach(l => {
        let id = parseInt(document.getElementById(l === 'A' ? 'sumula_equipe_a' : 'sumula_equipe_b').value); let t = window.timesSorteadosObjs.find(x => x.id === id); if (!t) return;
        html += `<div style="font-size:12px; font-weight:700; color:var(--gold); text-transform:uppercase; letter-spacing:.08em; margin:4px 0 0;">${escapeHTML(t.nome)}</div>`;
        jogadoresDoTimeEmQuadra(id).forEach(j => { html += `<button class="btn-jogador-gol" onclick="registrarCartao('${l}', '${cor}', '${escapeJS(j.nome)}')">${escapeHTML(j.nome)}${j.coringa ? ' (Coringa)' : ''}${j.banco ? ' (banco)' : ''}</button>`; });
    });
    cont.innerHTML = html;
}
function registrarCartao(lado, cor, nome) { if (!Array.isArray(window.cartoesTemp)) window.cartoesTemp = []; window.cartoesTemp.push({ lado, cor, nome }); fecharModalGol(); atualizarPlacarTempUI(); salvarEstadoCompleto(); }
function removerCartaoTemp(i) { (window.cartoesTemp || []).splice(i, 1); atualizarPlacarTempUI(); salvarEstadoCompleto(); }
function removerGolTemp(lado, index) { garantirAssistTemp(lado).splice(index, 1); if(lado === 'A') window.golsTempA.splice(index, 1); else window.golsTempB.splice(index, 1); atualizarPlacarTempUI(); salvarEstadoCompleto(); }

function atualizarPlacarTempUI() {
    let placA = document.getElementById('placar-num-a'); if(placA) placA.innerText = window.golsTempA.length; 
    let placB = document.getElementById('placar-num-b'); if(placB) placB.innerText = window.golsTempB.length;
    const itemGol = (lado, nome, i) => { let a = garantirAssistTemp(lado)[i]; return `<div class="item-gol-arena">${escapeHTML(nome)}${a ? ` <span style="opacity:.65;">(🅰️ ${escapeHTML(a)})</span>` : ''} <span class="remover-gol-btn-arena" onclick="removerGolTemp('${lado}', ${i})">x</span></div>`; };
    const itensCartao = (lado) => (window.cartoesTemp || []).map((c, i) => c.lado === lado ? `<div class="item-gol-arena">${EMOJI_CARTAO[c.cor] || ''} ${escapeHTML(c.nome)} <span class="remover-gol-btn-arena" onclick="removerCartaoTemp(${i})">x</span></div>` : '').join('');
    let htmlA = ''; window.golsTempA.forEach((nome, i) => htmlA += itemGol('A', nome, i)); htmlA += itensCartao('A'); 
    let listA = document.getElementById('lista-gols-a'); if(listA) listA.innerHTML = htmlA || '<span style="opacity:0.5;">Nenhum gol</span>';
    let htmlB = ''; window.golsTempB.forEach((nome, i) => htmlB += itemGol('B', nome, i)); htmlB += itensCartao('B'); 
    let listB = document.getElementById('lista-gols-b'); if(listB) listB.innerHTML = htmlB || '<span style="opacity:0.5;">Nenhum gol</span>';
}
function formatarGolsResumo(golsArray) { if(!golsArray || golsArray.length === 0) return ''; let contagem = {}; golsArray.forEach(g => { contagem[g] = (contagem[g] || 0) + 1; }); return Object.entries(contagem).map(([nome, qtd]) => qtd > 1 ? `${escapeHTML(nome)} (${qtd})` : escapeHTML(nome)).join(', '); }

async function adicionarJogoNaSumula() {
    if (baviEncerrado()) return await customAlert("🏆 BAVI encerrado", `A partida do BAVI já foi registrada.<br><br>Para corrigir, exclua a partida no histórico e registre de novo. Para guardar tudo, use "Finalizar Baba e Salvar Dados".`, "Entendi", "var(--primary)");
    if (torneioEncerrado()) return await customAlert("🏆 Torneio encerrado", `Todos os jogos do torneio já foram disputados.<br><br>Não há mais jogos definidos. Use "Finalizar Baba e Salvar Dados" para guardar tudo.`, "Entendi", "var(--primary)");
    if (!(await checarTimesCompletosParaJogo())) return; 
    
    let selA = document.getElementById('sumula_equipe_a'); let selB = document.getElementById('sumula_equipe_b'); if(!selA || !selB) return;
    let idA = parseInt(selA.value); let idB = parseInt(selB.value); if(idA === idB) return alert("As equipes devem ser diferentes!");
    let gaList = [...window.golsTempA]; let gbList = [...window.golsTempB]; let ga = gaList.length; let gb = gbList.length;
    let nomeA = window.timesSorteadosObjs.find(t=>t.id === idA).nome; let nomeB = window.timesSorteadosObjs.find(t=>t.id === idB).nome;

    let msgConf = `Confirmar o encerramento da partida?<br><br><span style="font-size:18px; font-weight:900; color:var(--dark);">${escapeHTML(nomeA)} ${ga} x ${gb} ${escapeHTML(nomeB)}</span>`;
    let querConfirmar = await customConfirm("⚽ Fim de Jogo", msgConf, "✔️ Confirmar Placar", "Cancelar", "var(--supabase)");
    if (!querConfirmar) return;

    let btnConfirmar = document.querySelector('button[onclick="adicionarJogoNaSumula()"]'); let textoOriginal = "";
    if(btnConfirmar) { textoOriginal = btnConfirmar.innerText; btnConfirmar.innerText = "⏳ Salvando..."; btnConfirmar.disabled = true; btnConfirmar.style.opacity = "0.6"; }

    try {
        let isEmpate = (ga === gb); let vencedorPenaltisId = null;
        let validMatchesCount = window.jogosDaRodada.filter(j => j.tipo !== 'ajuste' && j.tipo !== 'modo').length;
        let isMataMata = (window.modoCompeticaoAtual === 'torneio' && validMatchesCount >= 6);
        let isFinal = (window.modoCompeticaoAtual === 'torneio' && validMatchesCount === totalJogosTorneio() - 1) || window.modoCompeticaoAtual === 'bavi';
        let vantagemVencedorId = null;

        if (isEmpate && isFinal) {
            // Só a final (e o BAVI, que é partida única) vai para os pênaltis.
            vencedorPenaltisId = await perguntarVencedorPenaltis(idA, nomeA, idB, nomeB);
            isEmpate = false; 
        } else if (isEmpate && isMataMata) {
            // Semifinais e 3º lugar: empate se resolve pela vantagem da pontuação da fase de grupos.
            vantagemVencedorId = getVantagemPontuacao(idA, idB); isEmpate = false;
            let nomeVantagem = escapeHTML(vantagemVencedorId === idA ? nomeA : nomeB);
            let consequencia = (validMatchesCount === 8 && torneioTemTerceiro()) ? 'fica com o 3º lugar' : 'avança para a próxima fase';
            await customAlert("⚖️ Empate", `Pela vantagem da pontuação na fase de grupos, o <strong>${nomeVantagem}</strong> ${consequencia}.`, "Entendi", "var(--primary)");
        }

        window.jogosDaRodada.push({ equipe_a_id: idA, equipe_a_nome: nomeA, gols_a: gaList, equipe_b_id: idB, equipe_b_nome: nomeB, gols_b: gbList, penaltis_vencedor: vencedorPenaltisId, vantagem_vencedor: vantagemVencedorId,
            // quem estava em quadra em cada time neste jogo (para lançar cartão depois, mesmo que os times mudem)
            escalacao_a: jogadoresDoTimeEmQuadra(idA).map(x => x.nome), escalacao_b: jogadoresDoTimeEmQuadra(idB).map(x => x.nome) });
        { let jg = window.jogosDaRodada[window.jogosDaRodada.length - 1]; let aA = [...garantirAssistTemp('A')]; let aB = [...garantirAssistTemp('B')];
          if (aA.some(x => x) || aB.some(x => x)) { jg.assist_a = aA; jg.assist_b = aB; }
          let cts = (window.cartoesTemp || []).map(c => ({ nome: c.nome, cor: c.cor, time: c.lado === 'A' ? idA : idB })); if (cts.length) jg.cartoes = cts; }

        // Guarda quem jogou de coringa nesta partida, para o próximo sorteio evitar repetir os mesmos jogadores.
        window.coringasUltimaPartida = [...((window.coringasAtivos && window.coringasAtivos[idA]) || []), ...((window.coringasAtivos && window.coringasAtivos[idB]) || [])].map(c => c.jogador.id);
        if (!window.coringasContagem) window.coringasContagem = {}; window.coringasUltimaPartida.forEach(id => { window.coringasContagem[id] = (window.coringasContagem[id] || 0) + 1; });
        window.coringasRecusaram = []; // terminada a partida, quem recusou volta a poder ser sorteado
        
        let artilheiros = {};
        window.jogosDaRodada.forEach(jogo => {
            if(jogo.tipo === 'ajuste') { artilheiros[jogo.jogador] = (artilheiros[jogo.jogador] || 0) + jogo.gols; } 
            else if (jogo.tipo !== 'modo') { jogo.gols_a.forEach(nome => { if(nome !== 'Gol Contra') artilheiros[nome] = (artilheiros[nome] || 0) + 1; }); jogo.gols_b.forEach(nome => { if(nome !== 'Gol Contra') artilheiros[nome] = (artilheiros[nome] || 0) + 1; }); }
        });

        if (window.modoCompeticaoAtual === 'torneio') {
            if (window.coringasAtivos) { [idA, idB].forEach(id => { if (window.coringasAtivos[id]) delete window.coringasAtivos[id]; }); window.timesSorteadosObjs.forEach(t => { t.coringas = window.coringasAtivos[t.id] || []; }); }
            atualizarFilaTorneio();
        } else if (window.modoCompeticaoAtual === 'bavi') {
            // Partida única: a fila não muda e não há coringa.
        } else {
            window.filaEquipes = window.filaEquipes.filter(id => id !== idA && id !== idB);
            let idWinner = null; let idLoser = null; 

            if (ga > gb || vencedorPenaltisId === idA) { window.filaEquipes.unshift(idA); window.filaEquipes.push(idB); idWinner = idA; idLoser = idB; } 
            else if (gb > ga || vencedorPenaltisId === idB) { window.filaEquipes.unshift(idB); window.filaEquipes.push(idA); idWinner = idB; idLoser = idA; } 
            else {
                // Empate: sorteio puro (cara ou coroa, 50% para cada), sem nenhum outro critério.
                let caraOuCoroa = Math.random() < 0.5; let pFim = caraOuCoroa ? idA : idB; let sFim = caraOuCoroa ? idB : idA; window.filaEquipes.push(pFim, sFim);
                // Transparência: o resultado do sorteio fica gravado na partida e aparece para todos (fila e histórico).
                let jogoAtual = window.jogosDaRodada[window.jogosDaRodada.length - 1]; jogoAtual.sorteio_empate = pFim; jogoAtual.criterio_empate = 'sorteio';
                let nomePfim = escapeHTML(window.timesSorteadosObjs.find(t=>t.id === pFim).nome); let nomeSfim = escapeHTML(window.timesSorteadosObjs.find(t=>t.id === sFim).nome);
                await customAlert("⚖️ EMPATE!", `As duas equipes saem da quadra.<br><br>Sorteio da fila (cara ou coroa, 50% para cada): o <strong>${nomePfim}</strong> volta para a quadra antes do <strong>${nomeSfim}</strong>.<br><br><span style="font-size:12px; color:var(--text-muted);">O resultado fica registrado na súmula e visível para os jogadores.</span>`, "Continuar", "var(--text-muted)");
                
                let nextTeam1 = window.filaEquipes[0]; let nextTeam2 = window.filaEquipes[1];
                if(window.coringasAtivos) {
                    [idA, idB].forEach(id => { if(window.coringasAtivos[id]) delete window.coringasAtivos[id]; });
                    let conflitosN1 = []; let conflitosN2 = [];
                    if(window.coringasAtivos[nextTeam1]) { conflitosN1 = window.coringasAtivos[nextTeam1].filter(c => c.timeOriginalId === nextTeam2); if(conflitosN1.length > 0) window.coringasAtivos[nextTeam1] = window.coringasAtivos[nextTeam1].filter(c => c.timeOriginalId !== nextTeam2); }
                    if(window.coringasAtivos[nextTeam2]) { conflitosN2 = window.coringasAtivos[nextTeam2].filter(c => c.timeOriginalId === nextTeam1); if(conflitosN2.length > 0) window.coringasAtivos[nextTeam2] = window.coringasAtivos[nextTeam2].filter(c => c.timeOriginalId !== nextTeam1); }
                    if(conflitosN1.length > 0 || conflitosN2.length > 0) {
                        let msg = `Os times <strong>${escapeHTML(window.timesSorteadosObjs.find(t=>t.id===nextTeam1).nome)}</strong> e <strong>${escapeHTML(window.timesSorteadosObjs.find(t=>t.id===nextTeam2).nome)}</strong> vão se enfrentar agora.<br><br>`;
                        if(conflitosN1.length > 0) msg += `Os coringas: <strong>${escapeHTML(conflitosN1.map(c=>c.jogador.nome).join(', '))}</strong> retornaram ao ${escapeHTML(window.timesSorteadosObjs.find(t=>t.id===nextTeam2).nome)}.<br>`;
                        if(conflitosN2.length > 0) msg += `Os coringas: <strong>${escapeHTML(conflitosN2.map(c=>c.jogador.nome).join(', '))}</strong> retornaram ao ${escapeHTML(window.timesSorteadosObjs.find(t=>t.id===nextTeam1).nome)}.<br>`;
                        await customAlert("⚠️ CONFLITO DE CAMISA", msg, "Entendi", "var(--danger)");
                    }
                }
            }

            if (!isEmpate && idLoser !== null && window.coringasAtivos) {
                delete window.coringasAtivos[idLoser]; 
                if (window.coringasAtivos[idWinner] && window.coringasAtivos[idWinner].length > 0) {
                    let nextAdversarioId = window.filaEquipes[1]; let coringasWin = window.coringasAtivos[idWinner]; let conflitos = coringasWin.filter(c => c.timeOriginalId === nextAdversarioId);
                    if(conflitos.length > 0) {
                        let nomes = escapeHTML(conflitos.map(c => c.jogador.nome).join(', '));
                        await customAlert("⚠️ CONFLITO DE CAMISA", `Os coringas: <strong>${nomes}</strong> precisaram voltar para o adversário (<strong>${escapeHTML(window.timesSorteadosObjs.find(t=>t.id===nextAdversarioId).nome)}</strong>) pois vão se enfrentar agora!<br><br>Eles foram removidos do time vencedor.`, "Entendi", "var(--danger)");
                        window.coringasAtivos[idWinner] = coringasWin.filter(c => c.timeOriginalId !== nextAdversarioId);
                    }
                    if(window.coringasAtivos[idWinner] && window.coringasAtivos[idWinner].length > 0) {
                        let querRodizio = await customConfirm("🔄 Rodízio de Coringas", `O <strong>${escapeHTML(window.timesSorteadosObjs.find(t=>t.id===idWinner).nome)}</strong> continuará em quadra.<br><br>Deseja remover os coringas atuais para dar chance a outros da fila?`, "✅ Remover e Rodar", "Manter os mesmos", "var(--supabase)");
                        if(querRodizio) delete window.coringasAtivos[idWinner];
                    }
                }
            }
        }

        window.timesSorteadosObjs.forEach(t => { t.coringas = window.coringasAtivos[t.id] || []; });
        if(window.partidaAtualId) { await gravarPartida({ jogos_json: window.jogosDaRodada, artilheiros_json: artilheiros, fila_json: window.filaEquipes, times_json: timesParaBanco(), reservas_json: reservasParaBanco() }); }
        limparGolsTemp('A'); limparGolsTemp('B'); window.cartoesTemp = []; atualizarSelectsEquipes(); atualizarFilaUI(); atualizarListaJogosDaRodada(); renderizarEscalacaoPublicaSumula(); salvarEstadoCompleto(); zerarCronometro();
        if (window.modoCompeticaoAtual === 'bavi') { let c = getCampeaoBavi(); if (c) await customAlert("🏆 Fim do BAVI!", `<span style="font-size:18px; font-weight:900;">${escapeHTML(c.jogo.equipe_a_nome)} ${c.placar} ${escapeHTML(c.jogo.equipe_b_nome)}</span><br><br>Campeão: <strong>${escapeHTML(c.nome)}</strong>${c.penaltis ? ' (nos pênaltis)' : ''}<br><br><span style="font-size:12px; color:var(--text-muted);">Quando terminar, use "Finalizar Baba e Salvar Dados".</span>`, "OK", "var(--supabase)"); }
    } finally { if(btnConfirmar) { btnConfirmar.innerText = textoOriginal; btnConfirmar.disabled = false; btnConfirmar.style.opacity = "1"; } }
}

async function removerJogo(index) {
    if(window.partidaSalva || window.isModoPublico) return;
    let jogo = window.jogosDaRodada[index]; if (!jogo) return;
    let descricao = jogo.tipo === 'ajuste' ? `o ajuste de gols de <strong>${escapeHTML(jogo.jogador)}</strong>` : `a partida <strong>${escapeHTML(jogo.equipe_a_nome)} ${jogo.gols_a.length} x ${jogo.gols_b.length} ${escapeHTML(jogo.equipe_b_nome)}</strong>`;
    let aviso = (window.modoCompeticaoAtual !== 'torneio' && jogo.tipo !== 'ajuste') ? '<br><br>Os gols saem da artilharia. A fila de times <strong>não volta sozinha</strong>: confira as equipes do próximo jogo.' : '<br><br>Os gols saem da artilharia.';
    if (!(await customConfirm("Excluir do histórico", `Deseja excluir ${descricao}?${aviso}`, "Sim, excluir", "Cancelar", "var(--danger)"))) return;
    window.jogosDaRodada.splice(index, 1);
    if (window.modoCompeticaoAtual === 'torneio') { atualizarFilaTorneio(); atualizarSelectsEquipes(); }
    atualizarListaJogosDaRodada(); salvarEstadoCompleto();
    await gravarPartida({ jogos_json: window.jogosDaRodada, artilheiros_json: calcularArtilheiros(window.jogosDaRodada), fila_json: window.filaEquipes });
}

function abrirModalLesao() {
    const selLesao = document.getElementById('select-jogador-lesao'); const selAlta = document.getElementById('select-jogador-alta');
    if(!selLesao || !selAlta) return alert("Erro de HTML: Modal não atualizado.");
    
    selLesao.innerHTML = '<option value="">Quem se machucou?</option>';
    window.timesSorteadosObjs.forEach(t => {
        let optgroup = document.createElement('optgroup'); optgroup.label = `Time ${t.nome}`;
        t.jogadores.forEach(j => { let option = document.createElement('option'); option.value = JSON.stringify({timeId: t.id, jogadorId: j.id}); option.innerText = j.nome; optgroup.appendChild(option); });
        selLesao.appendChild(optgroup);
    });

    selAlta.innerHTML = '<option value="">Quem melhorou?</option>';
    let temGenteNoDM = false;
    if(window.reservasSorteados) { window.reservasSorteados.forEach(j => { if(j.isDM) { temGenteNoDM = true; let option = document.createElement('option'); option.value = j.id; option.innerText = j.nome; selAlta.appendChild(option); } }); }
    selAlta.disabled = !temGenteNoDM;

    let modLesao = document.getElementById('modal-lesao'); if(modLesao) modLesao.style.display = 'flex';
}

function fecharModalLesao() { let modLesao = document.getElementById('modal-lesao'); if(modLesao) modLesao.style.display = 'none'; }

async function salvarLesao() {
    let selLesao = document.getElementById('select-jogador-lesao'); if(!selLesao) return; let val = selLesao.value; if(!val) return alert("Selecione um jogador que está em quadra.");
    let data = JSON.parse(val); let time = window.timesSorteadosObjs.find(t => t.id === data.timeId); let jIndex = time.jogadores.findIndex(j => j.id === data.jogadorId);
    let jogador = time.jogadores.splice(jIndex, 1)[0]; jogador.isDM = true; jogador.timeOrigemId = time.id; jogador.timeOrigemNome = time.nome; window.reservasSorteados.push(jogador);

    let msgAlert = `<strong>${escapeHTML(jogador.nome)}</strong> foi movido para o DM.`;
    let reservasDisponiveis = window.reservasSorteados.filter(j => !j.isDM);
    if (reservasDisponiveis.length > 0) {
        reservasDisponiveis.sort((a, b) => (Number(b.nivel)||3) - (Number(a.nivel)||3)); let substituto = reservasDisponiveis[0];
        window.reservasSorteados = window.reservasSorteados.filter(j => j.id !== substituto.id); substituto.timeSubstituindoId = time.id; time.jogadores.push(substituto);
        msgAlert += `<br><br>🔄 <strong>${escapeHTML(substituto.nome)}</strong> (Reserva) assumiu a vaga dele no <strong>${escapeHTML(time.nome)}</strong> automaticamente.`;
    }

    await customAlert("🚑 Departamento Médico", msgAlert, "OK", "var(--danger)");
    
    if(window.coringasAtivos) { for(let key in window.coringasAtivos) { window.coringasAtivos[key] = window.coringasAtivos[key].filter(c => c.jogador.id !== jogador.id); } }
    window.timesSorteadosObjs.forEach(t => { t.coringas = window.coringasAtivos[t.id] || []; });
    if(window.partidaAtualId) { await gravarPartida({ times_json: timesParaBanco(), reservas_json: reservasParaBanco() }); }
    
    fecharModalLesao(); salvarEstadoCompleto(); renderizarEscalacaoPublicaSumula(); atualizarFilaUI();
}

async function darAltaDM() {
    let selAlta = document.getElementById('select-jogador-alta'); if(!selAlta) return;
    let idJog = selAlta.value; if(!idJog) return alert("Selecione um jogador para dar alta.");
    let jogador = window.reservasSorteados.find(j => j.id === idJog);
    
    if(jogador) {
        jogador.isDM = false; let msgAlert = `<strong>${escapeHTML(jogador.nome)}</strong> foi liberado pelo DM!`;
        let tamanhoIdeal = getTamanhoIdealTime();
        // (o primeiro time tem id 0, então não dá para testar só "jogador.timeOrigemId ?")
        let timeOrigem = (jogador.timeOrigemId !== undefined && jogador.timeOrigemId !== null) ? window.timesSorteadosObjs.find(t => t.id === jogador.timeOrigemId) : null;

        if (timeOrigem) {
            // PRIORIDADE: devolver o jogador para o time original dele
            window.reservasSorteados = window.reservasSorteados.filter(j => j.id !== jogador.id);
            delete jogador.timeOrigemId; delete jogador.timeOrigemNome;

            let substitutoIndex = timeOrigem.jogadores.findIndex(j => j.timeSubstituindoId === timeOrigem.id);
            let coringasDoTimeOrigem = (window.coringasAtivos && window.coringasAtivos[timeOrigem.id]) || [];

            if (timeOrigem.jogadores.length >= tamanhoIdeal && substitutoIndex !== -1) {
                let substituto = timeOrigem.jogadores.splice(substitutoIndex, 1)[0];
                delete substituto.timeSubstituindoId;
                window.reservasSorteados.push(substituto);
                timeOrigem.jogadores.push(jogador);
                msgAlert += `<br><br>🔄 Ele voltou para o time original, <strong>${escapeHTML(timeOrigem.nome)}</strong>, e <strong>${escapeHTML(substituto.nome)}</strong> retornou para a Reserva.`;
            } else if (coringasDoTimeOrigem.length > 0) {
                // O time original tinha pego um coringa emprestado pra jogar no lugar dele.
                // O coringa nunca saiu do time dele de verdade, então só precisamos "devolvê-lo" (parar de contar ele em dobro).
                let coringaLiberado = window.coringasAtivos[timeOrigem.id].pop();
                timeOrigem.jogadores.push(jogador);
                msgAlert += `<br><br>🎭 Ele voltou para o time original, <strong>${escapeHTML(timeOrigem.nome)}</strong>, e o coringa <strong>${escapeHTML(coringaLiberado.jogador.nome)}</strong> voltou para o time dele, <strong>${escapeHTML(coringaLiberado.timeOriginalNome)}</strong>.`;
            } else {
                timeOrigem.jogadores.push(jogador);
                msgAlert += `<br><br>⚡ Ele voltou para o time original, <strong>${escapeHTML(timeOrigem.nome)}</strong>.`;
            }
        } else {
            // FALLBACK: usado quando não há time de origem salvo (ex: dados antigos ou o time foi desfeito em novo sorteio)
            let timeComCoringa = window.timesSorteadosObjs.find(t => window.coringasAtivos && window.coringasAtivos[t.id] && window.coringasAtivos[t.id].length > 0);

            if (timeComCoringa) {
                window.reservasSorteados = window.reservasSorteados.filter(j => j.id !== jogador.id);
                let coringaExpulso = window.coringasAtivos[timeComCoringa.id].pop();
                timeComCoringa.jogadores.push(jogador);
                msgAlert += `<br><br>👑 Ele assumiu a vaga de titular no <strong>${escapeHTML(timeComCoringa.nome)}</strong>, devolvendo o coringa <strong>${escapeHTML(coringaExpulso.jogador.nome)}</strong> para o time de origem.`;
            } else {
                let timeIncompleto = window.timesSorteadosObjs.find(t => t.jogadores.length < tamanhoIdeal);
                if (timeIncompleto) { window.reservasSorteados = window.reservasSorteados.filter(j => j.id !== jogador.id); timeIncompleto.jogadores.push(jogador); msgAlert += `<br><br>⚡ Como o <strong>${escapeHTML(timeIncompleto.nome)}</strong> estava com desfalque, ele já assumiu a vaga e está titular!`; } 
                else { msgAlert += `<br><br>O jogador agora está disponível no banco de Reservas para atuar como Coringa.`; }
            }
        }

        await customAlert("🩺 Alta Médica", msgAlert, "OK", "var(--primary)");
        
        window.timesSorteadosObjs.forEach(t => { t.coringas = window.coringasAtivos[t.id] || []; });
        if(window.partidaAtualId) { await gravarPartida({ times_json: timesParaBanco(), reservas_json: reservasParaBanco() }); }
        
        fecharModalLesao(); salvarEstadoCompleto(); renderizarEscalacaoPublicaSumula(); atualizarFilaUI();
    }
}

async function sortearCoringasFila(idTimeIncompleto) {
    let timeInc = window.timesSorteadosObjs.find(t => t.id === idTimeIncompleto); let tamanhoIdeal = getTamanhoIdealTime();
    if(!window.coringasAtivos) window.coringasAtivos = {}; let coringasAtuaisInc = window.coringasAtivos[idTimeIncompleto] || [];
    let faltam = tamanhoIdeal - (timeInc.jogadores.length + coringasAtuaisInc.length);
    if(faltam <= 0) return await customAlert("Time Completo", "Esta equipe já está com a quantidade ideal de jogadores.", "OK", "var(--primary)");

    let todosCoringasEmUso = []; for(let key in window.coringasAtivos) { window.coringasAtivos[key].forEach(c => todosCoringasEmUso.push(c.jogador.id)); }
    // Quem recusou ser coringa fica de fora até a próxima partida terminar.
    let recusaram = window.coringasRecusaram || []; todosCoringasEmUso.push(...recusaram);

    let elegiveisReservas = []; window.reservasSorteados.forEach(j => { if(!j.isDM && !todosCoringasEmUso.includes(j.id)) { elegiveisReservas.push({ jogador: j, timeOriginalId: -1, timeOriginalNome: "Reserva" }); } });

    let elegiveisOutros = []; let emQuadraIds = window.filaEquipes.slice(0, 2);
    window.timesSorteadosObjs.forEach(t => { if(!emQuadraIds.includes(t.id) && t.id !== idTimeIncompleto) { t.jogadores.forEach(j => { if (!todosCoringasEmUso.includes(j.id)) { elegiveisOutros.push({ jogador: j, timeOriginalId: t.id, timeOriginalNome: t.nome }); } }); } });

    if((elegiveisReservas.length + elegiveisOutros.length) < faltam) { let obsRecusa = recusaram.length > 0 ? `<br><br>(${recusaram.length} jogador${recusaram.length > 1 ? 'es recusaram' : ' recusou'} ser coringa e só volta${recusaram.length > 1 ? 'm' : ''} ao sorteio depois da próxima partida.)` : ''; return await customAlert("Banco Vazio", `Não há jogadores suficientes descansando para completar o time agora.<br><br>Aguarde o jogo atual acabar.${obsRecusa}`, "Entendi", "var(--warning)"); }

    // Posição que falta (a nota não entra na escolha):
    // 1) a de quem saiu do time para o DM e ainda não foi reposto (por substituto ou coringa);
    // 2) para vagas que já nasceram vazias no sorteio, a comparação com a formação dos outros times — cada um contado
    //    com os jogadores que ele mandou para o DM, para valer a formação original e não a do time desfalcado.
    const posicaoDe = (j) => ['Goleiro', 'Zagueiro', 'Lateral', 'Meia', 'Atacante'].includes(j.posicao) ? j.posicao : 'Linha';
    const doDM = (idTime) => (window.reservasSorteados || []).filter(j => j.isDM && j.timeOrigemId === idTime);
    let saiuDoTime = doDM(idTimeIncompleto).map(posicaoDe);
    [...timeInc.jogadores.filter(j => j.timeSubstituindoId === idTimeIncompleto), ...coringasAtuaisInc.map(c => c.jogador)].forEach(j => { let i = saiuDoTime.indexOf(posicaoDe(j)); if (i === -1 && saiuDoTime.length > 0) i = 0; if (i !== -1) saiuDoTime.splice(i, 1); });
    const formacaoOriginal = (t) => [...t.jogadores, ...doDM(t.id)];
    let outros = window.timesSorteadosObjs.filter(t => t.id !== idTimeIncompleto);
    let referencia = outros.filter(t => formacaoOriginal(t).length === tamanhoIdeal); if (referencia.length === 0) referencia = outros;
    let formacaoIdeal = {}; referencia.forEach(t => formacaoOriginal(t).forEach(j => { let p = posicaoDe(j); formacaoIdeal[p] = (formacaoIdeal[p] || 0) + 1 / referencia.length; }));
    let formacaoAtual = {}; [...formacaoOriginal(timeInc), ...coringasAtuaisInc.map(c => c.jogador)].forEach(j => { let p = posicaoDe(j); formacaoAtual[p] = (formacaoAtual[p] || 0) + 1; });

    let escolhidos = []; let faltamRestante = faltam;

    // Para cada vaga: 1) a posição que falta (acima); sem ninguém dessa posição descansando, a posição mais próxima
    // (POSICOES_PROXIMAS); por fim, qualquer jogador de linha (goleiro só entra quando o que falta é goleiro).
    // 2) Rodízio: quem foi coringa na partida anterior só entra se não houver mais ninguém; entre os demais, joga quem
    // foi coringa MENOS vezes neste baba. 3) Persistindo o empate, sorteio.
    const POSICOES_PROXIMAS = { Atacante: ['Meia', 'Lateral', 'Zagueiro', 'Linha'], Meia: ['Atacante', 'Lateral', 'Zagueiro', 'Linha'], Lateral: ['Zagueiro', 'Meia', 'Atacante', 'Linha'], Zagueiro: ['Lateral', 'Meia', 'Atacante', 'Linha'] };
    let recentes = new Set(window.coringasUltimaPartida || []); let contagem = window.coringasContagem || {};
    let candidatosTodos = [...elegiveisReservas, ...elegiveisOutros];
    while (faltamRestante > 0 && candidatosTodos.length > 0) {
        let deficits = saiuDoTime.length > 0 ? saiuDoTime.map(p => ({ p }))
            : Object.keys(formacaoIdeal).map(p => ({ p, falta: formacaoIdeal[p] - (formacaoAtual[p] || 0) })).filter(d => d.falta > 0.25).sort((a, b) => b.falta - a.falta);
        let base = [];
        for (const d of deficits) { base = candidatosTodos.filter(c => posicaoDe(c.jogador) === d.p); if (base.length > 0) break; }
        if (base.length === 0 && deficits.length > 0) { for (const p of (POSICOES_PROXIMAS[deficits[0].p] || [])) { base = candidatosTodos.filter(c => posicaoDe(c.jogador) === p); if (base.length > 0) break; } }
        if (base.length === 0) base = candidatosTodos.filter(c => posicaoDe(c.jogador) !== 'Goleiro');
        if (base.length === 0) base = candidatosTodos;
        let semRepetir = base.filter(c => !recentes.has(c.jogador.id)); if (semRepetir.length > 0) base = semRepetir;
        let menorUso = Math.min(...base.map(c => contagem[c.jogador.id] || 0)); let empatados = base.filter(c => (contagem[c.jogador.id] || 0) === menorUso);
        let escolhido = empatados[Math.floor(Math.random() * empatados.length)];
        candidatosTodos.splice(candidatosTodos.indexOf(escolhido), 1); escolhidos.push(escolhido); let pEsc = posicaoDe(escolhido.jogador); formacaoAtual[pEsc] = (formacaoAtual[pEsc] || 0) + 1; faltamRestante--;
        if (saiuDoTime.length > 0) { let i = saiuDoTime.indexOf(pEsc); saiuDoTime.splice(i === -1 ? 0 : i, 1); }
    }

    if(!window.coringasAtivos[idTimeIncompleto]) window.coringasAtivos[idTimeIncompleto] = [];
    window.coringasAtivos[idTimeIncompleto].push(...escolhidos);
    window.timesSorteadosObjs.forEach(t => { t.coringas = window.coringasAtivos[t.id] || []; });
    
    if(window.partidaAtualId) { await gravarPartida({ times_json: timesParaBanco(), reservas_json: reservasParaBanco() }); }

    let msg = ``; escolhidos.forEach(c => msg += `<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin:8px 0; text-align:left;"><span><strong>${escapeHTML(c.jogador.nome)}</strong> — ${escapeHTML(c.jogador.posicao || 'Linha')}<br><span style="font-size:12px; color:var(--text-muted);">do ${escapeHTML(c.timeOriginalNome)}</span></span><button onclick="recusarCoringaPeloAviso(${idTimeIncompleto}, '${escapeJS(String(c.jogador.id))}')" style="width:auto; flex-shrink:0; margin:0; padding:8px 12px; font-size:13px; background:var(--white); color:var(--danger); border:1px solid var(--danger);">✖ Recusou</button></div>`);
    msg += `<div style="font-size:12px; color:var(--text-muted); margin-top:6px;">Se alguém não quiser jogar, toque em "Recusou" e outro é sorteado na hora.</div>`;
    await customAlert("🎭 Coringas Sorteados", msg, "Continuar", "var(--primary)");

    salvarEstadoCompleto(); renderizarEscalacaoPublicaSumula(); atualizarFilaUI();
}

function abrirModalAjuste() {
    const sel = document.getElementById('select-jogador-ajuste'); if(!sel) return alert("Erro de HTML: Caixa de seleção não encontrada.");
    sel.innerHTML = '<option value="">Selecione o Jogador</option>'; let todosOrdem = [...jogadores].sort((a,b) => (a.nome||"").localeCompare(b.nome||""));
    todosOrdem.forEach(j => { sel.innerHTML += `<option value="${escapeHTML(j.nome)}">${escapeHTML(j.nome)}</option>`; });
    let inpG = document.getElementById('input-gols-ajuste'); if(inpG) inpG.value = "1";
    let modAj = document.getElementById('modal-ajuste-manual'); if(modAj) modAj.style.display = 'flex'; else alert("Janela de Ajuste de Gols não encontrada no HTML!");
}

function fecharModalAjuste() { let modAj = document.getElementById('modal-ajuste-manual'); if(modAj) modAj.style.display = 'none'; }

async function salvarAjusteManual() {
    let selAj = document.getElementById('select-jogador-ajuste'); let nome = selAj ? selAj.value : "";
    let inpG = document.getElementById('input-gols-ajuste'); let gols = inpG ? parseInt(inpG.value) : 0;
    if(!nome || isNaN(gols)) return alert("Preencha o jogador e a quantidade.");
    window.jogosDaRodada.push({ tipo: 'ajuste', jogador: nome, gols: gols });
    
    let artilheiros = {};
    window.jogosDaRodada.forEach(jogo => {
        if(jogo.tipo === 'ajuste') { artilheiros[jogo.jogador] = (artilheiros[jogo.jogador] || 0) + jogo.gols; } 
        else if (jogo.tipo !== 'modo') { jogo.gols_a.forEach(n => { if(n !== 'Gol Contra') artilheiros[n] = (artilheiros[n] || 0) + 1; }); jogo.gols_b.forEach(n => { if(n !== 'Gol Contra') artilheiros[n] = (artilheiros[n] || 0) + 1; }); }
    });

    if(window.partidaAtualId) { await gravarPartida({ jogos_json: window.jogosDaRodada, artilheiros_json: artilheiros }); }
    fecharModalAjuste(); atualizarListaJogosDaRodada(); salvarEstadoCompleto();
}

function atualizarListaJogosDaRodada() {
    const painelArena = document.getElementById('painel-placar-arena'); if(painelArena) painelArena.style.display = (window.partidaSalva || competicaoEncerrada()) ? 'none' : 'block';
    const btnEncerrar = document.getElementById('btn-encerrar-baba'); if(btnEncerrar) btnEncerrar.style.display = window.partidaSalva ? 'none' : 'block';
    const lista = document.getElementById('lista-jogos-registrados'); if(!lista) return;
    
    let validMatches = window.jogosDaRodada.filter(j => j.tipo !== 'modo');
    let qtdReg = document.getElementById('qtd-jogos-reg'); if(qtdReg) qtdReg.innerText = validMatches.length;
    
    if(validMatches.length === 0) { lista.innerHTML = '<p style="color:var(--text-muted); font-size:13px; text-align:center;">Nenhum jogo confirmado</p>'; return; }
    
    let htmlCompleto = ''; let numPartidaCount = 1;
    window.jogosDaRodada.forEach((j, originalIndex) => {
        if (j.tipo === 'modo') return;
        let btnExcluirHtml = (window.partidaSalva || window.isModoPublico) ? '' : `<button class="btn-excluir-mini" onclick="removerJogo(${originalIndex})">X</button>`;
        let btnCartaoHtml = (window.isModoPublico || j.tipo === 'ajuste') ? '' : `<button type="button" class="btn-cartao-hist" onclick="abrirCartaoHistorico(${originalIndex})">✏️ Editar</button>`;
        
        if (j.tipo === 'ajuste') {
            let sinal = j.gols > 0 ? '+' : '';
            let cardHtml = `<div style="background: var(--white); padding: 12px; border-radius: 8px; border: 1px dashed var(--border); margin-bottom: 8px; display:flex; justify-content:space-between; align-items:center;"><div><span style="font-size:10px; color:var(--text-muted); font-weight:bold; display:block; text-transform:uppercase;">Ajuste Manual</span><strong>${escapeHTML(j.jogador)}</strong></div><div style="font-size:15px; font-weight:bold; color:${j.gols > 0 ? 'var(--supabase)' : 'var(--danger)'};">${sinal}${j.gols} gols</div>${btnExcluirHtml}</div>`;
            htmlCompleto = cardHtml + htmlCompleto;
        } else {
            let autoresA = formatarGolsResumo(j.gols_a); let autoresB = formatarGolsResumo(j.gols_b); let detalhesGolsHtml = ''; let assA = formatarGolsResumo((j.assist_a || []).filter(Boolean)); let assB = formatarGolsResumo((j.assist_b || []).filter(Boolean)); const cartoesLado = (id) => (j.cartoes || []).filter(c => c.time === id).map(c => `${EMOJI_CARTAO[c.cor] || ''} ${escapeHTML(c.nome)}`).join(', '); let cartA = cartoesLado(j.equipe_a_id); let cartB = cartoesLado(j.equipe_b_id);
            const linhaDet = (a, b) => `<span style="flex: 1; text-align: right; padding-right: 10px;">${a}</span><span style="flex: 1; text-align: left; padding-left: 10px;">${b}</span>`;
            if (autoresA || autoresB || assA || assB || cartA || cartB) detalhesGolsHtml = `<div style="font-size: 11px; color: var(--text-muted); margin-top: 6px; padding-top: 6px; border-top: 1px dashed var(--border);">`
                + ((autoresA || autoresB) ? `<div style="display:flex;">${linhaDet(autoresA ? '⚽ ' + autoresA : '', autoresB ? '⚽ ' + autoresB : '')}</div>` : '')
                + ((assA || assB) ? `<div style="display:flex; margin-top:3px; opacity:.85;">${linhaDet(assA ? '🅰️ ' + assA : '', assB ? '🅰️ ' + assB : '')}</div>` : '')
                + ((cartA || cartB) ? `<div style="display:flex; margin-top:3px;">${linhaDet(cartA, cartB)}</div>` : '') + `</div>`;
            
            let penaltisHtml = '';
            if (j.penaltis_vencedor !== undefined && j.penaltis_vencedor !== null) {
                let nomeVencedor = (j.penaltis_vencedor === j.equipe_a_id) ? j.equipe_a_nome : j.equipe_b_nome;
                penaltisHtml = `<div style="font-size: 11px; color: var(--supabase); font-weight: bold; text-align: center; margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--border);">✅ ${escapeHTML(nomeVencedor)} venceu nos pênaltis</div>`;
            } else if (j.vantagem_vencedor !== undefined && j.vantagem_vencedor !== null && j.gols_a.length === j.gols_b.length) {
                let nomeVantagem = (j.vantagem_vencedor === j.equipe_a_id) ? j.equipe_a_nome : j.equipe_b_nome;
                penaltisHtml = `<div style="font-size: 11px; color: var(--supabase); font-weight: bold; text-align: center; margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--border);">⚖️ ${escapeHTML(nomeVantagem)} vence pela vantagem da pontuação</div>`;
            } else if (j.sorteio_empate !== undefined && j.sorteio_empate !== null) {
                penaltisHtml = `<div style="font-size: 11px; color: var(--text-muted); font-weight: bold; text-align: center; margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--border);">${textoSorteioEmpate(j)}</div>`;
            }

            let cardHtml = `<div style="background: var(--white); padding: 12px; border-radius: 8px; border: 1px solid var(--border); margin-bottom: 8px;"><div style="font-size: 11px; font-weight: 700; color: var(--primary); text-transform: uppercase; margin-bottom: 8px; display: flex; justify-content: space-between;"><span>Partida ${numPartidaCount}</span><span style="display:flex; gap:6px; align-items:center;">${btnCartaoHtml}${btnExcluirHtml}</span></div><div style="display: flex; justify-content: space-between; align-items: center; font-size: 14px; font-weight: 600;"><div style="flex:1; text-align:right;">${escapeHTML(j.equipe_a_nome)}</div><div class="placar-box" style="margin: 0 10px;">${j.gols_a.length} x ${j.gols_b.length}</div><div style="flex:1; text-align:left;">${escapeHTML(j.equipe_b_nome)}</div></div>${detalhesGolsHtml}${penaltisHtml}</div>`;
            htmlCompleto = cardHtml + htmlCompleto;
            numPartidaCount++;
        }
    });
    lista.innerHTML = htmlCompleto + (typeof htmlParedaoDia === 'function' ? htmlParedaoDia() : '');
}

function renderizarPainelDoDiaComJogos(jogosArr, dataStr) {
    let timesStats = {}; let artilheiros = {};
    let painelDestaque = document.getElementById('painel-torneio-destaque');
    
    if (window.modoCompeticaoAtual === 'torneio' && painelDestaque) {
        let normalMatches = jogosArr.filter(j => j.tipo !== 'ajuste' && j.tipo !== 'modo');
        let mCount = normalMatches.length;
        let bannerHtml = '';
        let terceiro = torneioTemTerceiro(jogosArr); let idxFinal = terceiro ? 9 : 8;

        if (mCount > 0 && mCount < 6) {
            bannerHtml = `<div style="background:var(--primary); color:white; padding:15px; border-radius:8px; text-align:center; margin-bottom:15px;"><strong>🏆 Torneio: Fase de Grupos</strong><br><span style="font-size:12px;">Jogos concluídos: ${mCount}/6</span></div>`;
        } else if (mCount >= 6 && mCount < 8) {
            bannerHtml = `<div style="background:var(--warning); color:white; padding:15px; border-radius:8px; text-align:center; margin-bottom:15px; text-shadow: 0 1px 2px rgba(0,0,0,0.2);"><strong>⚔️ FASE MATA-MATA</strong><br><span style="font-size:12px;">Disputando as Semifinais...</span></div>`;
        } else if (terceiro && mCount === 8) {
            const perdedorNome = (m) => { let v = getVencedorJogo(m); return v === m.equipe_a_id ? m.equipe_b_nome : m.equipe_a_nome; };
            bannerHtml = `<div style="background:var(--warning); color:white; padding:15px; border-radius:8px; text-align:center; margin-bottom:15px; text-shadow: 0 1px 2px rgba(0,0,0,0.2);"><strong>🥉 DISPUTA DO 3º LUGAR</strong><br><span style="font-size:16px; font-weight:900;">${escapeHTML(perdedorNome(normalMatches[6]))} X ${escapeHTML(perdedorNome(normalMatches[7]))}</span></div>`;
        } else if (mCount === idxFinal) {
            let sf1 = normalMatches[6]; let sf2 = normalMatches[7];
            let getWinner = (m) => {
               if (m.gols_a.length > m.gols_b.length) return {id: m.equipe_a_id, nome: m.equipe_a_nome};
               if (m.gols_b.length > m.gols_a.length) return {id: m.equipe_b_id, nome: m.equipe_b_nome};
               return getVencedorJogo(m) === m.equipe_a_id ? {id: m.equipe_a_id, nome: m.equipe_a_nome} : {id: m.equipe_b_id, nome: m.equipe_b_nome};
            };
            let w1 = getWinner(sf1); let w2 = getWinner(sf2);
            bannerHtml = `<div style="background:linear-gradient(135deg, var(--accent-dark), var(--primary)); color:white; padding:15px; border-radius:8px; text-align:center; margin-bottom:15px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);"><strong>🔥 A GRANDE FINAL 🔥</strong><br><span style="font-size:16px; font-weight:900;">${escapeHTML(w1.nome)} <span style="color:var(--warning);">X</span> ${escapeHTML(w2.nome)}</span></div>`;
        } else if (mCount > idxFinal) {
            let finalMatch = normalMatches[idxFinal];
            let getResult = (m) => {
               if (m.gols_a.length > m.gols_b.length) return {win: m.equipe_a_nome, lose: m.equipe_b_nome};
               if (m.gols_b.length > m.gols_a.length) return {win: m.equipe_b_nome, lose: m.equipe_a_nome};
               return getVencedorJogo(m) === m.equipe_a_id ? {win: m.equipe_a_nome, lose: m.equipe_b_nome} : {win: m.equipe_b_nome, lose: m.equipe_a_nome};
            };
            let res = getResult(finalMatch);
            bannerHtml = `<div style="background:linear-gradient(135deg, #f59e0b, #d97706); color:white; padding:15px; border-radius:8px; text-align:center; margin-bottom:15px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); border: 2px solid #fbbf24;"><div style="font-size:24px; margin-bottom:5px;">🏆 CAMPEÃO</div><div style="font-size:20px; font-weight:900; text-transform:uppercase; margin-bottom:5px; text-shadow: 0 2px 4px rgba(0,0,0,0.3);">${escapeHTML(res.win)}</div><div style="font-size:13px; font-weight:700; opacity:0.9;">🥈 Vice: ${escapeHTML(res.lose)}</div>${terceiro ? `<div style="font-size:13px; font-weight:700; opacity:0.9;">🥉 3º lugar: ${escapeHTML(getResult(normalMatches[8]).win)}</div>` : ''}</div>`;
        }
        
        if(mCount > 0) {
            painelDestaque.innerHTML = bannerHtml;
            painelDestaque.style.display = 'block';
        } else {
            painelDestaque.style.display = 'none';
        }
    } else if (painelDestaque) {
        painelDestaque.style.display = 'none';
    }

    let normalMatchIndex = 0;
    jogosArr.forEach(j => {
        if(j.tipo === 'ajuste') { artilheiros[j.jogador] = (artilheiros[j.jogador] || 0) + j.gols; return; }
        if(j.tipo === 'modo') return;
        
        j.gols_a.forEach(nome => { if(nome !== 'Gol Contra') artilheiros[nome] = (artilheiros[nome] || 0) + 1; });
        j.gols_b.forEach(nome => { if(nome !== 'Gol Contra') artilheiros[nome] = (artilheiros[nome] || 0) + 1; });

        let isGroupStage = (window.modoCompeticaoAtual !== 'torneio') || (normalMatchIndex < 6);
        
        if (isGroupStage) {
            if(!timesStats[j.equipe_a_nome]) timesStats[j.equipe_a_nome] = { j:0, v:0, e:0, d:0, gp:0, gc:0, pts:0 };
            if(!timesStats[j.equipe_b_nome]) timesStats[j.equipe_b_nome] = { j:0, v:0, e:0, d:0, gp:0, gc:0, pts:0 };
            let ga = j.gols_a.length; let gb = j.gols_b.length; let a = timesStats[j.equipe_a_nome]; let b = timesStats[j.equipe_b_nome];
            a.j++; b.j++; a.gp += ga; a.gc += gb; b.gp += gb; b.gc += ga;
            if(ga > gb) { a.v++; a.pts+=3; b.d++; } else if(gb > ga) { b.v++; b.pts+=3; a.d++; } else { a.e++; b.e++; a.pts+=1; b.pts+=1; }
        }
        normalMatchIndex++;
    });

    let rankTimes = Object.entries(timesStats).sort((a, b) => { if(b[1].pts !== a[1].pts) return b[1].pts - a[1].pts; let sgA = a[1].gp - a[1].gc; let sgB = b[1].gp - b[1].gc; if(sgA !== sgB) return sgB - sgA; return b[1].gp - a[1].gp; });

    let dataExibicao = window.dataPartidaAtual || new Date().toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'});
    if (dataStr) { let d = new Date(dataStr); dataExibicao = !isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'}) : dataStr; }
    
    let tituloClass = document.getElementById('titulo-classificacao-dia'); 
    if(tituloClass) {
        if(window.modoCompeticaoAtual === 'torneio') { tituloClass.innerText = `🏆 Fase de Grupos (${escapeHTML(dataExibicao)})`; } 
        else { tituloClass.innerText = `🏆 Classificação do dia (${escapeHTML(dataExibicao)})`; }
    }
    
    let tituloArts = document.getElementById('titulo-artilheiros-dia'); if (tituloArts) tituloArts.innerText = `⚽ Artilheiros do dia (${escapeHTML(dataExibicao)})`;

    const bodyClass = document.getElementById('body-classificacao');
    if(bodyClass) {
        if(rankTimes.length === 0) { bodyClass.innerHTML = '<tr><td colspan="7" style="color:var(--text-muted);">Sem jogos hoje.</td></tr>'; } 
        else { let htmlClass = ''; rankTimes.forEach((r, i) => { let t = r[1]; let sg = t.gp - t.gc; let ic = i===0?'🏆 ':''; htmlClass += `<tr><td style="font-weight:700;">${ic}${escapeHTML(r[0])}</td><td style="font-weight:700; color:var(--primary);">${t.pts}</td><td>${t.j}</td><td>${t.v}</td><td>${t.e}</td><td>${t.d}</td><td>${sg > 0 ? '+'+sg : sg}</td></tr>`; }); bodyClass.innerHTML = htmlClass; }
    }

    const bodyArts = document.getElementById('body-artilheiros-painel');
    if(bodyArts) {
        let arts = Object.entries(artilheiros).sort((a,b) => b[1] - a[1]);
        if(arts.length === 0) { bodyArts.innerHTML = '<tr><td colspan="2" style="color:var(--text-muted);">Nenhum gol lançado.</td></tr>'; }
        else { let htmlArts = ''; arts.forEach((a, i) => { let ic = i===0?'🥇':(i===1?'🥈':(i===2?'🥉':'⚽')); htmlArts += `<tr><td>${ic} <strong>${escapeHTML(a[0])}</strong></td><td>${a[1]}</td></tr>`; }); bodyArts.innerHTML = htmlArts; }
    }
}

async function renderizarPainelDoDia() {
    if (window.jogosDaRodada && window.jogosDaRodada.length > 0) { renderizarPainelDoDiaComJogos(window.jogosDaRodada, window.dataPartidaAtual); return; }
    if (currentUser && !window.isModoPublico) {
        try {
            const { data: partidas, error } = await db.from('partidas').select('*').eq('user_id', currentUser.id).order('created_at', { ascending: false }).limit(1);
            if (!error && partidas && partidas.length > 0) {
                let ultimaPartida = partidas[0];
                if (ultimaPartida.created_at) {
                    let diffMs = new Date().getTime() - new Date(ultimaPartida.created_at).getTime();
                    if (diffMs <= RODADA_EXPIRA_MS && !window.partidaSalvaManual) {
                        window.jogosDaRodada = safeParse(ultimaPartida.jogos_json) || [];
                        if (ultimaPartida.data_sorteio) { let d = new Date(ultimaPartida.data_sorteio); window.dataPartidaAtual = !isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'}) : ultimaPartida.data_sorteio; }
                        renderizarPainelDoDiaComJogos(window.jogosDaRodada, ultimaPartida.data_sorteio); return;
                    }
                }
            }
        } catch(e) {}
    }
    renderizarPainelDoDiaComJogos([], null);
}

async function carregarEstatisticasGerais() {
    // Painel: placar do dia + ranking completo (estatisticas.js), para organizador e para quem entra pelo código.
    await renderizarPainelDoDia(); if (typeof carregarRanking === 'function') carregarRanking(true);
}

function atualizarFinanceiro() {
    if(window.isModoPublico) return;
    gerarRelatorioMensal(); salvarEstadoCompleto();

    let vConv = parseFloat(document.getElementById('valor-convidado').value) || 0;
    let vMens = parseFloat(document.getElementById('valor-mensalista').value) || 0;

    // Preferência permanente do organizador: salva no perfil sempre que o valor mudar, com ou sem partida ativa no dia.
    if (currentProfile && currentUser && (parseFloat(currentProfile.valor_padrao_mensalista) !== vMens || parseFloat(currentProfile.valor_padrao_convidado) !== vConv)) {
        currentProfile.valor_padrao_mensalista = vMens; currentProfile.valor_padrao_convidado = vConv;
        db.from('profiles').update({ valor_padrao_mensalista: vMens, valor_padrao_convidado: vConv }).eq('id', currentUser.id).then();
    }

    if(window.partidaAtualId) {
        window.suprimirProximoEventoRealtime = true; db.from('partidas').update({ valor_por_convidado: vConv, valor_por_mensalista: vMens }).eq('id', window.partidaAtualId).then();
    }
}

async function adicionarCusto() {
    let elDesc = document.getElementById('desc-custo'); let desc = elDesc ? elDesc.value : ""; 
    let elVal = document.getElementById('valor-custo'); let val = elVal ? parseFloat(elVal.value) || 0 : 0;
    let elOp = document.getElementById('operacao-movimentacao'); let operacao = elOp ? elOp.value : "saida"; 
    let elData = document.getElementById('data-custo'); let dataInput = elData ? elData.value : "";

    if(!desc || val <= 0) return alert("Preencha descrição e valor válido.");
    if(!dataInput) { let tzoffset = (new Date()).getTimezoneOffset() * 60000; dataInput = (new Date(Date.now() - tzoffset)).toISOString().split('T')[0]; }

    let novaDespesa = { id: Date.now(), desc: desc, valor: val, tipo: 'diario', operacao: operacao, data: dataInput };

    if(currentUser) {
        try {
            const btn = document.querySelector('button[onclick="adicionarCusto()"]'); let txtOrigin = ""; if(btn) { txtOrigin = btn.innerText; btn.innerText = "Salvando..."; btn.disabled = true; }
            const error = await alterarCaixaNaNuvem(lista => lista.push(novaDespesa));
            if(btn) { btn.innerText = txtOrigin; btn.disabled = false; }
            if (error) { alert("Erro ao salvar movimentação: " + error.message); }
            else { if(elDesc) elDesc.value = ''; if(elVal) elVal.value = ''; if(elData) elData.value = ''; gerarRelatorioMensal(); }
        } catch(e) {}
    }
}
        
async function removerCusto(idUnico, indexArrayFallback) { 
    let conf = await customConfirm("Excluir Movimentação", "Deseja realmente apagar esta movimentação do Livro Caixa?", "Sim, apagar", "Cancelar", "var(--danger)");
    if(!conf) return;
    
    let indexReal = window.despesasMensaisGlobais.findIndex(c => c.id === idUnico);
    if (indexReal === -1) indexReal = indexArrayFallback;
    if (indexReal === -1 || indexReal === undefined) return alert("Erro: Movimentação não encontrada.");

    let alvo = window.despesasMensaisGlobais[indexReal]; if (!alvo) return alert("Erro: Movimentação não encontrada.");
    const mesmoLancamento = (c) => alvo.id ? c.id === alvo.id : (c.desc === alvo.desc && c.valor === alvo.valor && c.data === alvo.data);

    if(currentUser) {
        try {
            const error = await alterarCaixaNaNuvem(lista => { let i = lista.findIndex(mesmoLancamento); if (i !== -1) lista.splice(i, 1); });
            if(error) { alert("Erro ao remover do banco: " + error.message); }
            else { gerarRelatorioMensal(); }
        } catch(e) {}
    }
}

async function salvarPartidaComPlacares() {
    if(!window.partidaAtualId) return alert("Erro: Nenhuma partida ativa encontrada no banco de dados. Por favor, volte em 'Sorteio' e gere as equipes novamente.");
    let conf = await customConfirm("Finalizar Baba", "Deseja encerrar o baba de hoje e computar a presença de todos os jogadores no banco de dados?", "Sim, Finalizar", "Cancelar", "var(--supabase)");
    if(!conf) return;
    
    const btn = document.getElementById('btn-encerrar-baba'); if(btn) { btn.innerText = "Sincronizando Servidor..."; btn.disabled = true; }
    try {
        let artilheiros = {};
        window.jogosDaRodada.forEach(jogo => {
            if(jogo.tipo === 'ajuste') { artilheiros[jogo.jogador] = (artilheiros[jogo.jogador] || 0) + jogo.gols; } 
            else if (jogo.tipo !== 'modo') { jogo.gols_a.forEach(nome => { if(nome !== 'Gol Contra') artilheiros[nome] = (artilheiros[nome] || 0) + 1; }); jogo.gols_b.forEach(nome => { if(nome !== 'Gol Contra') artilheiros[nome] = (artilheiros[nome] || 0) + 1; }); }
        });
        // Diárias já lançadas no caixa não entram aqui (contariam em dobro); só as marcadas antes dessa mudança.
        let presentesPagantes = jogadores.filter(j => j.presente && j.pagou && j.tipo === 'Convidado' && !diariaDoConvidado(j)); let convidadosPagantes = presentesPagantes.length;
        let vConv = document.getElementById('valor-convidado'); let valorConv = vConv ? parseFloat(vConv.value) || 0 : 0; 
        let vMens = document.getElementById('valor-mensalista'); let valorMens = vMens ? parseFloat(vMens.value) || 0 : 0;

        window.filaEquipes = [];
        window.suprimirProximoEventoRealtime = true;
        const { error: errP } = await db.from('partidas').update({ 
            renda_convidados: convidadosPagantes, valor_por_convidado: valorConv, valor_por_mensalista: valorMens, custos_json: window.custosDaRodada,
            artilheiros_json: artilheiros, jogos_json: window.jogosDaRodada, times_json: timesParaBanco(), fila_json: window.filaEquipes, reservas_json: reservasParaBanco()
        }).eq('id', window.partidaAtualId);
        
        if(errP) throw errP;

        await db.from('presencas').delete().eq('partida_id', window.partidaAtualId);
        // O pagamento vem do elenco (a partida gravada no banco não guarda mais esse dado).
        const pagouNoElenco = (j) => { let doElenco = jogadores.find(x => x.id === j.id); return !!(doElenco ? doElenco.pagou : j.pagou); };
        let presencasToInsert = [];
        window.timesSorteadosObjs.forEach((t) => { t.jogadores.forEach(j => presencasToInsert.push({ partida_id: window.partidaAtualId, jogador_id: j.id, pagou: pagouNoElenco(j), equipe: t.nome })); });
        if (window.reservasSorteados) window.reservasSorteados.forEach(j => presencasToInsert.push({ partida_id: window.partidaAtualId, jogador_id: j.id, pagou: pagouNoElenco(j), equipe: "Reserva" }));
        if(presencasToInsert.length > 0) await db.from('presencas').insert(presencasToInsert);

        await db.from('jogadores').delete().eq('tipo', 'Convidado').eq('user_id', currentUser.id);
        window.partidaSalva = true; window.partidaSalvaManual = true; 
        
        jogadores.forEach(j => { j.presente = false; j.ordemChegada = 0; j.pagou = false; });
        salvarEstadoLocal(); atualizarListas(); atualizarFilaUI(); atualizarListaJogosDaRodada(); salvarEstadoCompleto();
        
        const instrucoes = document.getElementById('texto-instrucoes-sumula'); if(instrucoes) instrucoes.style.display = 'none';
        let btnSum = document.getElementById('btn-ir-placares'); if(btnSum) btnSum.innerText = "📝 Ver Súmula Anterior";

        carregarElencoDaNuvem(); gerarRelatorioMensal();

        if(btn) btn.innerText = "✅ Baba Encerrado e Salvo com Sucesso!"; 
        await customAlert("Sucesso", "O Baba de hoje foi finalizado e os dados salvos com sucesso!", "OK", "var(--supabase)");
    } catch(err) { alert("Erro de comunicação com o banco: " + err.message); if(btn) { btn.innerText = "Tentar Novamente"; btn.disabled = false; } }
}
