import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LuX, LuCircleCheck, LuCircleAlert, LuInfo } from 'react-icons/lu';
import { useApp } from '../lib/store';

export function PageHead({ eyebrow = 'OxyFinance', title, sub, actions, badge }: { eyebrow?: string; title: string; sub?: ReactNode; actions?: ReactNode; badge?: ReactNode }) {
  return (
    <header className="oxy-pagehead fade-up">
      <div className="min-w-0">
        <span className="eyebrow">{eyebrow}</span>
        <h1 className="oxy-pagehead-title flex flex-wrap items-center gap-3">{title}{badge}</h1>
        {sub && <p className="oxy-pagehead-sub">{sub}</p>}
      </div>
      {actions && <div className="oxy-pagehead-actions">{actions}</div>}
    </header>
  );
}

export function Card({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <section className={`glass ${className}`} {...rest}>{children}</section>;
}

export function Kpi({ label, value, cor, foot, origem, zero, onClick, spark }: { label: string; value: ReactNode; cor: string; foot?: ReactNode; origem?: string; zero?: boolean; onClick?: () => void; spark?: number[] }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={`glass oxy-kpi text-left ${onClick ? 'clickable' : ''}`} style={{ border: 0 }}>
      <div className="oxy-kpi-head"><span className="oxy-kpi-dot" style={{ background: cor }} />{label}</div>
      <div className="flex items-end justify-between gap-3">
        <div className={`oxy-kpi-value ${zero ? 'zero' : ''}`}>{value}</div>
        {spark && spark.length > 1 && <Sparkline data={spark} cor={cor} />}
      </div>
      <div className="oxy-kpi-foot"><span>{foot}</span>{origem && <span>{origem}</span>}</div>
    </Tag>
  );
}

function Sparkline({ data, cor }: { data: number[]; cor: string }) {
  const w = 84, h = 30, max = Math.max(...data), min = Math.min(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - 3 - ((v - min) / (max - min || 1)) * (h - 6)}`).join(' ');
  return <svg width={w} height={h} aria-hidden className="mb-2 flex-none"><polyline points={pts} fill="none" stroke={cor} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

const STATUS: Record<string, [string, string]> = {
  aberto: ['Em aberto', 'tag-blue'], vencido: ['Vencido', 'tag-error'], pago: ['Pago', 'tag-success'], cancelado: ['Cancelado', 'tag-neutral'], parcial: ['Parcial', 'tag-warning'],
  aguardando_aprovacao: ['Aguardando aprovação', 'tag-warning'], aprovado: ['Aprovado', 'tag-violet'], agendado: ['Agendado (sandbox)', 'tag-violet'],
  rascunho: ['Rascunho', 'tag-neutral'], emitida: ['Emitida', 'tag-blue'], paga: ['Paga', 'tag-success'], cancelada: ['Cancelada', 'tag-neutral'], expirada: ['Expirada', 'tag-neutral'],
  enviado: ['Enviado', 'tag-blue'], entregue: ['Entregue', 'tag-blue'], lido: ['Lido', 'tag-violet'], respondido: ['Respondido', 'tag-success'], falhou: ['Falhou', 'tag-error'], interrompido: ['Interrompido', 'tag-neutral'],
  pendente: ['Pendente', 'tag-warning'], aprovada: ['Aprovada', 'tag-success'], rejeitada: ['Rejeitada', 'tag-error'],
  ativo: ['Ativo', 'tag-success'], expirando: ['Expira em breve', 'tag-warning'], expirado: ['Expirado', 'tag-error'], revogado: ['Revogado', 'tag-neutral'],
  novo: ['Novo', 'tag-blue'], importado: ['Lançado', 'tag-success'], ignorado: ['Ignorado', 'tag-neutral'], suspeito: ['Suspeito', 'tag-error'],
  conectado: ['Conectado', 'tag-success'], aguardando_credenciais: ['Aguardando credenciais', 'tag-warning'], erro: ['Erro', 'tag-error'],
};
export const StatusTag = ({ s }: { s: string }) => <span className={`tag ${STATUS[s]?.[1] ?? 'tag-neutral'}`}>{STATUS[s]?.[0] ?? s}</span>;
export const Sandbox = () => <span className="tag plain tag-violet" title="Ambiente de testes: nada é cobrado nem pago de verdade">Sandbox</span>;

/** Valor com sinal e cor (entrada verde, saída ink). */
export const Valor = ({ c, forte }: { c: number; forte?: boolean }) => <span className={`num ${forte ? 'font-semibold' : ''} ${c > 0 ? 'text-success-ink' : ''}`}>{c > 0 ? '+' : c < 0 ? '−' : ''}{(Math.abs(c) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>;

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  // Portal: a janela abre sobre a tela inteira, mesmo quando chamada de dentro da gaveta da nota.
  return createPortal(
    <div className="fixed inset-0 z-[70] grid place-items-center p-4" role="dialog" aria-modal aria-label={title}>
      <div className="absolute inset-0 bg-[rgb(15_21_64/.28)]" onClick={onClose} />
      <div className={`glass-strong relative w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[90svh] overflow-auto fade-up`}>
        <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-3">
          <h2 className="text-[19px] font-semibold m-0">{title}</h2>
          <button className="icon-btn glass-btn" onClick={onClose} aria-label="Fechar"><LuX /></button>
        </div>
        <div className="px-6 pb-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 px-6 pb-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({ open, onClose, title, children, eyebrow }: { open: boolean; onClose: () => void; title: ReactNode; eyebrow?: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal>
      <div className="absolute inset-0 bg-[rgb(15_21_64/.2)]" onClick={onClose} />
      <aside className="glass-strong absolute right-0 top-0 h-full w-full max-w-[640px] overflow-auto !rounded-none sm:!rounded-l-[24px] fade-up">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 px-6 pt-5 pb-4 bg-[rgb(255_255_255/.9)] backdrop-blur">
          <div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2 className="text-[24px] font-light m-0 mt-1">{title}</h2></div>
          <button className="icon-btn glass-btn" onClick={onClose} aria-label="Fechar"><LuX /></button>
        </div>
        <div className="px-6 pb-8">{children}</div>
      </aside>
    </div>
  );
}

export function Field({ label, hint, children, className = '' }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return <label className={`field ${className}`}><span>{label}</span>{children}{hint && <span className="hint">{hint}</span>}</label>;
}

export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; l: string }[] }) {
  return <div className="seg w-fit max-w-full overflow-x-auto" role="group">{options.map((o) => <button key={o.v} aria-pressed={value === o.v} onClick={() => onChange(o.v)}>{o.l}</button>)}</div>;
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="dropzone grid place-items-center text-center px-6 py-12 gap-2">
      <div className="text-muted [&>svg]:w-7 [&>svg]:h-7">{icon}</div>
      <p className="m-0 font-semibold">{title}</p>
      <p className="m-0 text-sm text-muted max-w-sm">{text}</p>
      {action}
    </div>
  );
}

export function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="glass-strong !rounded-[16px] flex items-center gap-3 px-4 py-3 text-sm fade-up max-w-sm">
          {t.tipo === 'erro' ? <LuCircleAlert className="text-oxy-error w-5 h-5 flex-none" /> : t.tipo === 'info' ? <LuInfo className="text-oxy-blue w-5 h-5 flex-none" /> : <LuCircleCheck className="text-oxy-success w-5 h-5 flex-none" />}
          {t.texto}
        </div>
      ))}
    </div>
  );
}

export function NextStep({ titulo, texto, acao, tom = 'violet' }: { titulo: string; texto: ReactNode; acao?: ReactNode; tom?: 'violet' | 'warning' | 'blue' }) {
  const bg = tom === 'warning' ? 'rgb(245 158 11 / .14)' : tom === 'blue' ? 'rgb(37 99 235 / .12)' : 'rgb(124 58 237 / .13)';
  return (
    <div className="glass flex flex-wrap items-center gap-4 px-5 py-4" style={{ backgroundImage: `linear-gradient(100deg, ${bg}, transparent 70%)` }}>
      <div className="flex-1 min-w-[220px]"><p className="m-0 text-[17px] font-bold">{titulo}</p><p className="m-0 mt-1 text-sm text-ink-2">{texto}</p></div>
      {acao}
    </div>
  );
}
