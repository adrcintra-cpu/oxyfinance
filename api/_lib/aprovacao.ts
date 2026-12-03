/**
 * Aprovação humana. A aprovação é presa ao SHA-256 do JSON canônico do payload. Quando completa,
 * gera um token de uso único (guardado só como hash, vale 10 min) que a execução exige.
 * A mesma pessoa não vota duas vezes (PK do voto); a apuração é feita por trigger no banco.
 */
import { randomBytes } from 'node:crypto';
import { db, HttpError, auditar, type Ctx } from './base.js';
import { sha256 } from './cofre.js';
import { aprovacoesExigidas, canonico } from '../../src/lib/engine.js';

export async function solicitar(a: { companyId: string; tipo: string; referenciaId: string; resumo: string; valor: number; payload: unknown; ctx?: Ctx; ia?: boolean }) {
  const hash = sha256(canonico(a.payload));
  const { data, error } = await db.from('approvals').insert({ company_id: a.companyId, tipo: a.tipo, referencia_id: a.referenciaId, resumo: a.resumo, valor_centavos: a.valor, payload: a.payload, hash, exigidos: aprovacoesExigidas(a.valor), solicitado_por: a.ctx?.userId, solicitado_por_ia: !!a.ia }).select('id').single();
  if (error) throw new HttpError(500, 'Falha ao criar aprovação');
  await auditar({ companyId: a.companyId, userId: a.ctx?.userId, ator: a.ia ? 'ia' : 'pessoa', acao: 'solicitou aprovação', entidade: 'approvals', entidadeId: data.id, dados: { tipo: a.tipo, valor: a.valor } });
  return data.id as string;
}

export async function votar(ctx: Ctx, aprovacaoId: string, decisao: 'aprovada' | 'rejeitada', limite: number | null, motivo?: string) {
  const { data: a } = await db.from('approvals').select('*').eq('id', aprovacaoId).single();
  if (!a || a.status !== 'pendente') throw new HttpError(409, 'Aprovação não está pendente');
  if (new Date(a.expira_em) < new Date()) { await db.from('approvals').update({ status: 'expirada' }).eq('id', aprovacaoId); throw new HttpError(410, 'Aprovação expirada'); }
  if (decisao === 'aprovada' && limite !== null && a.valor_centavos > limite) throw new HttpError(403, 'Valor acima da sua alçada');
  if (decisao === 'aprovada' && a.tipo === 'pagamento' && process.env.FINANCE_EXIGIR_MFA === 'sim' && !ctx.mfa) throw new HttpError(401, 'Confirme com o segundo fator (MFA) para aprovar pagamentos');
  const { error } = await db.from('approval_votes').insert({ approval_id: aprovacaoId, user_id: ctx.userId, decisao, ip: ctx.ip, mfa: ctx.mfa });
  if (error) throw new HttpError(409, error.code === '23505' ? 'Você já votou nesta aprovação' : 'Não foi possível registrar o voto');
  if (motivo) await db.from('approvals').update({ motivo }).eq('id', aprovacaoId);
  const { data: depois } = await db.from('approvals').select('status').eq('id', aprovacaoId).single();
  let token: string | undefined;
  if (depois?.status === 'aprovada') {
    token = randomBytes(24).toString('base64url');
    await db.from('approvals').update({ token_hash: sha256(token), expira_em: new Date(Date.now() + 10 * 60_000).toISOString() }).eq('id', aprovacaoId);
  }
  await auditar({ companyId: a.company_id, userId: ctx.userId, acao: decisao === 'aprovada' ? 'aprovou' : 'rejeitou', entidade: 'approvals', entidadeId: aprovacaoId, ip: ctx.ip, dados: { status: depois?.status, mfa: ctx.mfa } });
  return { status: depois?.status as string, token };
}

/** Consome o token: confere status, validade, uso único e se o payload atual ainda bate com o aprovado. */
export async function consumirToken(aprovacaoId: string, token: string, payloadAtual: unknown) {
  const { data: a } = await db.from('approvals').select('*').eq('id', aprovacaoId).single();
  if (!a || a.status !== 'aprovada' || !a.token_hash || a.token_usado_em) throw new HttpError(403, 'Aprovação inválida ou já usada');
  if (sha256(token) !== a.token_hash || new Date(a.expira_em) < new Date()) throw new HttpError(403, 'Token de aprovação inválido ou expirado');
  if (sha256(canonico(payloadAtual)) !== a.hash) throw new HttpError(409, 'O conteúdo mudou depois da aprovação. Peça aprovação de novo.');
  const { data: ok } = await db.from('approvals').update({ token_usado_em: new Date().toISOString(), status: 'executada' }).eq('id', aprovacaoId).is('token_usado_em', null).select('id');
  if (!ok?.length) throw new HttpError(409, 'Token já usado');
  return a;
}
