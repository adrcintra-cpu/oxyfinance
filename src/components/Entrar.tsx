/**
 * Portão do modo real (mesmo padrão do OxyFiscal): login com a conta do Oxyhub (mesmo Supabase Auth),
 * entrada pelo Hub com link de uso único (?token_hash=…) e carga dos dados dos esquemas "fiscal" e "finance".
 */
import { useEffect, useState, type ReactNode } from 'react';
import { LuLogIn, LuMail, LuRefreshCw } from 'react-icons/lu';
import { setTokenProvider } from '../lib/api';
import { carregarTudo } from '../lib/real';
import type { Estado, Usuario } from '../lib/store';
import { supabase } from '../lib/supabase';
import { pedirLogin } from '../lib/embed';
import { Field } from './ui';

interface Carga { estado: Estado; usuario: Usuario }

export function Entrar({ children }: { children: (c: Carga & { sair: () => void; recarregar: () => Promise<Estado> }) => ReactNode }) {
  const [fase, setFase] = useState<'verificando' | 'login' | 'carregando' | 'sem-acesso' | 'erro' | 'pronto'>('verificando');
  const [carga, setCarga] = useState<Carga | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    setTokenProvider(async () => (await supabase.auth.getSession()).data.session?.access_token ?? null);
    const iniciar = async () => {
      const q = new URLSearchParams(location.search);
      const th = q.get('token_hash');
      if (th) {
        history.replaceState(null, '', location.pathname + location.hash);
        await supabase.auth.verifyOtp({ token_hash: th, type: (q.get('type') as 'magiclink') ?? 'magiclink' }).catch(() => null);
      }
      const { data } = await supabase.auth.getSession();
      if (!data.session) { pedirLogin(); return setFase('login'); }
      setFase('carregando');
      try {
        const estado = await carregarTudo();
        if (!estado.empresas.length) return setFase('sem-acesso');
        const u = data.session.user;
        const { data: m } = await supabase.schema('fiscal').from('org_members').select('papel').eq('user_id', u.id).limit(1).maybeSingle();
        setCarga({ estado, usuario: { id: u.id, nome: (u.user_metadata?.full_name as string) ?? (u.email ?? '').split('@')[0], papel: m?.papel ?? 'leitura' } });
        setFase('pronto');
      } catch (e) { setErro((e as Error).message); setFase('erro'); }
    };
    iniciar();
    const { data } = supabase.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') iniciar(); });
    return () => data.subscription.unsubscribe();
  }, []);

  const sair = async () => { await supabase.auth.signOut(); setCarga(null); setFase('login'); };
  if (fase === 'pronto' && carga) return <>{children({ ...carga, sair, recarregar: carregarTudo })}</>;
  return (
    <div className="min-h-svh grid place-items-center p-4">
      <div className="glass w-full max-w-[420px] p-7 fade-up">
        <div className="flex items-center gap-3 mb-6"><span className="oxy-logo !text-[22px]"><b>Oxy</b><span>hub</span></span><span className="product-wordmark">OxyFinance</span></div>
        {fase === 'login' && <FormLogin />}
        {(fase === 'verificando' || fase === 'carregando') && <p className="flex items-center gap-2 text-ink-2 m-0"><LuRefreshCw className="w-4 h-4 animate-spin" />{fase === 'verificando' ? 'Verificando acesso…' : 'Carregando suas empresas e finanças…'}</p>}
        {fase === 'sem-acesso' && (
          <>
            <h1 className="oxy-pagehead-title !text-[30px] mt-0">Sem acesso ao OxyFinance</h1>
            <p className="oxy-pagehead-sub">Sua conta do Oxyhub ainda não faz parte de nenhuma empresa. O acesso é o mesmo do OxyFiscal: peça ao dono da conta para incluir você em Configurações → Equipe.</p>
            <button className="btn glass-btn mt-4" onClick={sair}>Entrar com outra conta</button>
          </>
        )}
        {fase === 'erro' && (
          <>
            <h1 className="oxy-pagehead-title !text-[30px] mt-0">Não foi possível carregar</h1>
            <p className="oxy-pagehead-sub break-words">{erro}</p>
            <div className="flex gap-2 mt-4"><button className="btn btn-primary glass-tint" onClick={() => location.reload()}>Tentar de novo</button><button className="btn glass-btn" onClick={sair}>Sair</button></div>
          </>
        )}
      </div>
    </div>
  );
}

function FormLogin() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [msg, setMsg] = useState<{ t: string; erro?: boolean } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const entrar = async (e: React.FormEvent) => {
    e.preventDefault(); setEnviando(true); setMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    setEnviando(false);
    if (error) setMsg({ t: error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message, erro: true });
  };
  const link = async () => {
    if (!email.includes('@')) return setMsg({ t: 'Digite seu e-mail primeiro.', erro: true });
    setEnviando(true); setMsg(null);
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin, shouldCreateUser: false } });
    setEnviando(false);
    setMsg(error ? { t: error.message, erro: true } : { t: `Enviamos um link de acesso para ${email}.` });
  };
  return (
    <form onSubmit={entrar} className="flex flex-col gap-4">
      <div><span className="eyebrow">OxyFinance</span><h1 className="oxy-pagehead-title !text-[34px]">Entrar</h1><p className="oxy-pagehead-sub !mt-1">Use a mesma conta do Oxyhub e do OxyFiscal.</p></div>
      <Field label="E-mail"><input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
      <Field label="Senha"><input className="input" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></Field>
      {msg && <p className={`m-0 text-[13px] ${msg.erro ? 'text-error-ink' : 'text-success-ink'}`}>{msg.t}</p>}
      <button className="btn btn-primary glass-tint" disabled={enviando || !email || !senha}><LuLogIn />Entrar</button>
      <button type="button" className="btn glass-btn" disabled={enviando} onClick={link}><LuMail />Receber link de acesso por e-mail</button>
      <p className="hint m-0 text-center">Seu financeiro conectado à inteligência.</p>
    </form>
  );
}
