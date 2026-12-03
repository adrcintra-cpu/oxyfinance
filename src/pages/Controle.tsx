import { useState } from 'react';
import { LuShieldCheck, LuX, LuCheck, LuFingerprint, LuKeyRound, LuDownload, LuPlug } from 'react-icons/lu';
import { Card, Empty, Field, Modal, PageHead, Seg, StatusTag } from '../components/ui';
import { useApp, useEmpresaData } from '../lib/store';
import { brl, dataHoraBr } from '../lib/format';

export function Aprovacoes() {
  const { aprovar, rejeitar, usuario } = useApp();
  const e = useEmpresaData();
  const [aba, setAba] = useState<'pendente' | 'historico'>('pendente');
  const [rej, setRej] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const lista = e.aprovacoes.filter((a) => aba === 'pendente' ? a.status === 'pendente' : a.status !== 'pendente');
  const TIPO = { pagamento: 'Pagamento', cobranca: 'Emissão de cobrança', envio_cobranca: 'Envio de cobrança', cancelamento: 'Cancelamento', transferencia: 'Transferência', acao_ia: 'Ação da IA' };
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Aprovações" sub="Nenhum dinheiro se move e nenhuma cobrança sai sem aprovação humana. A aprovação fica presa ao conteúdo: qualquer alteração exige aprovar de novo." />
      <Seg value={aba} onChange={setAba} options={[{ v: 'pendente', l: `Pendentes (${e.aprovacoes.filter((a) => a.status === 'pendente').length})` }, { v: 'historico', l: 'Histórico' }]} />
      {!lista.length ? <Empty icon={<LuShieldCheck />} title="Nada pendente" text="Quando o agente ou alguém da equipe pedir uma movimentação, ela aparece aqui." /> : (
        <div className="flex flex-col gap-3">
          {lista.map((a) => {
            const jaAprovei = a.aprovadores.some((p) => p.usuario === usuario.nome || (!!usuario.id && p.usuario === usuario.id));
            return (
              <Card key={a.id} className="p-5 grid gap-4 md:grid-cols-[1fr_auto] items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1"><span className="tag tag-violet plain">{TIPO[a.tipo]}</span><StatusTag s={a.status} />{a.exigidos > 1 && <span className="tag tag-warning plain">Dupla aprovação · {a.aprovadores.filter((p) => p.decisao === 'aprovada').length}/{a.exigidos}</span>}</div>
                  <p className="m-0 font-semibold">{a.resumo}</p>
                  <p className="m-0 text-[13px] text-muted mt-1">Pedido por {a.solicitadoPor} em {dataHoraBr(a.solicitadoEm)} · integridade <span className="num">#{a.hash.slice(0, 10)}</span></p>
                  {a.aprovadores.map((p) => <p key={p.usuario + p.em} className="m-0 text-[13px] mt-1"><LuCheck className="inline text-success-ink" /> {p.decisao === 'aprovada' ? 'Aprovado' : 'Rejeitado'} por {p.usuario === usuario.id ? 'você' : p.usuario.length === 36 ? 'outra pessoa da equipe' : p.usuario} · {dataHoraBr(p.em)}</p>)}
                  {a.motivo && <p className="m-0 text-[13px] text-error-ink mt-1">Motivo: {a.motivo}</p>}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="oxy-kpi-value !text-[30px]">{brl(a.valor)}</div>
                  {a.status === 'pendente' && <div className="flex gap-2">
                    <button className="btn glass-btn btn-danger" onClick={() => { setRej(a.id); setMotivo(''); }}><LuX />Rejeitar</button>
                    <button className="btn btn-success glass-tint" disabled={jaAprovei} onClick={() => aprovar(a.id)}><LuFingerprint />{jaAprovei ? 'Aguardando 2º aprovador' : 'Aprovar'}</button>
                  </div>}
                </div>
              </Card>);
          })}
        </div>)}
      <Modal open={!!rej} onClose={() => setRej(null)} title="Rejeitar movimentação" footer={<><button className="btn glass-btn" onClick={() => setRej(null)}>Voltar</button><button className="btn btn-primary glass-tint" disabled={motivo.trim().length < 5} onClick={() => { rejeitar(rej!, motivo); setRej(null); }}>Rejeitar</button></>}>
        <Field label="Motivo (fica na auditoria)"><textarea className="textarea" value={motivo} onChange={(x) => setMotivo(x.target.value)} /></Field>
      </Modal>
    </div>
  );
}

export function Auditoria() {
  const e = useEmpresaData();
  const [q, setQ] = useState('');
  const lista = e.auditoria.filter((a) => !q || `${a.usuario} ${a.acao} ${a.detalhe} ${a.entidade}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Auditoria" sub="Registro imutável de quem fez o quê: pessoas, sistema e agente de IA. Guardado por 5 anos." actions={<button className="btn glass-btn"><LuDownload />Exportar CSV</button>} />
      <input className="input max-w-md" placeholder="Buscar por pessoa, ação ou detalhe" value={q} onChange={(x) => setQ(x.target.value)} />
      <Card className="overflow-x-auto">
        <table className="tbl"><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Detalhe</th></tr></thead>
          <tbody>{lista.map((a) => <tr key={a.id}><td className="num whitespace-nowrap">{dataHoraBr(a.em)}</td><td className="whitespace-nowrap">{a.usuario === 'Agente OxyFinance' ? <span className="tag tag-violet plain">IA</span> : a.usuario === 'Sistema' ? <span className="tag tag-neutral plain">Sistema</span> : a.usuario}</td><td>{a.acao} <span className="text-muted text-[12px]">· {a.entidade}</span></td><td className="text-[13px] text-ink-2">{a.detalhe}{a.ip && <span className="text-muted"> · IP {a.ip}</span>}</td></tr>)}</tbody></table>
      </Card>
    </div>
  );
}

const PAPEIS = [
  { p: 'Dono', d: 'Tudo, inclusive integrações e liberar produção', pagar: 'Aprova sem limite', ver: 'Todas as empresas' },
  { p: 'Admin', d: 'Configura régua, categorias e usuários', pagar: 'Aprova sem limite', ver: 'Todas' },
  { p: 'Financeiro', d: 'Lança, concilia, pede aprovação', pagar: 'Aprova até o limite individual', ver: 'Empresas liberadas' },
  { p: 'Contador', d: 'Lê DRE, impostos e exporta', pagar: 'Não aprova', ver: 'Empresas liberadas' },
  { p: 'Leitura', d: 'Só consulta', pagar: 'Não aprova', ver: 'Empresas liberadas' },
];

export function Configuracoes() {
  const e = useEmpresaData();
  const [aba, setAba] = useState<'integracoes' | 'seguranca' | 'permissoes' | 'lgpd'>('integracoes');
  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Configurações" sub="Integrações, segurança, permissões e privacidade. Login, empresas e pessoas vêm do Oxyhub e do OxyFiscal." />
      <Seg value={aba} onChange={setAba} options={[{ v: 'integracoes', l: 'Integrações' }, { v: 'seguranca', l: 'Segurança' }, { v: 'permissoes', l: 'Permissões' }, { v: 'lgpd', l: 'LGPD' }]} />
      {aba === 'integracoes' && (
        <div className="grid gap-4 md:grid-cols-2">
          {e.integracoes.map((i) => (
            <Card key={i.id} className="p-5 flex flex-col gap-2">
              <div className="flex items-center justify-between"><h2 className="card-title flex items-center gap-2"><LuPlug className="text-oxy-blue" />{i.nome}</h2><div className="flex gap-2"><span className={`tag plain ${i.ambiente === 'producao' ? 'tag-neutral' : 'tag-violet'}`}>{i.ambiente === 'sandbox' ? 'Sandbox' : i.ambiente === 'producao' ? 'Produção' : 'Desligado'}</span><StatusTag s={i.status} /></div></div>
              <p className="m-0 text-sm text-ink-2">{i.funcao}</p>
              {i.ultimaChamada && <p className="m-0 text-[12px] text-muted">Última chamada {dataHoraBr(i.ultimaChamada)}</p>}
            </Card>))}
          <Card className="p-5 md:col-span-2 text-sm text-ink-2"><b>Travas de produção.</b> Pagamentos e cobranças reais exigem as 3 travas: <code>FINANCE_AMBIENTE=producao</code> no servidor, <code>organizations.finance_producao_liberada</code> no banco (só o dono liga) e credenciais de produção de cada provedor. Hoje todas estão desligadas.</Card>
        </div>)}
      {aba === 'seguranca' && (
        <div className="grid gap-4 md:grid-cols-2">
          {[
            ['Criptografia em repouso', 'Tokens de Pluggy, Kobana, Asaas e Meta cifrados com AES-256-GCM (envelope, chave mestra na Vercel), no mesmo cofre do certificado A1 do OxyFiscal.'],
            ['Criptografia em trânsito', 'TLS 1.2+ em todas as chamadas; HSTS; webhooks validados por assinatura/token e idempotência por ID do evento.'],
            ['Isolamento multiempresa', 'Row Level Security no esquema finance: cada linha pertence a uma empresa e só membros dela (papel e lista de empresas do OxyFiscal) enxergam.'],
            ['Aprovação humana', 'Token de aprovação de uso único preso ao hash SHA-256 do payload. Dupla aprovação acima de R$ 10 mil. A IA só propõe.'],
            ['Segundo fator', 'Aprovações de pagamento pedem MFA do Supabase Auth (TOTP) quando ativado na conta.'],
            ['Auditoria', 'Toda ação de pessoa, sistema ou IA é registrada com usuário, horário e IP; a tabela não aceita UPDATE nem DELETE.'],
          ].map(([t, d]) => <Card key={t} className="p-5"><h2 className="card-title flex items-center gap-2 mb-1"><LuKeyRound className="text-oxy-violet" />{t}</h2><p className="m-0 text-sm text-ink-2">{d}</p></Card>)}
        </div>)}
      {aba === 'permissoes' && (
        <Card className="overflow-x-auto"><table className="tbl"><thead><tr><th>Papel</th><th>Pode</th><th>Pagamentos</th><th>Empresas</th></tr></thead>
          <tbody>{PAPEIS.map((p) => <tr key={p.p}><td className="font-semibold">{p.p}</td><td>{p.d}</td><td>{p.pagar}</td><td>{p.ver}</td></tr>)}</tbody></table>
          <p className="m-0 px-4 pb-4 text-[13px] text-muted">Os papéis são os mesmos do OxyFiscal (tabela fiscal.org_members): quem é financeiro lá é financeiro aqui.</p></Card>)}
      {aba === 'lgpd' && (
        <div className="grid gap-4 md:grid-cols-2">
          {[
            ['Bases legais', 'Execução de contrato e legítimo interesse para cobranças; consentimento para Open Finance (com prazo e revogação).'],
            ['Opt-in de canais', 'Cobrança por WhatsApp e e-mail só para canais autorizados por cada cliente. Pedido de "parar" é respeitado na hora.'],
            ['Minimização', 'A IA recebe só o necessário para a pergunta (agregados e nomes); números de conta e documentos completos não vão para a OpenAI.'],
            ['Direitos do titular', 'Exportação e exclusão de dados pessoais de clientes PF em Configurações › LGPD, com registro na auditoria.'],
            ['Retenção', 'Extratos e títulos: 5 anos (fiscal). Mensagens de cobrança: 2 anos. Consentimentos expirados: dados param de ser coletados.'],
            ['Encarregado (DPO)', 'Contato do encarregado exibido no rodapé das mensagens de cobrança e na política de privacidade.'],
          ].map(([t, d]) => <Card key={t} className="p-5"><h2 className="card-title mb-1">{t}</h2><p className="m-0 text-sm text-ink-2">{d}</p></Card>)}
        </div>)}
    </div>
  );
}
