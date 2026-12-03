import type { ComponentType } from 'react';
import { Shell, useRota, type Rota } from './components/Shell';
import { Toasts } from './components/ui';
import { Entrar } from './components/Entrar';
import { MODO_DEMO } from './lib/api';
import { AppProvider } from './lib/store';
import { Painel } from './pages/Painel';
import { Assistente, Resumos } from './pages/Assistente';
import { Contas, Extrato, Conciliacao, Fluxo } from './pages/Caixa';
import { Receber, ReguaPage, Pagar, Dda } from './pages/PagarReceber';
import { Recorrentes, Dre, Metas, Impostos } from './pages/Gestao';
import { Aprovacoes, Auditoria, Configuracoes } from './pages/Controle';

const PAGINAS: Record<Rota, ComponentType<{ ir: (r: Rota) => void }>> = {
  painel: Painel, assistente: Assistente, resumos: Resumos, contas: Contas, extrato: Extrato, conciliacao: Conciliacao, fluxo: Fluxo,
  receber: Receber, regua: ReguaPage, pagar: Pagar, dda: Dda, recorrentes: Recorrentes, dre: Dre, metas: Metas, impostos: Impostos,
  aprovacoes: Aprovacoes, auditoria: Auditoria, configuracoes: Configuracoes,
};

function Rotas() {
  const [rota, ir] = useRota();
  const P = PAGINAS[rota];
  return <Shell rota={rota} ir={ir}><P ir={ir} /></Shell>;
}

export default function App() {
  if (MODO_DEMO) return <AppProvider><Rotas /><Toasts /></AppProvider>;
  return (
    <Entrar>{({ estado, usuario, sair, recarregar }) => <AppProvider inicial={estado} usuario={usuario} sair={sair} recarregar={recarregar} modoReal><Rotas /><Toasts /></AppProvider>}</Entrar>
  );
}
