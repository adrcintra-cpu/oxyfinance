/**
 * Regras de cobrança no servidor: baixa (com interrupção da régua), envio de mensagens com trava de sandbox
 * e leitura de respostas do cliente (promessas de pagamento).
 */
import { db, fiscal, auditar } from './base.js';
import { ambienteDaOrg, destinoPermitido, type Ambiente } from './ambiente.js';
import { sha256 } from './cofre.js';
import { whatsapp } from './providers/whatsapp.js';
import { resend } from './providers/resend.js';
import { extrairPrevisao } from '../../src/lib/engine.js';

/** Marca o título como pago, encerra a cobrança e interrompe TODOS os envios ainda não enviados. Idempotente. */
export async function baixarReceber(receivableId: string, origem: string, quem?: string) {
  const { data: r } = await db.from('receivables').select('id, company_id, valor_centavos, status').eq('id', receivableId).single();
  if (!r || r.status === 'pago') return { jaPago: true };
  const hoje = new Date().toISOString().slice(0, 10);
  await db.from('receivables').update({ status: 'pago', recebido_centavos: r.valor_centavos, recebido_em: hoje }).eq('id', receivableId);
  await db.from('charges').update({ status: 'paga', paga_em: new Date().toISOString() }).eq('receivable_id', receivableId).in('status', ['emitida', 'aguardando_aprovacao', 'rascunho']);
  const { data: parados } = await db.from('dunning_messages').update({ status: 'interrompido', motivo_interrupcao: `Pagamento confirmado (${origem})` })
    .eq('receivable_id', receivableId).in('status', ['agendado', 'aguardando_aprovacao']).select('id');
  await db.from('payment_forecasts').update({ cumprida: true }).eq('receivable_id', receivableId).is('cumprida', null);
  await auditar({ companyId: r.company_id, userId: quem, ator: quem ? 'pessoa' : 'sistema', acao: 'confirmou pagamento e interrompeu a régua', entidade: 'receivables', entidadeId: receivableId, dados: { origem, interrompidos: parados?.length ?? 0 } });
  return { interrompidos: parados?.length ?? 0 };
}

/** Envia (ou só registra, em sandbox) uma mensagem da régua. Respeita opt-in e "não cobrar". */
export async function enviarMensagem(msgId: string) {
  const { data: m } = await db.from('dunning_messages').select('*, receivables!inner(id, status, client_id, company_id)').eq('id', msgId).single();
  if (!m || m.status !== 'agendado') return { pulado: 'não agendado' };
  if (m.receivables.status === 'pago') { await db.from('dunning_messages').update({ status: 'interrompido', motivo_interrupcao: 'Título já pago' }).eq('id', msgId); return { pulado: 'pago' }; }
  const [{ data: cli }, { data: pref }, { data: emp }] = await Promise.all([
    fiscal.from('clients').select('nome, email, whatsapp').eq('id', m.receivables.client_id).single(),
    db.from('client_prefs').select('*').eq('client_id', m.receivables.client_id).maybeSingle(),
    fiscal.from('companies').select('org_id, organizations!inner(finance_producao_liberada)').eq('id', m.company_id).single(),
  ]);
  if (pref?.nao_cobrar) return interromper(msgId, 'Cliente marcado como "não cobrar"');
  if (m.canal === 'whatsapp' && !pref?.optin_whatsapp) return interromper(msgId, 'Sem opt-in de WhatsApp (LGPD)');
  if (m.canal === 'email' && pref && !pref.optin_email) return interromper(msgId, 'Sem opt-in de e-mail (LGPD)');
  const destino = m.canal === 'whatsapp' ? cli?.whatsapp : cli?.email;
  if (!destino) return interromper(msgId, `Cliente sem ${m.canal}`);
  const amb: Ambiente = ambienteDaOrg((emp as any)?.organizations);
  let externo: string | undefined;
  if (destinoPermitido(destino, amb)) {
    if (m.canal === 'whatsapp') externo = (await whatsapp.texto(destino, m.mensagem)).messages[0]?.id; // produção: trocar por whatsapp.modelo(template aprovado)
    else externo = (await resend.enviar({ para: destino, assunto: 'Lembrete de pagamento', html: `<p>${m.mensagem.replace(/\n/g, '<br>')}</p><p style="color:#737985;font-size:12px">Não quer mais receber? Responda PARAR.</p>`, tags: { tipo: 'cobranca' } })).id;
  }
  await db.from('dunning_messages').update({ status: 'enviado', enviado_em: new Date().toISOString(), externo_id: externo ?? `dry-run-${msgId}`, destino_hash: sha256(destino), sandbox: amb === 'sandbox' }).eq('id', msgId);
  await auditar({ companyId: m.company_id, ator: 'sistema', acao: externo ? 'enviou cobrança' : 'registrou cobrança (sandbox, sem envio real)', entidade: 'dunning_messages', entidadeId: msgId, dados: { canal: m.canal, ambiente: amb } });
  return { enviado: !!externo, ambiente: amb };
}
async function interromper(id: string, motivo: string) { await db.from('dunning_messages').update({ status: 'interrompido', motivo_interrupcao: motivo }).eq('id', id); return { pulado: motivo }; }

/** Resposta do cliente (WhatsApp/e-mail): registra, extrai promessa e pausa a régua até a data. "PARAR" = opt-out. */
export async function processarResposta(receivableId: string, texto: string, canal: 'whatsapp' | 'email') {
  const { data: r } = await db.from('receivables').select('id, company_id, client_id').eq('id', receivableId).single();
  if (!r) return;
  if (/^\s*(parar|sair|stop|cancelar)\s*$/i.test(texto)) {
    await db.from('client_prefs').upsert({ client_id: r.client_id, company_id: r.company_id, [canal === 'whatsapp' ? 'optin_whatsapp' : 'optin_email']: false, optin_registrado_em: new Date().toISOString(), optin_fonte: `opt-out por ${canal}` });
    await db.from('dunning_messages').update({ status: 'interrompido', motivo_interrupcao: 'Cliente pediu para parar' }).eq('receivable_id', receivableId).eq('canal', canal).eq('status', 'agendado');
    return auditar({ companyId: r.company_id, ator: 'ia', acao: 'registrou opt-out do cliente', entidade: 'client_prefs', entidadeId: r.client_id, dados: { canal } });
  }
  const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  const data = extrairPrevisao(texto, hoje);
  if (data) {
    await db.from('payment_forecasts').update({ cumprida: false }).eq('receivable_id', receivableId).is('cumprida', null).lt('data', hoje);
    await db.from('payment_forecasts').insert({ receivable_id: receivableId, company_id: r.company_id, data, fonte: canal === 'whatsapp' ? 'cliente_whatsapp' : 'cliente_email', observacao: texto.slice(0, 280) });
    // pausa: adia os envios agendados antes da data prometida para o dia seguinte a ela
    await db.from('dunning_messages').update({ agendado_para: `${data}T12:30:00Z` }).eq('receivable_id', receivableId).eq('status', 'agendado').lt('agendado_para', `${data}T23:59:59Z`);
  }
  await auditar({ companyId: r.company_id, ator: 'ia', acao: data ? 'registrou previsão de pagamento' : 'registrou resposta do cliente', entidade: 'receivables', entidadeId: receivableId, dados: { canal, data } });
}
