import { useMemo, useState } from 'react';
import { LuPlus, LuRefreshCw, LuShieldCheck, LuSparkles, LuGitMerge, LuCheck, LuLock, LuCreditCard, LuLandmark } from 'react-icons/lu';
import { Card, Empty, Field, Kpi, Modal, PageHead, Seg, StatusTag, Valor } from '../components/ui';
import { FluxoChart } from '../components/Charts';
import type { Rota } from '../components/Shell';
import { useFinancas } from '../lib/derivados';
import { useApp, useEmpresaData } from '../lib/store';
import { brl, dataBr, dataHoraBr } from '../lib/format';
import { diffDias } from '../lib/engine';
import type { ConsentimentoBancario } from '../lib/types';

const ESCOPOS: { v: ConsentimentoBancario['escopos'][0]; l: string; d: string }[] = [
  { v: 'ACCOUNTS', l: 'Contas e saldos', d: 'Saldo e dados cadastrais das contas' },
  { v: 'TRANSACTIONS', l: 'Transações', d: 'Extrato dos últimos 12 meses e novos lançamentos' },
  { v: 'CREDIT_CARDS', l: 'Cartões de crédito', d: 'Faturas, limites e lançamentos' },
  { v: 'INVESTMENTS', l: 'Investimentos', d: 'Posição de aplicações (opcional)' },
];

const BANCOS = ['Nubank', 'Itaú', 'Itaú Empresas', 'Bradesco', 'Bradesco Empresas', 'Banco do Brasil', 'Caixa', 'Santander', 'Inter', 'Inter Empresas', 'C6 Bank', 'BTG Pactual', 'BTG Empresas', 'XP', 'Rico', 'Clear', 'Sicoob', 'Sicredi', 'Banrisul', 'BRB', 'Banco do Nordeste', 'Safra', 'Original', 'PagBank', 'Mercado Pago', 'PicPay', 'Neon', 'Next', 'Will Bank', 'Banco Pan', 'BV', 'Cora', 'Stone', 'Asaas', 'Ailos', 'Unicred', 'Cresol', 'Agibank', 'Daycoval', 'Sofisa Direto', 'Banco ABC', 'Modal', 'Genial', 'Nomad', 'Wise', 'Avenue', 'Banco Toyota', 'Banco Mercedes-Benz', 'Itaú Personnalité', 'Santander Select', 'Bradesco Prime'].sort((a, b) => a.localeCompare(b, 'pt-BR'));

export function Contas() {
  const { conectarBanco, revogarConsentimento, sincronizar, empresa } = useApp();
  const e = useEmpresaData();
  const [modal, setModal] = useState(false);
  const [inst, setInst] = useState('');
  const [tipo, setTipo] = useState<'pj' | 'pf'>(empresa.tipo);
  const [esc, setEsc] = useState<ConsentimentoBancario['escopos']>(['ACCOUNTS', 'TRANSACTIONS']);
  const [aceite, setAceite] = useState(false);
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Contas e bancos" sub={`${e.contas.filter((c) => c.tipo !== 'cartao').length} conta(s) e ${e.contas.filter((c) => c.tipo === 'cartao').length} cartão(ões) de ${empresa.fantasia} por Open Finance. Saldo em contas: ${brl(e.saldoTotal)}.`}
        actions={<button className="btn btn-primary glass-tint" onClick={() => { setAceite(false); setModal(true); }}><LuPlus />Conectar banco</button>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[...e.contas].sort((a, b) => Number(a.tipo === 'cartao') - Number(b.tipo === 'cartao') || a.apelido.localeCompare(b.apelido)).map((c) => {
          const cartao = c.tipo === 'cartao';
          const cons = e.consentimentos.find((x) => x.id === c.consentimentoId);
          const teste = /pluggy bank|sandbox/i.test(`${c.banco} ${cons?.instituicao ?? ''}`);
          const ident = [c.codigoBanco, c.agencia && `ag ${c.agencia}`, c.numero, c.titularTipo.toUpperCase()].filter(Boolean).join(' · ');
          return (
            <Card key={c.id} className="p-5 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-[12px] grid place-items-center text-white flex-none" style={{ background: cartao ? '#7c3aed' : '#2563eb' }}>{cartao ? <LuCreditCard /> : <LuLandmark />}</span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 font-semibold truncate">{c.apelido}</p>
                  <p className="m-0 text-xs text-muted flex items-center gap-1.5">{cartao ? 'Cartão de crédito' : 'Conta'}{ident && ` · ${ident}`}{teste && <span className="tag plain tag-violet !h-5 ml-1">Teste</span>}</p>
                </div>
              </div>
              <div>
                <p className="m-0 text-[13px] text-muted">{cartao ? 'Fatura em aberto' : 'Saldo disponível'}</p>
                <div className={`oxy-kpi-value !text-[34px] ${cartao ? '!text-oxy-violet' : c.saldo < 0 ? '!text-error-ink' : ''}`}>{brl(cartao ? Math.abs(c.saldo) : c.saldo)}</div>
              </div>
              <div className="flex items-center justify-between text-[13px] text-muted">
                <span>{c.ultimaSincronizacao ? `Sincronizado ${dataHoraBr(c.ultimaSincronizacao)}` : 'Conta manual'}</span>
                {c.consentimentoId && <button className="btn btn-sm glass-btn" onClick={() => sincronizar(c.id)}><LuRefreshCw />Sincronizar</button>}
              </div>
            </Card>
          );
        })}
      </div>
      {e.contas.some((c) => c.tipo === 'cartao') && <p className="m-0 -mt-2 text-[13px] text-muted">Faturas de cartão não entram no saldo total; elas aparecem como saída no fluxo de caixa no dia do vencimento.</p>}
      <Card className="p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-1"><LuShieldCheck className="text-oxy-violet" /><h2 className="card-title">Consentimentos Open Finance</h2></div>
        <p className="m-0 text-sm text-muted mb-4">Cada consentimento é seu, tem prazo e pode ser revogado a qualquer momento. O OxyFinance só lê; nunca inicia pagamentos pelo Open Finance.</p>
        <div className="overflow-x-auto">
          <table className="tbl"><thead><tr><th>Instituição</th><th>Titular</th><th>Permissões</th><th>Validade</th><th>Status</th><th /></tr></thead>
            <tbody>{e.consentimentos.map((c) => (
              <tr key={c.id}>
                <td className="font-semibold">{c.instituicao}</td><td>{c.titularDocumento} · {c.titularTipo.toUpperCase()}</td>
                <td className="text-[13px] text-ink-2">{c.escopos.map((s) => ESCOPOS.find((x) => x.v === s)?.l).join(', ')}</td>
                <td className="num">{dataBr(c.expiraEm)} <span className="text-muted text-xs">({diffDias(c.expiraEm, new Date().toISOString().slice(0, 10))} dias)</span></td>
                <td><StatusTag s={c.status} /></td>
                <td className="text-right">{c.status !== 'revogado' && <button className="btn btn-sm glass-btn btn-danger" onClick={() => revogarConsentimento(c.id)}>Revogar</button>}</td>
              </tr>))}
            </tbody></table>
        </div>
      </Card>
      <Modal open={modal} onClose={() => setModal(false)} title="Conectar banco por Open Finance"
        footer={<><button className="btn glass-btn" onClick={() => setModal(false)}>Cancelar</button><button className="btn btn-primary glass-tint" disabled={!aceite || !esc.length || !inst.trim()} onClick={() => { conectarBanco(inst, tipo, esc); setModal(false); }}><LuLock />Continuar no banco</button></>}>
        <div className="flex flex-col gap-4">
          <p className="m-0 text-sm text-ink-2">Você será levado ao ambiente do seu banco (Pluggy Connect) para autorizar. O OxyFinance nunca vê sua senha.</p>
          <Field label="Instituição" hint="Digite para buscar. Na próxima tela, a Pluggy mostra todas as instituições disponíveis no Open Finance.">
            <input className="input" list="oxy-bancos" value={inst} onChange={(x) => setInst(x.target.value)} placeholder="Ex.: Nubank" autoComplete="off" />
            <datalist id="oxy-bancos">{BANCOS.map((b) => <option key={b} value={b} />)}</datalist>
          </Field>
          <Field label="Titular da conta"><Seg value={tipo} onChange={setTipo} options={[{ v: 'pj', l: 'Pessoa jurídica' }, { v: 'pf', l: 'Pessoa física' }]} /></Field>
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-ink-2">Dados que você compartilha <span className="font-normal text-muted">· finalidade: gestão financeira</span></span>
            {ESCOPOS.map((s) => (
              <label key={s.v} className="glass-chip rounded-[14px] flex gap-3 items-start text-sm px-3 py-2.5 cursor-pointer"><input type="checkbox" checked={esc.includes(s.v)} onChange={(x) => setEsc(x.target.checked ? [...esc, s.v] : esc.filter((y) => y !== s.v))} className="mt-0.5 accent-[#4700ff] w-4 h-4 flex-none" /><span className="flex-1"><b>{s.l}</b><span className="block text-muted text-[13px]">{s.d}</span></span></label>
            ))}
          </div>
          <label className="flex gap-3 items-start text-[13px] text-ink-2 rounded-[14px] px-3 py-2.5 cursor-pointer" style={{ background: 'rgb(71 0 255 / .05)' }}><input type="checkbox" checked={aceite} onChange={(x) => setAceite(x.target.checked)} className="mt-0.5 accent-[#4700ff] w-4 h-4 flex-none" />
            <span>Autorizo o compartilhamento por 12 meses, nos termos da LGPD (art. 7º, I e V) e da Resolução Conjunta nº 1/2020. Posso revogar quando quiser nesta tela ou no meu banco.</span></label>
        </div>
      </Modal>
    </div>
  );
}

export function Extrato() {
  const { categorizar, autoCategorizar } = useApp();
  const e = useEmpresaData();
  const [filtro, setFiltro] = useState<'todos' | 'sem' | 'ia'>('todos');
  const [conta, setConta] = useState('todas');
  const lista = e.movimentos.filter((m) => (conta === 'todas' || m.contaId === conta) && (filtro === 'todos' || (filtro === 'sem' ? !m.categoriaId : m.categoriaOrigem && m.categoriaOrigem !== 'manual'))).slice(0, 120);
  const sem = e.movimentos.filter((m) => !m.categoriaId).length;
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Movimentações" sub={`Extratos importados automaticamente das contas conectadas. ${sem ? `${sem} sem categoria.` : 'Tudo categorizado.'}`}
        actions={<button className="btn btn-primary glass-tint" onClick={autoCategorizar}><LuSparkles />Categorizar com IA</button>} />
      <div className="flex flex-wrap gap-3 items-center">
        <Seg value={filtro} onChange={setFiltro} options={[{ v: 'todos', l: 'Todos' }, { v: 'sem', l: `Sem categoria (${sem})` }, { v: 'ia', l: 'Categorizados pela IA' }]} />
        <select className="select !w-auto !h-10" value={conta} onChange={(x) => setConta(x.target.value)}><option value="todas">Todas as contas</option>{e.contas.map((c) => <option key={c.id} value={c.id}>{c.apelido}</option>)}</select>
      </div>
      <Card className="overflow-x-auto">
        {!lista.length ? <div className="p-6"><Empty icon={<LuCheck />} title="Nada por aqui" text="Nenhuma movimentação com este filtro." /></div> : (
          <table className="tbl"><thead><tr><th>Data</th><th>Descrição</th><th>Conta</th><th>Categoria</th><th className="text-right">Valor</th></tr></thead>
            <tbody>{lista.map((m) => (
              <tr key={m.id}>
                <td className="num whitespace-nowrap">{dataBr(m.data)}</td>
                <td><div className="font-medium">{m.descricao}</div>{m.conciliadoCom && <span className="text-xs text-success-ink">✓ conciliado ({m.conciliadoCom.metodo})</span>}</td>
                <td className="text-[13px] text-muted whitespace-nowrap">{e.contas.find((c) => c.id === m.contaId)?.apelido}</td>
                <td className="min-w-[220px]">
                  <select className="select !h-9 !text-[13px]" value={m.categoriaId ?? ''} onChange={(x) => categorizar(m.id, x.target.value)} aria-label="Categoria">
                    <option value="">— escolher —</option>{e.categorias.filter((c) => c.tipo === 'neutra' || (m.valor >= 0 ? c.tipo === 'receita' : c.tipo === 'despesa')).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                  {m.categoriaOrigem && m.categoriaOrigem !== 'manual' && <span className={`text-[11px] ${(m.confianca ?? 0) < 0.8 ? 'text-warning-ink' : 'text-muted'}`}>{m.categoriaOrigem === 'historico' ? 'pelo seu histórico' : m.categoriaOrigem === 'ia' ? 'IA' : 'regra'} · {Math.round((m.confianca ?? 0) * 100)}%</span>}
                </td>
                <td className="text-right whitespace-nowrap"><Valor c={m.valor} forte /></td>
              </tr>))}
            </tbody></table>)}
      </Card>
    </div>
  );
}

export function Conciliacao() {
  const { conciliarPar, conciliarAutomatico } = useApp();
  const e = useEmpresaData();
  const f = useFinancas();
  const pend = e.movimentos.filter((m) => !m.conciliadoCom).length;
  const feitos = e.movimentos.filter((m) => m.conciliadoCom);
  const titulo = (t: 'pagar' | 'receber', id: string) => t === 'receber' ? e.receber.find((r) => r.id === id) : e.pagar.find((p) => p.id === id);
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Conciliação bancária" sub={`${f.sugestoes.length} par(es) sugerido(s) entre extrato e títulos. A conciliação automática só age com confiança alta e candidato único.`}
        actions={<button className="btn btn-primary glass-tint" onClick={conciliarAutomatico}><LuGitMerge />Conciliar automaticamente</button>} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi label="Sugestões" cor="#7c3aed" value={f.sugestoes.length} zero={!f.sugestoes.length} foot={`${f.sugestoes.filter((s) => s.automatico).length} com alta confiança`} />
        <Kpi label="Conciliados" cor="#10b981" value={feitos.length} zero={!feitos.length} foot="neste período" />
        <Kpi label="Lançamentos livres" cor="#2563eb" value={pend} foot="sem título correspondente" />
      </div>
      <Card className="p-5 sm:p-6">
        <h2 className="card-title mb-4">Sugestões de pares</h2>
        {!f.sugestoes.length ? <Empty icon={<LuCheck />} title="Nada para conciliar" text="Quando chegarem novos lançamentos, as sugestões aparecem aqui." /> : (
          <ul className="m-0 p-0 list-none flex flex-col gap-3">
            {f.sugestoes.map((s) => {
              const m = e.movimentos.find((x) => x.id === s.movimentoId)!;
              const t = titulo(s.tipo, s.tituloId) as any;
              return (
                <li key={s.movimentoId} className="glass-chip rounded-[18px] p-4 grid gap-3 md:grid-cols-[1fr_auto_1fr_auto] items-center">
                  <div><p className="m-0 text-xs text-muted">Extrato · {dataBr(m.data)}</p><p className="m-0 font-semibold text-sm">{m.descricao}</p><Valor c={m.valor} forte /></div>
                  <div className="text-center"><span className={`tag ${s.score >= 0.85 ? 'tag-success' : 'tag-warning'}`}>{Math.round(s.score * 100)}%</span></div>
                  <div><p className="m-0 text-xs text-muted">{s.tipo === 'receber' ? 'A receber' : 'A pagar'} · venc. {dataBr(t.vencimento)}</p><p className="m-0 font-semibold text-sm">{t.clienteNome ?? t.fornecedorNome} · {t.descricao}</p><span className="num text-sm">{brl(t.valor)}</span>
                    <p className="m-0 text-[12px] text-muted mt-1">{s.motivos.join(' · ')}</p></div>
                  <button className="btn btn-sm btn-success glass-tint" onClick={() => conciliarPar(s.movimentoId, s.tipo, s.tituloId, s.score)}><LuCheck />Confirmar</button>
                </li>
              );
            })}
          </ul>)}
      </Card>
    </div>
  );
}

export function Fluxo({ ir }: { ir: (r: Rota) => void }) {
  const f = useFinancas();
  const [h, setH] = useState<'30' | '60' | '90'>('30');
  const p = h === '30' ? f.p30 : h === '60' ? f.p60 : f.p90;
  const fim = p.pontos.at(-1)!;
  const eventos = useMemo(() => p.pontos.filter((x) => x.entradas || x.saidas).slice(0, 40), [p]);
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Fluxo de caixa" sub="Projeção diária com contas a pagar e receber, recorrências, impostos provisionados e as promessas de pagamento registradas pela régua."
        actions={<Seg value={h} onChange={setH} options={[{ v: '30', l: '30 dias' }, { v: '60', l: '60 dias' }, { v: '90', l: '90 dias' }]} />} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Saldo final (realista)" cor="#2563eb" value={brl(fim.saldo, { compact: true })} foot={`em ${dataBr(fim.data)}`} />
        <Kpi label="Entradas previstas" cor="#10b981" value={brl(p.totalEntradas, { compact: true })} foot="ponderadas pela chance de receber" />
        <Kpi label="Saídas previstas" cor="#7c3aed" value={brl(p.totalSaidas, { compact: true })} foot="pagar + recorrências + impostos" />
        <Kpi label="Menor saldo" cor={p.menorSaldo.valor < 0 ? '#ef4444' : '#22d3ee'} value={brl(p.menorSaldo.valor, { compact: true })} foot={`${dataBr(p.menorSaldo.data)} · ${p.diasNegativos} dia(s) negativo(s)`} />
      </div>
      <Card className="p-5 sm:p-6"><FluxoChart pontos={p.pontos} altura={300} /></Card>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <h2 className="card-title mb-3">Como os cenários são calculados</h2>
          <ul className="m-0 pl-5 text-sm text-ink-2 flex flex-col gap-2">
            <li><b className="text-oxy-blue">Realista:</b> cada recebível entra na data prometida pelo cliente (ou no vencimento), ponderado pela chance de pagamento: atraso e promessas quebradas reduzem a chance.</li>
            <li><b className="text-oxy-violet">Pessimista:</b> só entram os recebíveis em dia ou com promessa recente; vencidos há mais de 30 dias ficam de fora.</li>
            <li><b className="text-oxy-cyan-ink">Otimista:</b> tudo recebido no vencimento.</li>
            <li>Saídas entram sempre por inteiro: contas a pagar, recorrências ainda não lançadas e impostos provisionados.</li>
          </ul>
          <button className="btn btn-sm glass-btn mt-4" onClick={() => ir('receber')}>Registrar previsões de pagamento</button>
        </Card>
        <Card className="overflow-x-auto">
          <table className="tbl"><thead><tr><th>Dia</th><th className="text-right">Entradas</th><th className="text-right">Saídas</th><th className="text-right">Saldo</th></tr></thead>
            <tbody>{eventos.map((x) => <tr key={x.data}><td className="num">{dataBr(x.data)}</td><td className="text-right num text-success-ink">{x.entradas ? brl(x.entradas) : '—'}</td><td className="text-right num">{x.saidas ? brl(x.saidas) : '—'}</td><td className={`text-right num font-semibold ${x.saldo < 0 ? 'text-error-ink' : ''}`}>{brl(x.saldo)}</td></tr>)}</tbody></table>
        </Card>
      </div>
    </div>
  );
}
