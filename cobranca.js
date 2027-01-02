// Cobranças avulsas (multas/penalidades): ficam no cadastro do jogador (jogadores.cobrancas_json).
// Enquanto houver cobrança sem pagar e não liberada pelo ADM, o jogador fica BLOQUEADO:
// não confirma presença pelo app e não entra na lista de chegada sem o ADM liberar.

function cobrancasDe(j) {
    let c = j && j.cobrancas_json; if (typeof c === 'string') { try { c = JSON.parse(c); } catch (e) { c = []; } }
    return Array.isArray(c) ? c : [];
}
// Bloqueio manual por falta de pagamento: entrada especial (tipo 'bloqueio', sem valor) na mesma lista.
// O servidor já trata como cobrança em aberto, então o jogador não confirma presença pelo app.
function ehBloqueioManual(c) { return c && c.tipo === 'bloqueio'; }
function bloqueioManualAtivo(j) { return cobrancasDe(j).find(c => ehBloqueioManual(c) && !c.pago && !c.liberado) || null; }
function textoMotivoBloqueio(j) {
    if (bloqueioManualAtivo(j)) return 'por falta de pagamento';
    return 'tem cobrança pendente';
}
function htmlBloqueioFicha(j) {
    let b = bloqueioManualAtivo(j);
    if (b) return `<div class="bloq-box ativo"><div><b>🔒 Bloqueado por falta de pagamento</b><small>desde ${dataCob(b.data)}. Não confirma presença nem entra no sorteio.</small></div>
        <button type="button" class="btn-small btn-pagou" onclick="desbloquearJogador()">🔓 Desbloquear</button></div>`;
    return `<div class="bloq-box"><button type="button" class="btn-small btn-acao-outline" onclick="bloquearPorPagamento()">🔒 Bloquear por falta de pagamento</button></div>`;
}
async function bloquearPorPagamento() {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return;
    if (!await customConfirm('🔒 Bloquear jogador', `Bloquear <strong>${escapeHTML(j.nome)}</strong> por falta de pagamento?<br><br>Ele não vai conseguir confirmar presença pelo app e, na chegada, só entra se você liberar. No perfil dele aparece o aviso.`, 'Bloquear', 'Cancelar', 'var(--danger)')) return;
    let lista = [...cobrancasDe(j).filter(c => !ehBloqueioManual(c)), { id: Date.now(), tipo: 'bloqueio', desc: 'Falta de pagamento', valor: 0, data: hojeLocal(), pago: false, liberado: false }];
    if (await salvarCobrancas(j, lista)) depoisDeMudarCobranca();
}
async function desbloquearJogador() {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return;
    if (await salvarCobrancas(j, cobrancasDe(j).filter(c => !ehBloqueioManual(c)))) depoisDeMudarCobranca();
}
function cobrancasBloqueando(j) { return cobrancasDe(j).filter(c => !c.pago && !c.liberado); }
function estaBloqueado(j) { return cobrancasBloqueando(j).length > 0; }
function reaisCob(v) { return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ','); }
function dataCob(d) { return d ? String(d).substring(0, 10).split('-').reverse().join('/') : ''; }

async function salvarCobrancas(j, lista) {
    const { error } = await db.from('jogadores').update({ cobrancas_json: lista }).eq('id', j.id);
    if (error) { alert('Não foi possível salvar: ' + (/cobrancas_json/.test(error.message || '') ? 'falta rodar o comando sql/cobranca.sql no Supabase.' : (error.message || 'verifique a internet'))); return false; }
    j.cobrancas_json = lista; return true;
}
function depoisDeMudarCobranca() {
    if (typeof atualizarListas === 'function') atualizarListas();
    if (typeof renderizarListaPresenca === 'function' && window.listaPresenca) renderizarListaPresenca();
    if (typeof renderizarFichaJogador === 'function' && window.fichaId) renderizarFichaJogador();
}

// Quadro na página do jogador (ADM)
function htmlCobrancasFicha(j) {
    let lista = cobrancasDe(j).filter(c => !ehBloqueioManual(c)); let abertas = lista.filter(c => !c.pago);
    let linhas = lista.slice().reverse().map(c => {
        let sit = c.pago ? `<b class="txt-ok">✅ Pago${c.pago_em ? ' em ' + dataCob(c.pago_em) : ''}</b>` : c.liberado ? '<b class="cob-liberado">🔓 Liberado (falta pagar)</b>' : '<b class="txt-pend">🔒 Bloqueando</b>';
        let botoes = c.pago
            ? `<button type="button" class="btn-small btn-acao-outline" onclick="desfazerPagamentoCobranca(${c.id})">Desfazer</button>`
            : `<button type="button" class="btn-small btn-pagou" onclick="pagarCobranca(${c.id})">Pago</button>
               <button type="button" class="btn-small btn-acao-outline" onclick="liberarCobranca(${c.id})">${c.liberado ? '🔒 Bloquear' : '🔓 Liberar'}</button>`;
        return `<div class="cob-item ${c.pago ? 'pago' : c.liberado ? 'liberado' : 'aberta'}">
            <div class="cob-info"><span><b>${escapeHTML(c.desc || 'Cobrança')}</b> · ${reaisCob(c.valor)}</span><small>${dataCob(c.data)} · ${sit}</small></div>
            <div class="cob-botoes">${botoes}<button type="button" class="btn-small btn-acao-outline" onclick="excluirCobranca(${c.id})" aria-label="Apagar">✕</button></div></div>`;
    }).join('');
    return `<details class="cob-quadro"${abertas.length ? ' open' : ''}><summary><span class="kicker-perfil" style="margin:0;">⚠️ Cobranças avulsas${abertas.length ? ` · ${abertas.length} em aberto` : ''}</span></summary>
        ${linhas || '<p class="rank-vazio" style="margin:6px 0;">Nenhuma cobrança.</p>'}
        <div class="cob-nova">
            <input type="text" id="cob-desc" maxlength="60" placeholder="Motivo (ex.: multa por falta)">
            <input type="text" id="cob-valor" inputmode="decimal" placeholder="Valor R$">
            <button type="button" class="btn-acao-outline" onclick="adicionarCobranca(this)">➕ Cobrar</button>
        </div>
        <p class="pres-dica" style="margin:4px 0 0;">Enquanto não pagar, o jogador fica bloqueado: não confirma presença nem entra no sorteio. Use <b>Liberar</b> para deixar jogar antes de pagar.</p>
    </details>`;
}

async function adicionarCobranca(btn) {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return;
    let desc = ((document.getElementById('cob-desc') || {}).value || '').trim();
    let valor = Number(((document.getElementById('cob-valor') || {}).value || '').trim().replace(',', '.'));
    if (!desc) return alert('Escreva o motivo da cobrança.');
    if (!valor || isNaN(valor) || valor <= 0) return alert('Digite o valor da cobrança.');
    if (btn) btn.disabled = true;
    let lista = [...cobrancasDe(j), { id: Date.now(), desc: desc.substring(0, 60), valor, data: hojeLocal(), pago: false, liberado: false }];
    let ok = await salvarCobrancas(j, lista); if (btn) btn.disabled = false;
    if (ok) depoisDeMudarCobranca();
}

async function pagarCobranca(id) {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return; let c = cobrancasDe(j).find(x => x.id === id); if (!c || c.pago) return;
    // entra no caixa como entrada avulsa, com o nome de quem pagou
    let erro = await alterarCaixaNaNuvem(l => { l.push({ id: Date.now(), desc: `Cobrança avulsa - ${j.nome}: ${c.desc}`, valor: Number(c.valor) || 0, tipo: 'diario', operacao: 'entrada', data: hojeLocal(), categoria: 'avulsa', cobranca_id: id, jogador_id: j.id, jogador_nome: j.nome }); });
    if (erro) return alert('Não foi possível lançar no caixa. Verifique a internet e tente de novo.');
    let lista = cobrancasDe(j).map(x => x.id === id ? { ...x, pago: true, pago_em: hojeLocal() } : x);
    if (await salvarCobrancas(j, lista)) { if (typeof atualizarFinanceiro === 'function') atualizarFinanceiro(); depoisDeMudarCobranca(); }
}
async function desfazerPagamentoCobranca(id) {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return;
    if (!await customConfirm('Desfazer pagamento', 'A cobrança volta a ficar em aberto e o valor sai do caixa.', 'Desfazer', 'Cancelar', 'var(--warning)')) return;
    let erro = await alterarCaixaNaNuvem(l => { for (let i = l.length - 1; i >= 0; i--) if (l[i].cobranca_id === id) l.splice(i, 1); });
    if (erro) return alert('Não foi possível tirar do caixa. Verifique a internet e tente de novo.');
    let lista = cobrancasDe(j).map(x => x.id === id ? { ...x, pago: false, pago_em: null } : x);
    if (await salvarCobrancas(j, lista)) { if (typeof atualizarFinanceiro === 'function') atualizarFinanceiro(); depoisDeMudarCobranca(); }
}
async function liberarCobranca(id) {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return;
    let lista = cobrancasDe(j).map(x => x.id === id ? { ...x, liberado: !x.liberado } : x);
    if (await salvarCobrancas(j, lista)) depoisDeMudarCobranca();
}
async function excluirCobranca(id) {
    let j = jogadores.find(x => x.id === window.fichaId); if (!j) return; let c = cobrancasDe(j).find(x => x.id === id); if (!c) return;
    if (!await customConfirm('Apagar cobrança', `Apagar "${escapeHTML(c.desc)}"?${c.pago ? '<br><br>O valor pago também sai do caixa.' : ''}`, 'Apagar', 'Cancelar', 'var(--danger)')) return;
    if (c.pago) { let erro = await alterarCaixaNaNuvem(l => { for (let i = l.length - 1; i >= 0; i--) if (l[i].cobranca_id === id) l.splice(i, 1); }); if (erro) return alert('Não foi possível tirar do caixa. Verifique a internet e tente de novo.'); }
    if (await salvarCobrancas(j, cobrancasDe(j).filter(x => x.id !== id))) { if (typeof atualizarFinanceiro === 'function') atualizarFinanceiro(); depoisDeMudarCobranca(); }
}

// Na chegada: jogador bloqueado só entra se o ADM liberar.
async function confirmarLiberacaoBloqueado(j) {
    let pend = cobrancasBloqueando(j); if (!pend.length) return true;
    let txt = pend.map(c => ehBloqueioManual(c) ? `• Bloqueado por falta de pagamento (desde ${dataCob(c.data)})` : `• ${escapeHTML(c.desc)} · ${reaisCob(c.valor)}`).join('<br>');
    let soCob = pend.some(c => !ehBloqueioManual(c));
    let ok = await customConfirm('🔒 Jogador bloqueado', `<strong>${escapeHTML(j.nome)}</strong> está bloqueado:<br><br>${txt}<br><br>Deseja liberar mesmo assim?${soCob ? ' (a cobrança continua em aberto)' : ''}`, 'Liberar e marcar chegada', 'Cancelar', 'var(--warning)');
    if (!ok) return false;
    let lista = cobrancasDe(j).filter(c => !ehBloqueioManual(c)).map(c => (!c.pago && !c.liberado) ? { ...c, liberado: true } : c);
    return await salvarCobrancas(j, lista);
}

// Página pessoal do jogador: as cobranças dele (só ele vê)
function htmlCobrancasPessoal(p, real) {
    let todas = (typeof rankParse === 'function' ? rankParse(p.cobrancas) : p.cobrancas) || []; if (!Array.isArray(todas)) todas = [];
    let bloqManual = todas.some(c => ehBloqueioManual(c) && !c.pago && !c.liberado);
    let aviso = bloqManual ? `<div class="pag-resumo pend" style="margin-top:14px;">🔒 Você está bloqueado por falta de pagamento. Acerte as mensalidades em aberto com o organizador para voltar a confirmar presença.</div>` : '';
    let lista = todas.filter(c => !ehBloqueioManual(c)); if (!lista.length) return aviso;
    let abertas = lista.filter(c => !c.pago); let total = abertas.reduce((t, c) => t + (Number(c.valor) || 0), 0);
    let bloq = abertas.some(c => !c.liberado);
    let linhas = lista.slice().reverse().map(c => `<div class="pag-linha">${dataCob(c.data)} · ${escapeHTML(c.desc || 'Cobrança')}: <b class="${c.pago ? 'txt-ok' : 'txt-pend'}">${c.pago ? 'Pago' : 'Pendente'} ${real(c.valor)}</b></div>`).join('');
    return aviso + `<p class="kicker-perfil" style="margin-top:14px;">⚠️ Cobranças avulsas</p><div class="pag-box">
        ${abertas.length ? `<div class="pag-resumo pend">${bloq ? '🔒 Você está bloqueado até pagar' : '⚠️ Em aberto'} · ${real(total)}</div>` : '<div class="pag-resumo ok">✅ Nenhuma cobrança em aberto</div>'}
        ${linhas}</div>`;
}
