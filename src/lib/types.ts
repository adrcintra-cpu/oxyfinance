/**
 * OxyFinance · tipos de domínio.
 * Valores monetários sempre em CENTAVOS (inteiros). Datas em AAAA-MM-DD (locais, sem fuso).
 * Empresas, organizações, membros e clientes vêm do OxyFiscal/Oxyhub (esquema `fiscal`) — não são duplicados aqui.
 */

export type Papel = 'dono' | 'admin' | 'financeiro' | 'contador' | 'leitura';
export type TipoPessoa = 'pf' | 'pj';

export interface Empresa {
  id: string; orgId: string; cnpj: string; razao: string; fantasia: string;
  regime: 'simples' | 'presumido' | 'real' | 'mei'; tipo: TipoPessoa;
}

/** Cliente/fornecedor. Clientes vêm de fiscal.clients; fornecedores ficam em finance.counterparties. */
export interface Contraparte {
  id: string; companyId: string; nome: string; documento?: string; tipo: TipoPessoa;
  email?: string; whatsapp?: string; papel: 'cliente' | 'fornecedor' | 'ambos';
  origem: 'oxyfiscal' | 'oxyfinance';
  /** LGPD: canais autorizados para cobrança. */
  optIn: { email: boolean; whatsapp: boolean };
}

// ---------- Open Finance ----------
export type StatusConsentimento = 'ativo' | 'expirando' | 'expirado' | 'revogado' | 'pendente';
export interface ConsentimentoBancario {
  id: string; companyId: string; provedor: 'pluggy'; itemId: string;
  instituicao: string; titularDocumento: string; titularTipo: TipoPessoa;
  escopos: ('ACCOUNTS' | 'TRANSACTIONS' | 'CREDIT_CARDS' | 'INVESTMENTS')[];
  concedidoEm: string; expiraEm: string; status: StatusConsentimento; concedidoPor: string;
}

export interface ContaBancaria {
  id: string; companyId: string; consentimentoId?: string; banco: string; codigoBanco: string;
  agencia: string; numero: string; tipo: 'corrente' | 'poupanca' | 'pagamento' | 'cartao';
  titularTipo: TipoPessoa; apelido: string; saldo: number; saldoEm: string; cor: string; ultimaSincronizacao?: string;
}

export interface Movimento {
  id: string; contaId: string; companyId: string; data: string; descricao: string;
  valor: number; // positivo = entrada; negativo = saída
  categoriaId?: string; categoriaOrigem?: 'regra' | 'ia' | 'manual' | 'historico'; confianca?: number;
  conciliadoCom?: { tipo: 'pagar' | 'receber'; id: string; metodo: 'automatico' | 'manual'; score: number };
  externoId?: string; contraparteDoc?: string;
}

// ---------- Plano de contas ----------
export type GrupoDRE =
  | 'receita_bruta' | 'deducoes' | 'custos' | 'despesas_pessoal' | 'despesas_adm' | 'despesas_comerciais'
  | 'despesas_financeiras' | 'receitas_financeiras' | 'impostos_lucro' | 'investimentos' | 'transferencias' | 'nao_operacional';
export interface Categoria { id: string; nome: string; tipo: 'receita' | 'despesa' | 'neutra'; grupo: GrupoDRE; cor: string; palavras: string[] }

// ---------- Contas a pagar / receber ----------
export type StatusPagar = 'aberto' | 'aguardando_aprovacao' | 'aprovado' | 'agendado' | 'pago' | 'vencido' | 'cancelado';
export interface ContaPagar {
  id: string; companyId: string; descricao: string; fornecedorId?: string; fornecedorNome: string;
  categoriaId: string; valor: number; vencimento: string; competencia: string;
  status: StatusPagar; origem: 'manual' | 'dda' | 'recorrente' | 'cartao' | 'imposto';
  codigoBarras?: string; contaPagamentoId?: string; pagoEm?: string; recorrenteId?: string;
  aprovacaoId?: string; anexos?: string[];
}

export type StatusReceber = 'aberto' | 'vencido' | 'pago' | 'cancelado' | 'parcial';
export interface ContaReceber {
  id: string; companyId: string; clienteId: string; clienteNome: string; descricao: string;
  valor: number; valorRecebido: number; vencimento: string; competencia: string; categoriaId: string;
  status: StatusReceber; origem: 'manual' | 'oxyfiscal' | 'recorrente';
  notaFiscal?: { id: string; numero: number; chave?: string };
  cobrancaId?: string; reguaId?: string; recebidoEm?: string;
  previsoes: PrevisaoPagamento[];
}

export interface PrevisaoPagamento {
  id: string; data: string; valor?: number; registradaEm: string; fonte: 'cliente_whatsapp' | 'cliente_email' | 'manual' | 'ia';
  observacao?: string; cumprida?: boolean;
}

// ---------- Cobranças ----------
export type MeioCobranca = 'pix' | 'boleto' | 'boleto_pix';
export type StatusCobranca = 'rascunho' | 'aguardando_aprovacao' | 'emitida' | 'paga' | 'cancelada' | 'expirada';
export interface Cobranca {
  id: string; receberId: string; provedor: 'asaas' | 'kobana'; ambiente: 'sandbox' | 'producao';
  meio: MeioCobranca; valor: number; vencimento: string; status: StatusCobranca;
  externoId?: string; linhaDigitavel?: string; pixCopiaECola?: string; urlFatura?: string;
  multaPct?: number; jurosMesPct?: number; descontoAte?: { data: string; valor: number };
  emitidaEm?: string; pagaEm?: string;
}

// ---------- Régua de cobrança ----------
export type CanalCobranca = 'whatsapp' | 'email';
export interface EtapaRegua {
  id: string; dias: number; // negativo = antes do vencimento; 0 = no dia; positivo = depois
  canais: CanalCobranca[]; tom: 'lembrete' | 'gentil' | 'firme' | 'formal';
  modelo: string; // texto com variáveis {{nome}}, {{valor}}, {{vencimento}}, {{link}}, {{pix}}
  exigeAprovacao?: boolean;
}
export interface Regua { id: string; companyId: string; nome: string; padrao: boolean; etapas: EtapaRegua[]; horario: string; diasUteis: boolean; ativa: boolean }

export type StatusEnvio = 'agendado' | 'aguardando_aprovacao' | 'enviado' | 'entregue' | 'lido' | 'respondido' | 'falhou' | 'interrompido';
export interface EnvioCobranca {
  id: string; receberId: string; etapaId: string; canal: CanalCobranca; agendadoPara: string; status: StatusEnvio;
  mensagem: string; motivoInterrupcao?: string; resposta?: string; sandbox: boolean;
}

// ---------- DDA ----------
export interface BoletoDDA {
  id: string; companyId: string; sacadoDocumento: string; sacadoTipo: TipoPessoa;
  beneficiario: string; beneficiarioDoc: string; valor: number; vencimento: string; linhaDigitavel: string;
  status: 'novo' | 'importado' | 'ignorado' | 'suspeito'; recebidoEm: string; alerta?: string; pagarId?: string;
}

// ---------- Cartões, assinaturas, recorrências ----------
export interface Cartao { id: string; companyId: string; apelido: string; bandeira: string; final: string; limite: number; fechamentoDia: number; vencimentoDia: number; faturaAtual: number; cor: string }
export interface Recorrente {
  id: string; companyId: string; descricao: string; fornecedorNome: string; categoriaId: string; valor: number;
  frequencia: 'mensal' | 'anual' | 'semanal' | 'trimestral'; proximo: string; meio: 'cartao' | 'boleto' | 'debito' | 'pix';
  cartaoId?: string; tipo: 'assinatura' | 'despesa_fixa'; ativa: boolean; usoUltimos30d?: 'alto' | 'medio' | 'baixo' | 'sem_dados'; reajusteDetectado?: number;
}

// ---------- Metas, impostos ----------
export interface Meta { id: string; companyId: string; nome: string; indicador: 'receita' | 'margem' | 'despesa_categoria' | 'caixa_minimo' | 'inadimplencia'; alvo: number; periodo: string; categoriaId?: string }
export interface ProvisaoImposto { id: string; companyId: string; tributo: string; competencia: string; base: number; aliquota: number; valor: number; vencimento: string; fonte: 'oxyfiscal' | 'estimativa'; status: 'provisionado' | 'pago' | 'em_aberto' }

// ---------- Aprovação humana ----------
export type TipoAprovacao = 'pagamento' | 'cobranca' | 'envio_cobranca' | 'cancelamento' | 'transferencia' | 'acao_ia';
export interface Aprovacao {
  id: string; companyId: string; tipo: TipoAprovacao; referenciaId: string; resumo: string; valor: number;
  solicitadoPor: string; solicitadoEm: string; status: 'pendente' | 'aprovada' | 'rejeitada' | 'expirada';
  /** Hash SHA-256 do payload aprovado: qualquer mudança invalida a aprovação. */
  hash: string; aprovadores: { usuario: string; em: string; decisao: 'aprovada' | 'rejeitada' }[];
  exigidos: number; motivo?: string;
}

export interface EventoAuditoria { id: string; em: string; usuario: string; acao: string; entidade: string; entidadeId?: string; detalhe?: string; ip?: string }

export interface Integracao { id: 'pluggy' | 'kobana' | 'asaas' | 'whatsapp' | 'resend' | 'openai' | 'oxyfiscal'; nome: string; funcao: string; ambiente: 'sandbox' | 'producao' | 'desligado'; status: 'conectado' | 'aguardando_credenciais' | 'erro'; ultimaChamada?: string }

export interface Resumo { periodo: 'diario' | 'semanal' | 'mensal'; geradoEm: string; titulo: string; destaques: string[]; alertas: string[]; recomendacoes: string[] }

export interface Insight { id: string; severidade: 'info' | 'atencao' | 'critico' | 'oportunidade'; titulo: string; texto: string; acao?: { rotulo: string; rota: string }; impacto?: number }
