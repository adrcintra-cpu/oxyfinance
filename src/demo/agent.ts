/**
 * Agente demonstrativo (sem rede). Reproduz o comportamento do /api/ai/chat: a resposta é montada
 * só com resultados das "ferramentas" (motor financeiro sobre os dados da empresa), sempre citando a fonte.
 * No modo real, a OpenAI escolhe as ferramentas (api/_lib/agente.ts) e redige o texto.
 */
import { addDias, normalizar } from '../lib/engine';
import { brl, dataBr } from '../lib/format';
import type { useFinancas } from '../lib/derivados';
import type { useEmpresaData } from '../lib/store';
import type { Resumo } from '../lib/types';
import { HOJE } from './data';

type F = ReturnType<typeof useFinancas>;
type E = ReturnType<typeof useEmpresaData>;
export interface RespostaAgente { texto: string; fontes: string[]; acoes?: { rotulo: string; rota: string }[] }

export function responder(pergunta: string, f: F, e: E): RespostaAgente {
  const q = normalizar(pergunta);
  const valorNaPergunta = (() => { const m = pergunta.match(/(\d{1,3}(?:\.\d{3})*(?:,\d{2})?|\d+)\s*(mil|k)?/i); if (!m) return 0; let v = +m[1].replace(/\./g, '').replace(',', '.'); if (m[2]) v *= 1000; return Math.round(v * 100); })();

  if (/posso (pagar|gastar|comprar|contratar)|da para|cabe no caixa/.test(q) && valorNaPergunta) {
    const menor = f.p30.menorSaldo.valor - valorNaPergunta;
    const ok = menor > f.despesaMediaMensal * 0.5;
    return {
      texto: `${ok ? 'Sim, cabe.' : menor > 0 ? 'Cabe, mas aperta.' : 'Hoje não cabe.'} Com uma saída extra de ${brl(valorNaPergunta)}, o menor saldo previsto nos próximos 30 dias passa de ${brl(f.p30.menorSaldo.valor)} para ${brl(menor)} (em ${dataBr(f.p30.menorSaldo.data)}). ${ok ? 'Fica acima de meio mês de despesas, que é a folga que eu uso como referência.' : 'Sugiro esperar o recebimento de ' + (f.vencidos[0]?.clienteNome ?? 'algum recebível vencido') + ' ou parcelar.'} Qualquer pagamento passa pela sua aprovação.`,
      fontes: ['Projeção de 30 dias (cenário realista)', 'Despesa média dos últimos 3 meses'], acoes: [{ rotulo: 'Ver fluxo de caixa', rota: 'fluxo' }],
    };
  }
  if (/quem (me )?deve|devendo|inadimpl|atrasad|vencid|cobran/.test(q)) {
    const v = [...f.vencidos].sort((a, b) => b.valor - a.valor);
    if (!v.length) return { texto: 'Nenhum cliente em atraso agora.', fontes: ['Contas a receber'] };
    return {
      texto: `${v.length} título(s) vencido(s), somando ${brl(f.totalVencido)} (${f.inadimplenciaPct.toLocaleString('pt-BR')}% da carteira):\n` + v.map((r) => {
        const p = r.previsoes.filter((x) => !x.cumprida).at(-1);
        return `• ${r.clienteNome}: ${brl(r.valor)}, venceu ${dataBr(r.vencimento)}${p ? ` — prometeu pagar em ${dataBr(p.data)}` : ''}${r.previsoes.some((x) => x.cumprida === false) ? ' (já quebrou uma promessa)' : ''}`;
      }).join('\n') + '\n\nA régua continua cobrando automaticamente. Para quem passou de 30 dias, recomendo uma ligação antes da notificação formal (que já está esperando sua aprovação).',
      fontes: ['Contas a receber', 'Previsões registradas pela régua', 'Histórico de envios'], acoes: [{ rotulo: 'Abrir contas a receber', rota: 'receber' }],
    };
  }
  if (/cortar|economi|reduzir|gasto|despesa/.test(q)) {
    const ins = f.insights.filter((i) => i.severidade === 'oportunidade' || i.id.startsWith('reajuste'));
    const top = new Map<string, number>();
    e.movimentos.filter((m) => m.valor < 0 && m.data.slice(0, 7) === f.drePorMes.at(-2)?.mes).forEach((m) => top.set(m.categoriaId ?? '—', (top.get(m.categoriaId ?? '—') ?? 0) - m.valor));
    const lista = [...top.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${e.categorias.find((c) => c.id === k)?.nome ?? 'Sem categoria'} ${brl(v)}`);
    return {
      texto: `No mês passado, as maiores despesas foram: ${lista.join('; ')}.\n\nOnde dá para agir já:\n` + (ins.length ? ins.map((i) => `• ${i.titulo}. ${i.texto}`).join('\n') : '• Não encontrei desperdício evidente.') + '\n\nFolha e aluguel são estruturais; mexer neles é decisão estratégica, não ajuste de caixa.',
      fontes: ['Movimentações categorizadas', 'Cartões e assinaturas (uso e reajustes)'], acoes: [{ rotulo: 'Revisar assinaturas', rota: 'recorrentes' }],
    };
  }
  if (/impost|darf|das |tribut|provis/.test(q)) {
    const t = f.impostos.reduce((s, i) => s + i.valor, 0);
    return { texto: `Provisão estimada para ${f.mes.slice(5)}/${f.mes.slice(0, 4)}: ${brl(t)}.\n` + f.impostos.map((i) => `• ${i.tributo}: ${brl(i.valor)}, vence ${dataBr(i.vencimento)}`).join('\n') + '\n\nJá descontei as retenções sofridas nas notas. É estimativa gerencial; a guia oficial sai da contabilidade.', fontes: ['Notas autorizadas no OxyFiscal', 'Motor de provisão (Lucro Presumido)'], acoes: [{ rotulo: 'Ver impostos', rota: 'impostos' }] };
  }
  if (/lucro|resultado|margem|dre/.test(q)) {
    const d = f.drePorMes.at(-2);
    if (!d) return { texto: 'Ainda não tenho um mês completo para calcular.', fontes: [] };
    const L = (r: string) => d.linhas.find((x) => x.rotulo.startsWith(r))!;
    return { texto: `No mês passado: receita bruta ${brl(L('Receita bruta').valor)}, EBITDA ${brl(L('EBITDA').valor)} (${L('EBITDA').pctReceita}%) e resultado líquido ${brl(L('Resultado líquido').valor)} (${L('Resultado líquido').pctReceita}% de margem).`, fontes: ['DRE gerencial (regime de caixa)'], acoes: [{ rotulo: 'Abrir DRE', rota: 'dre' }] };
  }
  if (/aprova|pendente|pagar hoje|pagamento/.test(q)) {
    return { texto: f.pendAprov.length ? `Há ${f.pendAprov.length} pedido(s) esperando você:\n` + f.pendAprov.map((a) => `• ${a.resumo}: ${brl(a.valor)}${a.exigidos > 1 ? ' (dupla aprovação)' : ''}`).join('\n') : 'Nenhuma aprovação pendente.', fontes: ['Aprovações'], acoes: [{ rotulo: 'Ir para aprovações', rota: 'aprovacoes' }] };
  }
  // padrão: visão do caixa
  const fim = f.p90.pontos.at(-1)!;
  return {
    texto: `Hoje você tem ${brl(e.saldoTotal)} em conta (${f.runwayMeses.toLocaleString('pt-BR')} meses de despesas). Nos próximos 30 dias, a previsão é receber ${brl(f.p30.totalEntradas)} e pagar ${brl(f.p30.totalSaidas)}; o menor saldo será ${brl(f.p30.menorSaldo.valor)} em ${dataBr(f.p30.menorSaldo.data)}. Em 90 dias, o saldo realista fica em ${brl(fim.saldo)} (pessimista ${brl(fim.saldoPessimista)}).` +
      (f.insights[0] ? `\n\nPrioridade agora: ${f.insights[0].titulo}. ${f.insights[0].texto}` : ''),
    fontes: ['Saldos via Open Finance (Pluggy sandbox)', 'Projeções 30/60/90 dias'], acoes: [{ rotulo: 'Ver fluxo de caixa', rota: 'fluxo' }],
  };
}

export function gerarResumo(periodo: Resumo['periodo'], f: F, e: E): Resumo {
  const dias = periodo === 'diario' ? 1 : periodo === 'semanal' ? 7 : 30;
  const de = addDias(HOJE, -dias);
  const movs = e.movimentos.filter((m) => m.data > de);
  const ent = movs.filter((m) => m.valor > 0).reduce((s, m) => s + m.valor, 0);
  const sai = movs.filter((m) => m.valor < 0).reduce((s, m) => s - m.valor, 0);
  const prox = e.pagar.filter((p) => !['pago', 'cancelado'].includes(p.status) && p.vencimento <= addDias(HOJE, dias)).reduce((s, p) => s + p.valor, 0);
  const titulo = periodo === 'diario' ? `Resumo do dia · ${dataBr(HOJE)}` : periodo === 'semanal' ? `Resumo da semana · ${dataBr(de)} a ${dataBr(HOJE)}` : `Resumo do mês · ${dataBr(de)} a ${dataBr(HOJE)}`;
  return {
    periodo, geradoEm: `${HOJE}T07:00`, titulo,
    destaques: [
      `Saldo consolidado: ${brl(e.saldoTotal)}.`,
      `Entraram ${brl(ent)} e saíram ${brl(sai)} no período (${movs.length} lançamentos).`,
      `Próximos ${dias === 1 ? '1 dia' : `${dias} dias`}: ${brl(prox)} a pagar.`,
      `Menor saldo previsto em 30 dias: ${brl(f.p30.menorSaldo.valor)} (${dataBr(f.p30.menorSaldo.data)}).`,
      ...(periodo === 'mensal' && f.drePorMes.at(-2) ? [`Resultado do mês anterior: ${brl(f.drePorMes.at(-2)!.linhas.at(-1)!.valor)} (${f.drePorMes.at(-2)!.linhas.at(-1)!.pctReceita}% de margem).`] : []),
    ],
    alertas: f.insights.filter((i) => i.severidade === 'critico' || i.severidade === 'atencao').map((i) => i.titulo),
    recomendacoes: [
      ...(f.pendAprov.length ? [`Aprovar ou rejeitar ${f.pendAprov.length} pedido(s) pendente(s).`] : []),
      ...f.insights.filter((i) => i.severidade === 'oportunidade').map((i) => i.titulo),
      ...(f.naoCategorizados ? [`Categorizar ${f.naoCategorizados} lançamento(s).`] : []),
    ],
  };
}
