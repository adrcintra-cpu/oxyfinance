/**
 * Cofre de credenciais das integrações (mesmo esquema do certificado A1 do OxyFiscal):
 * envelope AES-256-GCM — DEK aleatória por segredo, DEK cifrada com a chave mestra CERT_MASTER_KEY (32 bytes base64).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { db, HttpError } from './base.js';

const mestra = () => { const k = Buffer.from(process.env.CERT_MASTER_KEY ?? '', 'base64'); if (k.length !== 32) throw new Error('CERT_MASTER_KEY ausente ou inválida'); return k; };
const cifrar = (k: Buffer, d: Buffer) => { const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', k, iv); const e = Buffer.concat([c.update(d), c.final()]); return Buffer.concat([iv, c.getAuthTag(), e]); };
const decifrar = (k: Buffer, b: Buffer) => { const d = createDecipheriv('aes-256-gcm', k, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); };

export async function guardarCredencial(orgId: string, provedor: string, ambiente: 'sandbox' | 'producao', segredo: Record<string, string>, meta: Record<string, unknown> = {}) {
  const dek = randomBytes(32);
  const { error } = await db.from('integration_credentials').upsert({
    org_id: orgId, provedor, ambiente, meta, atualizado_em: new Date().toISOString(),
    segredo_cifrado: cifrar(dek, Buffer.from(JSON.stringify(segredo))).toString('base64'), dek_cifrada: cifrar(mestra(), dek).toString('base64'),
  }, { onConflict: 'org_id,provedor,ambiente' });
  if (error) throw new HttpError(500, 'Falha ao guardar credencial');
}
/** Credencial da organização; sem ela, usa as variáveis de ambiente do sandbox (contas de teste da Oxycom). */
export async function lerCredencial(orgId: string | null, provedor: string, ambiente: 'sandbox' | 'producao'): Promise<Record<string, string> | null> {
  if (orgId) {
    const { data } = await db.from('integration_credentials').select('segredo_cifrado, dek_cifrada').eq('org_id', orgId).eq('provedor', provedor).eq('ambiente', ambiente).maybeSingle();
    if (data) { const dek = decifrar(mestra(), Buffer.from(data.dek_cifrada, 'base64')); return JSON.parse(decifrar(dek, Buffer.from(data.segredo_cifrado, 'base64')).toString('utf8')); }
  }
  return null;
}
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
