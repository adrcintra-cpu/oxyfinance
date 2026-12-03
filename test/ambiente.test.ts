import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ambienteDaOrg, ambienteServidor, destinoPermitido, PAGAMENTOS_HABILITADOS } from '../api/_lib/ambiente';

test('tudo é sandbox por padrão e produção exige as 3 travas', () => {
  delete process.env.FINANCE_AMBIENTE; delete process.env.FINANCE_LIBERAR_PRODUCAO;
  assert.equal(ambienteServidor(), 'sandbox');
  process.env.FINANCE_AMBIENTE = 'producao';
  assert.equal(ambienteServidor(), 'sandbox'); // falta a 2ª chave
  process.env.FINANCE_LIBERAR_PRODUCAO = 'sim';
  assert.equal(ambienteDaOrg({ finance_producao_liberada: false }), 'sandbox'); // falta a trava do dono
  assert.equal(ambienteDaOrg({ finance_producao_liberada: true }), 'producao');
  delete process.env.FINANCE_AMBIENTE; delete process.env.FINANCE_LIBERAR_PRODUCAO;
});

test('em sandbox só destinos de teste recebem mensagens; pagamentos desligados', () => {
  process.env.FINANCE_DESTINOS_TESTE = 'andre@oxycom.tech,5511999990000';
  assert.equal(destinoPermitido('cliente@empresa.com', 'sandbox'), false);
  assert.equal(destinoPermitido('andre@oxycom.tech', 'sandbox'), true);
  assert.equal(destinoPermitido('+55 11 99999-0000', 'sandbox'), true); // telefone comparado só pelos dígitos
  assert.equal(PAGAMENTOS_HABILITADOS, false);
});
