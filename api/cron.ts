/**
 * GET /api/cron?tarefa=diaria (Vercel Cron, header Authorization: Bearer CRON_SECRET).
 * Roda em sandbox por padrão. Passos: consentimentos a vencer → sincronizar extratos → DDA → vencidos →
 * envios da régua que venceram → resumos (diário; semanal às segundas; mensal no dia 1º).
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { auditar, db, fiscal } from './_lib/base.js';
import { ambienteDaOrg } from './_lib/ambiente.js';
import { enviarMensagem } from './_lib/cobranca.js';
import { kobana } from './_lib/providers/kobana.js';
import { resend } from './_lib/providers/resend.js';
import { sincronizarItem } from './bank.js';
import { carregar } from './_lib/dados.js';
import { analisarBoletoDDA, projetarFluxo } from '../src/lib/engine.js';

export default async function (req: VercelRequest, res: VercelResponse) {
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).end();
  const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  const log: Record<string, number> = {};
  const inc = (k: string, n = 1) => (log[k] = (log[k] ?? 0) + n);

  // 1. consentimentos
  await db.from('bank_consents').update({ status: 'expirando' }).eq('status', 'ativo').lt('expira_em', new Date(Date.now() + 30 * 86400000).toISOString());
  await db.from('bank_consents').update({ status: 'expirado' }).in('status', ['ativo', 'expirando']).lt('expira_em', new Date().toISOString());
  // 2. extratos
  const { data: itens } = await db.from('bank_consents').select('company_id, item_id').in('status', ['ativo', 'expirando']);
  for (const i of itens ?? []) { try { inc('transacoes', (await sincronizarItem(i.company_id, i.item_id)).novas); } catch { inc('erros_sync'); } }
  // 3. DDA por empresa (CPF/CNPJ autorizado)
  const { data: emps } = await fiscal.from('companies').select('id, cnpj, tipo_pessoa, org_id, organizations!inner(finance_producao_liberada)');
  for (const e of emps ?? []) {
    try {
      const amb = ambienteDaOrg((e as any).organizations);
      const { data: forn } = await db.from('suppliers').select('id, nome, documento').eq('company_id', e.id);
      const { data: hist } = await db.from('payables').select('supplier_id, valor_centavos, status, codigo_barras').eq('company_id', e.id);
      const r = await kobana.ddaBoletos(amb, e.cnpj, new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10));
      for (const b of r.data ?? []) {
        const base = { id: '', companyId: e.id, sacadoDocumento: e.cnpj, sacadoTipo: (e as any).tipo_pessoa, beneficiario: b.beneficiary_name, beneficiarioDoc: b.beneficiary_document, valor: Math.round(b.amount * 100), vencimento: b.expire_at, linhaDigitavel: b.digitable_line, status: 'novo' as const, recebidoEm: hoje };
        const alerta = analisarBoletoDDA(base, (forn ?? []).map((f: any) => ({ id: f.id, companyId: e.id, nome: f.nome, documento: f.documento, tipo: 'pj', papel: 'fornecedor', origem: 'oxyfinance', optIn: { email: false, whatsapp: false } })), (hist ?? []).map((h: any) => ({ fornecedorId: h.supplier_id, valor: h.valor_centavos, status: h.status, codigoBarras: h.codigo_barras })) as any);
        const { error } = await db.from('dda_boletos').insert({ company_id: e.id, sacado_documento: e.cnpj, sacado_tipo: (e as any).tipo_pessoa, beneficiario: b.beneficiary_name, beneficiario_documento: b.beneficiary_document, valor_centavos: base.valor, vencimento: b.expire_at, linha_digitavel: b.digitable_line, externo_id: b.uid, alerta });
        if (!error) inc('dda');
      }
    } catch { inc('erros_dda'); }
  }
  // 4. vencidos
  await db.from('receivables').update({ status: 'vencido' }).eq('status', 'aberto').lt('vencimento', hoje);
  await db.from('payment_forecasts').update({ cumprida: false }).is('cumprida', null).lt('data', hoje);
  // 5. régua: envia o que já venceu (cada envio confere pagamento, opt-in e sandbox)
  const { data: fila } = await db.from('dunning_messages').select('id').eq('status', 'agendado').lte('agendado_para', new Date().toISOString()).limit(500);
  for (const m of fila ?? []) { try { const r = await enviarMensagem(m.id); inc((r as any).enviado ? 'enviados' : 'registrados'); } catch { inc('erros_envio'); } }
  // 6. resumos
  const dow = new Date(hoje + 'T12:00:00Z').getUTCDay();
  const periodos = ['diario', ...(dow === 1 ? ['semanal'] : []), ...(hoje.endsWith('-01') ? ['mensal'] : [])];
  for (const e of emps ?? []) {
    try {
      const d = await carregar(e.id);
      if (!d.contas.length) continue;
      const p = projetarFluxo({ saldoInicial: d.saldo, hoje, dias: 30, pagar: d.pagar, receber: d.receber, recorrentes: d.recorrentes, impostos: d.provisoes });
      const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      const conteudo = { saldo: d.saldo, menorSaldo: p.menorSaldo, entradas30: p.totalEntradas, saidas30: p.totalSaidas, vencidos: d.receber.filter((r) => r.status !== 'pago' && r.vencimento < hoje).length };
      for (const per of periodos) {
        const { error } = await db.from('summaries').insert({ company_id: e.id, periodo: per, referencia: hoje, conteudo });
        if (error) continue;
        const destinos = (process.env.FINANCE_DESTINOS_TESTE ?? '').split(',').filter((x) => x.includes('@'));
        for (const para of destinos) await resend.enviar({ para, assunto: `OxyFinance · resumo ${per} (${hoje.split('-').reverse().join('/')})`, html: `<h2>Resumo ${per}</h2><p>Saldo: <b>${brl(d.saldo)}</b></p><p>Próximos 30 dias: entram ${brl(p.totalEntradas)}, saem ${brl(p.totalSaidas)}.</p><p>Menor saldo previsto: ${brl(p.menorSaldo.valor)} em ${p.menorSaldo.data.split('-').reverse().join('/')}.</p>` }).catch(() => inc('erros_email'));
        inc('resumos');
      }
    } catch { inc('erros_resumo'); }
  }
  await auditar({ ator: 'sistema', acao: 'rotina diária', entidade: 'cron', dados: log });
  return res.status(200).json(log);
}
