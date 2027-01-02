import { jsonResponse } from '../_utils/auth.js';
import {
  formatProyectoConfigFromRow,
  resolveProyectoRow,
} from '../_utils/proyectos.js';

function getErrorDetail(err) {
  return (
    (err && typeof err === 'object' && 'cause' in err && err.cause && err.cause.message) ||
    (err && err.message) ||
    String(err)
  );
}

function normalizeEstadoLote(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.startsWith('reserv')) return 'Reservado';
  if (s.startsWith('vend')) return 'Vendido';
  return 'Disponible';
}

function normalizeNumeroLote(raw) {
  const stripped = String(raw ?? '')
    .replace(/^(?:lote|lotes|parcela|parcelas|hijuela|sitio|unidad|nro\.?|n[°ºo.]?|#)\s*/i, '')
    .trim();
  if (!stripped) return '';
  if (/^0+\d+$/.test(stripped)) {
    return String(parseInt(stripped, 10));
  }
  return stripped.slice(0, 32);
}

export async function onRequestGet(context) {
  const { request, env, data } = context;

  try {
    const url = new URL(request.url);

    // Servir archivos multimedia o GeoJSON almacenados en R2 MEDIA_BUCKET
    const mediaKey = url.searchParams.get('media');
    if (mediaKey) {
      if (
        !env.MEDIA_BUCKET ||
        mediaKey.startsWith('/') ||
        mediaKey.includes('..') ||
        (!mediaKey.startsWith('proyectos/') &&
          !mediaKey.startsWith('media/') &&
          !mediaKey.startsWith('data/') &&
          !mediaKey.startsWith('ia/'))
      ) {
        return jsonResponse({ error: 'Recurso no disponible.' }, 404);
      }
      const isVideoMp4 = mediaKey.toLowerCase().endsWith('.mp4');
      const rangeHeader = isVideoMp4 ? request.headers.get('Range') : null;
      let parsedRange = null;
      if (rangeHeader) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
        if (match) {
          const hasStart = match[1] !== '';
          const hasEnd = match[2] !== '';
          if (hasStart && hasEnd) {
            const start = Number(match[1]);
            const end = Number(match[2]);
            if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
              parsedRange = { offset: start, length: end - start + 1 };
            }
          } else if (hasStart) {
            const start = Number(match[1]);
            if (Number.isFinite(start) && start >= 0) {
              parsedRange = { offset: start };
            }
          } else if (hasEnd) {
            const suffix = Number(match[2]);
            if (Number.isFinite(suffix) && suffix > 0) {
              parsedRange = { suffix };
            }
          }
        }
      }

      const obj = parsedRange
        ? await env.MEDIA_BUCKET.get(mediaKey, { range: parsedRange })
        : await env.MEDIA_BUCKET.get(mediaKey);
      if (!obj) {
        return jsonResponse({ error: 'Objeto no encontrado en R2.' }, 404);
      }
      const headers = new Headers();
      obj.writeHttpMetadata(headers);
      if (mediaKey.toLowerCase().endsWith('.pdf')) {
        if (!headers.get('Content-Type')) {
          headers.set('Content-Type', 'application/pdf');
        }
        headers.set('Content-Disposition', 'inline');
      } else if (mediaKey.toLowerCase().endsWith('.geojson')) {
        if (!headers.get('Content-Type')) {
          headers.set('Content-Type', 'application/geo+json; charset=utf-8');
        }
      } else if (isVideoMp4) {
        headers.set('Content-Type', 'video/mp4');
        headers.set('Accept-Ranges', 'bytes');
      }
      headers.set('etag', obj.httpEtag);
      headers.set('X-Content-Type-Options', 'nosniff');
      if (mediaKey.toLowerCase().endsWith('/logo')) {
        headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        headers.set('Pragma', 'no-cache');
      } else if (isVideoMp4) {
        headers.set('Cache-Control', 'public, max-age=86400');
      } else {
        headers.set('Cache-Control', 'public, max-age=300');
      }

      if (parsedRange && obj.range && typeof obj.size === 'number') {
        const rangeInfo = obj.range;
        let start = 0;
        let length = obj.size;
        if (typeof rangeInfo.suffix === 'number') {
          length = Math.min(obj.size, rangeInfo.suffix);
          start = Math.max(0, obj.size - length);
        } else {
          start = typeof rangeInfo.offset === 'number' ? rangeInfo.offset : 0;
          length =
            typeof rangeInfo.length === 'number'
              ? Math.min(rangeInfo.length, Math.max(0, obj.size - start))
              : Math.max(0, obj.size - start);
        }
        const end = Math.max(start, start + length - 1);
        headers.set('Content-Range', `bytes ${start}-${end}/${obj.size}`);
        headers.set('Content-Length', String(length));
        return new Response(obj.body, { status: 206, headers });
      }

      if (isVideoMp4 && typeof obj.size === 'number') {
        headers.set('Content-Length', String(obj.size));
      }
      return new Response(obj.body, { headers });
    }

    if (!env.DB) {
      return jsonResponse(
        { error: 'Binding DB de Cloudflare D1 no configurado.' },
        503
      );
    }

    const { row: proyectoRow } = await resolveProyectoRow(env.DB);

    if (!proyectoRow) {
      return jsonResponse({ error: 'Proyecto no inicializado en D1.' }, 404);
    }

    const proyectoId = 1;

    const autoRelease = url.searchParams.get('auto_release') === '1';
    const nowIso = new Date().toISOString();
    const expirationCutoffIso = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();

    if (autoRelease) {
      try {
        await env.DB.prepare(
          `UPDATE parcelas
           SET estado = 'Disponible', fecha_reserva = NULL, updated_at = ?
           WHERE proyecto_id = 1
             AND estado = 'Reservado'
             AND COALESCE(fecha_reserva, updated_at) < ?`
        )
          .bind(nowIso, expirationCutoffIso)
          .run();
      } catch {
        // Ignorar si columnas opcionales no aplican
      }
    }

    let parcelasResult = await env.DB.prepare(
      `SELECT *
       FROM parcelas
       WHERE proyecto_id = 1
       ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
    ).all();

    if (proyectoId === 1 && (!parcelasResult.results || parcelasResult.results.length === 0)) {
      const fallbackParcelas = await env.DB.prepare(
        `SELECT *
         FROM parcelas
         ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
      ).all();
      if (fallbackParcelas.results && fallbackParcelas.results.length > 0) {
        parcelasResult = fallbackParcelas;
      }
    }

    const round2 = (n) => (Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 100) / 100 : 0);
    const lotes = (parcelasResult.results || []).map((row) => {
      const total = round2(Number(row.superficie_m2 ?? 5000));
      const servidumbre = Math.max(0, round2(Number(row.superficie_servidumbre_m2 ?? 0)));
      const util =
        row.superficie_util_m2 !== undefined && row.superficie_util_m2 !== null
          ? Math.max(0, round2(Number(row.superficie_util_m2)))
          : Math.max(0, round2(total - servidumbre));
      const precioClp = Number(row.precio_clp ?? 0);
      const precioUf =
        row.precio_uf !== undefined && row.precio_uf !== null
          ? Number(row.precio_uf)
          : round2(precioClp / 39850);
      const estado = normalizeEstadoLote(row.estado);
      const numeroLote = normalizeNumeroLote(row.numero_lote) || String(row.numero_lote ?? '').trim();
      const fechaReserva =
        estado === 'Reservado'
          ? row.fecha_reserva || row.updated_at || nowIso
          : null;
      return {
        ...row,
        numero_lote: numeroLote,
        rol_sii: String(row.rol_sii ?? ''),
        estado,
        precio_clp: precioClp,
        precio_uf: precioUf,
        precio_modo_master: row.precio_modo_master || row.moneda_base || 'uf',
        superficie_m2: total,
        superficie_servidumbre_m2: servidumbre,
        superficie_util_m2: util,
        orientacion: String(row.orientacion ?? 'Norte'),
        topografia: String(row.topografia ?? 'Planicie suave'),
        cota_min_m: Number(row.cota_min_m ?? 140),
        cota_max_m: Number(row.cota_max_m ?? 148),
        pendiente_pct: Number(row.pendiente_pct ?? 4.5),
        rol_propio: row.rol_propio === undefined ? true : Boolean(row.rol_propio),
        vista_360_url: String(row.vista_360_url ?? ''),
        fotos_360: (() => {
          if (typeof row.fotos_360_json === 'string' && row.fotos_360_json.trim()) {
            try {
              const parsed = JSON.parse(row.fotos_360_json);
              if (Array.isArray(parsed)) {
                return parsed
                  .filter((item) => item && typeof item.url_360 === 'string' && item.url_360.trim())
                  .map((item, idx) => ({
                    id: String(item.id || `p360_${idx + 1}`),
                    titulo: String(item.titulo || `Vista 360° #${idx + 1}`),
                    url_360: String(item.url_360).trim(),
                    north_offset: Number.isFinite(Number(item.north_offset))
                      ? Math.round(Number(item.north_offset))
                      : 0,
                  }));
              }
            } catch {
              // Ignorar JSON inválido
            }
          }
          return [];
        })(),
        notas: String(row.notas ?? ''),
        fecha_reserva: fechaReserva,
        updated_at: String(row.updated_at ?? nowIso),
      };
    });

    // Consulta estrictamente aislada por proyecto_id para avances_obra
    let avances = [];
    try {
      const avancesResult = await env.DB.prepare(
        `SELECT *
         FROM avances_obra
         WHERE proyecto_id = 1
         ORDER BY orden ASC, id ASC`
      ).all();
      avances = (avancesResult.results || []).map((row, idx) => ({
        ...row,
        id: String(row.id ?? idx + 1),
        titulo: String(row.titulo ?? ''),
        fecha: String(row.fecha ?? ''),
        descripcion: String(row.descripcion ?? ''),
        imagen_url: String(row.imagen_url ?? ''),
        orden: Number(row.orden ?? idx + 1),
      }));
    } catch {
      avances = [];
    }

    // Consulta estrictamente aislada por proyecto_id para documentos_legales
    let documentosLegales = [];
    try {
      const docsResult = await env.DB.prepare(
        `SELECT * FROM documentos_legales WHERE proyecto_id = 1`
      ).all();
      documentosLegales = (docsResult.results || []).map((row) => ({
        tipo_doc: String(row.tipo_doc || ''),
        titulo: String(row.titulo || ''),
        archivo_url: String(row.archivo_url || ''),
        r2_key: String(row.r2_key || ''),
        nombre_archivo: String(row.nombre_archivo || ''),
        fecha_emision: row.fecha_emision ? String(row.fecha_emision) : null,
        fecha_vencimiento: row.fecha_vencimiento ? String(row.fecha_vencimiento) : null,
        vigencia_dias:
          row.vigencia_dias !== null && row.vigencia_dias !== undefined
            ? Number(row.vigencia_dias)
            : null,
        subido_por: String(row.subido_por || ''),
        updated_at: String(row.updated_at || nowIso),
      }));
    } catch {
      documentosLegales = [];
    }

    // Prioridad GeoJSON: 1) R2 MEDIA_BUCKET, 2) D1 geojson_parcelas_json, 3) fallback estático
    let geojson = null;
    const geojsonKey = String(proyectoRow.geojson_key || 'proyectos/1/plano.geojson');

    if (env.MEDIA_BUCKET && geojsonKey) {
      try {
        const r2Object = await env.MEDIA_BUCKET.get(geojsonKey);
        if (r2Object) {
          geojson = await r2Object.json();
        }
      } catch (err) {
        console.warn('No se pudo leer GeoJSON desde R2:', err);
      }
    }

    if (
      !geojson &&
      typeof proyectoRow.geojson_parcelas_json === 'string' &&
      proyectoRow.geojson_parcelas_json.trim()
    ) {
      try {
        geojson = JSON.parse(proyectoRow.geojson_parcelas_json);
      } catch (err) {
        console.warn('GeoJSON guardado en D1 inválido:', err);
      }
    }

    if (!geojson && proyectoId === 1 && env.ASSETS) {
      try {
        const assetUrl = new URL('/data/amuley_parcelas.geojson', request.url);
        const assetRes = await env.ASSETS.fetch(assetUrl);
        if (assetRes.ok) {
          geojson = await assetRes.json();
        }
      } catch (err) {
        console.warn('No se pudo leer GeoJSON estático:', err);
      }
    }

    if (!geojson) {
      geojson = { type: 'FeatureCollection', features: [] };
    }

    if (geojson && Array.isArray(geojson.features)) {
      geojson = {
        ...geojson,
        features: geojson.features.map((f) => {
          const props = f && f.properties ? f.properties : {};
          const normNum =
            normalizeNumeroLote(props.numero_lote) || String(props.numero_lote ?? '').trim();
          return {
            ...f,
            properties: {
              ...props,
              numero_lote: normNum,
              ...(props.estado !== undefined
                ? { estado: normalizeEstadoLote(props.estado) }
                : {}),
            },
          };
        }),
      };
    }

    const config = formatProyectoConfigFromRow(proyectoRow);

    return jsonResponse(
      {
        config,
        proyecto_id: proyectoId,
        lotes,
        avances,
        documentos_legales: documentosLegales,
        geojson,
        source: 'cloudflare-d1',
      },
      200,
      {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        Pragma: 'no-cache',
      }
    );
  } catch (err) {
    console.error('Error en GET /api/proyecto:', err);
    return jsonResponse(
      {
        error: 'Error al consultar el proyecto en D1.',
        detalle: getErrorDetail(err),
      },
      500
    );
  }
}
