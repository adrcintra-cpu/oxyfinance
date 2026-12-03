/**
 * Estado da aplicação. No modo demonstrativo tudo vive aqui (memória do navegador).
 * No modo real, as mesmas ações chamam /api (ver lib/api.ts) e o estado é recarregado do Supabase.
 * REGRA: nenhuma ação desta camada move dinheiro. Pagamentos e cobranças só mudam de estado depois
 * de uma aprovação humana registrada, e mesmo assim, em desenvolvimento, apenas no sandbox.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import * as D from '../demo/data';
import { aprovacoesExigidas, canonico, categorizar as sugerirCategoria, conciliar, extrairPrevisao, hashFNV, interromperCobrancas } from './engine';
import type {
  Aprovacao, BoletoDDA, Cartao, Categoria, Cobranca, ContaBancaria, ContaPagar, ContaReceber, ConsentimentoBancario, Contraparte, Empresa,
  EnvioCobranca, EventoAuditoria, Integracao, Meta, Movimento, Recorrente, Regua,
} from './types';
import { brl, dataBr } from './format';
import { supabase } from './supabase';
import { api } from './api';

export interface Estado {
  empresas: Empresa[]; categorias: Categoria[]; contrapartes: Contraparte[]; consentimentos: ConsentimentoBancario[]; contas: ContaBancaria[];
  movimentos: Movimento[]; pagar: ContaPagar[]; receber: ContaReceber[]; cobrancas: Cobranca[]; reguas: Regua[]; envios: EnvioCobranca[];
  dda: BoletoDDA[]; cartoes: Cartao[]; recorrentes: Recorrente[]; metas: Meta[]; aprovacoes: Aprovacao[]; auditoria: EventoAuditoria[];
  integracoes: Integracao[]; notasPendentes: NotaPendente[];
}
export interface NotaPendente { id: string; companyId: string; numero: number; cliente: string; clienteId: string; valor: number; liquido: number; emitidaEm: string; competencia: string; retencoes: number; ambiente?: 'homologacao' | 'producao' }
interface Toast { id: number; texto: string; tipo?: 'ok' | 'erro' | 'info' }

const inicial = (): Estado => ({
  empresas: D.EMPRESAS, categorias: D.CATEGORIAS, contrapartes: D.CONTRAPARTES, consentimentos: D.CONSENTIMENTOS, contas: D.CONTAS, movimentos: D.MOVIMENTOS,
  pagar: D.PAGAR, receber: D.RECEBER, cobrancas: D.COBRANCAS, reguas: D.REGUAS, envios: D.ENVIOS, dda: D.DDA, cartoes: D.CARTOES, recorrentes: D.RECORRENTES,
  metas: D.METAS, aprovacoes: D.APROVACOES, auditoria: D.AUDITORIA, integracoes: D.INTEGRACOES, notasPendentes: D.NOTAS_OXYFISCAL,
});

function useAcoes(set: React.Dispatch<React.SetStateAction<Estado>>, usuario: string, toast: (t: string, tipo?: Toast['tipo']) => void, empresaId: string) {
  const agora = () => new Date().toISOString().slice(0, 16);
  const audit = (s: Estado, acao: string, entidade: string, entidadeId?: string, detalhe?: string, quem = usuario): Estado =>
    ({ ...s, auditoria: [{ id: `au-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, em: agora(), usuario: quem, acao, entidade, entidadeId, detalhe }, ...s.auditoria] });

  const baixarReceber = (s: Estado, id: string, origem: string): Estado => {
    const r = s.receber.find((x) => x.id === id);
    if (!r || r.status === 'pago') return s;
    let n: Estado = {
      ...s,
      receber: s.receber.map((x) => x.id === id ? { ...x, status: 'pago', valorRecebido: x.valor, recebidoEm: D.HOJE, previsoes: x.previsoes.map((p) => ({ ...p, cumprida: p.cumprida ?? true })) } : x),
      cobrancas: s.cobrancas.map((c) => c.receberId === id ? { ...c, status: 'paga', pagaEm: D.HOJE } : c),
      envios: interromperCobrancas(s.envios, id, `Pagamento confirmado (${origem})`),
    };
    const parados = n.envios.filter((e) => e.receberId === id && e.status === 'interrompido').length;
    n = audit(n, 'confirmou pagamento e interrompeu a régua', 'receber', id, `${r.clienteNome} · ${brl(r.valor)} · ${origem} · ${parados} envio(s) cancelado(s)`, origem.startsWith('webhook') ? 'Sistema' : usuario);
    return n;
  };

  return {
    aprovar: (apvId: string) => set((s) => {
      const a = s.aprovacoes.find((x) => x.id === apvId);
      if (!a || a.status !== 'pendente') return s;
      if (a.aprovadores.some((p) => p.usuario === usuario)) { toast('Você já aprovou. Falta outra pessoa (dupla aprovação).', 'info'); return s; }
      const aprovadores = [...a.aprovadores, { usuario, em: agora(), decisao: 'aprovada' as const }];
      const completa = aprovadores.length >= a.exigidos;
      let n: Estado = { ...s, aprovacoes: s.aprovacoes.map((x) => x.id === apvId ? { ...x, aprovadores, status: completa ? 'aprovada' : 'pendente' } : x) };
      n = audit(n, completa ? 'aprovou' : `aprovou (${aprovadores.length} de ${a.exigidos})`, 'aprovacao', apvId, a.resumo);
      if (completa) {
        if (a.tipo === 'pagamento') n = { ...n, pagar: n.pagar.map((p) => p.id === a.referenciaId ? { ...p, status: 'agendado' } : p) };
        if (a.tipo === 'cobranca') n = { ...n, cobrancas: n.cobrancas.map((c) => c.id === a.referenciaId ? { ...c, status: 'emitida', externoId: `pay_sandbox_${Date.now() % 10000}`, emitidaEm: D.HOJE, urlFatura: 'https://sandbox.asaas.com/i/demo', pixCopiaECola: '00020126580014br.gov.bcb.pix0136sandbox-demo', linhaDigitavel: '46191.11002 00000.000000 00980.000017 1 00000000980000' } : c) };
        if (a.tipo === 'envio_cobranca') n = { ...n, envios: n.envios.map((e) => e.id === a.referenciaId ? { ...e, status: 'agendado' } : e) };
        toast(a.tipo === 'pagamento' ? 'Aprovado. Pagamento agendado no sandbox (nenhum dinheiro foi movido).' : 'Aprovado e executado no sandbox.');
      } else toast(`Aprovação registrada (${aprovadores.length} de ${a.exigidos}).`);
      return n;
    }),
    rejeitar: (apvId: string, motivo: string) => set((s) => {
      const a = s.aprovacoes.find((x) => x.id === apvId);
      if (!a) return s;
      let n: Estado = { ...s, aprovacoes: s.aprovacoes.map((x) => x.id === apvId ? { ...x, status: 'rejeitada', motivo, aprovadores: [...x.aprovadores, { usuario, em: agora(), decisao: 'rejeitada' }] } : x) };
      if (a.tipo === 'pagamento') n = { ...n, pagar: n.pagar.map((p) => p.id === a.referenciaId ? { ...p, status: 'aberto', aprovacaoId: undefined } : p) };
      if (a.tipo === 'cobranca') n = { ...n, cobrancas: n.cobrancas.map((c) => c.id === a.referenciaId ? { ...c, status: 'rascunho' } : c) };
      toast('Rejeitado e registrado na auditoria.', 'info');
      return audit(n, 'rejeitou', 'aprovacao', apvId, `${a.resumo} · motivo: ${motivo}`);
    }),
    solicitarPagamento: (pagarId: string) => set((s) => {
      const p = s.pagar.find((x) => x.id === pagarId);
      if (!p) return s;
      const payload = { pagarId, valor: p.valor, favorecido: p.fornecedorNome, vencimento: p.vencimento, codigoBarras: p.codigoBarras ?? null };
      const apv: Aprovacao = { id: `apv-${Date.now()}`, companyId: p.companyId, tipo: 'pagamento', referenciaId: pagarId, resumo: `${p.descricao} · ${p.fornecedorNome}`, valor: p.valor, solicitadoPor: usuario, solicitadoEm: agora(), status: 'pendente', hash: hashFNV(canonico(payload)), aprovadores: [], exigidos: aprovacoesExigidas(p.valor) };
      toast(apv.exigidos > 1 ? 'Enviado para dupla aprovação (valor acima de R$ 10 mil).' : 'Enviado para aprovação.');
      return audit({ ...s, aprovacoes: [apv, ...s.aprovacoes], pagar: s.pagar.map((x) => x.id === pagarId ? { ...x, status: 'aguardando_aprovacao', aprovacaoId: apv.id } : x) }, 'solicitou aprovação', 'pagamento', pagarId, `${brl(p.valor)} · ${p.fornecedorNome}`);
    }),
    confirmarPagamento: (receberId: string, origem = 'baixa manual') => { set((s) => baixarReceber(s, receberId, origem)); toast('Pagamento confirmado. Cobranças futuras foram interrompidas.'); },
    simularWebhook: (receberId: string) => { set((s) => baixarReceber(s, receberId, 'webhook Asaas sandbox · PAYMENT_RECEIVED')); toast('Webhook recebido: pagamento confirmado e régua interrompida.'); },
    registrarPrevisao: (receberId: string, data: string, fonte: 'manual' | 'cliente_whatsapp' | 'cliente_email' | 'ia', obs?: string) => set((s) => {
      const r = s.receber.find((x) => x.id === receberId)!;
      const n = { ...s, receber: s.receber.map((x) => x.id === receberId ? { ...x, previsoes: [...x.previsoes.map((p) => (p.cumprida === undefined && p.data < D.HOJE ? { ...p, cumprida: false } : p)), { id: `pv-${Date.now()}`, data, registradaEm: D.HOJE, fonte, observacao: obs }] } : x) };
      toast(`Previsão registrada: ${dataBr(data)}. O fluxo de caixa foi atualizado.`);
      return audit(n, 'registrou previsão de pagamento', 'receber', receberId, `${r.clienteNome} · ${dataBr(data)}${obs ? ` · ${obs}` : ''}`);
    }),
    respostaCliente: (receberId: string, texto: string) => {
      const data = extrairPrevisao(texto, D.HOJE);
      set((s) => {
        const r = s.receber.find((x) => x.id === receberId)!;
        let n: Estado = { ...s, envios: [{ id: `env-${Date.now()}`, receberId, etapaId: 'resposta', canal: 'whatsapp', agendadoPara: agora(), status: 'respondido', resposta: texto, mensagem: '(resposta do cliente)', sandbox: true }, ...s.envios] };
        if (data) {
          n = { ...n, receber: n.receber.map((x) => x.id === receberId ? { ...x, previsoes: [...x.previsoes, { id: `pv-${Date.now()}`, data, registradaEm: D.HOJE, fonte: 'cliente_whatsapp', observacao: `"${texto}"` }] } : x) };
          n = audit(n, 'registrou previsão de pagamento', 'receber', receberId, `${r.clienteNome}: "${texto}" → ${dataBr(data)}`, 'Agente OxyFinance');
        }
        return n;
      });
      toast(data ? `IA entendeu a promessa: ${dataBr(data)}. Régua pausada até lá.` : 'Resposta registrada. Sem data clara: o agente vai perguntar de novo.', data ? 'ok' : 'info');
    },
    categorizar: (movId: string, catId: string) => set((s) => audit({ ...s, movimentos: s.movimentos.map((m) => m.id === movId ? { ...m, categoriaId: catId, categoriaOrigem: 'manual', confianca: 1 } : m) }, 'categorizou', 'movimento', movId, s.categorias.find((c) => c.id === catId)?.nome)),
    autoCategorizar: () => set((s) => {
      let q = 0;
      const movimentos = s.movimentos.map((m) => {
        if (m.categoriaId || m.companyId !== empresaId) return m;
        const sug = sugerirCategoria(m.descricao, m.valor, s.categorias, s.movimentos);
        if (!sug) return m;
        q++;
        return { ...m, categoriaId: sug.categoriaId, categoriaOrigem: sug.origem, confianca: sug.confianca };
      });
      toast(q ? `${q} lançamento(s) categorizados. Revise os de baixa confiança.` : 'Nada novo para categorizar com segurança. A IA analisa o restante no servidor.', q ? 'ok' : 'info');
      return audit({ ...s, movimentos }, 'categorização automática', 'movimento', undefined, `${q} lançamentos`, 'Agente OxyFinance');
    }),
    conciliarPar: (movId: string, tipo: 'pagar' | 'receber', tituloId: string, score: number, metodo: 'automatico' | 'manual' = 'manual') => set((s) => {
      let n: Estado = { ...s, movimentos: s.movimentos.map((m) => m.id === movId ? { ...m, conciliadoCom: { tipo, id: tituloId, metodo, score } } : m) };
      if (tipo === 'receber') n = baixarReceber(n, tituloId, 'conciliação bancária');
      else n = { ...n, pagar: n.pagar.map((p) => p.id === tituloId ? { ...p, status: 'pago', pagoEm: D.HOJE } : p) };
      return audit(n, 'conciliou', 'movimento', movId, `${tipo} ${tituloId} · score ${score}`);
    }),
    conciliarAutomatico: () => set((s) => {
      const docs = Object.fromEntries(s.contrapartes.map((c) => [c.id, c.documento ?? '']));
      const pares = conciliar(s.movimentos.filter((m) => m.companyId === empresaId), s.pagar.filter((p) => p.companyId === empresaId), s.receber.filter((r) => r.companyId === empresaId), docs).filter((p) => p.automatico);
      let n = s;
      for (const p of pares) {
        n = { ...n, movimentos: n.movimentos.map((m) => m.id === p.movimentoId ? { ...m, conciliadoCom: { tipo: p.tipo, id: p.tituloId, metodo: 'automatico', score: p.score } } : m) };
        n = p.tipo === 'receber' ? baixarReceber(n, p.tituloId, 'conciliação automática') : { ...n, pagar: n.pagar.map((x) => x.id === p.tituloId ? { ...x, status: 'pago', pagoEm: D.HOJE } : x) };
      }
      toast(pares.length ? `${pares.length} conciliação(ões) automática(s) com alta confiança.` : 'Nenhum par com confiança suficiente. Revise as sugestões.', pares.length ? 'ok' : 'info');
      return audit(n, 'conciliação automática', 'movimento', undefined, `${pares.length} pares`, 'Agente OxyFinance');
    }),
    importarNota: (nfId: string) => set((s) => {
      const nf = s.notasPendentes.find((x) => x.id === nfId);
      if (!nf) return s;
      const id = `rc-${Date.now()}`, cobId = `cob-${Date.now()}`, apvId = `apv-${Date.now()}`;
      const venc = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
      const r: ContaReceber = { id, companyId: empresaId, clienteId: nf.clienteId, clienteNome: nf.cliente, descricao: `NFS-e nº ${nf.numero}`, valor: nf.liquido, valorRecebido: 0, vencimento: venc, competencia: nf.competencia, categoriaId: 'c-serv', status: 'aberto', origem: 'oxyfiscal', notaFiscal: { id: nf.id, numero: nf.numero }, cobrancaId: cobId, reguaId: 'rg-padrao', previsoes: [] };
      const c: Cobranca = { id: cobId, receberId: id, provedor: 'asaas', ambiente: 'sandbox', meio: 'boleto_pix', valor: nf.liquido, vencimento: venc, status: 'aguardando_aprovacao', multaPct: 2, jurosMesPct: 1 };
      const a: Aprovacao = { id: apvId, companyId: empresaId, tipo: 'cobranca', referenciaId: cobId, resumo: `Emitir boleto + PIX · NFS-e nº ${nf.numero} · ${nf.cliente}`, valor: nf.liquido, solicitadoPor: usuario, solicitadoEm: agora(), status: 'pendente', hash: hashFNV(canonico({ cobId, valor: nf.liquido, venc })), aprovadores: [], exigidos: 1 };
      toast(`NFS-e nº ${nf.numero} virou conta a receber pelo valor líquido (${brl(nf.liquido)}). Cobrança aguardando aprovação.`);
      return audit({ ...s, receber: [r, ...s.receber], cobrancas: [c, ...s.cobrancas], aprovacoes: [a, ...s.aprovacoes], notasPendentes: s.notasPendentes.filter((x) => x.id !== nfId) }, 'importou nota do OxyFiscal', 'receber', id, `NFS-e nº ${nf.numero} · líquido ${brl(nf.liquido)} (retenções ${brl(nf.retencoes)})`);
    }),
    ddaImportar: (id: string) => set((s) => {
      const b = s.dda.find((x) => x.id === id)!;
      const p: ContaPagar = { id: `pg-${Date.now()}`, companyId: b.companyId, descricao: `Boleto DDA · ${b.beneficiario}`, fornecedorNome: b.beneficiario, categoriaId: sugerirCategoria(b.beneficiario, -1, s.categorias)?.categoriaId ?? 'c-sw', valor: b.valor, vencimento: b.vencimento, competencia: b.vencimento.slice(0, 7), status: 'aberto', origem: 'dda', codigoBarras: b.linhaDigitavel };
      toast('Boleto lançado em contas a pagar. Pagamento só após aprovação.');
      return audit({ ...s, pagar: [p, ...s.pagar], dda: s.dda.map((x) => x.id === id ? { ...x, status: 'importado', pagarId: p.id } : x) }, 'importou boleto DDA', 'dda', id, `${b.beneficiario} · ${brl(b.valor)}`);
    }),
    ddaIgnorar: (id: string, suspeito = false) => set((s) => audit({ ...s, dda: s.dda.map((x) => x.id === id ? { ...x, status: suspeito ? 'suspeito' : 'ignorado' } : x) }, suspeito ? 'marcou boleto como suspeito' : 'ignorou boleto DDA', 'dda', id)),
    sincronizar: (contaId: string) => { set((s) => audit({ ...s, contas: s.contas.map((c) => c.id === contaId ? { ...c, ultimaSincronizacao: agora() } : c) }, 'sincronizou extrato', 'conta', contaId, 'Pluggy sandbox', 'Sistema')); toast('Extrato sincronizado (sandbox).'); },
    revogarConsentimento: (id: string) => { set((s) => audit({ ...s, consentimentos: s.consentimentos.map((c) => c.id === id ? { ...c, status: 'revogado' } : c) }, 'revogou consentimento Open Finance', 'consentimento', id)); toast('Consentimento revogado. Nenhum dado novo será coletado desta instituição.', 'info'); },
    conectarBanco: (instituicao: string, tipo: 'pf' | 'pj', escopos: ConsentimentoBancario['escopos']) => set((s) => {
      const id = `cons-${Date.now()}`;
      const emp = s.empresas.find((e) => e.id === empresaId)!;
      const venc = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
      toast(`${instituicao} conectado (sandbox Pluggy). Consentimento válido por 12 meses.`);
      return audit({
        ...s,
        consentimentos: [{ id, companyId: empresaId, provedor: 'pluggy', itemId: `sandbox-${id}`, instituicao: `${instituicao} (sandbox)`, titularDocumento: emp.cnpj, titularTipo: tipo, escopos, concedidoEm: D.HOJE, expiraEm: venc, status: 'ativo', concedidoPor: usuario }, ...s.consentimentos],
        contas: [...s.contas, { id: `cc-${Date.now()}`, companyId: empresaId, consentimentoId: id, banco: instituicao, codigoBanco: '000', agencia: '0001', numero: 'sandbox', tipo: 'corrente', titularTipo: tipo, apelido: `${instituicao} ${tipo.toUpperCase()}`, saldo: 1000000, saldoEm: D.HOJE, cor: '#22d3ee', ultimaSincronizacao: agora() }],
      }, 'concedeu consentimento Open Finance', 'consentimento', id, `${instituicao} · ${escopos.join(', ')} · 12 meses`);
    }),
    alternarRecorrente: (id: string) => set((s) => audit({ ...s, recorrentes: s.recorrentes.map((r) => r.id === id ? { ...r, ativa: !r.ativa } : r) }, 'alterou recorrência', 'recorrente', id)),
    salvarRegua: (r: Regua) => set((s) => audit({ ...s, reguas: s.reguas.map((x) => x.id === r.id ? r : x) }, 'editou régua de cobrança', 'regua', r.id, `${r.etapas.length} etapas`)),
    pausarEnvio: (envioId: string) => set((s) => audit({ ...s, envios: s.envios.map((e) => e.id === envioId ? { ...e, status: 'interrompido', motivoInterrupcao: 'Pausado manualmente' } : e) }, 'pausou envio de cobrança', 'envio', envioId)),
  };
}

type Acoes = ReturnType<typeof useAcoes>;
interface Ctx extends Acoes {
  estado: Estado; empresa: Empresa; empresas: Empresa[]; setEmpresaId: (id: string) => void;
  usuario: Usuario; sair: () => void; modoReal: boolean; toasts: Toast[]; toast: (t: string, tipo?: Toast['tipo']) => void;
}
const C = createContext<Ctx | null>(null);

export interface Usuario { nome: string; papel: string; id?: string }

export function AppProvider({ children, usuario = { nome: 'André Cintra', papel: 'dono' }, sair = () => {}, modoReal = false, inicial: estadoInicial, recarregar }: {
  children: ReactNode; usuario?: Usuario; sair?: () => void; modoReal?: boolean; inicial?: Estado; recarregar?: () => Promise<Estado>;
}) {
  const [estado, set] = useState<Estado>(() => estadoInicial ?? inicial());
  const [empresaId, setEmpresaIdRaw] = useState(() => {
    const ids = (estadoInicial ?? inicial()).empresas.map((e) => e.id);
    try { const s = localStorage.getItem('oxyfinance.empresa'); if (s && ids.includes(s)) return s; } catch { /* */ }
    return ids[0] ?? '';
  });
  const setEmpresaId = (id: string) => { setEmpresaIdRaw(id); try { localStorage.setItem('oxyfinance.empresa', id); } catch { /* sem armazenamento */ } };
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = useCallback((texto: string, tipo: Toast['tipo'] = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, texto, tipo }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4800);
  }, []);
  const demo = useAcoes(set, usuario.nome, toast, empresaId);
  const acoes = modoReal && recarregar ? acoesReais(demo, { set, toast, recarregar, empresaId, estado }) : demo;
  const empresa = estado.empresas.find((e) => e.id === empresaId) ?? estado.empresas[0];
  return <C.Provider value={{ ...acoes, estado, empresa, empresas: estado.empresas, setEmpresaId, usuario, sair, modoReal, toasts, toast }}>{children}</C.Provider>;
}

/**
 * Modo real: cada ação chama o servidor (/api) ou grava direto no Supabase quando o RLS permite,
 * e depois recarrega o estado. Ações que dependem de provedores ainda sem credenciais avisam e não fazem nada.
 */
function acoesReais(demo: Acoes, c: { set: React.Dispatch<React.SetStateAction<Estado>>; toast: (t: string, tipo?: Toast['tipo']) => void; recarregar: () => Promise<Estado>; empresaId: string; estado: Estado }): Acoes {
  const fin = () => supabase.schema('finance');
  const rodar = (fn: () => Promise<unknown>, ok?: string) => {
    fn().then(async () => { c.set(await c.recarregar()); if (ok) c.toast(ok); }).catch((e: Error) => c.toast(e.message, 'erro'));
  };
  const semProvedor = (nome: string) => () => c.toast(`${nome} ainda não está configurado. Disponível depois de cadastrar as credenciais de teste.`, 'info');
  return {
    ...demo,
    aprovar: (id: string) => rodar(async () => {
      const r = await api.decidir(id, 'aprovada');
      const a = c.estado.aprovacoes.find((x) => x.id === id);
      if (r.status === 'aprovada' && r.token && a?.tipo === 'cobranca') await api.emitirCobranca(a.referenciaId, r.token);
    }, 'Aprovação registrada.'),
    rejeitar: (id: string, motivo: string) => rodar(() => api.decidir(id, 'rejeitada', motivo), 'Rejeitado e registrado na auditoria.'),
    solicitarPagamento: (id: string) => rodar(() => api.solicitarAprovacao(c.empresaId, 'pagamento', id), 'Enviado para aprovação.'),
    confirmarPagamento: (id: string) => rodar(() => api.baixar(id), 'Pagamento confirmado. Cobranças futuras interrompidas.'),
    registrarPrevisao: (id: string, data: string, _f: unknown, obs?: string) => rodar(() => api.previsao(id, data, obs), 'Previsão registrada.'),
    importarNota: (id: string) => rodar(() => api.importarNota(c.empresaId, id), 'Nota importada. A cobrança aguarda aprovação.'),
    categorizar: (movId: string, catId: string) => rodar(async () => { const { error } = await fin().from('transactions').update({ category_id: catId, categoria_origem: 'manual', confianca: 1 }).eq('id', movId); if (error) throw new Error(error.message); }),
    conciliarPar: (movId: string, tipo: 'pagar' | 'receber', tituloId: string, score: number) => rodar(async () => {
      const { error } = await fin().from('transactions').update({ conciliado_tipo: tipo, conciliado_id: tituloId, conciliado_metodo: 'manual', conciliado_score: score }).eq('id', movId);
      if (error) throw new Error(error.message);
      if (tipo === 'receber') await api.baixar(tituloId);
      else { const r = await fin().from('payables').update({ status: 'pago', pago_em: new Date().toISOString().slice(0, 10) }).eq('id', tituloId); if (r.error) throw new Error(r.error.message); }
    }, 'Conciliado.'),
    conciliarAutomatico: () => {
      api.conciliar(c.empresaId).then(async ({ conciliados }) => {
        c.set(await c.recarregar());
        c.toast(conciliados ? `${conciliados} conciliação(ões) automática(s) com alta confiança.` : 'Nenhum par com confiança suficiente. Confirme as sugestões abaixo.', conciliados ? 'ok' : 'info');
      }).catch((e: Error) => c.toast(e.message, 'erro'));
    },
    autoCategorizar: () => rodar(async () => {
      // Regras e histórico (motor) gravados no banco; a IA entra no servidor para o que sobrar (próxima etapa).
      const cats = c.estado.categorias;
      const movs = c.estado.movimentos.filter((m) => m.companyId === c.empresaId && !m.categoriaId);
      let q = 0;
      for (const m of movs) {
        const s = sugerirCategoria(m.descricao, m.valor, cats, c.estado.movimentos);
        if (!s) continue;
        const { error } = await fin().from('transactions').update({ category_id: s.categoriaId, categoria_origem: s.origem, confianca: s.confianca }).eq('id', m.id);
        if (!error) q++;
      }
      c.toast(q ? `${q} lançamento(s) categorizados pelas regras e pelo seu histórico.` : 'Nenhum lançamento reconhecido pelas regras. Categorize à mão: o sistema aprende com as suas escolhas.', q ? 'ok' : 'info');
    }),
    alternarRecorrente: (id: string) => rodar(async () => { const r = c.estado.recorrentes.find((x) => x.id === id); const { error } = await fin().from('recurring').update({ ativa: !r?.ativa }).eq('id', id); if (error) throw new Error(error.message); }),
    salvarRegua: (r: Regua) => rodar(async () => {
      const linha = { company_id: c.empresaId, nome: r.nome, padrao: true, ativa: r.ativa, horario: r.horario, dias_uteis: r.diasUteis, etapas: r.etapas };
      const { error } = r.id.startsWith('rg-') ? await fin().from('dunning_rules').insert(linha) : await fin().from('dunning_rules').update(linha).eq('id', r.id);
      if (error) throw new Error(error.message);
    }, 'Régua salva.'),
    ddaIgnorar: (id: string, suspeito = false) => rodar(async () => { const { error } = await fin().from('dda_boletos').update({ status: suspeito ? 'suspeito' : 'ignorado' }).eq('id', id); if (error) throw new Error(error.message); }),
    revogarConsentimento: (id: string) => rodar(() => api.revogar(c.empresaId, id), 'Consentimento revogado.'),
    conectarBanco: (_inst: string, _tipo: 'pf' | 'pj', escopos: ConsentimentoBancario['escopos']) => {
      // Pluggy Connect: o token sai do servidor; a pessoa escolhe o banco e autoriza na tela da Pluggy (o OxyFinance não vê a senha).
      api.conectarBanco(c.empresaId).then(async ({ connectToken }) => {
        const { PluggyConnect } = await import('pluggy-connect-sdk');
        new PluggyConnect({
          connectToken, includeSandbox: true,
          onSuccess: ({ item }: { item: { id: string } }) => rodar(() => api.registrarBanco(c.empresaId, item.id, escopos), 'Banco conectado. Extrato importado.'),
          onError: (e: { message?: string }) => c.toast(e?.message ?? 'A conexão com o banco não foi concluída.', 'erro'),
        }).init();
      }).catch((e: Error) => c.toast(e.message, 'erro'));
    },
    sincronizar: (contaId: string) => {
      const conta = c.estado.contas.find((x) => x.id === contaId);
      const item = c.estado.consentimentos.find((x) => x.id === conta?.consentimentoId)?.itemId;
      if (!item) return c.toast('Esta conta não está ligada a um consentimento Open Finance.', 'info');
      rodar(() => api.sincronizar(c.empresaId, item), 'Extrato sincronizado.');
    },
    simularWebhook: semProvedor('O Asaas'),
    respostaCliente: semProvedor('O WhatsApp'),
    pausarEnvio: semProvedor('O envio de mensagens'),
    ddaImportar: semProvedor('O DDA (Kobana)'),
  } as Acoes;
}

export const useApp = () => { const c = useContext(C); if (!c) throw new Error('AppProvider ausente'); return c; };

/** Isolamento por empresa: tudo o que a tela vê passa por aqui (no servidor, o mesmo papel é do RLS). */
export function useEmpresaData() {
  const { estado: s, empresa } = useApp();
  return useMemo(() => {
    const id = empresa.id;
    const contas = s.contas.filter((c) => c.companyId === id);
    const contasIds = new Set(contas.map((c) => c.id));
    const receber = s.receber.filter((r) => r.companyId === id);
    const recIds = new Set(receber.map((r) => r.id));
    const cobrancas = s.cobrancas.filter((c) => recIds.has(c.receberId));
    return {
      contas, consentimentos: s.consentimentos.filter((c) => c.companyId === id),
      movimentos: s.movimentos.filter((m) => m.companyId === id && contasIds.has(m.contaId)),
      pagar: s.pagar.filter((p) => p.companyId === id), receber, cobrancas,
      envios: s.envios.filter((e) => recIds.has(e.receberId)), reguas: s.reguas.filter((r) => r.companyId === id || r.padrao),
      dda: s.dda.filter((b) => b.companyId === id), cartoes: s.cartoes.filter((c) => c.companyId === id),
      recorrentes: s.recorrentes.filter((r) => r.companyId === id), metas: s.metas.filter((m) => m.companyId === id),
      aprovacoes: s.aprovacoes.filter((a) => a.companyId === id), contrapartes: s.contrapartes.filter((c) => c.companyId === id),
      categorias: s.categorias, auditoria: s.auditoria, integracoes: s.integracoes, notasPendentes: s.notasPendentes.filter((n) => n.companyId === id),
      saldoTotal: contas.filter((c) => c.tipo !== 'cartao').reduce((t, c) => t + c.saldo, 0),
    };
  }, [s, empresa.id]);
}
