/**
 * Resend (e-mail). Docs: https://resend.com/docs · domínio oxycom.tech (mesmo do OxyFiscal).
 * Em sandbox, só envia para FINANCE_DESTINOS_TESTE; os demais viram registro.
 */
import { req } from './http.js';

export const resend = {
  enviar: (e: { para: string; assunto: string; html: string; texto?: string; responderPara?: string; tags?: Record<string, string> }) =>
    req<{ id: string }>('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, json: {
      from: process.env.FINANCE_EMAIL_FROM ?? 'OxyFinance <financeiro@oxycom.tech>', to: [e.para], subject: e.assunto, html: e.html, text: e.texto,
      reply_to: e.responderPara, tags: Object.entries(e.tags ?? {}).map(([name, value]) => ({ name, value })),
    } }),
};
