// Usado só na prévia demonstrativa (sem rede e sem banco).
export function createClient() {
  const vazio = { data: null, error: null };
  const q = new Proxy(() => {}, { get: (_t, p) => (p === 'then' ? undefined : () => q), apply: () => Promise.resolve(vazio) });
  return { from: () => q, rpc: async () => vazio, auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({}) } };
}

export class PluggyConnect { constructor() {} init() {} }
