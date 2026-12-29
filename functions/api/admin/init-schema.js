// Cloudflare Pages Function: POST /api/admin/init-schema
import { extractBearerToken, verifySessionToken, jsonResponse } from '../../_utils/auth.js';
import { ensureMultiProyectoSchema } from '../../_utils/proyectos.js';

function getConfiguredAdminSecret(env) {
  const raw = env.PARCELAS_ADMIN_KEY || env.ADMIN_PASSCODE || '';
  return String(raw).trim();
}

function timingSafeEqualString(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB no configurado.' }, 503);
  }

  // Verificar autenticación admin (Bearer token o x-admin-key)
  const bearerToken = extractBearerToken(request);
  let authorized = false;
  if (bearerToken) {
    try {
      const session = await verifySessionToken(bearerToken, env);
      if (session) authorized = true;
    } catch {
      // Ignorar
    }
  }

  if (!authorized) {
    const expected = getConfiguredAdminSecret(env);
    const provided = String(request.headers.get('x-admin-key') || '').trim();
    if (expected && provided && timingSafeEqualString(provided, expected)) {
      authorized = true;
    }
  }

  if (!authorized) {
    return jsonResponse({ error: 'No autorizado. Se requiere sesión administrativa o x-admin-key.' }, 401);
  }

  try {
    await ensureMultiProyectoSchema(env.DB);
    return jsonResponse({
      ok: true,
      message: 'Esquema de D1 inicializado y actualizado correctamente.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return jsonResponse({ error: 'Error al inicializar el esquema en D1', detalle: msg }, 500);
  }
}
