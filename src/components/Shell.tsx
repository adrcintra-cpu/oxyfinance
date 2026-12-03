import { useEffect, useState, type ReactNode } from 'react';
import {
  LuLayoutDashboard, LuSparkles, LuNewspaper, LuLandmark, LuArrowLeftRight, LuGitMerge, LuChartLine, LuArrowUpFromLine, LuArrowDownToLine,
  LuMessagesSquare, LuScanBarcode, LuCreditCard, LuTable2, LuTarget, LuPercent, LuShieldCheck, LuHistory, LuSettings, LuMenu, LuLogOut,
  LuLayoutGrid, LuPanelLeftClose, LuChevronDown, LuCheck, LuX, LuBuilding2, LuUser,
} from 'react-icons/lu';
import { useApp, useEmpresaData } from '../lib/store';
import { useFinancas } from '../lib/derivados';
import { EMBED, avisarPagina, enviarMenu, iniciarEmbed } from '../lib/embed';

export type Rota = 'painel' | 'assistente' | 'resumos' | 'contas' | 'extrato' | 'conciliacao' | 'fluxo' | 'pagar' | 'receber' | 'regua' | 'dda'
  | 'recorrentes' | 'dre' | 'metas' | 'impostos' | 'aprovacoes' | 'auditoria' | 'configuracoes';
export const TITULOS: Record<Rota, string> = {
  painel: 'Painel', assistente: 'Assistente', resumos: 'Resumos', contas: 'Contas e bancos', extrato: 'Movimentações', conciliacao: 'Conciliação',
  fluxo: 'Fluxo de caixa', pagar: 'Contas a pagar', receber: 'Contas a receber', regua: 'Régua de cobrança', dda: 'Boletos DDA',
  recorrentes: 'Cartões e assinaturas', dre: 'DRE gerencial', metas: 'Metas', impostos: 'Impostos', aprovacoes: 'Aprovações', auditoria: 'Auditoria', configuracoes: 'Configurações',
};
const ROTAS = Object.keys(TITULOS) as Rota[];

export function useRota(): [Rota, (r: Rota) => void] {
  const ler = () => { const h = location.hash.replace('#', '') as Rota; return ROTAS.includes(h) ? h : 'painel'; };
  const [r, setR] = useState<Rota>(ler);
  useEffect(() => {
    const f = () => { setR(ler()); window.scrollTo({ top: 0 }); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return [r, (n) => { location.hash = n; }];
}

export function OxyFinanceMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="#2563eb" />
      <path d="M8 22.5l5-5.2 3.6 3.2L24 12.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19.6 12.5H24v4.4" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9.5 8.2l.8 1.8 1.8.8-1.8.8-.8 1.8-.8-1.8-1.8-.8 1.8-.8z" fill="#c4b5fd" />
    </svg>
  );
}

export function Shell({ rota, ir, children }: { rota: Rota; ir: (r: Rota) => void; children: ReactNode }) {
  const { empresas, empresa, setEmpresaId, usuario, sair, modoReal } = useApp();
  const e = useEmpresaData();
  const f = useFinancas();
  const [gaveta, setGaveta] = useState(false);
  const [sel, setSel] = useState(false);
  const [recolhido, setRecolhido] = useState(() => { try { return localStorage.getItem('oxyfinance.menu') === '1'; } catch { return false; } });

  const vencidos = f.vencidos.length;
  const ddaNovos = e.dda.filter((b) => b.status === 'novo').length;
  const aprov = f.pendAprov.length;
  const semCat = f.naoCategorizados;
  const concil = f.sugestoes.length;

  useEffect(() => { document.title = `${TITULOS[rota]} · OxyFinance · Oxyhub`; avisarPagina(document.title, rota); }, [rota]);
  useEffect(() => { iniciarEmbed(); }, []);
  useEffect(() => { const t = requestAnimationFrame(() => enviarMenu()); return () => cancelAnimationFrame(t); }, [rota, vencidos, ddaNovos, aprov, semCat, concil, recolhido, empresa.id]);
  useEffect(() => { try { localStorage.setItem('oxyfinance.menu', recolhido ? '1' : '0'); } catch { /* */ } }, [recolhido]);

  const secoes: { label: string; itens: { r: Rota; icon: ReactNode; badge?: number; ai?: boolean }[] }[] = [
    { label: 'Visão geral', itens: [{ r: 'painel', icon: <LuLayoutDashboard /> }, { r: 'assistente', icon: <LuSparkles />, ai: true }, { r: 'resumos', icon: <LuNewspaper /> }] },
    { label: 'Caixa', itens: [{ r: 'contas', icon: <LuLandmark /> }, { r: 'extrato', icon: <LuArrowLeftRight />, badge: semCat, ai: true }, { r: 'conciliacao', icon: <LuGitMerge />, badge: concil }, { r: 'fluxo', icon: <LuChartLine /> }] },
    { label: 'Pagar e receber', itens: [{ r: 'receber', icon: <LuArrowDownToLine />, badge: vencidos }, { r: 'regua', icon: <LuMessagesSquare /> }, { r: 'pagar', icon: <LuArrowUpFromLine /> }, { r: 'dda', icon: <LuScanBarcode />, badge: ddaNovos }] },
    { label: 'Gestão', itens: [{ r: 'recorrentes', icon: <LuCreditCard /> }, { r: 'dre', icon: <LuTable2 /> }, { r: 'metas', icon: <LuTarget /> }, { r: 'impostos', icon: <LuPercent /> }] },
    { label: 'Controle', itens: [{ r: 'aprovacoes', icon: <LuShieldCheck />, badge: aprov }, { r: 'auditoria', icon: <LuHistory /> }, { r: 'configuracoes', icon: <LuSettings /> }] },
  ];

  const contexto = (
    <>
      {!modoReal && <span className="tag tag-neutral hidden md:inline-flex">Demonstração</span>}
      <span className="tag tag-violet hidden md:inline-flex" title="Pagamentos e cobranças só no ambiente de testes dos provedores">Sandbox</span>
      <div className="relative">
        <button className="btn btn-sm glass-btn" onClick={() => setSel((v) => !v)} aria-haspopup="listbox" aria-expanded={sel}>
          {empresa.tipo === 'pf' ? <LuUser /> : <LuBuilding2 />}<span className="hidden sm:inline max-w-[140px] truncate">{empresa.fantasia}</span><LuChevronDown className="hidden sm:block" />
        </button>
        {sel && (
          <div className="glass-strong !rounded-[18px] absolute right-0 mt-2 w-80 max-w-[calc(100vw-32px)] p-2 z-40" role="listbox">
            <div className="oxy-nav-label">Empresas e pessoas · dados isolados</div>
            {empresas.map((x) => (
              <button key={x.id} role="option" aria-selected={x.id === empresa.id} className="oxy-nav-item !h-auto py-2" onClick={() => { setEmpresaId(x.id); setSel(false); }}>
                {x.tipo === 'pf' ? <LuUser /> : <LuBuilding2 />}
                <div className="flex-1 min-w-0"><div className="truncate font-semibold">{x.fantasia}</div><div className="text-xs text-muted">{x.cnpj} · {x.tipo === 'pf' ? 'Pessoa física' : x.regime === 'simples' ? 'Simples Nacional' : x.regime === 'presumido' ? 'Lucro Presumido' : 'Lucro Real'}</div></div>
                {x.id === empresa.id && <LuCheck className="text-primary" />}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );

  const Nav = ({ compacto }: { compacto: boolean }) => (
    <nav aria-label="Menu do OxyFinance" data-oxyhub-nav className="flex flex-col gap-0.5">
      {secoes.map((s) => (
        <div key={s.label} data-oxyhub-section={s.label} className="flex flex-col gap-0.5">
          {!compacto ? <div className="oxy-nav-label">{s.label}</div> : <div className="h-3" />}
          {s.itens.map((i) => (
            <button key={i.r} data-oxyhub-item={TITULOS[i.r]} className="oxy-nav-item" aria-current={rota === i.r ? 'page' : undefined} title={compacto ? TITULOS[i.r] : undefined}
              onClick={() => { ir(i.r); setGaveta(false); }} style={compacto ? { justifyContent: 'center', padding: 0 } : undefined}>
              {i.icon}{!compacto && <span>{TITULOS[i.r]}</span>}
              {!compacto && !!i.badge && <span className={`oxy-nav-badge ${i.ai ? 'ai' : ''}`} data-oxyhub-badge={i.badge}>{i.badge}</span>}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-svh">
      <header className="oxy-topbar glass-bar sticky top-0 z-30 h-16 flex items-center gap-3 px-4 lg:px-6">
        <button className="icon-btn glass-btn lg:hidden" onClick={() => setGaveta(true)} aria-label="Abrir menu"><LuMenu /></button>
        {!EMBED && <a href="https://hub.oxyhub.com.br" className="oxy-logo shrink-0" aria-label="Oxyhub — tela inicial"><b>Oxy</b><span>hub</span></a>}
        <span className={`product-wordmark truncate ${EMBED ? '!border-0 !ml-0 !pl-0' : ''}`}>{EMBED ? TITULOS[rota] : 'OxyFinance'}</span>
        <div className="ml-auto flex items-center gap-2 shrink-0">
          {contexto}
          <a href="https://hub.oxyhub.com.br" className="icon-btn glass-btn hidden sm:inline-grid" aria-label="Sistemas Oxyhub" title="Sistemas Oxyhub"><LuLayoutGrid /></a>
          <span className="hidden md:inline text-sm text-ink-2">{usuario.nome}</span>
          {!EMBED && <button className="icon-btn glass-btn shrink-0" aria-label="Sair" title="Sair" onClick={sair}><LuLogOut /></button>}
        </div>
      </header>
      <div className="flex">
        <aside className={`oxy-sidebar glass hidden lg:flex flex-col sticky top-[76px] h-[calc(100svh-88px)] my-3 ml-3 overflow-y-auto no-scrollbar px-3 py-4 flex-none transition-[width] ${recolhido ? 'w-[72px]' : 'w-[248px]'}`}>
          <Nav compacto={recolhido} />
          <button className="oxy-nav-item mt-auto" onClick={() => setRecolhido((v) => !v)} style={recolhido ? { justifyContent: 'center', padding: 0 } : undefined}>
            <LuPanelLeftClose style={recolhido ? { transform: 'scaleX(-1)' } : undefined} />{!recolhido && 'Recolher'}
          </button>
        </aside>
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:pl-6 lg:pr-6 min-[1600px]:pr-12 pt-6 pb-16">
          {EMBED && <div className="oxy-embed-context hidden lg:flex justify-end items-center gap-2 -mb-2">{contexto}</div>}
          <div key={`${rota}-${empresa.id}`}>{children}</div>
        </main>
      </div>
      {gaveta && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[rgb(15_21_64/.25)]" onClick={() => setGaveta(false)} />
          <aside className="glass-strong absolute left-0 top-0 h-full w-[280px] !rounded-none !rounded-r-[24px] p-3 overflow-auto fade-up">
            <div className="flex items-center justify-between px-2 py-2"><span className="flex items-center gap-2 font-semibold"><OxyFinanceMark /> OxyFinance</span><button className="icon-btn" onClick={() => setGaveta(false)} aria-label="Fechar menu"><LuX /></button></div>
            <Nav compacto={false} />
          </aside>
        </div>
      )}
    </div>
  );
}
