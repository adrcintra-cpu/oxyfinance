/**
 * Meta WhatsApp Cloud API. Docs: https://developers.facebook.com/docs/whatsapp/cloud-api
 * - Fora da janela de 24h, só mensagens de MODELO aprovado (categoria "utility" para cobrança).
 * - Webhook: GET de verificação (hub.challenge) e POST assinado (X-Hub-Signature-256 = HMAC-SHA256 do corpo com o App Secret).
 * Em sandbox usa o número de teste da Meta e só envia para FINANCE_DESTINOS_TESTE (o resto vira registro).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { req } from './http.js';

const V = process.env.WHATSAPP_API_VERSION ?? 'v21.0';
const url = () => `https://graph.facebook.com/${V}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
const h = () => ({ Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` });

export const whatsapp = {
  modelo: (para: string, template: string, variaveis: string[], idioma = 'pt_BR') =>
    req<{ messages: { id: string }[] }>(url(), { method: 'POST', headers: h(), json: {
      messaging_product: 'whatsapp', to: para.replace(/\D/g, ''), type: 'template',
      template: { name: template, language: { code: idioma }, components: [{ type: 'body', parameters: variaveis.map((text) => ({ type: 'text', text })) }] },
    } }),
  texto: (para: string, texto: string) => req<{ messages: { id: string }[] }>(url(), { method: 'POST', headers: h(), json: { messaging_product: 'whatsapp', to: para.replace(/\D/g, ''), type: 'text', text: { body: texto } } }),
  assinaturaValida: (corpoBruto: string, assinatura?: string) => {
    if (!assinatura || !process.env.WHATSAPP_APP_SECRET) return false;
    const esperado = 'sha256=' + createHmac('sha256', process.env.WHATSAPP_APP_SECRET).update(corpoBruto).digest('hex');
    return esperado.length === assinatura.length && timingSafeEqual(Buffer.from(esperado), Buffer.from(assinatura));
  },
};
