import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Lock,
  Pencil,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ProjectConfig, TemaRecord, ThemeColorsConfig } from '../../types/parcela';

interface ColoresTemaTabProps {
  config: ProjectConfig;
  authToken?: string | null;
  onSaveConfig: (patch: Partial<ProjectConfig>) => Promise<void>;
}

type ActiveThemeColorKey =
  | 'primary'
  | 'primaryText'
  | 'accent'
  | 'bg'
  | 'headerBg'
  | 'surface'
  | 'text'
  | 'textMuted'
  | 'marqueeBg'
  | 'marqueeText'
  | 'chatHeaderBg';

const DEFAULT_COLORS: Record<ActiveThemeColorKey, string> = {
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
  chatHeaderBg: '#2D6A4F',
};

const FALLBACK_TEMAS: TemaRecord[] = [
  {
    id: 1,
    nombre: 'Clásico Bosque',
    es_personalizado: 0,
    config: { colors: { ...DEFAULT_COLORS }, hero_image_url: '', marquee_text: '' },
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
        chatHeaderBg: '#1E3A8A',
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
        chatHeaderBg: '#18181B',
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
        chatHeaderBg: '#9A3412',
      },
      hero_image_url: '',
      marquee_text: '',
    },
  },
];

type StatusFeedback = {
  type: 'success' | 'error';
  message: string;
};

interface ColorFieldProps {
  label: string;
  hint?: string;
  value: string;
  onChange: (next: string) => void;
}

function ColorField({ label, hint, value, onChange }: ColorFieldProps) {
  const safePickerValue = /^#[0-9A-Fa-f]{6}$/.test(value) ? value : '#000000';
  return (
    <div className="min-w-0">
      <label className="block text-[11px] font-semibold text-zinc-700 mb-1 truncate" title={label}>
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          aria-label={label}
          value={safePickerValue}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="w-8 h-8 rounded-lg border border-zinc-200 cursor-pointer p-0 shrink-0"
        />
        <input
          type="text"
          value={value}
          maxLength={7}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="w-full min-w-0 px-2 py-1.5 text-[11px] font-mono bg-white border border-zinc-200 rounded-lg uppercase focus:outline-none focus:ring-2 focus:ring-zinc-900/10"
        />
      </div>
      {hint && <p className="text-[10px] text-zinc-500 mt-1 leading-tight">{hint}</p>}
    </div>
  );
}

function getSafePreviewImageUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return trimmed.replace(/"/g, '%22');
  }
  return null;
}

export function ColoresTemaTab({ config, authToken, onSaveConfig }: ColoresTemaTabProps) {
  const currentTheme = config.theme_colors || {};

  // 1. Color Primario
  const [primary, setPrimary] = useState(
    currentTheme.primary || config.brand_color || DEFAULT_COLORS.primary
  );
  const [primaryText, setPrimaryText] = useState(
    currentTheme.primaryText || DEFAULT_COLORS.primaryText
  );
  const [chatHeaderBg, setChatHeaderBg] = useState(
    currentTheme.chatHeaderBg || currentTheme.primary || DEFAULT_COLORS.chatHeaderBg
  );

  // 2. Color Secundario (Marquee y acentos)
  const [accent, setAccent] = useState(currentTheme.accent || DEFAULT_COLORS.accent);
  const [marqueeBg, setMarqueeBg] = useState(currentTheme.marqueeBg || DEFAULT_COLORS.marqueeBg);
  const [marqueeText, setMarqueeText] = useState(
    currentTheme.marqueeText || DEFAULT_COLORS.marqueeText
  );

  // 3. Color de Fondo y Tarjetas
  const [bg, setBg] = useState(currentTheme.bg || DEFAULT_COLORS.bg);
  const [headerBg, setHeaderBg] = useState(currentTheme.headerBg || DEFAULT_COLORS.headerBg);
  const [surface, setSurface] = useState(currentTheme.surface || DEFAULT_COLORS.surface);

  // 4. Color de Textos
  const [text, setText] = useState(currentTheme.text || DEFAULT_COLORS.text);
  const [textMuted, setTextMuted] = useState(currentTheme.textMuted || DEFAULT_COLORS.textMuted);

  // Contenidos visuales del tema
  const [heroImageUrl, setHeroImageUrl] = useState(config.hero_image_url || '');
  const [marqueeCopy, setMarqueeCopy] = useState(
    config.marquee_text ||
      'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Sector Trawün'
  );

  // Estado de temas en D1
  const [temas, setTemas] = useState<TemaRecord[]>(FALLBACK_TEMAS);
  const [selectedTemaId, setSelectedTemaId] = useState<number | null>(null);
  const [loadingTemas, setLoadingTemas] = useState(false);

  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<StatusFeedback | null>(null);

  // Modal: Guardar como tema nuevo (POST)
  const [saveNewModalOpen, setSaveNewModalOpen] = useState(false);
  const [newTemaName, setNewTemaName] = useState('');
  const [newTemaError, setNewTemaError] = useState<string | null>(null);
  const [savingNewTema, setSavingNewTema] = useState(false);

  // Modal: Editar tema personalizado existente (PUT)
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editTemaName, setEditTemaName] = useState('');
  const [editTemaError, setEditTemaError] = useState<string | null>(null);
  const [updatingTema, setUpdatingTema] = useState(false);

  // Confirmación en línea: Eliminar tema personalizado (DELETE)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingTema, setDeletingTema] = useState(false);

  const buildAuthHeaders = useCallback(
    (): Record<string, string> => ({
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const fetchTemas = useCallback(async (): Promise<TemaRecord[] | null> => {
    if (!authToken) return null;
    setLoadingTemas(true);
    try {
      const res = await fetch('/api/admin/temas', {
        method: 'GET',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { ok?: boolean; temas?: TemaRecord[] };
      if (Array.isArray(data.temas) && data.temas.length > 0) {
        setTemas(data.temas);
        return data.temas;
      }
      return null;
    } catch {
      return null;
    } finally {
      setLoadingTemas(false);
    }
  }, [authToken]);

  useEffect(() => {
    let active = true;
    if (!authToken) return;
    fetchTemas().then((loaded) => {
      if (!active || !loaded || loaded.length === 0) return;
      setSelectedTemaId((prev) => {
        if (prev && loaded.some((t) => t.id === prev)) return prev;
        const match = loaded.find(
          (t) =>
            (t.config.colors.primary || '').toUpperCase() ===
              (currentTheme.primary || config.brand_color || '').toUpperCase() &&
            (t.config.colors.marqueeBg || '').toUpperCase() ===
              (currentTheme.marqueeBg || DEFAULT_COLORS.marqueeBg).toUpperCase()
        );
        return match ? match.id : loaded[0].id;
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  const applyPalette = (paletteColors: Partial<ThemeColorsConfig>) => {
    setPrimary(paletteColors.primary || DEFAULT_COLORS.primary);
    setPrimaryText(paletteColors.primaryText || DEFAULT_COLORS.primaryText);
    setAccent(paletteColors.accent || DEFAULT_COLORS.accent);
    setBg(paletteColors.bg || DEFAULT_COLORS.bg);
    setHeaderBg(paletteColors.headerBg || DEFAULT_COLORS.headerBg);
    setSurface(paletteColors.surface || DEFAULT_COLORS.surface);
    setText(paletteColors.text || DEFAULT_COLORS.text);
    setTextMuted(paletteColors.textMuted || DEFAULT_COLORS.textMuted);
    setMarqueeBg(paletteColors.marqueeBg || DEFAULT_COLORS.marqueeBg);
    setMarqueeText(paletteColors.marqueeText || DEFAULT_COLORS.marqueeText);
    setChatHeaderBg(paletteColors.chatHeaderBg || paletteColors.primary || DEFAULT_COLORS.chatHeaderBg);
  };

  const applyTema = (tema: TemaRecord) => {
    setSelectedTemaId(tema.id);
    setConfirmDeleteId(null);
    applyPalette(tema.config.colors);
    if (tema.config.hero_image_url) {
      setHeroImageUrl(tema.config.hero_image_url);
    }
    if (tema.config.marquee_text) {
      setMarqueeCopy(tema.config.marquee_text);
    }
    setStatus(null);
  };

  const selectedTema = useMemo(
    () => temas.find((t) => t.id === selectedTemaId) || null,
    [temas, selectedTemaId]
  );

  const isSelectedCustom = Boolean(selectedTema && selectedTema.es_personalizado === 1);
  const baseTemas = useMemo(() => temas.filter((t) => t.es_personalizado === 0), [temas]);
  const customTemas = useMemo(() => temas.filter((t) => t.es_personalizado === 1), [temas]);

  const currentColorsSnapshot = (): Record<ActiveThemeColorKey, string> => ({
    primary,
    primaryText,
    accent,
    bg,
    headerBg,
    surface,
    text,
    textMuted,
    marqueeBg,
    marqueeText,
    chatHeaderBg,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const theme_colors = currentColorsSnapshot();
      await onSaveConfig({
        brand_color: primary,
        theme_colors,
        ...(heroImageUrl.trim() ? { hero_image_url: heroImageUrl.trim() } : {}),
        ...(marqueeCopy.trim() ? { marquee_text: marqueeCopy.trim() } : {}),
      });
      setStatus({
        type: 'success',
        message: 'Colores y tema visual aplicados en el sitio público y guardados en Cloudflare D1.',
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al guardar los colores.',
      });
    } finally {
      setSaving(false);
    }
  };

  const openSaveNewModal = () => {
    setNewTemaName('');
    setNewTemaError(null);
    setSaveNewModalOpen(true);
  };

  const handleCreateNewTema = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = newTemaName.trim().replace(/\s+/g, ' ');
    if (cleanedName.length < 2 || cleanedName.length > 60) {
      setNewTemaError('Ingresa un nombre entre 2 y 60 caracteres.');
      return;
    }
    if (!authToken) {
      setNewTemaError('Debes iniciar sesión como administrador para guardar temas nuevos.');
      return;
    }

    setSavingNewTema(true);
    setNewTemaError(null);
    try {
      const res = await fetch('/api/admin/temas', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          nombre: cleanedName,
          config: {
            colors: currentColorsSnapshot(),
            hero_image_url: heroImageUrl.trim(),
            marquee_text: marqueeCopy.trim(),
          },
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        tema?: TemaRecord;
        error?: string;
      };
      if (!res.ok || !data.tema) {
        setNewTemaError(data.error || 'No se pudo guardar el tema nuevo.');
        return;
      }

      const createdTema = data.tema;
      const reloaded = await fetchTemas();
      if (!reloaded) {
        setTemas((prev) => [...prev, createdTema]);
      }
      setSelectedTemaId(createdTema.id);
      setSaveNewModalOpen(false);
      setNewTemaName('');
      setStatus({
        type: 'success',
        message: `Tema personalizado "${createdTema.nombre}" guardado en D1 y seleccionado.`,
      });
    } catch (err) {
      setNewTemaError(err instanceof Error ? err.message : 'Error al conectar con el servidor.');
    } finally {
      setSavingNewTema(false);
    }
  };

  const openEditModal = () => {
    if (!selectedTema || selectedTema.es_personalizado !== 1) return;
    setEditTemaName(selectedTema.nombre);
    setEditTemaError(null);
    setEditModalOpen(true);
  };

  const handleUpdateCustomTema = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTema || selectedTema.es_personalizado !== 1) return;
    const cleanedName = editTemaName.trim().replace(/\s+/g, ' ');
    if (cleanedName.length < 2 || cleanedName.length > 60) {
      setEditTemaError('Ingresa un nombre entre 2 y 60 caracteres.');
      return;
    }
    if (!authToken) {
      setEditTemaError('Debes iniciar sesión como administrador para editar temas.');
      return;
    }

    setUpdatingTema(true);
    setEditTemaError(null);
    try {
      const res = await fetch('/api/admin/temas', {
        method: 'PUT',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          id: selectedTema.id,
          nombre: cleanedName,
          config: {
            colors: currentColorsSnapshot(),
            hero_image_url: heroImageUrl.trim(),
            marquee_text: marqueeCopy.trim(),
          },
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        tema?: TemaRecord;
        error?: string;
      };
      if (!res.ok || !data.tema) {
        setEditTemaError(data.error || 'No se pudo actualizar el tema.');
        return;
      }

      const updatedTema = data.tema;
      const reloaded = await fetchTemas();
      if (!reloaded) {
        setTemas((prev) => prev.map((t) => (t.id === updatedTema.id ? updatedTema : t)));
      }
      setSelectedTemaId(updatedTema.id);
      setEditModalOpen(false);
      setStatus({
        type: 'success',
        message: `Tema personalizado "${updatedTema.nombre}" actualizado en D1 con los valores actuales.`,
      });
    } catch (err) {
      setEditTemaError(err instanceof Error ? err.message : 'Error al conectar con el servidor.');
    } finally {
      setUpdatingTema(false);
    }
  };

  const handleDeleteTema = async (temaId: number) => {
    const target = temas.find((t) => t.id === temaId);
    if (!target || target.es_personalizado !== 1) return;
    if (!authToken) {
      setStatus({
        type: 'error',
        message: 'Debes iniciar sesión como administrador para eliminar temas.',
      });
      return;
    }

    setDeletingTema(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/admin/temas?id=${encodeURIComponent(String(temaId))}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setStatus({
          type: 'error',
          message: data.error || 'No se pudo eliminar el tema seleccionado.',
        });
        return;
      }

      const reloaded = await fetchTemas();
      const nextList = reloaded || temas.filter((t) => t.id !== temaId);
      if (!reloaded) {
        setTemas(nextList);
      }
      setConfirmDeleteId(null);

      if (selectedTemaId === temaId) {
        const fallback = nextList.find((t) => t.es_personalizado === 0) || nextList[0] || null;
        if (fallback) {
          setSelectedTemaId(fallback.id);
          applyPalette(fallback.config.colors);
        } else {
          setSelectedTemaId(null);
        }
      }

      setStatus({
        type: 'success',
        message: `Tema personalizado "${target.nombre}" eliminado correctamente.`,
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al eliminar el tema.',
      });
    } finally {
      setDeletingTema(false);
    }
  };

  const previewHeroImage = getSafePreviewImageUrl(heroImageUrl);
  const brandInitials = (config.brand_name || 'PT')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs p-5 sm:p-6">
        {/* Cabecera y selector de temas */}
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 mb-5 pb-4 border-b border-zinc-100">
          <div>
            <h3 className="text-lg font-bold text-zinc-900">
              Sistema de Temas y Colores Dinámicos
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Ajusta la paleta en tiempo real y visualiza los cambios en la vista previa antes de
              guardar en Cloudflare D1.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <select
              aria-label="Seleccionar tema visual"
              value={selectedTemaId ?? ''}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                const found = temas.find((t) => t.id === nextId);
                if (found) applyTema(found);
              }}
              disabled={loadingTemas}
              className="px-3 py-1.5 text-xs font-semibold bg-zinc-50 border border-zinc-200 text-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/10"
            >
              <option value="" disabled>
                {loadingTemas ? 'Cargando temas...' : 'Selecciona un tema'}
              </option>
              {baseTemas.length > 0 && (
                <optgroup label="Temas predefinidos (protegidos)">
                  {baseTemas.map((tema) => (
                    <option key={tema.id} value={tema.id}>
                      {tema.nombre}
                    </option>
                  ))}
                </optgroup>
              )}
              {customTemas.length > 0 && (
                <optgroup label="Temas personalizados">
                  {customTemas.map((tema) => (
                    <option key={tema.id} value={tema.id}>
                      ★ {tema.nombre}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            {isSelectedCustom && selectedTema ? (
              <>
                <button
                  type="button"
                  onClick={openEditModal}
                  disabled={updatingTema || deletingTema}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border border-zinc-200 rounded-xl transition-colors disabled:opacity-50"
                  title={`Editar tema personalizado "${selectedTema.nombre}"`}
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  Editar tema
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedTema.id)}
                  disabled={deletingTema || updatingTema}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl transition-colors disabled:opacity-50"
                  title={`Eliminar tema personalizado "${selectedTema.nombre}"`}
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Eliminar
                </button>
              </>
            ) : (
              selectedTema && (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium bg-zinc-100 text-zinc-600 border border-zinc-200 rounded-xl"
                  title="Los temas base no se pueden editar ni eliminar; usa 'Guardar como tema nuevo' para crear una variante editable."
                >
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Tema base protegido
                </span>
              )
            )}
          </div>
        </div>

        {/* Confirmación en línea para eliminar tema personalizado */}
        {confirmDeleteId !== null && selectedTema && selectedTema.id === confirmDeleteId && (
          <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              ¿Eliminar definitivamente el tema personalizado{' '}
              <strong>&ldquo;{selectedTema.nombre}&rdquo;</strong>? Los temas predefinidos del
              sistema no se ven afectados.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                disabled={deletingTema}
                className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-zinc-700 hover:bg-zinc-50 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteTema(selectedTema.id)}
                disabled={deletingTema}
                className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold disabled:opacity-50"
              >
                {deletingTema ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
            </div>
          </div>
        )}

        {/* Accesos rápidos de temas */}
        <div className="flex items-center gap-2 flex-wrap mb-5">
          {temas.map((tema) => {
            const isSelected = tema.id === selectedTemaId;
            return (
              <button
                key={tema.id}
                type="button"
                onClick={() => applyTema(tema)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors ${
                  isSelected
                    ? 'bg-zinc-900 border-zinc-900 text-white'
                    : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700 border-zinc-200'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                  style={{ backgroundColor: tema.config.colors.primary }}
                  aria-hidden="true"
                />
                <span>{tema.nombre}</span>
                {tema.es_personalizado === 1 && (
                  <span
                    className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${
                      isSelected
                        ? 'bg-white/15 text-white border-white/25'
                        : 'bg-white text-zinc-700 border-zinc-300'
                    }`}
                  >
                    Propio
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {status && (
          <div
            className={`mb-5 p-3.5 rounded-xl text-xs font-medium border ${
              status.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {status.message}
          </div>
        )}

        {/* Layout lado a lado: Editor (izq) + Vista Previa en Vivo (der) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Columna Editor */}
          <form onSubmit={handleSave} className="xl:col-span-7 space-y-5">
            {/* 1. Color Primario */}
            <section className="p-4 bg-zinc-50/90 rounded-2xl border border-zinc-200/90 space-y-3">
              <div>
                <h4 className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
                  1. Color Primario
                </h4>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Botones principales, insignia/círculo del logo y botón flotante del Asistente.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <ColorField
                  label="Primario"
                  hint="Botones y emblema logo"
                  value={primary}
                  onChange={setPrimary}
                />
                <ColorField
                  label="Texto en botones"
                  hint="Contraste sobre primario"
                  value={primaryText}
                  onChange={setPrimaryText}
                />
                <ColorField
                  label="Botón Asistente"
                  hint="Cabecera y burbuja chat"
                  value={chatHeaderBg}
                  onChange={setChatHeaderBg}
                />
              </div>
            </section>

            {/* 2. Color Secundario */}
            <section className="p-4 bg-zinc-50/90 rounded-2xl border border-zinc-200/90 space-y-3">
              <div>
                <h4 className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
                  2. Color Secundario
                </h4>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Etiquetas destacadas, iconos de acento y cinta superior de anuncios (marquee).
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                <ColorField
                  label="Acento e iconos"
                  hint="Etiquetas y detalles"
                  value={accent}
                  onChange={setAccent}
                />
                <ColorField
                  label="Fondo Marquee"
                  hint="Cinta de anuncios"
                  value={marqueeBg}
                  onChange={setMarqueeBg}
                />
                <ColorField
                  label="Texto Marquee"
                  hint="Letra en cinta"
                  value={marqueeText}
                  onChange={setMarqueeText}
                />
              </div>
            </section>

            {/* 3. Color de Fondo y Tarjetas */}
            <section className="p-4 bg-zinc-50/90 rounded-2xl border border-zinc-200/90 space-y-3">
              <div>
                <h4 className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
                  3. Color de Fondo y Tarjetas
                </h4>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Fondo general del sitio, barra superior flotante y tarjetas de datos.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                <ColorField
                  label="Fondo del sitio"
                  hint="Secciones principales"
                  value={bg}
                  onChange={setBg}
                />
                <ColorField
                  label="Barra superior"
                  hint="Menú de navegación"
                  value={headerBg}
                  onChange={setHeaderBg}
                />
                <ColorField
                  label="Tarjetas"
                  hint="Superficies y pie"
                  value={surface}
                  onChange={setSurface}
                />
              </div>
            </section>

            {/* 4. Color de Textos + Contenidos */}
            <section className="p-4 bg-zinc-50/90 rounded-2xl border border-zinc-200/90 space-y-4">
              <div>
                <h4 className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
                  4. Color de Textos y Portada
                </h4>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Controla la legibilidad de títulos y párrafos (el texto dentro de los botones se
                  ajusta en la sección 1).
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <ColorField
                  label="Texto principal"
                  hint="Títulos y cuerpo"
                  value={text}
                  onChange={setText}
                />
                <ColorField
                  label="Texto secundario"
                  hint="Subtítulos y etiquetas"
                  value={textMuted}
                  onChange={setTextMuted}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-zinc-200/70">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Texto cinta superior (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={marqueeCopy}
                    onChange={(e) => setMarqueeCopy(e.target.value)}
                    placeholder="Preventa Exclusiva · Parcelas desde 5.000 m²"
                    className="w-full px-3 py-2 text-xs bg-white border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/10"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Imagen de fondo / portada (URL opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={heroImageUrl}
                    onChange={(e) => setHeroImageUrl(e.target.value)}
                    placeholder="https://... o /ruta/imagen.jpg"
                    className="w-full px-3 py-2 text-xs bg-white border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/10"
                  />
                </div>
              </div>
            </section>

            {/* Botones de acción */}
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={openSaveNewModal}
                disabled={saving || savingNewTema}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-300 text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition-all disabled:opacity-50"
              >
                <BookmarkPlus className="w-4 h-4 text-zinc-700" aria-hidden="true" />
                Guardar como tema nuevo
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition-all disabled:opacity-50"
              >
                {saving ? 'Guardando en D1...' : 'Guardar Colores en D1'}
              </button>
            </div>
          </form>

          {/* Columna Vista Previa en Vivo (Sticky en desktop) */}
          <aside className="xl:col-span-5 xl:sticky xl:top-6 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
                  Vista Previa en Vivo
                </h4>
                <p className="text-[11px] text-zinc-500">
                  Refleja al instante cada cambio antes de guardar.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-zinc-600 bg-zinc-100 border border-zinc-200 px-2.5 py-1 rounded-full">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: accent }}
                  aria-hidden="true"
                />
                Tiempo real
              </span>
            </div>

            <div
              className="rounded-2xl border border-zinc-300/80 overflow-hidden shadow-md"
              style={{ backgroundColor: bg, color: text }}
            >
              {/* Marquee */}
              <div
                className="h-7 px-3 flex items-center text-[10px] font-medium whitespace-nowrap overflow-hidden"
                style={{ backgroundColor: marqueeBg, color: marqueeText }}
              >
                <span className="truncate">
                  {marqueeCopy.trim() ||
                    'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual'}
                </span>
              </div>

              {/* Área Hero + Navbar flotante */}
              <div
                className="relative px-4 pt-3 pb-5 bg-cover bg-center"
                style={{
                  backgroundColor: bg,
                  backgroundImage: previewHeroImage
                    ? `linear-gradient(to bottom, rgba(0,0,0,0.45), rgba(0,0,0,0.68)), url("${previewHeroImage}")`
                    : `linear-gradient(135deg, ${primary}22 0%, ${bg} 58%, ${accent}1A 100%)`,
                }}
              >
                {/* Barra de navegación */}
                <div
                  className="h-10 rounded-full px-3 flex items-center justify-between shadow-sm border border-black/5 mb-5"
                  style={{ backgroundColor: headerBg, color: text }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                      style={{ backgroundColor: primary, color: primaryText }}
                    >
                      {brandInitials || 'PT'}
                    </span>
                    <span className="text-[11px] font-bold truncate">
                      {config.brand_name || 'Parcelas Trawün'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline text-[10px]" style={{ color: textMuted }}>
                      Plano
                    </span>
                    <span
                      className="px-2.5 py-1 rounded-full text-[10px] font-semibold"
                      style={{ backgroundColor: primary, color: primaryText }}
                    >
                      Mi GPS
                    </span>
                  </div>
                </div>

                {/* Bloque de portada */}
                <div className="space-y-2.5">
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border"
                    style={{
                      backgroundColor: previewHeroImage ? 'rgba(255,255,255,0.16)' : `${accent}20`,
                      color: previewHeroImage ? '#FFFFFF' : accent,
                      borderColor: previewHeroImage ? 'rgba(255,255,255,0.28)' : `${accent}44`,
                    }}
                  >
                    <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                    Rol propio individual
                  </span>
                  <h5
                    className="text-base font-bold leading-snug tracking-tight"
                    style={{ color: previewHeroImage ? '#FFFFFF' : text }}
                  >
                    {config.brand_name || 'Parcelas Trawün'}
                  </h5>
                  <p
                    className="text-[11px] leading-relaxed line-clamp-2"
                    style={{ color: previewHeroImage ? 'rgba(255,255,255,0.86)' : textMuted }}
                  >
                    {config.brand_subtitle ||
                      'Naturaleza, plusvalía y documentación legal lista para escriturar.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span
                      className="px-3.5 py-1.5 rounded-full text-[11px] font-semibold shadow-sm"
                      style={{ backgroundColor: primary, color: primaryText }}
                    >
                      Explorar plano
                    </span>
                    <span
                      className="px-3.5 py-1.5 rounded-full text-[11px] font-semibold border border-black/10"
                      style={{ backgroundColor: surface, color: text }}
                    >
                      Consultar valores
                    </span>
                  </div>
                </div>
              </div>

              {/* Tarjeta inferior de datos */}
              <div className="p-4 space-y-3" style={{ backgroundColor: bg }}>
                <div
                  className="rounded-xl p-3.5 border border-black/8 shadow-xs space-y-2"
                  style={{ backgroundColor: surface, color: text }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: accent }}
                    >
                      Respaldo Legal
                    </span>
                    <ShieldCheck
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: accent }}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-xs font-bold leading-snug">
                    Carpeta legal verificada al día
                  </p>
                  <p className="text-[11px] leading-snug" style={{ color: textMuted }}>
                    Aprobación SAG, rol individual SII y escritura inmediata.
                  </p>
                  <div className="pt-1 flex items-center justify-between text-[11px] font-semibold">
                    <span style={{ color: primary }}>Ver documentos →</span>
                    <span className="font-mono text-[10px]" style={{ color: textMuted }}>
                      5.000 m²
                    </span>
                  </div>
                </div>

                {/* Widget Flotante */}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <div
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-[10px] font-bold shadow-md"
                    style={{ backgroundColor: chatHeaderBg, color: primaryText }}
                  >
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    Asistente
                  </div>
                </div>
              </div>
            </div>

            {/* Paleta activa resumida */}
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-[10px] text-zinc-600">
              <span>Muestra rápida de paleta</span>
              <div className="flex items-center gap-1">
                {[primary, primaryText, accent, bg, headerBg, surface, text].map((swatch, idx) => (
                  <span
                    key={idx}
                    title={swatch}
                    className="w-4 h-4 rounded-md border border-black/15"
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Modal: Guardar como tema nuevo (POST) */}
      {saveNewModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-nuevo-tema-titulo"
        >
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-zinc-200 overflow-hidden">
            <div className="px-5 py-4 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookmarkPlus className="w-4 h-4 text-zinc-800" aria-hidden="true" />
                <h4 id="modal-nuevo-tema-titulo" className="text-sm font-bold text-zinc-900">
                  Guardar como tema nuevo
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSaveNewModalOpen(false)}
                disabled={savingNewTema}
                className="p-1 rounded-lg text-zinc-500 hover:text-zinc-800 hover:bg-zinc-200/60"
                aria-label="Cerrar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateNewTema} className="p-5 space-y-4">
              <p className="text-xs text-zinc-600">
                Se guardará un tema personalizado independiente en D1 con todos los colores
                actuales, el texto de la cinta superior y la imagen de portada.
              </p>

              <div className="flex items-center gap-1.5" aria-hidden="true">
                {[primary, accent, bg, headerBg, surface, marqueeBg, chatHeaderBg].map(
                  (swatch, i) => (
                    <span
                      key={i}
                      className="w-6 h-6 rounded-lg border border-black/10 shadow-xs"
                      style={{ backgroundColor: swatch }}
                    />
                  )
                )}
              </div>

              <div>
                <label
                  htmlFor="nuevo-tema-nombre"
                  className="block text-xs font-semibold text-zinc-800 mb-1"
                >
                  Nombre del nuevo tema
                </label>
                <input
                  id="nuevo-tema-nombre"
                  type="text"
                  autoFocus
                  maxLength={60}
                  value={newTemaName}
                  onChange={(e) => {
                    setNewTemaName(e.target.value);
                    if (newTemaError) setNewTemaError(null);
                  }}
                  placeholder="Ej. Invierno Sureño, Verano Trawün..."
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                />
                {newTemaError && (
                  <p className="mt-1.5 text-xs font-medium text-rose-700">{newTemaError}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSaveNewModalOpen(false)}
                  disabled={savingNewTema}
                  className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-xl transition-colors disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingNewTema}
                  className="px-4 py-2 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-xl shadow-xs transition-colors disabled:opacity-50"
                >
                  {savingNewTema ? 'Guardando...' : 'Confirmar y guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Editar tema personalizado (PUT) */}
      {editModalOpen && selectedTema && selectedTema.es_personalizado === 1 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-editar-tema-titulo"
        >
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-zinc-200 overflow-hidden">
            <div className="px-5 py-4 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-zinc-800" aria-hidden="true" />
                <h4 id="modal-editar-tema-titulo" className="text-sm font-bold text-zinc-900">
                  Editar tema personalizado
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                disabled={updatingTema}
                className="p-1 rounded-lg text-zinc-500 hover:text-zinc-800 hover:bg-zinc-200/60"
                aria-label="Cerrar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateCustomTema} className="p-5 space-y-4">
              <p className="text-xs text-zinc-600">
                Se actualizará el nombre y se guardará en este tema la paleta de colores, texto de
                cinta y portada que tienes actualmente en pantalla.
              </p>

              <div className="flex items-center gap-1.5" aria-hidden="true">
                {[primary, accent, bg, headerBg, surface, marqueeBg, chatHeaderBg].map(
                  (swatch, i) => (
                    <span
                      key={i}
                      className="w-6 h-6 rounded-lg border border-black/10 shadow-xs"
                      style={{ backgroundColor: swatch }}
                    />
                  )
                )}
              </div>

              <div>
                <label
                  htmlFor="editar-tema-nombre"
                  className="block text-xs font-semibold text-zinc-800 mb-1"
                >
                  Nombre del tema
                </label>
                <input
                  id="editar-tema-nombre"
                  type="text"
                  autoFocus
                  maxLength={60}
                  value={editTemaName}
                  onChange={(e) => {
                    setEditTemaName(e.target.value);
                    if (editTemaError) setEditTemaError(null);
                  }}
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                />
                {editTemaError && (
                  <p className="mt-1.5 text-xs font-medium text-rose-700">{editTemaError}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  disabled={updatingTema}
                  className="px-4 py-2 text-xs font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-xl transition-colors disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={updatingTema}
                  className="px-4 py-2 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-xl shadow-xs transition-colors disabled:opacity-50"
                >
                  {updatingTema ? 'Actualizando...' : 'Actualizar tema'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
