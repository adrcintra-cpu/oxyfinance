/** fetch com timeout, JSON e erro legível. Nunca loga segredos nem corpo de resposta com dados pessoais. */
export async function req<T>(url: string, init: RequestInit & { json?: unknown; timeoutMs?: number } = {}): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 20000);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(init.headers ?? {}) }, body: init.json !== undefined ? JSON.stringify(init.json) : init.body });
    const txt = await res.text();
    const body = txt ? (() => { try { return JSON.parse(txt); } catch { return { raw: txt.slice(0, 200) }; } })() : {};
    if (!res.ok) throw Object.assign(new Error(`${new URL(url).host} respondeu ${res.status}`), { status: res.status, body });
    return body as T;
  } finally { clearTimeout(t); }
}
