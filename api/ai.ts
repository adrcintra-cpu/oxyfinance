/** POST /api/ai  { acao: 'chat', empresaId, mensagem } — assistente financeiro. */
import { autenticar, db, exigirPapel, handler, HttpError } from './_lib/base.js';
import { conversar } from './_lib/agente.js';

export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST');
  const ctx = await autenticar(req);
  const { acao, empresaId, mensagem } = req.body ?? {};
  if (acao !== 'chat' || !empresaId || typeof mensagem !== 'string' || mensagem.length > 2000) throw new HttpError(400, 'Pedido inválido');
  await exigirPapel(ctx, empresaId, ['dono', 'admin', 'financeiro', 'contador', 'leitura']);
  const { data: hist } = await db.from('ai_messages').select('papel, conteudo').eq('company_id', empresaId).eq('user_id', ctx.userId).order('criado_em', { ascending: false }).limit(10);
  const r = await conversar(ctx, empresaId, mensagem, (hist ?? []).reverse() as any);
  await db.from('ai_messages').insert([{ company_id: empresaId, user_id: ctx.userId, papel: 'user', conteudo: mensagem }, { company_id: empresaId, user_id: ctx.userId, papel: 'assistant', conteudo: r.texto, ferramentas: r.fontes }]);
  return r;
});
