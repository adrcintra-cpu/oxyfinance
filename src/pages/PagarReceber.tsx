import { useState } from 'react';
import { LuFileInput, LuMail, LuMessageCircle, LuCalendarClock, LuCircleCheck, LuWebhook, LuCopy, LuPlus, LuTrash2, LuShieldAlert, LuScanBarcode, LuSend, LuPause, LuQrCode } from 'react-icons/lu';
import { Card, Drawer, Empty, Field, Kpi, NextStep, PageHead, Sandbox, Seg, StatusTag } from '../components/ui';
import type { Rota } from '../components/Shell';
import { HOJE, REGUAS } from '../demo/data';
import { useFinancas } from '../lib/derivados';
import { addDias, analisarBoletoDDA, dataEsperada, diffDias, probabilidadeRecebimento, renderModelo } from '../lib/engine';
import { useApp, useEmpresaData } from '../lib/store';
import { brl, dataBr, dataHoraBr } from '../lib/format';
import type { EtapaRegua, Regua } from '../lib/types';

export function Receber({ ir }: { ir: (r: Rota) => void }) {
  const { importarNota } = useApp();
  const e = useEmpresaData();
  const f = useFinancas();
  const [aberto, setAberto] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<'abertos' | 'vencidos' | 'pagos' | 'todos'>('abertos');
  const lista = e.receber.filter((r) => filtro === 'todos' || (filtro === 'pagos' ? r.status === 'pago' : filtro === 'vencidos' ? r.status !== 'pago' && r.vencimento < HOJE : r.status !== 'pago' && r.status !== 'cancelado'))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Contas a receber" sub={`Carteira de ${brl(f.carteira)}; ${brl(f.totalVencido)} vencidos (${f.inadimplenciaPct.toLocaleString('pt-BR')}%). A régua cobra sozinha e para quando o pagamento é confirmado.`}
        actions={<button className="btn glass-btn" onClick={() => ir('regua')}>Régua de cobrança</button>} />
      {e.notasPendentes.length > 0 && (
        <NextStep tom="blue" titulo={`${e.notasPendentes.length} nota(s) autorizada(s) no OxyFiscal sem conta a receber`}
          texto={e.notasPendentes.map((n) => `NFS-e nº ${n.numero} · ${n.cliente} · líquido ${brl(n.liquido)}`).join(' — ')}
          acao={<div className="flex gap-2 flex-wrap">{e.notasPendentes.map((n) => <button key={n.id} className="btn btn-primary glass-tint" onClick={() => importarNota(n.id)}><LuFileInput />Importar nº {n.numero}</button>)}</div>} />
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Em aberto" cor="#2563eb" value={brl(f.carteira, { compact: true })} foot={`${e.receber.filter((r) => r.status !== 'pago').length} títulos`} />
        <Kpi label="Vencido" cor="#f59e0b" value={brl(f.totalVencido, { compact: true })} zero={!f.totalVencido} foot={`${f.inadimplenciaPct.toLocaleString('pt-BR')}% da carteira`} />
        <Kpi label="Promessas ativas" cor="#7c3aed" value={e.receber.filter((r) => r.previsoes.some((p) => !p.cumprida && p.data >= HOJE)).length} foot="previsões registradas" />
        <Kpi label="Envios agendados" cor="#22d3ee" value={e.envios.filter((x) => x.status === 'agendado').length} foot={`${e.envios.filter((x) => x.status === 'interrompido').length} interrompidos por pagamento`} />
      </div>
      <Seg value={filtro} onChange={setFiltro} options={[{ v: 'abertos', l: 'Em aberto' }, { v: 'vencidos', l: 'Vencidos' }, { v: 'pagos', l: 'Recebidos' }, { v: 'todos', l: 'Todos' }]} />
      <Card className="overflow-x-auto">
        {!lista.length ? <div className="p-6"><Empty icon={<LuCircleCheck />} title="Nenhum título" text="Nada com este filtro." /></div> : (
          <table className="tbl"><thead><tr><th>Cliente</th><th>Vencimento</th><th>Previsão</th><th>Cobrança</th><th>Status</th><th className="text-right">Valor</th></tr></thead>
            <tbody>{lista.map((r) => {
              const cob = e.cobrancas.find((c) => c.id === r.cobrancaId);
              const atraso = diffDias(HOJE, r.vencimento);
              const prev = r.previsoes.filter((p) => !p.cumprida && p.data >= HOJE).at(-1);
              return (
                <tr key={r.id} className="cursor-pointer hover:bg-[rgb(15_21_64/.02)]" onClick={() => setAberto(r.id)}>
                  <td><div className="font-semibold">{r.clienteNome}</div><div className="text-[13px] text-muted">{r.descricao}{r.notaFiscal && <span className="tag plain tag-blue ml-2 !h-5">NFS-e {r.notaFiscal.numero}</span>}</div></td>
                  <td className="num whitespace-nowrap">{dataBr(r.vencimento)}{r.status !== 'pago' && atraso > 0 && <div className="text-xs text-error-ink">{atraso} dia(s) de atraso</div>}</td>
                  <td className="whitespace-nowrap text-[13px]">{prev ? <span className="text-oxy-violet font-semibold">{dataBr(prev.data)}</span> : r.status === 'pago' ? '—' : <span className="text-muted">{Math.round(probabilidadeRecebimento(r, HOJE) * 100)}% de chance</span>}</td>
                  <td className="text-[13px]">{cob ? <>{cob.meio === 'pix' ? 'PIX' : cob.meio === 'boleto' ? 'Boleto' : 'Boleto + PIX'} · {cob.provedor}</> : <span className="text-muted">sem cobrança</span>}</td>
                  <td><StatusTag s={r.status === 'aberto' && atraso > 0 ? 'vencido' : r.status} /></td>
                  <td className="text-right num font-semibold">{brl(r.valor)}</td>
                </tr>);
            })}</tbody></table>)}
      </Card>
      <ReceberDetalhe id={aberto} onClose={() => setAberto(null)} />
    </div>
  );
}

function ReceberDetalhe({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { confirmarPagamento, simularWebhook, registrarPrevisao, respostaCliente, pausarEnvio, toast } = useApp();
  const e = useEmpresaData();
  const [data, setData] = useState(addDias(HOJE, 3));
  const [obs, setObs] = useState('');
  const [resp, setResp] = useState('Consigo pagar dia 15');
  const r = e.receber.find((x) => x.id === id);
  if (!r) return null;
  const cob = e.cobrancas.find((c) => c.id === r.cobrancaId);
  const envios = e.envios.filter((x) => x.receberId === r.id).sort((a, b) => a.agendadoPara.localeCompare(b.agendadoPara));
  const cli = e.contrapartes.find((c) => c.id === r.clienteId);
  const copiar = (t: string) => { navigator.clipboard?.writeText(t).catch(() => {}); toast('Copiado.'); };
  return (
    <Drawer open={!!id} onClose={onClose} eyebrow={r.notaFiscal ? `NFS-e nº ${r.notaFiscal.numero} · OxyFiscal` : 'Conta a receber'} title={<>{r.clienteNome}</>}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><div className="oxy-kpi-value">{brl(r.valor)}</div><p className="m-0 text-sm text-muted">{r.descricao} · vence {dataBr(r.vencimento)}</p></div>
          <StatusTag s={r.status} />
        </div>
        {r.status !== 'pago' && (
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-success glass-tint" onClick={() => confirmarPagamento(r.id)}><LuCircleCheck />Dar baixa manual</button>
            {cob && cob.status === 'emitida' && <button className="btn glass-btn" onClick={() => simularWebhook(r.id)}><LuWebhook />Simular webhook de pagamento</button>}
          </div>
        )}
        {cob && (
          <section className="glass-chip rounded-[18px] p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between"><h3 className="card-title">Cobrança · {cob.provedor === 'asaas' ? 'Asaas' : 'Kobana'}</h3><div className="flex gap-2"><Sandbox /><StatusTag s={cob.status} /></div></div>
            <p className="m-0 text-[13px] text-muted">Multa {cob.multaPct}% · juros {cob.jurosMesPct}% a.m. · {cob.meio === 'boleto_pix' ? 'boleto com QR Code PIX' : cob.meio}</p>
            {cob.linhaDigitavel && <button className="btn btn-sm glass-btn justify-start !h-auto py-2 text-left" onClick={() => copiar(cob.linhaDigitavel!)}><LuCopy /><span className="num text-[12px] break-all">{cob.linhaDigitavel}</span></button>}
            {cob.pixCopiaECola && <button className="btn btn-sm glass-btn justify-start" onClick={() => copiar(cob.pixCopiaECola!)}><LuQrCode />Copiar PIX copia e cola</button>}
            {cob.status === 'aguardando_aprovacao' && <p className="m-0 text-[13px] text-warning-ink">Aguardando aprovação em Controle › Aprovações para ser emitida.</p>}
          </section>
        )}
        <section>
          <h3 className="card-title mb-2">Previsões de pagamento</h3>
          {r.previsoes.length ? (
            <ul className="m-0 p-0 list-none flex flex-col gap-2 mb-3">{r.previsoes.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 text-sm">
                <span><b className="num">{dataBr(p.data)}</b> <span className="text-muted">· {p.fonte === 'cliente_whatsapp' ? 'WhatsApp do cliente' : p.fonte === 'cliente_email' ? 'e-mail do cliente' : p.fonte === 'ia' ? 'IA' : 'manual'}{p.observacao && ` · ${p.observacao}`}</span></span>
                {p.cumprida === false ? <span className="tag tag-error">Não cumprida</span> : p.cumprida ? <span className="tag tag-success">Cumprida</span> : <span className="tag tag-violet">Ativa</span>}
              </li>))}</ul>
          ) : <p className="m-0 text-sm text-muted mb-3">Nenhuma promessa registrada. Data esperada pelo sistema: {dataBr(dataEsperada(r, HOJE))}.</p>}
          {r.status !== 'pago' && (
            <div className="grid sm:grid-cols-[150px_1fr_auto] gap-2 items-end">
              <Field label="Nova data"><input type="date" className="input" value={data} min={HOJE} onChange={(x) => setData(x.target.value)} /></Field>
              <Field label="Observação"><input className="input" value={obs} onChange={(x) => setObs(x.target.value)} placeholder="Ex.: combinado por telefone" /></Field>
              <button className="btn glass-btn" onClick={() => { registrarPrevisao(r.id, data, 'manual', obs || undefined); setObs(''); }}><LuCalendarClock />Registrar</button>
            </div>)}
        </section>
        {r.status !== 'pago' && cli?.optIn.whatsapp && (
          <section className="glass-chip rounded-[18px] p-4">
            <h3 className="card-title mb-1">Simular resposta do cliente no WhatsApp</h3>
            <p className="m-0 text-[13px] text-muted mb-2">O agente lê a resposta, extrai a data prometida, registra a previsão e pausa a régua até lá.</p>
            <div className="flex gap-2"><input className="input" value={resp} onChange={(x) => setResp(x.target.value)} /><button className="btn btn-primary glass-tint" onClick={() => respostaCliente(r.id, resp)}><LuSend /></button></div>
          </section>)}
        <section>
          <h3 className="card-title mb-2">Linha do tempo da cobrança</h3>
          {!envios.length ? <p className="m-0 text-sm text-muted">Nenhum envio.</p> : (
            <ol className="m-0 p-0 list-none flex flex-col gap-3">{envios.map((x) => (
              <li key={x.id} className="flex gap-3">
                <span className="mt-1 w-7 h-7 rounded-full grid place-items-center flex-none" style={{ background: x.canal === 'whatsapp' ? 'rgb(16 185 129/.14)' : 'rgb(37 99 235/.12)' }}>{x.canal === 'whatsapp' ? <LuMessageCircle className="text-success-ink w-4 h-4" /> : <LuMail className="text-oxy-blue w-4 h-4" />}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[13px]"><b>{dataHoraBr(x.agendadoPara)}</b><StatusTag s={x.status} />{x.sandbox && <Sandbox />}</div>
                  <p className="m-0 text-sm text-ink-2 mt-1">{x.mensagem}</p>
                  {x.resposta && <p className="m-0 text-sm mt-1 glass-chip rounded-[12px] px-3 py-2 inline-block">Cliente: “{x.resposta}”</p>}
                  {x.motivoInterrupcao && <p className="m-0 text-[12px] text-muted mt-1">{x.motivoInterrupcao}</p>}
                  {(x.status === 'agendado') && <button className="mt-1 text-[12px] font-semibold text-ink-2 bg-transparent border-0 p-0 inline-flex items-center gap-1" onClick={() => pausarEnvio(x.id)}><LuPause className="w-3 h-3" />Pausar este envio</button>}
                </div>
              </li>))}</ol>)}
        </section>
        <p className="m-0 text-[12px] text-muted">Canais autorizados pelo cliente (LGPD): {cli ? [cli.optIn.email && 'e-mail', cli.optIn.whatsapp && 'WhatsApp'].filter(Boolean).join(' e ') || 'nenhum' : '—'}.</p>
      </div>
    </Drawer>
  );
}

const DIAS_ROTULO = (d: number) => d < 0 ? `${-d} dia(s) antes` : d === 0 ? 'No vencimento' : `${d} dia(s) depois`;

export function ReguaPage() {
  const { salvarRegua } = useApp();
  const e = useEmpresaData();
  const [r, setR] = useState<Regua>(() => structuredClone(e.reguas[0] ?? { ...REGUAS[0], id: 'rg-nova' }));
  const atual = (i: number, p: Partial<EtapaRegua>) => setR({ ...r, etapas: r.etapas.map((x, j) => j === i ? { ...x, ...p } : x) });
  const vars = { nome: 'Vitta Clínicas', valor: 'R$ 8.500,00', vencimento: '10/12', link: 'oxy.fi/c/8813', pix: '00020126…' };
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Régua de cobrança" sub="Lembretes e cobranças automáticas por WhatsApp e e-mail. Tudo para no momento em que o pagamento é confirmado."
        actions={<button className="btn btn-primary glass-tint" onClick={() => salvarRegua({ ...r, etapas: [...r.etapas].sort((a, b) => a.dias - b.dias) })}>Salvar régua</button>} />
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-3">
          {r.etapas.map((et, i) => (
            <Card key={et.id} className="p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <Field label="Quando" className="w-36"><input type="number" className="input" value={et.dias} onChange={(x) => atual(i, { dias: +x.target.value })} /></Field>
                <span className="text-sm text-muted pb-3">{DIAS_ROTULO(et.dias)}</span>
                <Field label="Tom" className="w-40"><select className="select" value={et.tom} onChange={(x) => atual(i, { tom: x.target.value as EtapaRegua['tom'] })}><option value="lembrete">Lembrete</option><option value="gentil">Gentil</option><option value="firme">Firme</option><option value="formal">Formal</option></select></Field>
                <div className="flex gap-2 pb-1">
                  {(['whatsapp', 'email'] as const).map((c) => <button key={c} aria-pressed={et.canais.includes(c)} className={`btn btn-sm ${et.canais.includes(c) ? 'btn-primary glass-tint' : 'glass-btn'}`} onClick={() => atual(i, { canais: et.canais.includes(c) ? et.canais.filter((x) => x !== c) : [...et.canais, c] })}>{c === 'whatsapp' ? <LuMessageCircle /> : <LuMail />}{c === 'whatsapp' ? 'WhatsApp' : 'E-mail'}</button>)}
                </div>
                <label className="flex items-center gap-2 text-[13px] pb-3"><input type="checkbox" checked={!!et.exigeAprovacao} onChange={(x) => atual(i, { exigeAprovacao: x.target.checked })} />Exige aprovação</label>
                <button className="icon-btn glass-btn ml-auto" aria-label="Remover etapa" onClick={() => setR({ ...r, etapas: r.etapas.filter((_, j) => j !== i) })}><LuTrash2 /></button>
              </div>
              <Field label="Mensagem" hint="Variáveis: {{nome}} {{valor}} {{vencimento}} {{link}} {{pix}}. No WhatsApp, fora da janela de 24h, a Meta exige modelo aprovado."><textarea className="textarea" value={et.modelo} onChange={(x) => atual(i, { modelo: x.target.value })} /></Field>
              <p className="m-0 text-[13px] text-ink-2 glass-chip rounded-[12px] px-3 py-2">Prévia: {renderModelo(et.modelo, vars)}</p>
            </Card>
          ))}
          <button className="btn glass-btn self-start" onClick={() => setR({ ...r, etapas: [...r.etapas, { id: `e${Date.now()}`, dias: 15, canais: ['email'], tom: 'firme', modelo: '{{nome}}, a fatura de {{valor}} segue em aberto.' }] })}><LuPlus />Adicionar etapa</button>
        </div>
        <div className="flex flex-col gap-4">
          <Card className="p-5 flex flex-col gap-3">
            <h2 className="card-title">Regras</h2>
            <Field label="Horário de envio"><input type="time" className="input" value={r.horario} onChange={(x) => setR({ ...r, horario: x.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={r.diasUteis} onChange={(x) => setR({ ...r, diasUteis: x.target.checked })} />Só em dias úteis</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={r.ativa} onChange={(x) => setR({ ...r, ativa: x.target.checked })} />Régua ativa</label>
          </Card>
          <Card className="p-5 text-sm text-ink-2 flex flex-col gap-2">
            <h2 className="card-title">Interrupção automática</h2>
            <p className="m-0">A régua para sozinha quando: o Asaas/Kobana avisa o pagamento (webhook), a conciliação encontra o crédito no extrato, alguém dá baixa manual, ou o cliente promete uma data (pausa até a data).</p>
            <p className="m-0">Só são usados os canais que o cliente autorizou. Toda mensagem fica registrada na auditoria.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function Pagar() {
  const { solicitarPagamento } = useApp();
  const e = useEmpresaData();
  const [filtro, setFiltro] = useState<'abertos' | 'aprovacao' | 'pagos'>('abertos');
  const lista = e.pagar.filter((p) => filtro === 'pagos' ? p.status === 'pago' : filtro === 'aprovacao' ? p.status === 'aguardando_aprovacao' : !['pago', 'cancelado'].includes(p.status)).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const semana = e.pagar.filter((p) => !['pago', 'cancelado'].includes(p.status) && p.vencimento <= addDias(HOJE, 7)).reduce((s, p) => s + p.valor, 0);
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Contas a pagar" sub={`${brl(semana)} vencem nos próximos 7 dias. Pagamento só depois de aprovação; acima de R$ 10 mil, dupla aprovação.`} />
      <Seg value={filtro} onChange={setFiltro} options={[{ v: 'abertos', l: 'Em aberto' }, { v: 'aprovacao', l: 'Aguardando aprovação' }, { v: 'pagos', l: 'Pagos' }]} />
      <Card className="overflow-x-auto">
        {!lista.length ? <div className="p-6"><Empty icon={<LuCircleCheck />} title="Nada aqui" text="Nenhuma conta com este filtro." /></div> : (
          <table className="tbl"><thead><tr><th>Fornecedor</th><th>Vencimento</th><th>Origem</th><th>Status</th><th className="text-right">Valor</th><th /></tr></thead>
            <tbody>{lista.map((p) => (
              <tr key={p.id}>
                <td><div className="font-semibold">{p.fornecedorNome}</div><div className="text-[13px] text-muted">{p.descricao} · {e.categorias.find((c) => c.id === p.categoriaId)?.nome}</div></td>
                <td className="num whitespace-nowrap">{dataBr(p.vencimento)}{p.vencimento < HOJE && p.status !== 'pago' && <div className="text-xs text-error-ink">vencida</div>}</td>
                <td className="text-[13px]">{{ manual: 'Manual', dda: 'DDA', recorrente: 'Recorrente', cartao: 'Fatura de cartão', imposto: 'Imposto' }[p.origem]}</td>
                <td><StatusTag s={p.status} /></td>
                <td className="text-right num font-semibold">{brl(p.valor)}</td>
                <td className="text-right">{p.status === 'aberto' && <button className="btn btn-sm glass-btn" onClick={() => solicitarPagamento(p.id)}>Pedir aprovação</button>}</td>
              </tr>))}</tbody></table>)}
      </Card>
    </div>
  );
}

export function Dda() {
  const { ddaImportar, ddaIgnorar } = useApp();
  const e = useEmpresaData();
  const { estado } = useApp();
  const fornecedores = e.contrapartes.filter((c) => c.papel !== 'cliente');
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Boletos DDA" sub="Boletos registrados contra os CPFs e CNPJs autorizados, consultados diariamente na Kobana. O agente confere beneficiário, valor e duplicidade antes de lançar."
        badge={<Sandbox />} />
      <Card className="overflow-x-auto">
        {!e.dda.length ? <div className="p-6"><Empty icon={<LuScanBarcode />} title="Nenhum boleto" text="Quando um boleto for emitido contra este CPF/CNPJ, ele aparece aqui." /></div> : (
          <table className="tbl"><thead><tr><th>Beneficiário</th><th>Sacado</th><th>Vencimento</th><th>Análise</th><th>Status</th><th className="text-right">Valor</th><th /></tr></thead>
            <tbody>{e.dda.map((b) => {
              const alerta = b.alerta ?? analisarBoletoDDA(b, fornecedores, estado.pagar);
              return (
                <tr key={b.id}>
                  <td><div className="font-semibold">{b.beneficiario}</div><div className="text-[12px] text-muted num">{b.beneficiarioDoc}</div></td>
                  <td className="text-[13px] num">{b.sacadoDocumento}</td>
                  <td className="num">{dataBr(b.vencimento)}</td>
                  <td className="text-[13px] max-w-[280px]">{b.status === 'novo' ? (alerta ? <span className="text-error-ink inline-flex gap-1"><LuShieldAlert className="flex-none mt-0.5" />{alerta}</span> : <span className="text-success-ink">Fornecedor conhecido, valor dentro do padrão.</span>) : '—'}</td>
                  <td><StatusTag s={b.status} /></td>
                  <td className="text-right num font-semibold">{brl(b.valor)}</td>
                  <td className="text-right whitespace-nowrap">{b.status === 'novo' && <div className="flex gap-2 justify-end">
                    <button className="btn btn-sm glass-btn" onClick={() => ddaImportar(b.id)}>Lançar</button>
                    <button className="btn btn-sm glass-btn btn-danger" onClick={() => ddaIgnorar(b.id, !!alerta)}>{alerta ? 'Marcar suspeito' : 'Ignorar'}</button>
                  </div>}</td>
                </tr>);
            })}</tbody></table>)}
      </Card>
    </div>
  );
}
