import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import type {
  AvanceObraRecord,
  CompraTranquilidadConfig,
  ConsultaRecord,
  DocumentoLegalRecord,
  EstadoLote,
  LegalDocSlotId,
  LoteRecord,
  ParcelaFeature,
  ParcelaFeatureCollection,
  ProjectConfig,
  ProjectSummary,
  PuntoInteresRecord,
  TemaConfigPayload,
  TemaRecord,
  ThemeColorsConfig,
  WebContentConfig,
  VentasExpedienteRecord,
  VentasDocumentoRecord,
  PostventaDocTipo,
} from './src/types/parcela.ts';
import {
  normalizeDomainHost,
  slugifyProjectName,
  validateProjectSlug,
} from './src/utils/multiProyecto.ts';

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const LEGACY_GEOJSON_PATH = path.join(PUBLIC_DIR, 'data', 'amuley_parcelas.geojson');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const PROYECTOS_INDEX_PATH = path.join(DATA_DIR, 'proyectos.json');
const PROYECTOS_DIR = path.join(DATA_DIR, 'proyectos');
const USUARIOS_DB_PATH = path.join(DATA_DIR, 'usuarios.json');
const TEMAS_DB_PATH = path.join(DATA_DIR, 'temas.json');

const VALID_ESTADOS: readonly EstadoLote[] = ['Disponible', 'Reservado', 'Vendido'];
const DEFAULT_360_IMAGE = '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg';
const DEFAULT_HERO_IMAGE = '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg';
const DEFAULT_CONECTIVIDAD_IMAGE = '/src/assets/images/parcela_vista_mar_1797440652100.jpg';
const RUNTIME_SIGNING_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface StoredUser {
  email: string;
  nombre: string;
  rol: string;
  password_hash: string;
  created_at: string;
}

interface SessionUser {
  email: string;
  nombre: string;
  rol: string;
  exp: number;
}

const DEFAULT_PUNTOS_INTERES: PuntoInteresRecord[] = [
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

const DEFAULT_COMPRA_TRANQUILIDAD: CompraTranquilidadConfig = {
  pilares: [
    {
      numero: '01.',
      titulo: 'Rol propio individual SII',
      detalle:
        'Cada parcela cuenta con su propio rol de avalúo asignado e inscripción independiente en el Conservador de Bienes Raíces.',
    },
    {
      numero: '02.',
      titulo: 'Estacado topográfico en terreno',
      detalle:
        'Deslindes marcados físicamente con estacas visibles para verificar vértices exactos y polígono real durante tu recorrido.',
    },
    {
      numero: '03.',
      titulo: 'Documentación SAG al día',
      detalle:
        'Subdivisión predial aprobada, plano archivado y carpeta legal disponible para revisión previa de tu abogado o notaría.',
    },
    {
      numero: '04.',
      titulo: 'Atención directa sin comisiones',
      detalle:
        'Trato directo con el equipo del proyecto, sin recargos de corretaje ni intermediarios.',
    },
  ],
  modalidad1: {
    titulo: 'Pago al Contado con descuento',
    subtitulo: 'Modalidad 01 · Escritura rápida',
    descripcion:
      'Accede a un descuento preferencial sobre el valor lista cerrando compra directa. Reserva tu parcela con $500.000 (descontables del precio total) y firma escritura en notaría.',
    tag_izq: 'Reserva: $500.000',
    tag_der: 'Plazo escritura: 15 a 30 días',
  },
  modalidad2: {
    titulo: 'Crédito Directo · Pie + Cuotas',
    subtitulo: 'Modalidad 02 · Financiamiento',
    descripcion:
      'Financiamiento directo con el proyecto sin evaluación bancaria. Pie desde el 40% al firmar promesa y saldo pactado en cuotas fijas en UF de hasta 36 meses.',
    tag_izq: 'Pie mínimo: 40%',
    tag_der: 'Cuotas directas: hasta 36 meses',
  },
};

const DEFAULT_CONFIG: ProjectConfig = {
  id: 1,
  slug: 'parcelas-trawun',
  dominio_personalizado: '',
  comuna: 'Chile',
  region: '',
  sector: 'Sector Trawün',
  activo: true,
  brand_name: 'Parcelas Trawün',
  brand_subtitle: 'Sector Trawün · Rol Propio',
  brand_color: '#2D6A4F',
  whatsapp_number: '56987654321',
  contact_email: 'contacto@parcelastrawun.cl',
  project_desc:
    'Selecciona cualquier parcela en el mapa satelital para ver su precio en tiempo real, topografía, recorrido 360°, trayectoria solar y costos llave en mano.',
  project_legal: 'Rol propio individual, listas para escriturar.',
  marquee_text:
    'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Sector Trawün',
  hero_image_url: DEFAULT_HERO_IMAGE,
  hero_video_url: '',
  conectividad_image_url: DEFAULT_CONECTIVIDAD_IMAGE,
  centro_lat: -34.415,
  centro_lng: -71.9857,
  cost_escritura: 690000,
  cost_agua: 3500000,
  cost_fosa: 1800000,
  cost_cerco: 3480000,
  pozo_profundidad_base_m: 25,
  pozo_factor_gradiente: 0.75,
  pozo_costo_metro_clp: 120000,
  cierre_costo_metro_clp: 12000,
  puntos_interes: DEFAULT_PUNTOS_INTERES,
  compra_tranquilidad: DEFAULT_COMPRA_TRANQUILIDAD,
  videos_promocionales: [],
};

const DEFAULT_LOTES: Record<string, Omit<LoteRecord, 'numero_lote' | 'updated_at'>> = {
  '1': {
    rol_sii: '1234-1',
    estado: 'Disponible',
    precio_clp: 24900000,
    precio_uf: 645,
    superficie_m2: 5000,
    superficie_util_m2: 5000,
    superficie_servidumbre_m2: 0,
    orientacion: 'Norte · Vista al mar',
    topografia: 'Planicie suave',
    cota_min_m: 142,
    cota_max_m: 148,
    pendiente_pct: 4.2,
    rol_propio: true,
    vista_360_url: DEFAULT_360_IMAGE,
    notas: 'Acceso directo por camino interior estabilizado, estacado certificado y factibilidad de empalme.',
  },
  '2': {
    rol_sii: '1234-2',
    estado: 'Reservado',
    precio_clp: 27500000,
    precio_uf: 712,
    superficie_m2: 5050,
    superficie_util_m2: 5050,
    superficie_servidumbre_m2: 0,
    orientacion: 'Norponiente',
    topografia: 'Loma suave con boldos',
    cota_min_m: 146,
    cota_max_m: 155,
    pendiente_pct: 5.8,
    rol_propio: true,
    vista_360_url: DEFAULT_360_IMAGE,
    notas: 'Reserva vigente por 72 horas. Terreno despejado con vista amplia al valle costero.',
  },
  '3': {
    rol_sii: '1234-3',
    estado: 'Vendido',
    precio_clp: 23900000,
    precio_uf: 619,
    superficie_m2: 5120,
    superficie_util_m2: 5120,
    superficie_servidumbre_m2: 0,
    orientacion: 'Poniente',
    topografia: 'Terraza alta semiplana',
    cota_min_m: 138,
    cota_max_m: 143,
    pendiente_pct: 3.4,
    rol_propio: true,
    vista_360_url: DEFAULT_360_IMAGE,
    notas: 'Parcela escriturada e inscrita en el Conservador de Bienes Raíces.',
  },
};

const DEFAULT_AVANCES: AvanceObraRecord[] = [
  {
    id: '1',
    titulo: 'Estacado topográfico de deslindes',
    fecha: 'Diciembre 2026',
    descripcion:
      'Marcación perimetral georreferenciada con estacas visibles en vértices de las primeras etapas.',
    imagen_url: '/src/assets/images/avance_estacado_topografico_1797446044111.jpg',
    orden: 1,
    updated_at: '2026-12-16T00:00:00.000Z',
  },
  {
    id: '2',
    titulo: 'Compactación de servidumbre interior de 10 m',
    fecha: 'Noviembre 2026',
    descripcion:
      'Perfilado, estabilización con maicillo compactado y cunetas de evacuación pluvial en ruta central.',
    imagen_url: '/src/assets/images/avance_camino_servidumbre_1797446043159.jpg',
    orden: 2,
    updated_at: '2026-11-20T00:00:00.000Z',
  },
  {
    id: '3',
    titulo: 'Portón de acceso',
    fecha: 'Octubre 2026',
    descripcion:
      'Instalación de pilares de piedra, portón metálico y madera para acceso controlado de propietarios.',
    imagen_url: '/src/assets/images/avance_porton_acceso_1797446043227.jpg',
    orden: 3,
    updated_at: '2026-10-15T00:00:00.000Z',
  },
];

function getProjectDir(proyectoId: number): string {
  const safeId = Number.isInteger(proyectoId) && proyectoId > 0 ? proyectoId : 1;
  return path.join(PROYECTOS_DIR, String(safeId));
}

function getProjectPaths(proyectoId: number) {
  const safeId = Number.isInteger(proyectoId) && proyectoId > 0 ? proyectoId : 1;
  const dir = getProjectDir(safeId);
  const uploadBase = path.join(PUBLIC_DIR, 'uploads', 'proyectos', String(safeId));
  return {
    dir,
    configPath: path.join(dir, 'config.json'),
    lotesPath: path.join(dir, 'lotes.json'),
    leadsPath: path.join(dir, 'leads.json'),
    avancesPath: path.join(dir, 'avances.json'),
    legalDocsPath: path.join(dir, 'documentos_legales.json'),
    expedientesPath: path.join(dir, 'expedientes.json'),
    ventasDocsPath: path.join(dir, 'ventas_documentos.json'),
    geojsonPath: path.join(dir, 'plano.geojson'),
    uploadsAvancesDir: path.join(uploadBase, 'avances'),
    uploadsLegalDir: path.join(uploadBase, 'legales'),
    uploadsIaDir: path.join(uploadBase, 'ia'),
    uploadsMediaDir: path.join(uploadBase, 'media'),
    uploadsTour360Dir: path.join(uploadBase, 'tour360'),
    uploadsPostventaDir: path.join(uploadBase, 'postventa'),
  };
}

function buildSummaryFromConfig(cfg: ProjectConfig): ProjectSummary {
  return {
    id: Number(cfg.id ?? 1),
    slug: String(cfg.slug || `proyecto-${cfg.id ?? 1}`),
    brand_name: String(cfg.brand_name || 'Parcelas Trawün'),
    brand_subtitle: String(cfg.brand_subtitle || ''),
    brand_color: String(cfg.brand_color || '#2D6A4F'),
    dominio_personalizado: String(cfg.dominio_personalizado || ''),
    comuna: String(cfg.comuna || 'Chile'),
    region: String(cfg.region || ''),
    sector: String(cfg.sector || 'Sector Trawün'),
    activo: cfg.activo !== false,
  };
}

let storageInitialized = false;

function ensureStorage(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PROYECTOS_DIR)) {
    fs.mkdirSync(PROYECTOS_DIR, { recursive: true });
  }
  if (!fs.existsSync(USUARIOS_DB_PATH)) {
    fs.writeFileSync(USUARIOS_DB_PATH, JSON.stringify([], null, 2), 'utf-8');
  }

  if (storageInitialized && fs.existsSync(PROYECTOS_INDEX_PATH)) {
    return;
  }

  const p1Paths = getProjectPaths(1);
  if (!fs.existsSync(p1Paths.dir)) {
    fs.mkdirSync(p1Paths.dir, { recursive: true });
  }

  if (!fs.existsSync(p1Paths.configPath)) {
    const legacyConfigPath = path.join(DATA_DIR, 'config.json');
    let baseCfg: ProjectConfig = { ...DEFAULT_CONFIG };
    if (fs.existsSync(legacyConfigPath)) {
      try {
        baseCfg = {
          ...DEFAULT_CONFIG,
          ...(JSON.parse(fs.readFileSync(legacyConfigPath, 'utf-8')) as Partial<ProjectConfig>),
          id: 1,
        };
        if (!baseCfg.slug) baseCfg.slug = 'parcelas-trawun';
      } catch {
        baseCfg = { ...DEFAULT_CONFIG };
      }
    }
    fs.writeFileSync(p1Paths.configPath, JSON.stringify(baseCfg, null, 2), 'utf-8');
  }

  if (!fs.existsSync(p1Paths.lotesPath)) {
    const legacyLotesPath = path.join(DATA_DIR, 'lotes.json');
    if (fs.existsSync(legacyLotesPath)) {
      fs.copyFileSync(legacyLotesPath, p1Paths.lotesPath);
    } else {
      const now = new Date().toISOString();
      const initial: LoteRecord[] = Object.entries(DEFAULT_LOTES).map(([numero_lote, info]) => ({
        numero_lote,
        ...info,
        updated_at: now,
      }));
      fs.writeFileSync(p1Paths.lotesPath, JSON.stringify(initial, null, 2), 'utf-8');
    }
  }

  if (!fs.existsSync(p1Paths.leadsPath)) {
    const legacyLeads = path.join(DATA_DIR, 'leads.json');
    const legacyConsultas = path.join(DATA_DIR, 'consultas.json');
    if (fs.existsSync(legacyLeads)) {
      fs.copyFileSync(legacyLeads, p1Paths.leadsPath);
    } else if (fs.existsSync(legacyConsultas)) {
      fs.copyFileSync(legacyConsultas, p1Paths.leadsPath);
    } else {
      fs.writeFileSync(p1Paths.leadsPath, JSON.stringify([], null, 2), 'utf-8');
    }
  }

  if (!fs.existsSync(p1Paths.avancesPath)) {
    const legacyAvances = path.join(DATA_DIR, 'avances.json');
    if (fs.existsSync(legacyAvances)) {
      fs.copyFileSync(legacyAvances, p1Paths.avancesPath);
    } else {
      fs.writeFileSync(p1Paths.avancesPath, JSON.stringify(DEFAULT_AVANCES, null, 2), 'utf-8');
    }
  }

  if (!fs.existsSync(p1Paths.legalDocsPath)) {
    const legacyDocs = path.join(DATA_DIR, 'documentos_legales.json');
    if (fs.existsSync(legacyDocs)) {
      fs.copyFileSync(legacyDocs, p1Paths.legalDocsPath);
    } else {
      fs.writeFileSync(p1Paths.legalDocsPath, JSON.stringify([], null, 2), 'utf-8');
    }
  }

  if (!fs.existsSync(p1Paths.geojsonPath)) {
    if (fs.existsSync(LEGACY_GEOJSON_PATH)) {
      fs.copyFileSync(LEGACY_GEOJSON_PATH, p1Paths.geojsonPath);
    } else {
      fs.writeFileSync(
        p1Paths.geojsonPath,
        JSON.stringify({ type: 'FeatureCollection', features: [] }, null, 2),
        'utf-8'
      );
    }
  }

  if (!fs.existsSync(PROYECTOS_INDEX_PATH)) {
    const p1Config = JSON.parse(fs.readFileSync(p1Paths.configPath, 'utf-8')) as ProjectConfig;
    const summaries: ProjectSummary[] = [buildSummaryFromConfig({ ...DEFAULT_CONFIG, ...p1Config, id: 1 })];
    fs.writeFileSync(PROYECTOS_INDEX_PATH, JSON.stringify(summaries, null, 2), 'utf-8');
  }

  storageInitialized = true;
}

function readProyectoSummaries(options?: { onlyActive?: boolean }): ProjectSummary[] {
  ensureStorage();
  try {
    const list = JSON.parse(fs.readFileSync(PROYECTOS_INDEX_PATH, 'utf-8')) as ProjectSummary[];
    const sorted = [...list].sort((a, b) => a.id - b.id);
    if (options?.onlyActive) {
      return sorted.filter((p) => p.activo !== false);
    }
    return sorted;
  } catch {
    return [buildSummaryFromConfig(DEFAULT_CONFIG)];
  }
}

function writeProyectoSummaries(list: ProjectSummary[]): void {
  ensureStorage();
  fs.writeFileSync(PROYECTOS_INDEX_PATH, JSON.stringify(list, null, 2), 'utf-8');
}

function syncProjectSummaryFromConfig(cfg: ProjectConfig): void {
  const list = readProyectoSummaries();
  const nextSummary = buildSummaryFromConfig(cfg);
  const idx = list.findIndex((p) => p.id === nextSummary.id);
  if (idx === -1) {
    list.push(nextSummary);
  } else {
    list[idx] = nextSummary;
  }
  writeProyectoSummaries(list);
}

function extractExpressHost(req: express.Request): string {
  const raw = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  return raw.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
}

function resolveExpressProyecto(
  req: express.Request,
  options?: { includeInactive?: boolean; strictExplicit?: boolean }
): { summary: ProjectSummary; matchedCustomDomain: boolean } | null {
  const summaries = readProyectoSummaries({ onlyActive: !options?.includeInactive });
  const bodyObj = (req.body || {}) as Record<string, unknown>;

  const explicitIdRaw = bodyObj.proyecto_id ?? req.query.proyecto_id;
  if (explicitIdRaw !== undefined && explicitIdRaw !== null && String(explicitIdRaw).trim() !== '') {
    const idNum = Number(explicitIdRaw);
    const match = summaries.find((p) => p.id === idNum);
    if (match) return { summary: match, matchedCustomDomain: false };
    if (options?.strictExplicit) return null;
  }

  const explicitParam = bodyObj.proyecto ?? req.query.proyecto;
  if (explicitParam !== undefined && explicitParam !== null && String(explicitParam).trim() !== '') {
    const rawStr = String(explicitParam).trim().toLowerCase();
    const match = summaries.find(
      (p) => String(p.id) === rawStr || p.slug.toLowerCase() === rawStr
    );
    if (match) return { summary: match, matchedCustomDomain: false };
    if (options?.strictExplicit) return null;
  }

  const reqHost = extractExpressHost(req);
  if (reqHost) {
    const byHost = summaries.find(
      (p) => (p.dominio_personalizado || '').trim().toLowerCase() === reqHost
    );
    if (byHost) return { summary: byHost, matchedCustomDomain: true };
  }

  const fallback = summaries[0] || readProyectoSummaries()[0];
  return fallback ? { summary: fallback, matchedCustomDomain: false } : null;
}

function hashPasswordNode(password: string): string {
  const salt = crypto.randomBytes(16).toString('base64url');
  const derived = crypto.scryptSync(password, salt, 32).toString('base64url');
  return `${salt}:${derived}`;
}

function verifyPasswordNode(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(expectedHex, 'base64url');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signTokenNode(payload: Omit<SessionUser, 'exp'>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12 })
  ).toString('base64url');
  const data = `${header}.${body}`;
  const sig = crypto
    .createHmac('sha256', RUNTIME_SIGNING_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

function verifyTokenNode(token: string | null): SessionUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const data = `${header}.${body}`;
  const expected = crypto
    .createHmac('sha256', RUNTIME_SIGNING_SECRET)
    .update(data)
    .digest();
  const provided = Buffer.from(sig, 'base64url');
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as SessionUser;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getBearerUser(req: express.Request): SessionUser | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return verifyTokenNode(auth.slice(7).trim() || null);
}

function readGeoJson(proyectoId: number): ParcelaFeatureCollection {
  ensureStorage();
  const { geojsonPath } = getProjectPaths(proyectoId);
  if (fs.existsSync(geojsonPath)) {
    try {
      return JSON.parse(fs.readFileSync(geojsonPath, 'utf-8')) as ParcelaFeatureCollection;
    } catch {
      return { type: 'FeatureCollection', features: [] };
    }
  }
  if (proyectoId === 1 && fs.existsSync(LEGACY_GEOJSON_PATH)) {
    return JSON.parse(fs.readFileSync(LEGACY_GEOJSON_PATH, 'utf-8')) as ParcelaFeatureCollection;
  }
  return { type: 'FeatureCollection', features: [] };
}

function writeGeoJson(proyectoId: number, geojson: ParcelaFeatureCollection): void {
  ensureStorage();
  const { dir, geojsonPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(geojsonPath, JSON.stringify(geojson, null, 2), 'utf-8');
  if (proyectoId === 1) {
    const legacyDir = path.dirname(LEGACY_GEOJSON_PATH);
    if (!fs.existsSync(legacyDir)) fs.mkdirSync(legacyDir, { recursive: true });
    fs.writeFileSync(LEGACY_GEOJSON_PATH, JSON.stringify(geojson, null, 2), 'utf-8');
  }
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseSurfaceDecimal(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? round2(raw) : NaN;
  }
  if (typeof raw !== 'string') return NaN;
  let cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return NaN;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(/,/g, '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    cleaned = cleaned.replace(/,/g, '.');
  }

  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? round2(parsed) : NaN;
}

function normalizeEstadoLote(raw: unknown): EstadoLote {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.startsWith('reserv')) return 'Reservado';
  if (s.startsWith('vend')) return 'Vendido';
  return 'Disponible';
}

function normalizeNumeroLote(raw: unknown): string {
  const stripped = String(raw ?? '')
    .replace(/^(?:lote|lotes|parcela|parcelas|hijuela|sitio|unidad|nro\.?|n[°ºo.]?|#)\s*/i, '')
    .trim();
  if (!stripped) return '';
  if (/^0+\d+$/.test(stripped)) {
    return String(parseInt(stripped, 10));
  }
  return stripped.slice(0, 32);
}

function computeGeoJsonCentroid(geojson: ParcelaFeatureCollection): {
  centroLat: number;
  centroLng: number;
} {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visit = (coords: unknown) => {
    if (!Array.isArray(coords) || coords.length === 0) return;
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const lng = coords[0];
      const lat = coords[1];
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
      return;
    }
    for (const item of coords) {
      visit(item);
    }
  };

  for (const feat of geojson.features || []) {
    if (feat.geometry?.coordinates) {
      visit(feat.geometry.coordinates);
    }
  }

  if (
    !Number.isFinite(minLng) ||
    !Number.isFinite(maxLng) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat)
  ) {
    return { centroLat: -34.415, centroLng: -71.9857 };
  }

  return {
    centroLat: Math.round(((minLat + maxLat) / 2) * 1e6) / 1e6,
    centroLng: Math.round(((minLng + maxLng) / 2) * 1e6) / 1e6,
  };
}

function normalizeLote(
  raw: Partial<LoteRecord> & { numero_lote: string },
  proyectoId: number
): {
  lote: LoteRecord;
  changed: boolean;
} {
  const num = normalizeNumeroLote(raw.numero_lote) || String(raw.numero_lote ?? '').trim();
  const fallback = proyectoId === 1 ? DEFAULT_LOTES[num] : undefined;
  let changed = num !== raw.numero_lote;

  const ensureField = <K extends keyof LoteRecord>(
    key: K,
    defaultVal: LoteRecord[K]
  ): LoteRecord[K] => {
    if (raw[key] === undefined || raw[key] === null || raw[key] === '') {
      changed = true;
      return defaultVal;
    }
    return raw[key] as LoteRecord[K];
  };

  const totalSuperficie = round2(
    Number(ensureField('superficie_m2', fallback?.superficie_m2 ?? 5000))
  );
  const servidumbreSuperficie = Math.max(
    0,
    round2(Number(ensureField('superficie_servidumbre_m2', fallback?.superficie_servidumbre_m2 ?? 0)))
  );
  const utilSuperficie = Math.max(
    0,
    round2(
      Number(
        ensureField(
          'superficie_util_m2',
          Math.max(0, round2(totalSuperficie - servidumbreSuperficie))
        )
      )
    )
  );

  const lote: LoteRecord = {
    numero_lote: num,
    rol_sii: ensureField('rol_sii', fallback?.rol_sii ?? `1234-${num}`),
    estado: normalizeEstadoLote(ensureField('estado', fallback?.estado ?? 'Disponible')),
    precio_clp: ensureField('precio_clp', fallback?.precio_clp ?? 25900000),
    precio_uf: ensureField('precio_uf', fallback?.precio_uf ?? 670),
    superficie_m2: totalSuperficie,
    superficie_util_m2: utilSuperficie,
    superficie_servidumbre_m2: servidumbreSuperficie,
    orientacion: ensureField('orientacion', fallback?.orientacion ?? 'Norte'),
    topografia: ensureField('topografia', fallback?.topografia ?? 'Planicie suave'),
    cota_min_m: ensureField('cota_min_m', fallback?.cota_min_m ?? 140),
    cota_max_m: ensureField('cota_max_m', fallback?.cota_max_m ?? 147),
    pendiente_pct: ensureField('pendiente_pct', fallback?.pendiente_pct ?? 4.5),
    rol_propio:
      typeof raw.rol_propio === 'boolean' ? raw.rol_propio : fallback?.rol_propio ?? true,
    vista_360_url: ensureField(
      'vista_360_url',
      fallback?.vista_360_url ?? (proyectoId === 1 ? DEFAULT_360_IMAGE : '')
    ),
    precio_modo_master: ensureField('precio_modo_master', 'uf'),
    fecha_reserva:
      (raw.estado ?? fallback?.estado) === 'Reservado'
        ? (raw.fecha_reserva as string) ||
          fallback?.fecha_reserva ||
          (raw.updated_at as string) ||
          new Date().toISOString()
        : null,
    notas: ensureField(
      'notas',
      fallback?.notas ?? 'Parcela sincronizada desde polígono GeoJSON.'
    ),
    updated_at: ensureField('updated_at', new Date().toISOString()),
  };

  return { lote, changed };
}

function readLotes(proyectoId: number): LoteRecord[] {
  ensureStorage();
  const { dir, lotesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(lotesPath)) {
    fs.writeFileSync(lotesPath, JSON.stringify([], null, 2), 'utf-8');
  }
  const parsed = JSON.parse(fs.readFileSync(lotesPath, 'utf-8')) as Array<
    Partial<LoteRecord> & { numero_lote: string }
  >;
  let modified = false;

  const lotes: LoteRecord[] = parsed.map((item) => {
    const { lote, changed } = normalizeLote(item, proyectoId);
    if (changed) modified = true;
    return lote;
  });

  const geo = readGeoJson(proyectoId);
  const now = new Date().toISOString();

  for (const feature of geo.features) {
    const num = String(feature.properties?.numero_lote ?? '').trim();
    if (!num) continue;
    if (!lotes.some((l) => l.numero_lote === num)) {
      const { lote } = normalizeLote({ numero_lote: num, updated_at: now }, proyectoId);
      lotes.push(lote);
      modified = true;
    }
  }

  if (modified) {
    writeLotes(proyectoId, lotes);
  }

  return lotes.sort((a, b) =>
    a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
  );
}

function writeLotes(proyectoId: number, lotes: LoteRecord[]): void {
  ensureStorage();
  const { dir, lotesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(lotesPath, JSON.stringify(lotes, null, 2), 'utf-8');
}

function readConfig(proyectoId: number): ProjectConfig {
  ensureStorage();
  const { configPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(configPath)) {
    return { ...DEFAULT_CONFIG, id: proyectoId };
  }
  const loaded = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as Partial<ProjectConfig>;
  return {
    ...DEFAULT_CONFIG,
    ...loaded,
    id: Number(loaded.id ?? proyectoId),
  };
}

function writeConfig(proyectoId: number, config: ProjectConfig): void {
  ensureStorage();
  const { dir, configPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const toSave: ProjectConfig = { ...config, id: proyectoId };
  fs.writeFileSync(configPath, JSON.stringify(toSave, null, 2), 'utf-8');
  syncProjectSummaryFromConfig(toSave);
}

function readLeads(proyectoId: number): ConsultaRecord[] {
  ensureStorage();
  const { leadsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(leadsPath)) return [];
  return JSON.parse(fs.readFileSync(leadsPath, 'utf-8')) as ConsultaRecord[];
}

function writeLeads(proyectoId: number, leads: ConsultaRecord[]): void {
  ensureStorage();
  const { dir, leadsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(leadsPath, JSON.stringify(leads, null, 2), 'utf-8');
}

function readUsers(): StoredUser[] {
  ensureStorage();
  return JSON.parse(fs.readFileSync(USUARIOS_DB_PATH, 'utf-8')) as StoredUser[];
}

function writeUsers(users: StoredUser[]): void {
  ensureStorage();
  fs.writeFileSync(USUARIOS_DB_PATH, JSON.stringify(users, null, 2), 'utf-8');
}

function readAvances(proyectoId: number): AvanceObraRecord[] {
  ensureStorage();
  const { avancesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(avancesPath)) return [];
  const list = JSON.parse(fs.readFileSync(avancesPath, 'utf-8')) as AvanceObraRecord[];
  return list.sort((a, b) => a.orden - b.orden);
}

function writeAvances(proyectoId: number, avances: AvanceObraRecord[]): void {
  ensureStorage();
  const { dir, avancesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(avancesPath, JSON.stringify(avances, null, 2), 'utf-8');
}

function readLegalDocs(proyectoId: number): DocumentoLegalRecord[] {
  ensureStorage();
  const { legalDocsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(legalDocsPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(legalDocsPath, 'utf-8')) as DocumentoLegalRecord[];
  } catch {
    return [];
  }
}

function writeLegalDocs(proyectoId: number, docs: DocumentoLegalRecord[]): void {
  ensureStorage();
  const { dir, legalDocsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(legalDocsPath, JSON.stringify(docs, null, 2), 'utf-8');
}

function readExpedientes(proyectoId: number): VentasExpedienteRecord[] {
  ensureStorage();
  const { expedientesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(expedientesPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(expedientesPath, 'utf-8')) as VentasExpedienteRecord[];
  } catch {
    return [];
  }
}

function writeExpedientes(proyectoId: number, records: VentasExpedienteRecord[]): void {
  ensureStorage();
  const { dir, expedientesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(expedientesPath, JSON.stringify(records, null, 2), 'utf-8');
}

function readVentasDocs(proyectoId: number): VentasDocumentoRecord[] {
  ensureStorage();
  const { ventasDocsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(ventasDocsPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(ventasDocsPath, 'utf-8')) as VentasDocumentoRecord[];
  } catch {
    return [];
  }
}

function writeVentasDocs(proyectoId: number, records: VentasDocumentoRecord[]): void {
  ensureStorage();
  const { dir, ventasDocsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(ventasDocsPath, JSON.stringify(records, null, 2), 'utf-8');
}

const DEFAULT_THEME_COLORS_MAP: Required<ThemeColorsConfig> = {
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

const SEED_TEMAS: TemaRecord[] = [
  {
    id: 1,
    nombre: 'Clásico Bosque',
    es_personalizado: 0,
    config: { colors: { ...DEFAULT_THEME_COLORS_MAP }, hero_image_url: '', marquee_text: '' },
  },
  {
    id: 2,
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
    id: 3,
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
    id: 4,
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

const THEME_COLOR_KEYS: Array<keyof ThemeColorsConfig> = [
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

function sanitizeHexNode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(trimmed)) return null;
  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return trimmed.toUpperCase();
}

function sanitizeThemeColorsNode(
  raw: unknown,
  requireAtLeastOne = false
): Required<ThemeColorsConfig> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return requireAtLeastOne ? null : { ...DEFAULT_THEME_COLORS_MAP };
  }
  const obj = raw as Record<string, unknown>;
  const out: Partial<Record<keyof ThemeColorsConfig, string>> = {};
  let count = 0;
  for (const key of THEME_COLOR_KEYS) {
    if (key in obj) {
      const hex = sanitizeHexNode(obj[key]);
      if (!hex) return null;
      out[key] = hex;
      count += 1;
    }
  }
  if (requireAtLeastOne && count === 0) return null;
  return { ...DEFAULT_THEME_COLORS_MAP, ...out };
}

function sanitizeThemeUrlNode(raw: unknown): string | null {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 500) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function sanitizeThemeConfigNode(raw: unknown): TemaConfigPayload | null {
  let obj: unknown = raw;
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const rec = obj as Record<string, unknown>;
  const rawColors =
    rec.colors && typeof rec.colors === 'object' && !Array.isArray(rec.colors) ? rec.colors : rec;
  const colors = sanitizeThemeColorsNode(rawColors, true);
  if (!colors) return null;
  const heroUrl = sanitizeThemeUrlNode(rec.hero_image_url ?? '');
  if (heroUrl === null) return null;
  const marqueeText =
    typeof rec.marquee_text === 'string' ? rec.marquee_text.trim().slice(0, 240) : '';
  return { colors, hero_image_url: heroUrl, marquee_text: marqueeText };
}

function readTemas(): TemaRecord[] {
  ensureStorage();
  if (!fs.existsSync(TEMAS_DB_PATH)) {
    const now = new Date().toISOString();
    const seeded = SEED_TEMAS.map((t) => ({ ...t, created_at: now, updated_at: now }));
    fs.writeFileSync(TEMAS_DB_PATH, JSON.stringify(seeded, null, 2), 'utf-8');
    return seeded;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(TEMAS_DB_PATH, 'utf-8')) as TemaRecord[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const now = new Date().toISOString();
      const seeded = SEED_TEMAS.map((t) => ({ ...t, created_at: now, updated_at: now }));
      fs.writeFileSync(TEMAS_DB_PATH, JSON.stringify(seeded, null, 2), 'utf-8');
      return seeded;
    }
    return [...parsed].sort((a, b) => a.es_personalizado - b.es_personalizado || a.id - b.id);
  } catch {
    const now = new Date().toISOString();
    return SEED_TEMAS.map((t) => ({ ...t, created_at: now, updated_at: now }));
  }
}

function writeTemas(temas: TemaRecord[]): void {
  ensureStorage();
  fs.writeFileSync(TEMAS_DB_PATH, JSON.stringify(temas, null, 2), 'utf-8');
}

async function startServer() {
  ensureStorage();
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Gestión de temas visuales (/api/admin/temas)
  app.get('/api/admin/temas', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión no autorizada.' });
      return;
    }
    res.json({ ok: true, temas: readTemas() });
  });

  app.post('/api/admin/temas', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión no autorizada.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const rawNombre = typeof body.nombre === 'string' ? body.nombre.trim().replace(/\s+/g, ' ') : '';
    if (rawNombre.length < 2 || rawNombre.length > 60) {
      res.status(400).json({ error: 'El nombre del tema debe tener entre 2 y 60 caracteres.' });
      return;
    }
    const config = sanitizeThemeConfigNode(body.config ?? body.config_json);
    if (!config) {
      res
        .status(400)
        .json({ error: 'La configuración de colores o imagen del tema no es válida.' });
      return;
    }
    const temas = readTemas();
    if (temas.some((t) => t.nombre.toLowerCase() === rawNombre.toLowerCase())) {
      res.status(409).json({ error: `Ya existe un tema llamado "${rawNombre}".` });
      return;
    }
    const now = new Date().toISOString();
    const nextId = temas.reduce((max, t) => Math.max(max, t.id), 0) + 1;
    const created: TemaRecord = {
      id: nextId,
      nombre: rawNombre,
      es_personalizado: 1,
      config,
      created_at: now,
      updated_at: now,
    };
    writeTemas([...temas, created]);
    res.status(201).json({ ok: true, tema: created });
  });

  app.put('/api/admin/temas', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión no autorizada.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Identificador de tema inválido.' });
      return;
    }
    const temas = readTemas();
    const idx = temas.findIndex((t) => t.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Tema no encontrado.' });
      return;
    }
    if (temas[idx].es_personalizado !== 1) {
      res.status(403).json({ error: 'Los temas predefinidos del sistema no pueden modificarse.' });
      return;
    }
    const nextNombre =
      body.nombre !== undefined
        ? String(body.nombre || '').trim().replace(/\s+/g, ' ')
        : temas[idx].nombre;
    if (nextNombre.length < 2 || nextNombre.length > 60) {
      res.status(400).json({ error: 'El nombre del tema debe tener entre 2 y 60 caracteres.' });
      return;
    }
    if (temas.some((t) => t.id !== id && t.nombre.toLowerCase() === nextNombre.toLowerCase())) {
      res.status(409).json({ error: 'Ya existe otro tema con ese nombre.' });
      return;
    }
    let nextConfig = temas[idx].config;
    if (body.config !== undefined || body.config_json !== undefined) {
      const sanitized = sanitizeThemeConfigNode(body.config ?? body.config_json);
      if (!sanitized) {
        res
          .status(400)
          .json({ error: 'La configuración de colores o imagen del tema no es válida.' });
        return;
      }
      nextConfig = sanitized;
    }
    const updated: TemaRecord = {
      ...temas[idx],
      nombre: nextNombre,
      config: nextConfig,
      updated_at: new Date().toISOString(),
    };
    temas[idx] = updated;
    writeTemas(temas);
    res.json({ ok: true, tema: updated });
  });

  app.delete('/api/admin/temas', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión no autorizada.' });
      return;
    }
    const rawId = req.query.id ?? (req.body as Record<string, unknown> | undefined)?.id;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Identificador de tema inválido.' });
      return;
    }
    const temas = readTemas();
    const existing = temas.find((t) => t.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Tema no encontrado.' });
      return;
    }
    if (existing.es_personalizado !== 1) {
      res
        .status(403)
        .json({ error: 'No se pueden eliminar los temas predefinidos del sistema.' });
      return;
    }
    writeTemas(temas.filter((t) => t.id !== id));
    res.json({ ok: true, deleted_id: id });
  });

  // Endpoint principal compatible con Cloudflare Pages Functions (/api/proyecto)
  app.get('/api/proyecto', (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const authUser = getBearerUser(req);
      const resolved = resolveExpressProyecto(req, { includeInactive: Boolean(authUser) });
      if (!resolved) {
        res.status(404).json({ error: 'Proyecto no encontrado.' });
        return;
      }

      const proyectoId = resolved.summary.id;
      const reqHost = extractExpressHost(req);
      let lotes = readLotes(proyectoId);
      if (req.query.auto_release === '1') {
        const cutoffMs = Date.now() - 72 * 60 * 60 * 1000;
        const nowIso = new Date().toISOString();
        let changed = false;
        lotes = lotes.map((l) => {
          if (l.estado === 'Reservado') {
            const ts = Date.parse(l.fecha_reserva || l.updated_at);
            if (Number.isFinite(ts) && ts < cutoffMs) {
              changed = true;
              return {
                ...l,
                estado: 'Disponible' as EstadoLote,
                fecha_reserva: null,
                updated_at: nowIso,
              };
            }
          }
          return l;
        });
        if (changed) writeLotes(proyectoId, lotes);
      }

      const activeProyectos = readProyectoSummaries({ onlyActive: true });
      const domainProyectos = resolved.matchedCustomDomain
        ? activeProyectos.filter(
            (p) => (p.dominio_personalizado || '').trim().toLowerCase() === reqHost
          )
        : activeProyectos;

      res.json({
        config: readConfig(proyectoId),
        proyecto_id: proyectoId,
        proyectos: domainProyectos,
        lotes,
        avances: readAvances(proyectoId),
        documentos_legales: readLegalDocs(proyectoId),
        geojson: readGeoJson(proyectoId),
        source: 'local-express',
      });
    } catch (error) {
      console.error('Error reading /api/proyecto:', error);
      res.status(500).json({ error: 'No se pudo cargar el proyecto.' });
    }
  });

  // Endpoints de Leads (/api/leads)
  app.get('/api/leads', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Acceso autorizado requerido para consultar leads.' });
      return;
    }
    const resolved = resolveExpressProyecto(req, { includeInactive: true, strictExplicit: true });
    if (!resolved) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    res.json({ proyecto_id: resolved.summary.id, leads: readLeads(resolved.summary.id) });
  });

  app.post('/api/leads', (req, res) => {
    try {
      const resolved = resolveExpressProyecto(req, { includeInactive: true, strictExplicit: true });
      if (!resolved) {
        res.status(404).json({ error: 'Parcelación / proyecto no encontrado.' });
        return;
      }
      const proyectoId = resolved.summary.id;

      const body = req.body as Partial<ConsultaRecord> & { origen?: string };
      const nombre = String(body.nombre || '').trim();
      const email = String(body.email || '').trim();
      const telefono = String(body.telefono || '').trim();
      const numero_lote = String(body.numero_lote || 'General').trim() || 'General';
      const mensaje = String(body.mensaje || '').trim();
      const accion_origen =
        String(body.accion_origen || body.origen || 'WEB').trim().toUpperCase().slice(0, 40) ||
        'WEB';
      const vendedor_referido_email = String(body.vendedor_referido_email || '')
        .trim()
        .toLowerCase()
        .slice(0, 140);

      if (!nombre || nombre.length < 2) {
        res.status(400).json({ error: 'Por favor ingresa tu nombre completo.' });
        return;
      }
      if (!telefono || telefono.length < 7) {
        res.status(400).json({ error: 'Ingresa un número de teléfono o WhatsApp válido.' });
        return;
      }
      const noEmailActions = new Set(['WHATSAPP', 'COTIZACION_PDF', 'KIT_TECNICO']);
      if (!noEmailActions.has(accion_origen)) {
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
          return;
        }
      } else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
        return;
      }

      const lead: ConsultaRecord = {
        id: `lead_${Date.now()}`,
        nombre: nombre.slice(0, 120),
        email: email.slice(0, 140),
        telefono: telefono.slice(0, 40),
        numero_lote: numero_lote.slice(0, 20),
        mensaje: mensaje.slice(0, 600),
        accion_origen,
        vendedor_referido_email,
        created_at: new Date().toISOString(),
      };

      const leads = readLeads(proyectoId);
      leads.unshift(lead);
      writeLeads(proyectoId, leads.slice(0, 200));

      res.status(201).json({ ok: true, proyecto_id: proyectoId, lead });
    } catch (error) {
      console.error('Error saving lead:', error);
      res.status(500).json({ error: 'Error al registrar tu solicitud.' });
    }
  });

  app.get('/api/indicadores', async (_req, res) => {
    const DEFAULT_UF = 39850;
    const DEFAULT_DOLAR = 965;
    const headers = {
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0 (compatible; ParcelasTrawun/1.0)',
    };
    const isFresh = (fechaRaw?: string) => {
      if (!fechaRaw) return false;
      const ts = Date.parse(fechaRaw);
      if (!Number.isFinite(ts)) return false;
      const ageDays = (Date.now() - ts) / 86_400_000;
      return ageDays <= 4 && ageDays >= -2;
    };

    let uf: { valor: number; fecha: string; stale?: boolean } | null = null;
    let dolar: { valor: number; fecha: string; stale?: boolean } | null = null;
    const sources: string[] = [];

    try {
      const response = await fetch('https://mindicador.cl/api', { headers, cache: 'no-store' });
      if (response.ok) {
        const data = (await response.json()) as {
          uf?: { valor?: number; fecha?: string };
          dolar?: { valor?: number; fecha?: string };
        };
        const ufVal = Number(data?.uf?.valor);
        const ufFecha = data?.uf?.fecha ? String(data.uf.fecha) : '';
        if (Number.isFinite(ufVal) && ufVal > 100) {
          uf = { valor: ufVal, fecha: ufFecha || new Date().toISOString(), stale: !isFresh(ufFecha) };
          if (!uf.stale) sources.push('mindicador.cl');
        }
        const dolVal = Number(data?.dolar?.valor);
        const dolFecha = data?.dolar?.fecha ? String(data.dolar.fecha) : '';
        if (Number.isFinite(dolVal) && dolVal > 100) {
          dolar = {
            valor: dolVal,
            fecha: dolFecha || new Date().toISOString(),
            stale: !isFresh(dolFecha),
          };
          if (!dolar.stale && !sources.includes('mindicador.cl')) sources.push('mindicador.cl');
        }
      }
    } catch {
      // Continuar con respaldos
    }

    if (!uf || uf.stale || !dolar || dolar.stale) {
      try {
        const bRes = await fetch('https://api.boostr.cl/economy/indicators.json', {
          headers,
          cache: 'no-store',
        });
        if (bRes.ok) {
          const json = (await bRes.json()) as {
            data?: {
              uf?: { value?: number; valor?: number; date?: string; fecha?: string };
              dolar?: { value?: number; valor?: number; date?: string; fecha?: string };
            };
          };
          const root = json?.data ?? (json as Record<string, any>);
          const bUfVal = Number(root?.uf?.value ?? root?.uf?.valor);
          const bUfFecha = String(root?.uf?.date ?? root?.uf?.fecha ?? new Date().toISOString());
          if ((!uf || uf.stale) && Number.isFinite(bUfVal) && bUfVal > 100) {
            uf = { valor: bUfVal, fecha: bUfFecha };
            sources.push('boostr.cl');
          }
          const bDolVal = Number(root?.dolar?.value ?? root?.dolar?.valor);
          const bDolFecha = String(
            root?.dolar?.date ?? root?.dolar?.fecha ?? new Date().toISOString()
          );
          if ((!dolar || dolar.stale) && Number.isFinite(bDolVal) && bDolVal > 100) {
            dolar = { valor: bDolVal, fecha: bDolFecha };
            if (!sources.includes('boostr.cl')) sources.push('boostr.cl');
          }
        }
      } catch {
        // Continuar
      }
    }

    if (!dolar || dolar.stale) {
      try {
        const erRes = await fetch('https://open.er-api.com/v6/latest/USD', {
          headers,
          cache: 'no-store',
        });
        if (erRes.ok) {
          const erData = (await erRes.json()) as {
            rates?: { CLP?: number };
            time_last_update_utc?: string;
          };
          const clp = Number(erData?.rates?.CLP);
          if (Number.isFinite(clp) && clp > 100) {
            dolar = {
              valor: Math.round(clp * 100) / 100,
              fecha: erData.time_last_update_utc
                ? new Date(erData.time_last_update_utc).toISOString()
                : new Date().toISOString(),
            };
            sources.push('open.er-api.com');
          }
        }
      } catch {
        // Continuar
      }
    }

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      ok: true,
      uf: uf ? { valor: uf.valor, fecha: uf.fecha } : { valor: DEFAULT_UF, fecha: new Date().toISOString() },
      dolar: dolar
        ? { valor: dolar.valor, fecha: dolar.fecha }
        : { valor: DEFAULT_DOLAR, fecha: new Date().toISOString() },
      cached: false,
      fallback: !uf || !dolar,
      fuente: sources.length > 0 ? sources.join(' + ') : 'respaldo-local',
    });
  });

  // Autenticación equipo (/api/admin/me)
  app.get('/api/admin/me', (req, res) => {
    const user = getBearerUser(req);
    const users = readUsers();
    const hasEnvPasscode = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim()
    );
    const needsSetup = users.length === 0 && !hasEnvPasscode;

    const publicUsers = user
      ? (() => {
          const list = users.map((u) => ({ email: u.email, nombre: u.nombre, rol: u.rol }));
          if (!list.some((u) => u.email.toLowerCase() === user.email.toLowerCase())) {
            list.unshift({ email: user.email, nombre: user.nombre, rol: user.rol });
          }
          return list;
        })()
      : [];

    res.json({
      authenticated: Boolean(user),
      needsSetup,
      user: user ? { email: user.email, nombre: user.nombre, rol: user.rol } : null,
      users: publicUsers,
    });
  });

  app.post('/api/admin/me', (req, res) => {
    const body = req.body as {
      action?: string;
      email?: string;
      nombre?: string;
      password?: string;
      rol?: string;
    };
    const action = String(body.action || 'login');

    if (action === 'logout') {
      res.json({ authenticated: false, user: null });
      return;
    }

    const users = readUsers();

    if (action === 'create_user') {
      const activeUser = getBearerUser(req);
      if (!activeUser) {
        res.status(401).json({ error: 'Sesión administrativa requerida.' });
        return;
      }
      const email = String(body.email || '').trim().toLowerCase();
      const nombre = String(body.nombre || '').trim();
      const password = String(body.password || '');
      const rol = body.rol === 'admin' ? 'admin' : 'vendedor';

      if (!nombre || nombre.length < 2) {
        res.status(400).json({ error: 'Ingresa el nombre del vendedor.' });
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
        return;
      }
      if (users.some((u) => u.email.toLowerCase() === email)) {
        res.status(409).json({ error: 'Ya existe un usuario con ese correo.' });
        return;
      }

      const newUser: StoredUser = {
        email: email.slice(0, 140),
        nombre: nombre.slice(0, 100),
        rol,
        password_hash: hashPasswordNode(password),
        created_at: new Date().toISOString(),
      };
      users.push(newUser);
      writeUsers(users);

      res.status(201).json({
        ok: true,
        users: users.map((u) => ({ email: u.email, nombre: u.nombre, rol: u.rol })),
      });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE ? process.env.ADMIN_PASSCODE.trim() : '';

    if (action === 'setup') {
      if (users.length > 0 || envPasscode) {
        res.status(403).json({ error: 'La cuenta administrativa ya fue configurada.' });
        return;
      }
      const email = String(body.email || '').trim().toLowerCase();
      const nombre = String(body.nombre || 'Administrador').trim();
      const password = String(body.password || '');

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Ingresa un correo válido para el administrador.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
        return;
      }

      const newUser: StoredUser = {
        email: email.slice(0, 140),
        nombre: nombre.slice(0, 100),
        rol: 'admin',
        password_hash: hashPasswordNode(password),
        created_at: new Date().toISOString(),
      };
      users.push(newUser);
      writeUsers(users);

      const userPayload = { email: newUser.email, nombre: newUser.nombre, rol: newUser.rol };
      const token = signTokenNode(userPayload);
      res.status(201).json({ authenticated: true, token, user: userPayload });
      return;
    }

    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!password) {
      res.status(400).json({ error: 'Ingresa tus credenciales.' });
      return;
    }

    if (envPasscode && password.length === envPasscode.length) {
      const match = crypto.timingSafeEqual(
        Buffer.from(password, 'utf-8'),
        Buffer.from(envPasscode, 'utf-8')
      );
      if (match) {
        const userPayload = {
          email: email || 'contacto@parcelastrawun.cl',
          nombre: 'Equipo Trawün',
          rol: 'admin',
        };
        res.json({ authenticated: true, token: signTokenNode(userPayload), user: userPayload });
        return;
      }
    }

    const found = users.find((u) => u.email.toLowerCase() === email);
    if (!found || !verifyPasswordNode(password, found.password_hash)) {
      res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
      return;
    }

    const userPayload = { email: found.email, nombre: found.nombre, rol: found.rol };
    res.json({ authenticated: true, token: signTokenNode(userPayload), user: userPayload });
  });

  // Actualización administrativa unificada (/api/admin/actualizar)
  app.post('/api/admin/actualizar', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }

    const resolved = resolveExpressProyecto(req, { includeInactive: true, strictExplicit: true });
    if (!resolved) {
      res.status(404).json({ error: 'Parcelación / proyecto no encontrado.' });
      return;
    }
    const proyectoId = resolved.summary.id;
    const projectPaths = getProjectPaths(proyectoId);

    try {
      const body = req.body as Record<string, unknown>;
      const tipo = String(body.tipo || 'lote');

      if (tipo === 'lote') {
        const numeroLote = String(body.numero_lote || '').trim();
        const lotes = readLotes(proyectoId);
        const idx = lotes.findIndex((l) => l.numero_lote === numeroLote);
        if (idx === -1) {
          res.status(404).json({ error: `Parcela #${numeroLote} no encontrada.` });
          return;
        }

        const current = lotes[idx];
        const nextEstado =
          body.estado !== undefined ? (String(body.estado) as EstadoLote) : current.estado;
        if (!VALID_ESTADOS.includes(nextEstado)) {
          res.status(400).json({ error: 'Estado inválido.' });
          return;
        }

        const nextPrecioModoMaster =
          body.precio_modo_master === 'clp' || body.precio_modo_master === 'uf'
            ? body.precio_modo_master
            : current.precio_modo_master || 'uf';

        const nextPrecioClp =
          body.precio_clp !== undefined ? Number(body.precio_clp) : current.precio_clp;
        const nextPrecioUf =
          body.precio_uf !== undefined ? Number(body.precio_uf) : current.precio_uf;
        const nextSuperficie =
          body.superficie_m2 !== undefined
            ? parseSurfaceDecimal(body.superficie_m2)
            : parseSurfaceDecimal(current.superficie_m2);
        const nextServidumbre =
          body.superficie_servidumbre_m2 !== undefined
            ? parseSurfaceDecimal(body.superficie_servidumbre_m2)
            : parseSurfaceDecimal(current.superficie_servidumbre_m2 ?? 0);
        const nextUtil =
          body.superficie_util_m2 !== undefined
            ? parseSurfaceDecimal(body.superficie_util_m2)
            : Math.max(0, round2(nextSuperficie - nextServidumbre));
        const nextCotaMin =
          body.cota_min_m !== undefined ? Number(body.cota_min_m) : current.cota_min_m;
        const nextCotaMax =
          body.cota_max_m !== undefined ? Number(body.cota_max_m) : current.cota_max_m;
        const nextPendiente =
          body.pendiente_pct !== undefined ? Number(body.pendiente_pct) : current.pendiente_pct;

        if (
          !Number.isFinite(nextPrecioClp) ||
          nextPrecioClp < 0 ||
          !Number.isFinite(nextPrecioUf) ||
          nextPrecioUf < 0 ||
          !Number.isFinite(nextSuperficie) ||
          nextSuperficie <= 0 ||
          !Number.isFinite(nextServidumbre) ||
          nextServidumbre < 0 ||
          !Number.isFinite(nextUtil) ||
          nextUtil < 0
        ) {
          res.status(400).json({ error: 'Valores numéricos inválidos.' });
          return;
        }

        const nowIso = new Date().toISOString();
        let nextFechaReserva: string | null = null;
        if (nextEstado === 'Reservado') {
          if (typeof body.fecha_reserva === 'string' && body.fecha_reserva.trim()) {
            nextFechaReserva = body.fecha_reserva.trim();
          } else if (current.estado !== 'Reservado') {
            nextFechaReserva = nowIso;
          } else {
            nextFechaReserva = current.fecha_reserva || nowIso;
          }
        }

        const updated: LoteRecord = {
          ...current,
          rol_sii:
            typeof body.rol_sii === 'string' && body.rol_sii.trim()
              ? body.rol_sii.trim().slice(0, 40)
              : current.rol_sii,
          estado: nextEstado,
          precio_clp: Math.round(nextPrecioClp),
          precio_uf: Math.round(nextPrecioUf * 100) / 100,
          precio_modo_master: nextPrecioModoMaster,
          superficie_m2: round2(nextSuperficie),
          superficie_servidumbre_m2: Math.max(0, round2(nextServidumbre)),
          superficie_util_m2: Math.max(0, round2(nextUtil)),
          cota_min_m: Math.round(nextCotaMin),
          cota_max_m: Math.round(nextCotaMax),
          pendiente_pct: Math.round(nextPendiente * 10) / 10,
          orientacion:
            typeof body.orientacion === 'string' && body.orientacion.trim()
              ? body.orientacion.trim().slice(0, 120)
              : current.orientacion,
          topografia:
            typeof body.topografia === 'string' && body.topografia.trim()
              ? body.topografia.trim().slice(0, 120)
              : current.topografia,
          vista_360_url:
            typeof body.vista_360_url === 'string' && body.vista_360_url.trim()
              ? body.vista_360_url.trim().slice(0, 300)
              : current.vista_360_url,
          fotos_360: Array.isArray(body.fotos_360)
            ? body.fotos_360
                .slice(0, 20)
                .filter(
                  (item: Record<string, unknown>) =>
                    item && typeof item.url_360 === 'string' && String(item.url_360).trim()
                )
                .map((item: Record<string, unknown>, idx: number) => ({
                  id: String(item.id || `p360_${Date.now()}_${idx + 1}`).slice(0, 64),
                  titulo: String(item.titulo || `Vista 360° #${idx + 1}`).trim().slice(0, 120),
                  url_360: String(item.url_360).trim().slice(0, 400),
                  north_offset: Number.isFinite(Number(item.north_offset))
                    ? Math.round(Number(item.north_offset))
                    : 0,
                }))
            : current.fotos_360 ?? [],
          notas:
            typeof body.notas === 'string' ? body.notas.trim().slice(0, 500) : current.notas,
          fecha_reserva: nextFechaReserva,
          updated_at: nowIso,
        };

        lotes[idx] = updated;
        writeLotes(proyectoId, lotes);
        res.json({ ok: true, proyecto_id: proyectoId, lote: updated });
        return;
      }

      if (tipo === 'lotes_batch') {
        const updates = Array.isArray(body.updates)
          ? (body.updates as Array<{ numero_lote: string; patch: Partial<LoteRecord> }>)
          : [];
        if (updates.length === 0) {
          res.status(400).json({ error: 'Lista de actualizaciones vacía.' });
          return;
        }
        const lotes = readLotes(proyectoId);
        const now = new Date().toISOString();
        let updatedCount = 0;

        for (const item of updates) {
          const num = String(item.numero_lote || '').trim();
          const idx = lotes.findIndex(
            (l) => l.numero_lote.toLowerCase() === num.toLowerCase()
          );
          if (idx === -1) continue;

          const cur = lotes[idx];
          const patch = item.patch || {};
          const next = { ...cur };
          let touched = false;

          if (patch.rol_sii !== undefined && String(patch.rol_sii).trim()) {
            next.rol_sii = String(patch.rol_sii).trim().slice(0, 40);
            touched = true;
          }

          if (patch.superficie_m2 !== undefined) {
            const val = parseSurfaceDecimal(patch.superficie_m2);
            if (!Number.isFinite(val) || val <= 0) {
              res.status(400).json({
                error: `Superficie total inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.superficie_m2 = round2(val);
            touched = true;
          }

          if (patch.superficie_util_m2 !== undefined) {
            const val = parseSurfaceDecimal(patch.superficie_util_m2);
            if (!Number.isFinite(val) || val < 0) {
              res.status(400).json({
                error: `Superficie útil inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.superficie_util_m2 = Math.max(0, round2(val));
            touched = true;
          }

          if (patch.superficie_servidumbre_m2 !== undefined) {
            const val = parseSurfaceDecimal(patch.superficie_servidumbre_m2);
            if (!Number.isFinite(val) || val < 0) {
              res.status(400).json({
                error: `Superficie de servidumbre inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.superficie_servidumbre_m2 = Math.max(0, round2(val));
            touched = true;
          }

          if (patch.precio_clp !== undefined) {
            const val = Number(patch.precio_clp);
            if (!Number.isFinite(val) || val < 0) {
              res.status(400).json({
                error: `Precio CLP inválido para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.precio_clp = Math.round(val);
            touched = true;
          }

          if (patch.precio_uf !== undefined) {
            const val = Number(patch.precio_uf);
            if (!Number.isFinite(val) || val < 0) {
              res.status(400).json({
                error: `Precio UF inválido para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.precio_uf = round2(val);
            touched = true;
          }

          if (patch.precio_modo_master === 'uf' || patch.precio_modo_master === 'clp') {
            next.precio_modo_master = patch.precio_modo_master;
            touched = true;
          }

          if (patch.cota_min_m !== undefined) {
            const val = Number(patch.cota_min_m);
            if (!Number.isFinite(val)) {
              res.status(400).json({
                error: `Cota mínima inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.cota_min_m = Math.round(val);
            touched = true;
          }

          if (patch.cota_max_m !== undefined) {
            const val = Number(patch.cota_max_m);
            if (!Number.isFinite(val)) {
              res.status(400).json({
                error: `Cota máxima inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.cota_max_m = Math.round(val);
            touched = true;
          }

          if (patch.pendiente_pct !== undefined) {
            const val = Number(patch.pendiente_pct);
            if (!Number.isFinite(val) || val < 0) {
              res.status(400).json({
                error: `Pendiente inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.pendiente_pct = Math.round(val * 10) / 10;
            touched = true;
          }

          if (patch.topografia !== undefined) {
            const nextTopo = String(patch.topografia).trim().slice(0, 120);
            if (nextTopo) {
              next.topografia = nextTopo;
              touched = true;
            }
          }

          if (patch.orientacion !== undefined) {
            const nextOrient = String(patch.orientacion).trim().slice(0, 120);
            if (nextOrient) {
              next.orientacion = nextOrient;
              touched = true;
            }
          }

          if (touched) {
            next.updated_at = now;
            lotes[idx] = next;
            updatedCount += 1;
          }
        }

        const sorted = lotes.sort((a, b) =>
          a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
        );
        writeLotes(proyectoId, sorted);
        res.json({ ok: true, proyecto_id: proyectoId, updatedCount, lotes: sorted });
        return;
      }

      if (tipo === 'proyecto') {
        const current = readConfig(proyectoId);
        const heroUrlCandidate =
          typeof body.hero_image_url === 'string'
            ? body.hero_image_url.trim().slice(0, 400) || DEFAULT_CONFIG.hero_image_url!
            : current.hero_image_url || DEFAULT_CONFIG.hero_image_url!;
        if (
          heroUrlCandidate &&
          !heroUrlCandidate.startsWith('/') &&
          !heroUrlCandidate.startsWith('https://') &&
          !heroUrlCandidate.startsWith('http://')
        ) {
          res.status(400).json({ error: 'URL de fotografía de portada inválida.' });
          return;
        }
        const heroVideoUrlCandidate =
          typeof body.hero_video_url === 'string'
            ? body.hero_video_url.trim().slice(0, 400)
            : String(current.hero_video_url || '').trim();
        if (
          heroVideoUrlCandidate &&
          !heroVideoUrlCandidate.startsWith('/') &&
          !heroVideoUrlCandidate.startsWith('https://') &&
          !heroVideoUrlCandidate.startsWith('http://')
        ) {
          res.status(400).json({ error: 'URL de video de portada inválida.' });
          return;
        }

        const conectUrlCandidate =
          typeof body.conectividad_image_url === 'string'
            ? body.conectividad_image_url.trim().slice(0, 400) || DEFAULT_CONECTIVIDAD_IMAGE
            : current.conectividad_image_url || DEFAULT_CONECTIVIDAD_IMAGE;
        if (
          conectUrlCandidate &&
          !conectUrlCandidate.startsWith('/') &&
          !conectUrlCandidate.startsWith('https://') &&
          !conectUrlCandidate.startsWith('http://')
        ) {
          res.status(400).json({ error: 'URL de fotografía de conectividad inválida.' });
          return;
        }

        let dominioPersonalizado = current.dominio_personalizado || '';
        if (body.dominio_personalizado !== undefined) {
          const rawDom = String(body.dominio_personalizado || '').trim();
          if (!rawDom) {
            dominioPersonalizado = '';
          } else {
            const cleanDom = normalizeDomainHost(rawDom);
            if (!cleanDom) {
              res.status(400).json({ error: 'Dominio personalizado inválido.' });
              return;
            }
            const dup = readProyectoSummaries().find(
              (p) =>
                p.id !== proyectoId &&
                (p.dominio_personalizado || '').trim().toLowerCase() === cleanDom
            );
            if (dup) {
              res.status(409).json({
                error: `El dominio "${cleanDom}" ya está asignado a otro proyecto.`,
              });
              return;
            }
            dominioPersonalizado = cleanDom;
          }
        }

        const updated: ProjectConfig = {
          ...current,
          id: proyectoId,
          slug: current.slug || resolved.summary.slug,
          dominio_personalizado: dominioPersonalizado,
          comuna:
            typeof body.comuna === 'string' && body.comuna.trim()
              ? body.comuna.trim().slice(0, 80)
              : current.comuna || 'Chile',
          region:
            typeof body.region === 'string' && body.region.trim()
              ? body.region.trim().slice(0, 80)
              : current.region || '',
          sector:
            typeof body.sector === 'string' && body.sector.trim()
              ? body.sector.trim().slice(0, 80)
              : current.sector || 'Sector Trawün',
          activo: typeof body.activo === 'boolean' ? body.activo : current.activo !== false,
          brand_name:
            typeof body.brand_name === 'string' && body.brand_name.trim()
              ? body.brand_name.trim().slice(0, 80)
              : current.brand_name,
          brand_subtitle:
            typeof body.brand_subtitle === 'string' && body.brand_subtitle.trim()
              ? body.brand_subtitle.trim().slice(0, 120)
              : current.brand_subtitle,
          brand_color:
            typeof body.brand_color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(body.brand_color)
              ? body.brand_color
              : current.brand_color,
          theme_colors: (() => {
            if (body.theme_colors && typeof body.theme_colors === 'object') {
              const sanitized = sanitizeThemeColorsNode(body.theme_colors);
              if (sanitized) return sanitized;
            }
            return current.theme_colors;
          })(),
          whatsapp_number:
            typeof body.whatsapp_number === 'string' && body.whatsapp_number.trim()
              ? body.whatsapp_number.replace(/[^\d]/g, '').slice(0, 18) ||
                current.whatsapp_number
              : current.whatsapp_number,
          project_desc:
            typeof body.project_desc === 'string' && body.project_desc.trim()
              ? body.project_desc.trim().slice(0, 400)
              : current.project_desc,
          project_legal:
            typeof body.project_legal === 'string' && body.project_legal.trim()
              ? body.project_legal.trim().slice(0, 200)
              : current.project_legal,
          marquee_text:
            typeof body.marquee_text === 'string'
              ? body.marquee_text.trim().slice(0, 240) || DEFAULT_CONFIG.marquee_text
              : current.marquee_text || DEFAULT_CONFIG.marquee_text,
          hero_image_url: heroUrlCandidate,
          hero_video_url: heroVideoUrlCandidate,
          conectividad_image_url: conectUrlCandidate,
          cost_escritura:
            body.cost_escritura !== undefined && Number.isFinite(Number(body.cost_escritura))
              ? Math.max(0, Math.round(Number(body.cost_escritura)))
              : current.cost_escritura,
          cost_agua:
            body.cost_agua !== undefined && Number.isFinite(Number(body.cost_agua))
              ? Math.max(0, Math.round(Number(body.cost_agua)))
              : current.cost_agua,
          cost_fosa:
            body.cost_fosa !== undefined && Number.isFinite(Number(body.cost_fosa))
              ? Math.max(0, Math.round(Number(body.cost_fosa)))
              : current.cost_fosa,
          cost_cerco:
            body.cost_cerco !== undefined && Number.isFinite(Number(body.cost_cerco))
              ? Math.max(0, Math.round(Number(body.cost_cerco)))
              : current.cost_cerco,
          pozo_profundidad_base_m:
            body.pozo_profundidad_base_m !== undefined &&
            Number.isFinite(Number(body.pozo_profundidad_base_m))
              ? Math.max(1, round2(Number(body.pozo_profundidad_base_m)))
              : current.pozo_profundidad_base_m ?? 25,
          pozo_factor_gradiente:
            body.pozo_factor_gradiente !== undefined &&
            Number.isFinite(Number(body.pozo_factor_gradiente))
              ? Math.max(0, round2(Number(body.pozo_factor_gradiente)))
              : current.pozo_factor_gradiente ?? 0.75,
          pozo_costo_metro_clp:
            body.pozo_costo_metro_clp !== undefined &&
            Number.isFinite(Number(body.pozo_costo_metro_clp))
              ? Math.max(0, Math.round(Number(body.pozo_costo_metro_clp)))
              : current.pozo_costo_metro_clp ?? 120000,
          cierre_costo_metro_clp:
            body.cierre_costo_metro_clp !== undefined &&
            Number.isFinite(Number(body.cierre_costo_metro_clp))
              ? Math.max(0, Math.round(Number(body.cierre_costo_metro_clp)))
              : current.cierre_costo_metro_clp ?? 12000,
          puntos_interes: Array.isArray(body.puntos_interes)
            ? (body.puntos_interes as Array<Record<string, unknown>>)
                .slice(0, 12)
                .map((item, idx) => ({
                  id: String(item?.id || `poi_${idx + 1}`).slice(0, 40),
                  nombre: String(item?.nombre || '').trim().slice(0, 120),
                  distancia_km: Number.isFinite(Number(item?.distancia_km))
                    ? Math.max(0, round2(Number(item.distancia_km)))
                    : 0,
                  tiempo_min: Number.isFinite(Number(item?.tiempo_min))
                    ? Math.max(0, Math.round(Number(item.tiempo_min)))
                    : 0,
                  descripcion: String(item?.descripcion || '').trim().slice(0, 220),
                }))
                .filter((item) => item.nombre.length > 0)
            : current.puntos_interes ?? DEFAULT_PUNTOS_INTERES,
          compra_tranquilidad:
            body.compra_tranquilidad && typeof body.compra_tranquilidad === 'object'
              ? (body.compra_tranquilidad as CompraTranquilidadConfig)
              : current.compra_tranquilidad ?? DEFAULT_COMPRA_TRANQUILIDAD,
          contenido_web:
            body.contenido_web && typeof body.contenido_web === 'object'
              ? (body.contenido_web as WebContentConfig)
              : current.contenido_web,
          videos_promocionales: Array.isArray(body.videos_promocionales)
            ? (body.videos_promocionales as ProjectConfig['videos_promocionales'])
            : current.videos_promocionales ?? [],
        };
        writeConfig(proyectoId, updated);
        res.json({ ok: true, proyecto_id: proyectoId, config: updated });
        return;
      }

      if (tipo === 'geojson') {
        const payload = body.geojson as Partial<ParcelaFeatureCollection> | undefined;
        if (
          !payload ||
          payload.type !== 'FeatureCollection' ||
          !Array.isArray(payload.features) ||
          payload.features.length === 0
        ) {
          res.status(400).json({
            error: 'El archivo debe ser un GeoJSON FeatureCollection válido.',
          });
          return;
        }

        const syncSuperficie = body.sync_superficie === true;
        const pruneMissing = body.prune_missing === true;
        const lotes = readLotes(proyectoId);
        const lotesByNum = new Map<string, LoteRecord>(lotes.map((l) => [l.numero_lote, l]));
        const now = new Date().toISOString();

        interface GroupedGeoLot {
          numeroLote: string;
          baseProps: Record<string, unknown>;
          polygons: number[][][][];
          superficieSum: number;
          hasValidSuperficie: boolean;
          servidumbreSum: number;
          hasExplicitServidumbre: boolean;
        }

        const groupedByLot = new Map<string, GroupedGeoLot>();
        for (let i = 0; i < payload.features.length; i++) {
          const feat = payload.features[i];
          if (
            !feat ||
            feat.type !== 'Feature' ||
            !feat.geometry ||
            (feat.geometry.type !== 'Polygon' && feat.geometry.type !== 'MultiPolygon')
          ) {
            continue;
          }
          const props = feat.properties || {};
          const rawNumber =
            props.numero_lote ??
            props.Name ??
            props.name ??
            props.lote ??
            String(groupedByLot.size + 1);
          const numeroLote = normalizeNumeroLote(rawNumber) || String(i + 1);
          const lotKey = numeroLote.toLowerCase();

          const polyParts: number[][][][] =
            feat.geometry.type === 'Polygon'
              ? [feat.geometry.coordinates as number[][][]]
              : (feat.geometry.coordinates as number[][][][]);

          const superficieFromProps = parseSurfaceDecimal(props.superficie_m2);
          const hasValidSuperficie =
            Number.isFinite(superficieFromProps) && superficieFromProps > 0;

          const servidumbreParsed = parseSurfaceDecimal(props.superficie_servidumbre_m2);
          const hasExplicitServidumbre =
            props.superficie_servidumbre_m2 !== undefined &&
            props.superficie_servidumbre_m2 !== null &&
            Number.isFinite(servidumbreParsed) &&
            servidumbreParsed >= 0;

          const existingGroup = groupedByLot.get(lotKey);
          if (!existingGroup) {
            groupedByLot.set(lotKey, {
              numeroLote,
              baseProps: { ...props },
              polygons: [...polyParts],
              superficieSum: hasValidSuperficie ? round2(superficieFromProps) : 0,
              hasValidSuperficie,
              servidumbreSum: hasExplicitServidumbre ? round2(servidumbreParsed) : 0,
              hasExplicitServidumbre,
            });
          } else {
            existingGroup.polygons.push(...polyParts);
            if (hasValidSuperficie) {
              existingGroup.superficieSum = round2(
                existingGroup.superficieSum + round2(superficieFromProps)
              );
              existingGroup.hasValidSuperficie = true;
            }
            if (hasExplicitServidumbre) {
              existingGroup.servidumbreSum = round2(
                existingGroup.servidumbreSum + round2(servidumbreParsed)
              );
              existingGroup.hasExplicitServidumbre = true;
            }
          }
        }

        const normalizedFeatures: ParcelaFeature[] = [];
        const activeLotNumbers = new Set<string>();

        for (const group of groupedByLot.values()) {
          if (group.polygons.length === 0) continue;
          const numeroLote = group.numeroLote;
          activeLotNumbers.add(numeroLote);

          const validSuperficie = group.hasValidSuperficie
            ? round2(group.superficieSum)
            : null;
          const explicitServidumbre = group.hasExplicitServidumbre
            ? round2(group.servidumbreSum)
            : 0;

          const nextProps: ParcelaFeature['properties'] = {
            ...group.baseProps,
            numero_lote: numeroLote,
          };
          if (validSuperficie !== null) {
            nextProps.superficie_m2 = validSuperficie;
            nextProps.superficie_util_m2 = Math.max(
              0,
              round2(validSuperficie - explicitServidumbre)
            );
          }
          if (group.hasExplicitServidumbre) {
            nextProps.superficie_servidumbre_m2 = explicitServidumbre;
          }

          normalizedFeatures.push({
            type: 'Feature',
            properties: nextProps,
            geometry:
              group.polygons.length === 1
                ? { type: 'Polygon', coordinates: group.polygons[0] }
                : { type: 'MultiPolygon', coordinates: group.polygons },
          });

          const existing = lotesByNum.get(numeroLote);
          if (!existing) {
            const total = validSuperficie ?? 5000;
            lotesByNum.set(
              numeroLote,
              normalizeLote(
                {
                  numero_lote: numeroLote,
                  superficie_m2: total,
                  superficie_servidumbre_m2: explicitServidumbre,
                  superficie_util_m2: Math.max(0, round2(total - explicitServidumbre)),
                  notas: 'Parcela sincronizada desde plano georreferenciado.',
                  updated_at: now,
                },
                proyectoId
              ).lote
            );
          } else if (syncSuperficie && validSuperficie !== null) {
            const nextServ = group.hasExplicitServidumbre
              ? explicitServidumbre
              : round2(existing.superficie_servidumbre_m2 ?? 0);
            lotesByNum.set(numeroLote, {
              ...existing,
              superficie_m2: validSuperficie,
              superficie_servidumbre_m2: nextServ,
              superficie_util_m2: Math.max(0, round2(validSuperficie - nextServ)),
              updated_at: now,
            });
          }
        }

        if (normalizedFeatures.length === 0) {
          res.status(400).json({ error: 'No se encontraron polígonos válidos en el GeoJSON.' });
          return;
        }

        const cleanGeoJson: ParcelaFeatureCollection = {
          type: 'FeatureCollection',
          features: normalizedFeatures,
        };
        const { centroLat, centroLng } = computeGeoJsonCentroid(cleanGeoJson);

        writeGeoJson(proyectoId, cleanGeoJson);

        const currentCfg = readConfig(proyectoId);
        writeConfig(proyectoId, {
          ...currentCfg,
          centro_lat: centroLat,
          centro_lng: centroLng,
        });

        const updatedLotes = Array.from(lotesByNum.values())
          .filter((l) => !pruneMissing || activeLotNumbers.has(l.numero_lote))
          .sort((a, b) =>
            a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
          );
        writeLotes(proyectoId, updatedLotes);

        res.json({
          ok: true,
          proyecto_id: proyectoId,
          count: normalizedFeatures.length,
          centro_lat: centroLat,
          centro_lng: centroLng,
          geojson: cleanGeoJson,
          lotes: updatedLotes,
        });
        return;
      }

      if (
        tipo === 'avance_upload_media' ||
        tipo === 'upload_media' ||
        tipo === 'tour360_upload_media'
      ) {
        const defaultName =
          tipo === 'tour360_upload_media'
            ? 'escena_360.jpg'
            : tipo === 'avance_upload_media'
            ? 'avance.jpg'
            : 'media.jpg';
        const rawName = String(body.filename || defaultName)
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 120);
        const contentType = String(body.contentType || 'image/jpeg').trim().toLowerCase();
        const base64Data = String(body.base64Data || '').trim();

        if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
          res.status(400).json({ error: 'Formato de imagen no soportado (JPG, PNG o WebP).' });
          return;
        }
        const maxLen = tipo === 'tour360_upload_media' ? 16_500_000 : 12_000_000;
        if (!base64Data || base64Data.length > maxLen) {
          res.status(400).json({
            error:
              tipo === 'tour360_upload_media'
                ? 'Imagen 360° vacía o demasiado pesada (máximo 12 MB).'
                : 'Imagen vacía o demasiado pesada (máximo 8 MB).',
          });
          return;
        }

        const targetDir =
          tipo === 'tour360_upload_media'
            ? projectPaths.uploadsTour360Dir
            : tipo === 'avance_upload_media'
            ? projectPaths.uploadsAvancesDir
            : projectPaths.uploadsMediaDir;
        const folderSegment =
          tipo === 'tour360_upload_media'
            ? 'tour360'
            : tipo === 'avance_upload_media'
            ? 'avances'
            : 'media';

        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }
        const safeFilename = `${Date.now()}_${rawName}`;
        const resolvedPath = path.resolve(targetDir, safeFilename);
        if (!resolvedPath.startsWith(targetDir + path.sep)) {
          res.status(400).json({ error: 'Nombre de archivo inválido.' });
          return;
        }
        fs.writeFileSync(resolvedPath, Buffer.from(base64Data, 'base64'));
        res.json({
          ok: true,
          proyecto_id: proyectoId,
          url: `/uploads/proyectos/${proyectoId}/${folderSegment}/${safeFilename}`,
        });
        return;
      }

      if (tipo === 'hero_upload_video') {
        const rawName = String(body.filename || 'portada.mp4').replace(/[^a-zA-Z0-9._-]/g, '_');
        const cleanName = rawName.toLowerCase().endsWith('.mp4') ? rawName : `${rawName}.mp4`;
        const contentType = String(body.contentType || 'video/mp4').trim().toLowerCase();
        const base64Data = String(body.base64Data || '').trim();

        if (contentType && contentType !== 'video/mp4' && !rawName.toLowerCase().endsWith('.mp4')) {
          res.status(400).json({ error: 'Solo se admite video en formato MP4 (H.264).' });
          return;
        }
        if (!base64Data || base64Data.length > 21_000_000) {
          res.status(400).json({
            error: 'Video vacío o demasiado pesado (máximo 15 MB para fondo de portada).',
          });
          return;
        }

        const targetDir = projectPaths.uploadsMediaDir;
        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }
        const safeFilename = `hero_${Date.now()}_${cleanName}`;
        const resolvedPath = path.resolve(targetDir, safeFilename);
        if (!resolvedPath.startsWith(targetDir + path.sep)) {
          res.status(400).json({ error: 'Nombre de archivo inválido.' });
          return;
        }
        fs.writeFileSync(resolvedPath, Buffer.from(base64Data, 'base64'));
        res.json({
          ok: true,
          proyecto_id: proyectoId,
          url: `/uploads/proyectos/${proyectoId}/media/${safeFilename}`,
        });
        return;
      }

      if (tipo === 'avance_upsert') {
        const titulo = String(body.titulo || '').trim().slice(0, 120);
        const fecha = String(body.fecha || '').trim().slice(0, 60);
        const descripcion = String(body.descripcion || '').trim().slice(0, 400);
        const imagenUrl = String(body.imagen_url || '').trim().slice(0, 400);
        const orden = Number.isFinite(Number(body.orden))
          ? Math.max(1, Math.round(Number(body.orden)))
          : 1;

        if (!titulo || !fecha) {
          res.status(400).json({ error: 'El título y la fecha del hito son obligatorios.' });
          return;
        }
        if (
          imagenUrl &&
          !imagenUrl.startsWith('/') &&
          !imagenUrl.startsWith('https://') &&
          !imagenUrl.startsWith('http://')
        ) {
          res.status(400).json({ error: 'URL de fotografía inválida.' });
          return;
        }

        const avances = readAvances(proyectoId);
        const idParam = body.id ? String(body.id).trim() : '';
        const now = new Date().toISOString();

        if (idParam) {
          const idx = avances.findIndex((a) => a.id === idParam);
          if (idx !== -1) {
            avances[idx] = {
              ...avances[idx],
              titulo,
              fecha,
              descripcion,
              imagen_url: imagenUrl,
              orden,
              updated_at: now,
            };
          } else {
            avances.push({
              id: idParam,
              titulo,
              fecha,
              descripcion,
              imagen_url: imagenUrl,
              orden,
              updated_at: now,
            });
          }
        } else {
          avances.push({
            id: String(Date.now()),
            titulo,
            fecha,
            descripcion,
            imagen_url: imagenUrl,
            orden,
            updated_at: now,
          });
        }

        writeAvances(proyectoId, avances);
        res.json({ ok: true, proyecto_id: proyectoId, avances: readAvances(proyectoId) });
        return;
      }

      if (tipo === 'avance_delete') {
        const idParam = String(body.id || '').trim();
        const avances = readAvances(proyectoId).filter((a) => a.id !== idParam);
        writeAvances(proyectoId, avances);
        res.json({ ok: true, proyecto_id: proyectoId, avances: readAvances(proyectoId) });
        return;
      }

      if (tipo === 'legal_doc_upload' || tipo === 'legal_doc_delete') {
        const VALID_LEGAL_SLOTS: Record<
          LegalDocSlotId,
          { titulo: string; vigencia_dias: number | null }
        > = {
          dominio_vigente: {
            titulo: 'Certificado de Dominio Vigente (CBR)',
            vigencia_dias: 90,
          },
          hipotecas_gravamenes: {
            titulo: 'Certificado de Hipotecas, Gravámenes y Prohibiciones (CBR)',
            vigencia_dias: 90,
          },
          plano_sag_cbr: {
            titulo: 'Plano de Subdivisión Timbrado SAG y Agregado en CBR',
            vigencia_dias: null,
          },
          roles_sii: {
            titulo: 'Certificado de Asignación de Roles Individuales (SII)',
            vigencia_dias: null,
          },
          contribuciones_tgr: {
            titulo: 'Certificado de Deuda de Contribuciones (TGR)',
            vigencia_dias: null,
          },
          no_expropiacion: {
            titulo: 'Certificado de No Expropiación (Municipal / SERVIU)',
            vigencia_dias: null,
          },
          escritura_servidumbre: {
            titulo: 'Escritura de Constitución de Servidumbres de Tránsito',
            vigencia_dias: null,
          },
        };

        const tipoDoc = String(body.tipo_doc || '').trim() as LegalDocSlotId;
        const slotMeta = VALID_LEGAL_SLOTS[tipoDoc];
        if (!slotMeta) {
          res.status(400).json({ error: 'Tipo de documento legal no válido.' });
          return;
        }

        const currentDocs = readLegalDocs(proyectoId);

        if (tipo === 'legal_doc_delete') {
          const filtered = currentDocs.filter((d) => d.tipo_doc !== tipoDoc);
          writeLegalDocs(proyectoId, filtered);
          res.json({ ok: true, proyecto_id: proyectoId, documentos_legales: filtered });
          return;
        }

        const rawName = String(body.filename || `${tipoDoc}.pdf`)
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 120);
        const filename = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
        const base64Data = String(body.base64Data || '');

        if (!base64Data || base64Data.length > 14_500_000) {
          res.status(400).json({
            error: 'El archivo PDF está vacío o supera el límite permitido (máx. 10 MB).',
          });
          return;
        }

        if (!fs.existsSync(projectPaths.uploadsLegalDir)) {
          fs.mkdirSync(projectPaths.uploadsLegalDir, { recursive: true });
        }

        const safeFilename = `${tipoDoc}_${Date.now()}_${filename}`;
        const resolvedFile = path.resolve(projectPaths.uploadsLegalDir, safeFilename);
        if (!resolvedFile.startsWith(projectPaths.uploadsLegalDir + path.sep)) {
          res.status(400).json({ error: 'Nombre de archivo inválido.' });
          return;
        }

        fs.writeFileSync(resolvedFile, Buffer.from(base64Data, 'base64'));

        const fechaEmisionRaw = String(body.fecha_emision || '').trim();
        const fechaEmision = /^\d{4}-\d{2}-\d{2}$/.test(fechaEmisionRaw) ? fechaEmisionRaw : null;
        let fechaVencimiento: string | null = null;
        if (slotMeta.vigencia_dias && fechaEmision) {
          const [y, m, d] = fechaEmision.split('-').map(Number);
          const dt = new Date(Date.UTC(y, m - 1, d));
          dt.setUTCDate(dt.getUTCDate() + slotMeta.vigencia_dias);
          fechaVencimiento = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
            2,
            '0'
          )}-${String(dt.getUTCDate()).padStart(2, '0')}`;
        }

        const r2Key = `proyectos/${proyectoId}/legales/${safeFilename}`;
        const newRecord: DocumentoLegalRecord = {
          tipo_doc: tipoDoc,
          titulo: slotMeta.titulo,
          archivo_url: `/uploads/proyectos/${proyectoId}/legales/${safeFilename}`,
          r2_key: r2Key,
          nombre_archivo: filename,
          fecha_emision: fechaEmision,
          fecha_vencimiento: fechaVencimiento,
          vigencia_dias: slotMeta.vigencia_dias,
          subido_por: user.email,
          updated_at: new Date().toISOString(),
        };

        const nextDocs = [
          ...currentDocs.filter((d) => d.tipo_doc !== tipoDoc),
          newRecord,
        ];
        writeLegalDocs(proyectoId, nextDocs);
        res.json({ ok: true, proyecto_id: proyectoId, documentos_legales: nextDocs });
        return;
      }

      res.status(400).json({ error: 'Tipo de actualización no soportado.' });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      console.error('Error in /api/admin/actualizar:', error);
      res.status(500).json({ error: detail, detail });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(PUBLIC_DIR));
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Parcelas Trawün server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
