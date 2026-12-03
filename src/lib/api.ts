/**
 * Cliente HTTP das funções /api (Vercel). No modo demonstrativo (VITE_DEMO=1 ou sem Supabase)
 * a interface usa só o estado local de store.tsx.
 */
import type { RespostaAgente } from '../demo/agent';

declare const __OXY_DEMO__: boolean | undefined;
const env = (import.meta as any).env ?? {};
export const MODO_DEMO: boolean = typeof __OXY_DEMO__ !== 'undefined' ? __OXY_DEMO__ : env.VITE_DEMO === '1' || !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY;

let tokenProvider: () => Promise<string | null> = async () => null;
export const setTokenProvider = (fn: () => Promise<string | null>) => { tokenProvider = fn; };

async function call<T>(path: string, json?: unknown, method = json === undefined ? 'GET' : 'POST'): Promise<T> {
  const token = await tokenProvider();
  const res = await fetch(`/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: json === undefined ? undefined : JSON.stringify(json) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.erro ?? `Erro ${res.status}`);
  return body as T;
}

export const api = {
  chat: (empresaId: string, mensagem: string) => call<RespostaAgente>('/ai', { acao: 'chat', empresaId, mensagem }),
  conectarBanco: (empresaId: string) => call<{ connectToken: string }>('/bank', { acao: 'connect-token', empresaId }),
  registrarBanco: (empresaId: string, itemId: string, escopos: string[]) => call<{ novas: number }>('/bank', { acao: 'registrar', empresaId, itemId, escopos }),
  conciliar: (empresaId: string) => call<{ conciliados: number }>('/bank', { acao: 'conciliar', empresaId }),
  sincronizar: (empresaId: string, itemId: string) => call<{ novas: number }>('/bank', { acao: 'sync', empresaId, itemId }),
  revogar: (empresaId: string, consentimentoId: string) => call('/bank', { acao: 'revogar', empresaId, consentimentoId }),
  solicitarAprovacao: (empresaId: string, tipo: string, referenciaId: string) => call<{ aprovacaoId: string }>('/approvals', { acao: 'solicitar', empresaId, tipo, referenciaId }),
  decidir: (aprovacaoId: string, decisao: 'aprovada' | 'rejeitada', motivo?: string) => call<{ status: string; token?: string }>('/approvals', { acao: 'decidir', aprovacaoId, decisao, motivo }),
  emitirCobranca: (cobrancaId: string, tokenAprovacao: string) => call('/charges', { acao: 'emitir', cobrancaId, tokenAprovacao }),
  baixar: (receberId: string) => call('/charges', { acao: 'baixa-manual', receberId }),
  previsao: (receberId: string, data: string, observacao?: string) => call('/charges', { acao: 'previsao', receberId, data, observacao }),
  importarNota: (empresaId: string, invoiceId: string) => call('/charges', { acao: 'importar-nota', empresaId, invoiceId }),
};
