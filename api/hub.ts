/**
 * POST /api/hub — integração servidor a servidor com o Oxyhub (header x-hub-secret = HUB_SECRET), mesmo contrato do OxyFiscal.
 *   pendencias: contadores para o card do Hub (aprovações, vencidos, DDA com alerta) · acesso: se a pessoa tem acesso.
 * Os acessos são os de fiscal.org_members: quem tem papel no OxyFiscal enxerga as mesmas empresas aqui.
 */
import { timingSafeEqual } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { db, fiscal } from './_lib/base.js';

const pub = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const segredoOk = (req: VercelRequest) => { const a = Buffer.from(String(req.headers['x-hub-secret'] ?? '')); const b = Buffer.from(process.env.HUB_SECRET ?? ''); return b.length > 0 && a.length === b.length && timingSafeEqual(a, b); };

export default async function (req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!segredoOk(req)) return res.status(403).json({ error: 'Segredo inválido' });
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const { data: u } = await pub.from('profiles').select('id').ilike('email', email).maybeSingle();
  if (!u) return res.json({ access: false });
  const { data: v } = await fiscal.from('org_members').select('org_id, papel, empresas').eq('user_id', u.id);
  if (!v?.length) return res.json({ access: false });
  const { data: emps } = await fiscal.from('companies').select('id, org_id').in('org_id', v.map((x) => x.org_id));
  const ids = (emps ?? []).filter((c) => { const m = v.find((x) => x.org_id === c.org_id); return m && (!m.empresas || m.empresas.includes(c.id)); }).map((c) => c.id);
  if (req.body?.action === 'acesso') {
    // Mesmo contrato do OxyFiscal: link de uso único que vira sessão no OxyFinance (Entrar.tsx faz o verifyOtp).
    const { data, error } = await pub.auth.admin.generateLink({ type: 'magiclink', email });
    const hashed = data?.properties?.hashed_token;
    if (error || !hashed) return res.json({ access: true, error: 'Não foi possível gerar o acesso.' });
    const rota = typeof req.body?.para === 'string' ? req.body.para.replace(/[^a-z-]/g, '') : '';
    return res.json({ access: true, url: `${(process.env.PUBLIC_URL || 'https://finance.oxyhub.com.br').replace(/\/+$/, '')}/?token_hash=${encodeURIComponent(hashed)}&type=magiclink${rota ? `#${rota}` : ''}` });
  }
  const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  const [ap, venc, dda] = await Promise.all([
    db.from('approvals').select('id', { count: 'exact', head: true }).in('company_id', ids).eq('status', 'pendente'),
    db.from('receivables').select('id', { count: 'exact', head: true }).in('company_id', ids).in('status', ['aberto', 'vencido']).lt('vencimento', hoje),
    db.from('dda_boletos').select('id', { count: 'exact', head: true }).in('company_id', ids).eq('status', 'novo').not('alerta', 'is', null),
  ]);
  const itens = [
    { label: 'Aprovações pendentes', count: ap.count ?? 0, path: '/#aprovacoes' },
    { label: 'Recebíveis vencidos', count: venc.count ?? 0, path: '/#receber' },
    { label: 'Boletos DDA com alerta', count: dda.count ?? 0, path: '/#dda' },
  ].filter((i) => i.count > 0);
  return res.json({ access: true, total: itens.reduce((s, i) => s + i.count, 0), items: itens });
}
