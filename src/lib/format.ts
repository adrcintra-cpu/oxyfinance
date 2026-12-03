export const brl = (cents: number, opts: { compact?: boolean } = {}) => {
  const v = cents / 100;
  if (opts.compact && Math.abs(v) >= 1000) {
    return 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  }
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};
export const brlNum = (cents: number) => (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const pctf = (n: number, d = 2) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d })}%`;

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const mesCurto = (m: number) => MESES[m];
export const mesLongo = (m: number) => MESES_LONGOS[m];

/** Datas AAAA-MM-DD tratadas como locais (sem fuso). */
export const dataBr = (iso?: string) => {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};
/** Data e hora em Brasília. Datas com fuso (Z ou ±hh:mm) são convertidas; sem fuso, já são horário local. */
export const dataHoraBr = (iso?: string) => {
  if (!iso) return '—';
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(iso)) {
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  }
  return `${dataBr(iso)} ${iso.slice(11, 16)}`;
};
export const competenciaBr = (iso: string) => {
  const [y, m] = iso.split('-');
  return `${mesLongo(Number(m) - 1)}/${y}`;
};

export const hojeIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const agoraIso = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}-03:00`;
};

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

/** Converte "12.000", "12 mil", "R$ 4.000,50", "7646,94" em centavos. */
export function parseValor(txt: string): number | null {
  const t = txt.toLowerCase();
  const mil = t.match(/(\d+(?:[.,]\d+)?)\s*(mil|k)\b/);
  if (mil) return Math.round(parseFloat(mil[1].replace(',', '.')) * 1000 * 100);
  const m = t.match(/r?\$?\s*(\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d+(?:,\d{1,2})?)/);
  if (!m) return null;
  const n = m[1].replace(/\./g, '').replace(',', '.');
  const v = parseFloat(n);
  return isFinite(v) ? Math.round(v * 100) : null;
}
