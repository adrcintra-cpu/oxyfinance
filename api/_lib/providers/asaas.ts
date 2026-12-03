/**
 * Asaas: cobranças PIX e boleto + webhooks. Docs: https://docs.asaas.com
 * Sandbox: https://api-sandbox.asaas.com/v3 · Produção: https://api.asaas.com/v3 · Header access_token.
 * Webhook: o Asaas envia o header "asaas-access-token" com o token configurado no painel (ASAAS_WEBHOOK_TOKEN).
 */
import { req } from './http.js';
import type { Ambiente } from '../ambiente.js';

const base = (a: Ambiente) => (a === 'producao' ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3');
const h = (a: Ambiente) => ({ access_token: (a === 'producao' ? process.env.ASAAS_API_KEY_PRODUCAO : process.env.ASAAS_API_KEY_SANDBOX) ?? '', 'User-Agent': 'OxyFinance' });

export type BillingType = 'PIX' | 'BOLETO' | 'UNDEFINED';
export const asaas = {
  /** Cria (ou reaproveita pelo externalReference) o cliente no Asaas. Desliga as notificações do Asaas: quem cobra é a régua do OxyFinance. */
  cliente: async (a: Ambiente, c: { nome: string; documento: string; email?: string; ref: string }) => {
    const ja = await req<{ data: { id: string }[] }>(`${base(a)}/customers?externalReference=${encodeURIComponent(c.ref)}`, { headers: h(a) });
    if (ja.data[0]) return ja.data[0].id;
    const r = await req<{ id: string }>(`${base(a)}/customers`, { method: 'POST', headers: h(a), json: { name: c.nome, cpfCnpj: c.documento.replace(/\D/g, ''), email: c.email, externalReference: c.ref, notificationDisabled: true } });
    return r.id;
  },
  cobrar: (a: Ambiente, p: { customer: string; billingType: BillingType; valor: number; vencimento: string; descricao: string; ref: string; multaPct?: number; jurosMesPct?: number }) =>
    req<{ id: string; invoiceUrl: string; bankSlipUrl?: string; status: string }>(`${base(a)}/payments`, { method: 'POST', headers: h(a), json: {
      customer: p.customer, billingType: p.billingType, value: p.valor / 100, dueDate: p.vencimento, description: p.descricao, externalReference: p.ref,
      fine: { value: p.multaPct ?? 2 }, interest: { value: p.jurosMesPct ?? 1 },
    } }),
  pix: (a: Ambiente, id: string) => req<{ encodedImage: string; payload: string; expirationDate: string }>(`${base(a)}/payments/${id}/pixQrCode`, { headers: h(a) }),
  linhaDigitavel: (a: Ambiente, id: string) => req<{ identificationField: string; barCode: string }>(`${base(a)}/payments/${id}/identificationField`, { headers: h(a) }),
  cancelar: (a: Ambiente, id: string) => req(`${base(a)}/payments/${id}`, { method: 'DELETE', headers: h(a) }),
  /** Só no sandbox: simula o pagamento para testar webhook → baixa → interrupção da régua. */
  simularPagamento: (id: string) => req(`${base('sandbox')}/payments/${id}/receiveInCash`, { method: 'POST', headers: h('sandbox'), json: { paymentDate: new Date().toISOString().slice(0, 10), value: undefined } }),
};
