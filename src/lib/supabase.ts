/**
 * Cliente Supabase do navegador. O OxyFinance usa o projeto do Oxyhub (mesmo login do Hub e do OxyFiscal),
 * lendo o esquema "finance". Empresas, membros e clientes são lidos do esquema "fiscal" (sem duplicar cadastros).
 */
import { createClient } from '@supabase/supabase-js';

const env = (import.meta as any).env ?? {};
export const supabase = createClient(env.VITE_SUPABASE_URL || 'http://localhost', env.VITE_SUPABASE_ANON_KEY || 'demo', {
  db: { schema: 'finance' },
  // Mesma chave de sessão do OxyFiscal: quem entrou em um, já está logado no outro (mesmo domínio *.oxyhub.com.br).
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'oxyhub.auth' },
});
