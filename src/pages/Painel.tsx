import { LuArrowRight, LuSparkles, LuTriangleAlert, LuLightbulb, LuInfo, LuOctagonAlert, LuShieldCheck } from 'react-icons/lu';
import { Card, Kpi, NextStep, PageHead } from '../components/ui';
import { FluxoChart, HBars } from '../components/Charts';
import type { Rota } from '../components/Shell';
import { useFinancas } from '../lib/derivados';
import { useApp, useEmpresaData } from '../lib/store';
import { brl, dataBr } from '../lib/format';

const ICON = { critico: <LuOctagonAlert className="text-oxy-error" />, atencao: <LuTriangleAlert className="text-oxy-warning" />, oportunidade: <LuLightbulb className="text-oxy-success" />, info: <LuInfo className="text-oxy-blue" /> };

export function Painel({ ir }: { ir: (r: Rota) => void }) {
  const { empresa } = useApp();
  const e = useEmpresaData();
  const f = useFinancas();
  const saldos = e.contas.filter((c) => c.tipo !== 'cartao');
  const despesasCat = (() => {
    const m = new Map<string, number>();
    e.movimentos.filter((x) => x.valor < 0 && x.data.slice(0, 7) === f.drePorMes.at(-2)?.mes).forEach((x) => m.set(x.categoriaId ?? '—', (m.get(x.categoriaId ?? '—') ?? 0) - x.valor));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => ({ rotulo: e.categorias.find((c) => c.id === k)?.nome ?? 'Sem categoria', valor: v, cor: e.categorias.find((c) => c.id === k)?.cor }));
  })();
  const dreMes = f.drePorMes.at(-2);
  const resultado = dreMes?.linhas.at(-1);
  const primeiro = empresa.fantasia;

  return (
    <div className="flex flex-col gap-5">
      <PageHead eyebrow={`OxyFinance · ${primeiro}`} title="Seu financeiro hoje"
        sub={<>Saldo de <b className="text-ink">{brl(e.saldoTotal)}</b> em {saldos.length} conta(s). Nos próximos 30 dias entram {brl(f.aReceber30)} e saem {brl(f.aPagar30)}.</>}
        actions={<><button className="btn glass-btn" onClick={() => ir('fluxo')}>Ver projeções</button><button className="btn btn-primary glass-tint" onClick={() => ir('assistente')}><LuSparkles />Perguntar ao assistente</button></>} />

      {f.pendAprov.length > 0 && (
        <NextStep tom="warning" titulo={`${f.pendAprov.length} movimentação(ões) aguardam sua aprovação`} texto={`Somam ${brl(f.pendAprov.reduce((s, a) => s + a.valor, 0))}. Nada é pago ou cobrado sem aprovação humana.`}
          acao={<button className="btn btn-primary glass-tint" onClick={() => ir('aprovacoes')}><LuShieldCheck />Revisar aprovações</button>} />
      )}

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Saldo em contas" cor="#2563eb" value={brl(e.saldoTotal, { compact: true })} foot={f.despesaMediaMensal ? `${f.runwayMeses.toLocaleString('pt-BR')} meses de despesas` : `${saldos.length} ${saldos.length === 1 ? 'conta conectada' : 'contas conectadas'}`} origem="Open Finance" onClick={() => ir('contas')} />
        <Kpi label="A receber em 30 dias" cor="#10b981" value={brl(f.aReceber30, { compact: true })} zero={!f.aReceber30} foot={`${f.vencidos.length} vencido(s) · ${brl(f.totalVencido, { compact: true })}`} origem="Receber" onClick={() => ir('receber')} />
        <Kpi label="A pagar em 30 dias" cor="#7c3aed" value={brl(f.aPagar30, { compact: true })} zero={!f.aPagar30} foot={`${e.pagar.filter((p) => p.status === 'aguardando_aprovacao').length} aguardando aprovação`} origem="Pagar" onClick={() => ir('pagar')} />
        <Kpi label="Menor saldo previsto" cor={f.p30.menorSaldo.valor < 0 ? '#ef4444' : '#22d3ee'} value={brl(f.p30.menorSaldo.valor, { compact: true })} foot={`em ${dataBr(f.p30.menorSaldo.data)}`} origem="Projeção 30 dias" onClick={() => ir('fluxo')} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr] items-start">
        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-4"><h2 className="card-title">Saldo projetado · 30 dias</h2><button className="btn btn-sm glass-btn" onClick={() => ir('fluxo')}>60 e 90 dias <LuArrowRight /></button></div>
          <FluxoChart pontos={f.p30.pontos} />
        </Card>
        <Card className="p-5 sm:p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2"><LuSparkles className="text-oxy-violet" /><h2 className="card-title">Diretor financeiro virtual</h2></div>
          <p className="m-0 text-sm text-muted">O que merece sua atenção agora, calculado com os dados reais da empresa.</p>
          <ul className="m-0 p-0 list-none flex flex-col gap-2">
            {f.insights.slice(0, 5).map((i) => (
              <li key={i.id} className="glass-chip rounded-[16px] p-3 flex gap-3">
                <span className="mt-0.5 [&>svg]:w-[18px] [&>svg]:h-[18px]">{ICON[i.severidade]}</span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-sm font-semibold">{i.titulo}</p>
                  <p className="m-0 text-[13px] text-ink-2 mt-0.5">{i.texto}</p>
                  {i.acao && <button className="mt-1 text-[13px] font-semibold text-primary bg-transparent border-0 p-0" onClick={() => ir(i.acao!.rota as Rota)}>{i.acao.rotulo} →</button>}
                </div>
              </li>
            ))}
            {!f.insights.length && <li className="text-sm text-muted">Tudo em ordem por aqui.</li>}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-5 sm:p-6">
          <h2 className="card-title mb-4">Saldos por conta</h2>
          <HBars rows={saldos.map((c) => ({ rotulo: c.apelido, valor: c.saldo, cor: c.cor }))} />
        </Card>
        <Card className="p-5 sm:p-6">
          <h2 className="card-title mb-4">Maiores despesas · mês anterior</h2>
          <HBars rows={despesasCat} />
        </Card>
        <Card className="p-5 sm:p-6">
          <h2 className="card-title mb-1">Resultado do mês anterior</h2>
          <p className="m-0 text-sm text-muted mb-3">DRE gerencial (regime de caixa)</p>
          {dreMes && (
            <ul className="m-0 p-0 list-none flex flex-col">
              {dreMes.linhas.filter((l) => l.tipo !== 'grupo').map((l) => (
                <li key={l.rotulo} className="flex justify-between py-2 border-t border-[rgb(15_21_64/.05)] first:border-0 text-sm">
                  <span className={l.tipo === 'resultado' ? 'font-bold' : 'text-ink-2'}>{l.rotulo}</span>
                  <span className={`num ${l.tipo === 'resultado' ? 'font-bold' : ''} ${l.valor < 0 ? 'text-error-ink' : ''}`}>{brl(l.valor)} <span className="text-muted font-normal text-xs">{l.pctReceita}%</span></span>
                </li>
              ))}
            </ul>
          )}
          {resultado && <button className="btn btn-sm glass-btn mt-3" onClick={() => ir('dre')}>Abrir DRE completa <LuArrowRight /></button>}
        </Card>
      </div>
    </div>
  );
}
