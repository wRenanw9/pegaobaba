// =====================================================================
// ELENCO (ADM): caixa de "Adicionar jogador" recolhida e página de cada jogador,
// aberta ao tocar no nome, com dados, pagamento, código pessoal, carta e exclusão.
// =====================================================================

function abrirFormElenco() {
    let c = document.getElementById('card-formulario'); let b = document.getElementById('btn-abrir-form-elenco');
    if (c) c.style.display = ''; if (b) b.style.display = 'none';
    let n = document.getElementById('nome'); if (n) n.focus();
}
function fecharFormElenco() {
    let c = document.getElementById('card-formulario'); let b = document.getElementById('btn-abrir-form-elenco');
    if (c) c.style.display = 'none'; if (b) b.style.display = '';
    if (typeof cancelarEdicao === 'function') cancelarEdicao();
}

function abrirFichaJogador(id) {
    if (window.fichaId !== id) window.fichaAba = 'dados'; window.fichaId = id; if (!renderizarFichaJogador()) return;
    let m = document.getElementById('modal-ficha-jogador'); if (m) { m.style.display = 'flex'; m.scrollTop = 0; }
}
function fecharFichaJogador() { let m = document.getElementById('modal-ficha-jogador'); if (m) m.style.display = 'none'; window.fichaId = null; }

function renderizarFichaJogador() {
    let box = document.getElementById('ficha-jogador-conteudo'); let idx = jogadores.findIndex(x => x.id === window.fichaId);
    if (!box || idx === -1) { fecharFichaJogador(); return false; }
    let j = jogadores[idx]; let mesKey = mesLocal(); let ehMensal = j.tipo === 'Mensalista';
    let pago = ehMensal ? !!(j.pagamentos_json && j.pagamentos_json[mesKey]) : !!j.pagou;
    let nomeMes = new Date().toLocaleDateString('pt-BR', { month: 'long' });
    const op = (lista, v) => lista.map(([val, txt]) => `<option value="${val}"${String(v) === String(val) ? ' selected' : ''}>${txt}</option>`).join('');
    let socio = j.responsavel_id ? jogadores.find(x => x.id === j.responsavel_id) : null;
    let temCarta = typeof abrirPerfilJogador === 'function';
    let combinado = valorCombinado(j); let padrao = ehMensal ? (parseFloat((document.getElementById('valor-mensalista') || {}).value) || 0) : (parseFloat((document.getElementById('valor-convidado') || {}).value) || 0);
    let valorPagoAgora = null;
    if (pago && ehMensal) { let v = j.pagamentos_json[mesKey]; valorPagoAgora = typeof v === 'number' ? v : padrao; }
    if (pago && !ehMensal) { let d = typeof diariaDoConvidado === 'function' ? diariaDoConvidado(j) : null; valorPagoAgora = d ? Number(d.valor) || 0 : null; }

    let bloqueado = typeof estaBloqueado === 'function' && estaBloqueado(j);
    let aba = window.fichaAba === 'financeiro' ? 'financeiro' : 'dados';
    let fin = resumoFinanceiroFicha(j, padrao);
    box.innerHTML = `${bloqueado ? `<div class="ficha-afastado ficha-bloqueado">🔒 <b>Bloqueado</b> · ${textoMotivoBloqueio(j)}. Não confirma presença nem entra no sorteio até você liberar.</div>` : ''}${j.afastado ? '<div class="ficha-afastado">⏸️ <b>Afastado</b> · fora das listas, da presença e do sorteio. Histórico, código e pagamentos ficam guardados.</div>' : ''}
        <div class="ficha-topo">
            <div class="ficha-foto-linha">
                <div class="ficha-foto">${fotoValida(j.foto) ? `<img src="${j.foto}" alt="">` : escapeHTML((j.nome || '?').trim().charAt(0).toUpperCase())}</div>
                <div class="ficha-foto-botoes"><button type="button" class="btn-small btn-acao-outline" onclick="fichaTrocarFoto()">📷 ${fotoValida(j.foto) ? 'Trocar foto' : 'Adicionar foto'}</button>${fotoValida(j.foto) ? `<button type="button" class="btn-small btn-acao-outline" onclick="fichaSalvarFoto(null)">Remover</button>` : ''}</div>
            </div>
            <h3 class="ficha-nome">${escapeHTML(j.nome)}</h3>
            <div class="ficha-tags"><span class="selo-jog ${ehMensal ? '' : 'conv'}">${escapeHTML(j.tipo)}</span>${j.posicao ? `<span class="badge">${escapeHTML(j.posicao)}</span>` : ''}${socio ? `<span class="ficha-socio">convidado de <strong>${escapeHTML(socio.nome)}</strong></span>` : ''}</div>
        </div>

        <div class="ficha-abas">
            <button type="button" class="pp-aba${aba === 'dados' ? ' ativo' : ''}" onclick="mudarAbaFicha('dados')">👤 Dados</button>
            <button type="button" class="pp-aba${aba === 'financeiro' ? ' ativo' : ''}" onclick="mudarAbaFicha('financeiro')">💰 Financeiro${fin.aberto > 0 ? ' <span class="ficha-ponto">●</span>' : ''}</button>
        </div>
        <div class="ficha-painel" style="${aba === 'financeiro' ? '' : 'display:none;'}">
        <div class="ficha-fin-resumo">
            <div class="${fin.aberto > 0 ? 'pend' : 'ok'}"><small>Em aberto</small><b>${moeda(fin.aberto)}</b></div>
            <div class="ok"><small>Pago em ${fin.ano}</small><b>${moeda(fin.pagoAno)}</b></div>
        </div>
        <p class="kicker-perfil">💰 ${ehMensal ? 'Mensalidade de ' + nomeMes : 'Diária de hoje'}</p>
        <button type="button" class="ficha-pag ${pago ? 'ok' : 'pend'}" onclick="fichaAlternarPagamento()">${pago ? '✅ Pago' : '⚠️ Pendente'}${pago && valorPagoAgora !== null ? ' · ' + moeda(valorPagoAgora) : ''} <small>· toque para ${pago ? 'desfazer' : 'marcar como pago'}</small></button>
        ${pago && valorPagoAgora !== null ? `<button type="button" class="btn-small btn-acao-outline ficha-mudar-pago" onclick="fichaMudarValorPago()">✏️ Mudar o valor ${ehMensal ? 'deste mês' : 'desta diária'}</button>` : ''}
        <div class="ficha-valor">
            <label>Valor combinado ${ehMensal ? 'da mensalidade' : 'da diária'}
                <input type="number" id="ficha-valor-combinado" min="0" step="0.01" inputmode="decimal" value="${combinado !== null ? combinado : ''}" placeholder="Padrão: ${moeda(padrao)}">
            </label>
            <button type="button" class="btn-small btn-acao-outline" onclick="salvarValorCombinado(this)">Salvar</button>
        </div>
        <p class="pres-dica" style="margin-top:2px;">${combinado !== null ? `Paga <b>${moeda(combinado)}</b> (combinado). Apague o valor para voltar ao padrão.` : 'Em branco = valor padrão do baba. Use para desconto ou preço diferente.'}</p>

        ${fin.mesesHtml}
        ${typeof htmlBloqueioFicha === 'function' && j.tipo === 'Mensalista' ? htmlBloqueioFicha(j) : ''}
        ${typeof htmlCobrancasFicha === 'function' ? htmlCobrancasFicha(j) : ''}
        ${fin.convidadosHtml}
        </div>
        <div class="ficha-painel" style="${aba === 'dados' ? '' : 'display:none;'}">
        <p class="kicker-perfil">✏️ Dados do jogador</p>
        <div class="ficha-form">
            <label>Nome<input type="text" id="ficha-nome" value="${escapeHTML(j.nome)}" maxlength="40" autocomplete="off"></label>
            <label>Tipo<select id="ficha-tipo">${op([['Mensalista', 'Mensalista'], ['Convidado', 'Convidado']], j.tipo)}</select></label>
            <label>Posição<select id="ficha-posicao">${op([['Goleiro', 'Goleiro'], ['Zagueiro', 'Zagueiro'], ['Lateral', 'Lateral'], ['Meia', 'Meia'], ['Atacante', 'Atacante']], j.posicao)}</select></label>
            <label>Nota<select id="ficha-nivel">${op([['6', 'Fora de Série (6)'], ['5', 'Craque (5)'], ['4', 'Bom (4)'], ['3', 'Médio (3)'], ['2', 'Iniciante (2)'], ['1', 'Perna (1)']], j.nivel)}</select></label>
        </div>
        <button type="button" class="btn-salvar-conv" onclick="salvarFichaJogador(this)">💾 Salvar alterações</button>

        <p class="kicker-perfil">Mais</p>
        <div class="ficha-mais">
            <button type="button" class="btn-acao-outline" onclick="mostrarCodigoJogador('${j.id}')">🔑 Código pessoal</button>
            ${temCarta ? `<button type="button" class="btn-acao-outline" onclick="verCartaDaFicha(this)">📊 Ver carta e números</button>` : ''}
            <button type="button" class="btn-acao-outline" onclick="alternarAfastado(this)">${j.afastado ? '↩️ Reativar no baba' : '⏸️ Afastar do baba'}</button>
            <button type="button" class="btn-acao-outline ficha-excluir" onclick="excluirPelaFicha()">🗑️ Excluir do elenco</button>
        </div>
        </div>`;
    return true;
}

function mudarAbaFicha(aba) { window.fichaAba = aba; renderizarFichaJogador(); }

// Tudo o que o jogador deve ou já pagou no ano: mensalidades mês a mês, cobranças avulsas e diárias dos convidados dele.
function resumoFinanceiroFicha(j, padrao) {
    let hoje = new Date(); let ano = hoje.getFullYear(); let mesHoje = hoje.getMonth(); let ehMensal = j.tipo === 'Mensalista';
    let pag = j.pagamentos_json || {}; let aberto = 0, pagoAno = 0, mesesHtml = '', convidadosHtml = '';
    if (ehMensal) {
        let desde = j.created_at ? new Date(j.created_at) : null; let mesIni = (desde && !isNaN(desde) && desde.getFullYear() === ano) ? desde.getMonth() : 0;
        let limite = j.afastado && j.afastado_em ? String(j.afastado_em).substring(0, 7) : null;
        let mensal = valorMensalidadeDe(j) || padrao || 0; let cel = '', pend = 0;
        for (let m = mesIni; m <= mesHoje; m++) {
            let k = `${ano}-${String(m + 1).padStart(2, '0')}`; let v = pag[k]; let ok = !!v;
            if (!ok && limite && k > limite) continue;
            let valor = ok ? (typeof v === 'number' ? v : (padrao || mensal)) : mensal;
            if (ok) pagoAno += valor; else { aberto += mensal; pend++; }
            let nome = new Date(ano, m, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
            cel += `<button type="button" class="pag-mes ${ok ? 'ok' : 'pend'}" onclick="fichaAlternarMes('${k}')" title="Toque para ${ok ? 'desfazer' : 'marcar como pago'}"><b>${nome}</b><span>${ok ? moeda(valor) : 'Pendente'}</span></button>`;
        }
        mesesHtml = `<p class="kicker-perfil">📅 Mensalidades de ${ano}${pend ? ` · <span class="txt-pend">${pend} pendente${pend > 1 ? 's' : ''}</span>` : ''}</p>
            <div class="pag-meses">${cel || '<p class="rank-vazio">Nenhum mês ainda.</p>'}</div><p class="pres-dica" style="margin-top:4px;">Toque num mês para marcar como pago ou desfazer.</p>`;
    } else {
        let d = typeof diariaDoConvidado === 'function' ? diariaDoConvidado(j) : null; if (d) pagoAno += Number(d.valor) || 0;
    }
    (typeof cobrancasDe === 'function' ? cobrancasDe(j) : []).forEach(c => {
        if (!c.pago) aberto += Number(c.valor) || 0; else if (String(c.pago_em || c.data || '').startsWith(String(ano))) pagoAno += Number(c.valor) || 0;
    });
    // diárias dos convidados que ele levou (já pagas, estão no caixa com o nome dele como responsável)
    let diarias = (window.despesasMensaisGlobais || []).filter(c => (c.operacao || 'saida') === 'entrada' && c.categoria === 'diaria' && c.responsavel_id === j.id && String(c.data || '').startsWith(String(ano)));
    if (diarias.length) {
        let tot = diarias.reduce((t, c) => t + (Number(c.valor) || 0), 0); pagoAno += tot;
        convidadosHtml = `<p class="kicker-perfil" style="margin-top:14px;">👥 Diárias dos convidados dele · ${moeda(tot)}</p>
            <div class="pag-box">${diarias.slice().sort((a, b) => String(b.data).localeCompare(String(a.data))).map(c => `<div class="pag-linha">${String(c.data || '').substring(0, 10).split('-').reverse().join('/')} · ${escapeHTML(c.jogador_nome || (c.desc || '').replace(/^Diária de convidado - /, ''))}: <b class="txt-ok">Pago ${moeda(c.valor)}</b></div>`).join('')}</div>`;
    }
    return { ano, aberto, pagoAno, mesesHtml, convidadosHtml };
}
async function fichaAlternarMes(k) {
    let idx = jogadores.findIndex(x => x.id === window.fichaId); if (idx === -1) return; let j = jogadores[idx];
    let pago = !!(j.pagamentos_json || {})[k]; let [a, m] = k.split('-').map(Number); let nome = new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
    if (pago && !await customConfirm('Desfazer pagamento', `Marcar ${nome} de <strong>${escapeHTML(j.nome)}</strong> como pendente?`, 'Desfazer', 'Cancelar', 'var(--warning)')) return;
    await alternarMensalidade(j.id, idx, k); renderizarFichaJogador();
}

async function fichaAlternarPagamento() {
    let idx = jogadores.findIndex(x => x.id === window.fichaId); if (idx === -1) return; let j = jogadores[idx];
    if (j.tipo === 'Mensalista') await alternarMensalidade(j.id, idx); else await alternarPagamentoDiaria(idx);
    renderizarFichaJogador();
}

// Usa a mesma gravação do formulário do elenco (mantém o arquivamento das mensalidades ao trocar de tipo).
async function salvarFichaJogador(btn) {
    let idx = jogadores.findIndex(x => x.id === window.fichaId); if (idx === -1) return;
    let nome = (document.getElementById('ficha-nome').value || '').trim(); if (!nome) return alert('Preencha o nome.');
    let campos = { nome: nome, tipo: document.getElementById('ficha-tipo').value, posicao: document.getElementById('ficha-posicao').value, nivel: document.getElementById('ficha-nivel').value };
    let j = jogadores[idx];
    if (j.nome === campos.nome && j.tipo === campos.tipo && j.posicao === campos.posicao && String(j.nivel) === String(campos.nivel)) return fecharFichaJogador();
    if (j.tipo === 'Mensalista' && campos.tipo !== 'Mensalista' && !confirm(`${j.nome} deixa de ser mensalista. O que ele já pagou fica guardado no caixa. Continuar?`)) return;
    ['nome', 'tipo', 'posicao', 'nivel'].forEach(k => { let el = document.getElementById(k); if (el) el.value = campos[k]; });
    jogadorEdicaoId = j.id; if (btn) { btn.disabled = true; btn.innerText = 'Salvando...'; }
    await adicionarJogador();
    let depois = jogadores.find(x => x.id === window.fichaId);
    if (depois && depois.nome === campos.nome && depois.tipo === campos.tipo) { fecharFichaJogador(); customAlert('✅ Salvo', `Dados de <strong>${escapeHTML(depois.nome)}</strong> atualizados.`, 'OK', 'var(--supabase)'); }
    else { if (btn) { btn.disabled = false; btn.innerText = '💾 Salvar alterações'; } }
}

// Afastar: sai das listas, da presença e do sorteio, mas o cadastro (código, foto, pagamentos) fica guardado.
async function alternarAfastado(btn) {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return; let novo = !j.afastado;
    let ok = await customConfirm(novo ? '⏸️ Afastar do baba' : '↩️ Reativar no baba', novo
        ? `<strong>${escapeHTML(j.nome)}</strong> sai do sorteio, da lista de presença e das cobranças dos próximos meses.<br><br>O histórico, o código pessoal, a foto e os pagamentos ficam guardados. Dá para reativar quando quiser.`
        : `<strong>${escapeHTML(j.nome)}</strong> volta para o elenco, o sorteio e a lista de presença.`, novo ? 'Afastar' : 'Reativar', 'Cancelar', 'var(--primary)');
    if (!ok) return; if (btn) btn.disabled = true;
    let quando = novo ? hojeLocal() : null;
    const { error } = await db.from('jogadores').update({ afastado: novo, afastado_em: quando }).eq('id', j.id);
    if (btn) btn.disabled = false;
    if (error) return alert('Não foi possível salvar: ' + (/afastado/.test(error.message || '') ? 'falta rodar o comando sql/afastado.sql no Supabase.' : (error.message || 'verifique a internet')));
    j.afastado = novo; j.afastado_em = quando; if (novo) { j.presente = false; j.ordemChegada = 0; if (typeof salvarEstadoLocal === 'function') salvarEstadoLocal(); }
    atualizarListas(); if (typeof atualizarFinanceiro === 'function') atualizarFinanceiro(); renderizarFichaJogador();
}

async function excluirPelaFicha() {
    let idx = jogadores.findIndex(x => x.id === window.fichaId); if (idx === -1) return; let id = jogadores[idx].id;
    await removerJogador(id, idx);
    if (!jogadores.some(x => x.id === id)) fecharFichaJogador();
}

// A carta usa o histórico do ranking; se ele ainda não foi carregado (Painel não aberto), busca antes.
async function verCartaDaFicha(btn) {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return;
    if (!window.rankBabas || window.rankEstado.dados == null) {
        if (btn) { btn.disabled = true; btn.innerText = 'Buscando histórico...'; }
        await carregarRanking(false);
        if (btn) { btn.disabled = false; btn.innerText = '📊 Ver carta e números'; }
        if (!window.rankBabas) return alert('Não foi possível carregar o histórico. Verifique a internet.');
    }
    fecharFichaJogador(); abrirPerfilJogador(j.nome);
}

function fichaTrocarFoto() { escolherArquivoFoto(fichaSalvarFoto); }
async function fichaSalvarFoto(foto) {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return;
    if (!foto && !confirm(`Remover a foto de ${j.nome}?`)) return;
    const { error } = await db.from('jogadores').update({ foto: foto || null }).eq('id', j.id);
    if (error) return alert(/foto/.test(error.message || '') ? 'Falta rodar o comando do banco (foto_jogador.sql) no Supabase.' : 'Não foi possível salvar a foto: ' + error.message);
    j.foto = foto || null; if (window.rankEstado) { window.rankEstado.dados = null; window.rankBabas = null; }
    renderizarFichaJogador();
}

function moeda(v) { return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ','); }

// Valor combinado (fixo) do jogador: mensalidade ou diária diferente do padrão. Em branco volta ao padrão.
async function salvarValorCombinado(btn) {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return;
    let txt = (document.getElementById('ficha-valor-combinado').value || '').trim().replace(',', '.');
    let valor = txt === '' ? null : Number(txt);
    if (valor !== null && (isNaN(valor) || valor < 0)) return alert('Digite um valor válido (ex.: 50).');
    if (btn) { btn.disabled = true; btn.innerText = '...'; }
    const { error } = await db.from('jogadores').update({ valor_combinado: valor }).eq('id', j.id);
    if (btn) { btn.disabled = false; btn.innerText = 'Salvar'; }
    if (error) return alert(/valor_combinado/.test(error.message || '') ? 'Falta rodar o comando do banco (valor_combinado.sql) no Supabase.' : 'Não foi possível salvar: ' + error.message);
    j.valor_combinado = valor; renderizarFichaJogador();
}

// Ajusta só o valor já pago (deste mês, ou a diária de hoje), sem mudar o combinado.
async function fichaMudarValorPago() {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return; let mesKey = mesLocal();
    let ehMensal = j.tipo === 'Mensalista'; let atual = null; let diaria = null;
    if (ehMensal) { let v = (j.pagamentos_json || {})[mesKey]; if (!v) return; atual = typeof v === 'number' ? v : valorMensalidadeDe(j); }
    else { diaria = diariaDoConvidado(j); if (!diaria) return; atual = Number(diaria.valor) || 0; }
    let txt = prompt(`Valor pago por ${j.nome} ${ehMensal ? 'neste mês' : 'nesta diária'} (R$):`, String(atual).replace('.', ',')); if (txt === null) return;
    let valor = Number(String(txt).trim().replace(',', '.')); if (isNaN(valor) || valor < 0) return alert('Digite um valor válido (ex.: 50).');
    if (ehMensal) {
        let antes = j.pagamentos_json[mesKey]; j.pagamentos_json[mesKey] = valor || true;
        const { error } = await db.from('jogadores').update({ pagamentos_json: j.pagamentos_json }).eq('id', j.id);
        if (error) { j.pagamentos_json[mesKey] = antes; return alert('Não foi possível salvar: ' + error.message); }
    } else {
        let idEntrada = diaria.id;
        let erro = await alterarCaixaNaNuvem(lista => { let e = lista.find(c => c.id === idEntrada); if (e) e.valor = valor; });
        if (erro) return alert('Não foi possível salvar no caixa. Verifique a internet.');
    }
    atualizarListas(); atualizarFinanceiro(); renderizarFichaJogador();
}
