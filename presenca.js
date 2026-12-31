// =====================================================================
// LISTA DO PRÓXIMO BABA (ADM): confirmações feitas pelos jogadores no perfil pessoal.
// O ADM vê confirmados (com os convidados de cada sócio), quem não vai e quem não respondeu,
// copia a lista para o grupo do WhatsApp e coloca os convidados no elenco já ligados ao sócio.
// =====================================================================

const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
window.listaPresenca = null;

function proximaDataBabaLocal() {
    if (!currentProfile || currentProfile.dia_baba == null || currentProfile.dia_baba === '') return null;
    let hoje = new Date(); hoje.setHours(12, 0, 0, 0); let dif = (Number(currentProfile.dia_baba) - hoje.getDay() + 7) % 7;
    let d = new Date(hoje.getTime() + dif * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function textoDataBaba(iso) {
    let d = new Date(iso + 'T12:00:00'); let t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
    return t.charAt(0).toUpperCase() + t.slice(1) + (currentProfile && currentProfile.horario_baba ? ' · ' + currentProfile.horario_baba : '');
}

async function carregarListaPresenca() {
    let box = document.getElementById('lista-presenca-conteudo'); if (!box || !currentUser || window.isModoPublico) return;
    let data = proximaDataBabaLocal();
    if (!data) { box.innerHTML = '<p class="rank-vazio">Defina o <strong>dia e horário do baba</strong> na aba Conta para os jogadores confirmarem presença pelo perfil pessoal.</p>'; atualizarResumoListaPresenca(null); return; }
    const { data: linhas, error } = await db.from('confirmacoes').select('id, jogador_id, vai, convidados, atualizado_em').eq('user_id', currentUser.id).eq('data_baba', data).order('atualizado_em');
    if (error) { box.innerHTML = `<p class="rank-vazio">${/confirmacoes/.test(error.message || '') ? 'Falta rodar o comando do banco (presenca.sql) no Supabase.' : 'Não foi possível carregar a lista. Verifique a internet.'}</p>`; return; }
    window.listaPresenca = { data, linhas: (linhas || []).map(l => ({ ...l, convidados: (typeof l.convidados === 'string' ? safeParse(l.convidados) : l.convidados) || [] })) };
    renderizarListaPresenca();
}

function montarListaPresenca() {
    let lp = window.listaPresenca; if (!lp) return null; let porId = {}; (jogadores || []).forEach(j => porId[j.id] = j);
    let vao = [], naoVao = [];
    lp.linhas.forEach(l => { let j = porId[l.jogador_id]; if (!j) return; (l.vai ? vao : naoVao).push({ ...l, nome: j.nome, posicao: j.posicao }); });
    let responderam = new Set(lp.linhas.map(l => l.jogador_id));
    let semRespostaJ = (jogadores || []).filter(j => j.tipo === 'Mensalista' && !responderam.has(j.id)).sort((a, b) => a.nome.localeCompare(b.nome));
    let semResposta = semRespostaJ.map(j => j.nome);
    let noElenco = new Set((jogadores || []).map(j => j.nome.trim().toLowerCase()));
    let totConv = vao.reduce((t, l) => t + l.convidados.filter(c => noElenco.has(c.nome.trim().toLowerCase())).length, 0);
    return { vao, naoVao, semResposta, semRespostaJ, totConv };
}
function atualizarResumoListaPresenca(m) {
    let r = document.getElementById('resumo-lista-presenca'); if (r) r.innerText = m ? `${m.vao.length} confirmados${m.totConv ? ' + ' + m.totConv + ' conv.' : ''}` : '';
}

function renderizarListaPresenca() {
    let box = document.getElementById('lista-presenca-conteudo'); let m = montarListaPresenca(); if (!box || !m) return;
    let lp = window.listaPresenca; atualizarResumoListaPresenca(m);
    let tit = document.getElementById('titulo-lista-presenca'); if (tit) tit.innerText = `📋 Lista do próximo baba`;
    const sig = (p) => p ? `<span class="badge">${escapeHTML((SIGLA_POS && SIGLA_POS[p]) || p)}</span>` : '';
    let nomesElenco = new Set((jogadores || []).map(j => j.nome.trim().toLowerCase()));
    const opPos = (v) => ['Goleiro', 'Zagueiro', 'Lateral', 'Meia', 'Atacante'].map(p => `<option value="${p}"${p === v ? ' selected' : ''}>${p}</option>`).join('');
    const opNivel = (v) => '<option value="">Nota…</option>' + NOTAS_LISTA.map(([n, t]) => `<option value="${n}"${String(v || '') === n ? ' selected' : ''}>${t}</option>`).join('');
    let pendentes = 0;
    let itens = m.vao.map((l, i) => `<li><span class="lp-nome">${escapeHTML(l.nome)}</span> ${sig(l.posicao)}
        <button type="button" class="lp-x" title="Marcar que não vai" onclick="marcarPresencaAdm('${l.jogador_id}', false)">não vai</button>
        ${l.convidados.map((c, k) => {
            if (nomesElenco.has(c.nome.trim().toLowerCase())) return `<div class="lp-conv">↳ ${escapeHTML(c.nome)} ${sig(c.posicao)} <small>convidado de ${escapeHTML(l.nome)}</small> <small class="txt-ok">· aprovado</small>
                <button type="button" class="lp-x" title="Tirar da lista" onclick="removerConvidadoDaLista(${l.id}, ${k})">✕</button></div>`;
            pendentes++; let id = `av-${l.id}-${k}`;
            return `<div class="lp-aval" id="${id}">
                <div class="lp-aval-tit">↳ Convidado de ${escapeHTML(l.nome)} <small class="txt-pend">· aguardando você</small>${c.nivel ? ` <small>· nota do sócio: <strong>${escapeHTML(String(c.nivel))}</strong></small>` : ''}</div>
                <div class="lp-aval-campos">
                    <input type="text" id="${id}-nome" value="${escapeHTML(c.nome)}" maxlength="40" aria-label="Nome do convidado">
                    <select id="${id}-pos" aria-label="Posição">${opPos(c.posicao || 'Meia')}</select>
                    <select id="${id}-nivel" aria-label="Nota">${opNivel(c.nivel)}</select>
                </div>
                <div class="lp-aval-botoes">
                    <button type="button" class="btn-small btn-vou" onclick="aprovarConvidado(${l.id}, ${k}, this)">✔ Aprovar</button>
                    <button type="button" class="btn-small btn-nao-vou" onclick="removerConvidadoDaLista(${l.id}, ${k}, true)">✕ Recusar</button>
                </div></div>`;
        }).join('')}</li>`).join('');
    box.innerHTML = `<div class="pres-data">${escapeHTML(textoDataBaba(lp.data))}</div>
        <p class="kicker-perfil">✅ Confirmados · ${m.vao.length}${m.totConv ? ' + ' + m.totConv + ' convidado' + (m.totConv > 1 ? 's' : '') : ''}</p>
        ${pendentes ? `<p class="lp-aviso">⏳ ${pendentes} convidado${pendentes > 1 ? 's' : ''} esperando a sua avaliação: confira o nome, a posição, escolha a nota e aprove ou recuse.</p>` : ''}
        ${itens ? `<ol class="lista-confirmados">${itens}</ol>` : '<p class="rank-vazio">Ninguém confirmou ainda.</p>'}
        ${m.vao.length ? `<details class="lp-add-conv"><summary>➕ Adicionar convidado (pelo ADM)</summary>
            <div class="lp-aval-campos" style="margin-top:8px;">
                <select id="adm-conv-socio" aria-label="Sócio responsável" style="grid-column:1/-1;"><option value="">Convidado de qual sócio?</option>${m.vao.map(l => `<option value="${l.id}">${escapeHTML(l.nome)}</option>`).join('')}</select>
                <input type="text" id="adm-conv-nome" maxlength="40" placeholder="Nome do convidado">
                <select id="adm-conv-pos" aria-label="Posição">${opPos('Meia')}</select>
                <select id="adm-conv-nivel" aria-label="Nota">${opNivel('')}</select>
            </div>
            <button type="button" class="btn-small btn-vou" style="width:100%; margin-top:6px;" onclick="adicionarConvidadoAdm(this)">✔ Adicionar à lista</button>
            <p class="pres-dica">Entra direto no elenco e na lista, ligado ao sócio (a diária fica com ele).</p></details>` : ''}
        ${m.naoVao.length ? `<p class="kicker-perfil">❌ Não vão · ${m.naoVao.length}</p><div class="lp-chips">${m.naoVao.map(l => `<button type="button" class="lp-chip" title="Marcar que vai" onclick="marcarPresencaAdm('${l.jogador_id}', true)">${escapeHTML(l.nome)} <b>＋</b></button>`).join('')}</div>` : ''}
        ${m.semRespostaJ.length ? `<p class="kicker-perfil">⏳ Sem resposta · ${m.semRespostaJ.length}</p><p class="pres-dica" style="margin-top:0;">Toque no nome para confirmar a presença pelo jogador (dá para desfazer em “não vai”).</p><div class="lp-chips">${m.semRespostaJ.map(j => `<button type="button" class="lp-chip" title="Confirmar presença" onclick="marcarPresencaAdm('${j.id}', true)">${escapeHTML(j.nome)} <b>＋</b></button>`).join('')}</div>` : ''}
        <div class="lp-botoes">
            <button type="button" class="btn-whatsapp" onclick="copiarListaPresenca(this)">📋 Copiar lista para o WhatsApp</button>
            <button type="button" class="btn-small btn-acao-outline" style="width:auto;" onclick="carregarListaPresenca()">↻ Atualizar</button>
        </div>`;
}

function textoListaPresenca() {
    let m = montarListaPresenca(); let lp = window.listaPresenca; if (!m) return '';
    let baba = (currentProfile && currentProfile.nome_baba) || 'Baba';
    let noElenco = new Set((jogadores || []).map(j => j.nome.trim().toLowerCase())); let convidados = [], aguardando = [];
    m.vao.forEach(x => x.convidados.forEach(c => (noElenco.has(c.nome.trim().toLowerCase()) ? convidados : aguardando).push(`${c.nome} _(de ${x.nome})_`)));
    let l = [`⚽ *${baba.toUpperCase()}*`, `📅 ${textoDataBaba(lp.data)}`, '', `✅ *Sócios confirmados (${m.vao.length})*`];
    m.vao.forEach((x, i) => l.push(`${i + 1}. ${x.nome}`));
    if (!m.vao.length) l.push('— ninguém ainda');
    if (convidados.length) { l.push('', `👥 *Convidados (${convidados.length})*`); convidados.forEach((c, i) => l.push(`${i + 1}. ${c}`)); }
    if (aguardando.length) l.push('', `🕓 *Convidados aguardando o ADM:* ${aguardando.join(', ')}`);
    l.push('', `*Total: ${m.vao.length + convidados.length} jogadores*`);
    if (m.naoVao.length) l.push('', `❌ *Não vão:* ${m.naoVao.map(x => x.nome).join(', ')}`);
    l.push('', '👉 Confirme pelo seu perfil no app (código pessoal).');
    return l.join('\n');
}
function copiarListaPresenca(btn) {
    let txt = textoListaPresenca(); if (!txt) return;
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => { if (btn) { btn.innerText = '✅ Copiada! Cole no grupo'; setTimeout(() => btn.innerText = '📋 Copiar lista para o WhatsApp', 3000); } })
        .catch(() => prompt('Copie a lista:', txt));
}

async function removerConvidadoDaLista(idConf, k, recusar) {
    let lp = window.listaPresenca; let l = lp && lp.linhas.find(x => x.id === idConf); if (!l) return;
    let nome = (l.convidados[k] || {}).nome; if (!confirm(recusar ? `Recusar ${nome}? Ele sai da lista deste baba.` : `Tirar ${nome} da lista?`)) return;
    let nova = l.convidados.filter((_, i) => i !== k);
    const { error } = await db.from('confirmacoes').update({ convidados: nova }).eq('id', idConf);
    if (error) return alert('Não foi possível alterar: ' + error.message);
    l.convidados = nova; renderizarListaPresenca();
}

// O ADM avalia cada convidado: confere nome e posição, escolhe a nota e aprova.
// Aprovado = entra no elenco como Convidado, ligado ao sócio (a diária aparece no financeiro dele).
async function aprovarConvidado(idConf, k, btn) {
    let lp = window.listaPresenca; let l = lp && lp.linhas.find(x => x.id === idConf); if (!l || !currentUser) return;
    let id = `av-${idConf}-${k}`; let nome = (document.getElementById(id + '-nome').value || '').trim().replace(/\s+/g, ' ');
    let posicao = document.getElementById(id + '-pos').value; let nivel = document.getElementById(id + '-nivel').value;
    if (!nome) return alert('Digite o nome do convidado.');
    if (!nivel) { document.getElementById(id + '-nivel').focus(); return alert('Escolha a nota do convidado antes de aprovar.'); }
    if ((jogadores || []).some(j => j.nome.trim().toLowerCase() === nome.toLowerCase())) return alert(`Já existe "${nome}" no elenco. Mude o nome (ex.: ${nome} 2) ou recuse.`);
    if (btn) { btn.disabled = true; btn.innerText = 'Salvando...'; }
    const { data, error } = await db.from('jogadores').insert([{ nome, tipo: 'Convidado', posicao, nivel, pagamentos_json: {}, user_id: currentUser.id, responsavel_id: l.jogador_id }]).select();
    if (error) { alert(/responsavel_id/.test(error.message || '') ? 'Falta rodar o comando do banco (presenca.sql) no Supabase.' : 'Erro: ' + error.message); if (btn) { btn.disabled = false; btn.innerText = '✔ Aprovar'; } return; }
    // se o ADM corrigiu nome/posição, a lista do baba passa a mostrar o nome certo
    let c = l.convidados[k];
    if (c && (c.nome !== nome || c.posicao !== posicao)) {
        let nova = l.convidados.map((x, i) => i === k ? { ...x, nome, posicao } : x);
        const { error: e2 } = await db.from('confirmacoes').update({ convidados: nova }).eq('id', idConf); if (!e2) l.convidados = nova;
    }
    (data || []).forEach(j => jogadores.push({ ...j, presente: false, ordemChegada: 0, pagou: false, pagamentos_json: {} }));
    atualizarListas(); renderizarListaPresenca();
}

// ADM confirma (ou tira) a presença de um sócio, como se ele tivesse respondido pelo app.
async function marcarPresencaAdm(jogadorId, vai) {
    let lp = window.listaPresenca; if (!lp || !currentUser) return; let j = (jogadores || []).find(x => x.id === jogadorId); if (!j) return;
    let l = lp.linhas.find(x => x.jogador_id === jogadorId);
    if (!vai && l && l.convidados.length && !confirm(`${j.nome} tem ${l.convidados.length} convidado(s) na lista. Marcar que não vai tira os convidados também. Continuar?`)) return;
    if (!vai && !l) return;
    let campos = { vai, convidados: vai && l ? l.convidados : [], atualizado_em: new Date().toISOString() };
    let r = l ? await db.from('confirmacoes').update(campos).eq('id', l.id).select()
              : await db.from('confirmacoes').insert([{ ...campos, user_id: currentUser.id, jogador_id: jogadorId, data_baba: lp.data }]).select();
    if (r.error) return alert(/row-level|policy|permission/i.test(r.error.message || '') ? 'Falta rodar o comando do banco (presenca_adm.sql) no Supabase.' : 'Não foi possível salvar: ' + r.error.message);
    carregarListaPresenca();
}
// ADM adiciona um convidado já aprovado: entra no elenco (ligado ao sócio) e na lista do baba.
async function adicionarConvidadoAdm(btn) {
    let lp = window.listaPresenca; if (!lp || !currentUser) return;
    let idConf = parseInt(document.getElementById('adm-conv-socio').value); let l = lp.linhas.find(x => x.id === idConf);
    let nome = (document.getElementById('adm-conv-nome').value || '').trim().replace(/\s+/g, ' ');
    let posicao = document.getElementById('adm-conv-pos').value; let nivel = document.getElementById('adm-conv-nivel').value;
    if (!l) return alert('Escolha o sócio que trouxe o convidado.');
    if (!nome) return alert('Digite o nome do convidado.');
    if (!nivel) return alert('Escolha a nota do convidado.');
    let existente = (jogadores || []).find(j => j.nome.trim().toLowerCase() === nome.toLowerCase());
    if (existente && existente.tipo !== 'Convidado') return alert(`"${nome}" já é do elenco como ${existente.tipo}. Use outro nome.`);
    if (btn) { btn.disabled = true; btn.innerText = 'Salvando...'; }
    if (!existente) {
        const { data, error } = await db.from('jogadores').insert([{ nome, tipo: 'Convidado', posicao, nivel, pagamentos_json: {}, user_id: currentUser.id, responsavel_id: l.jogador_id }]).select();
        if (error) { alert('Erro: ' + error.message); if (btn) btn.disabled = false; return; }
        (data || []).forEach(j => jogadores.push({ ...j, presente: false, ordemChegada: 0, pagou: false, pagamentos_json: {} })); atualizarListas();
    }
    let nova = [...l.convidados, { nome, posicao, nivel }];
    const { error: e2 } = await db.from('confirmacoes').update({ convidados: nova }).eq('id', l.id);
    if (e2) { alert('Não foi possível colocar na lista: ' + e2.message); if (btn) btn.disabled = false; return; }
    l.convidados = nova; renderizarListaPresenca();
}

async function salvarDiaBaba() {
    if (!currentUser) return; let dia = document.getElementById('dia-baba-input').value; let hora = document.getElementById('horario-baba-input').value;
    let campos = { dia_baba: dia === '' ? null : parseInt(dia), horario_baba: hora || null };
    const { error } = await db.from('profiles').update(campos).eq('id', currentUser.id);
    if (error) return alert(/dia_baba|horario_baba/.test(error.message || '') ? 'Falta rodar o comando do banco (presenca.sql) no Supabase.' : 'Erro ao salvar: ' + error.message);
    Object.assign(currentProfile, campos); alert(dia === '' ? 'Dia do baba removido.' : `✅ Baba toda ${DIAS_SEMANA[campos.dia_baba].toLowerCase()}${hora ? ' às ' + hora : ''}.`); carregarListaPresenca();
}
function preencherDiaBabaConta() {
    let d = document.getElementById('dia-baba-input'), h = document.getElementById('horario-baba-input'); if (!currentProfile) return;
    if (d) d.value = currentProfile.dia_baba == null ? '' : String(currentProfile.dia_baba); if (h) h.value = currentProfile.horario_baba || '';
}

// Aba Sorteio: quadros recolhíveis lembram se ficaram abertos ou fechados neste aparelho,
// e o título mostra um resumo (quantos aguardam, opções escolhidas).
function atualizarResumosSorteio() {
    let ag = document.getElementById('total-aguardando');
    if (ag) { let n = (jogadores || []).filter(j => !j.presente).length; ag.innerText = n ? `${n} jogador${n > 1 ? 'es' : ''}` : 'todos chegaram'; }
    let op = document.getElementById('resumo-opcoes-sorteio'); if (!op) return;
    let txt = (id) => { let el = document.getElementById(id); return el && el.selectedIndex >= 0 ? el.options[el.selectedIndex].text : ''; };
    let modo = txt('modo-competicao').replace(/^\S+\s/, '').replace(/\s*\(.*\)$/, '');
    op.innerText = [modo, txt('modo-sorteio')].filter(Boolean).join(' · ');
}
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('details.quadro-lembra[id]').forEach(d => {
        let k = 'baba_quadro_' + d.id; let v = null; try { v = localStorage.getItem(k); } catch (e) {}
        if (v === 'fechado') d.removeAttribute('open'); else if (v === 'aberto') d.setAttribute('open', '');
        d.addEventListener('toggle', () => { try { localStorage.setItem(k, d.open ? 'aberto' : 'fechado'); } catch (e) {} });
    });
    ['modo-competicao', 'modo-sorteio'].forEach(id => { let el = document.getElementById(id); if (el) el.addEventListener('change', atualizarResumosSorteio); });
    atualizarResumosSorteio();
});
