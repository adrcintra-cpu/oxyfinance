/**
 * Login compartilhado com o Oxyhub: o OxyFinance não tem cadastro próprio de usuários.
 * Sem sessão, manda a pessoa entrar no Hub (ou avisa o Hub quando aberto dentro dele).
 */
import { useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { setTokenProvider } from '../lib/api';
import { EMBED } from '../lib/embed';

export function Entrar({ children }: { children: (s: { usuario: { nome: string; papel: string }; sair: () => void }) => ReactNode }) {
  const [u, setU] = useState<{ nome: string; papel: string } | null | undefined>(undefined);
  useEffect(() => {
    setTokenProvider(async () => (await supabase.auth.getSession()).data.session?.access_token ?? null);
    supabase.auth.getSession().then(async ({ data }) => {
      const s = data.session;
      if (!s) { setU(null); return; }
      const { data: m } = await supabase.schema('fiscal').from('org_members').select('papel').eq('user_id', s.user.id).limit(1).maybeSingle();
      setU({ nome: (s.user.user_metadata?.full_name as string) ?? s.user.email ?? 'Usuário', papel: m?.papel ?? 'leitura' });
    });
  }, []);
  if (u === undefined) return <div className="min-h-svh grid place-items-center text-muted">Carregando…</div>;
  if (!u) {
    if (EMBED) window.parent.postMessage({ type: 'oxyhub:need-login' }, 'https://hub.oxyhub.com.br');
    return (
      <div className="min-h-svh grid place-items-center p-6">
        <div className="glass p-8 max-w-sm text-center flex flex-col gap-3">
          <span className="eyebrow mx-auto">OxyFinance</span>
          <h1 className="oxy-pagehead-title !text-[34px]">Entre pelo Oxyhub</h1>
          <p className="m-0 text-sm text-muted">Seu financeiro conectado à inteligência. Use a mesma conta do Hub e do OxyFiscal.</p>
          <a className="btn btn-primary glass-tint" href={`https://hub.oxyhub.com.br/entrar?voltar=${encodeURIComponent(location.href)}`}>Entrar</a>
        </div>
      </div>
    );
  }
  return <>{children({ usuario: u, sair: async () => { await supabase.auth.signOut(); location.reload(); } })}</>;
}
