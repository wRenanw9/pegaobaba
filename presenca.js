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
    let semResposta = (jogadores || []).filter(j => j.tipo === 'Mensalista' && !responderam.has(j.id)).map(j => j.nome).sort((a, b) => a.localeCompare(b));
    let totConv = vao.reduce((t, l) => t + l.convidados.length, 0);
    return { vao, naoVao, semResposta, totConv };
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
    let itens = m.vao.map((l, i) => `<li><span class="lp-nome">${escapeHTML(l.nome)}</span> ${sig(l.posicao)}
        ${l.convidados.map((c, k) => `<div class="lp-conv">↳ ${escapeHTML(c.nome)} ${sig(c.posicao)} <small>convidado de ${escapeHTML(l.nome)}</small>${nomesElenco.has(c.nome.trim().toLowerCase()) ? ' <small class="txt-ok">· no elenco</small>' : ''}
            <button type="button" class="lp-x" title="Tirar da lista" onclick="removerConvidadoDaLista(${l.id}, ${k})">✕</button></div>`).join('')}</li>`).join('');
    let faltaNoElenco = m.vao.some(l => l.convidados.some(c => !nomesElenco.has(c.nome.trim().toLowerCase())));
    box.innerHTML = `<div class="pres-data">${escapeHTML(textoDataBaba(lp.data))}</div>
        <p class="kicker-perfil">✅ Confirmados · ${m.vao.length}${m.totConv ? ' + ' + m.totConv + ' convidado' + (m.totConv > 1 ? 's' : '') : ''}</p>
        ${itens ? `<ol class="lista-confirmados">${itens}</ol>` : '<p class="rank-vazio">Ninguém confirmou ainda.</p>'}
        ${m.naoVao.length ? `<p class="kicker-perfil">❌ Não vão · ${m.naoVao.length}</p><p class="lp-texto">${m.naoVao.map(l => escapeHTML(l.nome)).join(', ')}</p>` : ''}
        ${m.semResposta.length ? `<p class="kicker-perfil">⏳ Sem resposta · ${m.semResposta.length}</p><p class="lp-texto">${m.semResposta.map(escapeHTML).join(', ')}</p>` : ''}
        <div class="lp-botoes">
            <button type="button" class="btn-whatsapp" onclick="copiarListaPresenca(this)">📋 Copiar lista para o WhatsApp</button>
            ${faltaNoElenco ? `<button type="button" class="btn-acao-outline" onclick="adicionarConvidadosAoElenco(this)">➕ Colocar convidados no elenco</button>` : ''}
            <button type="button" class="btn-small btn-acao-outline" style="width:auto;" onclick="carregarListaPresenca()">↻ Atualizar</button>
        </div>`;
}

function textoListaPresenca() {
    let m = montarListaPresenca(); let lp = window.listaPresenca; if (!m) return '';
    let baba = (currentProfile && currentProfile.nome_baba) || 'Baba';
    let l = [`⚽ *${baba.toUpperCase()}*`, `📅 ${textoDataBaba(lp.data)}`, '', `✅ *Confirmados (${m.vao.length}${m.totConv ? ' + ' + m.totConv + ' conv.' : ''})*`];
    let n = 0; m.vao.forEach(x => { l.push(`${++n}. ${x.nome}`); x.convidados.forEach(c => l.push(`${++n}. ${c.nome} _(convidado de ${x.nome})_`)); });
    if (!m.vao.length) l.push('— ninguém ainda');
    if (m.naoVao.length) l.push('', `❌ *Não vão:* ${m.naoVao.map(x => x.nome).join(', ')}`);
    if (m.semResposta.length) l.push('', `⏳ *Sem resposta:* ${m.semResposta.join(', ')}`);
    l.push('', '👉 Confirme pelo seu perfil no app (código pessoal).');
    return l.join('\n');
}
function copiarListaPresenca(btn) {
    let txt = textoListaPresenca(); if (!txt) return;
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => { if (btn) { btn.innerText = '✅ Copiada! Cole no grupo'; setTimeout(() => btn.innerText = '📋 Copiar lista para o WhatsApp', 3000); } })
        .catch(() => prompt('Copie a lista:', txt));
}

async function removerConvidadoDaLista(idConf, k) {
    let lp = window.listaPresenca; let l = lp && lp.linhas.find(x => x.id === idConf); if (!l) return;
    let nome = (l.convidados[k] || {}).nome; if (!confirm(`Tirar ${nome} da lista?`)) return;
    let nova = l.convidados.filter((_, i) => i !== k);
    const { error } = await db.from('confirmacoes').update({ convidados: nova }).eq('id', idConf);
    if (error) return alert('Não foi possível alterar: ' + error.message);
    l.convidados = nova; renderizarListaPresenca();
}

// Cria os convidados da lista no elenco, ligados ao sócio (a diária aparece no financeiro dele).
async function adicionarConvidadosAoElenco(btn) {
    let m = montarListaPresenca(); if (!m || !currentUser) return;
    let nomesElenco = new Set((jogadores || []).map(j => j.nome.trim().toLowerCase())); let novos = [];
    m.vao.forEach(l => l.convidados.forEach(c => { let k = c.nome.trim().toLowerCase(); if (k && !nomesElenco.has(k)) { nomesElenco.add(k); novos.push({ nome: c.nome.trim(), tipo: 'Convidado', posicao: c.posicao || 'Meia', nivel: '3', pagamentos_json: {}, user_id: currentUser.id, responsavel_id: l.jogador_id }); } }));
    if (!novos.length) return renderizarListaPresenca();
    if (btn) { btn.disabled = true; btn.innerText = 'Salvando...'; }
    const { data, error } = await db.from('jogadores').insert(novos).select();
    if (error) { alert(/responsavel_id/.test(error.message || '') ? 'Falta rodar o comando do banco (presenca.sql) no Supabase.' : 'Erro: ' + error.message); if (btn) btn.disabled = false; return; }
    (data || []).forEach(j => jogadores.push({ ...j, presente: false, ordemChegada: 0, pagou: false, pagamentos_json: {} }));
    atualizarListas(); renderizarListaPresenca();
    alert(`✅ ${novos.length} convidado${novos.length > 1 ? 's' : ''} no elenco. A posição veio da lista; ajuste o nível no Elenco se quiser.`);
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
