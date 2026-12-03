import { useMemo } from 'react';
import { HOJE } from '../demo/data';
import { calcularDRE, conciliar, gerarInsights, mesDe, projetarFluxo, provisionarImpostos } from './engine';
import { useApp, useEmpresaData } from './store';
import type { ProvisaoImposto } from './types';

/** Indicadores derivados (o "diretor financeiro virtual" lê daqui e o servidor repete o mesmo cálculo). */
export function useFinancas() {
  const { empresa } = useApp();
  const e = useEmpresaData();
  return useMemo(() => {
    const mes = mesDe(HOJE);
    const recMes = e.receber.filter((r) => r.competencia === mes);
    const faturamentoMes = recMes.reduce((s, r) => s + r.valor, 0);
    const impostos: ProvisaoImposto[] = provisionarImpostos({
      regime: empresa.regime, faturamentoMes, issMes: Math.round(faturamentoMes * 0.02), competencia: mes,
      retencoes: { pis: Math.round(faturamentoMes * 0.0065 * 0.4), cofins: Math.round(faturamentoMes * 0.03 * 0.4), csll: Math.round(faturamentoMes * 0.01 * 0.4), irrf: Math.round(faturamentoMes * 0.015 * 0.4) },
    }).map((p, i) => ({ ...p, id: `imp-${i}`, companyId: empresa.id }));
    const base = { saldoInicial: e.saldoTotal, hoje: HOJE, pagar: e.pagar, receber: e.receber, recorrentes: e.recorrentes, impostos };
    const p30 = projetarFluxo({ ...base, dias: 30 });
    const p60 = projetarFluxo({ ...base, dias: 60 });
    const p90 = projetarFluxo({ ...base, dias: 90 });

    // DRE por competência: últimos 3 meses (caixa) usando movimentos categorizados
    const meses = [...new Set(e.movimentos.map((m) => mesDe(m.data)))].sort().slice(-4);
    const drePorMes = meses.map((m) => ({ mes: m, linhas: calcularDRE(e.movimentos.filter((x) => mesDe(x.data) === m), e.categorias) }));
    const ultimosCompletos = drePorMes.slice(-4, -1);
    const despesaMediaMensal = ultimosCompletos.length ? Math.round(ultimosCompletos.reduce((s, d) => s + e.movimentos.filter((m) => mesDe(m.data) === d.mes && m.valor < 0).reduce((t, m) => t - m.valor, 0), 0) / ultimosCompletos.length) : 0;

    const docs = Object.fromEntries(e.contrapartes.map((c) => [c.id, c.documento ?? '']));
    const sugestoes = conciliar(e.movimentos, e.pagar, e.receber, docs);
    const naoCategorizados = e.movimentos.filter((m) => !m.categoriaId).length;
    const abertosRec = e.receber.filter((r) => r.status !== 'pago' && r.status !== 'cancelado');
    const vencidos = abertosRec.filter((r) => r.vencimento < HOJE);
    const aReceber30 = abertosRec.filter((r) => r.vencimento <= p30.pontos.at(-1)!.data).reduce((s, r) => s + r.valor - r.valorRecebido, 0);
    const aPagar30 = e.pagar.filter((p) => !['pago', 'cancelado'].includes(p.status) && p.vencimento <= p30.pontos.at(-1)!.data).reduce((s, p) => s + p.valor, 0);
    const totalVencido = vencidos.reduce((s, r) => s + r.valor - r.valorRecebido, 0);
    const carteira = abertosRec.reduce((s, r) => s + r.valor - r.valorRecebido, 0);
    const insights = gerarInsights({ hoje: HOJE, projecao30: p30, projecao90: p90, receber: e.receber, pagar: e.pagar, recorrentes: e.recorrentes, dda: e.dda, saldoTotal: e.saldoTotal, despesaMediaMensal, naoCategorizados, pendentesConciliacao: sugestoes.length });
    return {
      hoje: HOJE, mes, impostos, p30, p60, p90, drePorMes, despesaMediaMensal, sugestoes, naoCategorizados, vencidos, totalVencido, carteira, aReceber30, aPagar30, insights,
      inadimplenciaPct: carteira ? Math.round((totalVencido / carteira) * 1000) / 10 : 0,
      runwayMeses: despesaMediaMensal ? Math.round((e.saldoTotal / despesaMediaMensal) * 10) / 10 : 0,
      pendAprov: e.aprovacoes.filter((a) => a.status === 'pendente'),
    };
  }, [e, empresa]);
}
