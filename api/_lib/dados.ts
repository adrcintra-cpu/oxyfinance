/**
 * Carrega os dados de uma empresa do banco e converte para os tipos do motor (src/lib/engine.ts),
 * para que servidor, interface e testes usem exatamente os mesmos cálculos.
 */
import { db, fiscal } from './base.js';
import type { Categoria, ContaPagar, ContaReceber, Movimento, Recorrente, ProvisaoImposto } from '../../src/lib/types.js';

export async function carregar(companyId: string) {
  const [contas, movs, pagar, receber, prev, rec, cats, impostos, clientes] = await Promise.all([
    db.from('bank_accounts').select('*').eq('company_id', companyId).eq('ativo', true),
    db.from('transactions').select('*').eq('company_id', companyId).gte('data', new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10)).order('data', { ascending: false }).limit(5000),
    db.from('payables').select('*').eq('company_id', companyId).neq('status', 'cancelado'),
    db.from('receivables').select('*').eq('company_id', companyId).neq('status', 'cancelado'),
    db.from('payment_forecasts').select('*').eq('company_id', companyId),
    db.from('recurring').select('*').eq('company_id', companyId),
    db.from('categories').select('*'),
    db.from('tax_provisions').select('*').eq('company_id', companyId),
    fiscal.from('clients').select('id, nome, documento, email, whatsapp').eq('company_id', companyId),
  ]);
  const nomeCli = new Map((clientes.data ?? []).map((c: any) => [c.id, c]));
  const categorias: Categoria[] = (cats.data ?? []).map((c: any) => ({ id: c.id, nome: c.nome, tipo: c.tipo, grupo: c.grupo, cor: c.cor ?? '#737985', palavras: c.palavras ?? [] }));
  const movimentos: Movimento[] = (movs.data ?? []).map((m: any) => ({ id: m.id, contaId: m.account_id, companyId, data: m.data, descricao: m.descricao, valor: m.valor_centavos, categoriaId: m.category_id ?? undefined, categoriaOrigem: m.categoria_origem ?? undefined, confianca: m.confianca ?? undefined, contraparteDoc: m.contraparte_documento ?? undefined, conciliadoCom: m.conciliado_id ? { tipo: m.conciliado_tipo, id: m.conciliado_id, metodo: m.conciliado_metodo, score: +m.conciliado_score } : undefined }));
  const contasPagar: ContaPagar[] = (pagar.data ?? []).map((p: any) => ({ id: p.id, companyId, descricao: p.descricao, fornecedorId: p.supplier_id ?? undefined, fornecedorNome: p.favorecido, categoriaId: p.category_id, valor: p.valor_centavos, vencimento: p.vencimento, competencia: p.competencia.slice(0, 7), status: p.status, origem: p.origem, codigoBarras: p.codigo_barras ?? undefined, recorrenteId: p.recurring_id ?? undefined }));
  const contasReceber: ContaReceber[] = (receber.data ?? []).map((r: any) => ({ id: r.id, companyId, clienteId: r.client_id, clienteNome: (nomeCli.get(r.client_id) as any)?.nome ?? '—', descricao: r.descricao, valor: r.valor_centavos, valorRecebido: r.recebido_centavos, vencimento: r.vencimento, competencia: r.competencia.slice(0, 7), categoriaId: r.category_id, status: r.status, origem: r.origem, previsoes: (prev.data ?? []).filter((p: any) => p.receivable_id === r.id).map((p: any) => ({ id: p.id, data: p.data, registradaEm: p.registrada_em, fonte: p.fonte, observacao: p.observacao, cumprida: p.cumprida ?? undefined })) }));
  const recorrentes: Recorrente[] = (rec.data ?? []).map((r: any) => ({ id: r.id, companyId, descricao: r.descricao, fornecedorNome: r.favorecido, categoriaId: r.category_id, valor: r.valor_centavos, frequencia: r.frequencia, proximo: r.proximo, meio: r.meio, tipo: r.tipo, ativa: r.ativa }));
  const provisoes: ProvisaoImposto[] = (impostos.data ?? []).map((i: any) => ({ id: i.id, companyId, tributo: i.tributo, competencia: i.competencia.slice(0, 7), base: i.base_centavos, aliquota: +i.aliquota, valor: i.valor_centavos, vencimento: i.vencimento, fonte: i.fonte, status: i.status }));
  const saldo = (contas.data ?? []).filter((c: any) => c.tipo !== 'cartao').reduce((s: number, c: any) => s + Number(c.saldo_centavos), 0);
  return { contas: contas.data ?? [], movimentos, pagar: contasPagar, receber: contasReceber, recorrentes, provisoes, categorias, saldo, clientes: nomeCli };
}
