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
    window.fichaId = id; if (!renderizarFichaJogador()) return;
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

    box.innerHTML = `
        <div class="ficha-topo">
            <div class="ficha-foto-linha">
                <div class="ficha-foto">${fotoValida(j.foto) ? `<img src="${j.foto}" alt="">` : escapeHTML((j.nome || '?').trim().charAt(0).toUpperCase())}</div>
                <div class="ficha-foto-botoes"><button type="button" class="btn-small btn-acao-outline" onclick="fichaTrocarFoto()">📷 ${fotoValida(j.foto) ? 'Trocar foto' : 'Adicionar foto'}</button>${fotoValida(j.foto) ? `<button type="button" class="btn-small btn-acao-outline" onclick="fichaSalvarFoto(null)">Remover</button>` : ''}</div>
            </div>
            <h3 class="ficha-nome">${escapeHTML(j.nome)}</h3>
            <div class="ficha-tags"><span class="selo-jog ${ehMensal ? '' : 'conv'}">${escapeHTML(j.tipo)}</span>${j.posicao ? `<span class="badge">${escapeHTML(j.posicao)}</span>` : ''}${socio ? `<span class="ficha-socio">convidado de <strong>${escapeHTML(socio.nome)}</strong></span>` : ''}</div>
        </div>

        <p class="kicker-perfil">💰 ${ehMensal ? 'Mensalidade de ' + nomeMes : 'Diária de hoje'}</p>
        <button type="button" class="ficha-pag ${pago ? 'ok' : 'pend'}" onclick="fichaAlternarPagamento()">${pago ? '✅ Pago' : '⚠️ Pendente'} <small>· toque para ${pago ? 'desfazer' : 'marcar como pago'}</small></button>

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
            <button type="button" class="btn-acao-outline ficha-excluir" onclick="excluirPelaFicha()">🗑️ Excluir do elenco</button>
        </div>`;
    return true;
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
