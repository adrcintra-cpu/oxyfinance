/**
 * POST /api/charges — emitir (exige token de aprovação) | baixa-manual | previsao | importar-nota (OxyFiscal → receber).
 */
import { auditar, autenticar, db, exigirPapel, fiscal, handler, HttpError } from './_lib/base.js';
import { ambienteDaOrg } from './_lib/ambiente.js';
import { consumirToken, solicitar } from './_lib/aprovacao.js';
import { asaas } from './_lib/providers/asaas.js';
import { kobana } from './_lib/providers/kobana.js';
import { baixarReceber } from './_lib/cobranca.js';
import { agendarRegua, addDias, renderModelo } from '../src/lib/engine.js';

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST');
  const ctx = await autenticar(req);
  const b = req.body ?? {};
  switch (b.acao) {
    case 'importar-nota': {
      const { empresa } = await exigirPapel(ctx, b.empresaId);
      const { data: nf } = await fiscal.from('invoices').select('id, company_id, client_id, numero, status, ambiente, competencia, valor_centavos, calculo, calculo_autorizado').eq('id', b.invoiceId).eq('company_id', b.empresaId).single();
      if (!nf || nf.status !== 'autorizada') throw new HttpError(409, 'Só notas autorizadas viram conta a receber');
      if (nf.ambiente === 'homologacao' && ambienteDaOrg(empresa.organizations) === 'producao') throw new HttpError(409, 'Nota de homologação não tem valor fiscal e não vira conta a receber em produção');
      const liquido = nf.calculo_autorizado?.totais?.valorLiquido ?? nf.calculo?.totais?.valorLiquido ?? nf.valor_centavos; // líquido de retenções
      const venc = b.vencimento ?? addDias(new Date().toISOString().slice(0, 10), 15);
      const { data: cat } = await db.from('categories').select('id').is('org_id', null).eq('grupo', 'receita_bruta').limit(1).single();
      const { data: r, error } = await db.from('receivables').insert({ company_id: b.empresaId, client_id: nf.client_id, invoice_id: nf.id, descricao: `NFS-e nº ${nf.numero}`, category_id: cat?.id, valor_centavos: liquido, vencimento: venc, competencia: nf.competencia, origem: 'oxyfiscal' }).select('id').single();
      if (error) throw new HttpError(409, error.code === '23505' ? 'Esta nota já tem conta a receber' : 'Falha ao importar');
      const { data: ch } = await db.from('charges').insert({ company_id: b.empresaId, receivable_id: r!.id, provedor: 'asaas', ambiente: ambienteDaOrg(empresa.organizations), meio: 'boleto_pix', valor_centavos: liquido, vencimento: venc, status: 'rascunho' }).select('id').single();
      const aprovacaoId = await solicitar({ companyId: b.empresaId, tipo: 'cobranca', referenciaId: ch!.id, resumo: `Emitir boleto + PIX · NFS-e nº ${nf.numero}`, valor: liquido, payload: { id: ch!.id, valor: liquido, vencimento: venc, meio: 'boleto_pix', receivable: r!.id }, ctx });
      await db.from('charges').update({ status: 'aguardando_aprovacao', approval_id: aprovacaoId }).eq('id', ch!.id);
      return { receberId: r!.id, cobrancaId: ch!.id, aprovacaoId };
    }
    case 'emitir': {
      const { data: c } = await db.from('charges').select('*, receivables!inner(id, client_id, descricao, company_id, regua_id)').eq('id', b.cobrancaId).single();
      if (!c) throw new HttpError(404, 'Cobrança não encontrada');
      const { empresa } = await exigirPapel(ctx, c.company_id);
      await consumirToken(c.approval_id, b.tokenAprovacao, { id: c.id, valor: c.valor_centavos, vencimento: c.vencimento, meio: c.meio, receivable: c.receivable_id });
      const amb = ambienteDaOrg(empresa.organizations);
      if (amb !== c.ambiente) throw new HttpError(409, `Cobrança criada em ${c.ambiente}, servidor em ${amb}`);
      const { data: cli } = await fiscal.from('clients').select('nome, documento, email').eq('id', c.receivables.client_id).single();
      let upd: Record<string, unknown>;
      try {
      if (c.provedor === 'asaas') {
        const customer = await asaas.cliente(amb, { nome: cli!.nome, documento: cli!.documento, email: cli!.email, ref: c.receivables.client_id });
        const p = await asaas.cobrar(amb, { customer, billingType: c.meio === 'pix' ? 'PIX' : c.meio === 'boleto' ? 'BOLETO' : 'UNDEFINED', valor: c.valor_centavos, vencimento: c.vencimento, descricao: c.receivables.descricao, ref: c.id, multaPct: +c.multa_pct, jurosMesPct: +c.juros_mes_pct });
        const [pix, linha] = await Promise.all([c.meio !== 'boleto' ? asaas.pix(amb, p.id).catch(() => null) : null, c.meio !== 'pix' ? asaas.linhaDigitavel(amb, p.id).catch(() => null) : null]);
        upd = { externo_id: p.id, url_fatura: p.invoiceUrl, pix_copia_cola: pix?.payload, linha_digitavel: linha?.identificationField };
      } else {
        const k = await kobana.emitirBoleto(amb, { valor: c.valor_centavos, vencimento: c.vencimento, nome: cli!.nome, documento: cli!.documento, email: cli!.email, descricao: c.receivables.descricao, ref: c.id });
        upd = { externo_id: String(k.id), url_fatura: k.url, linha_digitavel: k.line };
      }
      } catch (e) {
        // O provedor recusou: nada foi emitido. Abre nova aprovação para poder tentar de novo.
        const payload = { id: c.id, valor: c.valor_centavos, vencimento: c.vencimento, meio: c.meio, receivable: c.receivable_id };
        const nova = await solicitar({ companyId: c.company_id, tipo: 'cobranca', referenciaId: c.id, resumo: `Emitir boleto + PIX · ${c.receivables.descricao}`, valor: c.valor_centavos, payload, ctx });
        await db.from('charges').update({ status: 'aguardando_aprovacao', approval_id: nova }).eq('id', c.id);
        throw new HttpError(502, `Nada foi emitido: ${(e as Error).message}. A cobrança voltou para aprovação.`);
      }
      await db.from('charges').update({ ...upd, status: 'emitida', emitida_em: new Date().toISOString() }).eq('id', c.id);
      // agenda a régua do título
      const { data: regua } = await db.from('dunning_rules').select('*').eq('company_id', c.company_id).eq(c.receivables.regua_id ? 'id' : 'padrao', c.receivables.regua_id ?? true).limit(1).maybeSingle();
      const { data: pref } = await db.from('client_prefs').select('optin_email, optin_whatsapp').eq('client_id', c.receivables.client_id).maybeSingle();
      if (regua) {
        const r = { id: c.receivable_id, vencimento: c.vencimento, status: 'aberto', previsoes: [] } as any;
        const envios = agendarRegua(r, { ...regua, diasUteis: regua.dias_uteis, horario: String(regua.horario).slice(0, 5) }, new Date().toISOString().slice(0, 10),
          { optIn: { email: pref?.optin_email ?? true, whatsapp: pref?.optin_whatsapp ?? false } },
          { nome: cli!.nome.split(' ')[0], valor: brl(c.valor_centavos), vencimento: c.vencimento.split('-').reverse().join('/'), link: String(upd.url_fatura ?? ''), pix: String(upd.pix_copia_cola ?? '') });
        if (envios.length) await db.from('dunning_messages').upsert(envios.map((e) => ({ company_id: c.company_id, receivable_id: c.receivable_id, etapa_id: e.etapaId, canal: e.canal, agendado_para: `${e.agendadoPara}:00-03:00`, status: e.status, mensagem: e.mensagem, sandbox: amb === 'sandbox' })), { onConflict: 'receivable_id,etapa_id,canal', ignoreDuplicates: true });
      }
      await auditar({ companyId: c.company_id, userId: ctx.userId, acao: `emitiu cobrança (${amb})`, entidade: 'charges', entidadeId: c.id, ip: ctx.ip, dados: { provedor: c.provedor, externo: upd.externo_id } });
      return { ok: true, ambiente: amb, ...upd };
    }
    case 'baixa-manual': {
      const { data: r } = await db.from('receivables').select('company_id').eq('id', b.receberId).single();
      if (!r) throw new HttpError(404, 'Título não encontrado');
      await exigirPapel(ctx, r.company_id);
      return baixarReceber(b.receberId, 'baixa manual', ctx.userId);
    }
    case 'previsao': {
      const { data: r } = await db.from('receivables').select('company_id').eq('id', b.receberId).single();
      if (!r) throw new HttpError(404, 'Título não encontrado');
      await exigirPapel(ctx, r.company_id);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.data ?? '')) throw new HttpError(400, 'Data inválida');
      await db.from('payment_forecasts').insert({ receivable_id: b.receberId, company_id: r.company_id, data: b.data, fonte: 'manual', observacao: renderModelo(String(b.observacao ?? '').slice(0, 280), {}), registrada_por: ctx.userId });
      return { ok: true };
    }
    default: throw new HttpError(400, 'Ação desconhecida');
  }
});
