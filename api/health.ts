import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ambienteServidor, PAGAMENTOS_HABILITADOS } from './_lib/ambiente.js';
export default function (_req: VercelRequest, res: VercelResponse) {
  res.status(200).json({ ok: true, sistema: 'OxyFinance', ambiente: ambienteServidor(), pagamentos: PAGAMENTOS_HABILITADOS ? 'habilitados' : 'desligados',
    integracoes: Object.fromEntries(['PLUGGY_CLIENT_ID', 'ASAAS_API_KEY_SANDBOX', 'KOBANA_TOKEN_SANDBOX', 'WHATSAPP_TOKEN', 'RESEND_API_KEY', 'OPENAI_API_KEY'].map((k) => [k, !!process.env[k]])) });
}
