/** POST /api/approvals — solicitar | decidir. Pagamentos ficam "agendados"; nenhum dinheiro é movido nesta fase. */
import { autenticar, db, exigirPapel, handler, HttpError } from './_lib/base.js';
import { solicitar, votar, consumirToken } from './_lib/aprovacao.js';
import { PAGAMENTOS_HABILITADOS } from './_lib/ambiente.js';

const payloadDe = async (tipo: string, id: string) => {
  if (tipo === 'pagamento') { const { data: p } = await db.from('payables').select('id, company_id, valor_centavos, favorecido, vencimento, codigo_barras, chave_pix, descricao').eq('id', id).single(); return p && { companyId: p.company_id, valor: p.valor_centavos, resumo: `${p.descricao} · ${p.favorecido}`, payload: { id: p.id, valor: p.valor_centavos, favorecido: p.favorecido, vencimento: p.vencimento, codigoBarras: p.codigo_barras, chavePix: p.chave_pix } }; }
  if (tipo === 'cobranca') { const { data: c } = await db.from('charges').select('id, company_id, valor_centavos, vencimento, meio, provedor, receivable_id').eq('id', id).single(); return c && { companyId: c.company_id, valor: c.valor_centavos, resumo: `Emitir ${c.meio} (${c.provedor})`, payload: { id: c.id, valor: c.valor_centavos, vencimento: c.vencimento, meio: c.meio, receivable: c.receivable_id } }; }
  if (tipo === 'envio_cobranca') { const { data: m } = await db.from('dunning_messages').select('id, company_id, canal, mensagem, receivable_id').eq('id', id).single(); return m && { companyId: m.company_id, valor: 0, resumo: `Enviar cobrança por ${m.canal}`, payload: { id: m.id, canal: m.canal, mensagem: m.mensagem } }; }
  return null;
};

export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST');
  const ctx = await autenticar(req);
  const b = req.body ?? {};
  if (b.acao === 'solicitar') {
    const p = await payloadDe(b.tipo, b.referenciaId);
    if (!p) throw new HttpError(404, 'Item não encontrado');
    await exigirPapel(ctx, p.companyId);
    const id = await solicitar({ companyId: p.companyId, tipo: b.tipo, referenciaId: b.referenciaId, resumo: p.resumo, valor: p.valor, payload: p.payload, ctx });
    if (b.tipo === 'pagamento') await db.from('payables').update({ status: 'aguardando_aprovacao' }).eq('id', b.referenciaId);
    if (b.tipo === 'cobranca') await db.from('charges').update({ status: 'aguardando_aprovacao', approval_id: id }).eq('id', b.referenciaId);
    return { aprovacaoId: id };
  }
  if (b.acao === 'decidir') {
    const { data: a } = await db.from('approvals').select('company_id, tipo, referencia_id').eq('id', b.aprovacaoId).single();
    if (!a) throw new HttpError(404, 'Aprovação não encontrada');
    const { membro } = await exigirPapel(ctx, a.company_id, ['dono', 'admin', 'financeiro']);
    const r = await votar(ctx, b.aprovacaoId, b.decisao, membro.papel === 'financeiro' ? membro.limite_aprovacao_centavos ?? 0 : null, b.motivo);
    if (r.status === 'rejeitada') {
      if (a.tipo === 'pagamento') await db.from('payables').update({ status: 'aberto' }).eq('id', a.referencia_id);
      if (a.tipo === 'cobranca') await db.from('charges').update({ status: 'rascunho' }).eq('id', a.referencia_id);
    }
    if (r.status === 'aprovada' && r.token) {
      if (a.tipo === 'pagamento') {
        // Pagamento: com PAGAMENTOS_HABILITADOS=false o título só fica "agendado" para o financeiro pagar no banco.
        const p = await payloadDe('pagamento', a.referencia_id);
        await consumirToken(b.aprovacaoId, r.token, p!.payload);
        await db.from('payables').update({ status: PAGAMENTOS_HABILITADOS ? 'aprovado' : 'agendado' }).eq('id', a.referencia_id);
        return { status: 'executada', pagamento: 'agendado (nenhum dinheiro foi movido)' };
      }
      if (a.tipo === 'envio_cobranca') {
        const p = await payloadDe('envio_cobranca', a.referencia_id);
        await consumirToken(b.aprovacaoId, r.token, p!.payload);
        await db.from('dunning_messages').update({ status: 'agendado' }).eq('id', a.referencia_id).eq('status', 'aguardando_aprovacao');
        return { status: 'executada' };
      }
    }
    return r; // cobranca: o cliente chama /api/charges {acao:'emitir', token}
  }
  throw new HttpError(400, 'Ação desconhecida');
});
