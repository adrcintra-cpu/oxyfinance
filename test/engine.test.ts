import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDias, agendarRegua, analisarBoletoDDA, calcularDRE, categorizar, conciliar, detectarRecorrencias, extrairPrevisao,
  interromperCobrancas, projetarFluxo, provisionarImpostos, renderModelo, aprovacoesExigidas, hashFNV, canonico,
} from '../src/lib/engine';
import type { Categoria, ContaPagar, ContaReceber, Movimento, Regua } from '../src/lib/types';

const cats: Categoria[] = [
  { id: 'rec', nome: 'Serviços', tipo: 'receita', grupo: 'receita_bruta', cor: '', palavras: ['pix recebido'] },
  { id: 'sw', nome: 'Software', tipo: 'despesa', grupo: 'despesas_adm', cor: '', palavras: ['google', 'adobe'] },
  { id: 'imp', nome: 'Impostos', tipo: 'despesa', grupo: 'deducoes', cor: '', palavras: ['darf'] },
];
const rec = (o: Partial<ContaReceber>): ContaReceber => ({ id: 'r1', companyId: 'c', clienteId: 'k1', clienteNome: 'Cia Nacional', descricao: '', valor: 381400, valorRecebido: 0, vencimento: '2026-12-10', competencia: '2026-12', categoriaId: 'rec', status: 'aberto', origem: 'oxyfiscal', previsoes: [], ...o });

test('categoriza por palavra-chave e por histórico manual', () => {
  assert.equal(categorizar('GOOGLE WORKSPACE', -5000, cats)?.categoriaId, 'sw');
  const hist: Movimento[] = [{ id: 'h', contaId: 'a', companyId: 'c', data: '2026-11-01', descricao: 'PAG ESCRITORIO CONTABIL XYZ', valor: -90000, categoriaId: 'imp', categoriaOrigem: 'manual' }];
  const s = categorizar('PAG ESCRITORIO CONTABIL XYZ', -90000, cats, hist);
  assert.equal(s?.origem, 'historico');
  assert.equal(categorizar('TRANSF XPTO', -100, cats), null);
});

test('concilia automaticamente só com candidato único e forte', () => {
  const movs: Movimento[] = [{ id: 'm1', contaId: 'a', companyId: 'c', data: '2026-12-10', descricao: 'PIX RECEBIDO CIA NACIONAL', valor: 381400, contraparteDoc: '12.345.678/0001-90' }];
  const pares = conciliar(movs, [], [rec({})], { k1: '12345678000190' });
  assert.equal(pares.length, 1);
  assert.equal(pares[0].automatico, true);
  const dois = conciliar(movs, [], [rec({}), rec({ id: 'r2', clienteId: 'k2', clienteNome: 'Outra' })], { k1: '' });
  assert.equal(dois[0].automatico, false);
});

test('régua respeita opt-in e é interrompida no pagamento', () => {
  const regua: Regua = { id: 'g', companyId: 'c', nome: 'Padrão', padrao: true, ativa: true, horario: '09:00', diasUteis: true, etapas: [
    { id: 'e1', dias: -3, canais: ['email', 'whatsapp'], tom: 'lembrete', modelo: 'Olá {{nome}}' },
    { id: 'e2', dias: 3, canais: ['whatsapp'], tom: 'firme', modelo: 'Venceu' },
  ] };
  const envios = agendarRegua(rec({}), regua, '2026-12-03', { optIn: { email: true, whatsapp: false } }, { nome: 'Ana' });
  assert.equal(envios.length, 1);
  assert.equal(envios[0].mensagem, 'Olá Ana');
  const parados = interromperCobrancas(envios, 'r1', 'Pago via PIX');
  assert.equal(parados[0].status, 'interrompido');
});

test('extrai previsão de pagamento da resposta do cliente', () => {
  assert.equal(extrairPrevisao('Pago dia 15', '2026-12-03'), '2026-12-15');
  assert.equal(extrairPrevisao('consigo 20/12', '2026-12-03'), '2026-12-20');
  assert.equal(extrairPrevisao('pago na sexta', '2026-12-03'), '2026-12-04'); // 03/12/2026 é quinta
  assert.equal(extrairPrevisao('amanhã sem falta', '2026-12-03'), '2026-12-04');
  assert.equal(extrairPrevisao('ok obrigado', '2026-12-03'), null);
});

test('fluxo de caixa: saídas integrais, recorrência não duplica título lançado', () => {
  const pagar: ContaPagar[] = [{ id: 'p', companyId: 'c', descricao: 'Aluguel', fornecedorNome: 'Imob', categoriaId: 'sw', valor: 100000, vencimento: '2026-12-05', competencia: '2026-12', status: 'aberto', origem: 'recorrente', recorrenteId: 'rr' }];
  const p = projetarFluxo({ saldoInicial: 50000, hoje: '2026-12-03', dias: 35, pagar, receber: [rec({ vencimento: '2026-12-10' })], impostos: [],
    recorrentes: [{ id: 'rr', companyId: 'c', descricao: 'Aluguel', fornecedorNome: 'Imob', categoriaId: 'sw', valor: 100000, frequencia: 'mensal', proximo: '2026-12-05', meio: 'boleto', tipo: 'despesa_fixa', ativa: true }] });
  assert.equal(p.totalSaidas, 100000 + 100000); // dez lançado + jan pela recorrência
  assert.equal(p.menorSaldo.valor, -50000);
  assert.equal(p.pontos.at(-1)!.saldoOtimista, 50000 - 200000 + 381400);
});

test('DRE gerencial e provisão de impostos (Presumido)', () => {
  const d = calcularDRE([{ valor: 1000000, categoriaId: 'rec' }, { valor: -50000, categoriaId: 'imp' }, { valor: -200000, categoriaId: 'sw' }], cats);
  assert.equal(d.at(-1)!.valor, 750000);
  const p = provisionarImpostos({ regime: 'presumido', faturamentoMes: 1000000, issMes: 0, retencoes: { pis: 0, cofins: 0, csll: 0, irrf: 0 }, competencia: '2026-12' });
  assert.deepEqual(p.map((x) => x.valor), [6500, 30000, 48000, 28800]);
});

test('DDA detecta beneficiário com nome parecido e CNPJ diferente', () => {
  const alerta = analisarBoletoDDA({ id: 'b', companyId: 'c', sacadoDocumento: '', sacadoTipo: 'pj', beneficiario: 'Amazon Web Services Brasil', beneficiarioDoc: '99.999.999/0001-99', valor: 100, vencimento: '2026-12-10', linhaDigitavel: '1', status: 'novo', recebidoEm: '' },
    [{ id: 'f', companyId: 'c', nome: 'Amazon Web Services', documento: '23.412.247/0001-10', tipo: 'pj', papel: 'fornecedor', origem: 'oxyfinance', optIn: { email: true, whatsapp: false } }], []);
  assert.match(alerta!, /golpe/);
});

test('utilitários', () => {
  assert.equal(addDias('2026-12-31', 1), '2027-01-01');
  assert.equal(renderModelo('{{a}}-{{b}}', { a: '1' }), '1-');
  assert.equal(aprovacoesExigidas(1000000), 2);
  assert.equal(hashFNV(canonico({ b: 1, a: 2 })), hashFNV(canonico({ a: 2, b: 1 })));
  const r = detectarRecorrencias([
    { id: '1', contaId: 'a', companyId: 'c', data: '2026-10-05', descricao: 'ADOBE CREATIVE', valor: -10000 },
    { id: '2', contaId: 'a', companyId: 'c', data: '2026-11-05', descricao: 'ADOBE CREATIVE', valor: -12000 },
  ]);
  assert.equal(r[0].reajuste, 20);
});
