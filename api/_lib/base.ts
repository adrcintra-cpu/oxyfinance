/**
 * Infra comum das funções serverless (Vercel, Node 22, ESM com imports .js).
 * - Supabase com service role (só no servidor), esquema "finance"; empresas e papéis lidos do esquema "fiscal".
 * - Reaplica no servidor as mesmas regras do RLS antes de qualquer escrita sensível.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { ...opts, db: { schema: 'finance' } }) as unknown as SupabaseClient;
export const fiscal = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { ...opts, db: { schema: 'fiscal' } }) as unknown as SupabaseClient;

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export type Papel = 'dono' | 'admin' | 'financeiro' | 'contador' | 'leitura';
export const PODE_OPERAR: Papel[] = ['dono', 'admin', 'financeiro'];
export interface Ctx { userId: string; email?: string; ip?: string; mfa: boolean }

export async function autenticar(req: VercelRequest): Promise<Ctx> {
  const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
  if (!token) throw new HttpError(401, 'Sessão ausente');
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Sessão inválida');
  const aal = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString() || '{}').aal;
  return { userId: data.user.id, email: data.user.email, ip: String(req.headers['x-forwarded-for'] ?? '').split(',')[0] || undefined, mfa: aal === 'aal2' };
}

/** Garante que o usuário pertence à empresa (fiscal.org_members, inclusive a lista de empresas) e tem um dos papéis. */
export async function exigirPapel(ctx: Ctx, companyId: string, papeis: Papel[] = PODE_OPERAR) {
  const { data: emp } = await fiscal.from('companies').select('id, org_id, cnpj, razao, fantasia, regime, tipo_pessoa, organizations!inner(id, assinatura_status, finance_producao_liberada)').eq('id', companyId).single();
  if (!emp) throw new HttpError(404, 'Empresa não encontrada');
  const { data: m } = await fiscal.from('org_members').select('papel, empresas, limite_aprovacao_centavos').eq('org_id', emp.org_id).eq('user_id', ctx.userId).single();
  if (!m || (m.empresas && !m.empresas.includes(companyId))) throw new HttpError(403, 'Sem acesso a esta empresa');
  if (!papeis.includes(m.papel)) throw new HttpError(403, 'Seu papel não permite esta ação');
  if (['inadimplente', 'cancelada'].includes((emp as any).organizations.assinatura_status)) throw new HttpError(402, 'Assinatura inativa');
  return { empresa: emp as any, membro: m as { papel: Papel; empresas: string[] | null; limite_aprovacao_centavos: number | null } };
}

export async function auditar(a: { companyId?: string; orgId?: string; userId?: string; ator?: 'pessoa' | 'sistema' | 'ia'; acao: string; entidade: string; entidadeId?: string; dados?: unknown; ip?: string }) {
  await db.from('audit_log').insert({ company_id: a.companyId, org_id: a.orgId, user_id: a.userId, ator: a.ator ?? 'pessoa', acao: a.acao, entidade: a.entidade, entidade_id: a.entidadeId, dados: a.dados, ip: a.ip });
}

export function handler(fn: (req: VercelRequest, res: VercelResponse) => Promise<unknown>) {
  return async (req: VercelRequest, res: VercelResponse) => {
    try {
      const out = await fn(req, res);
      if (!res.headersSent) res.status(200).json(out ?? { ok: true });
    } catch (e) {
      const st = e instanceof HttpError ? e.status : 500;
      console.error(e);
      // Erro de um provedor (Pluggy, Asaas, Kobana…): mostra quem falhou e a mensagem dele (nunca segredos).
      const prov = e as { status?: number; body?: { message?: string; error?: string; errors?: unknown } ; message?: string };
      if (!(e instanceof HttpError) && prov.status && prov.message?.includes('respondeu')) {
        const det = prov.body?.message ?? prov.body?.error ?? (prov.body?.errors ? JSON.stringify(prov.body.errors).slice(0, 200) : '');
        return void res.status(502).json({ erro: `${prov.message}${det ? `: ${det}` : ''}` });
      }
      res.status(st).json({ erro: st === 500 ? `Erro interno${(e as Error)?.message ? ` (${(e as Error).message.slice(0, 160)})` : ''}` : (e as Error).message });
    }
  };
}
