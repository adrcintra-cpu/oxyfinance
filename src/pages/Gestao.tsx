import { useState } from 'react';
import { LuCreditCard, LuTrendingUp } from 'react-icons/lu';
import { Card, Kpi, PageHead, Seg, StatusTag } from '../components/ui';
import { BarLineChart, HBars, Progresso } from '../components/Charts';
import { HOJE } from '../demo/data';
import { useFinancas } from '../lib/derivados';
import { calcularDRE, detectarRecorrencias, mesDe } from '../lib/engine';
import { useApp, useEmpresaData } from '../lib/store';
import { brl, dataBr, mesCurto } from '../lib/format';

export function Recorrentes() {
  const { alternarRecorrente } = useApp();
  const e = useEmpresaData();
  const [aba, setAba] = useState<'assinatura' | 'despesa_fixa'>('assinatura');
  const ativas = e.recorrentes.filter((r) => r.ativa);
  const mensal = (v: number, f: string) => f === 'anual' ? v / 12 : f === 'trimestral' ? v / 3 : f === 'semanal' ? v * 4.33 : v;
  const totalAss = ativas.filter((r) => r.tipo === 'assinatura').reduce((s, r) => s + mensal(r.valor, r.frequencia), 0);
  const totalFixo = ativas.filter((r) => r.tipo === 'despesa_fixa').reduce((s, r) => s + mensal(r.valor, r.frequencia), 0);
  const detectadas = detectarRecorrencias(e.movimentos).filter((d) => !e.recorrentes.some((r) => d.descricao.toLowerCase().includes(r.fornecedorNome.toLowerCase().split(' ')[0])));
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Cartões e assinaturas" sub={`Assinaturas custam ${brl(Math.round(totalAss))}/mês e despesas fixas ${brl(Math.round(totalFixo))}/mês. O agente avisa reajustes e assinaturas pouco usadas.`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {e.cartoes.map((c) => (
          <Card key={c.id} className="p-5 flex flex-col gap-3">
            <div className="flex items-center gap-3"><span className="w-10 h-10 rounded-[12px] grid place-items-center text-white" style={{ background: c.cor }}><LuCreditCard /></span>
              <div className="flex-1"><p className="m-0 font-semibold">{c.apelido}</p><p className="m-0 text-xs text-muted">{c.bandeira} •••• {c.final} · fecha dia {c.fechamentoDia}, vence dia {c.vencimentoDia}</p></div></div>
            <div className="oxy-kpi-value !text-[34px]">{brl(c.faturaAtual)}</div>
            <Progresso pct={(c.faturaAtual / c.limite) * 100} cor={c.cor} />
            <p className="m-0 text-[13px] text-muted">{Math.round((c.faturaAtual / c.limite) * 100)}% do limite de {brl(c.limite)}</p>
          </Card>))}
      </div>
      <Seg value={aba} onChange={setAba} options={[{ v: 'assinatura', l: 'Assinaturas' }, { v: 'despesa_fixa', l: 'Despesas fixas' }]} />
      <Card className="overflow-x-auto">
        <table className="tbl"><thead><tr><th>Descrição</th><th>Frequência</th><th>Próxima</th><th>Meio</th><th>Uso (30 dias)</th><th className="text-right">Valor</th><th>Ativa</th></tr></thead>
          <tbody>{e.recorrentes.filter((r) => r.tipo === aba).map((r) => (
            <tr key={r.id} className={r.ativa ? '' : 'opacity-50'}>
              <td><div className="font-semibold">{r.descricao}</div><div className="text-[13px] text-muted">{r.fornecedorNome}{r.reajusteDetectado ? <span className="text-warning-ink"> · reajuste de {r.reajusteDetectado}%</span> : ''}</div></td>
              <td className="capitalize">{r.frequencia}</td><td className="num">{dataBr(r.proximo)}</td>
              <td className="text-[13px]">{r.meio === 'cartao' ? `Cartão •••• ${e.cartoes.find((c) => c.id === r.cartaoId)?.final ?? ''}` : r.meio}</td>
              <td>{r.usoUltimos30d ? <span className={`tag ${r.usoUltimos30d === 'baixo' ? 'tag-warning' : r.usoUltimos30d === 'alto' ? 'tag-success' : 'tag-neutral'}`}>{r.usoUltimos30d === 'sem_dados' ? 'sem dados' : r.usoUltimos30d}</span> : '—'}</td>
              <td className="text-right num font-semibold">{brl(r.valor)}</td>
              <td><input type="checkbox" checked={r.ativa} onChange={() => alternarRecorrente(r.id)} aria-label="Ativa" /></td>
            </tr>))}</tbody></table>
      </Card>
      {detectadas.length > 0 && (
        <Card className="p-5">
          <h2 className="card-title mb-2">Detectadas no extrato e ainda não cadastradas</h2>
          <ul className="m-0 pl-5 text-sm text-ink-2">{detectadas.map((d) => <li key={d.chave}>{d.descricao} · média {brl(d.valorMedio)} · {d.ocorrencias} cobranças{d.reajuste ? ` · último reajuste ${d.reajuste}%` : ''}</li>)}</ul>
        </Card>)}
    </div>
  );
}

export function Dre() {
  const e = useEmpresaData();
  const f = useFinancas();
  const [base, setBase] = useState<'caixa' | 'competencia'>('caixa');
  const meses = f.drePorMes;
  const competencia = meses.map((m) => ({ mes: m.mes, linhas: calcularDRE([
    ...e.receber.filter((r) => r.competencia === m.mes).map((r) => ({ valor: r.valor, categoriaId: r.categoriaId })),
    ...e.pagar.filter((p) => p.competencia === m.mes).map((p) => ({ valor: -p.valor, categoriaId: p.categoriaId })),
  ], e.categorias) }));
  const usar = base === 'caixa' ? meses : competencia;
  const rotMes = (m: string) => `${mesCurto(+m.slice(5, 7) - 1)}/${m.slice(2, 4)}`;
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="DRE gerencial" sub="Resultado mês a mês pelo plano de contas. Gerencial: não substitui a DRE contábil do seu contador."
        actions={<Seg value={base} onChange={setBase} options={[{ v: 'caixa', l: 'Regime de caixa' }, { v: 'competencia', l: 'Competência' }]} />} />
      <Card className="p-5 sm:p-6">
        <BarLineChart barLabel="Receita bruta" lineLabel="Resultado líquido" data={usar.map((m) => ({ rotulo: rotMes(m.mes), barras: Math.max(0, m.linhas[0].valor), linha: Math.max(0, m.linhas.at(-1)!.valor) }))} />
      </Card>
      <Card className="overflow-x-auto">
        <table className="tbl"><thead><tr><th>Conta</th>{usar.map((m) => <th key={m.mes} className="text-right">{rotMes(m.mes)}{m.mes === mesDe(HOJE) && ' (parcial)'}</th>)}</tr></thead>
          <tbody>{usar[0]?.linhas.map((l, i) => (
            <tr key={l.rotulo} className={l.tipo !== 'grupo' ? 'bg-[rgb(15_21_64/.025)]' : ''}>
              <td className={l.tipo === 'grupo' ? 'pl-8 text-ink-2' : 'font-bold'}>{l.rotulo}</td>
              {usar.map((m) => { const v = m.linhas[i]; return <td key={m.mes} className={`text-right num ${l.tipo !== 'grupo' ? 'font-bold' : ''} ${v.valor < 0 ? 'text-error-ink' : ''}`}>{brl(v.valor)}<div className="text-[11px] text-muted font-normal">{v.pctReceita}%</div></td>; })}
            </tr>))}</tbody></table>
      </Card>
    </div>
  );
}

export function Metas() {
  const e = useEmpresaData();
  const f = useFinancas();
  const mesAnt = f.drePorMes.at(-2);
  const receitaMes = e.receber.filter((r) => r.competencia === f.mes).reduce((s, r) => s + r.valor, 0);
  const valor = (m: (typeof e.metas)[0]): [number, string, boolean] => {
    switch (m.indicador) {
      case 'receita': return [receitaMes / m.alvo * 100, `${brl(receitaMes)} de ${brl(m.alvo)}`, receitaMes >= m.alvo];
      case 'margem': { const mg = mesAnt ? mesAnt.linhas.at(-1)!.pctReceita : 0; return [mg / (m.alvo / 100) * 100, `${mg}% (alvo ${m.alvo / 100}%) · mês anterior`, mg >= m.alvo / 100]; }
      case 'despesa_categoria': { const g = e.movimentos.filter((x) => x.categoriaId === m.categoriaId && mesDe(x.data) === mesAnt?.mes).reduce((s, x) => s - x.valor, 0); return [g / m.alvo * 100, `${brl(g)} de teto ${brl(m.alvo)} · mês anterior`, g <= m.alvo]; }
      case 'caixa_minimo': return [f.p30.menorSaldo.valor / m.alvo * 100, `menor saldo previsto ${brl(f.p30.menorSaldo.valor)} (mínimo ${brl(m.alvo)})`, f.p30.menorSaldo.valor >= m.alvo];
      case 'inadimplencia': return [f.inadimplenciaPct / (m.alvo / 100) * 100, `${f.inadimplenciaPct.toLocaleString('pt-BR')}% (máximo ${m.alvo / 100}%)`, f.inadimplenciaPct <= m.alvo / 100];
    }
  };
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Metas" sub="Acompanhamento automático com os dados de caixa, DRE e recebíveis." />
      <div className="grid gap-4 md:grid-cols-2">
        {e.metas.map((m) => { const [pct, txt, ok] = valor(m); return (
          <Card key={m.id} className="p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between"><h2 className="card-title flex items-center gap-2"><LuTrendingUp className="text-oxy-blue" />{m.nome}</h2><span className={`tag ${ok ? 'tag-success' : 'tag-warning'}`}>{ok ? 'No alvo' : 'Atenção'}</span></div>
            <Progresso pct={pct} cor={ok ? '#10b981' : '#f59e0b'} />
            <p className="m-0 text-sm text-ink-2">{txt}</p>
          </Card>); })}
        {!e.metas.length && <p className="text-muted">Nenhuma meta cadastrada para esta empresa.</p>}
      </div>
    </div>
  );
}

export function Impostos() {
  const { empresa } = useApp();
  const f = useFinancas();
  const total = f.impostos.reduce((s, i) => s + i.valor, 0);
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Provisão de impostos" sub={`Estimativa de ${brl(total)} para a competência ${f.mes.slice(5)}/${f.mes.slice(0, 4)}, já descontadas as retenções sofridas. Valores oficiais vêm das notas do OxyFiscal e da contabilidade.`} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi label="Total provisionado" cor="#f59e0b" value={brl(total, { compact: true })} foot={empresa.regime === 'presumido' ? 'Lucro Presumido' : empresa.regime === 'simples' ? 'Simples Nacional' : empresa.regime} origem="OxyFinance" />
        <Kpi label="Próximo vencimento" cor="#7c3aed" value={dataBr([...f.impostos].sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0]?.vencimento)} foot={[...f.impostos].sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0]?.tributo} />
        <Kpi label="Peso no faturamento" cor="#2563eb" value={`${f.impostos[0]?.base ? Math.round((total / f.impostos[0].base) * 1000) / 10 : 0}%`} foot="carga efetiva estimada" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-x-auto">
          <table className="tbl"><thead><tr><th>Tributo</th><th className="text-right">Base</th><th className="text-right">Alíquota</th><th>Vencimento</th><th>Fonte</th><th className="text-right">Valor</th></tr></thead>
            <tbody>{f.impostos.map((i) => <tr key={i.id}><td className="font-semibold">{i.tributo}</td><td className="text-right num">{brl(i.base)}</td><td className="text-right num">{i.aliquota.toLocaleString('pt-BR')}%</td><td className="num">{dataBr(i.vencimento)}</td><td><StatusTag s={i.fonte === 'oxyfiscal' ? 'conectado' : 'pendente'} /></td><td className="text-right num font-semibold">{brl(i.valor)}</td></tr>)}</tbody></table>
        </Card>
        <Card className="p-5 sm:p-6"><h2 className="card-title mb-4">Composição</h2><HBars rows={f.impostos.map((i, k) => ({ rotulo: i.tributo, valor: i.valor, cor: ['#2563eb', '#7c3aed', '#22d3ee', '#10b981', '#f59e0b'][k % 5] }))} /></Card>
      </div>
      <p className="m-0 text-[13px] text-muted">As provisões entram como saídas no fluxo de caixa. Retenção sofrida é antecipação de imposto, não custo extra (mesma regra do OxyFiscal).</p>
    </div>
  );
}
