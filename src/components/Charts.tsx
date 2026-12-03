import { useEffect, useRef, useState } from 'react';
import { brl } from '../lib/format';

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, set] = useState({ w: 600, h: 260 });
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => set({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export interface SerieMes { rotulo: string; barras: number; linha: number }

/** Barras (faturamento, Azul OXY) + linha tracejada (tributos, Violeta). */
export function BarLineChart({ data, barLabel, lineLabel }: { data: SerieMes[]; barLabel: string; lineLabel: string }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: w < 520 ? 8 : 56, r: 12, t: 12, b: 28 };
  const iw = Math.max(10, w - pad.l - pad.r), ih = Math.max(10, h - pad.t - pad.b);
  const max = Math.max(1, ...data.map((d) => Math.max(d.barras, d.linha))) * 1.1;
  const step = iw / data.length;
  const bw = Math.min(36, step * 0.56);
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((p) => p * max);
  const linePts = data.map((d, i) => `${pad.l + step * i + step / 2},${y(d.linha)}`).join(' ');
  return (
    <div>
      <div className="flex flex-wrap gap-4 text-[13px] text-ink-2 mb-3">
        <span className="inline-flex items-center gap-2"><i className="inline-block w-3 h-3 rounded-[3px] bg-oxy-blue" />{barLabel}</span>
        <span className="inline-flex items-center gap-2"><svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="#7c3aed" strokeWidth="2" strokeDasharray="4 3" /></svg>{lineLabel}</span>
      </div>
      <div ref={ref} className="relative h-[240px]" onMouseLeave={() => setHover(null)}>
        <svg width={w} height={h} className="absolute inset-0" role="img" aria-label={`${barLabel} e ${lineLabel} por mês`}>
          {ticks.map((t, i) => (
            <g key={i}>
              <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke="rgb(15 21 64 / .06)" />
              {w >= 520 && <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#737985">{t >= 100000 ? `${Math.round(t / 100000)} mil` : Math.round(t / 100)}</text>}
            </g>
          ))}
          {data.map((d, i) => {
            const x = pad.l + step * i + step / 2;
            return (
              <g key={d.rotulo} onMouseEnter={() => setHover(i)}>
                <rect x={pad.l + step * i} y={pad.t} width={step} height={ih} fill="transparent" />
                <rect x={x - bw / 2} y={y(d.barras)} width={bw} height={Math.max(0, pad.t + ih - y(d.barras))} rx={6} fill="#2563eb" opacity={hover === null || hover === i ? 1 : 0.45} />
                <text x={x} y={h - 8} textAnchor="middle" fontSize="11.5" fill="#737985">{d.rotulo}</text>
              </g>
            );
          })}
          <polyline points={linePts} fill="none" stroke="#7c3aed" strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" pointerEvents="none" />
          {data.map((d, i) => <circle key={i} cx={pad.l + step * i + step / 2} cy={y(d.linha)} r={hover === i ? 4.5 : 3} fill="#fff" stroke="#7c3aed" strokeWidth={2} pointerEvents="none" />)}
        </svg>
        {hover !== null && (
          <div className="glass-strong !rounded-[14px] absolute pointer-events-none px-3 py-2 text-[13px] shadow" style={{ left: Math.min(w - 170, Math.max(0, pad.l + step * hover + step / 2 - 80)), top: 0 }}>
            <div className="font-semibold mb-1">{data[hover].rotulo}</div>
            <div className="text-oxy-blue">{barLabel}: {brl(data[hover].barras)}</div>
            <div className="text-oxy-violet">{lineLabel}: {brl(data[hover].linha)}</div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Barras horizontais em HTML (composição de tributos, ranking de clientes). */
export function HBars({ rows, cor = '#2563eb' }: { rows: { rotulo: string; valor: number; cor?: string; extra?: string }[]; cor?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.valor));
  return (
    <ul className="m-0 p-0 list-none flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.rotulo}>
          <div className="flex justify-between gap-3 text-[13px] mb-1"><span className="text-ink-2 truncate">{r.rotulo}</span><span className="num font-semibold">{brl(r.valor)}{r.extra && <span className="text-muted font-normal"> · {r.extra}</span>}</span></div>
          <div className="h-2 rounded-full bg-[rgb(15_21_64/.06)] overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(r.valor / max) * 100}%`, background: r.cor ?? cor }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Saldo projetado: realista (Azul, linha cheia), pessimista (Violeta, tracejada), otimista (Ciano, pontilhada). Faixa vermelha abaixo de zero. */
export function FluxoChart({ pontos, altura = 260 }: { pontos: { data: string; saldo: number; saldoPessimista: number; saldoOtimista: number; entradas: number; saidas: number }[]; altura?: number }) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const h = altura;
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: w < 520 ? 8 : 64, r: 12, t: 12, b: 28 };
  const iw = Math.max(10, w - pad.l - pad.r), ih = Math.max(10, h - pad.t - pad.b);
  const vals = pontos.flatMap((p) => [p.saldo, p.saldoPessimista, p.saldoOtimista]);
  const max = Math.max(1, ...vals) * 1.08, min = Math.min(0, ...vals) * 1.08;
  const x = (i: number) => pad.l + (i / Math.max(1, pontos.length - 1)) * iw;
  const y = (v: number) => pad.t + ih - ((v - min) / (max - min || 1)) * ih;
  const linha = (k: 'saldo' | 'saldoPessimista' | 'saldoOtimista') => pontos.map((p, i) => `${x(i)},${y(p[k])}`).join(' ');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => min + (max - min) * t);
  const fmt = (v: number) => `${Math.round(v / 100000)} mil`;
  const passo = Math.ceil(pontos.length / (w < 520 ? 4 : 8));
  return (
    <div>
      <div className="flex flex-wrap gap-4 text-[13px] text-ink-2 mb-3">
        <span className="inline-flex items-center gap-2"><svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="#2563eb" strokeWidth="2.5" /></svg>Realista</span>
        <span className="inline-flex items-center gap-2"><svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="#7c3aed" strokeWidth="2" strokeDasharray="4 3" /></svg>Pessimista</span>
        <span className="inline-flex items-center gap-2"><svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="#22d3ee" strokeWidth="2" strokeDasharray="1 3" strokeLinecap="round" /></svg>Otimista</span>
      </div>
      <div ref={ref} className="relative" style={{ height: h }} onMouseLeave={() => setHover(null)}
        onMouseMove={(ev) => { const r = (ev.currentTarget as HTMLDivElement).getBoundingClientRect(); const i = Math.round(((ev.clientX - r.left - pad.l) / iw) * (pontos.length - 1)); setHover(Math.max(0, Math.min(pontos.length - 1, i))); }}>
        <svg width={w} height={h} className="absolute inset-0" role="img" aria-label="Saldo projetado por dia em três cenários">
          {min < 0 && <rect x={pad.l} y={y(0)} width={iw} height={pad.t + ih - y(0)} fill="rgb(239 68 68 / .06)" />}
          {ticks.map((t, i) => <g key={i}><line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke="rgb(15 21 64 / .06)" />{w >= 520 && <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#737985">{fmt(t)}</text>}</g>)}
          {min < 0 && <line x1={pad.l} x2={w - pad.r} y1={y(0)} y2={y(0)} stroke="#ef4444" strokeOpacity=".5" />}
          {pontos.map((p, i) => i % passo === 0 && <text key={p.data} x={x(i)} y={h - 8} textAnchor="middle" fontSize="11.5" fill="#737985">{p.data.slice(8, 10)}/{p.data.slice(5, 7)}</text>)}
          <polyline points={linha('saldoOtimista')} fill="none" stroke="#22d3ee" strokeWidth={2} strokeDasharray="1 4" strokeLinecap="round" />
          <polyline points={linha('saldoPessimista')} fill="none" stroke="#7c3aed" strokeWidth={2} strokeDasharray="5 4" />
          <polyline points={linha('saldo')} fill="none" stroke="#2563eb" strokeWidth={2.5} strokeLinejoin="round" />
          {hover !== null && <><line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="rgb(15 21 64 / .15)" /><circle cx={x(hover)} cy={y(pontos[hover].saldo)} r={4.5} fill="#fff" stroke="#2563eb" strokeWidth={2} /></>}
        </svg>
        {hover !== null && (
          <div className="glass-strong !rounded-[14px] absolute pointer-events-none px-3 py-2 text-[13px]" style={{ left: Math.min(w - 200, Math.max(0, x(hover) - 95)), top: 0 }}>
            <div className="font-semibold mb-1">{pontos[hover].data.slice(8, 10)}/{pontos[hover].data.slice(5, 7)}</div>
            <div className="text-oxy-blue">Realista: {brl(pontos[hover].saldo)}</div>
            <div className="text-oxy-violet">Pessimista: {brl(pontos[hover].saldoPessimista)}</div>
            <div className="text-oxy-cyan-ink">Otimista: {brl(pontos[hover].saldoOtimista)}</div>
            {(pontos[hover].entradas > 0 || pontos[hover].saidas > 0) && <div className="text-muted mt-1">+{brl(pontos[hover].entradas)} · −{brl(pontos[hover].saidas)}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

/** Barra de progresso de meta. */
export function Progresso({ pct, cor = '#2563eb' }: { pct: number; cor?: string }) {
  return <div className="h-2 rounded-full bg-[rgb(15_21_64/.06)] overflow-hidden"><div className="h-full rounded-full transition-[width]" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: cor }} /></div>;
}
