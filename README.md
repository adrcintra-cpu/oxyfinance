# OxyFinance

**Seu financeiro conectado à inteligência.** Diretor financeiro virtual do Oxyhub: contas PF/PJ por Open Finance, DDA, conciliação, contas a pagar e receber, cobrança por PIX/boleto com régua no WhatsApp e e-mail, fluxo de caixa 30/60/90, DRE gerencial, metas, provisão de impostos e assistente com IA sobre os dados reais da empresa.

> Fase atual: **dados demonstrativos e sandbox.** Nenhum pagamento é executado (`PAGAMENTOS_HABILITADOS = false` no código) e nenhuma cobrança real sai: provedores em sandbox e mensagens só para `FINANCE_DESTINOS_TESTE`.

## Como foi encaixado no Oxyhub (sem duplicar)

| Vem de | O quê |
|---|---|
| Oxyhub (Supabase `oxyhub-approval`) | Login único (mesma sessão do Hub e do OxyFiscal), `public.profiles` |
| OxyFiscal (`fiscal.*`) | Organizações, membros e **papéis** (`org_members`, inclusive lista de empresas e alçada), empresas (`companies`), clientes (`clients`), notas autorizadas (`invoices` → contas a receber pelo **valor líquido**), funções de RLS (`empresas_do_usuario`, `pode_editar`), cofre AES‑256‑GCM (`CERT_MASTER_KEY`) |
| Design System Oxyhub | `globals.css` (Liquid Glass v2, sem contornos cinza, Paleta Oxy), `liquid-lens.js`, testeira, KPI padrão, menu lateral, protocolo `oxyhub-embed` (menu do Hub) |

O OxyFinance só cria o esquema **`finance`** (tabelas próprias de finanças) e duas colunas aditivas: `fiscal.organizations.finance_producao_liberada` e `fiscal.companies.tipo_pessoa` (perfil PF).

## Estrutura

```
src/lib/engine.ts        Motor financeiro puro (categorização, conciliação, fluxo 3 cenários, régua, previsões, DRE, impostos, DDA, insights)
src/lib/store.tsx        Estado e ações (demo) com isolamento por empresa
src/pages/*              18 telas (Painel, Assistente, Resumos, Contas, Movimentações, Conciliação, Fluxo, Receber, Régua, Pagar, DDA, Cartões/assinaturas, DRE, Metas, Impostos, Aprovações, Auditoria, Configurações)
api/                     8 funções Vercel (limite Hobby: 12)
  ai.ts                  Assistente (OpenAI + ferramentas sobre o motor; IA só propõe)
  bank.ts                Pluggy: connect token, consentimento, sincronização, revogação
  charges.ts             Importar nota do OxyFiscal, emitir cobrança (exige token de aprovação), baixa, previsão
  approvals.ts           Solicitar e votar (alçada, dupla aprovação ≥ R$ 10 mil, MFA opcional, hash SHA‑256)
  webhooks/[provedor].ts Asaas, Kobana, Pluggy, WhatsApp (HMAC), Resend — idempotentes
  cron.ts                Rotina diária: consentimentos, extratos, DDA, vencidos, régua, resumos
  hub.ts                 Contadores para o card do Hub
  _lib/providers/        Adaptadores Pluggy, Kobana, Asaas, Meta WhatsApp Cloud API, Resend
supabase/migrations/     Esquema finance + RLS + auditoria imutável + apuração de votos
test/                    Motor e travas de ambiente (npm test)
```

## Segurança

- **Aprovação humana:** pagamentos, emissão de cobrança e notificações formais viram pedidos. A aprovação fica presa ao SHA‑256 do payload; ao completar, gera token de uso único (10 min) que a execução exige. Rejeição ou mudança de conteúdo invalida.
- **Alçadas:** papel `financeiro` aprova até `limite_aprovacao_centavos`; ≥ R$ 10 mil exige 2 pessoas diferentes (PK do voto).
- **Isolamento:** RLS em todas as tabelas `finance.*` pelas regras do OxyFiscal; escritas sensíveis (aprovações, cobranças, consentimentos, mensagens) só pelo servidor.
- **Criptografia:** credenciais das integrações em envelope AES‑256‑GCM; números de conta mascarados; destinos de mensagem guardados como hash.
- **Auditoria:** `finance.audit_log` somente inserção (trigger bloqueia UPDATE/DELETE), com ator pessoa/sistema/IA e IP.
- **LGPD:** consentimento Open Finance com escopo, prazo e revogação; opt‑in por canal; "PARAR" faz opt‑out; IA recebe só agregados.
- **Travas de produção (3):** `FINANCE_AMBIENTE=producao` + `FINANCE_LIBERAR_PRODUCAO=sim` + `finance_producao_liberada` na organização. Pagamentos continuam desligados no código.

## Rodar

```bash
npm install
npm test                 # 10 testes do motor e das travas
npm run dev              # sem VITE_SUPABASE_* → modo demonstrativo
npm run preview:demo     # gera dist-preview/index.html (HTML único)
```

Banco: aplicar `supabase/migrations/20261203000001_finance_schema.sql` no projeto `uxfarkolkqojspztxjyj` (`npm run db:push`). Variáveis: ver `.env.example`.
