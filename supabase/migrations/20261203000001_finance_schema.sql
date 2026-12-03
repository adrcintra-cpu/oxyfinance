-- OxyFinance · esquema isolado "finance" no projeto oxyhub-approval (mesmo login do Hub e do OxyFiscal).
-- Reaproveita sem duplicar: fiscal.organizations, fiscal.org_members (papéis), fiscal.companies (empresas e PF),
-- fiscal.clients (clientes) e fiscal.invoices (notas autorizadas → contas a receber).
-- Valores em centavos (bigint). Nada do esquema public nem do fiscal é alterado, exceto 1 coluna nova em organizations.
create schema if not exists finance;
grant usage on schema finance to authenticated, service_role;
set search_path to finance, fiscal, public, extensions;

-- Trava de produção do financeiro (independente da trava da NFS-e). Só o dono liga, pelo servidor.
alter table fiscal.organizations add column if not exists finance_producao_liberada boolean not null default false;
-- Perfis PF (finanças pessoais do sócio) usam a mesma tabela de empresas, marcados como 'pf'. O OxyFiscal deve listar só 'pj'.
alter table fiscal.companies add column if not exists tipo_pessoa text not null default 'pj' check (tipo_pessoa in ('pf','pj'));

create type finance.tipo_pessoa as enum ('pf', 'pj');
create type finance.status_consentimento as enum ('pendente', 'ativo', 'expirando', 'expirado', 'revogado');
create type finance.status_pagar as enum ('aberto', 'aguardando_aprovacao', 'aprovado', 'agendado', 'pago', 'vencido', 'cancelado');
create type finance.status_receber as enum ('aberto', 'vencido', 'pago', 'cancelado', 'parcial');
create type finance.status_cobranca as enum ('rascunho', 'aguardando_aprovacao', 'emitida', 'paga', 'cancelada', 'expirada');
create type finance.status_envio as enum ('agendado', 'aguardando_aprovacao', 'enviado', 'entregue', 'lido', 'respondido', 'falhou', 'interrompido');
create type finance.status_aprovacao as enum ('pendente', 'aprovada', 'rejeitada', 'expirada', 'executada');
create type finance.grupo_dre as enum ('receita_bruta','deducoes','custos','despesas_pessoal','despesas_adm','despesas_comerciais','despesas_financeiras','receitas_financeiras','impostos_lucro','investimentos','transferencias','nao_operacional');

-- ---------- Fornecedores (clientes vêm de fiscal.clients) ----------
create table finance.suppliers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  nome text not null, documento text, tipo finance.tipo_pessoa not null default 'pj',
  email text, chave_pix text,
  criado_em timestamptz not null default now(),
  unique (company_id, documento)
);
-- Preferências de cobrança por cliente do OxyFiscal (opt-in LGPD), sem copiar o cadastro.
create table finance.client_prefs (
  client_id uuid primary key references fiscal.clients(id) on delete cascade,
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  optin_email boolean not null default true,
  optin_whatsapp boolean not null default false,
  optin_registrado_em timestamptz, optin_fonte text,
  regua_id uuid, nao_cobrar boolean not null default false,
  asaas_customer_id text
);

-- ---------- Open Finance ----------
create table finance.bank_consents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  provedor text not null default 'pluggy',
  item_id text not null,
  instituicao text not null,
  titular_documento text not null, titular_tipo finance.tipo_pessoa not null,
  escopos text[] not null,
  finalidade text not null default 'Gestão financeira e conciliação',
  concedido_por uuid references auth.users(id), concedido_em timestamptz not null default now(),
  expira_em timestamptz not null,
  status finance.status_consentimento not null default 'pendente',
  revogado_em timestamptz, revogado_por uuid references auth.users(id),
  unique (provedor, item_id)
);
create table finance.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  consent_id uuid references finance.bank_consents(id) on delete set null,
  externo_id text, banco text not null, codigo_banco text, agencia text,
  numero_mascarado text,                        -- só os 4 últimos dígitos (minimização)
  tipo text not null check (tipo in ('corrente','poupanca','pagamento','cartao','investimento')),
  titular_tipo finance.tipo_pessoa not null, apelido text not null,
  saldo_centavos bigint not null default 0, saldo_em timestamptz,
  ultima_sincronizacao timestamptz, ativo boolean not null default true,
  unique (company_id, externo_id)
);
create table finance.categories (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references fiscal.organizations(id) on delete cascade,   -- null = plano de contas padrão
  nome text not null, tipo text not null check (tipo in ('receita','despesa','neutra')),
  grupo finance.grupo_dre not null, cor text, palavras text[] not null default '{}', ativo boolean not null default true
);
create table finance.transactions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  account_id uuid not null references finance.bank_accounts(id) on delete cascade,
  externo_id text,                               -- id da transação no provedor (idempotência)
  data date not null, descricao text not null, valor_centavos bigint not null,
  contraparte_documento text, contraparte_nome text,
  category_id uuid references finance.categories(id),
  categoria_origem text check (categoria_origem in ('regra','historico','ia','manual')), confianca numeric(4,3),
  conciliado_tipo text check (conciliado_tipo in ('pagar','receber')), conciliado_id uuid, conciliado_metodo text, conciliado_score numeric(4,3),
  bruto jsonb, criado_em timestamptz not null default now(),
  unique (account_id, externo_id)
);
create index on finance.transactions(company_id, data desc);
create index on finance.transactions(company_id) where category_id is null;

-- ---------- Pagar / receber ----------
create table finance.payables (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  supplier_id uuid references finance.suppliers(id), favorecido text not null,
  descricao text not null, category_id uuid references finance.categories(id),
  valor_centavos bigint not null check (valor_centavos > 0), vencimento date not null, competencia date not null,
  status finance.status_pagar not null default 'aberto',
  origem text not null check (origem in ('manual','dda','recorrente','cartao','imposto')),
  codigo_barras text, chave_pix text, pago_em date, recurring_id uuid, dda_id uuid,
  criado_por uuid references auth.users(id), criado_em timestamptz not null default now()
);
create index on finance.payables(company_id, vencimento);
create table finance.receivables (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  client_id uuid not null references fiscal.clients(id),
  invoice_id uuid unique references fiscal.invoices(id),      -- 1 nota → 1 conta a receber (sem duplicar)
  descricao text not null, category_id uuid references finance.categories(id),
  valor_centavos bigint not null check (valor_centavos > 0), recebido_centavos bigint not null default 0,
  vencimento date not null, competencia date not null,
  status finance.status_receber not null default 'aberto',
  origem text not null check (origem in ('manual','oxyfiscal','recorrente')),
  regua_id uuid, recebido_em date, criado_em timestamptz not null default now()
);
create index on finance.receivables(company_id, vencimento);
create table finance.payment_forecasts (
  id uuid primary key default gen_random_uuid(),
  receivable_id uuid not null references finance.receivables(id) on delete cascade,
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  data date not null, valor_centavos bigint,
  fonte text not null check (fonte in ('cliente_whatsapp','cliente_email','manual','ia')),
  observacao text, cumprida boolean, registrada_por uuid references auth.users(id), registrada_em timestamptz not null default now()
);

-- ---------- Cobranças e régua ----------
create table finance.charges (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  receivable_id uuid not null references finance.receivables(id) on delete cascade,
  provedor text not null check (provedor in ('asaas','kobana')), ambiente text not null default 'sandbox' check (ambiente in ('sandbox','producao')),
  meio text not null check (meio in ('pix','boleto','boleto_pix')),
  valor_centavos bigint not null, vencimento date not null, status finance.status_cobranca not null default 'rascunho',
  externo_id text, linha_digitavel text, pix_copia_cola text, url_fatura text,
  multa_pct numeric(5,2) default 2, juros_mes_pct numeric(5,2) default 1,
  approval_id uuid, emitida_em timestamptz, paga_em timestamptz,
  unique (provedor, externo_id)
);
create table finance.dunning_rules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  nome text not null, padrao boolean not null default false, ativa boolean not null default true,
  horario time not null default '09:30', dias_uteis boolean not null default true,
  etapas jsonb not null   -- [{id, dias, canais[], tom, modelo, exigeAprovacao, templateWhatsapp}]
);
create table finance.dunning_messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  receivable_id uuid not null references finance.receivables(id) on delete cascade,
  etapa_id text not null, canal text not null check (canal in ('whatsapp','email')),
  agendado_para timestamptz not null, status finance.status_envio not null default 'agendado',
  mensagem text not null, destino_hash text,           -- destino guardado só como hash (minimização)
  externo_id text, resposta text, motivo_interrupcao text, sandbox boolean not null default true,
  enviado_em timestamptz, unique (receivable_id, etapa_id, canal)
);
create index on finance.dunning_messages(status, agendado_para) where status = 'agendado';

-- ---------- DDA, cartões, recorrências, metas, impostos ----------
create table finance.dda_boletos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  sacado_documento text not null, sacado_tipo finance.tipo_pessoa not null,
  beneficiario text not null, beneficiario_documento text not null,
  valor_centavos bigint not null, vencimento date not null, linha_digitavel text not null,
  status text not null default 'novo' check (status in ('novo','importado','ignorado','suspeito')),
  alerta text, payable_id uuid references finance.payables(id), externo_id text unique, recebido_em timestamptz not null default now()
);
create table finance.cards (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  account_id uuid references finance.bank_accounts(id), apelido text not null, bandeira text, final char(4),
  limite_centavos bigint, fechamento_dia int, vencimento_dia int
);
create table finance.recurring (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  descricao text not null, favorecido text not null, category_id uuid references finance.categories(id),
  valor_centavos bigint not null, frequencia text not null check (frequencia in ('semanal','mensal','trimestral','anual')),
  proximo date not null, meio text not null, card_id uuid references finance.cards(id),
  tipo text not null check (tipo in ('assinatura','despesa_fixa')), ativa boolean not null default true
);
create table finance.goals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  nome text not null, indicador text not null, alvo bigint not null, periodo date not null, category_id uuid references finance.categories(id)
);
create table finance.tax_provisions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  tributo text not null, competencia date not null, base_centavos bigint not null, aliquota numeric(7,4) not null,
  valor_centavos bigint not null, vencimento date not null, fonte text not null check (fonte in ('oxyfiscal','estimativa')),
  status text not null default 'provisionado', unique (company_id, tributo, competencia)
);

-- ---------- Aprovação humana ----------
create table finance.approvals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  tipo text not null check (tipo in ('pagamento','cobranca','envio_cobranca','cancelamento','transferencia','acao_ia')),
  referencia_id uuid not null, resumo text not null, valor_centavos bigint not null,
  payload jsonb not null, hash char(64) not null,        -- SHA-256 do JSON canônico do payload
  exigidos int not null default 1 check (exigidos between 1 and 3),
  status finance.status_aprovacao not null default 'pendente',
  solicitado_por uuid references auth.users(id), solicitado_por_ia boolean not null default false,
  solicitado_em timestamptz not null default now(), expira_em timestamptz not null default now() + interval '72 hours',
  token_hash char(64), token_usado_em timestamptz, motivo text
);
create table finance.approval_votes (
  approval_id uuid not null references finance.approvals(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  decisao text not null check (decisao in ('aprovada','rejeitada')),
  em timestamptz not null default now(), ip inet, mfa boolean not null default false,
  primary key (approval_id, user_id)                     -- a mesma pessoa não vota duas vezes
);

-- ---------- Integrações, webhooks, IA, auditoria ----------
create table finance.integration_credentials (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references fiscal.organizations(id) on delete cascade,
  provedor text not null check (provedor in ('pluggy','kobana','asaas','whatsapp','resend')),
  ambiente text not null default 'sandbox' check (ambiente in ('sandbox','producao')),
  segredo_cifrado text not null, dek_cifrada text not null,   -- AES-256-GCM envelope (mesmo cofre do OxyFiscal)
  meta jsonb not null default '{}'::jsonb, atualizado_em timestamptz not null default now(),
  unique (org_id, provedor, ambiente)
);
create table finance.webhook_events (
  id bigint generated always as identity primary key,
  provedor text not null, evento_id text not null, tipo text, payload jsonb not null,
  recebido_em timestamptz not null default now(), processado_em timestamptz, erro text,
  unique (provedor, evento_id)                             -- idempotência
);
create table finance.ai_messages (
  id bigint generated always as identity primary key,
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  user_id uuid references auth.users(id), papel text not null, conteudo text not null, ferramentas jsonb,
  criado_em timestamptz not null default now()
);
create table finance.summaries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references fiscal.companies(id) on delete cascade,
  periodo text not null check (periodo in ('diario','semanal','mensal')), referencia date not null,
  conteudo jsonb not null, enviado_para text[], criado_em timestamptz not null default now(),
  unique (company_id, periodo, referencia)
);
create table finance.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid, company_id uuid, user_id uuid, ator text not null default 'pessoa' check (ator in ('pessoa','sistema','ia')),
  acao text not null, entidade text not null, entidade_id uuid, dados jsonb, ip inet,
  criado_em timestamptz not null default now()
);
create index on finance.audit_log(company_id, criado_em desc);

-- Auditoria imutável: nem o service role altera ou apaga linhas.
create or replace function finance.bloquear_alteracao() returns trigger language plpgsql set search_path = finance as $$
begin raise exception 'audit_log é somente inserção'; end $$;
create trigger audit_imutavel before update or delete on finance.audit_log for each row execute function finance.bloquear_alteracao();

create or replace function finance.auditar() returns trigger language plpgsql security definer set search_path = finance, fiscal, public as $$
declare v_company uuid; v_org uuid;
begin
  v_company := coalesce((to_jsonb(new) ->> 'company_id')::uuid, (to_jsonb(old) ->> 'company_id')::uuid);
  select org_id into v_org from fiscal.companies where id = v_company;
  insert into finance.audit_log(org_id, company_id, user_id, ator, acao, entidade, entidade_id, dados)
  values (v_org, v_company, auth.uid(), case when auth.uid() is null then 'sistema' else 'pessoa' end, tg_op, tg_table_name,
          coalesce((to_jsonb(new)->>'id')::uuid, (to_jsonb(old)->>'id')::uuid),
          jsonb_build_object('antes', case when tg_op <> 'INSERT' then to_jsonb(old) - 'bruto' end, 'depois', case when tg_op <> 'DELETE' then to_jsonb(new) - 'bruto' end));
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['bank_consents','payables','receivables','charges','dunning_rules','approvals','recurring','client_prefs'] loop
    execute format('create trigger auditar_%1$s after insert or update or delete on finance.%1$s for each row execute function finance.auditar()', t);
  end loop;
end $$;

-- Aprovação: quando os votos "aprovada" atingem o exigido, a aprovação muda de estado. Rejeição encerra.
create or replace function finance.apurar_votos() returns trigger language plpgsql security definer set search_path = finance, public as $$
declare v_exig int; v_sim int; v_nao int;
begin
  select exigidos into v_exig from finance.approvals where id = new.approval_id and status = 'pendente' for update;
  if v_exig is null then raise exception 'Aprovação não está pendente'; end if;
  select count(*) filter (where decisao = 'aprovada'), count(*) filter (where decisao = 'rejeitada') into v_sim, v_nao from finance.approval_votes where approval_id = new.approval_id;
  if v_nao > 0 then update finance.approvals set status = 'rejeitada' where id = new.approval_id;
  elsif v_sim >= v_exig then update finance.approvals set status = 'aprovada' where id = new.approval_id; end if;
  return new;
end $$;
create trigger apurar_votos after insert on finance.approval_votes for each row execute function finance.apurar_votos();

-- ---------- RLS: mesmas regras do OxyFiscal (fiscal.empresas_do_usuario / fiscal.pode_editar) ----------
do $$ declare t text; begin
  foreach t in array array['suppliers','client_prefs','bank_consents','bank_accounts','transactions','payables','receivables','payment_forecasts','charges',
                           'dunning_rules','dunning_messages','dda_boletos','cards','recurring','goals','tax_provisions','approvals','ai_messages','summaries'] loop
    execute format('alter table finance.%I enable row level security', t);
    execute format('create policy "finance: leitura por empresa" on finance.%I for select to authenticated using (company_id in (select fiscal.empresas_do_usuario()))', t);
    execute format('create policy "finance: escrita por quem edita" on finance.%I for all to authenticated using (fiscal.pode_editar(company_id)) with check (fiscal.pode_editar(company_id))', t);
  end loop;
end $$;
-- Tabelas sensíveis: pessoas só leem; escritas só pelo servidor (service role) que reaplica papel, alçada e hash.
drop policy "finance: escrita por quem edita" on finance.approvals;
drop policy "finance: escrita por quem edita" on finance.charges;
drop policy "finance: escrita por quem edita" on finance.bank_consents;
drop policy "finance: escrita por quem edita" on finance.dunning_messages;
alter table finance.approval_votes enable row level security;
create policy "finance: votos visíveis" on finance.approval_votes for select to authenticated
  using (approval_id in (select id from finance.approvals where company_id in (select fiscal.empresas_do_usuario())));
alter table finance.categories enable row level security;
create policy "finance: categorias" on finance.categories for select to authenticated using (org_id is null or org_id in (select fiscal.orgs_do_usuario()));
alter table finance.audit_log enable row level security;
create policy "finance: auditoria (dono, admin, contador)" on finance.audit_log for select to authenticated
  using (company_id in (select fiscal.empresas_do_usuario()) and fiscal.papel_na_empresa(company_id) in ('dono','admin','contador'));
alter table finance.integration_credentials enable row level security;   -- nenhuma política: só o servidor lê
alter table finance.webhook_events enable row level security;            -- idem

grant select, insert, update, delete on all tables in schema finance to authenticated;
grant all on all tables in schema finance to service_role;
grant usage, select on all sequences in schema finance to authenticated, service_role;
revoke insert, update, delete on finance.audit_log from authenticated;

-- Plano de contas padrão (cada organização pode criar as suas)
insert into finance.categories (nome, tipo, grupo, cor, palavras) values
  ('Receita de serviços','receita','receita_bruta','#2563eb','{pix recebido,ted recebida,liquidacao boleto}'),
  ('Rendimentos de aplicação','receita','receitas_financeiras','#10b981','{rendimento,cdb}'),
  ('Impostos sobre faturamento','despesa','deducoes','#f59e0b','{darf,das,iss}'),
  ('Freelancers e produção','despesa','custos','#7c3aed','{freela,producao,edicao}'),
  ('Mídia paga de clientes','despesa','custos','#7c3aed','{facebk,meta ads,google ads}'),
  ('Pró-labore e salários','despesa','despesas_pessoal','#0e7490','{pro labore,salario,folha,fgts,inss}'),
  ('Software e assinaturas','despesa','despesas_adm','#2563eb','{google,adobe,notion,figma,openai,vercel,supabase,canva}'),
  ('Aluguel e condomínio','despesa','despesas_adm','#737985','{aluguel,condominio}'),
  ('Contabilidade','despesa','despesas_adm','#737985','{contabil,contabilidade}'),
  ('Energia, internet e telefone','despesa','despesas_adm','#737985','{enel,vivo,claro,internet}'),
  ('Marketing próprio','despesa','despesas_comerciais','#22d3ee','{linkedin,evento}'),
  ('Tarifas bancárias','despesa','despesas_financeiras','#ef4444','{tarifa,iof,juros}'),
  ('IRPJ e CSLL','despesa','impostos_lucro','#f59e0b','{irpj,csll}'),
  ('Transferência entre contas','neutra','transferencias','#737985','{transf mesma titularidade,aplicacao automatica}');
