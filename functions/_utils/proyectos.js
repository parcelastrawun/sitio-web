import { ensureTemasSchema, sanitizeThemeColors } from './temas.js';

export const DEFAULT_MARQUEE =
  'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Sector Trawün';
export const DEFAULT_HERO_IMAGE = '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg';
export const DEFAULT_CONECTIVIDAD_IMAGE = '/src/assets/images/parcela_vista_mar_1797440652100.jpg';

export const DEFAULT_PUNTOS_INTERES = [
  {
    id: 'poi_1',
    nombre: 'Acceso principal pavimentado',
    distancia_km: 2.5,
    tiempo_min: 5,
    descripcion: 'Conexión directa con ruta principal y servicios.',
  },
  {
    id: 'poi_2',
    nombre: 'Zona nativa protegida',
    distancia_km: 1.0,
    tiempo_min: 3,
    descripcion: 'Reserva natural con flora nativa y senderos de trekking.',
  },
  {
    id: 'poi_3',
    nombre: 'Sector comercial y servicios',
    distancia_km: 8.0,
    tiempo_min: 12,
    descripcion: 'Comercio local, abastecimiento y centros de servicios.',
  },
];

export function slugifyProjectName(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
}

export function validateProjectSlug(slug) {
  const s = String(slug || '').trim();
  if (s.length < 2 || s.length > 48) return false;
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
}

export function normalizeDomainHost(raw) {
  let s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  s = s.replace(/^https?:\/\//i, '');
  s = s.split('/')[0].split('?')[0].split('#')[0];
  s = s.replace(/:\d+$/, '').trim();
  if (!s) return '';
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(s)) {
    return '';
  }
  return s.slice(0, 120);
}

export function sanitizeFilename(raw, fallback = 'archivo') {
  const base = String(raw || fallback).split(/[\\/]/).pop() || fallback;
  const cleaned = base
    .replace(/\.\.+/g, '.')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^_+/, '')
    .slice(0, 120);
  return cleaned || fallback;
}

export function buildProjectR2Key(proyectoId, category, filename = '') {
  const idNum = Number(proyectoId);
  const safeId = Number.isInteger(idNum) && idNum > 0 ? idNum : 1;
  if (category === 'plano') {
    return `proyectos/${safeId}/plano.geojson`;
  }
  const safeFile = sanitizeFilename(filename, 'media.bin');
  if (category === 'legales') {
    return `proyectos/${safeId}/legales/${safeFile}`;
  }
  if (category === 'avances') {
    return `proyectos/${safeId}/media/avances/${safeFile}`;
  }
  if (category === 'ia') {
    return `proyectos/${safeId}/media/ia/${safeFile}`;
  }
  if (category === 'tour360') {
    return `proyectos/${safeId}/tour360/${safeFile}`;
  }
  return `proyectos/${safeId}/media/${safeFile}`;
}

export function extractRequestHost(request) {
  const rawHost =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    new URL(request.url).hostname ||
    '';
  return String(rawHost).split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
}

export function normalizeProyectoId(raw, fallback = 1) {
  if (raw === null || raw === undefined) return fallback;
  const str = String(raw).trim();
  if (!str) return fallback;
  const num = Number(str);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

export async function ensureMultiProyectoSchema(db) {
  if (!db) return;

  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS proyectos (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          slug TEXT NOT NULL UNIQUE DEFAULT 'parcelas-trawun',
          brand_name TEXT NOT NULL DEFAULT 'Parcelas Trawün',
          brand_subtitle TEXT NOT NULL DEFAULT 'Naturaleza, plusvalía y rol propio',
          brand_color TEXT NOT NULL DEFAULT '#2D6A4F',
          logo_url TEXT NOT NULL DEFAULT '',
          comuna TEXT NOT NULL DEFAULT 'Chile',
          region TEXT NOT NULL DEFAULT '',
          sector TEXT NOT NULL DEFAULT 'Sector Trawün',
          whatsapp_number TEXT NOT NULL DEFAULT '56999999999',
          contact_email TEXT NOT NULL DEFAULT 'contacto@parcelastrawun.cl',
          project_desc TEXT NOT NULL DEFAULT '',
          project_legal TEXT NOT NULL DEFAULT 'Rol Propio Individual · Listas para escriturar',
          marquee_text TEXT NOT NULL DEFAULT 'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Sector Trawün',
          hero_image_url TEXT NOT NULL DEFAULT '',
          hero_video_url TEXT NOT NULL DEFAULT '',
          conectividad_image_url TEXT NOT NULL DEFAULT '',
          geojson_key TEXT NOT NULL DEFAULT 'proyectos/1/plano.geojson',
          geojson_parcelas_url TEXT NOT NULL DEFAULT '',
          geojson_parcelas_json TEXT NOT NULL DEFAULT '',
          centro_lat REAL NOT NULL DEFAULT -33.4489,
          centro_lng REAL NOT NULL DEFAULT -70.6693,
          cost_escritura INTEGER NOT NULL DEFAULT 690000,
          cost_agua INTEGER NOT NULL DEFAULT 3500000,
          cost_fosa INTEGER NOT NULL DEFAULT 1800000,
          cost_cerco INTEGER NOT NULL DEFAULT 3480000,
          pozo_profundidad_base_m REAL NOT NULL DEFAULT 25,
          pozo_factor_gradiente REAL NOT NULL DEFAULT 0.75,
          pozo_costo_metro_clp INTEGER NOT NULL DEFAULT 120000,
          cierre_costo_metro_clp INTEGER NOT NULL DEFAULT 12000,
          puntos_interes_json TEXT NOT NULL DEFAULT '',
          compra_tranquilidad_json TEXT NOT NULL DEFAULT '',
          contenido_web_json TEXT NOT NULL DEFAULT '',
          videos_promocionales_json TEXT NOT NULL DEFAULT '[]',
          theme_colors_json TEXT NOT NULL DEFAULT '',
          activo INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL
        )`
      )
      .run();

    await db
      .prepare(
        `INSERT OR IGNORE INTO proyectos (
          id, slug, brand_name, brand_subtitle, brand_color,
          comuna, region, sector, whatsapp_number, contact_email,
          project_legal, marquee_text, geojson_key, activo, updated_at
        ) VALUES (
          1, 'parcelas-trawun', 'Parcelas Trawün', 'Naturaleza, plusvalía y rol propio', '#2D6A4F',
          'Chile', '', 'Sector Trawün', '56999999999', 'contacto@parcelastrawun.cl',
          'Rol Propio Individual · Listas para escriturar',
          'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Sector Trawün',
          'proyectos/1/plano.geojson', 1, datetime('now')
        )`
      )
      .run();

    const proyInfo = await db.prepare(`PRAGMA table_info(proyectos)`).all();
    const proyCols = new Set((proyInfo.results || []).map((c) => String(c.name || '')));
    const proyAlterCols = [
      ['comuna', `TEXT NOT NULL DEFAULT 'Chile'`],
      ['region', `TEXT NOT NULL DEFAULT ''`],
      ['sector', `TEXT NOT NULL DEFAULT 'Sector Trawün'`],
      ['activo', `INTEGER NOT NULL DEFAULT 1`],
      ['logo_url', `TEXT NOT NULL DEFAULT ''`],
      ['contact_email', `TEXT NOT NULL DEFAULT 'contacto@parcelastrawun.cl'`],
      ['marquee_text', `TEXT NOT NULL DEFAULT 'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Sector Trawün'`],
      ['hero_image_url', `TEXT NOT NULL DEFAULT ''`],
      ['hero_video_url', `TEXT NOT NULL DEFAULT ''`],
      ['conectividad_image_url', `TEXT NOT NULL DEFAULT ''`],
      ['geojson_key', `TEXT NOT NULL DEFAULT 'proyectos/1/plano.geojson'`],
      ['geojson_parcelas_url', `TEXT NOT NULL DEFAULT ''`],
      ['geojson_parcelas_json', `TEXT NOT NULL DEFAULT ''`],
      ['centro_lat', `REAL NOT NULL DEFAULT -33.4489`],
      ['centro_lng', `REAL NOT NULL DEFAULT -70.6693`],
      ['pozo_profundidad_base_m', `REAL NOT NULL DEFAULT 25`],
      ['pozo_factor_gradiente', `REAL NOT NULL DEFAULT 0.75`],
      ['pozo_costo_metro_clp', `INTEGER NOT NULL DEFAULT 120000`],
      ['cierre_costo_metro_clp', `INTEGER NOT NULL DEFAULT 12000`],
      ['puntos_interes_json', `TEXT NOT NULL DEFAULT ''`],
      ['compra_tranquilidad_json', `TEXT NOT NULL DEFAULT ''`],
      ['contenido_web_json', `TEXT NOT NULL DEFAULT ''`],
      ['videos_promocionales_json', `TEXT NOT NULL DEFAULT '[]'`],
      ['theme_colors_json', `TEXT NOT NULL DEFAULT ''`],
    ];
    for (const [colName, colDef] of proyAlterCols) {
      if (!proyCols.has(colName)) {
        await db.prepare(`ALTER TABLE proyectos ADD COLUMN ${colName} ${colDef}`).run();
      }
    }
  } catch {
    // Continuar
  }

  // Asegurar tabla documentos_legales (alineada a schema.sql de 7 tablas)
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS documentos_legales (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          proyecto_id INTEGER NOT NULL DEFAULT 1,
          tipo_doc TEXT NOT NULL,
          titulo TEXT NOT NULL DEFAULT '',
          archivo_url TEXT NOT NULL,
          r2_key TEXT NOT NULL DEFAULT '',
          nombre_archivo TEXT NOT NULL DEFAULT '',
          fecha_emision TEXT DEFAULT '',
          fecha_vencimiento TEXT DEFAULT '',
          vigencia_dias INTEGER,
          subido_por TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL,
          UNIQUE (proyecto_id, tipo_doc),
          FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
        )`
      )
      .run();
  } catch {
    // Continuar
  }

  // Asegurar tabla parcelas (preservando todas las columnas DXF)
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS parcelas (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          proyecto_id INTEGER NOT NULL DEFAULT 1,
          numero_lote TEXT NOT NULL,
          rol_sii TEXT NOT NULL DEFAULT '',
          estado TEXT NOT NULL DEFAULT 'Disponible' CHECK (estado IN ('Disponible', 'Reservado', 'Vendido')),
          precio_clp INTEGER NOT NULL DEFAULT 0,
          precio_uf REAL NOT NULL DEFAULT 0,
          precio_modo_master TEXT NOT NULL DEFAULT 'uf',
          superficie_m2 REAL NOT NULL DEFAULT 5000,
          superficie_util_m2 REAL NOT NULL DEFAULT 5000,
          superficie_servidumbre_m2 REAL NOT NULL DEFAULT 0,
          orientacion TEXT NOT NULL DEFAULT 'Norte',
          topografia TEXT NOT NULL DEFAULT 'Planicie suave',
          cota_min_m INTEGER NOT NULL DEFAULT 140,
          cota_max_m INTEGER NOT NULL DEFAULT 148,
          pendiente_pct REAL NOT NULL DEFAULT 4.5,
          rol_propio INTEGER NOT NULL DEFAULT 1,
          vista_360_url TEXT NOT NULL DEFAULT '',
          fotos_360_json TEXT NOT NULL DEFAULT '[]',
          notas TEXT NOT NULL DEFAULT '',
          fecha_reserva TEXT,
          updated_at TEXT NOT NULL,
          UNIQUE (proyecto_id, numero_lote),
          FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
        )`
      )
      .run();

    const parcInfo = await db.prepare(`PRAGMA table_info(parcelas)`).all();
    const parcCols = new Set((parcInfo.results || []).map((c) => String(c.name || '')));
    if (!parcCols.has('fotos_360_json')) {
      await db.prepare(`ALTER TABLE parcelas ADD COLUMN fotos_360_json TEXT NOT NULL DEFAULT '[]'`).run();
    }
  } catch {
    // Continuar
  }

  // Asegurar tabla de temas (predefinidos y personalizados)
  try {
    await ensureTemasSchema(db);
  } catch {
    // Continuar
  }
}

export async function resolveProyectoRow(db) {
  const row =
    (await db
      .prepare(`SELECT * FROM proyectos WHERE CAST(id AS TEXT) = '1' LIMIT 1`)
      .first()) ||
    (await db.prepare(`SELECT * FROM proyectos ORDER BY rowid ASC LIMIT 1`).first());

  return { row: row || null, matchedCustomDomain: false };
}

export function formatProyectoConfigFromRow(proyectoRow) {
  let parsedPuntosInteres = DEFAULT_PUNTOS_INTERES;
  if (typeof proyectoRow.puntos_interes_json === 'string' && proyectoRow.puntos_interes_json.trim()) {
    try {
      const parsed = JSON.parse(proyectoRow.puntos_interes_json);
      if (Array.isArray(parsed) && parsed.length > 0) {
        parsedPuntosInteres = parsed.map((item, idx) => ({
          id: String(item?.id || `poi_${idx + 1}`),
          nombre: String(item?.nombre || 'Punto de interés'),
          distancia_km: Number.isFinite(Number(item?.distancia_km)) ? Number(item.distancia_km) : 0,
          tiempo_min: Number.isFinite(Number(item?.tiempo_min))
            ? Math.max(0, Math.round(Number(item.tiempo_min)))
            : 0,
          descripcion: String(item?.descripcion || ''),
        }));
      }
    } catch {
      parsedPuntosInteres = DEFAULT_PUNTOS_INTERES;
    }
  }

  let parsedCompraTranquilidad = null;
  if (
    typeof proyectoRow.compra_tranquilidad_json === 'string' &&
    proyectoRow.compra_tranquilidad_json.trim()
  ) {
    try {
      parsedCompraTranquilidad = JSON.parse(proyectoRow.compra_tranquilidad_json);
    } catch {
      parsedCompraTranquilidad = null;
    }
  }

  let parsedContenidoWeb = undefined;
  if (
    typeof proyectoRow.contenido_web_json === 'string' &&
    proyectoRow.contenido_web_json.trim()
  ) {
    try {
      parsedContenidoWeb = JSON.parse(proyectoRow.contenido_web_json);
    } catch {
      parsedContenidoWeb = undefined;
    }
  }

  let parsedVideosPromocionales = [];
  if (
    typeof proyectoRow.videos_promocionales_json === 'string' &&
    proyectoRow.videos_promocionales_json.trim()
  ) {
    try {
      const parsedVids = JSON.parse(proyectoRow.videos_promocionales_json);
      if (Array.isArray(parsedVids)) {
        parsedVideosPromocionales = parsedVids;
      }
    } catch {
      parsedVideosPromocionales = [];
    }
  }

  const resolvedSlug = String(proyectoRow.slug || 'parcelas-trawun').trim() || 'parcelas-trawun';
  const resolvedComuna = String(proyectoRow.comuna ?? 'Chile');
  const resolvedSector = String(proyectoRow.sector ?? 'Sector Trawün');
  const resolvedBrandName = String(proyectoRow.brand_name ?? 'Parcelas Trawün');
  const dynamicDefaultMarquee = DEFAULT_MARQUEE;

  return {
    id: 1,
    slug: resolvedSlug,
    comuna: resolvedComuna,
    region: String(proyectoRow.region ?? ''),
    sector: resolvedSector,
    activo: true,
    brand_name: resolvedBrandName,
    brand_subtitle: String(
      proyectoRow.brand_subtitle ??
        (resolvedSlug === 'trawun'
          ? 'Sector Trawün · Rol Propio'
          : `${[resolvedSector, resolvedComuna].filter(Boolean).join(', ')} · Rol Propio`)
    ),
    brand_color: String(proyectoRow.brand_color ?? '#2D6A4F'),
    ...(() => {
      if (
        typeof proyectoRow.theme_colors_json === 'string' &&
        proyectoRow.theme_colors_json.trim()
      ) {
        try {
          const parsed = JSON.parse(proyectoRow.theme_colors_json);
          const safe = sanitizeThemeColors(parsed);
          if (safe) return { theme_colors: safe };
        } catch {
          // Ignorar JSON inválido
        }
      }
      return {};
    })(),
    ...(() => {
      const cleanLogoUrl = String(proyectoRow.logo_url || '').trim();
      const cleanLogoDataUrl = String(proyectoRow.logo_data_url || '').trim();
      if (cleanLogoUrl) {
        return { logo_url: cleanLogoUrl };
      }
      return {
        logo_url: cleanLogoDataUrl,
        ...(cleanLogoDataUrl ? { logo_data_url: cleanLogoDataUrl } : {}),
      };
    })(),
    whatsapp_number: String(proyectoRow.whatsapp_number ?? '56999999999'),
    contact_email: String(
      proyectoRow.contact_email ??
        (resolvedSlug === 'trawun' ? 'contacto@parcelastrawun.cl' : `contacto@${resolvedSlug}.cl`)
    ),
    project_desc: String(proyectoRow.project_desc ?? ''),
    project_legal: String(proyectoRow.project_legal ?? ''),
    marquee_text:
      typeof proyectoRow.marquee_text === 'string' && proyectoRow.marquee_text.trim()
        ? proyectoRow.marquee_text
        : dynamicDefaultMarquee,
    hero_image_url:
      typeof proyectoRow.hero_image_url === 'string' && proyectoRow.hero_image_url.trim()
        ? proyectoRow.hero_image_url
        : DEFAULT_HERO_IMAGE,
    hero_video_url:
      typeof proyectoRow.hero_video_url === 'string'
        ? proyectoRow.hero_video_url.trim()
        : '',
    conectividad_image_url:
      typeof proyectoRow.conectividad_image_url === 'string' &&
      proyectoRow.conectividad_image_url.trim()
        ? proyectoRow.conectividad_image_url
        : DEFAULT_CONECTIVIDAD_IMAGE,
    centro_lat:
      proyectoRow.centro_lat !== undefined && proyectoRow.centro_lat !== null
        ? Number(proyectoRow.centro_lat)
        : -33.4489,
    centro_lng:
      proyectoRow.centro_lng !== undefined && proyectoRow.centro_lng !== null
        ? Number(proyectoRow.centro_lng)
        : -70.6693,
    cost_escritura: Number(proyectoRow.cost_escritura ?? 690000),
    cost_agua: Number(proyectoRow.cost_agua ?? 3500000),
    cost_fosa: Number(proyectoRow.cost_fosa ?? 1800000),
    cost_cerco: Number(proyectoRow.cost_cerco ?? 3480000),
    pozo_profundidad_base_m:
      proyectoRow.pozo_profundidad_base_m !== undefined &&
      proyectoRow.pozo_profundidad_base_m !== null
        ? Number(proyectoRow.pozo_profundidad_base_m)
        : 25,
    pozo_factor_gradiente:
      proyectoRow.pozo_factor_gradiente !== undefined &&
      proyectoRow.pozo_factor_gradiente !== null
        ? Number(proyectoRow.pozo_factor_gradiente)
        : 0.75,
    pozo_costo_metro_clp:
      proyectoRow.pozo_costo_metro_clp !== undefined &&
      proyectoRow.pozo_costo_metro_clp !== null
        ? Number(proyectoRow.pozo_costo_metro_clp)
        : 120000,
    cierre_costo_metro_clp:
      proyectoRow.cierre_costo_metro_clp !== undefined &&
      proyectoRow.cierre_costo_metro_clp !== null
        ? Number(proyectoRow.cierre_costo_metro_clp)
        : 12000,
    puntos_interes: parsedPuntosInteres,
    compra_tranquilidad: parsedCompraTranquilidad,
    contenido_web: parsedContenidoWeb,
    videos_promocionales: parsedVideosPromocionales,
  };
}
