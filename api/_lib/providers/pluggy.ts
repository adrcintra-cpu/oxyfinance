/**
 * Pluggy (Open Finance). Docs: https://docs.pluggy.ai
 * Fluxo: servidor gera connect token → widget Pluggy Connect no navegador (o usuário autoriza no banco) →
 * webhook item/created|updated → servidor busca contas e transações. O OxyFinance só LÊ (sem iniciação de pagamento).
 * Sandbox: mesmo endpoint, conectores de teste ("Pluggy Bank"); credenciais PLUGGY_CLIENT_ID / PLUGGY_CLIENT_SECRET de um app sandbox.
 */
import { req } from './http.js';

const BASE = 'https://api.pluggy.ai';
let cache: { key: string; ate: number } | null = null;

async function apiKey() {
  if (cache && cache.ate > Date.now()) return cache.key;
  const r = await req<{ apiKey: string }>(`${BASE}/auth`, { method: 'POST', json: { clientId: process.env.PLUGGY_CLIENT_ID, clientSecret: process.env.PLUGGY_CLIENT_SECRET } });
  cache = { key: r.apiKey, ate: Date.now() + 100 * 60_000 }; // a chave vale 2h
  return r.apiKey;
}
const h = async () => ({ 'X-API-KEY': await apiKey() });

export const pluggy = {
  /** Token curto para o widget. clientUserId = empresa (isola os itens por empresa). */
  connectToken: async (companyId: string, itemId?: string) =>
    req<{ accessToken: string }>(`${BASE}/connect_token`, { method: 'POST', headers: await h(), json: { itemId, options: { clientUserId: companyId, avoidDuplicates: true, ...(process.env.PUBLIC_URL && process.env.PLUGGY_WEBHOOK_TOKEN ? { webhookUrl: `${process.env.PUBLIC_URL.replace(/\/+$/, '')}/api/webhooks/pluggy?token=${process.env.PLUGGY_WEBHOOK_TOKEN}` } : {}) } } }),
  item: async (itemId: string) => req<{ id: string; status: string; connector: { name: string; type: string }; consentExpiresAt?: string; products?: string[] }>(`${BASE}/items/${itemId}`, { headers: await h() }),
  contas: async (itemId: string) => req<{ results: { id: string; type: 'BANK' | 'CREDIT'; subtype: string; number: string; name: string; balance: number; currencyCode: string; bankData?: { transferNumber?: string }; creditData?: { creditLimit?: number; balanceCloseDate?: string; balanceDueDate?: string; brand?: string } }[] }>(`${BASE}/accounts?itemId=${itemId}`, { headers: await h() }),
  /**
   * GET /v2/transactions, com paginação por cursor (o /transactions antigo responde 410 para contas novas e sai do ar em 31/12/2026).
   * Páginas de 500; `next` pode vir como cursor (vai em `after`) ou como URL completa. Valores em reais (float).
   */
  async *transacoes(accountId: string, from: string) {
    let url: string | null = `${BASE}/v2/transactions?accountId=${accountId}&dateFrom=${encodeURIComponent(`${from}T00:00:00.000Z`)}`;
    for (let i = 0; url && i < 200; i++) {
      const r: { results: { id: string; date: string; description: string; amount: number; type: 'DEBIT' | 'CREDIT'; category?: string; paymentData?: { payer?: { documentNumber?: { value?: string }; name?: string }; receiver?: { documentNumber?: { value?: string }; name?: string } } }[]; next?: string | null } =
        await req(url, { headers: await h() });
      yield* r.results ?? [];
      url = !r.next ? null : r.next.startsWith('http') ? r.next : `${BASE}/v2/transactions?accountId=${accountId}&dateFrom=${encodeURIComponent(`${from}T00:00:00.000Z`)}&after=${encodeURIComponent(r.next)}`;
    }
  },
  /** Revogação: apaga o item na Pluggy (encerra o consentimento e a coleta). */
  revogar: async (itemId: string) => req(`${BASE}/items/${itemId}`, { method: 'DELETE', headers: await h() }),
};
