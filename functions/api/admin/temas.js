import { jsonResponse } from '../../_utils/auth.js';
import {
  ensureTemasSchema,
  formatTemaRow,
  sanitizeTemaNombre,
  sanitizeThemeConfig,
} from '../../_utils/temas.js';

function isMissingTemasTableError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return msg.includes('no such table') && msg.includes('temas');
}

function isUniqueConstraintError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return msg.includes('unique') || msg.includes('constraint');
}

function parsePositiveId(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

async function listTemas(db) {
  const { results } = await db
    .prepare(
      `SELECT id, nombre, es_personalizado, config_json, created_at, updated_at
       FROM temas
       ORDER BY es_personalizado ASC, id ASC`
    )
    .all();
  return (results || []).map(formatTemaRow).filter(Boolean);
}

/**
 * GET /api/admin/temas
 * Lista tanto temas predefinidos (es_personalizado = 0) como personalizados (es_personalizado = 1).
 */
export async function onRequestGet({ env, data }) {
  if (!data?.user) {
    return jsonResponse({ error: 'Sesión no autorizada.' }, 401);
  }
  if (!env?.DB) {
    return jsonResponse({ error: 'Base de datos D1 no disponible.' }, 503);
  }

  try {
    let temas;
    try {
      temas = await listTemas(env.DB);
    } catch (err) {
      if (isMissingTemasTableError(err)) {
        await ensureTemasSchema(env.DB);
        temas = await listTemas(env.DB);
      } else {
        throw err;
      }
    }
    return jsonResponse({ ok: true, temas });
  } catch (err) {
    console.error('[api/admin/temas GET] Error:', err?.message || err);
    return jsonResponse({ error: 'Error al obtener los temas guardados.' }, 500);
  }
}

/**
 * POST /api/admin/temas
 * Crea un nuevo tema personalizado (es_personalizado = 1) y retorna el registro creado.
 */
export async function onRequestPost({ request, env, data }) {
  if (!data?.user) {
    return jsonResponse({ error: 'Sesión no autorizada.' }, 401);
  }
  if (!env?.DB) {
    return jsonResponse({ error: 'Base de datos D1 no disponible.' }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const nombre = sanitizeTemaNombre(body?.nombre);
  if (!nombre) {
    return jsonResponse(
      { error: 'El nombre del tema debe tener entre 2 y 60 caracteres.' },
      400
    );
  }

  const config = sanitizeThemeConfig(body?.config ?? body?.config_json);
  if (!config) {
    return jsonResponse(
      { error: 'La configuración de colores o imagen del tema no es válida.' },
      400
    );
  }

  const configJson = JSON.stringify(config);

  try {
    let result;
    try {
      result = await env.DB.prepare(
        `INSERT INTO temas (nombre, es_personalizado, config_json, created_at, updated_at)
         VALUES (?, 1, ?, datetime('now'), datetime('now'))`
      )
        .bind(nombre, configJson)
        .run();
    } catch (err) {
      if (isMissingTemasTableError(err)) {
        await ensureTemasSchema(env.DB);
        result = await env.DB.prepare(
          `INSERT INTO temas (nombre, es_personalizado, config_json, created_at, updated_at)
           VALUES (?, 1, ?, datetime('now'), datetime('now'))`
        )
          .bind(nombre, configJson)
          .run();
      } else {
        throw err;
      }
    }

    const insertedId = Number(result?.meta?.last_row_id);
    const createdRow = Number.isInteger(insertedId) && insertedId > 0
      ? await env.DB.prepare(
          `SELECT id, nombre, es_personalizado, config_json, created_at, updated_at
           FROM temas WHERE id = ?`
        )
          .bind(insertedId)
          .first()
      : await env.DB.prepare(
          `SELECT id, nombre, es_personalizado, config_json, created_at, updated_at
           FROM temas WHERE nombre = ?`
        )
          .bind(nombre)
          .first();

    return jsonResponse({ ok: true, tema: formatTemaRow(createdRow) }, 201);
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return jsonResponse({ error: `Ya existe un tema llamado "${nombre}".` }, 409);
    }
    console.error('[api/admin/temas POST] Error:', err?.message || err);
    return jsonResponse({ error: 'Error al guardar el nuevo tema.' }, 500);
  }
}

/**
 * PUT /api/admin/temas
 * Actualiza únicamente temas personalizados (es_personalizado = 1).
 */
export async function onRequestPut({ request, env, data }) {
  if (!data?.user) {
    return jsonResponse({ error: 'Sesión no autorizada.' }, 401);
  }
  if (!env?.DB) {
    return jsonResponse({ error: 'Base de datos D1 no disponible.' }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const id = parsePositiveId(body?.id);
  if (!id) {
    return jsonResponse({ error: 'Identificador de tema inválido.' }, 400);
  }

  try {
    const existing = await env.DB.prepare(
      'SELECT id, nombre, es_personalizado, config_json FROM temas WHERE id = ?'
    )
      .bind(id)
      .first();

    if (!existing) {
      return jsonResponse({ error: 'Tema no encontrado.' }, 404);
    }
    if (Number(existing.es_personalizado) !== 1) {
      return jsonResponse(
        { error: 'Los temas predefinidos del sistema no pueden modificarse.' },
        403
      );
    }

    const nextNombre =
      body?.nombre !== undefined ? sanitizeTemaNombre(body.nombre) : String(existing.nombre);
    if (!nextNombre) {
      return jsonResponse(
        { error: 'El nombre del tema debe tener entre 2 y 60 caracteres.' },
        400
      );
    }

    let nextConfigJson = existing.config_json;
    if (body?.config !== undefined || body?.config_json !== undefined) {
      const sanitizedConfig = sanitizeThemeConfig(body?.config ?? body?.config_json);
      if (!sanitizedConfig) {
        return jsonResponse(
          { error: 'La configuración de colores o imagen del tema no es válida.' },
          400
        );
      }
      nextConfigJson = JSON.stringify(sanitizedConfig);
    }

    await env.DB.prepare(
      `UPDATE temas
       SET nombre = ?, config_json = ?, updated_at = datetime('now')
       WHERE id = ? AND es_personalizado = 1`
    )
      .bind(nextNombre, nextConfigJson, id)
      .run();

    const updated = await env.DB.prepare(
      `SELECT id, nombre, es_personalizado, config_json, created_at, updated_at
       FROM temas WHERE id = ?`
    )
      .bind(id)
      .first();

    return jsonResponse({ ok: true, tema: formatTemaRow(updated) });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return jsonResponse({ error: 'Ya existe otro tema con ese nombre.' }, 409);
    }
    console.error('[api/admin/temas PUT] Error:', err?.message || err);
    return jsonResponse({ error: 'Error al actualizar el tema.' }, 500);
  }
}

/**
 * DELETE /api/admin/temas?id=<id>
 * Elimina únicamente temas personalizados (es_personalizado = 1).
 * Protege los temas predefinidos (es_personalizado = 0) con 403 Forbidden.
 */
export async function onRequestDelete({ request, env, data }) {
  if (!data?.user) {
    return jsonResponse({ error: 'Sesión no autorizada.' }, 401);
  }
  if (!env?.DB) {
    return jsonResponse({ error: 'Base de datos D1 no disponible.' }, 503);
  }

  const url = new URL(request.url);
  let rawId = url.searchParams.get('id');
  if (!rawId) {
    try {
      const body = await request.json();
      rawId = body?.id;
    } catch {
      rawId = null;
    }
  }

  const id = parsePositiveId(rawId);
  if (!id) {
    return jsonResponse({ error: 'Identificador de tema inválido.' }, 400);
  }

  try {
    const existing = await env.DB.prepare(
      'SELECT id, nombre, es_personalizado FROM temas WHERE id = ?'
    )
      .bind(id)
      .first();

    if (!existing) {
      return jsonResponse({ error: 'Tema no encontrado.' }, 404);
    }
    if (Number(existing.es_personalizado) !== 1) {
      return jsonResponse(
        { error: 'No se pueden eliminar los temas predefinidos del sistema.' },
        403
      );
    }

    await env.DB.prepare('DELETE FROM temas WHERE id = ? AND es_personalizado = 1')
      .bind(id)
      .run();

    return jsonResponse({ ok: true, deleted_id: id });
  } catch (err) {
    console.error('[api/admin/temas DELETE] Error:', err?.message || err);
    return jsonResponse({ error: 'Error al eliminar el tema.' }, 500);
  }
}
