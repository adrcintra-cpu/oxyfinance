/**
 * Assistente financeiro (OpenAI, function calling). Regras:
 * - Números só vêm das ferramentas (motor financeiro sobre os dados da empresa). A IA não inventa valores.
 * - A IA não executa nada: ações viram pedidos de aprovação (ferramenta propor_acao).
 * - Minimização (LGPD): a IA recebe agregados e nomes; nada de números de conta, chaves PIX ou documentos completos.
 */
import OpenAI from 'openai';
import { carregar } from './dados.js';
import { solicitar } from './aprovacao.js';
import type { Ctx } from './base.js';
import { calcularDRE, gerarInsights, mesDe, projetarFluxo } from '../../src/lib/engine.js';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const MODELO = process.env.OPENAI_MODEL ?? 'gpt-4.1';

const SISTEMA = `Você é o OxyFinance, diretor financeiro virtual de pequenas e médias empresas brasileiras.
Regras invioláveis:
1. Todo número vem de uma ferramenta. Se não houver ferramenta para o dado, diga que não sabe.
2. Valores das ferramentas estão em CENTAVOS; mostre em reais (R$ 1.234,56).
3. Você não paga, não cobra e não transfere. Para agir, use propor_acao: isso cria um pedido que uma pessoa aprova.
4. Investimentos: descreva opções e riscos, sem recomendação personalizada (você não é consultor CVM).
5. Responda em português do Brasil, frases curtas, com a recomendação primeiro e a fonte de cada número no fim.`;

const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  { type: 'function', function: { name: 'visao_caixa', description: 'Saldo atual e projeções de 30, 60 e 90 dias (realista, pessimista, otimista).', parameters: { type: 'object', properties: {} } } },
  { type: 'function', function: { name: 'simular_saida', description: 'Impacto de um pagamento extra no menor saldo dos próximos 30 dias.', parameters: { type: 'object', properties: { valorCentavos: { type: 'integer' }, data: { type: 'string' } }, required: ['valorCentavos'] } } },
  { type: 'function', function: { name: 'recebiveis', description: 'Títulos a receber em aberto e vencidos, com promessas de pagamento.', parameters: { type: 'object', properties: { somenteVencidos: { type: 'boolean' } } } } },
  { type: 'function', function: { name: 'dre', description: 'DRE gerencial por mês (regime de caixa).', parameters: { type: 'object', properties: { meses: { type: 'integer' } } } } },
  { type: 'function', function: { name: 'despesas_por_categoria', description: 'Despesas agrupadas por categoria em um mês AAAA-MM.', parameters: { type: 'object', properties: { mes: { type: 'string' } }, required: ['mes'] } } },
  { type: 'function', function: { name: 'alertas', description: 'Alertas e oportunidades calculados pelo motor (caixa negativo, inadimplência, assinaturas ociosas, reajustes).', parameters: { type: 'object', properties: {} } } },
  { type: 'function', function: { name: 'propor_acao', description: 'Cria um pedido de aprovação humana (pagamento de conta a pagar existente, envio de cobrança, emissão de cobrança).', parameters: { type: 'object', properties: { tipo: { type: 'string', enum: ['pagamento', 'cobranca', 'envio_cobranca'] }, referenciaId: { type: 'string' }, resumo: { type: 'string' }, valorCentavos: { type: 'integer' } }, required: ['tipo', 'referenciaId', 'resumo', 'valorCentavos'] } } },
];

export async function conversar(ctx: Ctx, companyId: string, mensagem: string, historico: { papel: 'user' | 'assistant'; conteudo: string }[]) {
  const d = await carregar(companyId);
  const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  const base = { saldoInicial: d.saldo, hoje, pagar: d.pagar, receber: d.receber, recorrentes: d.recorrentes, impostos: d.provisoes };
  const fontes = new Set<string>();
  const exec: Record<string, (a: any) => Promise<unknown> | unknown> = {
    visao_caixa: () => { fontes.add('Saldos Open Finance'); fontes.add('Projeções 30/60/90'); return { saldo: d.saldo, ...Object.fromEntries([30, 60, 90].map((n) => { const p = projetarFluxo({ ...base, dias: n }); return [`d${n}`, { final: p.pontos.at(-1), menor: p.menorSaldo, entradas: p.totalEntradas, saidas: p.totalSaidas }]; })) }; },
    simular_saida: (a) => { fontes.add('Projeção 30 dias'); const p = projetarFluxo({ ...base, dias: 30, pagar: [...d.pagar, { id: 'sim', companyId, descricao: 'simulação', fornecedorNome: '-', categoriaId: '', valor: a.valorCentavos, vencimento: a.data ?? hoje, competencia: hoje.slice(0, 7), status: 'aberto', origem: 'manual' }] }); return { menorSaldoDepois: p.menorSaldo }; },
    recebiveis: (a) => { fontes.add('Contas a receber'); return d.receber.filter((r) => r.status !== 'pago' && (!a.somenteVencidos || r.vencimento < hoje)).map((r) => ({ id: r.id, cliente: r.clienteNome, valor: r.valor - r.valorRecebido, vencimento: r.vencimento, previsoes: r.previsoes })); },
    dre: (a) => { fontes.add('DRE gerencial'); const meses = [...new Set(d.movimentos.map((m) => mesDe(m.data)))].sort().slice(-(a.meses ?? 3)); return meses.map((m) => ({ mes: m, linhas: calcularDRE(d.movimentos.filter((x) => mesDe(x.data) === m), d.categorias).filter((l) => l.tipo !== 'grupo') })); },
    despesas_por_categoria: (a) => { fontes.add('Movimentações categorizadas'); const t = new Map<string, number>(); d.movimentos.filter((m) => m.valor < 0 && mesDe(m.data) === a.mes).forEach((m) => { const n = d.categorias.find((c) => c.id === m.categoriaId)?.nome ?? 'Sem categoria'; t.set(n, (t.get(n) ?? 0) - m.valor); }); return Object.fromEntries(t); },
    alertas: () => { fontes.add('Motor de alertas'); return gerarInsights({ hoje, projecao30: projetarFluxo({ ...base, dias: 30 }), receber: d.receber, pagar: d.pagar, recorrentes: d.recorrentes, dda: [], saldoTotal: d.saldo, despesaMediaMensal: 0, naoCategorizados: d.movimentos.filter((m) => !m.categoriaId).length, pendentesConciliacao: 0 }); },
    propor_acao: async (a) => { fontes.add('Pedido de aprovação'); const id = await solicitar({ companyId, tipo: a.tipo, referenciaId: a.referenciaId, resumo: a.resumo, valor: a.valorCentavos, payload: { referenciaId: a.referenciaId, valor: a.valorCentavos }, ctx, ia: true }); return { aprovacaoId: id, aviso: 'Pedido criado. Nada foi executado.' }; },
  };
  const msgs: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [{ role: 'system', content: SISTEMA }, ...historico.slice(-10).map((h) => ({ role: h.papel, content: h.conteudo }) as const), { role: 'user', content: mensagem }];
  for (let i = 0; i < 6; i++) {
    const r = await openai.chat.completions.create({ model: MODELO, messages: msgs, tools, temperature: 0.2 });
    const m = r.choices[0].message;
    msgs.push(m);
    if (!m.tool_calls?.length) return { texto: m.content ?? '', fontes: [...fontes] };
    for (const c of m.tool_calls) {
      if (c.type !== 'function') continue;
      const out = await exec[c.function.name]?.(JSON.parse(c.function.arguments || '{}'));
      msgs.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(out ?? { erro: 'ferramenta desconhecida' }) });
    }
  }
  return { texto: 'Não consegui concluir a análise agora. Tente reformular a pergunta.', fontes: [...fontes] };
}

/** Categorização assistida: só para lançamentos que as regras/histórico não resolveram (confiança < 0,7). */
export async function categorizarComIA(itens: { id: string; descricao: string; valor: number }[], categorias: { id: string; nome: string; tipo: string }[]) {
  if (!itens.length) return [];
  const r = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL_MINI ?? 'gpt-4.1-mini', temperature: 0,
    response_format: { type: 'json_schema', json_schema: { name: 'categorias', strict: true, schema: { type: 'object', additionalProperties: false, required: ['itens'], properties: { itens: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'categoriaId', 'confianca'], properties: { id: { type: 'string' }, categoriaId: { type: ['string', 'null'] }, confianca: { type: 'number' } } } } } } } },
    messages: [{ role: 'system', content: 'Classifique lançamentos bancários de empresas brasileiras no plano de contas dado. Se não tiver certeza, use categoriaId null.' },
      { role: 'user', content: JSON.stringify({ categorias, lancamentos: itens.map((i) => ({ id: i.id, descricao: i.descricao, sinal: i.valor >= 0 ? 'entrada' : 'saida' })) }) }],
  });
  return (JSON.parse(r.choices[0].message.content ?? '{"itens":[]}').itens as { id: string; categoriaId: string | null; confianca: number }[]).filter((x) => x.categoriaId && categorias.some((c) => c.id === x.categoriaId));
}
