-- =====================================================================
-- SCRIPT SQL MAESTRO DEFINITIVO · CLOUDFLARE D1 (SQLite Edge)
-- Plataforma Oficial Exclusiva · Parcelas Trawün
-- =====================================================================

-- 1. Usuarios administradores / equipo
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  rol TEXT NOT NULL DEFAULT 'admin',
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 2. Proyecto único activo (id = 1, Parcelas Trawün)
CREATE TABLE IF NOT EXISTS proyectos (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  slug TEXT NOT NULL UNIQUE DEFAULT 'parcelas-trawun',
  comuna TEXT NOT NULL DEFAULT 'Chile',
  region TEXT NOT NULL DEFAULT '',
  sector TEXT NOT NULL DEFAULT 'Sector Trawün',
  activo INTEGER NOT NULL DEFAULT 1,
  brand_name TEXT NOT NULL DEFAULT 'Parcelas Trawün',
  brand_subtitle TEXT NOT NULL DEFAULT 'Sector Trawün · Rol Propio',
  brand_color TEXT NOT NULL DEFAULT '#2D6A4F',
  logo_url TEXT NOT NULL DEFAULT '',
  whatsapp_number TEXT NOT NULL DEFAULT '56999999999',
  contact_email TEXT NOT NULL DEFAULT 'contacto@parcelastrawun.cl',
  project_desc TEXT NOT NULL DEFAULT '',
  project_legal TEXT NOT NULL DEFAULT '',
  marquee_text TEXT NOT NULL DEFAULT 'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Sector Trawün',
  hero_image_url TEXT NOT NULL DEFAULT '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg',
  hero_video_url TEXT NOT NULL DEFAULT '',
  conectividad_image_url TEXT NOT NULL DEFAULT '/src/assets/images/parcela_vista_mar_1797440652100.jpg',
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
  geojson_key TEXT NOT NULL DEFAULT 'proyectos/1/plano.geojson',
  geojson_parcelas_url TEXT NOT NULL DEFAULT '/api/proyecto?media=proyectos%2F1%2Fplano.geojson',
  geojson_parcelas_json TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

-- 3. Parcelas (conserva todas las columnas alimentadas por el motor CAD / DXF)
CREATE TABLE IF NOT EXISTS parcelas (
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
);

-- 4. Temas visuales (predefinidos es_personalizado = 0 y personalizados es_personalizado = 1)
CREATE TABLE IF NOT EXISTS temas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE,
  es_personalizado INTEGER NOT NULL DEFAULT 0 CHECK (es_personalizado IN (0, 1)),
  config_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. Avances de obra
CREATE TABLE IF NOT EXISTS avances_obra (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL DEFAULT 1,
  titulo TEXT NOT NULL,
  fecha TEXT NOT NULL,
  descripcion TEXT NOT NULL DEFAULT '',
  imagen_url TEXT NOT NULL DEFAULT '',
  orden INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
);

-- 6. Documentos legales oficiales (PDF en Cloudflare R2)
CREATE TABLE IF NOT EXISTS documentos_legales (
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
);

-- 7. Leads y cotizaciones recibidas desde la web
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL DEFAULT 1,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  telefono TEXT NOT NULL,
  numero_lote TEXT NOT NULL DEFAULT 'General',
  mensaje TEXT NOT NULL DEFAULT '',
  origen TEXT NOT NULL DEFAULT 'web',
  accion_origen TEXT NOT NULL DEFAULT 'WEB',
  vendedor_referido_email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
);

-- Índices de rendimiento e integridad
CREATE UNIQUE INDEX IF NOT EXISTS idx_usuarios_email ON usuarios(email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_proyectos_slug ON proyectos(slug);
CREATE UNIQUE INDEX IF NOT EXISTS idx_parcelas_proyecto_lote ON parcelas(proyecto_id, numero_lote);
CREATE INDEX IF NOT EXISTS idx_parcelas_proyecto_estado ON parcelas(proyecto_id, estado);
CREATE UNIQUE INDEX IF NOT EXISTS idx_temas_nombre ON temas(nombre);
CREATE INDEX IF NOT EXISTS idx_temas_personalizado ON temas(es_personalizado, id);
CREATE INDEX IF NOT EXISTS idx_avances_proyecto_orden ON avances_obra(proyecto_id, orden);
CREATE UNIQUE INDEX IF NOT EXISTS idx_documentos_legales_proyecto_tipo ON documentos_legales(proyecto_id, tipo_doc);
CREATE INDEX IF NOT EXISTS idx_leads_proyecto_created ON leads(proyecto_id, created_at DESC);

-- Semilla única del proyecto activo: Parcelas Trawün (id = 1)
INSERT OR IGNORE INTO proyectos (
  id, slug, comuna, region, sector, activo,
  brand_name, brand_subtitle, brand_color, logo_url, whatsapp_number, contact_email,
  project_desc, project_legal, marquee_text,
  hero_image_url, conectividad_image_url,
  centro_lat, centro_lng,
  cost_escritura, cost_agua, cost_fosa, cost_cerco,
  pozo_profundidad_base_m, pozo_factor_gradiente, pozo_costo_metro_clp, cierre_costo_metro_clp,
  videos_promocionales_json, geojson_key, geojson_parcelas_url, updated_at
) VALUES (
  1,
  'parcelas-trawun',
  'Chile',
  '',
  'Sector Trawün',
  1,
  'Parcelas Trawün',
  'Naturaleza, plusvalía y rol propio',
  '#2D6A4F',
  '',
  '56999999999',
  'contacto@parcelastrawun.cl',
  'Proyecto de parcelación con rol propio SII, entorno natural privilegiado, caminos interiores estabilizados con productos que no contaminan el medio ambiente y documentación legal al día lista para escriturar.',
  'Documentación legal revisada, CBR al día y aprobación SAG lista para inscripción inmediata en el Conservador de Bienes Raíces.',
  'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Sector Trawün',
  '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg',
  '/src/assets/images/parcela_vista_mar_1797440652100.jpg',
  -33.4489,
  -70.6693,
  690000,
  3500000,
  1800000,
  3480000,
  25,
  0.75,
  120000,
  12000,
  '[]',
  'proyectos/1/plano.geojson',
  '/api/proyecto?media=proyectos%2F1%2Fplano.geojson',
  datetime('now')
);

-- Semilla de los 4 temas base predefinidos (es_personalizado = 0)
INSERT OR IGNORE INTO temas (nombre, es_personalizado, config_json, created_at, updated_at)
VALUES
  (
    'Clásico Bosque',
    0,
    '{"colors":{"primary":"#2D6A4F","primaryText":"#FFFFFF","accent":"#D97706","bg":"#FAFAF9","headerBg":"#FFFFFF","surface":"#FFFFFF","text":"#18181B","textMuted":"#57534E","marqueeBg":"#18181B","marqueeText":"#FFFFFF","chatHeaderBg":"#2D6A4F"}}',
    datetime('now'),
    datetime('now')
  ),
  (
    'Costa Atardecer',
    0,
    '{"colors":{"primary":"#1E3A8A","primaryText":"#FFFFFF","accent":"#F59E0B","bg":"#F8FAFC","headerBg":"#FFFFFF","surface":"#FFFFFF","text":"#0F172A","textMuted":"#475569","marqueeBg":"#0F172A","marqueeText":"#FFFFFF","chatHeaderBg":"#1E3A8A"}}',
    datetime('now'),
    datetime('now')
  ),
  (
    'Elegancia Minimal',
    0,
    '{"colors":{"primary":"#18181B","primaryText":"#FFFFFF","accent":"#10B981","bg":"#F4F4F5","headerBg":"#FFFFFF","surface":"#FFFFFF","text":"#09090B","textMuted":"#52525B","marqueeBg":"#09090B","marqueeText":"#FFFFFF","chatHeaderBg":"#18181B"}}',
    datetime('now'),
    datetime('now')
  ),
  (
    'Tierra & Cobre',
    0,
    '{"colors":{"primary":"#9A3412","primaryText":"#FFFFFF","accent":"#D97706","bg":"#FFF7ED","headerBg":"#FFFFFF","surface":"#FFFFFF","text":"#431407","textMuted":"#7C2D12","marqueeBg":"#431407","marqueeText":"#FFFFFF","chatHeaderBg":"#9A3412"}}',
    datetime('now'),
    datetime('now')
  );
