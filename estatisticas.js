// =====================================================================
// RANKING, PÁGINA DO JOGADOR (carta + conquistas) E DUELO X1
// Os números saem das partidas (gols, assistências, cartões) e das presenças.
// Organizador: lê direto do banco. Jogador (pelo código): função estatisticas_baba no Supabase,
// que entrega só nomes, posições e súmulas — nunca notas ou pagamentos.
// =====================================================================

window.rankEstado = { periodo: 'ano', aba: 'gols', quem: 'mensalistas', dados: null, carregando: false, erro: null };

const RANK_ABAS = [
    ['gols', '⚽ Artilharia'], ['assist', '🅰️ Assistências'], ['cartoes', '🟨 Cartões']
];
const RANK_PERIODOS = [['mes', 'Mês'], ['ano', 'Ano']]; // o controle zera todo ano: sem 'carreira'
const SIGLA_POS = { Goleiro: 'GOL', Zagueiro: 'ZAG', Lateral: 'LAT', Meia: 'MEI', Atacante: 'ATA' };

function escalacaoLimpa(times, reservas) {
    let lista = []; const add = (j) => { if (j && j.nome) lista.push({ nome: j.nome, tipo: j.tipo || '', posicao: j.posicao || '' }); };
    (Array.isArray(times) ? times : []).forEach(t => (t && Array.isArray(t.jogadores) ? t.jogadores : []).forEach(add));
    (Array.isArray(reservas) ? reservas : []).forEach(add);
    return lista;
}
function rankParse(v) { if (v == null) return null; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } } return v; }

// ---------- carregar dados ----------
function normalizarDadosRpc(d) {
    d = d || {};
    return { partidas: (d.partidas || []).map(p => ({ id: p.id, data: p.data, jogos: rankParse(p.jogos) || [], escalacao: (rankParse(p.escalacao) || []).filter(j => j && j.nome) })),
             presencas: (d.presencas || []).map(x => ({ p: x.p, j: x.j })), jogadores: d.jogadores || [], campeao: rankParse(d.campeao) || null };
}
async function carregarDadosRanking() {
    if (window.isModoPublico) {
        let codigo = window.codigoPublico || ((document.getElementById('codigo-baba-input') || {}).value || '').trim().toUpperCase();
        const { data, error } = await db.rpc('estatisticas_baba', { codigo });
        if (error || !data) throw new Error(error ? error.message : 'sem dados');
        return normalizarDadosRpc(rankParse(data));
    }
    if (!currentUser) throw new Error('sem usuário');
    const buscarTodos = async (montar) => { let todos = []; for (let de = 0; ; de += 1000) { const { data, error } = await montar().range(de, de + 999); if (error) throw error; todos.push(...(data || [])); if (!data || data.length < 1000) break; } return todos; };
    const partidas = await buscarTodos(() => db.from('partidas').select('id, data_sorteio, jogos_json, times_json, reservas_json').eq('user_id', currentUser.id).order('id'));
    let ids = partidas.map(p => p.id); let pres = [];
    for (let i = 0; i < ids.length; i += 100) pres.push(...await buscarTodos(() => db.from('presencas').select('partida_id, jogador_id').in('partida_id', ids.slice(i, i + 100)).order('id')));
    // A rodada em andamento ainda não tem presenças gravadas: usa os times da memória.
    let mapa = partidas.map(p => ({ id: p.id, data: p.data_sorteio, jogos: rankParse(p.jogos_json) || [], escalacao: escalacaoLimpa(rankParse(p.times_json), rankParse(p.reservas_json)) }));
    let atual = mapa.find(p => p.id === window.partidaAtualId); if (atual) { atual.jogos = window.jogosDaRodada || atual.jogos; if (window.timesSorteadosObjs && window.timesSorteadosObjs.length) atual.escalacao = escalacaoLimpa(window.timesSorteadosObjs, window.reservasSorteados); }
    let venc = typeof diaVencimento === 'function' ? diaVencimento() : 10;
    return { partidas: mapa, presencas: pres.map(x => ({ p: x.partida_id, j: x.jogador_id })), jogadores: (jogadores || []).map(j => ({ id: j.id, nome: j.nome, posicao: j.posicao, tipo: j.tipo, foto: j.foto || null, em_dia: mesesEmDia(j.pagamentos_json, j.pagamentos_datas_json, venc) })) };
}
// Meses do ano atual pagos até o dia de vencimento (pela data em que o ADM marcou o pagamento).
function mesesEmDia(pag, datas, venc) {
    pag = rankParse(pag) || {}; datas = rankParse(datas) || {}; let ano = String(new Date().getFullYear()); let n = 0;
    Object.keys(datas).forEach(k => { let d = String(datas[k] || ''); if (!k.startsWith(ano + '-') || !pag[k] || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return; if (d <= `${k}-${String(venc).padStart(2, '0')}`) n++; });
    return n;
}

// ---------- calcular ----------
function partidaNoPeriodo(p, periodo, agora) {
    if (periodo === 'carreira') return true; let d = new Date(p.data); if (isNaN(d)) return false;
    if (periodo === 'ano') return d.getFullYear() === agora.getFullYear();
    return d.getFullYear() === agora.getFullYear() && d.getMonth() === agora.getMonth();
}
function vazioStats(nome) { return { nome, gols: 0, assist: 0, babas: 0, craque: 0, paredao: 0, garcomDia: 0, artDia: 0, amarelo: 0, azul: 0, vermelho: 0, hat: 0, porBaba: [] }; }

// Resumo de cada baba (partida do dia): quem esteve, gols, assistências, cartões e craque.
function resumirBabas(dados) {
    let nomePorId = {}; (dados.jogadores || []).forEach(j => nomePorId[j.id] = j.nome);
    let presPorPartida = {}; (dados.presencas || []).forEach(x => { let n = nomePorId[x.j]; if (!n) return; (presPorPartida[x.p] = presPorPartida[x.p] || new Set()).add(n); });
    let lista = (dados.partidas || []).map(p => {
        let jogos = (p.jogos || []).filter(j => j && j.tipo !== 'modo'); let g = {}, a = {}, c = {};
        // Quem esteve no baba sai da escalação gravada na partida (não depende do elenco atual:
        // mensalista excluído e convidado continuam com o histórico).
        let presentes = new Set(presPorPartida[p.id] || []); let info = {};
        (p.escalacao || []).forEach(j => { presentes.add(j.nome); info[j.nome] = { tipo: j.tipo, posicao: j.posicao }; });
        jogos.forEach(j => {
            if (j.tipo === 'ajuste') { if (j.jogador) g[j.jogador] = (g[j.jogador] || 0) + (parseInt(j.gols) || 0); return; }
            [...(j.gols_a || []), ...(j.gols_b || [])].forEach(n => { if (n && n !== 'Gol Contra') g[n] = (g[n] || 0) + 1; });
            [...(j.assist_a || []), ...(j.assist_b || [])].forEach(n => { if (n) a[n] = (a[n] || 0) + 1; });
            (j.cartoes || []).forEach(ct => { if (!ct || !ct.nome) return; c[ct.nome] = c[ct.nome] || { amarelo: 0, azul: 0, vermelho: 0 }; if (c[ct.nome][ct.cor] != null) c[ct.nome][ct.cor]++; });
        });
        // Paredão do dia: escolhido pelo ADM, guardado no marcador de formato da rodada
        let marc = (p.jogos || []).find(j => j && j.tipo === 'modo'); let paredao = (marc && Array.isArray(marc.paredao)) ? marc.paredao.filter(Boolean) : [];
        paredao.forEach(n => presentes.add(n));
        let teveJogo = jogos.some(j => j.tipo !== 'ajuste'); let finalizado = (presPorPartida[p.id] || new Set()).size > 0;
        Object.keys(g).forEach(n => presentes.add(n)); Object.keys(a).forEach(n => presentes.add(n));
        return { id: p.id, data: p.data, presentes, info, g, a, c, paredao, teveJogo, finalizado };
    })
    // Sorteio sem nenhuma partida registrada não conta como baba.
    .filter(b => b.teveJogo || b.finalizado);
    // Um baba = um dia: vários sorteios no mesmo dia viram um só (presença conta 1 vez, gols somam).
    let porDia = {};
    lista.forEach(b => {
        let d = new Date(b.data); let k = isNaN(d) ? String(b.id) : `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
        let x = porDia[k]; if (!x) { porDia[k] = { id: b.id, data: b.data, presentes: new Set(b.presentes), info: { ...b.info }, g: { ...b.g }, a: { ...b.a }, c: {}, paredao: [...(b.paredao || [])] }; x = porDia[k]; Object.entries(b.c).forEach(([n, v]) => x.c[n] = { ...v }); return; }
        b.presentes.forEach(n => x.presentes.add(n)); Object.assign(x.info, b.info); (b.paredao || []).forEach(n => { if (!x.paredao.includes(n)) x.paredao.push(n); });
        Object.entries(b.g).forEach(([n, v]) => x.g[n] = (x.g[n] || 0) + v); Object.entries(b.a).forEach(([n, v]) => x.a[n] = (x.a[n] || 0) + v);
        Object.entries(b.c).forEach(([n, v]) => { let t = x.c[n] = x.c[n] || { amarelo: 0, azul: 0, vermelho: 0 }; t.amarelo += v.amarelo; t.azul += v.azul; t.vermelho += v.vermelho; });
    });
    return Object.values(porDia).map(x => {
        // Craque automático: mais gols + assistências no dia (desempate: mais gols). Empate total = todos.
        let craques = []; let melhor = 0, melhorG = 0;
        x.presentes.forEach(n => { let ga = (x.g[n] || 0) + (x.a[n] || 0), gg = x.g[n] || 0; if (ga > melhor || (ga === melhor && gg > melhorG)) { melhor = ga; melhorG = gg; craques = [n]; } else if (ga === melhor && gg === melhorG && ga > 0) craques.push(n); });
        x.craques = melhor > 0 ? craques : [];
        // Garçom do dia: mais assistências no baba (empate = todos)
        let maxA = Math.max(0, ...Object.values(x.a)); x.garcons = maxA > 0 ? Object.keys(x.a).filter(n => x.a[n] === maxA) : [];
        // Artilheiro do dia: mais gols no baba (empate = todos)
        let maxG = Math.max(0, ...Object.values(x.g)); x.artilheiros = maxG > 0 ? Object.keys(x.g).filter(n => x.g[n] === maxG) : [];
        return x;
    });
}

function montarEstatisticas(babas, periodo) {
    let agora = new Date(); let st = {};
    babas.filter(b => partidaNoPeriodo(b, periodo, agora)).forEach(b => {
        b.presentes.forEach(n => {
            let s = st[n] = st[n] || vazioStats(n); let gg = b.g[n] || 0, aa = b.a[n] || 0, cc = b.c[n] || { amarelo: 0, azul: 0, vermelho: 0 };
            let craque = b.craques.includes(n); let paredao = (b.paredao || []).includes(n); if (paredao) s.paredao++; let garcomDia = (b.garcons || []).includes(n); if (garcomDia) s.garcomDia++; let artDia = (b.artilheiros || []).includes(n); if (artDia) s.artDia++;
            s.babas++; s.gols += gg; s.assist += aa; s.amarelo += cc.amarelo; s.azul += cc.azul; s.vermelho += cc.vermelho; if (craque) s.craque++; if (gg >= 3) s.hat++;
            s.porBaba.push({ id: b.id, data: b.data, g: gg, a: aa, craque, paredao, garcomDia, artDia, c: cc });
        });
    });
    Object.values(st).forEach(s => { s.ga = s.gols + s.assist; s.cartoes = s.amarelo + s.azul + s.vermelho; s.media = s.babas ? s.gols / s.babas : 0; s.porBaba.sort((x, y) => new Date(y.data) - new Date(x.data)); });
    return st;
}

// Overall (40 a 99) pela fase recente: últimos 8 babas do grupo. Não usa a nota do organizador.
function calcularOverall(babas, nome, posicao) {
    let recentes = [...babas].sort((x, y) => new Date(y.data) - new Date(x.data)).slice(0, 8); if (recentes.length === 0) return 50;
    let jogou = recentes.filter(b => b.presentes.has(nome)); let n = jogou.length; if (n === 0) return 50;
    let gols = 0, ass = 0, crq = 0, ama = 0, verm = 0;
    jogou.forEach(b => { gols += b.g[nome] || 0; ass += b.a[nome] || 0; if (b.craques.includes(nome)) crq++; let c = b.c[nome]; if (c) { ama += c.amarelo; verm += c.vermelho + c.azul; } });
    let freq = n / recentes.length; let gpb = gols / n, apb = ass / n, crqRate = crq / n;
    let ovr = posicao === 'Goleiro'
        ? 64 + 16 * freq + 8 * Math.min(crqRate * 2, 1) + 5 * Math.min(apb, 1) + 4 * Math.min(gpb, 1)
        : 52 + 22 * Math.min(gpb / 2, 1) + 10 * Math.min(apb / 1.5, 1) + 9 * freq + 6 * Math.min(crqRate * 2, 1);
    ovr -= 1.5 * ama + 4 * verm;
    return Math.max(40, Math.min(99, Math.round(ovr)));
}

// ---------- tela: ranking ----------
async function carregarRanking(forcar) {
    let box = document.getElementById('ranking-conteudo'); if (!box) return;
    if (window.rankEstado.carregando) return;
    if (!window.rankEstado.dados || forcar) {
        window.rankEstado.carregando = true; box.innerHTML = '<p class="rank-vazio">Buscando histórico...</p>';
        try { window.rankEstado.dados = await carregarDadosRanking(); window.rankEstado.erro = null; }
        catch (e) { window.rankEstado.erro = e.message || String(e); window.rankEstado.dados = null; }
        window.rankEstado.carregando = false;
    }
    renderizarRanking();
    if (typeof renderizarCampeaoSemana === 'function' && !document.querySelector('#campeao-semana .campeao-editor')) renderizarCampeaoSemana('campeao-semana', window.isModoPublico ? (window.rankEstado.dados && window.rankEstado.dados.campeao) : (currentProfile && currentProfile.campeao_json));
}
// Quem é cada nome: elenco atual tem prioridade; quem saiu usa a última escalação em que apareceu.
function infoJogadores(babas) {
    let m = {}; let d = window.rankEstado.dados;
    [...babas].sort((x, y) => new Date(x.data) - new Date(y.data)).forEach(b => b.presentes.forEach(n => { let i = b.info[n]; m[n] = { nome: n, tipo: (i && i.tipo) || (m[n] && m[n].tipo) || 'Convidado', posicao: (i && i.posicao) || (m[n] && m[n].posicao) || '', noElenco: false }; }));
    (d && d.jogadores || []).forEach(j => { if (j.tipo === 'Convidado') { if (m[j.nome]) { m[j.nome].posicao = j.posicao || m[j.nome].posicao; m[j.nome].foto = j.foto || null; } return; } m[j.nome] = { nome: j.nome, tipo: j.tipo, posicao: j.posicao, foto: j.foto || null, noElenco: true, emDia: Number(j.em_dia) || 0 }; });
    Object.values(m).forEach(i => { i.convidado = !i.noElenco && i.tipo === 'Convidado'; i.saiu = !i.noElenco && i.tipo !== 'Convidado'; });
    return m;
}
function seloJogador(i) { return !i ? '' : i.convidado ? '<span class="selo-jog conv">Convidado</span>' : i.saiu ? '<span class="selo-jog saiu">Saiu do baba</span>' : ''; }

function renderizarRanking() { renderizarRankingTabela(); renderizarListaJogadores(); }

// Lista de todo o elenco (mensalistas), com foto, posição e OVR. Tocar abre a carta.
function renderizarListaJogadores() {
    let box = document.getElementById(window.rankAlvo === 'ranking-pessoal' ? 'jogadores-pessoal' : 'jogadores-painel'); if (!box) return;
    if (!window.rankEstado.dados || !window.rankBabas) { box.innerHTML = '<p class="rank-vazio">Carregando...</p>'; return; }
    let elenco = window.rankInfo || infoJogadores(window.rankBabas);
    let afastados = new Set((typeof jogadores !== 'undefined' ? jogadores : []).filter(j => j.afastado).map(j => j.nome));
    let lista = Object.values(elenco).filter(i => i.noElenco && i.tipo === 'Mensalista' && !afastados.has(i.nome)).sort((a, b) => a.nome.localeCompare(b.nome));
    if (!lista.length) { box.innerHTML = '<p class="rank-vazio">Nenhum jogador no elenco.</p>'; return; }
    let cards = lista.map(i => {
        let ovr = calcularOverall(window.rankBabas, i.nome, i.posicao); let tier = ovr >= 90 ? 'tier-destaque' : ovr >= 80 ? 'tier-ouro' : 'tier-base';
        let foto = fotoValida(i.foto) ? `<img src="${i.foto}" alt="">` : escapeHTML(String(i.nome || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase());
        return `<button type="button" class="jog-card ${tier}" data-nome="${escapeHTML(i.nome.toLowerCase())}" onclick="abrirPerfilJogador('${escapeJS(i.nome)}')">
            <span class="jog-foto">${foto}</span><span class="jog-nome">${escapeHTML(i.nome)}</span>
            <span class="jog-info"><b>${ovr}</b> ${SIGLA_POS[i.posicao] || ''}</span></button>`;
    }).join('');
    box.innerHTML = `<input type="search" class="jog-busca" placeholder="🔍 Buscar jogador..." oninput="filtrarListaJogadores(this)" autocomplete="off">
        <div class="jog-grade">${cards}</div>`;
}
function filtrarListaJogadores(inp) {
    let t = (inp.value || '').trim().toLowerCase(); inp.parentElement.querySelectorAll('.jog-card').forEach(c => c.style.display = c.dataset.nome.includes(t) ? '' : 'none');
}

function renderizarRankingTabela() {
    let box = document.getElementById(window.rankAlvo || 'ranking-conteudo'); if (!box) return; let est = window.rankEstado;
    let chipsPer = RANK_PERIODOS.map(([k, r]) => `<button type="button" class="chip-rank ${est.periodo === k ? 'ativo' : ''}" onclick="mudarPeriodoRanking('${k}')">${r}</button>`).join('');
    let chipsAba = RANK_ABAS.map(([k, r]) => `<button type="button" class="chip-rank ${est.aba === k ? 'ativo' : ''}" onclick="mudarAbaRanking('${k}')">${r}</button>`).join('');
    let topo = `<div class="rank-chips">${chipsPer}</div><div class="rank-chips rank-abas">${chipsAba}</div>`;
    if (est.erro) {
        box.innerHTML = topo + `<p class="rank-vazio">${window.isModoPublico ? 'O ranking ainda não está disponível para este baba.' : 'Não foi possível carregar o histórico. Verifique a internet.'}</p>`; return;
    }
    if (!est.dados) { box.innerHTML = topo; return; }
    let babas = resumirBabas(est.dados); window.rankBabas = babas;
    let st = montarEstatisticas(babas, est.periodo); let elenco = infoJogadores(babas); window.rankInfo = elenco;
    let lista = Object.values(st).filter(s => elenco[s.nome] && (est.quem === 'todos' || elenco[s.nome].tipo === 'Mensalista'));
    if (est.aba === 'duelo') { box.innerHTML = topo + htmlDuelo(lista, elenco); return; }
    let chave = est.aba; let valor = (s) => s[chave];
    let ord = lista.filter(s => valor(s) > 0).sort((x, y) => valor(y) - valor(x) || (chave === 'gols' ? y.assist - x.assist : y.gols - x.gols) || x.nome.localeCompare(y.nome));
    if (ord.length === 0) { box.innerHTML = topo + '<p class="rank-vazio">Ninguém pontuou nesse período ainda.</p>'; return; }
    let rotulo = { gols: 'Gols', assist: 'Assist.', ga: 'G+A', craque: 'Craque', babas: 'Babas', cartoes: 'Cartões' }[chave];
    let pos = 0, ultimo = null;
    let linhas = ord.map((s, i) => {
        if (valor(s) !== ultimo) { pos = i + 1; ultimo = valor(s); }
        let extra = chave === 'cartoes' ? `<span class="rank-extra">${s.amarelo ? '🟨' + s.amarelo : ''} ${s.azul ? '🟦' + s.azul : ''} ${s.vermelho ? '🟥' + s.vermelho : ''}</span>` : '';
        return `<tr class="rank-linha" onclick="abrirPerfilJogador('${escapeJS(s.nome)}')"><td class="rank-pos ${pos <= 3 ? 'top' + pos : ''}">${pos}º</td><td><span class="rank-nome">${escapeHTML(s.nome)} ${seloJogador(elenco[s.nome])}</span>${extra}</td><td class="rank-valor">${valor(s)}</td></tr>`;
    }).join('');
    box.innerHTML = topo + `<table class="tabela-stats tabela-rank"><thead><tr><th style="width:40px;">#</th><th>Jogador</th><th style="width:70px; text-align:center;">${rotulo}</th></tr></thead><tbody>${linhas}</tbody></table><p class="rank-dica">Toque no nome para ver a carta do jogador.</p>`;
}
function mudarPeriodoRanking(p) { window.rankEstado.periodo = p; renderizarRanking(); }
function mudarAbaRanking(a) { window.rankEstado.aba = a; renderizarRanking(); }

// ---------- duelo X1 ----------
function htmlDuelo(lista, elenco) {
    let nomes = [...new Set([...lista.map(s => s.nome), ...Object.values(elenco).filter(i => i.noElenco && (window.rankEstado.quem === 'todos' || i.tipo === 'Mensalista')).map(i => i.nome)])].sort((a, b) => a.localeCompare(b));
    let d = window.rankEstado; if (!d.dueloA || !nomes.includes(d.dueloA)) d.dueloA = nomes[0]; if (!d.dueloB || !nomes.includes(d.dueloB) || d.dueloB === d.dueloA) d.dueloB = nomes.find(n => n !== d.dueloA);
    if (!d.dueloA || !d.dueloB) return '<p class="rank-vazio">Precisa de pelo menos 2 jogadores no elenco.</p>';
    const opcoes = (sel) => nomes.map(n => `<option value="${escapeHTML(n)}" ${n === sel ? 'selected' : ''}>${escapeHTML(n)}${elenco[n] && elenco[n].convidado ? ' (convidado)' : elenco[n] && elenco[n].saiu ? ' (saiu)' : ''}</option>`).join('');
    let por = {}; lista.forEach(s => por[s.nome] = s); let A = por[d.dueloA] || vazioStats(d.dueloA), B = por[d.dueloB] || vazioStats(d.dueloB);
    [A, B].forEach(s => { s.ga = s.gols + s.assist; s.media = s.babas ? s.gols / s.babas : 0; s.cartoes = s.amarelo + s.azul + s.vermelho; });
    let ovA = calcularOverall(window.rankBabas, A.nome, (elenco[A.nome] || {}).posicao), ovB = calcularOverall(window.rankBabas, B.nome, (elenco[B.nome] || {}).posicao);
    let itens = [['Overall', ovA, ovB], ['Gols', A.gols, B.gols], ['Assistências', A.assist, B.assist], ['Babas jogados', A.babas, B.babas], ['Vezes craque', A.craque, B.craque], ['Gols por baba', +A.media.toFixed(1), +B.media.toFixed(1)], ['Cartões', A.cartoes, B.cartoes, true]];
    let placarA = 0, placarB = 0;
    let barras = itens.map(([r, a, b, menor]) => {
        let tot = (a + b) || 1; let venceA = menor ? a < b : a > b, venceB = menor ? b < a : b > a; if (venceA) placarA++; if (venceB) placarB++;
        let fmt = (v) => String(v).replace('.', ',');
        return `<div class="duelo-item"><div class="duelo-rot"><span class="${venceA ? 'vence' : ''}">${fmt(a)}</span><em>${r}</em><span class="${venceB ? 'vence' : ''}">${fmt(b)}</span></div><div class="duelo-barra"><i style="width:${(a / tot) * 100}%"></i><b style="width:${(b / tot) * 100}%"></b></div></div>`;
    }).join('');
    return `<div class="duelo-sel"><select onchange="window.rankEstado.dueloA=this.value; renderizarRanking()">${opcoes(d.dueloA)}</select><span>X</span><select onchange="window.rankEstado.dueloB=this.value; renderizarRanking()">${opcoes(d.dueloB)}</select></div>
        <div class="duelo-placar"><span>${placarA}</span><small>quesitos vencidos</small><span>${placarB}</span></div>${barras}`;
}

// ---------- página do jogador ----------
// Conquistas com níveis (bronze, prata, ouro) no período escolhido.
// Cada item: [ícone, nome, descrição, conquistou?, texto à direita, nível 0-3, progresso p/ o próximo nível]
const NIVEIS_CONQ = ['', 'Bronze', 'Prata', 'Ouro'];
function conquistaComNivel(ic, nome, desc, valor, metas, unidade, fmt, bloqueio) {
    let f = fmt || (v => String(v)); let nivel = bloqueio ? 0 : metas.filter(m => valor >= m).length;
    let prox = bloqueio ? bloqueio : nivel < 3 ? `${f(valor)}/${f(metas[nivel])} ${unidade} para ${NIVEIS_CONQ[nivel + 1]}` : 'Nível máximo!';
    let pct = bloqueio ? 0 : nivel >= 3 ? 100 : Math.min(100, Math.round((valor - (nivel ? metas[nivel - 1] : 0)) / (metas[nivel] - (nivel ? metas[nivel - 1] : 0)) * 100));
    return [ic, nome, desc + ` (${metas.map(f).join(' / ')})`, nivel > 0, nivel ? NIVEIS_CONQ[nivel] : '', nivel, prox, Math.max(0, pct)];
}
function conquistasDoJogador(s, posicao, info) {
    let semCartao = (s.porBaba || []).filter(b => !(b.c && (b.c.amarelo || b.c.azul || b.c.vermelho))).length;
    let media = s.media || 0; const dec = v => Number(v).toFixed(1).replace('.', ',');
    return [
        conquistaComNivel('⚽', 'Hat-trick', 'Vezes com 3+ gols num baba', s.hat || 0, [1, 3, 5], 'vezes'),
        conquistaComNivel('👑', 'Rei do Baba', 'Vezes craque do baba', s.craque || 0, [1, 5, 10], 'vezes'),
        conquistaComNivel('🎯', 'Artilheiro', 'Gols marcados', s.gols || 0, [10, 25, 50], 'gols'),
        conquistaComNivel('🥅', 'Artilheiro do Dia', 'Vezes que mais fez gols no baba', s.artDia || 0, [1, 3, 5], 'vezes'),
        conquistaComNivel('🅰️', 'Garçom', 'Assistências', s.assist || 0, [5, 15, 30], 'assist.'),
        conquistaComNivel('🤝', 'Garçom do Dia', 'Vezes que mais deu assistências no baba', s.garcomDia || 0, [1, 3, 5], 'vezes'),
        conquistaComNivel('🔥', 'Em Chamas', 'Média de gols por baba', media, [1, 1.5, 2], 'de média', dec, (s.babas || 0) < 5 ? `Jogue 5 babas (${s.babas || 0}/5)` : null),
        conquistaComNivel('🏃', 'Fominha', 'Babas jogados', s.babas || 0, [5, 15, 30], 'babas'),
        conquistaComNivel('🕊️', 'Fair Play', 'Babas sem cartão', semCartao, [5, 15, 30], 'babas'),
        conquistaComNivel('🧤', 'Paredão', 'Vezes Paredão do dia (foi para o gol e fechou)', s.paredao || 0, [1, 3, 5], 'vezes'),
        ...(info && info.noElenco && info.tipo === 'Mensalista' ? [conquistaComNivel('💸', 'Pagador em Dia', `Meses de ${new Date().getFullYear()} pagos até o vencimento`, info.emDia || 0, [3, 6, 12], 'meses')] : []),
        ['🟨', 'Casca Grossa', 'Tomou cartão amarelo', s.amarelo > 0, s.amarelo ? s.amarelo + 'x' : '', 0, '', 0],
        ['🟥', 'Ganhou a Rua', 'Tomou cartão vermelho ou azul', s.vermelho + s.azul > 0, (s.vermelho + s.azul) ? (s.vermelho + s.azul) + 'x' : '', 0, '', 0]
    ];
}
function posicaoNoRanking(st, nome, chave) {
    let lista = Object.values(st).filter(s => s[chave] > 0).sort((a, b) => b[chave] - a[chave]); let me = st[nome]; if (!me || !me[chave]) return null;
    return 1 + lista.filter(s => s[chave] > me[chave]).length;
}

window.perfilPeriodo = 'ano';
function abrirPerfilJogador(nome) {
    window.perfilNome = nome;
    if (window.modoPerfilPessoal) { if (typeof mudarAbaPessoal === 'function' && window.perfilPessoalPronto) mudarAbaPessoal('perfil'); renderizarPerfilJogador(); let v = document.getElementById('pp-voltar'); if (v) v.style.display = nome === window.meuNome ? 'none' : 'block'; window.scrollTo(0, 0); return; }
    renderizarPerfilJogador(); let m = document.getElementById('modal-perfil-jogador'); if (m) { m.style.display = 'flex'; m.scrollTop = 0; }
}

// ---------- perfil pessoal (código do jogador) ----------
async function abrirPerfilPessoal(codigo) {
    let data = null; try { const r = await db.rpc('perfil_jogador', { codigo }); if (r.error) return false; data = rankParse(r.data); } catch (e) { return false; }
    if (!data || !data.jogador) return false;
    try { localStorage.setItem('baba_meu_codigo', codigo); } catch (e) {}
    window.modoPerfilPessoal = true; window.isModoPublico = true; window.meuNome = data.jogador.nome; window.meuJogador = data.jogador; window.meuPagamento = data.pagamento || null; window.minhaPresenca = data.presenca || null; window.meuCodigo = codigo;
    ['auth-container', 'app-container'].forEach(id => { let el = document.getElementById(id); if (el) el.style.display = 'none'; });
    let cont = document.getElementById('perfil-pessoal-container'); if (cont) cont.style.display = 'block';
    let tit = document.getElementById('pp-titulo'); if (tit) tit.innerText = (data.baba && data.baba.nome) || 'Pega o Baba';
    let esc = document.getElementById('pp-escudo'); if (esc && data.baba && data.baba.escudo) { esc.src = data.baba.escudo; esc.style.display = 'block'; }
    window.rankEstado.dados = normalizarDadosRpc(data.dados); window.rankEstado.erro = null;
    if (!window.rankEstado.dados.jogadores.some(j => j.nome === data.jogador.nome)) window.rankEstado.dados.jogadores.push(data.jogador);
    window.rankAlvo = 'ranking-pessoal'; window.perfilAlvo = 'perfil-pessoal-conteudo'; window.perfilPeriodo = 'ano';
    renderizarRanking(); abrirPerfilJogador(data.jogador.nome); renderizarFinanceiroPessoal(); renderizarPresencaPessoal();
    if (typeof renderizarCampeaoSemana === 'function') renderizarCampeaoSemana('pp-campeao', window.rankEstado.dados.campeao);
    window.perfilPessoalPronto = true;
    if (typeof iniciarAoVivo === 'function') iniciarAoVivo();
    window.history.replaceState({}, '', window.location.pathname + '?jogador=' + encodeURIComponent(codigo));
    return true;
}
// Quadro de pagamentos: só no perfil pessoal do próprio jogador (os dados nem chegam para os outros).
function htmlMeusPagamentos() {
    let p = window.meuPagamento; let j = window.meuJogador || {}; if (!p) return '';
    const real = (v) => 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',');
    const nomeMes = (k) => { let [a, m] = k.split('-').map(Number); return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''); };
    let html = '<p class="kicker-perfil">💰 Meus pagamentos <span class="selo-jog saiu">só você vê</span></p><div class="pag-box">';
    if (j.tipo !== 'Mensalista') return html + '<div class="pag-resumo">A sua diária é acertada com o sócio que te convidou.</div></div>';
    {
        let pag = rankParse(p.mensalidades) || {}; let valor = (p.valor_combinado !== null && p.valor_combinado !== undefined && p.valor_combinado !== '') ? Number(p.valor_combinado) : (Number(p.valor_mensalidade) || 0);
        let hoje = new Date(); let ano = hoje.getFullYear(); let mesHoje = hoje.getMonth();
        let desde = p.desde ? new Date(p.desde) : null; let mesIni = (desde && !isNaN(desde) && desde.getFullYear() === ano) ? desde.getMonth() : 0;
        let pend = 0, linhas = '';
        for (let m = mesIni; m <= mesHoje; m++) {
            let k = `${ano}-${String(m + 1).padStart(2, '0')}`; let v = pag[k]; let ok = !!v;
            // afastado: depois do mês do afastamento não há cobrança (só aparece se pagou)
            if (!ok && p.afastado_em && k > String(p.afastado_em).substring(0, 7)) continue;
            if (!ok) pend++;
            linhas += `<div class="pag-mes ${ok ? 'ok' : 'pend'}"><b>${nomeMes(k)}</b><span>${ok ? (typeof v === 'number' ? real(v) : 'Pago') : 'Pendente'}</span></div>`;
        }
        let emDia = pend === 0;
        html += `<div class="pag-resumo ${emDia ? 'ok' : 'pend'}">${emDia ? '✅ Mensalidade em dia' : `⚠️ ${pend} ${pend === 1 ? 'mês pendente' : 'meses pendentes'}${valor ? ' · ' + real(pend * valor) : ''}`}</div>`;
        if (valor) html += `<div class="pag-linha">Mensalidade: <b>${real(valor)}</b></div>`;
        html += `<div class="pag-meses">${linhas}</div>`;
    }
    if (typeof htmlCobrancasPessoal === 'function') html += htmlCobrancasPessoal(p, real);
    html += htmlConvidadosDoSocio(p, real);
    if (p.pix) html += `<div class="pag-pix"><span>Chave PIX</span><b id="pag-pix-chave">${escapeHTML(p.pix)}</b><button type="button" class="btn-small" onclick="copiarPixPerfil(this)">📋 Copiar chave</button></div>`;
    return html + '<div class="pag-obs">Dúvidas sobre pagamento? Fale com o organizador.</div></div>';
}
// Diárias dos convidados que o sócio levou (responsabilidade dele): pago se o caixa tem a diária do convidado.
function htmlConvidadosDoSocio(p, real) {
    // só convidados aprovados pelo ADM, cada um com o valor de diária definido na aprovação (ou o padrão)
    let levados = (rankParse(p.convidados_levados) || []).filter(x => x && x.nome); if (!levados.length) return '';
    let padrao = Number(p.valor_diaria) || 0; const valorDe = (c) => (c.valor !== null && c.valor !== undefined && c.valor !== '' && !isNaN(Number(c.valor))) ? Number(c.valor) : padrao;
    let pagas = (rankParse(p.diarias_convidados) || []).map(x => ({ ...x, usada: false }));
    const dia = (s) => { let d = new Date(String(s).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? null : d; };
    let pend = 0, totPend = 0, linhas = '';
    levados.slice().reverse().forEach(c => {
        let d0 = dia(c.data); let achou = pagas.find(x => !x.usada && (x.nome || '').trim().toLowerCase() === c.nome.trim().toLowerCase() && dia(x.data) && d0 && (dia(x.data) - d0) >= 0 && (dia(x.data) - d0) <= 2 * 86400000);
        if (achou) achou.usada = true; else { pend++; totPend += valorDe(c); }
        linhas += `<div class="pag-linha">${d0 ? d0.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : ''} · ${escapeHTML(c.nome)}: <b class="${achou ? 'txt-ok' : 'txt-pend'}">${achou ? 'Pago' + (achou.valor ? ' ' + real(achou.valor) : '') : 'Pendente' + (valorDe(c) ? ' ' + real(valorDe(c)) : '')}</b></div>`;
    });
    return `<p class="kicker-perfil" style="margin-top:14px;">👥 Diárias dos seus convidados</p>
        <div class="pag-resumo ${pend ? 'pend' : 'ok'}">${pend ? `⚠️ ${pend} ${pend === 1 ? 'diária pendente' : 'diárias pendentes'}${totPend ? ' · ' + real(totPend) : ''}` : '✅ Diárias dos convidados em dia'}</div>${linhas}`;
}
function mudarAbaPessoal(aba) {
    document.querySelectorAll('.pp-aba').forEach(b => b.classList.toggle('ativo', b.dataset.aba === aba));
    ['aovivo', 'perfil', 'baba', 'financeiro', 'presenca'].forEach(a => { let el = document.getElementById('pp-aba-' + a); if (el) el.classList.toggle('active', a === aba); });
    window.scrollTo(0, 0);
}
function renderizarFinanceiroPessoal() { let el = document.getElementById('pp-financeiro'); if (el) el.innerHTML = htmlMeusPagamentos() || '<p class="rank-vazio">Sem informações de pagamento.</p>'; }

// ---------- presença no próximo baba (perfil pessoal) ----------
const POSICOES_LISTA = ['Goleiro', 'Zagueiro', 'Lateral', 'Meia', 'Atacante'];
const NOTAS_LISTA = [['6', 'Fora de Série (6)'], ['5', 'Craque (5)'], ['4', 'Bom (4)'], ['3', 'Médio (3)'], ['2', 'Iniciante (2)'], ['1', 'Perna (1)']];
function dataBabaTexto(pr) {
    if (!pr || !pr.data) return ''; let d = new Date(String(pr.data).slice(0, 10) + 'T12:00:00');
    let t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }); return t.charAt(0).toUpperCase() + t.slice(1) + (pr.horario ? ' · ' + pr.horario : '');
}
function renderizarPresencaPessoal() {
    let el = document.getElementById('pp-presenca'); if (!el) return; let pr = window.minhaPresenca; let j = window.meuJogador || {};
    let html = '<p class="kicker-perfil">📅 Próximo baba</p>';
    if (j.tipo !== 'Mensalista') { el.innerHTML = html + '<p class="rank-vazio">A confirmação pelo app é para os mensalistas. Fale com o sócio que te convidou.</p>'; return; }
    if (j.afastado) { el.innerHTML = html + '<p class="rank-vazio">⏸️ Você está afastado do baba. Para voltar, fale com o organizador.</p>'; return; }
    if (j.bloqueado) { el.innerHTML = html + '<div class="pag-resumo pend">🔒 Você está bloqueado por pendência financeira.</div><p class="rank-vazio">Veja os detalhes na aba <b>Financeiro</b>. Depois de pagar, o organizador libera a sua presença.</p>'; return; }
    if (!pr || !pr.data) { el.innerHTML = html + '<p class="rank-vazio">O organizador ainda não definiu o dia do baba.</p>'; return; }
    const doBanco = () => (rankParse(pr.convidados) || []).map(c => ({ nome: c.nome, posicao: c.posicao || '', nivel: c.nivel ? String(c.nivel) : '', aprovado: c.aprovado === true || c.aprovado === 'true', valor: c.valor }));
    let salvos = doBanco();
    if (!window.convidadosEdit) window.convidadosEdit = doBanco();
    const chave = (l) => JSON.stringify(l.filter(c => c.nome.trim()).map(c => [c.nome.trim(), c.posicao || '', c.nivel || '']));
    let alterado = chave(window.convidadosEdit) !== chave(salvos) || window.convidadosEdit.some(c => !c.nome.trim());
    let aberto = !!window.convAberto || alterado;
    let status = pr.vai === true ? '<div class="pag-resumo ok">✅ Você confirmou presença</div>' : pr.vai === false ? '<div class="pag-resumo pend">❌ Você avisou que não vai</div>' : '<div class="pag-resumo">Você ainda não respondeu. Vai jogar?</div>';
    let msg = window.msgPresenca ? `<div class="pres-msg">${window.msgPresenca}</div>` : ''; window.msgPresenca = '';
    const nomePos = c => escapeHTML(c.nome) + (c.posicao ? ` <span class="conv-pos">${escapeHTML(c.posicao)}</span>` : '');
    // situação de cada convidado já enviado: liberado pelo ADM ou aguardando
    let situacao = salvos.length ? `<div class="conv-situacao">${salvos.map(c => `<div class="conv-sit ${c.aprovado ? 'ok' : 'esp'}">
            <span>${nomePos(c)}</span><b>${c.aprovado ? '✅ Liberado pelo ADM' + (c.valor ? ' · diária ' + moedaPerfil(c.valor) : '') : '⏳ Aguardando o ADM'}</b></div>`).join('')}</div>` : '';
    let editor = window.convidadosEdit.map((c, i) => c.aprovado
        ? `<div class="conv-linha conv-travado"><span>✅ ${nomePos(c)} <small>(liberado, só o ADM altera)</small></span>
            <button type="button" class="btn-small btn-acao-outline" onclick="window.convidadosEdit.splice(${i},1); renderizarPresencaPessoal()" aria-label="Tirar da lista">✕</button></div>`
        : `<div class="conv-linha"><input type="text" maxlength="40" placeholder="Nome do convidado" value="${escapeHTML(c.nome)}" oninput="window.convidadosEdit[${i}].nome=this.value; mostrarSalvarConvidados()">
        <select onchange="window.convidadosEdit[${i}].posicao=this.value; mostrarSalvarConvidados()"><option value="">Posição</option>${POSICOES_LISTA.map(p => `<option ${c.posicao === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
        <select onchange="window.convidadosEdit[${i}].nivel=this.value; mostrarSalvarConvidados()" aria-label="Nota do convidado"><option value="">Nota</option>${NOTAS_LISTA.map(([v, t]) => `<option value="${v}" ${c.nivel === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <button type="button" class="btn-small btn-acao-outline" onclick="window.convidadosEdit.splice(${i},1); renderizarPresencaPessoal()" aria-label="Remover">✕</button></div>`).join('');
    let confirmados = rankParse(pr.confirmados) || [];
    let convConf = rankParse(pr.convidados_confirmados) || [];
    let totConv = pr.convidados_confirmados ? convConf.length : confirmados.reduce((t, c) => t + (c.convidados || 0), 0);
    // 1º passo: vai ou não vai. 2º passo (só para quem vai): convidados, recolhidos num botão.
    let botoesResposta = `<div class="pres-botoes"><button type="button" class="btn-vou${pr.vai === true ? ' marcado' : ''}" onclick="confirmarPresencaPessoal(true)">✅ Vou</button><button type="button" class="btn-nao-vou${pr.vai === false ? ' marcado' : ''}" onclick="confirmarPresencaPessoal(false)">❌ Não vou</button></div>`;
    let blocoConv = '';
    if (pr.vai === true) {
        blocoConv = `<p class="kicker-perfil" style="margin-top:16px;">👥 Seus convidados${salvos.length ? ' · ' + salvos.length : ''}</p>${situacao}`;
        if (!aberto) blocoConv += `<button type="button" class="btn-acao-outline" style="margin:8px 0 4px;" onclick="abrirConvidadosPessoal()">${salvos.length ? '✏️ Adicionar ou alterar convidados' : '➕ Levar um convidado'}</button>`;
        else blocoConv += `<div class="conv-editor"><p class="pres-dica" style="margin-top:0;">A diária do convidado fica com você. O ADM confere e libera a vaga.</p>
            ${editor || '<p class="rank-vazio" style="margin:6px 0;">Nenhum convidado.</p>'}
            ${window.convidadosEdit.length < 5 ? `<button type="button" class="btn-acao-outline" style="margin:6px 0 4px;" onclick="window.convidadosEdit.push({nome:'',posicao:'',nivel:''}); renderizarPresencaPessoal(); let c=document.querySelectorAll('.conv-linha input'); if(c.length) c[c.length-1].focus();">➕ Mais um convidado</button>` : ''}
            <div id="bloco-salvar-conv" style="${alterado ? '' : 'display:none;'}">
                <button type="button" class="btn-salvar-conv" onclick="salvarConvidadosPessoal(this)">💾 Salvar convidados</button>
            </div>
            <button type="button" class="btn-link-cancelar" onclick="window.convAberto=false; window.convidadosEdit=null; renderizarPresencaPessoal()">Fechar</button></div>`;
    } else if (pr.vai !== false) blocoConv = '<p class="pres-dica">Depois de tocar em <strong>Vou</strong>, você pode levar convidados.</p>';
    html += `<div class="pres-data">${escapeHTML(dataBabaTexto(pr))}</div>${msg}${status}${botoesResposta}${blocoConv}
        <p class="kicker-perfil" style="margin-top:18px;">Confirmados · ${confirmados.length}${totConv ? ' + ' + totConv + ' convidado' + (totConv > 1 ? 's' : '') : ''}</p>
        ${confirmados.length ? `<ol class="lista-confirmados">${confirmados.map(c => `<li>${escapeHTML(c.nome)}</li>`).join('')}</ol>` : '<p class="rank-vazio">Ninguém confirmou ainda.</p>'}
        ${convConf.length ? `<p class="kicker-perfil" style="margin-top:14px;">👥 Convidados liberados · ${convConf.length}</p>
        <ol class="lista-confirmados">${convConf.map(c => `<li>${escapeHTML(c.nome)}${c.de ? ` <small class="conv-de">(de ${escapeHTML(c.de)})</small>` : ''}</li>`).join('')}</ol>` : ''}`;
    el.innerHTML = html;
}
function abrirConvidadosPessoal() {
    window.convAberto = true; if (!window.convidadosEdit || !window.convidadosEdit.length) window.convidadosEdit = [...(window.convidadosEdit || []), { nome: '', posicao: '', nivel: '' }];
    renderizarPresencaPessoal(); let c = document.querySelectorAll('.conv-linha input'); if (c.length) c[c.length - 1].focus();
}
function moedaPerfil(v) { let n = Number(v); return isNaN(n) ? '' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
function mostrarSalvarConvidados() { let b = document.getElementById('bloco-salvar-conv'); if (b) b.style.display = ''; }
async function enviarPresenca(vai, convidados) {
    document.querySelectorAll('#pp-presenca button').forEach(b => b.disabled = true);
    const { error } = await db.rpc('confirmar_presenca', { codigo: window.meuCodigo, vai, convidados });
    if (error) { alert('Não foi possível salvar: ' + (error.message || 'verifique a internet')); document.querySelectorAll('#pp-presenca button').forEach(b => b.disabled = false); return false; }
    // recarrega para atualizar a lista de confirmados
    const r = await db.rpc('perfil_jogador', { codigo: window.meuCodigo }); let d = rankParse(r.data);
    if (d) { window.minhaPresenca = d.presenca || window.minhaPresenca; window.meuPagamento = d.pagamento || window.meuPagamento; }
    window.convidadosEdit = null; window.convAberto = false; renderizarPresencaPessoal(); renderizarFinanceiroPessoal(); return true;
}
// Vou / Não vou: mantém os convidados já salvos ao confirmar; "não vou" limpa.
async function confirmarPresencaPessoal(vai) {
    let salvos = (rankParse((window.minhaPresenca || {}).convidados) || []).map(c => ({ nome: c.nome, posicao: c.posicao || '', nivel: c.nivel || '' }));
    if (!vai && salvos.length && !confirm('Você tinha convidados na lista. Avisar que não vai tira eles também. Continuar?')) return;
    window.msgPresenca = vai ? '✅ Presença confirmada! Se for levar alguém, adicione abaixo.' : 'Tudo certo, avisamos o organizador que você não vai.';
    await enviarPresenca(vai, vai ? salvos : []);
}
async function salvarConvidadosPessoal(btn) {
    let edit = window.convidadosEdit || [];
    if (edit.some(c => !c.nome.trim() && (c.posicao || c.nivel))) return alert('Falta o nome de um convidado.');
    let lista = edit.filter(c => c.nome.trim()).map(c => ({ nome: c.nome.trim(), posicao: c.posicao || '', nivel: c.nivel || '' }));
    if (btn) btn.innerText = 'Salvando...';
    window.msgPresenca = lista.length ? `✅ ${lista.length === 1 ? 'Convidado enviado' : lista.length + ' convidados enviados'} ao organizador. Quando ele liberar, aparece aqui.` : 'Convidados removidos.';
    await enviarPresenca(true, lista);
}
function copiarPixPerfil(btn) {
    let chave = (window.meuPagamento && window.meuPagamento.pix) || ''; if (!chave) return;
    (navigator.clipboard ? navigator.clipboard.writeText(chave) : Promise.reject()).then(() => { btn.innerText = '✅ Copiada'; setTimeout(() => btn.innerText = '📋 Copiar chave', 2500); }).catch(() => prompt('Copie a chave PIX:', chave));
}
function voltarMeuPerfil() { abrirPerfilJogador(window.meuNome); }
function sairPerfilPessoal() { try { localStorage.removeItem('baba_meu_codigo'); } catch (e) {} window.location.href = window.location.pathname; }
function fecharPerfilJogador() { let m = document.getElementById('modal-perfil-jogador'); if (m) m.style.display = 'none'; }
function mudarPeriodoPerfil(p) { window.perfilPeriodo = p; renderizarPerfilJogador(); }

function renderizarPerfilJogador() {
    let box = document.getElementById(window.perfilAlvo || 'perfil-jogador-conteudo'); if (!box || !window.rankBabas) return;
    let nome = window.perfilNome; let elenco = window.rankInfo || infoJogadores(window.rankBabas); let j = elenco[nome] || { nome, posicao: '' };
    let per = window.perfilPeriodo; let st = montarEstatisticas(window.rankBabas, per); let s = st[nome] || vazioStats(nome);
    s.ga = s.gols + s.assist; s.media = s.babas ? s.gols / s.babas : 0; s.cartoes = s.amarelo + s.azul + s.vermelho;
    let ovr = calcularOverall(window.rankBabas, nome, j.posicao); let tier = ovr >= 90 ? 'tier-destaque' : ovr >= 80 ? 'tier-ouro' : 'tier-base';
    let iniciais = nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
    let podeTrocarFoto = window.modoPerfilPessoal && nome === window.meuNome;
    let fmt = (v) => String(v).replace('.', ',');
    let stat = (v, r) => `<div><b>${v}</b><span>${r}</span></div>`;
    let rotPer = { mes: 'do mês', ano: 'de ' + new Date().getFullYear(), carreira: 'da carreira' }[per];
    let posR = [['gols', 'na artilharia'], ['assist', 'nas assistências']].map(([k, r]) => { let p = posicaoNoRanking(st, nome, k); return p ? `${p}º ${r}` : null; }).filter(Boolean);
    let conq = conquistasDoJogador(s, j.posicao, j); let qtdConq = conq.filter(c => c[3]).length; let medalhas = [3, 2, 1].map(n => conq.filter(c => c[5] === n).length);
    let big = (v, r, cls) => `<div class="perfil-num ${cls || ''}"><b>${v}</b><span>${r}</span></div>`;
    let ultimos = s.porBaba.slice(0, 8).map(b => {
        let tags = (b.craque ? '<span class="tag-craque">👑 Craque</span>' : '') + (b.artDia ? '<span class="tag-craque">🥅 Artilheiro</span>' : '') + (b.garcomDia ? '<span class="tag-craque">🤝 Garçom</span>' : '') + (b.paredao ? '<span class="tag-craque">🧤 Paredão</span>' : '') + (b.c.amarelo ? '🟨'.repeat(b.c.amarelo) : '') + (b.c.azul ? '🟦'.repeat(b.c.azul) : '') + (b.c.vermelho ? '🟥'.repeat(b.c.vermelho) : '');
        let d = new Date(b.data); let dt = isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
        return `<tr><td>${dt}</td><td>${b.g || '–'}</td><td>${b.a || '–'}</td><td style="text-align:left;">${tags}</td></tr>`;
    }).join('');
    box.innerHTML = `
        <div class="carta ${tier}">
            <div class="carta-topo"><div class="carta-ovr">${ovr}<small>${SIGLA_POS[j.posicao] || ''}</small></div><div class="carta-sel">OVR</div></div>
            <div class="carta-foto">${fotoValida(j.foto) ? `<img src="${j.foto}" alt="">` : `<span>${escapeHTML(iniciais)}</span>`}</div>
            ${podeTrocarFoto ? `<button type="button" class="carta-btn-foto" onclick="escolherFotoPessoal()">📷 ${fotoValida(j.foto) ? 'Trocar foto' : 'Adicionar foto'}</button>` : ''}
            <div class="carta-nome">${escapeHTML(nome)}</div>
            <div class="carta-stats">${stat(s.gols, 'GOL')}${stat(s.assist, 'AST')}${stat(s.craque, 'CRQ')}${stat(fmt(s.media.toFixed(1)), 'MÉD')}</div>
            <div class="carta-leg">Overall da fase recente (últimos 8 babas)</div>
        </div>
        <p class="kicker-perfil">${escapeHTML(j.posicao || 'Jogador')} ${seloJogador(j)}</p>
        <h3 class="perfil-titulo">${escapeHTML(nome)}</h3>
        <div class="rank-chips">${RANK_PERIODOS.map(([k, r]) => `<button type="button" class="chip-rank ${per === k ? 'ativo' : ''}" onclick="mudarPeriodoPerfil('${k}')">${r}</button>`).join('')}</div>
        ${posR.length ? `<p class="perfil-posicoes">🏆 ${posR.join(' · ')} ${rotPer}</p>` : ''}
        <div class="perfil-grid">
            ${big(s.gols, 'Gols')}${big(s.assist, 'Assistências')}${big(s.babas, 'Babas jogados')}${big(s.craque, 'Vezes craque', 'ouro')}
            ${big(fmt(s.media.toFixed(1)), 'Gols por baba')}${big(s.amarelo, 'Amarelos 🟨')}${big(s.azul, 'Azuis 🟦')}${big(s.vermelho, 'Vermelhos 🟥')}
        </div>
        <p class="kicker-perfil">Conquistas · ${qtdConq}/${conq.length}${medalhas.some(x => x) ? ` <span class="conq-medalhas">${medalhas[0] ? '🥇' + medalhas[0] + ' ' : ''}${medalhas[1] ? '🥈' + medalhas[1] + ' ' : ''}${medalhas[2] ? '🥉' + medalhas[2] : ''}</span>` : ''}</p>
        <div class="conquistas">${conq.map(([ic, n, d, ok, q, nv, prox, pct]) => `<div class="conquista ${ok ? '' : 'bloq'} ${nv ? 'nivel-' + nv : ''}" title="${escapeHTML(d)}"><span class="c-ic">${ic}</span><b>${n}</b><small>${prox || d}</small>${ok && q ? `<em>${q}</em>` : ''}${prox && nv < 3 ? `<i class="c-barra"><i style="width:${pct}%"></i></i>` : ''}</div>`).join('')}</div>
        <p class="kicker-perfil">Últimos babas</p>
        ${ultimos ? `<table class="tabela-stats perfil-tab"><thead><tr><th>Data</th><th>G</th><th>A</th><th style="text-align:left;">Destaques</th></tr></thead><tbody>${ultimos}</tbody></table>` : '<p class="rank-vazio">Ainda não tem babas registrados nesse período.</p>'}
        <button type="button" class="btn-whatsapp" style="margin-top:18px;" onclick="compartilharPerfilJogador()">📱 Compartilhar no WhatsApp</button>`;
    window.perfilResumo = { nome, s, per: rotPer, ovr, posR, posicao: j.posicao };
}

function compartilharPerfilJogador() {
    let r = window.perfilResumo; if (!r) return; let s = r.s; let pl = (v, um, varios) => `${v} ${v === 1 ? um : varios}`;
    let baba = (document.getElementById('top-bar-title') || {}).innerText || 'Pega o Baba';
    let linhas = [`⚽ *${r.nome.toUpperCase()}* · ${baba}`, `⭐ Overall ${r.ovr}${r.posicao ? ' · ' + r.posicao : ''}`, `📅 Números ${r.per}`, '',
        `⚽ ${pl(s.gols, 'gol', 'gols')}`, `🅰️ ${pl(s.assist, 'assistência', 'assistências')}`, `🏟️ ${pl(s.babas, 'baba jogado', 'babas jogados')}`,
        `📈 ${s.media.toFixed(1).replace('.', ',')} gols por baba`, `👑 ${s.craque}x craque do baba`];
    if (r.posR.length) linhas.push('', `🏆 ${r.posR.join(' · ')}`);
    let cod = window.modoPerfilPessoal ? null : (window.isModoPublico ? window.codigoPublico : window.codigoAcessoAtual); // código pessoal nunca vai no link
    if (cod) linhas.push('', `👉 Veja o baba: ${location.origin}${location.pathname}?code=${cod}`);
    window.open(`https://wa.me/?text=${encodeURIComponent(linhas.join('\n'))}`, '_blank', 'noopener');
}

// ---------- foto do jogador ----------
// Só aceita a imagem que o próprio app gerou (JPEG pequeno em base64).
function fotoValida(f) { return typeof f === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f) && f.length < 200000; }
// Recorta em quadrado e reduz para 200x200 (fica com uns 10 KB), no próprio celular.
function reduzirFoto(file) {
    return new Promise((ok, erro) => {
        if (!file || !/^image\//.test(file.type || 'image/')) return erro(new Error('Escolha uma imagem.'));
        let url = URL.createObjectURL(file); let img = new Image();
        img.onload = () => { let lado = Math.min(img.width, img.height); let c = document.createElement('canvas'); c.width = c.height = 200;
            c.getContext('2d').drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 200, 200);
            URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.78)); };
        img.onerror = () => { URL.revokeObjectURL(url); erro(new Error('Não foi possível ler a imagem.')); }; img.src = url;
    });
}
function escolherArquivoFoto(depois) {
    let inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => { let f = inp.files && inp.files[0]; if (!f) return; try { await depois(await reduzirFoto(f)); } catch (e) { alert(e.message || 'Erro na imagem.'); } };
    inp.click();
}
// Jogador troca a própria foto pelo código pessoal.
function escolherFotoPessoal() {
    escolherArquivoFoto(async (foto) => {
        const { error } = await db.rpc('definir_foto', { codigo: window.meuCodigo, foto });
        if (error) return alert(/definir_foto|function|schema/i.test(error.message || '') ? 'A foto ainda não foi ativada pelo organizador.' : 'Não foi possível salvar a foto: ' + error.message);
        let d = window.rankEstado && window.rankEstado.dados; if (d) (d.jogadores || []).forEach(j => { if (j.nome === window.meuNome) j.foto = foto; });
        window.rankInfo = null; renderizarRanking(); renderizarPerfilJogador();
    });
}
