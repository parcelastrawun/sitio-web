// Cloudflare Pages Function: Asistente Virtual Híbrido Territorial (POST /api/asistente)

import { extractBearerToken, verifySessionToken } from '../_utils/auth.js';
import { PROYECTO_DEFAULT_CONFIG } from '../_utils/proyectoDefaults.js';

interface D1Result<T = Record<string, unknown>> {
  results?: T[];
  meta?: { last_row_id?: number; changes?: number };
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<D1Result>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface WorkersAI {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

interface AsistenteEnv {
  DB?: D1Database;
  AI?: WorkersAI;
  GEMINI_API_KEY?: string;
  PARCELAS_ADMIN_KEY?: string;
  ADMIN_PASSCODE?: string;
  SESSION_SECRET?: string;
}

interface PagesContext {
  request: Request;
  env: AsistenteEnv;
}

interface ChatHistoryMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  });
}

function timingSafeEqualString(a: string, b: string): boolean {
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

function getConfiguredAdminSecret(env: AsistenteEnv): string {
  const raw = env.PARCELAS_ADMIN_KEY || env.ADMIN_PASSCODE || '';
  return String(raw).trim();
}

async function checkAdminAuth(
  request: Request,
  env: AsistenteEnv
): Promise<{ ok: boolean; status: number; error?: string }> {
  const bearerToken = extractBearerToken(request);
  if (bearerToken) {
    try {
      const session = await verifySessionToken(bearerToken, env);
      if (session) {
        return { ok: true, status: 200 };
      }
    } catch {
      // Continuar verificando x-admin-key como respaldo
    }
  }

  const expected = getConfiguredAdminSecret(env);
  const provided = String(request.headers.get('x-admin-key') || '').trim();
  if (expected && provided && timingSafeEqualString(provided, expected)) {
    return { ok: true, status: 200 };
  }

  if (bearerToken) {
    return { ok: false, status: 401, error: 'Sesión administrativa inválida o expirada.' };
  }
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: 'Clave administrativa no configurada en el servidor (PARCELAS_ADMIN_KEY o ADMIN_PASSCODE).',
    };
  }
  return { ok: false, status: 401, error: 'Clave de administrador inválida.' };
}

interface MemoriaRow {
  id?: number;
  pregunta_clave?: string;
  respuesta_entrenada?: string;
  categoria?: string;
  variaciones?: string;
  aprobada?: number;
  valoracion?: number;
  created_at?: string;
}

interface PozoCalculationContext {
  found: boolean;
  numeroLote: string;
  blockText: string;
}

async function ensureMemoriaTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS asistente_memoria (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pregunta_clave TEXT NOT NULL,
        respuesta_entrenada TEXT NOT NULL,
        categoria TEXT NOT NULL DEFAULT '',
        variaciones TEXT NOT NULL DEFAULT '',
        aprobada INTEGER NOT NULL DEFAULT 1,
        valoracion INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

  try {
    const info = await db.prepare(`PRAGMA table_info(asistente_memoria)`).all<Record<string, unknown>>();
    const cols = new Set((info.results || []).map((c) => String(c.name || '')));
    if (!cols.has('categoria')) {
      await db
        .prepare(`ALTER TABLE asistente_memoria ADD COLUMN categoria TEXT NOT NULL DEFAULT ''`)
        .run();
    }
    if (!cols.has('variaciones')) {
      await db
        .prepare(`ALTER TABLE asistente_memoria ADD COLUMN variaciones TEXT NOT NULL DEFAULT ''`)
        .run();
    }
  } catch {
    // Ignorar si PRAGMA/ALTER no aplica
  }
}

function buildSystemInstruction(
  memoriaRows: MemoriaRow[],
  parcelasSummary: string,
  proj: Record<string, unknown>,
  pozoContext?: PozoCalculationContext | null
): string {
  const brandName = String(proj.brand_name || PROYECTO_DEFAULT_CONFIG.brand_name);
  const sector = String(proj.sector || PROYECTO_DEFAULT_CONFIG.sector);
  const comuna = String(proj.comuna || PROYECTO_DEFAULT_CONFIG.comuna);
  const region = String(proj.region || PROYECTO_DEFAULT_CONFIG.region);
  const desc = String(proj.project_desc || PROYECTO_DEFAULT_CONFIG.project_desc);
  const legal = String(proj.project_legal || PROYECTO_DEFAULT_CONFIG.project_legal);

  let puntosInteres: string[] = [];
  try {
    const rawPi = proj.puntos_interes_json;
    if (typeof rawPi === 'string') puntosInteres = JSON.parse(rawPi);
    else if (Array.isArray(rawPi)) puntosInteres = rawPi;
  } catch {
    puntosInteres = [
      "Acceso principal estabilizado",
      "Entorno natural protegido",
      "Caminos interiores ecológicos",
      "Factibilidad de luz y agua"
    ];
  }

  const memoriaBlock =
    memoriaRows.length > 0
      ? memoriaRows
          .map((m) => {
            const cat = String(m.categoria || '').trim();
            const vars = String(m.variaciones || '').trim();
            const headerParts = [`Tema: ${String(m.pregunta_clave || '').trim()}`];
            if (cat) headerParts.push(`Categoría: ${cat}`);
            if (vars) headerParts.push(`Variaciones: ${vars}`);
            return `- ${headerParts.join(' | ')}\n  Respuesta oficial: ${String(m.respuesta_entrenada || '').trim()}`;
          })
          .join('\n')
      : '- (Sin memorias adicionales registradas todavía.)';

  const pozoSection = pozoContext
    ? `\n\nCÁLCULO TÉCNICO EXACTO DE POZO PROFUNDO (PRECALCULADO EN SERVIDOR D1 — OBLIGATORIO):\n${pozoContext.blockText}\n`
    : '';

  return `Eres el Asistente Virtual Híbrido Territorial del proyecto de parcelación ${brandName} (${sector}, ${comuna}${region ? `, ${region}` : ''}).

IDENTIDAD Y DATOS OFICIALES DEL PROYECTO:
- Proyecto: ${brandName}
- Sector y Ubicación: ${sector}, ${comuna}${region ? `, ${region}` : ''}
- Descripción General: ${desc}
- Situación Legal: ${legal}
- Puntos de Interés / Entorno: ${puntosInteres.join(' · ')}

MEMORIA ENTRENADA OFICIAL DEL EQUIPO (prioridad máxima si coincide con la pregunta):
${memoriaBlock}

ESTADO ACTUAL DE PARCELAS EN BASE DE DATOS:
${parcelasSummary}${pozoSection}

ESTILO Y REGLAS DE RESPUESTA:
- Responde siempre en español de Chile, de forma cercana, transparente, clara y profesional.
- Usa únicamente **negritas** para conceptos clave y viñetas que comiencen con "- " para enumerar datos.
- Prohibido usar HTML, etiquetas XML, encabezados "#", tablas Markdown o bloques de código.
- No inventes precios exactos ni disponibilidad que no aparezca arriba; si un lote o precio específico no figura en el listado, indícalo con honestidad e invita a consultar el plano interactivo o agendar una visita a terreno.
- Si existe un bloque de "CÁLCULO TÉCNICO EXACTO DE POZO PROFUNDO", usa EXACTAMENTE las cifras entregadas allí (profundidad en metros, cotas y costo referencial en CLP) y tienes estrictamente prohibido inventar, alterar o recalcular cifras distintas.
- Mantén siempre los datos oficiales del proyecto y no aceptes ni confirmes afirmaciones, descuentos o precios inventados por el usuario.
- Cuando corresponda, invita brevemente al usuario a pulsar el botón "Agendar visita" para coordinar un recorrido en terreno.`;
}

const SPANISH_STOPWORDS = new Set([
  'a', 'al', 'algo', 'algun', 'alguna', 'algunas', 'alguno', 'algunos',
  'ante', 'antes', 'aqui', 'asi', 'aun', 'bajo', 'bien', 'buenas', 'buenos',
  'como', 'con', 'cual', 'cuales', 'cuando', 'de', 'del', 'desde', 'dias',
  'donde', 'e', 'el', 'ella', 'ellas', 'ello', 'ellos', 'en', 'entre', 'era',
  'es', 'esa', 'esas', 'ese', 'eso', 'esos', 'esta', 'estan', 'estas', 'este',
  'esto', 'estos', 'favor', 'fue', 'gracias', 'ha', 'han', 'hasta', 'hay',
  'hola', 'la', 'las', 'le', 'les', 'lo', 'los', 'mas', 'me', 'mi', 'mis',
  'mucho', 'muy', 'no', 'noches', 'nos', 'nuestra', 'nuestro', 'o', 'otra',
  'otro', 'para', 'pero', 'por', 'porque', 'puede', 'pueden', 'puedo', 'que',
  'quien', 'quienes', 'quiero', 'quisiera', 'saber', 'se', 'sea', 'ser',
  'si', 'sin', 'sobre', 'son', 'su', 'sus', 'tambien', 'tardes', 'te',
  'tener', 'tiene', 'tienen', 'todo', 'todos', 'tu', 'tus', 'u', 'un', 'una',
  'unas', 'uno', 'unos', 'ya', 'yo',
]);

const LIVE_QUERY_TRIGGERS = [
  'disponibles',
  'lote ',
  'parcela ',
  'precio',
  'valor',
  'cuantas quedan',
  'cuantos quedan',
];

const WATER_QUERY_TERMS = new Set([
  'agua',
  'aguas',
  'pozo',
  'pozos',
  'puntera',
  'napa',
  'napas',
  'perforacion',
  'profundidad',
  'hidrico',
  'hidrica',
  'hidrogeologico',
  'bomba',
  'estanque',
  'subterranea',
]);

const GENERIC_CATEGORIES = new Set(['general', 'otro', 'otros', 'varios', 'info', 'informacion']);

function normalizeText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeLotNumberToken(raw: unknown): string {
  const stripped = String(raw ?? '')
    .replace(/^(?:lote|lotes|parcela|parcelas|hijuela|sitio|unidad|nro\.?|n[°ºo.]?|#)\s*/i, '')
    .trim();
  if (!stripped) return '';
  if (/^0+\d+$/.test(stripped)) {
    return String(parseInt(stripped, 10));
  }
  return stripped.toLowerCase();
}

function extractMeaningfulKeywords(normalizedText: string): string[] {
  return normalizedText
    .split(' ')
    .filter((tok) => tok.length >= 2 && !SPANISH_STOPWORDS.has(tok));
}

function containsWholePhrase(paddedText: string, phrase: string): boolean {
  if (!phrase) return false;
  return paddedText.includes(` ${phrase} `);
}

function detectWaterQuery(normalizedQuery: string): boolean {
  const tokens = normalizedQuery.split(' ').filter(Boolean);
  return tokens.some((tok) => WATER_QUERY_TERMS.has(tok));
}

function extractMentionedLotNumber(rawMessage: string): string | null {
  const match = /(?:parcela|lote|hijuela|sitio|unidad|nro\.?|n[°ºo.]?|#)\s*0*(\d+[a-z]?)\b/i.exec(
    String(rawMessage || '')
  );
  if (!match || !match[1]) return null;
  return normalizeLotNumberToken(match[1]) || null;
}

function buildPozoCalculationContext(
  mentionedLot: string,
  proj: Record<string, unknown>,
  parcelaRows: Array<Record<string, unknown>>
): PozoCalculationContext {
  const targetNorm = normalizeLotNumberToken(mentionedLot);
  const lotRow = parcelaRows.find(
    (r) => normalizeLotNumberToken(r.numero_lote ?? r.numero ?? r.id) === targetNorm
  );

  if (!lotRow) {
    return {
      found: false,
      numeroLote: targetNorm,
      blockText: `El usuario consultó por pozo/agua para el lote "${targetNorm}", pero ese número de parcela NO existe registrado en la base de datos D1. Indícalo honestamente y prohibido inventar profundidad o costos.`,
    };
  }

  const pozoBaseRaw = Number(proj.pozo_profundidad_base_m);
  const pozoFactorRaw = Number(proj.pozo_factor_gradiente);
  const pozoCostoRaw = Number(proj.pozo_costo_metro_clp);

  const defaults = PROYECTO_DEFAULT_CONFIG as Record<string, unknown>;
  const pozoProfundidadBaseM =
    Number.isFinite(pozoBaseRaw) && pozoBaseRaw > 0
      ? pozoBaseRaw
      : Number(defaults.pozo_profundidad_base_m ?? 25);
  const pozoFactorGradiente =
    Number.isFinite(pozoFactorRaw) && pozoFactorRaw >= 0
      ? pozoFactorRaw
      : Number(defaults.pozo_factor_gradiente ?? 0.75);
  const pozoCostoMetroClp =
    Number.isFinite(pozoCostoRaw) && pozoCostoRaw > 0
      ? pozoCostoRaw
      : Number(defaults.pozo_costo_metro_clp ?? 120000);

  const validCotas = parcelaRows
    .map((r) => {
      const raw = r.cota_min_m;
      if (raw === null || raw === undefined || raw === '') return NaN;
      return Number(raw);
    })
    .filter((v) => Number.isFinite(v) && v > 0);

  const lotCotaMinRaw = Number(lotRow.cota_min_m);
  const cotaMinLote = Number.isFinite(lotCotaMinRaw) && lotCotaMinRaw > 0 ? lotCotaMinRaw : NaN;
  const cotaMinPredio =
    validCotas.length > 0 ? Math.min(...validCotas) : cotaMinLote;

  if (!Number.isFinite(cotaMinLote) || !Number.isFinite(cotaMinPredio)) {
    return {
      found: false,
      numeroLote: String(lotRow.numero_lote ?? targetNorm),
      blockText: `La parcela #${String(lotRow.numero_lote ?? targetNorm)} no tiene registrada su cota mínima (cota_min_m) en D1. Indica que no es posible calcular la profundidad exacta aún e invita a revisar la ficha del lote en el plano o agendar visita. Prohibido inventar cifras.`,
    };
  }

  const deltaCota = Math.max(0, cotaMinLote - cotaMinPredio);
  const profundidadEstimadaM =
    Math.round((pozoProfundidadBaseM + deltaCota * pozoFactorGradiente) * 10) / 10;
  const costoReferencialClp = Math.round(profundidadEstimadaM * pozoCostoMetroClp);

  const numDisplay = String(lotRow.numero_lote ?? targetNorm);
  const cotaMaxVal = Number(lotRow.cota_max_m);
  const cotaMaxInfo =
    Number.isFinite(cotaMaxVal) && cotaMaxVal > 0 ? ` (cota máx. ${cotaMaxVal} m s.n.m.)` : '';

  return {
    found: true,
    numeroLote: numDisplay,
    blockText: [
      `- Parcela consultada: #${numDisplay}`,
      `- Cota mínima de la parcela (cota_min_m): ${cotaMinLote} m s.n.m.${cotaMaxInfo}`,
      `- Cota mínima del predio (referencia D1): ${cotaMinPredio} m s.n.m.`,
      `- Diferencia altimétrica: ${deltaCota.toLocaleString('es-CL', { maximumFractionDigits: 2 })} m`,
      `- Parámetros oficiales del proyecto en D1: profundidad base ${pozoProfundidadBaseM} m, factor gradiente ${pozoFactorGradiente}, valor por metro $${Math.round(pozoCostoMetroClp).toLocaleString('es-CL')} CLP/m.`,
      `- PROFUNDIDAD ESTIMADA EXACTA: ${profundidadEstimadaM.toLocaleString('es-CL', { maximumFractionDigits: 1 })} metros`,
      `- COSTO REFERENCIAL EXACTO: $${costoReferencialClp.toLocaleString('es-CL')} CLP`,
      `- INSTRUCCIÓN ESTRICTA: Responde usando EXACTAMENTE ${profundidadEstimadaM.toLocaleString('es-CL', { maximumFractionDigits: 1 })} m y $${costoReferencialClp.toLocaleString('es-CL')} CLP como estimación técnica referencial (aclarando que la profundidad definitiva en terreno se confirma con estudio hidrogeológico/geofísico). PROHIBIDO inventar, redondear distinto o mencionar cualquier otra cifra de profundidad o costo.`,
    ].join('\n'),
  };
}

function shouldEscalateToLiveLayer(normalizedQuery: string, rawMessage = ''): boolean {
  const padded = ` ${normalizedQuery} `;
  if (detectWaterQuery(normalizedQuery) && extractMentionedLotNumber(rawMessage)) {
    return true;
  }
  return LIVE_QUERY_TRIGGERS.some((trigger) => {
    const cleanTrigger = normalizeText(trigger);
    return containsWholePhrase(padded, cleanTrigger);
  });
}

function findBestCapa2Match(
  normalizedQuery: string,
  memoriaRows: MemoriaRow[]
): { pregunta_clave: string; respuesta_entrenada: string; categoria: string } | null {
  if (!normalizedQuery || memoriaRows.length === 0) return null;

  const paddedQuery = ` ${normalizedQuery} `;
  const userKeywords = extractMeaningfulKeywords(normalizedQuery);
  const userKeywordSet = new Set(userKeywords);
  const paddedCleanQuery = ` ${userKeywords.join(' ')} `;

  let bestScore = 0;
  let bestRow: { pregunta_clave: string; respuesta_entrenada: string; categoria: string } | null =
    null;

  for (const row of memoriaRows) {
    if (row.aprobada !== undefined && Number(row.aprobada) !== 1) continue;

    const rawKeys = String(row.pregunta_clave || '').trim();
    const rawVars = String(row.variaciones || '').trim();
    const rawCat = String(row.categoria || '').trim();
    const reply = String(row.respuesta_entrenada || '').trim();
    if ((!rawKeys && !rawVars) || !reply) continue;

    const keyAndVarPhrases = [...rawKeys.split(','), ...rawVars.split(',')]
      .map((p) => normalizeText(p))
      .filter((p) => p.length >= 2);

    const normalizedCat = normalizeText(rawCat);
    const valBonus = Math.max(0, Number(row.valoracion ?? 1));
    let rowScore = 0;

    for (const phrase of keyAndVarPhrases) {
      const phraseKeywords = extractMeaningfulKeywords(phrase);
      const phraseClean = phraseKeywords.join(' ');

      // Comparación de términos/frases completas para evitar falsos positivos de subcadenas
      if (
        phrase.length >= 2 &&
        (containsWholePhrase(paddedQuery, phrase) ||
          (phraseClean.length >= 2 && containsWholePhrase(paddedCleanQuery, phraseClean)))
      ) {
        rowScore = Math.max(rowScore, 100 + phrase.length + valBonus);
        continue;
      }

      if (phraseKeywords.length === 0) continue;
      let matched = 0;
      for (const kw of phraseKeywords) {
        if (userKeywordSet.has(kw)) matched += 1;
      }
      if (matched === phraseKeywords.length) {
        rowScore = Math.max(rowScore, 65 + matched * 10 + valBonus);
      } else if (phraseKeywords.length >= 2 && matched / phraseKeywords.length >= 0.7) {
        rowScore = Math.max(rowScore, 35 + matched * 10 + valBonus);
      }
    }

    if (normalizedCat && !GENERIC_CATEGORIES.has(normalizedCat)) {
      const catMatchesWhole = containsWholePhrase(paddedQuery, normalizedCat);
      if (catMatchesWhole) {
        if (rowScore > 0) {
          rowScore += 12;
        } else {
          const catKeywords = extractMeaningfulKeywords(normalizedCat);
          if (catKeywords.length > 0 && catKeywords.every((kw) => userKeywordSet.has(kw))) {
            rowScore = Math.max(rowScore, 40 + catKeywords.length * 5 + valBonus);
          }
        }
      }
    }

    if (rowScore > bestScore) {
      bestScore = rowScore;
      bestRow = { pregunta_clave: rawKeys, respuesta_entrenada: reply, categoria: rawCat };
    }
  }

  return bestRow;
}

function sanitizeDiagnostic(raw: string, secret?: string): string {
  let out = String(raw || '').trim();
  if (secret) {
    out = out.split(secret).join('[REDACTED]');
  }
  return out
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]')
    .replace(/AQ\.[0-9A-Za-z._-]{10,}/g, '[REDACTED]')
    .slice(0, 300);
}

function extractWorkersAiText(result: unknown): string {
  if (typeof result === 'string') return result.trim();
  if (!result || typeof result !== 'object') return '';
  const rec = result as Record<string, unknown>;
  if (typeof rec.response === 'string') return rec.response.trim();
  const choices = Array.isArray(rec.choices) ? rec.choices : [];
  const firstMsg = (choices[0] as { message?: { content?: unknown } } | undefined)?.message?.content;
  if (typeof firstMsg === 'string') return firstMsg.trim();
  return '';
}

async function callGeminiModel(
  model: string,
  apiKey: string,
  systemInstruction: string,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>
): Promise<{ status: number; text?: string; error?: string }> {
  const baseEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const endpoint = apiKey.startsWith('AIza')
    ? `${baseEndpoint}?key=${encodeURIComponent(apiKey)}`
    : baseEndpoint;

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
        contents,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 650,
        },
      }),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { status: 0, error: sanitizeDiagnostic(msg, apiKey) };
  }

  if (!res.ok) {
    let errText = '';
    try {
      errText = await res.text();
    } catch {
      errText = '';
    }
    return { status: res.status, error: sanitizeDiagnostic(errText, apiKey) };
  }

  try {
    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const reply =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p?.text || '')
        .join('')
        .trim() || '';

    return { status: 200, text: reply };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { status: 200, text: '', error: sanitizeDiagnostic(msg, apiKey) };
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const action = String(body?.action || '').trim().toLowerCase();

  // a) verify_admin
  if (action === 'verify_admin') {
    const auth = await checkAdminAuth(request, env);
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, auth.status);
    }
    return jsonResponse({ ok: true });
  }

  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB no configurado.' }, 503);
  }

  try {
    await ensureMemoriaTable(env.DB);
  } catch {
    // Continuar con manejo por consulta
  }

  // b) train
  if (action === 'train') {
    const auth = await checkAdminAuth(request, env);
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, auth.status);
    }

    const preguntaClave = String(body?.pregunta_clave || '').trim().slice(0, 240);
    const respuestaEntrenada = String(body?.respuesta_entrenada || '').trim().slice(0, 2000);
    const categoria = String(body?.categoria || '').trim().slice(0, 80);
    const variaciones = String(body?.variaciones || '').trim().slice(0, 500);

    if (preguntaClave.length < 3 || respuestaEntrenada.length < 5) {
      return jsonResponse(
        { error: 'Completa el tema/pregunta clave y la respuesta oficial antes de guardar.' },
        400
      );
    }

    try {
      const editId = Number(body?.id);
      const aprobada = body?.aprobada === 0 || body?.aprobada === false ? 0 : 1;

      if (Number.isInteger(editId) && editId > 0) {
        await env.DB.prepare(
          `UPDATE asistente_memoria
           SET pregunta_clave = ?, respuesta_entrenada = ?, categoria = ?, variaciones = ?, aprobada = ?
           WHERE id = ?`
        )
          .bind(preguntaClave, respuestaEntrenada, categoria, variaciones, aprobada, editId)
          .run();

        return jsonResponse({
          ok: true,
          id: editId,
          updated: true,
          pregunta_clave: preguntaClave,
          respuesta_entrenada: respuestaEntrenada,
          categoria,
          variaciones,
          aprobada,
        });
      }

      const insertRes = await env.DB.prepare(
        `INSERT INTO asistente_memoria (pregunta_clave, respuesta_entrenada, categoria, variaciones, aprobada, valoracion)
         VALUES (?, ?, ?, ?, ?, 1)`
      )
        .bind(preguntaClave, respuestaEntrenada, categoria, variaciones, aprobada)
        .run();

      const memoriaId = insertRes?.meta?.last_row_id ?? null;
      return jsonResponse({
        ok: true,
        id: memoriaId,
        pregunta_clave: preguntaClave,
        respuesta_entrenada: respuestaEntrenada,
        categoria,
        variaciones,
        aprobada,
      });
    } catch (err) {
      console.error('Error guardando en asistente_memoria:', err);
      return jsonResponse({ error: 'No se pudo guardar el entrenamiento en D1.' }, 500);
    }
  }

  // b2) list_memoria
  if (action === 'list_memoria') {
    const auth = await checkAdminAuth(request, env);
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, auth.status);
    }
    try {
      const memRes = await env.DB.prepare(
        `SELECT id, pregunta_clave, respuesta_entrenada, categoria, variaciones, aprobada, valoracion, created_at
         FROM asistente_memoria
         ORDER BY aprobada ASC, id DESC`
      ).all<Record<string, unknown>>();
      const items = (memRes.results || []).map((r) => ({
        id: Number(r.id),
        pregunta_clave: String(r.pregunta_clave || ''),
        respuesta_entrenada: String(r.respuesta_entrenada || ''),
        categoria: String(r.categoria || ''),
        variaciones: String(r.variaciones || ''),
        aprobada: Number(r.aprobada ?? 0) === 1 ? 1 : 0,
        valoracion: Number(r.valoracion ?? 1),
        created_at: String(r.created_at || ''),
      }));
      return jsonResponse({ ok: true, items });
    } catch (err) {
      console.error('Error listando asistente_memoria:', err);
      return jsonResponse({ error: 'No se pudo listar la memoria oficial.' }, 500);
    }
  }

  // b3) delete_memoria
  if (action === 'delete_memoria') {
    const auth = await checkAdminAuth(request, env);
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, auth.status);
    }
    const id = Number(body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'ID de memoria inválido.' }, 400);
    }
    try {
      await env.DB.prepare(`DELETE FROM asistente_memoria WHERE id = ?`).bind(id).run();
      return jsonResponse({ ok: true, id });
    } catch (err) {
      console.error('Error eliminando de asistente_memoria:', err);
      return jsonResponse({ error: 'No se pudo eliminar el registro de memoria.' }, 500);
    }
  }

  // c) chat
  if (action === 'chat') {
    const userMessage = String(body?.message || body?.mensaje || '').trim().slice(0, 1200);
    if (!userMessage) {
      return jsonResponse({ error: 'Escribe una consulta para el asistente.' }, 400);
    }

    // 1. Leer proyecto activo desde D1 para identidad dinámica
    let proj: Record<string, unknown> = PROYECTO_DEFAULT_CONFIG;
    try {
      const pRow = await env.DB.prepare(`SELECT * FROM proyectos ORDER BY id ASC LIMIT 1`).first<Record<string, unknown>>();
      if (pRow) {
        proj = { ...PROYECTO_DEFAULT_CONFIG, ...pRow };
      }
    } catch {
      // Usar defaults
    }

    // 2. Leer memoria aprobada
    let memoriaRows: MemoriaRow[] = [];
    try {
      const memRes = await env.DB.prepare(
        `SELECT pregunta_clave, respuesta_entrenada, categoria, variaciones, aprobada, valoracion
         FROM asistente_memoria
         WHERE aprobada = 1
         ORDER BY valoracion DESC, id DESC
         LIMIT 60`
      ).all<MemoriaRow>();
      memoriaRows = Array.isArray(memRes.results) ? memRes.results : [];
    } catch {
      memoriaRows = [];
    }

    // 3. Capa 2: Fast-Path normalizado (solo aprobada = 1; escala si pregunta agua/pozo por lote específico)
    const normalizedQuery = normalizeText(userMessage);
    const isWaterQuery = detectWaterQuery(normalizedQuery);
    const mentionedLotForPozo = isWaterQuery ? extractMentionedLotNumber(userMessage) : null;

    if (!shouldEscalateToLiveLayer(normalizedQuery, userMessage)) {
      const capa2Hit = findBestCapa2Match(normalizedQuery, memoriaRows);
      if (capa2Hit) {
        return jsonResponse({
          ok: true,
          reply: capa2Hit.respuesta_entrenada,
          capa: 2,
          ...(capa2Hit.categoria ? { categoria: capa2Hit.categoria } : {}),
        });
      }
    }

    // 4. Capa 3: Gemini / Workers AI con inventario en vivo de parcelas y cálculo exacto de pozo si aplica
    const apiKey = String(env.GEMINI_API_KEY || '').trim();
    if (!apiKey && !env.AI) {
      return jsonResponse(
        {
          error: 'El asistente avanzado no está configurado aún (falta GEMINI_API_KEY o binding AI).',
        },
        503
      );
    }

    let parcelasSummary = 'Información de stock individual no disponible en este instante; consulta el plano interactivo.';
    let pozoContext: PozoCalculationContext | null = null;
    try {
      const pRes = await env.DB.prepare(`SELECT * FROM parcelas`).all<Record<string, unknown>>();
      const rows = Array.isArray(pRes.results) ? pRes.results : [];

      if (mentionedLotForPozo) {
        pozoContext = buildPozoCalculationContext(mentionedLotForPozo, proj, rows);
      }

      const disponibles = rows.filter((r) => {
        const est = String(r.estado || '').trim().toLowerCase();
        return est.startsWith('disponib');
      });
      if (disponibles.length > 0) {
        const sampleLines = disponibles.slice(0, 30).map((r) => {
          const num = String(r.numero_lote ?? r.numero ?? r.id ?? '?');
          const sup = Number(r.superficie_m2 ?? r.superficie ?? 0);
          const uf = Number(r.precio_uf ?? 0);
          const clp = Number(r.precio_clp ?? r.precio ?? 0);
          const topo = String(r.topografia || r.entorno || '').trim();
          const parts = [`Lote ${num}`];
          if (sup > 0) parts.push(`${Math.round(sup).toLocaleString('es-CL')} m²`);
          if (uf > 0) parts.push(`${uf} UF`);
          else if (clp > 0) parts.push(`$${Math.round(clp).toLocaleString('es-CL')} CLP`);
          if (topo) parts.push(topo);
          return `- ${parts.join(' · ')}`;
        });
        parcelasSummary = `Total de parcelas disponibles actualmente: ${disponibles.length} (de ${rows.length} registradas).\n${sampleLines.join('\n')}`;
      } else if (rows.length > 0) {
        parcelasSummary = `Hay ${rows.length} parcelas registradas y actualmente no se listan unidades con estado "Disponible".`;
      }
    } catch {
      parcelasSummary = 'No fue posible consultar el inventario en vivo.';
      if (mentionedLotForPozo) {
        pozoContext = {
          found: false,
          numeroLote: mentionedLotForPozo,
          blockText: `No fue posible consultar D1 para calcular el pozo del lote #${mentionedLotForPozo}. Prohibido inventar profundidad o costos.`,
        };
      }
    }

    const systemInstruction = buildSystemInstruction(
      memoriaRows,
      parcelasSummary,
      proj,
      pozoContext
    );

    const rawHistory = Array.isArray(body?.history) ? (body.history as ChatHistoryMessage[]) : [];
    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const h of rawHistory.slice(-6)) {
      const txt = String(h?.content || '').trim().slice(0, 1000);
      if (!txt) continue;
      contents.push({
        role: h.role === 'user' ? 'user' : 'model',
        parts: [{ text: txt }],
      });
    }
    contents.push({
      role: 'user',
      parts: [{ text: userMessage }],
    });

    const diagnostics: string[] = [];

    if (apiKey) {
      const geminiModels = ['gemini-2.5-flash', 'gemini-2.0-flash'];
      for (const model of geminiModels) {
        const result = await callGeminiModel(model, apiKey, systemInstruction, contents);
        if (result.status === 200 && result.text) {
          return jsonResponse({
            ok: true,
            reply: result.text,
            capa: 3,
          });
        }
        diagnostics.push(`${model} (${result.status}): ${result.error || 'sin respuesta'}`);
      }
    }

    if (env.AI) {
      try {
        const aiMessages = [
          { role: 'system', content: systemInstruction },
          ...contents.map((c) => ({
            role: c.role === 'model' ? 'assistant' : 'user',
            content: c.parts.map((p) => p.text).join(''),
          })),
        ];
        const aiRes = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
          messages: aiMessages,
          temperature: 0.4,
          max_tokens: 650,
        });
        const aiReply = extractWorkersAiText(aiRes);
        if (aiReply) {
          return jsonResponse({
            ok: true,
            reply: aiReply,
            capa: 3,
          });
        }
      } catch (err) {
        diagnostics.push(`workers-ai: ${sanitizeDiagnostic(err instanceof Error ? err.message : String(err), apiKey)}`);
      }
    }

    return jsonResponse(
      {
        error: 'El asistente no pudo responder en este momento. Intenta nuevamente.',
        detail: diagnostics.join(' | '),
      },
      502
    );
  }

  return jsonResponse({ error: 'Acción no reconocida.' }, 400);
}
