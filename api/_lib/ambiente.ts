/**
 * Travas de ambiente. Por padrão TUDO é sandbox. Produção exige as 3 travas:
 *  1) FINANCE_AMBIENTE=producao na Vercel;
 *  2) FINANCE_LIBERAR_PRODUCAO=sim na Vercel (segunda chave, para não ligar por engano);
 *  3) fiscal.organizations.finance_producao_liberada = true (só o dono liga).
 * Mesmo em sandbox, WhatsApp e e-mail só saem para destinos de teste (FINANCE_DESTINOS_TESTE).
 */
export type Ambiente = 'sandbox' | 'producao';

export function ambienteServidor(): Ambiente {
  return process.env.FINANCE_AMBIENTE === 'producao' && process.env.FINANCE_LIBERAR_PRODUCAO === 'sim' ? 'producao' : 'sandbox';
}
export function ambienteDaOrg(org: { finance_producao_liberada?: boolean } | null | undefined): Ambiente {
  return ambienteServidor() === 'producao' && org?.finance_producao_liberada === true ? 'producao' : 'sandbox';
}
/** Em sandbox, mensagens a clientes reais viram registro ("dry run"); só os destinos de teste recebem de verdade. */
export function destinoPermitido(destino: string, amb: Ambiente) {
  if (amb === 'producao') return true;
  const norm = (s: string) => (s.includes('@') ? s.trim().toLowerCase() : s.replace(/\D/g, ''));
  const lista = (process.env.FINANCE_DESTINOS_TESTE ?? '').split(',').map(norm).filter(Boolean);
  return lista.includes(norm(destino));
}
/** Movimentar dinheiro (pagar boleto, PIX de saída) está DESLIGADO nesta fase, em qualquer ambiente. */
export const PAGAMENTOS_HABILITADOS = false;
