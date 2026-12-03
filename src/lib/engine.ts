/**
 * OxyFinance · motor financeiro (funções puras, sem rede).
 * Usado pela interface, pelo servidor (/api) e pelos testes. A IA nunca calcula valores
 * "de cabeça": ela chama estas funções como ferramentas.
 */
import type {
  BoletoDDA, Categoria, ContaPagar, ContaReceber, Contraparte, EnvioCobranca, GrupoDRE, Insight, Movimento,
  ProvisaoImposto, Recorrente, Regua,
} from './types';

// ---------------------------------------------------------------- datas
export const addDias = (iso: string, n: number) => {
  const d = new Date(iso.slice(0, 10) + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const diffDias = (a: string, b: string) =>
  Math.round((Date.parse(a.slice(0, 10) + 'T12:00:00Z') - Date.parse(b.slice(0, 10) + 'T12:00:00Z')) / 86400000);
export const ehDiaUtil = (iso: string) => { const w = new Date(iso + 'T12:00:00Z').getUTCDay(); return w !== 0 && w !== 6; };
export const proximoDiaUtil = (iso: string) => { let d = iso; while (!ehDiaUtil(d)) d = addDias(d, 1); return d; };
export const mesDe = (iso: string) => iso.slice(0, 7);

// ---------------------------------------------------------------- texto
export const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = (s: string) => new Set(normalizar(s).split(' ').filter((t) => t.length > 2));
export function similaridade(a: string, b: string) {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((t) => { if (B.has(t)) inter++; });
  return inter / Math.min(A.size, B.size);
}
export const soDigitos = (s?: string) => (s ?? '').replace(/\D/g, '');

/** Preenche {{variaveis}} de um modelo de mensagem. Variáveis ausentes ficam em branco. */
export const renderModelo = (modelo: string, vars: Record<string, string>) =>
  modelo.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => vars[k] ?? '');

// ---------------------------------------------------------------- categorização
export interface Sugestao { categoriaId: string; origem: 'regra' | 'historico' | 'ia'; confianca: number; motivo: string }

/**
 * Categoriza um lançamento em 3 camadas: (1) histórico da própria empresa (mesma descrição já categorizada à mão),
 * (2) palavras-chave do plano de contas, (3) fallback para revisão (a IA entra no servidor quando confiança < 0,7).
 */
export function categorizar(descricao: string, valor: number, categorias: Categoria[], historico: Movimento[] = []): Sugestao | null {
  const n = normalizar(descricao);
  const igual = historico.filter((m) => m.categoriaId && m.categoriaOrigem === 'manual' && similaridade(m.descricao, descricao) >= 0.8 && Math.sign(m.valor) === Math.sign(valor));
  if (igual.length) {
    const cont = new Map<string, number>();
    igual.forEach((m) => cont.set(m.categoriaId!, (cont.get(m.categoriaId!) ?? 0) + 1));
    const [id, q] = [...cont.entries()].sort((a, b) => b[1] - a[1])[0];
    return { categoriaId: id, origem: 'historico', confianca: Math.min(0.98, 0.8 + q * 0.05), motivo: `${q} lançamento(s) parecido(s) categorizados por você` };
  }
  const tipo = valor >= 0 ? 'receita' : 'despesa';
  let melhor: Sugestao | null = null;
  for (const c of categorias) {
    if (c.tipo !== tipo && c.tipo !== 'neutra') continue;
    for (const p of c.palavras) {
      const pn = normalizar(p);
      if (pn && (` ${n} `).includes(` ${pn} `)) {
        const conf = Math.min(0.95, 0.72 + pn.length / 60);
        if (!melhor || conf > melhor.confianca) melhor = { categoriaId: c.id, origem: 'regra', confianca: conf, motivo: `contém "${p}"` };
      }
    }
  }
  return melhor;
}

// ---------------------------------------------------------------- conciliação
export interface ParConciliacao { movimentoId: string; tipo: 'pagar' | 'receber'; tituloId: string; score: number; motivos: string[]; automatico: boolean }

/**
 * Casa movimentos do extrato com títulos em aberto. Pontuação:
 * valor exato (0,5) · data a ±3 dias do vencimento/pagamento (até 0,2) · documento da contraparte (0,2) · nome (até 0,1).
 * Só concilia sozinho com score ≥ 0,85 E um único candidato claro (diferença ≥ 0,15 para o 2º).
 */
export function conciliar(movs: Movimento[], pagar: ContaPagar[], receber: ContaReceber[], docs: Record<string, string> = {}): ParConciliacao[] {
  const usados = new Set<string>();
  const out: ParConciliacao[] = [];
  for (const m of movs) {
    if (m.conciliadoCom) continue;
    const cands: ParConciliacao[] = [];
    const titulos = m.valor >= 0
      ? receber.filter((r) => r.status !== 'pago' && r.status !== 'cancelado').map((r) => ({ tipo: 'receber' as const, id: r.id, valor: r.valor - r.valorRecebido, data: r.vencimento, nome: r.clienteNome, doc: docs[r.clienteId] }))
      : pagar.filter((p) => !['pago', 'cancelado'].includes(p.status)).map((p) => ({ tipo: 'pagar' as const, id: p.id, valor: p.valor, data: p.vencimento, nome: p.fornecedorNome, doc: p.fornecedorId ? docs[p.fornecedorId] : undefined }));
    for (const t of titulos) {
      if (usados.has(t.id)) continue;
      const motivos: string[] = [];
      let s = 0;
      const dd0 = Math.abs(diffDias(m.data, t.data));
      if (dd0 > 20) continue;
      if (Math.abs(m.valor) === t.valor) { s += 0.5; motivos.push('valor exato'); }
      else if (Math.abs(Math.abs(m.valor) - t.valor) <= Math.max(100, t.valor * 0.02)) { s += 0.3; motivos.push('valor próximo (juros/desconto)'); }
      else continue;
      const dd = dd0;
      if (dd <= 3) { s += 0.2 - dd * 0.03; motivos.push(dd === 0 ? 'mesma data' : `${dd} dia(s) do vencimento`); }
      else if (dd <= 15) { s += 0.05; motivos.push(`${dd} dias do vencimento`); }
      if (m.contraparteDoc && t.doc && soDigitos(m.contraparteDoc) === soDigitos(t.doc)) { s += 0.2; motivos.push('CPF/CNPJ confere'); }
      const sim = similaridade(m.descricao, t.nome);
      if (sim > 0) { s += 0.1 * sim; motivos.push('nome parecido'); }
      cands.push({ movimentoId: m.id, tipo: t.tipo, tituloId: t.id, score: Math.round(Math.min(1, s) * 100) / 100, motivos, automatico: false });
    }
    cands.sort((a, b) => b.score - a.score);
    if (!cands.length) continue;
    const [c1, c2] = cands;
    c1.automatico = c1.score >= 0.85 && (!c2 || c1.score - c2.score >= 0.15);
    if (c1.score >= 0.5) { out.push(c1); usados.add(c1.tituloId); }
  }
  return out;
}

// ---------------------------------------------------------------- recebimento e previsões
/** Probabilidade de um título ser recebido na data prevista (usada no cenário realista). */
export function probabilidadeRecebimento(r: ContaReceber, hoje: string, historicoAtrasoMedio = 0) {
  if (r.status === 'pago') return 1;
  const prev = r.previsoes.filter((p) => !p.cumprida).at(-1);
  const atraso = diffDias(hoje, r.vencimento);
  let p = 0.95 - Math.max(0, historicoAtrasoMedio) * 0.01;
  if (atraso > 0) p -= Math.min(0.6, atraso * 0.012);
  if (prev) p += 0.1; // cliente se comprometeu com data
  if (r.previsoes.some((x) => x.cumprida === false && diffDias(hoje, x.data) > 0)) p -= 0.25; // promessa quebrada
  return Math.max(0.05, Math.min(0.99, p));
}
export const dataEsperada = (r: ContaReceber, hoje: string) => {
  const prev = r.previsoes.filter((p) => !p.cumprida && p.data >= hoje).at(-1);
  if (prev) return prev.data;
  return r.vencimento >= hoje ? r.vencimento : addDias(hoje, 7);
};

// ---------------------------------------------------------------- fluxo de caixa
export interface PontoFluxo { data: string; entradas: number; saidas: number; saldo: number; saldoPessimista: number; saldoOtimista: number }
export interface Projecao { pontos: PontoFluxo[]; menorSaldo: { data: string; valor: number }; diasNegativos: number; totalEntradas: number; totalSaidas: number }

export function proximasOcorrencias(r: Recorrente, de: string, ate: string) {
  const out: string[] = [];
  let d = r.proximo;
  const passo = (x: string) => {
    const dt = new Date(x + 'T12:00:00Z');
    if (r.frequencia === 'semanal') dt.setUTCDate(dt.getUTCDate() + 7);
    else dt.setUTCMonth(dt.getUTCMonth() + (r.frequencia === 'mensal' ? 1 : r.frequencia === 'trimestral' ? 3 : 12));
    return dt.toISOString().slice(0, 10);
  };
  for (let i = 0; d <= ate && i < 400; i++, d = passo(d)) if (d >= de) out.push(d);
  return out;
}

/**
 * Projeta o saldo dia a dia. Realista: recebíveis ponderados pela probabilidade e na data esperada (promessa do cliente).
 * Pessimista: só recebíveis em dia e com promessa; vencidos há mais de 30 dias ficam de fora. Otimista: tudo na data.
 * Saídas são sempre integrais (contas a pagar, recorrências ainda não lançadas e provisões de impostos).
 */
export function projetarFluxo(a: {
  saldoInicial: number; hoje: string; dias: number; pagar: ContaPagar[]; receber: ContaReceber[]; recorrentes: Recorrente[]; impostos: ProvisaoImposto[];
}): Projecao {
  const fim = addDias(a.hoje, a.dias);
  const mapa = new Map<string, { e: number; s: number; ep: number; eo: number }>();
  const add = (d: string, k: 'e' | 's' | 'ep' | 'eo', v: number) => {
    const dd = d < a.hoje ? a.hoje : d;
    if (dd > fim) return;
    const x = mapa.get(dd) ?? { e: 0, s: 0, ep: 0, eo: 0 };
    x[k] += v; mapa.set(dd, x);
  };
  for (const r of a.receber) {
    if (r.status === 'pago' || r.status === 'cancelado') continue;
    const saldo = r.valor - r.valorRecebido;
    const p = probabilidadeRecebimento(r, a.hoje);
    const d = dataEsperada(r, a.hoje);
    add(d, 'e', Math.round(saldo * p));
    add(r.vencimento, 'eo', saldo);
    const atraso = diffDias(a.hoje, r.vencimento);
    // Pessimista: nunca acima do realista — recebe 70% do esperado, 10 dias depois; muito atrasado sem previsão não entra.
    if (atraso <= 0 || (r.previsoes.some((x) => !x.cumprida && x.data >= a.hoje) && atraso <= 30)) add(addDias(d, 10), 'ep', Math.round(saldo * p * 0.7));
  }
  const lancadosRec = new Set(a.pagar.filter((p) => p.recorrenteId).map((p) => `${p.recorrenteId}|${p.vencimento}`));
  for (const p of a.pagar) if (!['pago', 'cancelado'].includes(p.status)) add(p.vencimento, 's', p.valor);
  for (const r of a.recorrentes.filter((x) => x.ativa)) {
    for (const d of proximasOcorrencias(r, a.hoje, fim)) if (!lancadosRec.has(`${r.id}|${d}`)) add(d, 's', r.valor);
  }
  for (const i of a.impostos) if (i.status !== 'pago') add(i.vencimento, 's', i.valor);

  const pontos: PontoFluxo[] = [];
  let s = a.saldoInicial, sp = a.saldoInicial, so = a.saldoInicial, te = 0, ts = 0;
  let menor = { data: a.hoje, valor: s }, neg = 0;
  for (let i = 0; i <= a.dias; i++) {
    const d = addDias(a.hoje, i);
    const x = mapa.get(d) ?? { e: 0, s: 0, ep: 0, eo: 0 };
    s += x.e - x.s; sp += x.ep - x.s; so += x.eo - x.s; te += x.e; ts += x.s;
    pontos.push({ data: d, entradas: x.e, saidas: x.s, saldo: s, saldoPessimista: sp, saldoOtimista: so });
    if (s < menor.valor) menor = { data: d, valor: s };
    if (s < 0) neg++;
  }
  return { pontos, menorSaldo: menor, diasNegativos: neg, totalEntradas: te, totalSaidas: ts };
}

// ---------------------------------------------------------------- régua de cobrança
/** Gera os envios da régua para um título. Etapas já passadas não são criadas (sem cobrança retroativa em massa). */
export function agendarRegua(r: ContaReceber, regua: Regua, hoje: string, cliente: Pick<Contraparte, 'optIn'>, vars: Record<string, string>): EnvioCobranca[] {
  if (!regua.ativa || r.status === 'pago' || r.status === 'cancelado') return [];
  const out: EnvioCobranca[] = [];
  for (const e of regua.etapas) {
    let d = addDias(r.vencimento, e.dias);
    if (regua.diasUteis) d = proximoDiaUtil(d);
    if (d < hoje) continue;
    for (const canal of e.canais) {
      if (!cliente.optIn[canal]) continue; // LGPD: só canais autorizados
      out.push({
        id: `${r.id}:${e.id}:${canal}`, receberId: r.id, etapaId: e.id, canal, agendadoPara: `${d}T${regua.horario}`,
        status: e.exigeAprovacao ? 'aguardando_aprovacao' : 'agendado', mensagem: renderModelo(e.modelo, vars), sandbox: true,
      });
    }
  }
  return out;
}

/** Interrompe tudo o que ainda não saiu, quando o pagamento é confirmado (webhook do Asaas/Kobana, conciliação ou baixa manual). */
export function interromperCobrancas(envios: EnvioCobranca[], receberId: string, motivo: string): EnvioCobranca[] {
  return envios.map((e) => e.receberId === receberId && (e.status === 'agendado' || e.status === 'aguardando_aprovacao')
    ? { ...e, status: 'interrompido', motivoInterrupcao: motivo } : e);
}

/** Lê a resposta do cliente e tenta extrair uma promessa de pagamento ("pago sexta", "dia 15", "15/12"). */
export function extrairPrevisao(texto: string, hoje: string): string | null {
  const t = normalizar(texto);
  const m = t.match(/\b(\d{1,2})[ /.-](\d{1,2})(?:[ /.-](\d{2,4}))?\b/);
  if (m) {
    const ano = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : +hoje.slice(0, 4);
    const iso = `${ano}-${String(+m[2]).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}`;
    if (!Number.isNaN(Date.parse(iso))) return iso < hoje && !m[3] ? `${ano + 1}${iso.slice(4)}` : iso;
  }
  const dia = t.match(/\bdia (\d{1,2})\b/);
  if (dia) {
    const n = +dia[1];
    let iso = `${hoje.slice(0, 8)}${String(n).padStart(2, '0')}`;
    if (iso < hoje) { const d = new Date(hoje + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1, n); iso = d.toISOString().slice(0, 10); }
    return iso;
  }
  if (/\bhoje\b/.test(t)) return hoje;
  if (/\bamanha\b/.test(t)) return addDias(hoje, 1);
  const dias = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
  const idx = dias.findIndex((d) => new RegExp(`\\b${d}\\b`).test(t));
  if (idx >= 0) {
    const w = new Date(hoje + 'T12:00:00Z').getUTCDay();
    return addDias(hoje, ((idx - w + 7) % 7) || 7);
  }
  if (/semana que vem|proxima semana/.test(t)) return addDias(hoje, 7);
  return null;
}

// ---------------------------------------------------------------- DRE
export const ORDEM_DRE: { grupo: GrupoDRE; rotulo: string; sinal: 1 | -1 }[] = [
  { grupo: 'receita_bruta', rotulo: 'Receita bruta', sinal: 1 },
  { grupo: 'deducoes', rotulo: '(−) Deduções e impostos sobre receita', sinal: -1 },
  { grupo: 'custos', rotulo: '(−) Custos dos serviços', sinal: -1 },
  { grupo: 'despesas_pessoal', rotulo: '(−) Pessoal', sinal: -1 },
  { grupo: 'despesas_adm', rotulo: '(−) Administrativas', sinal: -1 },
  { grupo: 'despesas_comerciais', rotulo: '(−) Comerciais e marketing', sinal: -1 },
  { grupo: 'receitas_financeiras', rotulo: '(+) Receitas financeiras', sinal: 1 },
  { grupo: 'despesas_financeiras', rotulo: '(−) Despesas financeiras', sinal: -1 },
  { grupo: 'impostos_lucro', rotulo: '(−) IRPJ e CSLL', sinal: -1 },
];
export interface LinhaDRE { rotulo: string; valor: number; pctReceita: number; tipo: 'grupo' | 'subtotal' | 'resultado'; grupo?: GrupoDRE }

/** DRE gerencial por competência (regime de competência pelos títulos; caixa pelos movimentos — escolha `base`). */
export function calcularDRE(lancs: { valor: number; categoriaId?: string }[], categorias: Categoria[]): LinhaDRE[] {
  const g = new Map<GrupoDRE, number>();
  const cat = new Map(categorias.map((c) => [c.id, c]));
  for (const l of lancs) {
    const c = l.categoriaId ? cat.get(l.categoriaId) : undefined;
    if (!c || c.grupo === 'transferencias' || c.grupo === 'investimentos' || c.grupo === 'nao_operacional') continue;
    g.set(c.grupo, (g.get(c.grupo) ?? 0) + Math.abs(l.valor));
  }
  const v = (k: GrupoDRE) => g.get(k) ?? 0;
  const rb = v('receita_bruta');
  const pct = (x: number) => (rb ? Math.round((x / rb) * 1000) / 10 : 0);
  const rl = rb - v('deducoes');
  const lb = rl - v('custos');
  const ebitda = lb - v('despesas_pessoal') - v('despesas_adm') - v('despesas_comerciais');
  const lair = ebitda + v('receitas_financeiras') - v('despesas_financeiras');
  const ll = lair - v('impostos_lucro');
  const L = (rotulo: string, valor: number, tipo: LinhaDRE['tipo'], grupo?: GrupoDRE): LinhaDRE => ({ rotulo, valor, pctReceita: pct(valor), tipo, grupo });
  return [
    L('Receita bruta', rb, 'grupo', 'receita_bruta'),
    L('(−) Deduções e impostos sobre receita', -v('deducoes'), 'grupo', 'deducoes'),
    L('Receita líquida', rl, 'subtotal'),
    L('(−) Custos dos serviços', -v('custos'), 'grupo', 'custos'),
    L('Lucro bruto', lb, 'subtotal'),
    L('(−) Pessoal', -v('despesas_pessoal'), 'grupo', 'despesas_pessoal'),
    L('(−) Administrativas', -v('despesas_adm'), 'grupo', 'despesas_adm'),
    L('(−) Comerciais e marketing', -v('despesas_comerciais'), 'grupo', 'despesas_comerciais'),
    L('EBITDA', ebitda, 'subtotal'),
    L('(+) Receitas financeiras', v('receitas_financeiras'), 'grupo', 'receitas_financeiras'),
    L('(−) Despesas financeiras', -v('despesas_financeiras'), 'grupo', 'despesas_financeiras'),
    L('Resultado antes de IR/CSLL', lair, 'subtotal'),
    L('(−) IRPJ e CSLL', -v('impostos_lucro'), 'grupo', 'impostos_lucro'),
    L('Resultado líquido', ll, 'resultado'),
  ];
}

// ---------------------------------------------------------------- impostos (estimativa gerencial)
/**
 * Provisão mensal de tributos federais sobre faturamento — ESTIMATIVA para caixa. O valor oficial vem do OxyFiscal
 * (notas autorizadas) e da contabilidade. Retenções sofridas abatem a guia (não são custo adicional).
 * Lucro Presumido, serviços (presunção 32%): PIS 0,65% · COFINS 3% (mensais) · IRPJ 15% + adicional 10% sobre o que passar
 * de R$ 20 mil/mês da base · CSLL 9% (trimestrais, provisionados mês a mês).
 */
export function provisionarImpostos(a: { regime: 'presumido' | 'simples' | 'real' | 'mei'; faturamentoMes: number; issMes: number; retencoes: { pis: number; cofins: number; csll: number; irrf: number }; competencia: string; aliquotaSimples?: number }): Omit<ProvisaoImposto, 'id' | 'companyId'>[] {
  const comp = a.competencia; // AAAA-MM
  const venc = (dia: number, mesesDepois = 1) => { const d = new Date(`${comp}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + mesesDepois, dia); return proximoDiaUtil(d.toISOString().slice(0, 10)); };
  const R = (base: number, aliq: number) => Math.round((base * aliq) / 100);
  if (a.regime === 'simples' || a.regime === 'mei') {
    const aliq = a.aliquotaSimples ?? (a.regime === 'mei' ? 0 : 6);
    return [{ tributo: a.regime === 'mei' ? 'DAS-MEI' : 'DAS (Simples Nacional)', competencia: comp, base: a.faturamentoMes, aliquota: aliq, valor: R(a.faturamentoMes, aliq), vencimento: venc(20), fonte: 'estimativa', status: 'provisionado' }];
  }
  const f = a.faturamentoMes;
  const baseIr = R(f, 32);
  const irpj = R(baseIr, 15) + Math.max(0, R(baseIr - 2000000, 10));
  const linhas = [
    { tributo: 'PIS', aliquota: 0.65, valor: Math.max(0, R(f, 0.65) - a.retencoes.pis), dia: 25 },
    { tributo: 'COFINS', aliquota: 3, valor: Math.max(0, R(f, 3) - a.retencoes.cofins), dia: 25 },
    { tributo: 'IRPJ (provisão)', aliquota: 4.8, valor: Math.max(0, irpj - a.retencoes.irrf), dia: 30 },
    { tributo: 'CSLL (provisão)', aliquota: 2.88, valor: Math.max(0, R(baseIr, 9) - a.retencoes.csll), dia: 30 },
  ];
  const out: Omit<ProvisaoImposto, 'id' | 'companyId'>[] = linhas.map((l) => ({ tributo: l.tributo, competencia: comp, base: f, aliquota: l.aliquota, valor: l.valor, vencimento: venc(l.dia >= 30 ? 28 : l.dia), fonte: 'estimativa' as const, status: 'provisionado' as const }));
  if (a.issMes) out.push({ tributo: 'ISS', competencia: comp, base: f, aliquota: f ? Math.round((a.issMes / f) * 10000) / 100 : 0, valor: a.issMes, vencimento: venc(10), fonte: 'oxyfiscal' as const, status: 'provisionado' as const });
  return out;
}

// ---------------------------------------------------------------- DDA
/** Sinais de fraude/erro em boletos recebidos via DDA. */
export function analisarBoletoDDA(b: BoletoDDA, fornecedores: Contraparte[], historico: ContaPagar[]): string | undefined {
  const conhecido = fornecedores.find((f) => soDigitos(f.documento) === soDigitos(b.beneficiarioDoc));
  if (!conhecido) {
    const parecido = fornecedores.find((f) => similaridade(f.nome, b.beneficiario) >= 0.6);
    if (parecido) return `Nome parecido com ${parecido.nome}, mas o CNPJ do beneficiário é diferente. Possível golpe.`;
    return 'Beneficiário nunca pagou antes. Confirme antes de aprovar.';
  }
  const anteriores = historico.filter((h) => h.fornecedorId === conhecido.id && h.status === 'pago').map((h) => h.valor);
  if (anteriores.length >= 2) {
    const media = anteriores.reduce((s, v) => s + v, 0) / anteriores.length;
    if (b.valor > media * 1.4) return `Valor ${Math.round((b.valor / media - 1) * 100)}% acima da média deste fornecedor.`;
  }
  if (historico.some((h) => h.codigoBarras && soDigitos(h.codigoBarras) === soDigitos(b.linhaDigitavel))) return 'Boleto já lançado (possível duplicidade).';
  return undefined;
}

// ---------------------------------------------------------------- aprovação
/** Hash estável do payload aprovado (FNV-1a 64 no navegador; o servidor usa SHA-256 do mesmo JSON canônico). */
export function canonico(o: unknown): string {
  if (Array.isArray(o)) return `[${o.map(canonico).join(',')}]`;
  if (o && typeof o === 'object') return `{${Object.keys(o as object).sort().map((k) => `${JSON.stringify(k)}:${canonico((o as any)[k])}`).join(',')}}`;
  return JSON.stringify(o);
}
export function hashFNV(s: string) {
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < s.length; i++) { h ^= BigInt(s.charCodeAt(i)); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; }
  return h.toString(16).padStart(16, '0');
}
/** Política de alçada: quantas aprovações cada valor exige (configurável por organização). */
export function aprovacoesExigidas(valor: number, alcadas = { dupla: 1000000 /* R$ 10 mil */ }) { return valor >= alcadas.dupla ? 2 : 1; }

// ---------------------------------------------------------------- recorrências
/** Detecta assinaturas/despesas recorrentes no extrato: mesma contraparte, valor parecido, intervalo ~mensal. */
export function detectarRecorrencias(movs: Movimento[]) {
  const grupos = new Map<string, Movimento[]>();
  for (const m of movs.filter((x) => x.valor < 0)) {
    const k = normalizar(m.descricao).split(' ').slice(0, 2).join(' ');
    grupos.set(k, [...(grupos.get(k) ?? []), m]);
  }
  const out: { chave: string; descricao: string; valorMedio: number; ocorrencias: number; reajuste: number }[] = [];
  for (const [k, ms] of grupos) {
    if (ms.length < 2) continue;
    const ord = [...ms].sort((a, b) => a.data.localeCompare(b.data));
    const intervalos = ord.slice(1).map((m, i) => diffDias(m.data, ord[i].data));
    if (!intervalos.every((d) => d >= 25 && d <= 35)) continue;
    const vals = ord.map((m) => Math.abs(m.valor));
    const reajuste = vals.length >= 2 ? Math.round(((vals.at(-1)! - vals.at(-2)!) / vals.at(-2)!) * 1000) / 10 : 0;
    out.push({ chave: k, descricao: ord.at(-1)!.descricao, valorMedio: Math.round(vals.reduce((s, v) => s + v, 0) / vals.length), ocorrencias: ms.length, reajuste });
  }
  return out;
}

// ---------------------------------------------------------------- diretor financeiro virtual
export function gerarInsights(a: {
  hoje: string; projecao30: Projecao; projecao90?: Projecao; receber: ContaReceber[]; pagar: ContaPagar[]; recorrentes: Recorrente[]; dda: BoletoDDA[];
  saldoTotal: number; despesaMediaMensal: number; naoCategorizados: number; pendentesConciliacao: number;
}): Insight[] {
  const out: Insight[] = [];
  const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  if (a.projecao30.menorSaldo.valor < 0) {
    out.push({ id: 'caixa-negativo', severidade: 'critico', titulo: `Caixa fica negativo em ${a.projecao30.menorSaldo.data.slice(8, 10)}/${a.projecao30.menorSaldo.data.slice(5, 7)}`, texto: `O menor saldo previsto é ${brl(a.projecao30.menorSaldo.valor)}. Antecipe recebíveis ou renegocie vencimentos dessa semana.`, acao: { rotulo: 'Ver fluxo de caixa', rota: 'fluxo' }, impacto: -a.projecao30.menorSaldo.valor });
  }
  if (a.projecao30.menorSaldo.valor >= 0 && a.projecao90 && a.projecao90.menorSaldo.valor < 0) {
    out.push({ id: 'caixa-90', severidade: 'atencao', titulo: `Receita contratada não cobre os próximos 90 dias`, texto: `Sem novos contratos, o saldo realista fica negativo a partir de ${a.projecao90.pontos.find((p) => p.saldo < 0)!.data.split('-').reverse().join('/')}. Antecipe renovações ou lance as propostas fechadas.`, acao: { rotulo: 'Ver fluxo de 90 dias', rota: 'fluxo' }, impacto: -a.projecao90.menorSaldo.valor });
  }
  const vencidos = a.receber.filter((r) => r.status !== 'pago' && r.status !== 'cancelado' && r.vencimento < a.hoje);
  if (vencidos.length) {
    const tot = vencidos.reduce((s, r) => s + r.valor - r.valorRecebido, 0);
    out.push({ id: 'inadimplencia', severidade: 'atencao', titulo: `${vencidos.length} recebíveis vencidos somam ${brl(tot)}`, texto: `O maior é de ${[...vencidos].sort((x, y) => y.valor - x.valor)[0].clienteNome}. A régua já está cobrando; considere ligar para os acima de 30 dias.`, acao: { rotulo: 'Abrir contas a receber', rota: 'receber' }, impacto: tot });
  }
  const quebradas = a.receber.filter((r) => r.previsoes.some((p) => p.cumprida === false));
  if (quebradas.length) out.push({ id: 'promessas', severidade: 'atencao', titulo: `${quebradas.length} promessa(s) de pagamento não cumprida(s)`, texto: quebradas.map((q) => q.clienteNome).join(', ') + '.', acao: { rotulo: 'Ver cobranças', rota: 'receber' } });
  const ociosas = a.recorrentes.filter((r) => r.ativa && r.tipo === 'assinatura' && r.usoUltimos30d === 'baixo');
  if (ociosas.length) {
    const eco = ociosas.reduce((s, r) => s + (r.frequencia === 'anual' ? r.valor / 12 : r.valor), 0);
    out.push({ id: 'assinaturas', severidade: 'oportunidade', titulo: `Economize ${brl(eco)}/mês em assinaturas pouco usadas`, texto: ociosas.map((o) => o.descricao).join(', ') + ' tiveram pouco uso nos últimos 30 dias.', acao: { rotulo: 'Revisar assinaturas', rota: 'recorrentes' }, impacto: eco });
  }
  const reaj = a.recorrentes.filter((r) => (r.reajusteDetectado ?? 0) >= 10);
  for (const r of reaj) out.push({ id: `reajuste-${r.id}`, severidade: 'info', titulo: `${r.descricao} subiu ${r.reajusteDetectado}%`, texto: 'Reajuste detectado na última cobrança. Vale renegociar ou comparar alternativas.', acao: { rotulo: 'Ver recorrências', rota: 'recorrentes' } });
  const suspeitos = a.dda.filter((b) => b.status === 'novo' && b.alerta);
  if (suspeitos.length) out.push({ id: 'dda', severidade: 'critico', titulo: `${suspeitos.length} boleto(s) DDA com alerta`, texto: suspeitos[0].alerta!, acao: { rotulo: 'Revisar DDA', rota: 'dda' } });
  const folga = a.saldoTotal - a.despesaMediaMensal * 3;
  if (a.despesaMediaMensal > 0 && folga > 0 && a.projecao30.menorSaldo.valor > a.despesaMediaMensal) out.push({ id: 'aplicar', severidade: 'oportunidade', titulo: `${brl(folga)} acima da reserva de 3 meses`, texto: 'Esse valor pode ir para uma aplicação de liquidez diária sem afetar a operação. Decisão sua; não é recomendação de investimento.', impacto: folga });
  if (a.naoCategorizados) out.push({ id: 'categorizar', severidade: 'info', titulo: `${a.naoCategorizados} lançamentos sem categoria`, texto: 'Revise para que a DRE e as metas fiquem corretas.', acao: { rotulo: 'Categorizar', rota: 'extrato' } });
  if (a.pendentesConciliacao) out.push({ id: 'conciliar', severidade: 'info', titulo: `${a.pendentesConciliacao} sugestões de conciliação`, texto: 'Confirme os pares encontrados no extrato.', acao: { rotulo: 'Conciliar', rota: 'conciliacao' } });
  const ordem = { critico: 0, atencao: 1, oportunidade: 2, info: 3 };
  return out.sort((x, y) => ordem[x.severidade] - ordem[y.severidade]);
}
