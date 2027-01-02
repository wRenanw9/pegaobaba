// =====================================================================
// TIME EM CAMPO: página de cada time sorteado, com os jogadores desenhados no campo.
// CAMPEÃO DA SEMANA: foto do time campeão, que fica no Painel e no perfil dos jogadores por 7 dias.
// =====================================================================

const DIAS_CAMPEAO = 7;

function fotoDoJogadorPorNome(nome) {
    let achar = (lista) => (lista || []).find(j => j && j.nome === nome && fotoValida(j.foto));
    let j = achar(typeof jogadores !== 'undefined' ? jogadores : []) || achar(window.rankEstado && window.rankEstado.dados && window.rankEstado.dados.jogadores);
    return j ? j.foto : null;
}
function iniciaisDe(nome) { return String(nome || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase(); }
function primeiroNome(nome) { let p = String(nome || '').trim().split(/\s+/); return p.length > 1 && p[0].length <= 3 ? p.slice(0, 2).join(' ') : p[0]; }

// ---------- time em campo ----------
function abrirTimeCampo(timeId) {
    let t = (window.timesSorteadosObjs || []).find(x => x.id === timeId); if (!t) return;
    let box = document.getElementById('time-campo-conteudo'); if (!box) return;
    let cor = typeof getCorHex === 'function' ? getCorHex(t.corBase) : 'var(--gold)';
    // quem foi emprestado como coringa sai do time original
    let emprestados = []; (window.timesSorteadosObjs || []).forEach(x => { let c = x.coringas || (window.coringasAtivos && window.coringasAtivos[x.id]) || []; c.forEach(k => { if (k.jogador && k.jogador.id) emprestados.push(k.jogador.id); }); });
    let coringas = (t.coringas && t.coringas.length) ? t.coringas : ((window.coringasAtivos && window.coringasAtivos[t.id]) || []);
    let elenco = t.jogadores.filter(j => !emprestados.includes(j.id)).map(j => ({ ...j, coringa: false }))
        .concat(coringas.map(c => ({ ...c.jogador, coringa: true, emCampo: true })));
    let emCampo = elenco.filter(j => j.emCampo !== false), banco = elenco.filter(j => j.emCampo === false);

    let linhas = { ata: [], mei: [], def: [], gol: [] };
    emCampo.forEach(j => { let p = j.posicao; (p === 'Goleiro' ? linhas.gol : p === 'Atacante' ? linhas.ata : (p === 'Zagueiro' || p === 'Lateral') ? linhas.def : linhas.mei).push(j); });
    // laterais nas pontas da defesa
    let lat = linhas.def.filter(j => j.posicao === 'Lateral'), zag = linhas.def.filter(j => j.posicao !== 'Lateral');
    linhas.def = lat.length ? [lat[0], ...zag, ...lat.slice(1)] : zag;

    const ficha = (j) => { let f = fotoDoJogadorPorNome(j.nome);
        return `<div class="campo-jog"><div class="campo-avatar" style="border-color:${cor};">${f ? `<img src="${f}" alt="">` : `<span>${escapeHTML(iniciaisDe(j.nome))}</span>`}${j.coringa ? '<i title="Coringa">🎭</i>' : ''}</div><div class="campo-nome">${escapeHTML(primeiroNome(j.nome))}</div></div>`; };
    let campo = ['ata', 'mei', 'def', 'gol'].filter(k => linhas[k].length).map(k => `<div class="campo-linha">${linhas[k].map(ficha).join('')}</div>`).join('');

    box.innerHTML = `
        <div class="campo-topo" style="--cor-time:${cor};"><span class="campo-bola" style="background:${cor};"></span><h3>${escapeHTML(t.nome)}</h3><small>${emCampo.length} em campo${banco.length ? ' · ' + banco.length + ' no banco' : ''}</small></div>
        <div class="campo">
            <div class="campo-marcas"><i class="c-meio"></i><i class="c-circulo"></i><i class="c-area c-area-cima"></i><i class="c-area c-area-baixo"></i></div>
            <div class="campo-jogadores">${campo || '<p class="rank-vazio">Sem jogadores.</p>'}</div>
        </div>
        ${banco.length ? `<p class="kicker-perfil">🪑 Banco</p><div class="campo-banco">${banco.map(ficha).join('')}</div>` : ''}`;
    let m = document.getElementById('modal-time-campo'); if (m) { m.style.display = 'flex'; m.scrollTop = 0; }
}
function fecharTimeCampo() { let m = document.getElementById('modal-time-campo'); if (m) m.style.display = 'none'; }

// ---------- campeão da semana ----------
function campeaoValido(c) {
    if (!c || !c.time || !c.data) return false;
    let d = new Date(c.data + 'T12:00:00'); if (isNaN(d)) return false;
    return (Date.now() - d.getTime()) / 86400000 <= DIAS_CAMPEAO;
}
function fotoCampeaoValida(f) { return typeof f === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f) && f.length < 600000; }

function renderizarCampeaoSemana(boxId, c) {
    let box = document.getElementById(boxId); if (!box) return;
    c = typeof c === 'string' ? (rankParse(c) || null) : c;
    let ehAdm = boxId === 'campeao-semana' && !window.isModoPublico && !!currentUser;
    let secao = box.closest('.card-secao-stats');
    if (!campeaoValido(c)) {
        if (ehAdm) { if (secao) secao.style.display = ''; box.innerHTML = `<p class="rank-vazio" style="margin:0 0 8px;">Nenhum campeão nesta semana.</p><button type="button" class="btn-salvar-conv" onclick="abrirEditorCampeao()">🏆 Definir campeão do baba</button>`; }
        else { box.innerHTML = ''; if (secao) secao.style.display = 'none'; }
        return;
    }
    if (secao) secao.style.display = '';
    let d = new Date(c.data + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    let html = `<div class="campeao-card${boxId === 'pp-campeao' ? ' card' : ''}">
        ${boxId === 'pp-campeao' ? '<p class="kicker-perfil" style="margin-top:0;">🏆 Campeão da semana</p>' : ''}
        ${fotoCampeaoValida(c.foto) ? `<img class="campeao-foto" src="${c.foto}" alt="Foto do time campeão">` : ''}
        <div class="campeao-titulo" style="--cor-time:${escapeHTML(c.cor || 'var(--gold)')};">🏆 ${escapeHTML(c.time)}</div>
        <div class="campeao-data">Campeão do baba de ${d}</div>
        ${(c.jogadores || []).length ? `<div class="campeao-nomes">${c.jogadores.map(n => `<span>${escapeHTML(n)}</span>`).join('')}</div>` : ''}
        ${c.artilheiro && Array.isArray(c.artilheiro.nomes) && c.artilheiro.nomes.length ? `<div class="campeao-destaque">🥅 Artilheiro do dia: <strong>${c.artilheiro.nomes.map(escapeHTML).join(', ')}</strong> · ${Number(c.artilheiro.gols) || 0} ${Number(c.artilheiro.gols) === 1 ? 'gol' : 'gols'}</div>` : ''}
        ${c.garcom && Array.isArray(c.garcom.nomes) && c.garcom.nomes.length ? `<div class="campeao-destaque">🤝 Garçom do dia: <strong>${c.garcom.nomes.map(escapeHTML).join(', ')}</strong> · ${Number(c.garcom.assist) || 0} ${Number(c.garcom.assist) === 1 ? 'assistência' : 'assistências'}</div>` : ''}
        ${Array.isArray(c.paredao) && c.paredao.length ? `<div class="campeao-destaque">🧤 Paredão do dia: <strong>${c.paredao.map(escapeHTML).join(', ')}</strong></div>` : ''}
        ${ehAdm ? `<button type="button" class="btn-small btn-acao-outline" style="width:auto; margin-top:10px;" onclick="abrirEditorCampeao()">✏️ Alterar campeão</button>` : ''}
    </div>`;
    box.innerHTML = html;
}

// Sugere o campeão: no torneio, quem venceu o último jogo; nos outros, quem mais venceu no dia.
function sugerirCampeao() {
    let jogos = (window.jogosDaRodada || []).filter(j => j && j.equipe_a_id !== undefined && Array.isArray(j.gols_a));
    if (!jogos.length || typeof getVencedorJogo !== 'function') return null;
    if (window.modoCompeticaoAtual === 'torneio') return getVencedorJogo(jogos[jogos.length - 1]);
    let v = {}; jogos.forEach(j => { let w = getVencedorJogo(j); if (w !== undefined && w !== null) v[w] = (v[w] || 0) + 1; });
    let melhor = Object.entries(v).sort((a, b) => b[1] - a[1])[0]; return melhor ? Number(melhor[0]) : null;
}

function abrirEditorCampeao() {
    let box = document.getElementById('campeao-semana'); if (!box) return;
    let times = window.timesSorteadosObjs || []; let sug = sugerirCampeao(); let atual = (currentProfile && rankParse(currentProfile.campeao_json)) || null;
    window.fotoCampeaoNova = atual && campeaoValido(atual) && fotoCampeaoValida(atual.foto) ? atual.foto : null;
    let opcoes = times.map(t => `<option value="${t.id}"${t.id === sug ? ' selected' : ''}>${escapeHTML(t.nome)}${t.id === sug ? ' (mais vitórias)' : ''}</option>`).join('');
    box.innerHTML = `<div class="campeao-editor">
        ${times.length ? `<label class="opc-campo">Time campeão<select id="campeao-time">${opcoes}</select></label>`
                       : `<label class="opc-campo">Nome do time campeão<input type="text" id="campeao-nome" maxlength="40" placeholder="Ex.: Time do Jonathan"></label>`}
        <div id="campeao-preview" class="campeao-preview">${window.fotoCampeaoNova ? `<img src="${window.fotoCampeaoNova}" alt="">` : '<span>Sem foto</span>'}</div>
        <button type="button" class="btn-acao-outline" onclick="escolherFotoCampeao()">📷 Escolher foto do time</button>
        <div class="campeao-editor-botoes">
            <button type="button" class="btn-salvar-conv" onclick="salvarCampeao(this)">💾 Salvar campeão</button>
            <button type="button" class="btn-small btn-acao-outline" onclick="renderizarCampeaoSemana('campeao-semana', currentProfile && currentProfile.campeao_json)">Cancelar</button>
        </div>
        <p class="pres-dica">A foto fica no Painel e no perfil dos jogadores por ${DIAS_CAMPEAO} dias.</p>
    </div>`;
}

function reduzirFotoGrande(file, maxLado) {
    return new Promise((ok, erro) => {
        if (!file || !/^image\//.test(file.type || 'image/')) return erro(new Error('Escolha uma imagem.'));
        let url = URL.createObjectURL(file); let img = new Image();
        img.onload = () => { let k = Math.min(1, maxLado / Math.max(img.width, img.height)); let c = document.createElement('canvas');
            c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.8)); };
        img.onerror = () => { URL.revokeObjectURL(url); erro(new Error('Não foi possível ler a imagem.')); }; img.src = url;
    });
}
function escolherFotoCampeao() {
    let inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => { let f = inp.files && inp.files[0]; if (!f) return;
        try { window.fotoCampeaoNova = await reduzirFotoGrande(f, 1000); let p = document.getElementById('campeao-preview'); if (p) p.innerHTML = `<img src="${window.fotoCampeaoNova}" alt="">`; }
        catch (e) { alert(e.message || 'Erro na imagem.'); } };
    inp.click();
}
async function salvarCampeao(btn) {
    if (!currentUser) return; let obj;
    let sel = document.getElementById('campeao-time');
    if (sel) { let t = (window.timesSorteadosObjs || []).find(x => String(x.id) === sel.value); if (!t) return alert('Escolha o time.');
        let emprestados = []; (window.timesSorteadosObjs || []).forEach(x => (x.coringas || []).forEach(k => k.jogador && emprestados.push(k.jogador.id)));
        let nomes = t.jogadores.filter(j => !emprestados.includes(j.id)).map(j => j.nome).concat((t.coringas || []).map(c => c.jogador.nome));
        obj = { time: t.nome, cor: typeof getCorHex === 'function' ? getCorHex(t.corBase) : '', jogadores: nomes }; }
    else { let n = (document.getElementById('campeao-nome').value || '').trim(); if (!n) return alert('Digite o nome do time.'); obj = { time: n, cor: '', jogadores: [] }; }
    obj.data = typeof hojeLocal === 'function' ? hojeLocal() : new Date().toISOString().slice(0, 10);
    obj.foto = window.fotoCampeaoNova || null;
    let art = typeof artilheirosDoDia === 'function' ? artilheirosDoDia() : null; if (art) obj.artilheiro = art;
    let gar = typeof garconsDoDia === 'function' ? garconsDoDia() : null; if (gar) obj.garcom = gar;
    let par = typeof paredaoDoDia === 'function' ? paredaoDoDia() : []; if (par.length) obj.paredao = par;
    if (btn) { btn.disabled = true; btn.innerText = 'Salvando...'; }
    const { error } = await db.from('profiles').update({ campeao_json: obj }).eq('id', currentUser.id);
    if (error) { if (btn) { btn.disabled = false; btn.innerText = '💾 Salvar campeão'; } return alert(/campeao_json/.test(error.message || '') ? 'Falta rodar o comando do banco (campeao.sql) no Supabase.' : 'Não foi possível salvar: ' + error.message); }
    if (currentProfile) currentProfile.campeao_json = obj; window.fotoCampeaoNova = null;
    renderizarCampeaoSemana('campeao-semana', obj);
}
