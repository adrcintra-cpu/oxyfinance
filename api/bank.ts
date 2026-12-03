/**
 * POST /api/bank — Open Finance (Pluggy).
 *  connect-token: token do widget · registrar: grava consentimento após o widget · sync: importa contas e transações
 *  revogar: apaga o item na Pluggy e marca o consentimento como revogado.
 */
import { auditar, autenticar, db, exigirPapel, handler, HttpError } from './_lib/base.js';
import { pluggy } from './_lib/providers/pluggy.js';
import { categorizar } from '../src/lib/engine.js';

export async function sincronizarItem(companyId: string, itemId: string, titular: 'pf' | 'pj' = 'pj') {
  const { data: cons } = await db.from('bank_consents').select('id, status').eq('item_id', itemId).eq('company_id', companyId).single();
  if (!cons || cons.status === 'revogado') throw new HttpError(409, 'Consentimento inexistente ou revogado');
  const { data: cats } = await db.from('categories').select('id, nome, tipo, grupo, cor, palavras');
  const desde = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  let novas = 0;
  const erros: string[] = [];
  const instituicao = (await pluggy.item(itemId).catch(() => null))?.connector?.name;
  const contas = await pluggy.contas(itemId).catch((e) => { throw Object.assign(e, { message: `Pluggy (contas): ${e.message}` }); });
  for (const a of contas.results) {
   try {
    const { data: conta } = await db.from('bank_accounts').upsert({
      company_id: companyId, consent_id: cons.id, externo_id: a.id, banco: instituicao ?? a.name, numero_mascarado: `•••• ${a.number.slice(-4)}`,
      tipo: a.type === 'CREDIT' ? 'cartao' : a.subtype === 'SAVINGS_ACCOUNT' ? 'poupanca' : 'corrente', titular_tipo: titular, apelido: `${instituicao ? instituicao + ' · ' : ''}${a.name}`,
      saldo_centavos: Math.round(a.balance * 100), saldo_em: new Date().toISOString(), ultima_sincronizacao: new Date().toISOString(),
    }, { onConflict: 'company_id,externo_id' }).select('id').single();
    if (!conta) continue;
    const lote: any[] = [];
    for await (const t of pluggy.transacoes(a.id, desde)) {
      const valor = Math.round(t.amount * 100) * (a.type === 'CREDIT' ? -1 : 1);
      const outro = valor >= 0 ? t.paymentData?.payer : t.paymentData?.receiver;
      const sug = categorizar(t.description, valor, (cats ?? []) as any);
      lote.push({ company_id: companyId, account_id: conta.id, externo_id: t.id, data: t.date.slice(0, 10), descricao: t.description, valor_centavos: valor,
        contraparte_documento: outro?.documentNumber?.value, contraparte_nome: outro?.name,
        category_id: sug?.categoriaId, categoria_origem: sug?.origem, confianca: sug?.confianca, bruto: { category: t.category, type: t.type } });
    }
    for (let i = 0; i < lote.length; i += 500) {
      const { data, error } = await db.from('transactions').upsert(lote.slice(i, i + 500), { onConflict: 'account_id,externo_id', ignoreDuplicates: true }).select('id');
      if (error) throw new Error(`gravar transações: ${error.message}`);
      novas += data?.length ?? 0;
    }
   } catch (e) {
    // Uma conta com problema não impede as outras; o motivo fica na auditoria para diagnóstico.
    const det = (e as { body?: unknown; message?: string });
    erros.push(`${a.name}: ${det.message ?? 'erro'} ${det.body ? JSON.stringify(det.body).slice(0, 300) : ''}`);
   }
  }
  await auditar({ companyId, ator: 'sistema', acao: erros.length ? 'sincronizou extrato com erros' : 'sincronizou extrato', entidade: 'bank_consents', entidadeId: cons.id, dados: { novas, erros } });
  return { novas, erros: erros.length };
}

export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST');
  const ctx = await autenticar(req);
  const { acao, empresaId, itemId, consentimentoId, escopos } = req.body ?? {};
  const { empresa } = await exigirPapel(ctx, empresaId, acao === 'sync' ? ['dono', 'admin', 'financeiro'] : ['dono', 'admin']);
  switch (acao) {
    case 'connect-token': return { connectToken: (await pluggy.connectToken(empresaId, itemId)).accessToken };
    case 'registrar': {
      const item = await pluggy.item(itemId);
      const { data } = await db.from('bank_consents').upsert({ company_id: empresaId, item_id: itemId, instituicao: item.connector.name, titular_documento: empresa.cnpj, titular_tipo: empresa.tipo_pessoa ?? 'pj',
        escopos: escopos ?? item.products ?? [], concedido_por: ctx.userId, expira_em: item.consentExpiresAt ?? new Date(Date.now() + 365 * 86400000).toISOString(), status: 'ativo' }, { onConflict: 'provedor,item_id' }).select('id').single();
      await auditar({ companyId: empresaId, userId: ctx.userId, acao: 'concedeu consentimento Open Finance', entidade: 'bank_consents', entidadeId: data?.id, ip: ctx.ip, dados: { instituicao: item.connector.name, escopos } });
      return sincronizarItem(empresaId, itemId, empresa.tipo_pessoa ?? 'pj');
    }
    case 'sync': return sincronizarItem(empresaId, itemId, empresa.tipo_pessoa ?? 'pj');
    case 'revogar': {
      const { data: c } = await db.from('bank_consents').select('id, item_id').eq('id', consentimentoId).eq('company_id', empresaId).single();
      if (!c) throw new HttpError(404, 'Consentimento não encontrado');
      await pluggy.revogar(c.item_id).catch(() => null);
      await db.from('bank_consents').update({ status: 'revogado', revogado_em: new Date().toISOString(), revogado_por: ctx.userId }).eq('id', c.id);
      await db.from('bank_accounts').update({ ativo: false }).eq('consent_id', c.id);
      await auditar({ companyId: empresaId, userId: ctx.userId, acao: 'revogou consentimento Open Finance', entidade: 'bank_consents', entidadeId: c.id, ip: ctx.ip });
      return { ok: true };
    }
    default: throw new HttpError(400, 'Ação desconhecida');
  }
});
