/**
 * Modo real: carrega do Supabase (esquemas "fiscal" e "finance") tudo o que a interface usa,
 * no mesmo formato do estado demonstrativo. O RLS do banco garante que só chegam as empresas da pessoa.
 */
import { supabase } from './supabase';
import { INTEGRACOES } from '../demo/data';
import type { Estado } from './store';
import type { Aprovacao, Categoria, Cobranca, ContaBancaria, ContaPagar, ContaReceber, ConsentimentoBancario, Contraparte, Empresa, EnvioCobranca, Movimento, Recorrente, Regua, BoletoDDA, Cartao, Meta, EventoAuditoria, Integracao } from './types';

const fiscal = () => supabase.schema('fiscal');
const fin = () => supabase.schema('finance');
const ok = <T,>(r: { data: T | null; error: { message: string } | null }, onde: string): T => { if (r.error) throw new Error(`${onde}: ${r.error.message}`); return (r.data ?? []) as T; };
const CORES = ['#2563eb', '#7c3aed', '#22d3ee', '#10b981'];

let saudeCache: Promise<any> | null = null;
/** O /api/health só muda quando uma variável é trocada na Vercel: busca uma vez por sessão, em paralelo com os dados. */
function saude() { return (saudeCache ??= fetch('/api/health').then((r) => r.json()).catch(() => { saudeCache = null; return null; })); }

export async function carregarTudo(): Promise<Estado> {
  const saudeP = saude();
  const emps = ok(await fiscal().from('companies').select('id, org_id, cnpj, razao, fantasia, regime, tipo_pessoa').order('razao'), 'empresas') as any[];
  const ids = emps.map((e) => e.id);
  if (!ids.length) return vazio([]);
  const [cli, cats, forn, prefs, cons, contas, movs, pagar, rec, prev, cob, reg, env, dda, car, recorr, metas, apv, aud, notas] = await Promise.all([
    fiscal().from('clients').select('id, company_id, tipo, nome, documento, email, whatsapp').in('company_id', ids),
    fin().from('categories').select('*').eq('ativo', true),
    fin().from('suppliers').select('*').in('company_id', ids),
    fin().from('client_prefs').select('*').in('company_id', ids),
    fin().from('bank_consents').select('*').in('company_id', ids),
    fin().from('bank_accounts').select('*').in('company_id', ids).eq('ativo', true),
    fin().from('transactions').select('*').in('company_id', ids).order('data', { ascending: false }).limit(3000),
    fin().from('payables').select('*').in('company_id', ids),
    fin().from('receivables').select('*').in('company_id', ids),
    fin().from('payment_forecasts').select('*').in('company_id', ids),
    fin().from('charges').select('*').in('company_id', ids),
    fin().from('dunning_rules').select('*').in('company_id', ids),
    fin().from('dunning_messages').select('*').in('company_id', ids).order('agendado_para'),
    fin().from('dda_boletos').select('*').in('company_id', ids),
    fin().from('cards').select('*').in('company_id', ids),
    fin().from('recurring').select('*').in('company_id', ids),
    fin().from('goals').select('*').in('company_id', ids),
    fin().from('approvals').select('*, approval_votes(user_id, decisao, em)').in('company_id', ids).order('solicitado_em', { ascending: false }),
    fin().from('audit_log').select('*').in('company_id', ids).order('criado_em', { ascending: false }).limit(300),
    fiscal().from('invoices').select('id, company_id, client_id, numero, ambiente, competencia, valor_centavos, calculo, calculo_autorizado, atualizado_em').eq('status', 'autorizada'),
  ]);
  const clientes = ok(cli, 'clientes') as any[];
  const pr = new Map((ok(prefs, 'preferências') as any[]).map((p) => [p.client_id, p]));
  const nomeCli = new Map(clientes.map((c) => [c.id, c.nome]));
  const previsoes = ok(prev, 'previsões') as any[];
  const recebiveis = ok(rec, 'contas a receber') as any[];
  const comTitulo = new Set(recebiveis.map((r) => r.invoice_id).filter(Boolean));
  const liquido = (n: any) => n.calculo_autorizado?.totais?.valorLiquido ?? n.calculo?.totais?.valorLiquido ?? n.valor_centavos;

  return {
    empresas: emps.map((e): Empresa => ({ id: e.id, orgId: e.org_id, cnpj: e.cnpj, razao: e.razao, fantasia: e.fantasia || e.razao, regime: e.regime, tipo: e.tipo_pessoa ?? 'pj' })),
    categorias: (ok(cats, 'categorias') as any[]).map((c): Categoria => ({ id: c.id, nome: c.nome, tipo: c.tipo, grupo: c.grupo, cor: c.cor ?? '#737985', palavras: c.palavras ?? [] })),
    contrapartes: [
      ...clientes.map((c): Contraparte => ({ id: c.id, companyId: c.company_id, nome: c.nome, documento: c.documento ?? undefined, tipo: c.tipo === 'pf' ? 'pf' : 'pj', email: c.email ?? undefined, whatsapp: c.whatsapp ?? undefined, papel: 'cliente', origem: 'oxyfiscal', optIn: { email: pr.get(c.id)?.optin_email ?? true, whatsapp: pr.get(c.id)?.optin_whatsapp ?? false } })),
      ...(ok(forn, 'fornecedores') as any[]).map((f): Contraparte => ({ id: f.id, companyId: f.company_id, nome: f.nome, documento: f.documento ?? undefined, tipo: f.tipo, email: f.email ?? undefined, papel: 'fornecedor', origem: 'oxyfinance', optIn: { email: false, whatsapp: false } })),
    ],
    consentimentos: (ok(cons, 'consentimentos') as any[]).map((c): ConsentimentoBancario => ({ id: c.id, companyId: c.company_id, provedor: 'pluggy', itemId: c.item_id, instituicao: c.instituicao, titularDocumento: c.titular_documento, titularTipo: c.titular_tipo, escopos: c.escopos, concedidoEm: c.concedido_em.slice(0, 10), expiraEm: c.expira_em.slice(0, 10), status: c.status, concedidoPor: '—' })),
    contas: (ok(contas, 'contas') as any[]).map((c, i): ContaBancaria => ({ id: c.id, companyId: c.company_id, consentimentoId: c.consent_id ?? undefined, banco: c.banco, codigoBanco: c.codigo_banco ?? '', agencia: c.agencia ?? '', numero: c.numero_mascarado ?? '', tipo: c.tipo, titularTipo: c.titular_tipo, apelido: c.apelido, saldo: Number(c.saldo_centavos), saldoEm: (c.saldo_em ?? '').slice(0, 10), cor: CORES[i % 4], ultimaSincronizacao: c.ultima_sincronizacao ?? undefined })),
    movimentos: (ok(movs, 'movimentações') as any[]).map((m): Movimento => ({ id: m.id, contaId: m.account_id, companyId: m.company_id, data: m.data, descricao: m.descricao, valor: Number(m.valor_centavos), categoriaId: m.category_id ?? undefined, categoriaOrigem: m.categoria_origem ?? undefined, confianca: m.confianca == null ? undefined : +m.confianca, contraparteDoc: m.contraparte_documento ?? undefined, conciliadoCom: m.conciliado_id ? { tipo: m.conciliado_tipo, id: m.conciliado_id, metodo: m.conciliado_metodo, score: +m.conciliado_score } : undefined })),
    pagar: (ok(pagar, 'contas a pagar') as any[]).map((p): ContaPagar => ({ id: p.id, companyId: p.company_id, descricao: p.descricao, fornecedorId: p.supplier_id ?? undefined, fornecedorNome: p.favorecido, categoriaId: p.category_id ?? '', valor: Number(p.valor_centavos), vencimento: p.vencimento, competencia: p.competencia.slice(0, 7), status: p.status, origem: p.origem, codigoBarras: p.codigo_barras ?? undefined, recorrenteId: p.recurring_id ?? undefined, pagoEm: p.pago_em ?? undefined })),
    receber: recebiveis.map((r): ContaReceber => {
      const c = (ok(cob, 'cobranças') as any[]).find((x) => x.receivable_id === r.id);
      return { id: r.id, companyId: r.company_id, clienteId: r.client_id, clienteNome: nomeCli.get(r.client_id) ?? '—', descricao: r.descricao, valor: Number(r.valor_centavos), valorRecebido: Number(r.recebido_centavos), vencimento: r.vencimento, competencia: r.competencia.slice(0, 7), categoriaId: r.category_id ?? '', status: r.status, origem: r.origem, notaFiscal: r.invoice_id ? { id: r.invoice_id, numero: Number(r.descricao.match(/\d+/)?.[0] ?? 0) } : undefined, cobrancaId: c?.id, reguaId: r.regua_id ?? undefined, recebidoEm: r.recebido_em ?? undefined,
        previsoes: previsoes.filter((p) => p.receivable_id === r.id).map((p) => ({ id: p.id, data: p.data, registradaEm: p.registrada_em.slice(0, 10), fonte: p.fonte, observacao: p.observacao ?? undefined, cumprida: p.cumprida ?? undefined })) };
    }),
    cobrancas: (ok(cob, 'cobranças') as any[]).map((c): Cobranca => ({ id: c.id, receberId: c.receivable_id, provedor: c.provedor, ambiente: c.ambiente, meio: c.meio, valor: Number(c.valor_centavos), vencimento: c.vencimento, status: c.status, externoId: c.externo_id ?? undefined, linhaDigitavel: c.linha_digitavel ?? undefined, pixCopiaECola: c.pix_copia_cola ?? undefined, urlFatura: c.url_fatura ?? undefined, multaPct: +c.multa_pct, jurosMesPct: +c.juros_mes_pct, emitidaEm: c.emitida_em ?? undefined, pagaEm: c.paga_em ?? undefined })),
    reguas: (ok(reg, 'réguas') as any[]).map((g): Regua => ({ id: g.id, companyId: g.company_id, nome: g.nome, padrao: g.padrao, etapas: g.etapas, horario: String(g.horario).slice(0, 5), diasUteis: g.dias_uteis, ativa: g.ativa })),
    envios: (ok(env, 'envios') as any[]).map((e): EnvioCobranca => ({ id: e.id, receberId: e.receivable_id, etapaId: e.etapa_id, canal: e.canal, agendadoPara: e.agendado_para.slice(0, 16), status: e.status, mensagem: e.mensagem, motivoInterrupcao: e.motivo_interrupcao ?? undefined, resposta: e.resposta ?? undefined, sandbox: e.sandbox })),
    dda: (ok(dda, 'DDA') as any[]).map((b): BoletoDDA => ({ id: b.id, companyId: b.company_id, sacadoDocumento: b.sacado_documento, sacadoTipo: b.sacado_tipo, beneficiario: b.beneficiario, beneficiarioDoc: b.beneficiario_documento, valor: Number(b.valor_centavos), vencimento: b.vencimento, linhaDigitavel: b.linha_digitavel, status: b.status, recebidoEm: b.recebido_em.slice(0, 10), alerta: b.alerta ?? undefined, pagarId: b.payable_id ?? undefined })),
    cartoes: (ok(car, 'cartões') as any[]).map((c, i): Cartao => ({ id: c.id, companyId: c.company_id, apelido: c.apelido, bandeira: c.bandeira ?? '', final: c.final ?? '', limite: Number(c.limite_centavos ?? 0), fechamentoDia: c.fechamento_dia ?? 1, vencimentoDia: c.vencimento_dia ?? 10, faturaAtual: 0, cor: CORES[i % 4] })),
    recorrentes: (ok(recorr, 'recorrências') as any[]).map((r): Recorrente => ({ id: r.id, companyId: r.company_id, descricao: r.descricao, fornecedorNome: r.favorecido, categoriaId: r.category_id ?? '', valor: Number(r.valor_centavos), frequencia: r.frequencia, proximo: r.proximo, meio: r.meio, cartaoId: r.card_id ?? undefined, tipo: r.tipo, ativa: r.ativa })),
    metas: (ok(metas, 'metas') as any[]).map((m): Meta => ({ id: m.id, companyId: m.company_id, nome: m.nome, indicador: m.indicador, alvo: Number(m.alvo), periodo: m.periodo.slice(0, 7), categoriaId: m.category_id ?? undefined })),
    aprovacoes: (ok(apv, 'aprovações') as any[]).map((a): Aprovacao => ({ id: a.id, companyId: a.company_id, tipo: a.tipo, referenciaId: a.referencia_id, resumo: a.resumo, valor: Number(a.valor_centavos), solicitadoPor: a.solicitado_por_ia ? 'Agente OxyFinance' : 'Equipe', solicitadoEm: a.solicitado_em.slice(0, 16), status: a.status === 'executada' ? 'aprovada' : a.status, hash: a.hash, exigidos: a.exigidos, motivo: a.motivo ?? undefined,
      aprovadores: (a.approval_votes ?? []).map((v: any) => ({ usuario: v.user_id, em: v.em.slice(0, 16), decisao: v.decisao })) })),
    auditoria: (ok(aud, 'auditoria') as any[]).map((a): EventoAuditoria => ({ id: String(a.id), em: a.criado_em.slice(0, 16), usuario: a.ator === 'ia' ? 'Agente OxyFinance' : a.ator === 'sistema' ? 'Sistema' : 'Equipe', acao: a.acao, entidade: a.entidade, entidadeId: a.entidade_id ?? undefined, detalhe: a.dados ? JSON.stringify(a.dados).slice(0, 140) : undefined })),
    integracoes: await integracoes(saudeP),
    notasPendentes: (ok(notas, 'notas do OxyFiscal') as any[]).filter((n) => !comTitulo.has(n.id)).map((n) => ({
      id: n.id, companyId: n.company_id, numero: Number(n.numero), cliente: nomeCli.get(n.client_id) ?? '—', clienteId: n.client_id, valor: Number(n.valor_centavos), liquido: Number(liquido(n)),
      emitidaEm: (n.atualizado_em ?? '').slice(0, 10), competencia: String(n.competencia).slice(0, 7), retencoes: Number(n.valor_centavos) - Number(liquido(n)), ambiente: n.ambiente,
    })),
  };
}

/** Situação das integrações lida do /api/health (nenhum segredo trafega: só true/false). */
async function integracoes(saudeP: Promise<any>): Promise<Integracao[]> {
  const h = await saudeP;
  const mapa: Record<string, string> = { pluggy: 'PLUGGY_CLIENT_ID', asaas: 'ASAAS_API_KEY_SANDBOX', kobana: 'KOBANA_TOKEN_SANDBOX', whatsapp: 'WHATSAPP_TOKEN', resend: 'RESEND_API_KEY', openai: 'OPENAI_API_KEY' };
  return INTEGRACOES.map((i) => ({ ...i, ultimaChamada: undefined, ambiente: i.id === 'openai' ? 'producao' : (h?.ambiente ?? 'sandbox'),
    status: i.id === 'oxyfiscal' ? 'conectado' : h?.integracoes?.[mapa[i.id]] ? 'conectado' : 'aguardando_credenciais' }));
}

function vazio(empresas: Empresa[]): Estado {
  return { empresas, categorias: [], contrapartes: [], consentimentos: [], contas: [], movimentos: [], pagar: [], receber: [], cobrancas: [], reguas: [], envios: [], dda: [], cartoes: [], recorrentes: [], metas: [], aprovacoes: [], auditoria: [], integracoes: [], notasPendentes: [] };
}
