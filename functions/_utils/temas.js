/**
 * Helpers para persistencia y validación de temas visuales en Cloudflare D1.
 * Tabla: temas (id, nombre UNIQUE, es_personalizado 0|1, config_json, created_at, updated_at)
 */

const ALLOWED_COLOR_KEYS = [
  'primary',
  'primaryText',
  'accent',
  'bg',
  'headerBg',
  'surface',
  'text',
  'textMuted',
  'marqueeBg',
  'marqueeText',
  'huinchaBg',
  'huinchaText',
  'huinchaBtnBg',
  'huinchaBtnText',
  'chatHeaderBg',
  'visitasBtnBg',
  'visitasBtnText',
];

const HEX_COLOR_RE = /^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;
const MAX_TEMA_NOMBRE_LEN = 60;
const MIN_TEMA_NOMBRE_LEN = 2;
const MAX_MARQUEE_TEXT_LEN = 240;
const MAX_URL_LEN = 500;

export const DEFAULT_THEME_COLORS = {
  primary: '#2D6A4F',
  primaryText: '#FFFFFF',
  accent: '#D97706',
  bg: '#FAFAF9',
  headerBg: '#FFFFFF',
  surface: '#FFFFFF',
  text: '#18181B',
  textMuted: '#57534E',
  marqueeBg: '#18181B',
  marqueeText: '#FFFFFF',
  huinchaBg: '#2D6A4F',
  huinchaText: '#FFFFFF',
  huinchaBtnBg: '#FBBF24',
  huinchaBtnText: '#18181B',
  chatHeaderBg: '#2D6A4F',
  visitasBtnBg: '#FFFFFF',
  visitasBtnText: '#2D6A4F',
};

export const DEFAULT_TEMAS = [
  {
    nombre: 'Clásico Bosque',
    es_personalizado: 0,
    config: {
      colors: { ...DEFAULT_THEME_COLORS },
      hero_image_url: '',
      marquee_text: '',
    },
  },
  {
    nombre: 'Costa Atardecer',
    es_personalizado: 0,
    config: {
      colors: {
        primary: '#1E3A8A',
        primaryText: '#FFFFFF',
        accent: '#F59E0B',
        bg: '#F8FAFC',
        headerBg: '#FFFFFF',
        surface: '#FFFFFF',
        text: '#0F172A',
        textMuted: '#475569',
        marqueeBg: '#0F172A',
        marqueeText: '#FFFFFF',
        huinchaBg: '#1E3A8A',
        huinchaText: '#FFFFFF',
        huinchaBtnBg: '#F59E0B',
        huinchaBtnText: '#0F172A',
        chatHeaderBg: '#1E3A8A',
        visitasBtnBg: '#FFFFFF',
        visitasBtnText: '#1E3A8A',
      },
      hero_image_url: '',
      marquee_text: '',
    },
  },
  {
    nombre: 'Elegancia Minimal',
    es_personalizado: 0,
    config: {
      colors: {
        primary: '#18181B',
        primaryText: '#FFFFFF',
        accent: '#10B981',
        bg: '#F4F4F5',
        headerBg: '#FFFFFF',
        surface: '#FFFFFF',
        text: '#09090B',
        textMuted: '#52525B',
        marqueeBg: '#09090B',
        marqueeText: '#FFFFFF',
        huinchaBg: '#18181B',
        huinchaText: '#FFFFFF',
        huinchaBtnBg: '#10B981',
        huinchaBtnText: '#FFFFFF',
        chatHeaderBg: '#18181B',
        visitasBtnBg: '#FFFFFF',
        visitasBtnText: '#18181B',
      },
      hero_image_url: '',
      marquee_text: '',
    },
  },
  {
    nombre: 'Tierra & Cobre',
    es_personalizado: 0,
    config: {
      colors: {
        primary: '#9A3412',
        primaryText: '#FFFFFF',
        accent: '#D97706',
        bg: '#FFF7ED',
        headerBg: '#FFFFFF',
        surface: '#FFFFFF',
        text: '#431407',
        textMuted: '#7C2D12',
        marqueeBg: '#431407',
        marqueeText: '#FFFFFF',
        huinchaBg: '#9A3412',
        huinchaText: '#FFFFFF',
        huinchaBtnBg: '#FDBA74',
        huinchaBtnText: '#431407',
        chatHeaderBg: '#9A3412',
        visitasBtnBg: '#FFFFFF',
        visitasBtnText: '#9A3412',
      },
      hero_image_url: '',
      marquee_text: '',
    },
  },
];

export function sanitizeHexColor(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return null;
  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return trimmed.toUpperCase();
}

export function sanitizeThemeColors(raw, { requireAtLeastOne = false } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return requireAtLeastOne ? null : { ...DEFAULT_THEME_COLORS };
  }
  const out = {};
  let validCount = 0;
  for (const key of ALLOWED_COLOR_KEYS) {
    if (key in raw) {
      const sanitized = sanitizeHexColor(raw[key]);
      if (!sanitized) return null;
      out[key] = sanitized;
      validCount += 1;
    }
  }
  if (requireAtLeastOne && validCount === 0) return null;
  return { ...DEFAULT_THEME_COLORS, ...out };
}

export function sanitizeThemeUrl(raw) {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > MAX_URL_LEN) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeTemaNombre(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (cleaned.length < MIN_TEMA_NOMBRE_LEN || cleaned.length > MAX_TEMA_NOMBRE_LEN) {
    return null;
  }
  return cleaned;
}

export function sanitizeThemeConfig(raw) {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  // Permite pasar { colors: {...}, hero_image_url, marquee_text } o el mapa directo de colores
  const rawColors =
    raw.colors && typeof raw.colors === 'object' && !Array.isArray(raw.colors) ? raw.colors : raw;
  const colors = sanitizeThemeColors(rawColors, { requireAtLeastOne: true });
  if (!colors) return null;

  const heroImageUrl = sanitizeThemeUrl(raw.hero_image_url ?? '');
  if (heroImageUrl === null) return null;

  let marqueeText = '';
  if (typeof raw.marquee_text === 'string') {
    marqueeText = raw.marquee_text.trim().slice(0, MAX_MARQUEE_TEXT_LEN);
  }

  return {
    colors,
    hero_image_url: heroImageUrl,
    marquee_text: marqueeText,
  };
}

export function formatTemaRow(row) {
  if (!row) return null;
  let parsed = {};
  try {
    parsed = row.config_json ? JSON.parse(row.config_json) : {};
  } catch {
    parsed = {};
  }
  const safeColors = sanitizeThemeColors(parsed?.colors ?? parsed) || { ...DEFAULT_THEME_COLORS };
  const safeHeroUrl = sanitizeThemeUrl(parsed?.hero_image_url ?? '') ?? '';
  const safeMarquee =
    typeof parsed?.marquee_text === 'string'
      ? parsed.marquee_text.trim().slice(0, MAX_MARQUEE_TEXT_LEN)
      : '';

  return {
    id: Number(row.id),
    nombre: String(row.nombre || ''),
    es_personalizado: Number(row.es_personalizado) === 1 ? 1 : 0,
    config: {
      colors: safeColors,
      hero_image_url: safeHeroUrl,
      marquee_text: safeMarquee,
    },
    created_at: row.created_at || '',
    updated_at: row.updated_at || '',
  };
}

export async function ensureTemasSchema(db) {
  if (!db) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS temas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL UNIQUE,
        es_personalizado INTEGER NOT NULL DEFAULT 0 CHECK (es_personalizado IN (0, 1)),
        config_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

  await db
    .prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_temas_nombre ON temas(nombre)')
    .run()
    .catch(() => {});
  await db
    .prepare('CREATE INDEX IF NOT EXISTS idx_temas_personalizado ON temas(es_personalizado, id)')
    .run()
    .catch(() => {});

  for (const tema of DEFAULT_TEMAS) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO temas (nombre, es_personalizado, config_json, created_at, updated_at)
         VALUES (?, ?, ?, datetime('now'), datetime('now'))`
      )
      .bind(tema.nombre, tema.es_personalizado, JSON.stringify(tema.config))
      .run();
  }
}
