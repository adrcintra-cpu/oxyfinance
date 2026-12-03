/**
 * Kobana (ex-Boleto Simples): DDA e boletos registrados. Docs: https://developers.kobana.com.br
 * Sandbox: https://api-sandbox.kobana.com.br · Produção: https://api.kobana.com.br · Auth: Bearer KOBANA_TOKEN.
 * ATENÇÃO: confirmar os caminhos de DDA no contrato/documentação da conta (o produto DDA é habilitado à parte);
 * os caminhos ficam centralizados aqui para ajuste sem mexer no resto do sistema.
 */
import { req } from './http.js';
import type { Ambiente } from '../ambiente.js';

const base = (a: Ambiente) => (a === 'producao' ? 'https://api.kobana.com.br' : 'https://api-sandbox.kobana.com.br');
const h = (a: Ambiente) => ({ Authorization: `Bearer ${a === 'producao' ? process.env.KOBANA_TOKEN_PRODUCAO : process.env.KOBANA_TOKEN_SANDBOX}`, 'User-Agent': 'OxyFinance (financeiro@oxycom.tech)' });

export const kobana = {
  /** Cadastra o CPF/CNPJ autorizado para receber boletos DDA (exige autorização do titular). */
  ddaAutorizar: (a: Ambiente, documento: string) => req(`${base(a)}/v2/dda/accounts`, { method: 'POST', headers: h(a), json: { document_number: documento.replace(/\D/g, '') } }),
  ddaBoletos: (a: Ambiente, documento: string, desde: string) =>
    req<{ data: { uid: string; beneficiary_name: string; beneficiary_document: string; amount: number; expire_at: string; digitable_line: string }[] }>(`${base(a)}/v2/dda/bank_billets?payer_document=${documento.replace(/\D/g, '')}&created_from=${desde}`, { headers: h(a) }),
  emitirBoleto: (a: Ambiente, b: { valor: number; vencimento: string; nome: string; documento: string; email?: string; descricao: string; ref: string }) =>
    req<{ id: number; line: string; url: string; status: string }>(`${base(a)}/v1/bank_billets`, { method: 'POST', headers: h(a), json: {
      amount: (b.valor / 100).toFixed(2), expire_at: b.vencimento, customer_person_name: b.nome, customer_cnpj_cpf: b.documento, customer_email: b.email,
      description: b.descricao, custom_data: { ref: b.ref }, fine_type: 1, fine_percentage: 2, interest_type: 1, interest_monthly_percentage: 1,
    } }),
  cancelarBoleto: (a: Ambiente, id: string) => req(`${base(a)}/v1/bank_billets/${id}/cancel`, { method: 'PUT', headers: h(a) }),
};
