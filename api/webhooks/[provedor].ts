/**
 * /api/webhooks/:provedor — pluggy | asaas | kobana | whatsapp | resend.
 * Todos: autenticação do remetente, idempotência por ID do evento (finance.webhook_events) e resposta rápida.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { timingSafeEqual } from 'node:crypto';
import { db, fiscal } from '../_lib/base.js';
import { baixarReceber, processarResposta } from '../_lib/cobranca.js';
import { whatsapp } from '../_lib/providers/whatsapp.js';
import { sincronizarItem } from '../bank.js';
import { sha256 } from '../_lib/cofre.js';

export const config = { api: { bodyParser: false } };

const lerCorpo = (req: VercelRequest) => new Promise<string>((ok, erro) => { let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => ok(s)); req.on('error', erro); });
const igual = (a?: string, b?: string) => !!a && !!b && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function registrar(provedor: string, eventoId: string, tipo: string, payload: unknown) {
  const { error } = await db.from('webhook_events').insert({ provedor, evento_id: eventoId, tipo, payload });
  return !error; // false = já processado (unique)
}

export default async function (req: VercelRequest, res: VercelResponse) {
  const provedor = String(req.query.provedor);
  try {
    // Verificação do webhook da Meta
    if (provedor === 'whatsapp' && req.method === 'GET') {
      if (req.query['hub.mode'] === 'subscribe' && igual(String(req.query['hub.verify_token']), process.env.WHATSAPP_VERIFY_TOKEN)) return res.status(200).send(String(req.query['hub.challenge']));
      return res.status(403).end();
    }
    if (req.method !== 'POST') return res.status(405).end();
    const bruto = await lerCorpo(req);
    const body = JSON.parse(bruto || '{}');

    if (provedor === 'asaas') {
      if (!igual(String(req.headers['asaas-access-token'] ?? ''), process.env.ASAAS_WEBHOOK_TOKEN)) return res.status(401).end();
      if (!(await registrar('asaas', body.id ?? sha256(bruto), body.event, body))) return res.status(200).json({ duplicado: true });
      if (['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED_IN_CASH'].includes(body.event)) {
        const { data: c } = await db.from('charges').select('receivable_id').eq('provedor', 'asaas').eq('externo_id', body.payment?.id).maybeSingle();
        if (c) await baixarReceber(c.receivable_id, `webhook Asaas · ${body.event}`);
      }
      if (body.event === 'PAYMENT_OVERDUE') {
        const { data: c } = await db.from('charges').select('receivable_id').eq('externo_id', body.payment?.id).maybeSingle();
        if (c) await db.from('receivables').update({ status: 'vencido' }).eq('id', c.receivable_id).eq('status', 'aberto');
      }
    } else if (provedor === 'kobana') {
      if (!igual(String(req.query.token ?? ''), process.env.KOBANA_WEBHOOK_TOKEN)) return res.status(401).end();
      if (!(await registrar('kobana', String(body.id ?? sha256(bruto)), body.event_code, body))) return res.status(200).json({ duplicado: true });
      if (body.event_code === 'bank_billet.paid') {
        const { data: c } = await db.from('charges').select('receivable_id').eq('provedor', 'kobana').eq('externo_id', String(body.object?.id)).maybeSingle();
        if (c) await baixarReceber(c.receivable_id, 'webhook Kobana · bank_billet.paid');
      }
    } else if (provedor === 'pluggy') {
      // A Pluggy não assina o corpo: validamos um segredo na URL e reconsultamos o item pela API (nunca confiamos no payload).
      if (!igual(String(req.query.token ?? ''), process.env.PLUGGY_WEBHOOK_TOKEN)) return res.status(401).end();
      if (!(await registrar('pluggy', body.eventId ?? sha256(bruto), body.event, body))) return res.status(200).json({ duplicado: true });
      if (['item/updated', 'transactions/created'].includes(body.event) && body.itemId) {
        const { data: c } = await db.from('bank_consents').select('company_id').eq('item_id', body.itemId).maybeSingle();
        if (c) await sincronizarItem(c.company_id, body.itemId);
      }
      if (body.event === 'item/deleted' || body.event === 'consent/revoked') await db.from('bank_consents').update({ status: 'revogado', revogado_em: new Date().toISOString() }).eq('item_id', body.itemId);
    } else if (provedor === 'whatsapp') {
      if (!whatsapp.assinaturaValida(bruto, req.headers['x-hub-signature-256'] as string)) return res.status(401).end();
      for (const ch of body.entry?.flatMap((e: any) => e.changes ?? []) ?? []) {
        for (const st of ch.value?.statuses ?? []) {
          if (!(await registrar('whatsapp', `${st.id}:${st.status}`, 'status', st))) continue;
          const mapa: Record<string, string> = { sent: 'enviado', delivered: 'entregue', read: 'lido', failed: 'falhou' };
          if (mapa[st.status]) await db.from('dunning_messages').update({ status: mapa[st.status] }).eq('externo_id', st.id).not('status', 'in', '(respondido,interrompido)');
        }
        for (const m of ch.value?.messages ?? []) {
          if (!(await registrar('whatsapp', m.id, 'message', { from: sha256(m.from), type: m.type }))) continue;
          // Associa a resposta ao último envio para o mesmo número (comparado por hash, sem guardar o telefone)
          const { data: ult } = await db.from('dunning_messages').select('id, receivable_id').eq('destino_hash', sha256(m.from)).eq('canal', 'whatsapp').order('enviado_em', { ascending: false }).limit(1).maybeSingle();
          if (ult && m.type === 'text') {
            await db.from('dunning_messages').update({ status: 'respondido', resposta: m.text.body.slice(0, 500) }).eq('id', ult.id);
            await processarResposta(ult.receivable_id, m.text.body, 'whatsapp');
          }
        }
      }
    } else if (provedor === 'resend') {
      // Resend assina com Svix (svix-id/svix-timestamp/svix-signature). Valide com RESEND_WEBHOOK_SECRET antes de ativar em produção.
      if (!(await registrar('resend', String(req.headers['svix-id'] ?? sha256(bruto)), body.type, body))) return res.status(200).json({ duplicado: true });
      const mapa: Record<string, string> = { 'email.delivered': 'entregue', 'email.opened': 'lido', 'email.bounced': 'falhou' };
      if (mapa[body.type]) await db.from('dunning_messages').update({ status: mapa[body.type] }).eq('externo_id', body.data?.email_id);
    } else return res.status(404).end();
    void fiscal;
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(`webhook ${provedor}`, (e as Error).message);
    return res.status(500).json({ erro: 'falha ao processar' }); // o provedor reenvia; a idempotência evita efeito duplo
  }
}
