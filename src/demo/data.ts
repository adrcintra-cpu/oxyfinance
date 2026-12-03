/**
 * Dados demonstrativos (sem valor real). Datas são relativas a "hoje" para a demo nunca envelhecer.
 * Empresas e clientes espelham os cadastros do OxyFiscal; nenhuma conta bancária real é usada.
 */
import { addDias, mesDe } from '../lib/engine';
import type {
  Aprovacao, BoletoDDA, Cartao, Categoria, Cobranca, ContaBancaria, ContaPagar, ContaReceber, ConsentimentoBancario, Contraparte,
  Empresa, EnvioCobranca, EventoAuditoria, Integracao, Meta, Movimento, Recorrente, Regua,
} from '../lib/types';

export const HOJE = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const d = (n: number) => addDias(HOJE, n);
const MES = mesDe(HOJE);

export const EMPRESAS: Empresa[] = [
  { id: 'emp-oxycom', orgId: 'org-oxy', cnpj: '41.123.456/0001-07', razao: 'Oxycom Comunicação Ltda', fantasia: 'Oxycom', regime: 'presumido', tipo: 'pj' },
  { id: 'emp-studio', orgId: 'org-oxy', cnpj: '52.987.321/0001-44', razao: 'Oxy Studio Produções ME', fantasia: 'Oxy Studio', regime: 'simples', tipo: 'pj' },
  { id: 'pf-andre', orgId: 'org-oxy', cnpj: '123.456.789-09', razao: 'André Cintra (pessoa física)', fantasia: 'André · PF', regime: 'mei', tipo: 'pf' },
];

export const CATEGORIAS: Categoria[] = [
  { id: 'c-serv', nome: 'Receita de serviços', tipo: 'receita', grupo: 'receita_bruta', cor: '#2563eb', palavras: ['pix recebido', 'ted recebida', 'liquidacao boleto', 'recebimento'] },
  { id: 'c-rendfin', nome: 'Rendimentos de aplicação', tipo: 'receita', grupo: 'receitas_financeiras', cor: '#10b981', palavras: ['rendimento', 'rend pago', 'cdb'] },
  { id: 'c-imp-rec', nome: 'Impostos sobre faturamento', tipo: 'despesa', grupo: 'deducoes', cor: '#f59e0b', palavras: ['darf', 'das ', 'iss ', 'guia'] },
  { id: 'c-freela', nome: 'Freelancers e produção', tipo: 'despesa', grupo: 'custos', cor: '#7c3aed', palavras: ['freela', 'producao', 'edicao'] },
  { id: 'c-midia', nome: 'Mídia paga de clientes', tipo: 'despesa', grupo: 'custos', cor: '#7c3aed', palavras: ['facebk', 'meta ads', 'google ads'] },
  { id: 'c-folha', nome: 'Pró-labore e salários', tipo: 'despesa', grupo: 'despesas_pessoal', cor: '#0e7490', palavras: ['pro labore', 'salario', 'folha', 'fgts', 'inss'] },
  { id: 'c-sw', nome: 'Software e assinaturas', tipo: 'despesa', grupo: 'despesas_adm', cor: '#2563eb', palavras: ['google', 'adobe', 'notion', 'figma', 'openai', 'vercel', 'supabase', 'canva', 'slack'] },
  { id: 'c-aluguel', nome: 'Aluguel e condomínio', tipo: 'despesa', grupo: 'despesas_adm', cor: '#737985', palavras: ['aluguel', 'condominio'] },
  { id: 'c-contab', nome: 'Contabilidade', tipo: 'despesa', grupo: 'despesas_adm', cor: '#737985', palavras: ['contabil', 'contabilidade'] },
  { id: 'c-util', nome: 'Energia, internet e telefone', tipo: 'despesa', grupo: 'despesas_adm', cor: '#737985', palavras: ['enel', 'vivo', 'claro', 'internet', 'energia'] },
  { id: 'c-mkt', nome: 'Marketing próprio', tipo: 'despesa', grupo: 'despesas_comerciais', cor: '#22d3ee', palavras: ['linkedin', 'evento'] },
  { id: 'c-tarifa', nome: 'Tarifas bancárias', tipo: 'despesa', grupo: 'despesas_financeiras', cor: '#ef4444', palavras: ['tarifa', 'pacote servicos', 'iof', 'juros'] },
  { id: 'c-irpj', nome: 'IRPJ e CSLL', tipo: 'despesa', grupo: 'impostos_lucro', cor: '#f59e0b', palavras: ['irpj', 'csll'] },
  { id: 'c-transf', nome: 'Transferência entre contas', tipo: 'neutra', grupo: 'transferencias', cor: '#737985', palavras: ['transf mesma titularidade', 'aplicacao automatica', 'resgate automatico'] },
];

export const CONTRAPARTES: Contraparte[] = [
  { id: 'cli-cnpa', companyId: 'emp-oxycom', nome: 'Cia. Nacional de Planos Assistenciais', documento: '33.123.456/0001-10', tipo: 'pj', email: 'financeiro@cnpa.com.br', whatsapp: '+55 11 98888-1010', papel: 'cliente', origem: 'oxyfiscal', optIn: { email: true, whatsapp: true } },
  { id: 'cli-vitta', companyId: 'emp-oxycom', nome: 'Vitta Clínicas Integradas', documento: '18.555.222/0001-31', tipo: 'pj', email: 'contas@vitta.med.br', whatsapp: '+55 11 97777-2020', papel: 'cliente', origem: 'oxyfiscal', optIn: { email: true, whatsapp: true } },
  { id: 'cli-norte', companyId: 'emp-oxycom', nome: 'Norte Engenharia S.A.', documento: '07.444.888/0001-62', tipo: 'pj', email: 'ap@norteeng.com.br', papel: 'cliente', origem: 'oxyfiscal', optIn: { email: true, whatsapp: false } },
  { id: 'cli-lumen', companyId: 'emp-oxycom', nome: 'Lúmen Educação Digital', documento: '29.111.333/0001-05', tipo: 'pj', email: 'financeiro@lumen.edu.br', whatsapp: '+55 21 96666-3030', papel: 'cliente', origem: 'oxyfinance', optIn: { email: true, whatsapp: true } },
  { id: 'cli-bravo', companyId: 'emp-oxycom', nome: 'Bravo Pet Store', documento: '40.222.777/0001-90', tipo: 'pj', email: 'adm@bravopet.com.br', whatsapp: '+55 11 95555-4040', papel: 'cliente', origem: 'oxyfinance', optIn: { email: true, whatsapp: true } },
  { id: 'for-imob', companyId: 'emp-oxycom', nome: 'Imobiliária Paulista', documento: '61.000.111/0001-22', tipo: 'pj', papel: 'fornecedor', origem: 'oxyfinance', optIn: { email: false, whatsapp: false } },
  { id: 'for-contab', companyId: 'emp-oxycom', nome: 'Exata Contabilidade', documento: '14.333.555/0001-77', tipo: 'pj', papel: 'fornecedor', origem: 'oxyfinance', optIn: { email: false, whatsapp: false } },
  { id: 'for-aws', companyId: 'emp-oxycom', nome: 'Amazon Web Services', documento: '23.412.247/0001-10', tipo: 'pj', papel: 'fornecedor', origem: 'oxyfinance', optIn: { email: false, whatsapp: false } },
  { id: 'for-enel', companyId: 'emp-oxycom', nome: 'Enel Distribuição SP', documento: '61.695.227/0001-93', tipo: 'pj', papel: 'fornecedor', origem: 'oxyfinance', optIn: { email: false, whatsapp: false } },
  { id: 'for-freela', companyId: 'emp-oxycom', nome: 'Marina Duarte (editora)', documento: '321.654.987-00', tipo: 'pf', papel: 'fornecedor', origem: 'oxyfinance', optIn: { email: false, whatsapp: false } },
];

export const CONSENTIMENTOS: ConsentimentoBancario[] = [
  { id: 'cons-itau', companyId: 'emp-oxycom', provedor: 'pluggy', itemId: 'sandbox-item-itau', instituicao: 'Itaú Unibanco (sandbox)', titularDocumento: '41.123.456/0001-07', titularTipo: 'pj', escopos: ['ACCOUNTS', 'TRANSACTIONS', 'CREDIT_CARDS'], concedidoEm: d(-75), expiraEm: d(290), status: 'ativo', concedidoPor: 'André Cintra' },
  { id: 'cons-inter', companyId: 'emp-oxycom', provedor: 'pluggy', itemId: 'sandbox-item-inter', instituicao: 'Banco Inter (sandbox)', titularDocumento: '41.123.456/0001-07', titularTipo: 'pj', escopos: ['ACCOUNTS', 'TRANSACTIONS'], concedidoEm: d(-350), expiraEm: d(15), status: 'expirando', concedidoPor: 'André Cintra' },
  { id: 'cons-nu', companyId: 'pf-andre', provedor: 'pluggy', itemId: 'sandbox-item-nubank', instituicao: 'Nubank (sandbox)', titularDocumento: '123.456.789-09', titularTipo: 'pf', escopos: ['ACCOUNTS', 'TRANSACTIONS', 'CREDIT_CARDS'], concedidoEm: d(-20), expiraEm: d(345), status: 'ativo', concedidoPor: 'André Cintra' },
];

export const CONTAS: ContaBancaria[] = [
  { id: 'cc-itau', companyId: 'emp-oxycom', consentimentoId: 'cons-itau', banco: 'Itaú', codigoBanco: '341', agencia: '0912', numero: '45120-3', tipo: 'corrente', titularTipo: 'pj', apelido: 'Itaú PJ · operacional', saldo: 4835210, saldoEm: HOJE, cor: '#2563eb', ultimaSincronizacao: `${HOJE}T07:58` },
  { id: 'cc-inter', companyId: 'emp-oxycom', consentimentoId: 'cons-inter', banco: 'Inter', codigoBanco: '077', agencia: '0001', numero: '8812234-1', tipo: 'pagamento', titularTipo: 'pj', apelido: 'Inter PJ · recebimentos', saldo: 1922045, saldoEm: HOJE, cor: '#7c3aed', ultimaSincronizacao: `${HOJE}T07:58` },
  { id: 'cc-asaas', companyId: 'emp-oxycom', banco: 'Asaas', codigoBanco: '461', agencia: '0001', numero: 'sandbox', tipo: 'pagamento', titularTipo: 'pj', apelido: 'Asaas · cobranças (sandbox)', saldo: 381400, saldoEm: HOJE, cor: '#22d3ee', ultimaSincronizacao: `${HOJE}T08:01` },
  { id: 'cc-studio', companyId: 'emp-studio', banco: 'Itaú', codigoBanco: '341', agencia: '0912', numero: '77810-9', tipo: 'corrente', titularTipo: 'pj', apelido: 'Itaú · Studio', saldo: 1280400, saldoEm: HOJE, cor: '#2563eb' },
  { id: 'cc-nu', companyId: 'pf-andre', consentimentoId: 'cons-nu', banco: 'Nubank', codigoBanco: '260', agencia: '0001', numero: '9981223-4', tipo: 'corrente', titularTipo: 'pf', apelido: 'Nubank PF', saldo: 2214033, saldoEm: HOJE, cor: '#7c3aed', ultimaSincronizacao: `${HOJE}T07:59` },
];

let mid = 0;
const mv = (contaId: string, dias: number, descricao: string, valor: number, cat?: string, origem: Movimento['categoriaOrigem'] = 'regra', doc?: string, companyId = 'emp-oxycom'): Movimento =>
  ({ id: `mv-${++mid}`, contaId, companyId, data: d(dias), descricao, valor, categoriaId: cat, categoriaOrigem: cat ? origem : undefined, confianca: cat ? (origem === 'manual' ? 1 : 0.9) : undefined, contraparteDoc: doc });

/** Data no dia `dia` do mês `mesesAtras` meses antes do atual (nunca depois de hoje). */
const dm = (mesesAtras: number, dia: number) => {
  const x = new Date(HOJE + 'T12:00:00Z'); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() - mesesAtras);
  const ult = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(dia, ult));
  const iso = x.toISOString().slice(0, 10);
  return iso > HOJE ? null : iso;
};

/** 3 meses fechados de extrato da Oxycom + o mês corrente até hoje + alguns da PF. */
export const MOVIMENTOS: Movimento[] = (() => {
  const out: Movimento[] = [];
  const at = (contaId: string, mesesAtras: number, dia: number, descricao: string, valor: number, cat?: string, origem: Movimento['categoriaOrigem'] = 'regra', doc?: string) => {
    const data = dm(mesesAtras, dia);
    if (!data) return;
    const m = mv(contaId, 0, descricao, valor, cat, origem, doc);
    out.push({ ...m, data, conciliadoCom: mesesAtras > 0 ? { tipo: valor > 0 ? 'receber' : 'pagar', id: 'historico', metodo: 'automatico', score: 1 } : undefined });
  };
  for (let m = 3; m >= 0; m--) {
    if (m > 0) {
      at('cc-inter', m, 8, 'PIX RECEBIDO CIA NACIONAL PLANOS', 2250000 + m * 50000, 'c-serv', 'regra', '33.123.456/0001-10');
      at('cc-inter', m, 12, 'LIQUIDACAO BOLETO VITTA CLINICAS', 850000, 'c-serv', 'regra', '18.555.222/0001-31');
      at('cc-itau', m, 5, 'TED RECEBIDA NORTE ENGENHARIA SA', 1950000, 'c-serv', 'regra', '07.444.888/0001-62');
      at('cc-inter', m, 18, 'PIX RECEBIDO LUMEN EDUCACAO', 420000, 'c-serv');
      at('cc-inter', m, 22, 'PIX RECEBIDO BRAVO PET STORE', 980000, 'c-serv', 'regra', '40.222.777/0001-90');
    }
    at('cc-itau', m, 5, 'PAG ALUGUEL IMOBILIARIA PAULISTA', -680000, 'c-aluguel', 'manual', '61.000.111/0001-22');
    at('cc-itau', m, 6, 'PRO LABORE SOCIOS', -1800000, 'c-folha', 'manual');
    at('cc-itau', m, 5, 'FOLHA PAGAMENTO SALARIOS', -2140000, 'c-folha');
    at('cc-itau', m, 7, 'PAG ESCRITORIO EXATA CONTABIL', -95000, 'c-contab', 'manual', '14.333.555/0001-77');
    at('cc-itau', m, 24, 'GOOGLE WORKSPACE', -38400, 'c-sw');
    at('cc-itau', m, 24, 'ADOBE CREATIVE CLOUD', m <= 1 ? -29900 : -24900, 'c-sw');
    at('cc-itau', m, 23, 'OPENAI API USAGE', -41000 - m * 3000, 'c-sw');
    at('cc-itau', m, 22, 'VERCEL INC', -10500, 'c-sw');
    at('cc-itau', m, 15, 'ENEL DISTRIBUICAO SP', -48700 + m * 1100, 'c-util', 'regra', '61.695.227/0001-93');
    at('cc-itau', m, 25, 'DARF PIS COFINS', -152000, 'c-imp-rec');
    at('cc-itau', m, 20, 'ISS PREFEITURA SAO PAULO', -98000, 'c-imp-rec');
    at('cc-itau', m, 28, 'DARF IRPJ CSLL', -185000, 'c-irpj');
    at('cc-itau', m, 2, 'TARIFA PACOTE SERVICOS PJ', -8900, 'c-tarifa');
    at('cc-itau', m, 14, 'PIX ENVIADO MARINA DUARTE EDICAO', -350000, 'c-freela', 'manual', '321.654.987-00');
    at('cc-itau', m, 16, 'FACEBK ADS CLIENTE BRAVO', -220000, 'c-midia');
    at('cc-itau', m, 10, 'LINKEDIN SALES NAVIGATOR', -58900, 'c-mkt');
    at('cc-itau', m, 1, 'RENDIMENTO APLICACAO AUTOMATICA', 18300, 'c-rendfin');
  }
  // Últimos dias: alguns sem categoria e recebimentos para conciliar
  out.push(mv('cc-inter', -1, 'PIX RECEBIDO VITTA CLINICAS INTEGR', 850000, 'c-serv', 'regra', '18.555.222/0001-31'));
  out.push(mv('cc-itau', -1, 'PAG BOLETO AMAZON WEB SERVICES', -67230, undefined, undefined, '23.412.247/0001-10'));
  out.push(mv('cc-itau', -2, 'PIX ENVIADO JOAO P SILVA', -45000));
  out.push(mv('cc-itau', -2, 'CANVA PTY LTD', -5490));
  out.push(mv('cc-itau', 0, 'IOF ADICIONAL', -312, undefined));
  out.push(mv('cc-inter', 0, 'TED RECEBIDA 07444888000162', 1450000, undefined, undefined, '07.444.888/0001-62'));
  out.push(mv('cc-nu', -3, 'IFOOD *RESTAURANTE', -8790, undefined, undefined, undefined, 'pf-andre'));
  out.push(mv('cc-nu', -5, 'DISTRIBUICAO LUCROS OXYCOM', 1500000, undefined, undefined, '41.123.456/0001-07', 'pf-andre'));
  return out.sort((a, b) => b.data.localeCompare(a.data));
})();

export const PAGAR: ContaPagar[] = [
  { id: 'pg-1', companyId: 'emp-oxycom', descricao: 'Aluguel do escritório', fornecedorId: 'for-imob', fornecedorNome: 'Imobiliária Paulista', categoriaId: 'c-aluguel', valor: 680000, vencimento: d(2), competencia: MES, status: 'aprovado', origem: 'recorrente', recorrenteId: 'rc-aluguel' },
  { id: 'pg-2', companyId: 'emp-oxycom', descricao: 'Salários de dezembro', fornecedorNome: 'Folha de pagamento', categoriaId: 'c-folha', valor: 2140000, vencimento: d(2), competencia: MES, status: 'aguardando_aprovacao', origem: 'manual', aprovacaoId: 'apv-1' },
  { id: 'pg-3', companyId: 'emp-oxycom', descricao: 'Edição de vídeos · campanha Vitta', fornecedorId: 'for-freela', fornecedorNome: 'Marina Duarte (editora)', categoriaId: 'c-freela', valor: 420000, vencimento: d(5), competencia: MES, status: 'aguardando_aprovacao', origem: 'manual', aprovacaoId: 'apv-2' },
  { id: 'pg-4', companyId: 'emp-oxycom', descricao: 'Energia elétrica', fornecedorId: 'for-enel', fornecedorNome: 'Enel Distribuição SP', categoriaId: 'c-util', valor: 49980, vencimento: d(8), competencia: MES, status: 'aberto', origem: 'dda', codigoBarras: '83620000000499800481000012345678901234567890' },
  { id: 'pg-5', companyId: 'emp-oxycom', descricao: 'Honorários contábeis', fornecedorId: 'for-contab', fornecedorNome: 'Exata Contabilidade', categoriaId: 'c-contab', valor: 95000, vencimento: d(4), competencia: MES, status: 'agendado', origem: 'recorrente', recorrenteId: 'rc-contab' },
  { id: 'pg-6', companyId: 'emp-oxycom', descricao: 'Pró-labore sócios', fornecedorNome: 'Sócios', categoriaId: 'c-folha', valor: 1800000, vencimento: d(3), competencia: MES, status: 'aberto', origem: 'recorrente', recorrenteId: 'rc-prolabore' },
  { id: 'pg-7', companyId: 'emp-oxycom', descricao: 'Fatura cartão Itaú Corporate', fornecedorNome: 'Itaú Cartões', categoriaId: 'c-sw', valor: 148230, vencimento: d(9), competencia: MES, status: 'aberto', origem: 'cartao' },
  { id: 'pg-8', companyId: 'emp-oxycom', descricao: 'Mídia Meta Ads · Bravo (repasse)', fornecedorNome: 'Meta Platforms', categoriaId: 'c-midia', valor: 600000, vencimento: d(12), competencia: MES, status: 'aberto', origem: 'manual' },
  { id: 'pg-9', companyId: 'emp-oxycom', descricao: 'AWS · novembro', fornecedorId: 'for-aws', fornecedorNome: 'Amazon Web Services', categoriaId: 'c-sw', valor: 67230, vencimento: d(-1), competencia: MES, status: 'aberto', origem: 'dda' },
  { id: 'pg-10', companyId: 'emp-oxycom', descricao: 'Décimo terceiro · 2ª parcela', fornecedorNome: 'Folha de pagamento', categoriaId: 'c-folha', valor: 1070000, vencimento: d(17), competencia: MES, status: 'aberto', origem: 'manual' },
  { id: 'pg-11', companyId: 'emp-studio', descricao: 'Aluguel de equipamento', fornecedorNome: 'Rental Cine', categoriaId: 'c-freela', valor: 320000, vencimento: d(6), competencia: MES, status: 'aberto', origem: 'manual' },
];

const prev = (id: string, dias: number, fonte: ContaReceber['previsoes'][0]['fonte'], obs?: string, cumprida?: boolean) => ({ id, data: d(dias), registradaEm: d(Math.min(0, dias - 3)), fonte, observacao: obs, cumprida });
export const RECEBER: ContaReceber[] = [
  { id: 'rc-1', companyId: 'emp-oxycom', clienteId: 'cli-cnpa', clienteNome: 'Cia. Nacional de Planos Assistenciais', descricao: 'Gestão de conteúdo · NFS-e nº 2', valor: 381400, valorRecebido: 0, vencimento: d(7), competencia: MES, categoriaId: 'c-serv', status: 'aberto', origem: 'oxyfiscal', notaFiscal: { id: 'nf-2', numero: 2 }, cobrancaId: 'cob-1', reguaId: 'rg-padrao', previsoes: [] },
  { id: 'rc-2', companyId: 'emp-oxycom', clienteId: 'cli-vitta', clienteNome: 'Vitta Clínicas Integradas', descricao: 'Campanha institucional · novembro', valor: 850000, valorRecebido: 0, vencimento: d(-2), competencia: MES, categoriaId: 'c-serv', status: 'vencido', origem: 'oxyfiscal', notaFiscal: { id: 'nf-5', numero: 5 }, cobrancaId: 'cob-2', reguaId: 'rg-padrao', previsoes: [] },
  { id: 'rc-3', companyId: 'emp-oxycom', clienteId: 'cli-norte', clienteNome: 'Norte Engenharia S.A.', descricao: 'Fee mensal de comunicação', valor: 1450000, valorRecebido: 0, vencimento: d(-1), competencia: MES, categoriaId: 'c-serv', status: 'vencido', origem: 'oxyfiscal', notaFiscal: { id: 'nf-6', numero: 6 }, cobrancaId: 'cob-3', reguaId: 'rg-padrao', previsoes: [] },
  { id: 'rc-4', companyId: 'emp-oxycom', clienteId: 'cli-lumen', clienteNome: 'Lúmen Educação Digital', descricao: 'Produção de vídeos-aula (parcela 2/3)', valor: 420000, valorRecebido: 0, vencimento: d(-19), competencia: mesDe(d(-30)), categoriaId: 'c-serv', status: 'vencido', origem: 'manual', cobrancaId: 'cob-4', reguaId: 'rg-padrao', previsoes: [prev('pv-1', -5, 'cliente_whatsapp', '"Pago na sexta sem falta"', false), prev('pv-2', 4, 'cliente_whatsapp', '"Consigo dia ' + d(4).slice(8, 10) + '"')] },
  { id: 'rc-5', companyId: 'emp-oxycom', clienteId: 'cli-bravo', clienteNome: 'Bravo Pet Store', descricao: 'Gestão de redes + repasse de mídia', valor: 980000, valorRecebido: 0, vencimento: d(10), competencia: MES, categoriaId: 'c-serv', status: 'aberto', origem: 'oxyfiscal', notaFiscal: { id: 'nf-7', numero: 7 }, cobrancaId: 'cob-5', reguaId: 'rg-padrao', previsoes: [] },
  { id: 'rc-6', companyId: 'emp-oxycom', clienteId: 'cli-lumen', clienteNome: 'Lúmen Educação Digital', descricao: 'Produção de vídeos-aula (parcela 3/3)', valor: 420000, valorRecebido: 0, vencimento: d(11), competencia: MES, categoriaId: 'c-serv', status: 'aberto', origem: 'manual', reguaId: 'rg-padrao', previsoes: [] },
  { id: 'rc-7', companyId: 'emp-oxycom', clienteId: 'cli-cnpa', clienteNome: 'Cia. Nacional de Planos Assistenciais', descricao: 'Gestão de conteúdo · janeiro', valor: 1250000, valorRecebido: 0, vencimento: d(37), competencia: mesDe(d(30)), categoriaId: 'c-serv', status: 'aberto', origem: 'recorrente', reguaId: 'rg-padrao', previsoes: [] },
  { id: 'rc-8', companyId: 'emp-oxycom', clienteId: 'cli-vitta', clienteNome: 'Vitta Clínicas Integradas', descricao: 'Campanha institucional · dezembro', valor: 850000, valorRecebido: 0, vencimento: d(28), competencia: MES, categoriaId: 'c-serv', status: 'aberto', origem: 'recorrente', reguaId: 'rg-padrao', previsoes: [] },
  { id: 'rc-9', companyId: 'emp-oxycom', clienteId: 'cli-norte', clienteNome: 'Norte Engenharia S.A.', descricao: 'Fee mensal de comunicação · janeiro', valor: 1450000, valorRecebido: 0, vencimento: d(59), competencia: mesDe(d(30)), categoriaId: 'c-serv', status: 'aberto', origem: 'recorrente', reguaId: 'rg-padrao', previsoes: [] },
  { id: 'rc-10', companyId: 'emp-oxycom', clienteId: 'cli-bravo', clienteNome: 'Bravo Pet Store', descricao: 'Gestão de redes · janeiro', valor: 980000, valorRecebido: 0, vencimento: d(41), competencia: mesDe(d(30)), categoriaId: 'c-serv', status: 'aberto', origem: 'recorrente', reguaId: 'rg-padrao', previsoes: [] },
  { id: 'rc-11', companyId: 'emp-studio', clienteId: 'cli-bravo', clienteNome: 'Bravo Pet Store', descricao: 'Ensaio fotográfico de produtos', valor: 560000, valorRecebido: 0, vencimento: d(9), competencia: MES, categoriaId: 'c-serv', status: 'aberto', origem: 'oxyfiscal', previsoes: [] },
];

export const COBRANCAS: Cobranca[] = [
  { id: 'cob-1', receberId: 'rc-1', provedor: 'asaas', ambiente: 'sandbox', meio: 'boleto_pix', valor: 381400, vencimento: d(7), status: 'emitida', externoId: 'pay_sandbox_8812', linhaDigitavel: '46191.11002 00000.000000 00381.400017 1 00000000381400', pixCopiaECola: '00020126580014br.gov.bcb.pix0136sandbox-oxyfinance-cob1520400005303986540538145802BR', urlFatura: 'https://sandbox.asaas.com/i/sandbox8812', multaPct: 2, jurosMesPct: 1, emitidaEm: d(-1) },
  { id: 'cob-2', receberId: 'rc-2', provedor: 'asaas', ambiente: 'sandbox', meio: 'pix', valor: 850000, vencimento: d(-2), status: 'emitida', externoId: 'pay_sandbox_8813', pixCopiaECola: '00020126580014br.gov.bcb.pix0136sandbox-oxyfinance-cob2', urlFatura: 'https://sandbox.asaas.com/i/sandbox8813', multaPct: 2, jurosMesPct: 1, emitidaEm: d(-20) },
  { id: 'cob-3', receberId: 'rc-3', provedor: 'kobana', ambiente: 'sandbox', meio: 'boleto', valor: 1450000, vencimento: d(-1), status: 'emitida', externoId: 'kbn_sandbox_501', linhaDigitavel: '34191.09008 61207.727308 71444.640008 5 00000001450000', multaPct: 2, jurosMesPct: 1, emitidaEm: d(-25) },
  { id: 'cob-4', receberId: 'rc-4', provedor: 'asaas', ambiente: 'sandbox', meio: 'boleto_pix', valor: 420000, vencimento: d(-19), status: 'emitida', externoId: 'pay_sandbox_8790', urlFatura: 'https://sandbox.asaas.com/i/sandbox8790', multaPct: 2, jurosMesPct: 1, emitidaEm: d(-40) },
  { id: 'cob-5', receberId: 'rc-5', provedor: 'asaas', ambiente: 'sandbox', meio: 'boleto_pix', valor: 980000, vencimento: d(10), status: 'aguardando_aprovacao', multaPct: 2, jurosMesPct: 1 },
];

export const REGUAS: Regua[] = [{
  id: 'rg-padrao', companyId: 'emp-oxycom', nome: 'Régua padrão B2B', padrao: true, ativa: true, horario: '09:30', diasUteis: true,
  etapas: [
    { id: 'e-5', dias: -5, canais: ['email'], tom: 'lembrete', modelo: 'Olá, {{nome}}! Passando para lembrar que a fatura de {{valor}} vence em {{vencimento}}. Boleto e PIX: {{link}}' },
    { id: 'e0', dias: 0, canais: ['whatsapp', 'email'], tom: 'gentil', modelo: 'Oi, {{nome}}! Hoje vence a fatura de {{valor}}. Se preferir PIX, é só copiar: {{pix}}' },
    { id: 'e3', dias: 3, canais: ['whatsapp'], tom: 'gentil', modelo: '{{nome}}, ainda não identificamos o pagamento de {{valor}} (venc. {{vencimento}}). Consegue me dizer uma previsão?' },
    { id: 'e10', dias: 10, canais: ['whatsapp', 'email'], tom: 'firme', modelo: '{{nome}}, a fatura de {{valor}} está em aberto há 10 dias. Segue a 2ª via atualizada: {{link}}. Podemos combinar uma data?' },
    { id: 'e30', dias: 30, canais: ['email'], tom: 'formal', modelo: 'Prezados, informamos que a fatura de {{valor}}, vencida em {{vencimento}}, permanece em aberto. Solicitamos regularização.', exigeAprovacao: true },
  ],
}];

export const ENVIOS: EnvioCobranca[] = [
  { id: 'env-1', receberId: 'rc-2', etapaId: 'e0', canal: 'whatsapp', agendadoPara: `${d(-2)}T09:30`, status: 'lido', mensagem: 'Oi, Vitta! Hoje vence a fatura de R$ 8.500,00. Se preferir PIX, é só copiar: 000201…', sandbox: true },
  { id: 'env-2', receberId: 'rc-2', etapaId: 'e3', canal: 'whatsapp', agendadoPara: `${d(1)}T09:30`, status: 'agendado', mensagem: 'Vitta, ainda não identificamos o pagamento de R$ 8.500,00…', sandbox: true },
  { id: 'env-3', receberId: 'rc-4', etapaId: 'e10', canal: 'whatsapp', agendadoPara: `${d(-9)}T09:30`, status: 'respondido', resposta: 'Pago na sexta sem falta', mensagem: 'Lúmen, a fatura de R$ 4.200,00 está em aberto há 10 dias…', sandbox: true },
  { id: 'env-4', receberId: 'rc-4', etapaId: 'e3', canal: 'whatsapp', agendadoPara: `${d(-2)}T10:12`, status: 'respondido', resposta: `Consigo dia ${d(4).slice(8, 10)}`, mensagem: 'Oi, Lúmen! A promessa de sexta não se confirmou. Tem nova previsão?', sandbox: true },
  { id: 'env-5', receberId: 'rc-4', etapaId: 'e30', canal: 'email', agendadoPara: `${d(11)}T09:30`, status: 'aguardando_aprovacao', mensagem: 'Prezados, informamos que a fatura de R$ 4.200,00…', sandbox: true },
  { id: 'env-6', receberId: 'rc-1', etapaId: 'e-5', canal: 'email', agendadoPara: `${d(2)}T09:30`, status: 'agendado', mensagem: 'Olá, Cia. Nacional! Passando para lembrar…', sandbox: true },
  { id: 'env-7', receberId: 'rc-3', etapaId: 'e0', canal: 'email', agendadoPara: `${d(-1)}T09:30`, status: 'entregue', mensagem: 'Oi, Norte Engenharia! Hoje vence a fatura de R$ 14.500,00…', sandbox: true },
  { id: 'env-8', receberId: 'rc-3', etapaId: 'e3', canal: 'email', agendadoPara: `${d(2)}T09:30`, status: 'agendado', mensagem: 'Norte Engenharia, ainda não identificamos o pagamento…', sandbox: true },
];

export const DDA: BoletoDDA[] = [
  { id: 'dda-1', companyId: 'emp-oxycom', sacadoDocumento: '41.123.456/0001-07', sacadoTipo: 'pj', beneficiario: 'Enel Distribuição SP', beneficiarioDoc: '61.695.227/0001-93', valor: 49980, vencimento: d(8), linhaDigitavel: '83620000000499800481000012345678901234567890', status: 'importado', recebidoEm: d(-2), pagarId: 'pg-4' },
  { id: 'dda-2', companyId: 'emp-oxycom', sacadoDocumento: '41.123.456/0001-07', sacadoTipo: 'pj', beneficiario: 'Amazon Web Services Brasil Ltda', beneficiarioDoc: '23.412.247/0001-10', valor: 71890, vencimento: d(14), linhaDigitavel: '34191.79001 01043.510047 91020.150008 1 00000000071890', status: 'novo', recebidoEm: d(0) },
  { id: 'dda-3', companyId: 'emp-oxycom', sacadoDocumento: '41.123.456/0001-07', sacadoTipo: 'pj', beneficiario: 'Exata Contabil Servicos', beneficiarioDoc: '98.765.432/0001-11', valor: 189000, vencimento: d(3), linhaDigitavel: '23790.50400 41990.123456 78000.050806 7 00000000189000', status: 'novo', recebidoEm: d(0) },
  { id: 'dda-4', companyId: 'pf-andre', sacadoDocumento: '123.456.789-09', sacadoTipo: 'pf', beneficiario: 'Condomínio Ed. Aurora', beneficiarioDoc: '11.222.333/0001-44', valor: 112000, vencimento: d(7), linhaDigitavel: '00190.00009 02812.345678 90123.456789 1 00000000112000', status: 'novo', recebidoEm: d(-1) },
];

export const CARTOES: Cartao[] = [
  { id: 'car-1', companyId: 'emp-oxycom', apelido: 'Itaú Corporate', bandeira: 'Visa', final: '4421', limite: 3000000, fechamentoDia: 1, vencimentoDia: 10, faturaAtual: 148230, cor: '#2563eb' },
  { id: 'car-2', companyId: 'emp-oxycom', apelido: 'Inter Mastercard PJ', bandeira: 'Mastercard', final: '9087', limite: 1500000, fechamentoDia: 20, vencimentoDia: 28, faturaAtual: 62110, cor: '#7c3aed' },
  { id: 'car-3', companyId: 'pf-andre', apelido: 'Nubank Ultravioleta', bandeira: 'Mastercard', final: '1188', limite: 4500000, fechamentoDia: 3, vencimentoDia: 10, faturaAtual: 384570, cor: '#7c3aed' },
];

export const RECORRENTES: Recorrente[] = [
  { id: 'rc-aluguel', companyId: 'emp-oxycom', descricao: 'Aluguel do escritório', fornecedorNome: 'Imobiliária Paulista', categoriaId: 'c-aluguel', valor: 680000, frequencia: 'mensal', proximo: d(2), meio: 'boleto', tipo: 'despesa_fixa', ativa: true },
  { id: 'rc-prolabore', companyId: 'emp-oxycom', descricao: 'Pró-labore', fornecedorNome: 'Sócios', categoriaId: 'c-folha', valor: 1800000, frequencia: 'mensal', proximo: d(3), meio: 'pix', tipo: 'despesa_fixa', ativa: true },
  { id: 'rc-contab', companyId: 'emp-oxycom', descricao: 'Contabilidade', fornecedorNome: 'Exata Contabilidade', categoriaId: 'c-contab', valor: 95000, frequencia: 'mensal', proximo: d(4), meio: 'boleto', tipo: 'despesa_fixa', ativa: true },
  { id: 'rc-folha', companyId: 'emp-oxycom', descricao: 'Folha de pagamento', fornecedorNome: 'Colaboradores', categoriaId: 'c-folha', valor: 2140000, frequencia: 'mensal', proximo: d(32), meio: 'pix', tipo: 'despesa_fixa', ativa: true },
  { id: 'rc-gws', companyId: 'emp-oxycom', descricao: 'Google Workspace', fornecedorNome: 'Google', categoriaId: 'c-sw', valor: 38400, frequencia: 'mensal', proximo: d(21), meio: 'cartao', cartaoId: 'car-1', tipo: 'assinatura', ativa: true, usoUltimos30d: 'alto' },
  { id: 'rc-adobe', companyId: 'emp-oxycom', descricao: 'Adobe Creative Cloud', fornecedorNome: 'Adobe', categoriaId: 'c-sw', valor: 29900, frequencia: 'mensal', proximo: d(21), meio: 'cartao', cartaoId: 'car-1', tipo: 'assinatura', ativa: true, usoUltimos30d: 'alto', reajusteDetectado: 20.1 },
  { id: 'rc-openai', companyId: 'emp-oxycom', descricao: 'OpenAI API', fornecedorNome: 'OpenAI', categoriaId: 'c-sw', valor: 41000, frequencia: 'mensal', proximo: d(20), meio: 'cartao', cartaoId: 'car-1', tipo: 'assinatura', ativa: true, usoUltimos30d: 'alto' },
  { id: 'rc-vercel', companyId: 'emp-oxycom', descricao: 'Vercel', fornecedorNome: 'Vercel', categoriaId: 'c-sw', valor: 10500, frequencia: 'mensal', proximo: d(19), meio: 'cartao', cartaoId: 'car-1', tipo: 'assinatura', ativa: true, usoUltimos30d: 'alto' },
  { id: 'rc-notion', companyId: 'emp-oxycom', descricao: 'Notion Plus (8 lugares)', fornecedorNome: 'Notion', categoriaId: 'c-sw', valor: 32000, frequencia: 'mensal', proximo: d(12), meio: 'cartao', cartaoId: 'car-2', tipo: 'assinatura', ativa: true, usoUltimos30d: 'baixo' },
  { id: 'rc-linkedin', companyId: 'emp-oxycom', descricao: 'LinkedIn Sales Navigator', fornecedorNome: 'LinkedIn', categoriaId: 'c-mkt', valor: 58900, frequencia: 'mensal', proximo: d(15), meio: 'cartao', cartaoId: 'car-2', tipo: 'assinatura', ativa: true, usoUltimos30d: 'baixo' },
  { id: 'rc-canva', companyId: 'emp-oxycom', descricao: 'Canva Teams', fornecedorNome: 'Canva', categoriaId: 'c-sw', valor: 65880, frequencia: 'anual', proximo: d(48), meio: 'cartao', cartaoId: 'car-1', tipo: 'assinatura', ativa: true, usoUltimos30d: 'medio' },
  { id: 'rc-enel', companyId: 'emp-oxycom', descricao: 'Energia elétrica', fornecedorNome: 'Enel', categoriaId: 'c-util', valor: 49000, frequencia: 'mensal', proximo: d(38), meio: 'boleto', tipo: 'despesa_fixa', ativa: true },
];

export const METAS: Meta[] = [
  { id: 'mt-1', companyId: 'emp-oxycom', nome: 'Faturamento mensal', indicador: 'receita', alvo: 5000000, periodo: MES },
  { id: 'mt-2', companyId: 'emp-oxycom', nome: 'Margem líquida', indicador: 'margem', alvo: 2000, periodo: MES },
  { id: 'mt-3', companyId: 'emp-oxycom', nome: 'Teto de software', indicador: 'despesa_categoria', alvo: 180000, periodo: MES, categoriaId: 'c-sw' },
  { id: 'mt-4', companyId: 'emp-oxycom', nome: 'Caixa mínimo', indicador: 'caixa_minimo', alvo: 3000000, periodo: MES },
  { id: 'mt-5', companyId: 'emp-oxycom', nome: 'Inadimplência máxima', indicador: 'inadimplencia', alvo: 800, periodo: MES },
];

export const APROVACOES: Aprovacao[] = [
  { id: 'apv-1', companyId: 'emp-oxycom', tipo: 'pagamento', referenciaId: 'pg-2', resumo: 'Salários de dezembro · 6 colaboradores via PIX (Itaú PJ)', valor: 2140000, solicitadoPor: 'Agente OxyFinance', solicitadoEm: `${d(-1)}T16:20`, status: 'pendente', hash: 'a3f9c01b7e2d4410', aprovadores: [{ usuario: 'André Cintra', em: `${d(-1)}T18:02`, decisao: 'aprovada' }], exigidos: 2 },
  { id: 'apv-2', companyId: 'emp-oxycom', tipo: 'pagamento', referenciaId: 'pg-3', resumo: 'Edição de vídeos · Marina Duarte · PIX', valor: 420000, solicitadoPor: 'Camila (financeiro)', solicitadoEm: `${HOJE}T08:40`, status: 'pendente', hash: '5b11e9a0c3d27f88', aprovadores: [], exigidos: 1 },
  { id: 'apv-3', companyId: 'emp-oxycom', tipo: 'cobranca', referenciaId: 'cob-5', resumo: 'Emitir boleto + PIX para Bravo Pet Store (Asaas sandbox)', valor: 980000, solicitadoPor: 'Agente OxyFinance', solicitadoEm: `${HOJE}T07:15`, status: 'pendente', hash: '9e0d6612ab4c3f01', aprovadores: [], exigidos: 1 },
  { id: 'apv-4', companyId: 'emp-oxycom', tipo: 'envio_cobranca', referenciaId: 'env-5', resumo: 'Notificação formal por e-mail para Lúmen Educação (30 dias)', valor: 420000, solicitadoPor: 'Agente OxyFinance', solicitadoEm: `${HOJE}T07:15`, status: 'pendente', hash: 'c77a01e5f9b2d341', aprovadores: [], exigidos: 1 },
];

export const AUDITORIA: EventoAuditoria[] = [
  { id: 'au-1', em: `${HOJE}T08:40`, usuario: 'Camila (financeiro)', acao: 'solicitou aprovação', entidade: 'pagamento', entidadeId: 'pg-3', detalhe: 'R$ 4.200,00 · Marina Duarte', ip: '177.92.x.x' },
  { id: 'au-2', em: `${HOJE}T08:01`, usuario: 'Sistema', acao: 'sincronizou extrato', entidade: 'conta', entidadeId: 'cc-asaas', detalhe: 'Asaas sandbox · 3 lançamentos' },
  { id: 'au-3', em: `${HOJE}T07:58`, usuario: 'Sistema', acao: 'sincronizou extrato', entidade: 'conta', entidadeId: 'cc-itau', detalhe: 'Pluggy sandbox · 7 lançamentos novos' },
  { id: 'au-4', em: `${HOJE}T07:15`, usuario: 'Agente OxyFinance', acao: 'propôs emissão de cobrança', entidade: 'cobranca', entidadeId: 'cob-5', detalhe: 'NFS-e nº 7 importada do OxyFiscal' },
  { id: 'au-5', em: `${HOJE}T06:00`, usuario: 'Sistema', acao: 'consultou DDA', entidade: 'dda', detalhe: 'Kobana sandbox · 2 boletos novos (1 com alerta)' },
  { id: 'au-6', em: `${d(-1)}T18:02`, usuario: 'André Cintra', acao: 'aprovou (1 de 2)', entidade: 'aprovacao', entidadeId: 'apv-1', detalhe: 'Salários de dezembro', ip: '189.40.x.x' },
  { id: 'au-7', em: `${d(-2)}T10:12`, usuario: 'Agente OxyFinance', acao: 'registrou previsão de pagamento', entidade: 'receber', entidadeId: 'rc-4', detalhe: `Lúmen: "Consigo dia ${d(4).slice(8, 10)}" (WhatsApp)` },
  { id: 'au-8', em: `${d(-20)}T11:00`, usuario: 'André Cintra', acao: 'concedeu consentimento Open Finance', entidade: 'consentimento', entidadeId: 'cons-nu', detalhe: 'Nubank · contas, transações e cartões · 12 meses' },
];

export const INTEGRACOES: Integracao[] = [
  { id: 'oxyfiscal', nome: 'OxyFiscal', funcao: 'Notas fiscais autorizadas → contas a receber; impostos das notas → provisão', ambiente: 'sandbox', status: 'conectado', ultimaChamada: `${HOJE}T07:15` },
  { id: 'pluggy', nome: 'Pluggy', funcao: 'Open Finance: contas PF/PJ, extratos, cartões e consentimentos', ambiente: 'sandbox', status: 'conectado', ultimaChamada: `${HOJE}T07:58` },
  { id: 'kobana', nome: 'Kobana', funcao: 'DDA (boletos contra CPFs/CNPJs) e emissão de boletos registrados', ambiente: 'sandbox', status: 'conectado', ultimaChamada: `${HOJE}T06:00` },
  { id: 'asaas', nome: 'Asaas', funcao: 'Cobranças PIX e boleto, webhooks de pagamento', ambiente: 'sandbox', status: 'conectado', ultimaChamada: `${HOJE}T08:01` },
  { id: 'whatsapp', nome: 'Meta WhatsApp Cloud API', funcao: 'Régua de cobrança e respostas do cliente (modelos aprovados pela Meta)', ambiente: 'sandbox', status: 'aguardando_credenciais' },
  { id: 'resend', nome: 'Resend', funcao: 'E-mails de cobrança e resumos financeiros (domínio oxycom.tech)', ambiente: 'sandbox', status: 'aguardando_credenciais' },
  { id: 'openai', nome: 'OpenAI', funcao: 'Assistente financeiro, categorização e leitura de respostas', ambiente: 'producao', status: 'conectado' },
];

/** Notas autorizadas no OxyFiscal ainda sem conta a receber (para a tela de importação). */
export const NOTAS_OXYFISCAL = [
  { id: 'nf-8', companyId: 'emp-oxycom', numero: 8, cliente: 'Norte Engenharia S.A.', clienteId: 'cli-norte', valor: 1450000, liquido: 1382150, emitidaEm: d(-1), competencia: MES, retencoes: 67850 },
  { id: 'nf-9', companyId: 'emp-oxycom', numero: 9, cliente: 'Vitta Clínicas Integradas', clienteId: 'cli-vitta', valor: 320000, liquido: 305120, emitidaEm: d(0), competencia: MES, retencoes: 14880 },
];
