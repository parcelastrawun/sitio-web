-- =====================================================================
-- MIGRACIÓN CLOUDFLARE D1: Tabla de Temas (Predefinidos y Personalizados)
-- Binding D1: DB (parcelas-trawun-db)
-- =====================================================================

CREATE TABLE IF NOT EXISTS temas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE,
  es_personalizado INTEGER NOT NULL DEFAULT 0 CHECK (es_personalizado IN (0, 1)),
  config_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_temas_nombre ON temas(nombre);
CREATE INDEX IF NOT EXISTS idx_temas_personalizado ON temas(es_personalizado, id);

-- Temas predefinidos base del sistema (es_personalizado = 0, protegidos contra eliminación)
INSERT OR IGNORE INTO temas (nombre, es_personalizado, config_json, created_at, updated_at)
VALUES
  (
    'Clásico Bosque',
    0,
    '{"colors":{"primary":"#2D6A4F","primaryText":"#FFFFFF","accent":"#D97706","bg":"#FAFAF9","headerBg":"#FFFFFF","surface":"#FFFFFF","text":"#18181B","textMuted":"#57534E","marqueeBg":"#18181B","marqueeText":"#FFFFFF","huinchaBg":"#2D6A4F","huinchaText":"#FFFFFF","huinchaBtnBg":"#FBBF24","huinchaBtnText":"#18181B","chatHeaderBg":"#2D6A4F","visitasBtnBg":"#FFFFFF","visitasBtnText":"#2D6A4F"}}',
    datetime('now'),
    datetime('now')
  ),
  (
    'Costa Atardecer',
    0,
    '{"colors":{"primary":"#1E3A8A","primaryText":"#FFFFFF","accent":"#F59E0B","bg":"#F8FAFC","headerBg":"#FFFFFF","surface":"#FFFFFF","text":"#0F172A","textMuted":"#475569","marqueeBg":"#0F172A","marqueeText":"#FFFFFF","huinchaBg":"#1E3A8A","huinchaText":"#FFFFFF","huinchaBtnBg":"#F59E0B","huinchaBtnText":"#0F172A","chatHeaderBg":"#1E3A8A","visitasBtnBg":"#FFFFFF","visitasBtnText":"#1E3A8A"}}',
    datetime('now'),
    datetime('now')
  ),
  (
    'Elegancia Minimal',
    0,
    '{"colors":{"primary":"#18181B","primaryText":"#FFFFFF","accent":"#10B981","bg":"#F4F4F5","headerBg":"#FFFFFF","surface":"#FFFFFF","text":"#09090B","textMuted":"#52525B","marqueeBg":"#09090B","marqueeText":"#FFFFFF","huinchaBg":"#18181B","huinchaText":"#FFFFFF","huinchaBtnBg":"#10B981","huinchaBtnText":"#FFFFFF","chatHeaderBg":"#18181B","visitasBtnBg":"#FFFFFF","visitasBtnText":"#18181B"}}',
    datetime('now'),
    datetime('now')
  ),
  (
    'Tierra & Cobre',
    0,
    '{"colors":{"primary":"#9A3412","primaryText":"#FFFFFF","accent":"#D97706","bg":"#FFF7ED","headerBg":"#FFFFFF","surface":"#FFFFFF","text":"#431407","textMuted":"#7C2D12","marqueeBg":"#431407","marqueeText":"#FFFFFF","huinchaBg":"#9A3412","huinchaText":"#FFFFFF","huinchaBtnBg":"#FDBA74","huinchaBtnText":"#431407","chatHeaderBg":"#9A3412","visitasBtnBg":"#FFFFFF","visitasBtnText":"#9A3412"}}',
    datetime('now'),
    datetime('now')
  );
