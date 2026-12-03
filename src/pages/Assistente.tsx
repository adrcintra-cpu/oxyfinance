import { useEffect, useRef, useState } from 'react';
import { LuSend, LuSparkles, LuMail, LuMessageCircle, LuCircleAlert, LuCheck } from 'react-icons/lu';
import { Card, PageHead, Sandbox, Seg } from '../components/ui';
import type { Rota } from '../components/Shell';
import { gerarResumo, responder, type RespostaAgente } from '../demo/agent';
import { useFinancas } from '../lib/derivados';
import { useApp, useEmpresaData } from '../lib/store';
import { api, MODO_DEMO } from '../lib/api';
import type { Resumo } from '../lib/types';

const SUGESTOES = ['Como está meu caixa?', 'Quem está me devendo?', 'Posso pagar R$ 25 mil de bônus semana que vem?', 'Onde posso cortar custos?', 'Quanto vou pagar de impostos este mês?', 'Qual foi meu lucro no mês passado?'];

export function Assistente({ ir }: { ir: (r: Rota) => void }) {
  const { empresa, toast } = useApp();
  const f = useFinancas();
  const e = useEmpresaData();
  const [msgs, setMsgs] = useState<({ de: 'eu'; texto: string } | ({ de: 'ia' } & RespostaAgente))[]>([]);
  const [txt, setTxt] = useState('');
  const [pensando, setPensando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => { fim.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs, pensando]);
  const enviar = async (p: string) => {
    if (!p.trim()) return;
    setMsgs((m) => [...m, { de: 'eu', texto: p }]); setTxt(''); setPensando(true);
    try {
      const r = MODO_DEMO ? (await new Promise((ok) => setTimeout(ok, 500)), responder(p, f, e)) : await api.chat(empresa.id, p);
      setMsgs((m) => [...m, { de: 'ia', ...r }]);
    } catch (err) { toast((err as Error).message, 'erro'); } finally { setPensando(false); }
  };
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Assistente financeiro" sub="Pergunte em português. As respostas usam os dados reais de caixa, recebíveis, despesas e impostos da empresa, e mostram de onde veio cada número." />
      <Card className="p-4 sm:p-6 flex flex-col gap-4 min-h-[480px]">
        {!msgs.length && (
          <div className="flex flex-col items-center text-center gap-3 py-8">
            <span className="w-12 h-12 rounded-[16px] grid place-items-center bg-oxy-violet-soft"><LuSparkles className="text-oxy-violet w-6 h-6" /></span>
            <p className="m-0 text-[17px] font-semibold">Seu diretor financeiro virtual</p>
            <p className="m-0 text-sm text-muted max-w-md">Ele analisa e recomenda. Para pagar, cobrar ou mudar algo, ele prepara o pedido e você aprova.</p>
            <div className="flex flex-wrap justify-center gap-2 mt-2">{SUGESTOES.map((s) => <button key={s} className="btn btn-sm glass-btn" onClick={() => enviar(s)}>{s}</button>)}</div>
          </div>)}
        <div className="flex flex-col gap-4">
          {msgs.map((m, i) => m.de === 'eu'
            ? <div key={i} className="self-end max-w-[80%] rounded-[18px] rounded-br-[6px] px-4 py-2.5 text-sm text-white" style={{ background: '#4700ff' }}>{m.texto}</div>
            : <div key={i} className="self-start max-w-[92%] glass-chip rounded-[18px] rounded-bl-[6px] px-4 py-3 text-sm">
              <p className="m-0 whitespace-pre-line leading-relaxed">{m.texto}</p>
              {m.fontes.length > 0 && <div className="flex flex-wrap gap-1.5 mt-2">{m.fontes.map((s) => <span key={s} className="tag plain tag-neutral !h-6 !text-[11.5px]">{s}</span>)}</div>}
              {m.acoes && <div className="flex gap-2 mt-2">{m.acoes.map((a) => <button key={a.rota} className="btn btn-sm glass-btn" onClick={() => ir(a.rota as Rota)}>{a.rotulo}</button>)}</div>}
            </div>)}
          {pensando && <div className="self-start text-sm text-muted inline-flex items-center gap-2"><LuSparkles className="text-oxy-violet animate-pulse" />Analisando os dados…</div>}
          <div ref={fim} />
        </div>
        <form className="mt-auto flex gap-2" onSubmit={(x) => { x.preventDefault(); enviar(txt); }}>
          <input className="input" placeholder="Ex.: consigo antecipar o 13º?" value={txt} onChange={(x) => setTxt(x.target.value)} aria-label="Pergunta" />
          <button className="btn btn-primary glass-tint" disabled={pensando || !txt.trim()} aria-label="Enviar"><LuSend /></button>
        </form>
      </Card>
    </div>
  );
}

export function Resumos() {
  const { toast } = useApp();
  const f = useFinancas();
  const e = useEmpresaData();
  const [p, setP] = useState<Resumo['periodo']>('diario');
  const r = gerarResumo(p, f, e);
  const [assinaturas, setAssinaturas] = useState({ diario: true, semanal: true, mensal: true });
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Resumos financeiros" sub="Gerados automaticamente às 7h (diário), segunda-feira (semanal) e dia 1º (mensal), e enviados por e-mail ou WhatsApp para quem você escolher."
        actions={<Seg value={p} onChange={setP} options={[{ v: 'diario', l: 'Diário' }, { v: 'semanal', l: 'Semanal' }, { v: 'mensal', l: 'Mensal' }]} />} />
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-5 sm:p-7 flex flex-col gap-4">
          <div><span className="eyebrow">OxyFinance · resumo</span><h2 className="text-[26px] font-light m-0 mt-2">{r.titulo}</h2></div>
          <ul className="m-0 pl-5 flex flex-col gap-1.5 text-[15px]">{r.destaques.map((d) => <li key={d}>{d}</li>)}</ul>
          {r.alertas.length > 0 && <div><h3 className="card-title mb-2 flex items-center gap-2"><LuCircleAlert className="text-oxy-warning" />Atenção</h3><ul className="m-0 pl-5 text-sm text-ink-2 flex flex-col gap-1">{r.alertas.map((a) => <li key={a}>{a}</li>)}</ul></div>}
          {r.recomendacoes.length > 0 && <div><h3 className="card-title mb-2 flex items-center gap-2"><LuCheck className="text-success-ink" />Recomendações</h3><ul className="m-0 pl-5 text-sm text-ink-2 flex flex-col gap-1">{r.recomendacoes.map((a) => <li key={a}>{a}</li>)}</ul></div>}
          <div className="flex flex-wrap gap-2 pt-2">
            <button className="btn glass-btn" onClick={() => toast('Enviado para andre@oxycom.tech pelo Resend (sandbox).')}><LuMail />Enviar por e-mail</button>
            <button className="btn glass-btn" onClick={() => toast('Enviado pelo WhatsApp Cloud API (número de teste).')}><LuMessageCircle />Enviar por WhatsApp</button>
            <Sandbox />
          </div>
        </Card>
        <Card className="p-5 flex flex-col gap-3">
          <h2 className="card-title">Envios automáticos</h2>
          {(['diario', 'semanal', 'mensal'] as const).map((k) => (
            <label key={k} className="flex items-center justify-between gap-3 text-sm glass-chip rounded-[14px] px-3 py-2.5">
              <span><b className="capitalize">{k === 'diario' ? 'Diário' : k}</b><br /><span className="text-muted text-[13px]">{k === 'diario' ? 'Todo dia útil, 7h' : k === 'semanal' ? 'Segunda-feira, 7h' : 'Dia 1º, 7h'} · e-mail</span></span>
              <input type="checkbox" checked={assinaturas[k]} onChange={(x) => setAssinaturas({ ...assinaturas, [k]: x.target.checked })} />
            </label>))}
          <p className="m-0 text-[12px] text-muted">Destinatários: dono e financeiro da empresa. Só agregados; nenhum número de conta vai no corpo da mensagem.</p>
        </Card>
      </div>
    </div>
  );
}
