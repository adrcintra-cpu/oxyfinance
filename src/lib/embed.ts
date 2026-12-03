/**
 * OxyFinance dentro do Oxyhub (hub.oxyhub.com.br/s/finance) — mesmo protocolo do oxyhub-embed.js dos outros sistemas:
 *  - marca a página com .oxyhub-embed (o CSS esconde a barra própria no computador);
 *  - manda o menu ao Hub ("oxyhub:nav"); só esconde o menu próprio depois do "oxyhub:nav-ack";
 *  - recebe "oxyhub:go" (clique no menu do Hub) e clica no item correspondente;
 *  - avisa título e página ("oxyhub:page") e pede acesso quando está sem sessão ("oxyhub:need-login").
 */
export const HUB_ORIGIN = 'https://hub.oxyhub.com.br';
export const EMBED = (() => { try { return window.self !== window.top; } catch { return true; } })();

const post = (msg: unknown) => { if (EMBED) window.parent.postMessage(msg, HUB_ORIGIN); };

function itens(): HTMLElement[] {
  const nav = document.querySelector('[data-oxyhub-nav]');
  return nav ? Array.from(nav.querySelectorAll<HTMLElement>('[data-oxyhub-item]')) : [];
}

export function enviarMenu() {
  if (!EMBED) return;
  post({
    type: 'oxyhub:nav',
    items: itens().map((el) => ({
      s: el.closest<HTMLElement>('[data-oxyhub-section]')?.dataset.oxyhubSection ?? '',
      l: el.dataset.oxyhubItem ?? '',
      i: el.querySelector('svg')?.outerHTML.replace(/currentColor/g, '#4a505c') ?? '',
      b: el.querySelector<HTMLElement>('[data-oxyhub-badge]')?.dataset.oxyhubBadge ?? '',
      a: el.getAttribute('aria-current') === 'page',
    })),
  });
}

export function avisarPagina(titulo: string, rota: string) {
  post({ type: 'oxyhub:page', title: titulo, path: rota === 'painel' ? '/' : `/${rota}` });
}

export function pedirLogin() {
  post({ type: 'oxyhub:need-login', path: location.hash ? `/${location.hash.slice(1)}` : '/' });
}

let iniciado = false;
export function iniciarEmbed() {
  if (!EMBED || iniciado) return;
  iniciado = true;
  document.documentElement.classList.add('oxyhub-embed');
  window.addEventListener('message', (e) => {
    if (e.origin !== HUB_ORIGIN) return;
    const d = e.data as { type?: string; index?: number } | null;
    if (d?.type === 'oxyhub:theme') aplicarTema((e.data as { theme?: string }).theme === 'dark' ? 'dark' : 'light');
    if (d?.type === 'oxyhub:nav-ack') document.documentElement.classList.add('oxyhub-nav-hub');
    if (d?.type === 'oxyhub:go' && typeof d.index === 'number') itens()[d.index]?.click();
  });
  // Links para outros endereços abrem na janela inteira.
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null;
    if (a && a.origin !== location.origin && !a.target) a.target = '_top';
  }, true);
}

/** Tema do Hub (Claro/Escuro). Guarda a última escolha para não piscar claro ao recarregar. */
export const TEMA_KEY = 'oxyfinance-theme';
export function aplicarTema(t: 'light' | 'dark') {
  if (t === 'dark') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  try { localStorage.setItem(TEMA_KEY, t); } catch { /* sem armazenamento */ }
}
