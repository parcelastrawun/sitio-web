import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { Camera, Crosshair, Layers, LocateFixed } from 'lucide-react';
import { AdminAuthModal, type AdminUser } from './components/AdminAuthModal';
import { AmuleyLogo } from './components/AmuleyLogo';
import { AvancesObraSection } from './components/AvancesObraSection';
import { CarpetaLegalSection } from './components/CarpetaLegalSection';
const ComparadorLotesModal = lazy(() => import('./components/ComparadorLotesModal').then(m => ({ default: m.ComparadorLotesModal })));
import { CompareBar } from './components/CompareBar';
import { ConfianzaPagoSection } from './components/ConfianzaPagoSection';
import { ContactSection } from './components/ContactSection';
const CotizacionPdfModal = lazy(() => import('./components/CotizacionPdfModal').then(m => ({ default: m.CotizacionPdfModal })));
import { EntornoFilterStrip } from './components/EntornoFilterStrip';
const EquipoAdminView = lazy(() => import('./components/EquipoAdminView').then(m => ({ default: m.EquipoAdminView })));
import { FullscreenLotRail } from './components/FullscreenLotRail';
import { HeroSection } from './components/HeroSection';
import { MapLibreMap, type BaseLayerMode, type UserGpsPosition } from './components/MapLibreMap';
import { LocationSection } from './components/LocationSection';
const LogoDownloadModal = lazy(() => import('./components/LogoDownloadModal').then(m => ({ default: m.LogoDownloadModal })));
import { OfflineFieldModal } from './components/OfflineFieldModal';
import { ParcelTableSection } from './components/ParcelTableSection';
import { ParcelMapPopup } from './components/ParcelMapPopup';
import { QuickGuideModal } from './components/QuickGuideModal';
import { TopMarqueeStrip } from './components/TopMarqueeStrip';
import { VideosSection } from './components/VideosSection';
import { Recorridos360Section } from './components/Recorridos360Section';
const Tour360Viewer = lazy(() => import('./components/Tour360Viewer').then(m => ({ default: m.Tour360Viewer })));
const Visor360Modal = lazy(() => import('./components/Visor360Modal').then(m => ({ default: m.Visor360Modal })));
import { AsistenteParcelas } from './components/AsistenteParcelas';
import { WhatsAppLeadModal } from './components/WhatsAppLeadModal';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  FALLBACK_AVANCES,
  FALLBACK_CONFIG,
  FALLBACK_GEOJSON,
  FALLBACK_LOTES,
} from './data/fallbackProyecto';
import type {
  AvanceObraRecord,
  DocumentoLegalRecord,
  EstadoLote,
  LegalDocSlotId,
  LoteRecord,
  ParcelaFeatureCollection,
  ProjectConfig,
  PuntoMapa360,
  TipoParcelaFilter,
  Tour360Escena,
} from './types/parcela';
import { evaluarPosicionEnLoteo } from './utils/herramientas';
import {
  computeFeatureCentroid,
  DEFAULT_DOLAR_RATE,
  DEFAULT_UF_RATE,
  formatIndicatorDate,
  normalizeEstadoLote,
  normalizeNumeroLote,
} from './utils/formatters';
import {
  readOfflineProyectoCache,
  saveOfflineProyectoCache,
  type OfflineTilePackMeta,
} from './utils/offlinePack';
import { matchesTipoParcela } from './utils/parcelFilters';
import { captureReferralFromUrl } from './utils/referral';

function normalizeLotesList(list: LoteRecord[]): LoteRecord[] {
  return list.map((l) => ({
    ...l,
    numero_lote: normalizeNumeroLote(l.numero_lote) || String(l.numero_lote ?? '').trim(),
    estado: normalizeEstadoLote(l.estado),
  }));
}

function normalizeGeoJsonCollection(
  geo: ParcelaFeatureCollection
): ParcelaFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: (geo.features || []).map((f) => {
      const rawNum = f.properties?.numero_lote;
      const normNum = normalizeNumeroLote(rawNum) || String(rawNum ?? '').trim();
      return {
        ...f,
        properties: {
          ...f.properties,
          numero_lote: normNum,
          ...(f.properties?.estado !== undefined
            ? { estado: normalizeEstadoLote(f.properties.estado) }
            : {}),
        },
      };
    }),
  };
}

const FILTER_OPTIONS: readonly ('Todos' | EstadoLote)[] = [
  'Todos',
  'Disponible',
  'Reservado',
  'Vendido',
];

function applyBrandTheme(theme?: ProjectConfig['theme_colors'], brandColor?: string) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const resolvedPrimary = theme?.primary || brandColor;
  if (resolvedPrimary) {
    root.style.setProperty('--brand-primary', resolvedPrimary);
    root.style.setProperty('--brand-color', resolvedPrimary);
  }
  if (theme) {
    if (theme.primaryText) {
      root.style.setProperty('--brand-primary-text', theme.primaryText);
      root.style.setProperty('--brand-btn-text', theme.primaryText);
    }
    if (theme.accent) root.style.setProperty('--brand-accent', theme.accent);
    if (theme.bg) root.style.setProperty('--brand-bg', theme.bg);
    if (theme.headerBg) root.style.setProperty('--header-bg', theme.headerBg);
    if (theme.surface) root.style.setProperty('--brand-surface', theme.surface);
    if (theme.text) root.style.setProperty('--brand-text', theme.text);
    if (theme.textMuted) root.style.setProperty('--brand-text-muted', theme.textMuted);
    if (theme.marqueeBg) root.style.setProperty('--marquee-bg', theme.marqueeBg);
    if (theme.marqueeText) root.style.setProperty('--marquee-text', theme.marqueeText);
    if (theme.huinchaBg) root.style.setProperty('--huincha-bg', theme.huinchaBg);
    if (theme.huinchaText) root.style.setProperty('--huincha-text', theme.huinchaText);
    if (theme.huinchaBtnBg) root.style.setProperty('--huincha-btn-bg', theme.huinchaBtnBg);
    if (theme.huinchaBtnText) root.style.setProperty('--huincha-btn-text', theme.huinchaBtnText);
    if (theme.chatHeaderBg) root.style.setProperty('--chat-header-bg', theme.chatHeaderBg);
    if (theme.visitasBtnBg) root.style.setProperty('--visitas-btn-bg', theme.visitasBtnBg);
    if (theme.visitasBtnText) root.style.setProperty('--visitas-btn-text', theme.visitasBtnText);
  }
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor && (resolvedPrimary || theme?.bg)) {
    metaThemeColor.setAttribute('content', resolvedPrimary || theme?.bg || '#FAFAF9');
  }
}

function extractBrandInitials(brandName: string): string {
  const words = String(brandName || '')
    .trim()
    .replace(/[^a-zA-ZÀ-ÿ0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'PT';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function buildDynamicSvgFaviconUrl(
  initials: string,
  bgColor: string,
  textColor: string
): string {
  const safeBg = /^#[0-9a-fA-F]{3,8}$/.test(bgColor.trim()) ? bgColor.trim() : '#2D6A4F';
  const safeFg = /^#[0-9a-fA-F]{3,8}$/.test(textColor.trim()) ? textColor.trim() : '#FFFFFF';
  const safeInitials = initials.replace(/[<>&"']/g, '').slice(0, 2) || 'PT';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${safeBg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="${safeFg}" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="28" font-weight="700" letter-spacing="-0.5">${safeInitials}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export default function App() {
  const [viewMode, setViewMode] = useState<'public' | 'admin'>('public');
  const [geojson, setGeojson] = useState<ParcelaFeatureCollection | null>(null);
  const [lotes, setLotes] = useState<LoteRecord[]>([]);
  const [avances, setAvances] = useState<AvanceObraRecord[]>(FALLBACK_AVANCES);
  const [documentosLegales, setDocumentosLegales] = useState<DocumentoLegalRecord[]>([]);
  const [config, setConfig] = useState<ProjectConfig>(FALLBACK_CONFIG);
  const [configReady, setConfigReady] = useState(false);
  const activeProyectoId = 1;
  const activeProyectoIdRef = useRef<number>(1);
  activeProyectoIdRef.current = 1;

  useEffect(() => {
    if (!configReady) return;
    applyBrandTheme(config.theme_colors, config.brand_color);
  }, [config, configReady]);

  useEffect(() => {
    if (!configReady || typeof document === 'undefined') return;
    const customLogo = (config.logo_url || '').trim();
    const bgColor = config.theme_colors?.primary || config.brand_color || '#2D6A4F';
    const textColor = config.theme_colors?.primaryText || '#FFFFFF';
    const iconHref = customLogo
      ? customLogo
      : buildDynamicSvgFaviconUrl(extractBrandInitials(config.brand_name), bgColor, textColor);

    const upsertLink = (rel: string, isSvgFallback: boolean) => {
      let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        document.head.appendChild(link);
      }
      if (rel === 'icon') {
        if (isSvgFallback) {
          link.type = 'image/svg+xml';
        } else {
          link.removeAttribute('type');
        }
      }
      link.href = iconHref;
    };

    const isSvgFallback = !customLogo;
    upsertLink('icon', isSvgFallback);
    upsertLink('apple-touch-icon', isSvgFallback);
  }, [
    configReady,
    config.logo_url,
    config.brand_name,
    config.brand_color,
    config.theme_colors?.primary,
    config.theme_colors?.primaryText,
  ]);
  const [selectedLoteNumber, setSelectedLoteNumber] = useState<string | null>('1');
  const [preselectedInquiryLote, setPreselectedInquiryLote] = useState<string | null>('1');
  const [prefilledInquiryMsg, setPrefilledInquiryMsg] = useState<{
    id: number;
    text: string;
  } | null>(null);
  const [statusFilter, setStatusFilter] = useState<'Todos' | EstadoLote>('Todos');
  const [tipoFilter, setTipoFilter] = useState<TipoParcelaFilter>('Todas');
  const [baseLayer, setBaseLayer] = useState<BaseLayerMode>('satellite');
  const [viewMode3D, setViewMode3D] = useState(false);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [indicators, setIndicators] = useState<{
    uf: { valor: number; fecha: string };
    dolar: { valor: number; fecha: string };
    fuente?: string;
  } | null>(null);

  // In-memory admin auth session (never persisted in localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  // Field GPS state
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [userPosition, setUserPosition] = useState<UserGpsPosition | null>(null);
  const [guidedLoteNumber, setGuidedLoteNumber] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // Modals & comparator state
  const [modal360Open, setModal360Open] = useState(false);
  const [showTour360Layer, setShowTour360Layer] = useState(false);
  const [activeMapPin, setActiveMapPin] = useState<PuntoMapa360 | null>(null);
  const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);
  const [activeWhatsAppLoteNumber, setActiveWhatsAppLoteNumber] = useState<string | null>(null);
  const [cotizacionModalOpen, setCotizacionModalOpen] = useState(false);
  const [activeQuoteLoteNumber, setActiveQuoteLoteNumber] = useState<string | null>(null);
  const [compareLoteNumbers, setCompareLoteNumbers] = useState<string[]>([]);
  const [comparadorOpen, setComparadorOpen] = useState(false);
  const [logoModalOpen, setLogoModalOpen] = useState(false);
  const [quickGuideOpen, setQuickGuideOpen] = useState(false);
  const [adminAuthModalOpen, setAdminAuthModalOpen] = useState(false);
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [mapPopupOpen, setMapPopupOpen] = useState(false);
  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  const [focusLoteTrigger, setFocusLoteTrigger] = useState(0);
  const logoClicksRef = useRef<number[]>([]);

  // Offline / PWA persistence state
  const isOnline = useOnlineStatus();
  const [usingOfflineCache, setUsingOfflineCache] = useState(false);
  const [offlineLastSavedAt, setOfflineLastSavedAt] = useState<string | null>(
    () => readOfflineProyectoCache(undefined, activeProyectoId)?.savedAt ?? null
  );
  const [offlineTilePack, setOfflineTilePack] = useState<OfflineTilePackMeta | null>(
    () => readOfflineProyectoCache(undefined, activeProyectoId)?.tilePack ?? null
  );

  const hydrateFromOfflineCache = useCallback((proyectoIdHint?: number): boolean => {
    const cached = readOfflineProyectoCache(
      undefined,
      proyectoIdHint ?? activeProyectoIdRef.current
    );
    if (!cached) return false;
    const normLotes = normalizeLotesList(cached.proyecto.lotes);
    const normGeo = normalizeGeoJsonCollection(cached.proyecto.geojson);
    applyBrandTheme(cached.proyecto.config.theme_colors, cached.proyecto.config.brand_color);
    setConfig(cached.proyecto.config);
    setLotes(normLotes);
    setAvances(cached.proyecto.avances);
    setDocumentosLegales(cached.proyecto.documentos_legales || []);
    setGeojson(normGeo);
    if (cached.indicadores?.uf && cached.indicadores?.dolar) {
      setIndicators(cached.indicadores);
    }
    if (normLotes.length > 0) {
      setSelectedLoteNumber((prev) =>
        prev && normLotes.some((l) => l.numero_lote === prev) ? prev : normLotes[0].numero_lote
      );
    } else {
      setSelectedLoteNumber(null);
      setMapPopupOpen(false);
    }
    document.title = `${cached.proyecto.config.brand_name} | Plano Interactivo`;
    setOfflineLastSavedAt(cached.savedAt);
    setOfflineTilePack(cached.tilePack ?? null);
    setUsingOfflineCache(true);
    setConfigReady(true);
    return true;
  }, []);

  const loadFallbackData = useCallback(async () => {
    let geo: ParcelaFeatureCollection = FALLBACK_GEOJSON;
    try {
      const staticGeoRes = await fetch('/data/amuley_parcelas.geojson', { cache: 'no-store' });
      if (staticGeoRes.ok) {
        geo = (await staticGeoRes.json()) as ParcelaFeatureCollection;
      }
    } catch {
      // Usar respaldo embebido
    }
    applyBrandTheme(FALLBACK_CONFIG.theme_colors, FALLBACK_CONFIG.brand_color);
    setConfig(FALLBACK_CONFIG);
    const normFallbackLotes = normalizeLotesList(FALLBACK_LOTES);
    setLotes(normFallbackLotes);
    setAvances(FALLBACK_AVANCES);
    const normFallbackGeo = normalizeGeoJsonCollection(geo);
    setGeojson(normFallbackGeo);
    if (normFallbackGeo.features.length > 0) {
      setFitTrigger((c) => c + 1);
    }
    setSelectedLoteNumber(normFallbackLotes[0]?.numero_lote ?? '1');
    document.title = `${FALLBACK_CONFIG.brand_name} | Plano Interactivo`;
    setConfigReady(true);
  }, []);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const hydrated = hydrateFromOfflineCache(1);
      if (!hydrated) {
        await loadFallbackData();
      }
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/proyecto', {
        cache: 'no-store',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        config?: ProjectConfig;
        lotes?: LoteRecord[];
        avances?: AvanceObraRecord[];
        documentos_legales?: DocumentoLegalRecord[];
        geojson?: ParcelaFeatureCollection | null;
      };

      const nextConfig = data.config ?? FALLBACK_CONFIG;
      const nextLotes = normalizeLotesList(
        Array.isArray(data.lotes) && data.lotes.length > 0 ? data.lotes : FALLBACK_LOTES
      );
      const nextAvances =
        Array.isArray(data.avances) && data.avances.length > 0 ? data.avances : FALLBACK_AVANCES;
      const nextDocsLegales = Array.isArray(data.documentos_legales)
        ? data.documentos_legales
        : [];

      let nextGeo = data.geojson ?? null;
      if (!nextGeo) {
        try {
          const staticGeoRes = await fetch('/data/amuley_parcelas.geojson', {
            cache: 'no-store',
          });
          if (staticGeoRes.ok) {
            nextGeo = (await staticGeoRes.json()) as ParcelaFeatureCollection;
          }
        } catch {
          nextGeo = FALLBACK_GEOJSON;
        }
      }
      const normalizedGeo = normalizeGeoJsonCollection(
        nextGeo ?? { type: 'FeatureCollection', features: [] }
      );

      applyBrandTheme(nextConfig.theme_colors, nextConfig.brand_color);
      setConfig({ ...nextConfig, id: 1 });
      setLotes(nextLotes);
      setAvances(nextAvances);
      setDocumentosLegales(nextDocsLegales);
      setGeojson(normalizedGeo);
      if (normalizedGeo.features.length > 0) {
        setFitTrigger((c) => c + 1);
      }
      setUsingOfflineCache(false);
      setConfigReady(true);
      document.title = `${nextConfig.brand_name} | Plano Interactivo`;

      const savedSnapshot = saveOfflineProyectoCache(
        {
          proyecto: {
            config: { ...nextConfig, id: 1 },
            lotes: nextLotes,
            avances: nextAvances,
            documentos_legales: nextDocsLegales,
            geojson: normalizedGeo,
          },
        },
        undefined,
        1
      );
      if (savedSnapshot) {
        setOfflineLastSavedAt(savedSnapshot.savedAt);
        setOfflineTilePack(savedSnapshot.tilePack ?? null);
      } else {
        const cachedMeta = readOfflineProyectoCache(undefined, 1);
        setOfflineLastSavedAt(cachedMeta?.savedAt ?? null);
        setOfflineTilePack(cachedMeta?.tilePack ?? null);
      }

      if (nextLotes.length > 0) {
        setSelectedLoteNumber((prev) =>
          prev && nextLotes.some((l) => l.numero_lote === prev) ? prev : nextLotes[0].numero_lote
        );
        setPreselectedInquiryLote(nextLotes[0].numero_lote);
      } else {
        setSelectedLoteNumber(null);
        setPreselectedInquiryLote('General');
      }
    } catch {
      const hydrated = hydrateFromOfflineCache(1);
      if (!hydrated) {
        await loadFallbackData();
      } else {
        setConfigReady(true);
      }
    } finally {
      setLoading(false);
    }
  }, [authToken, hydrateFromOfflineCache, loadFallbackData]);

  useEffect(() => {
    captureReferralFromUrl();
    void fetchAllData();

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const cached = readOfflineProyectoCache(undefined, activeProyectoIdRef.current);
      if (cached?.indicadores?.uf && cached?.indicadores?.dolar) {
        setIndicators(cached.indicadores);
      }
      return;
    }

    fetch('/api/indicadores', { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error('HTTP error');
        return r.json();
      })
      .then((data: any) => {
        if (data && data.uf && data.dolar) {
          const nextInd = { uf: data.uf, dolar: data.dolar, fuente: data.fuente };
          setIndicators(nextInd);
          saveOfflineProyectoCache({ indicadores: nextInd }, undefined, activeProyectoIdRef.current);
        }
      })
      .catch(() => {
        const cached = readOfflineProyectoCache(undefined, activeProyectoIdRef.current);
        if (cached?.indicadores?.uf && cached?.indicadores?.dolar) {
          setIndicators(cached.indicadores);
        }
      });
  }, [fetchAllData]);

  const ufRate = indicators?.uf?.valor ?? DEFAULT_UF_RATE;
  const dolarRate = indicators?.dolar?.valor ?? DEFAULT_DOLAR_RATE;
  const indicatorsDateLabel = formatIndicatorDate(indicators?.uf?.fecha);

  // Cleanup geolocation watcher on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  // Cerrar pop-up de mapa o salir de pantalla completa con tecla Escape
  useEffect(() => {
    if (!mapPopupOpen && !isMapFullscreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (
        comparadorOpen ||
        cotizacionModalOpen ||
        whatsappModalOpen ||
        modal360Open ||
        logoModalOpen ||
        quickGuideOpen ||
        adminAuthModalOpen ||
        offlineModalOpen
      ) {
        return;
      }
      if (mapPopupOpen) {
        setMapPopupOpen(false);
      } else if (isMapFullscreen) {
        setIsMapFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    mapPopupOpen,
    isMapFullscreen,
    comparadorOpen,
    cotizacionModalOpen,
    whatsappModalOpen,
    modal360Open,
    logoModalOpen,
    quickGuideOpen,
    adminAuthModalOpen,
    offlineModalOpen,
  ]);

  const stopGps = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsActive(false);
    setGpsError(null);
    setUserPosition(null);
    setGuidedLoteNumber(null);
  };

  const startGps = () => {
    setGpsActive(true);
    setGpsError(null);

    if (!navigator.geolocation) {
      setGpsError('Tu navegador no soporta geolocalización GPS en tiempo real.');
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError(null);
        setUserPosition({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          simulated: false,
        });
      },
      () => {
        setGpsError('No pudimos acceder a tu GPS o el permiso fue denegado.');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  };

  const handleToggleGps = () => {
    if (gpsActive) {
      stopGps();
    } else {
      startGps();
    }
  };

  const handleSimulateFieldGps = () => {
    const firstCenter = computeFeatureCentroid(geojson?.features[0]);
    setGpsActive(true);
    setGpsError(null);
    setUserPosition({
      lat: firstCenter?.[0] ?? -34.41485,
      lng: firstCenter?.[1] ?? -71.986,
      accuracy: 6,
      simulated: true,
    });
  };

  const handleToggleGuideToLote = (numeroLote: string) => {
    if (guidedLoteNumber === numeroLote) {
      setGuidedLoteNumber(null);
      return;
    }
    setGuidedLoteNumber(numeroLote);
    if (!gpsActive) {
      startGps();
    }
  };

  const handleSelectTipoFilter = (tipo: TipoParcelaFilter) => {
    setTipoFilter(tipo);
    const firstMatch = lotes.find((l) => matchesTipoParcela(l, tipo));
    if (firstMatch && !matchesTipoParcela(lotesMap.get(selectedLoteNumber ?? ''), tipo)) {
      setSelectedLoteNumber(firstMatch.numero_lote);
    }
    setFitTrigger((c) => c + 1);
  };

  const handleSelectLotFromRail = (numeroLote: string) => {
    const targetLote = lotesMap.get(numeroLote);
    if (targetLote) {
      if (statusFilter !== 'Todos' && normalizeEstadoLote(targetLote.estado) !== statusFilter) {
        setStatusFilter('Todos');
      }
      if (activeTipoFilter !== 'Todas' && !matchesTipoParcela(targetLote, activeTipoFilter)) {
        setTipoFilter('Todas');
      }
    }
    setSelectedLoteNumber(numeroLote);
    setMapPopupOpen(true);
    setFocusLoteTrigger((c) => c + 1);
  };

  const lotesMap = useMemo(
    () => new Map<string, LoteRecord>(lotes.map((l) => [l.numero_lote, l])),
    [lotes]
  );

  const activeTipoFilter = useMemo<TipoParcelaFilter>(() => {
    if (!tipoFilter || tipoFilter === 'Todas') return 'Todas';
    if (lotes.length === 0) return tipoFilter;
    const exists = lotes.some((l) => matchesTipoParcela(l, tipoFilter));
    return exists ? tipoFilter : 'Todas';
  }, [lotes, tipoFilter]);

  const selectedLote = selectedLoteNumber ? lotesMap.get(selectedLoteNumber) ?? null : null;
  const selectedFeature = geojson?.features.find(
    (f) => String(f.properties?.numero_lote ?? '').trim() === selectedLoteNumber
  );

  const compareLotes = useMemo(
    () =>
      compareLoteNumbers
        .map((num) => lotesMap.get(num))
        .filter((l): l is LoteRecord => Boolean(l)),
    [compareLoteNumbers, lotesMap]
  );

  const activeWhatsAppLote = activeWhatsAppLoteNumber
    ? lotesMap.get(activeWhatsAppLoteNumber) ?? selectedLote
    : selectedLote;

  const activeQuoteLote = activeQuoteLoteNumber
    ? lotesMap.get(activeQuoteLoteNumber) ?? selectedLote
    : selectedLote;

  const activeQuoteFeature = geojson?.features.find(
    (f) => String(f.properties?.numero_lote ?? '').trim() === activeQuoteLote?.numero_lote
  );

  const handleToggleCompareLote = useCallback((numeroLote: string) => {
    setCompareLoteNumbers((prev) => {
      if (prev.includes(numeroLote)) {
        return prev.filter((n) => n !== numeroLote);
      }
      if (prev.length >= 6) {
        return prev;
      }
      return [...prev, numeroLote];
    });
  }, []);

  const gpsEvaluation = useMemo(() => {
    if (!userPosition) return null;
    return evaluarPosicionEnLoteo(
      userPosition.lat,
      userPosition.lng,
      geojson,
      guidedLoteNumber
    );
  }, [userPosition, geojson, guidedLoteNumber]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSaveLote = async (numeroLote: string, patch: Partial<LoteRecord>) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'lote',
        proyecto_id: activeProyectoId,
        numero_lote: numeroLote,
        ...patch,
      }),
    });
    const data = (await res.json()) as { lote?: LoteRecord; error?: string };
    if (!res.ok || !data.lote || !data.lote.numero_lote) {
      throw new Error(data.error || 'Error al actualizar el lote.');
    }
    const [normalizedUpdated] = normalizeLotesList([data.lote]);
    const targetNumero = normalizeNumeroLote(normalizedUpdated.numero_lote);
    setLotes((prev) =>
      prev.map((l) =>
        normalizeNumeroLote(l.numero_lote) === targetNumero ? normalizedUpdated : l
      )
    );
  };

  const handleBatchUpdateLotes = async (
    updates: Array<{ numero_lote: string; patch: Partial<LoteRecord> }>
  ): Promise<number> => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'lotes_batch',
        proyecto_id: activeProyectoId,
        updates,
      }),
    });
    const data = (await res.json()) as {
      updatedCount?: number;
      lotes?: LoteRecord[];
      error?: string;
    };
    if (res.ok && data.lotes && Array.isArray(data.lotes)) {
      setLotes(normalizeLotesList(data.lotes));
      return data.updatedCount ?? updates.length;
    }

    if (res.status === 400 && data.error?.includes('no soportado')) {
      for (const item of updates) {
        await handleSaveLote(item.numero_lote, item.patch);
      }
      return updates.length;
    }

    throw new Error(data.error || 'Error al sincronizar actualización masiva de lotes.');
  };

  const handleSaveConfig = async (patch: Partial<ProjectConfig>) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'proyecto',
        proyecto_id: activeProyectoId,
        ...patch,
      }),
    });
    const data = (await res.json()) as { config?: ProjectConfig; error?: string };
    if (!res.ok || !data.config) {
      throw new Error(data.error || 'Error al actualizar la configuración.');
    }
    const savedCfg = data.config;
    syncProyectoConfigInState(savedCfg);
  };

  const syncProyectoConfigInState = (savedCfg: ProjectConfig) => {
    setConfig(savedCfg);
  };

  const handleUploadGeoJson = async (
    payload: ParcelaFeatureCollection,
    options?: { syncSuperficie?: boolean; pruneMissing?: boolean }
  ): Promise<number> => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'geojson',
        proyecto_id: activeProyectoId,
        geojson: payload,
        sync_superficie: Boolean(options?.syncSuperficie),
        prune_missing: Boolean(options?.pruneMissing),
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      count?: number;
      geojson?: ParcelaFeatureCollection;
      lotes?: LoteRecord[];
      centro_lat?: number;
      centro_lng?: number;
      error?: string;
      detail?: string;
    };
    if (!res.ok || !data.geojson || !data.lotes) {
      const msg = data.detail && !data.error?.includes(data.detail)
        ? `${data.error || 'Error'} (${data.detail})`
        : data.error || 'Error al procesar el archivo GeoJSON.';
      throw new Error(msg);
    }
    const normalizedGeo = normalizeGeoJsonCollection(data.geojson);
    const normalizedLotes = normalizeLotesList(data.lotes);
    setGeojson(normalizedGeo);
    setLotes(normalizedLotes);
    if (
      typeof data.centro_lat === 'number' &&
      typeof data.centro_lng === 'number' &&
      Number.isFinite(data.centro_lat) &&
      Number.isFinite(data.centro_lng)
    ) {
      setConfig((prev) => ({
        ...prev,
        centro_lat: data.centro_lat,
        centro_lng: data.centro_lng,
      }));
    }
    if (normalizedLotes.length > 0) {
      setSelectedLoteNumber(normalizedLotes[0].numero_lote);
    }
    setFitTrigger((c) => c + 1);
    return data.count ?? normalizedGeo.features.length;
  };

  const handleSaveAvance = async (payload: {
    id?: string;
    titulo: string;
    fecha: string;
    descripcion: string;
    imagen_url: string;
    orden: number;
  }) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'avance_upsert',
        proyecto_id: activeProyectoId,
        ...payload,
      }),
    });
    const data = (await res.json()) as { avances?: AvanceObraRecord[]; error?: string };
    if (!res.ok || !data.avances) {
      throw new Error(data.error || 'Error al guardar el hito.');
    }
    setAvances(data.avances);
  };

  const handleDeleteAvance = async (id: string) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'avance_delete',
        proyecto_id: activeProyectoId,
        id,
      }),
    });
    const data = (await res.json()) as { avances?: AvanceObraRecord[]; error?: string };
    if (!res.ok || !data.avances) {
      throw new Error(data.error || 'Error al eliminar el hito.');
    }
    setAvances(data.avances);
  };

  const handleUploadAvanceMedia = async (file: File): Promise<string> => {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64Data = btoa(binary);

    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'avance_upload_media',
        proyecto_id: activeProyectoId,
        filename: file.name,
        contentType: file.type || 'image/jpeg',
        base64Data,
      }),
    });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error || 'Error al subir la fotografía.');
    }
    return data.url;
  };

  const handleUploadHeroVideo = async (file: File): Promise<string> => {
    const isMp4 =
      file.type === 'video/mp4' || file.name.toLowerCase().endsWith('.mp4');
    if (!isMp4) {
      throw new Error('Selecciona un archivo de video en formato MP4 (H.264).');
    }
    if (file.size > 15 * 1024 * 1024) {
      throw new Error('El clip MP4 supera el máximo recomendado de 15 MB para portada web.');
    }
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const base64Data = btoa(binary);

    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'hero_upload_video',
        proyecto_id: activeProyectoId,
        filename: file.name,
        contentType: 'video/mp4',
        base64Data,
      }),
    });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error || 'Error al subir el video MP4 a R2.');
    }
    return data.url;
  };

  const handleUploadLegalDoc = async (payload: {
    tipo_doc: LegalDocSlotId;
    filename: string;
    base64Data: string;
    fecha_emision: string;
  }) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'legal_doc_upload',
        proyecto_id: activeProyectoId,
        ...payload,
      }),
    });
    const data = (await res.json()) as {
      documentos_legales?: DocumentoLegalRecord[];
      error?: string;
    };
    if (!res.ok || !data.documentos_legales) {
      throw new Error(data.error || 'Error al subir el documento legal.');
    }
    setDocumentosLegales(data.documentos_legales);
  };

  const handleDeleteLegalDoc = async (tipo_doc: LegalDocSlotId) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'legal_doc_delete',
        proyecto_id: activeProyectoId,
        tipo_doc,
      }),
    });
    const data = (await res.json()) as {
      documentos_legales?: DocumentoLegalRecord[];
      error?: string;
    };
    if (!res.ok || !data.documentos_legales) {
      throw new Error(data.error || 'Error al eliminar el documento legal.');
    }
    setDocumentosLegales(data.documentos_legales);
  };

  const handleLogout = useCallback(() => {
    setAuthToken(null);
    setAdminUser(null);
    setViewMode('public');
  }, []);

  const handleLogoTripleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const now = Date.now();
    const recent = logoClicksRef.current.filter((ts) => now - ts < 1000);
    recent.push(now);
    logoClicksRef.current = recent;
    if (recent.length >= 3) {
      logoClicksRef.current = [];
      if (authToken && adminUser) {
        setViewMode('admin');
      } else {
        setAdminAuthModalOpen(true);
      }
    }
  };

  if (viewMode === 'admin') {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-sm text-stone-600 bg-stone-100">Cargando panel de administración...</div>}>
        <EquipoAdminView
          lotes={lotes}
          avances={avances}
          documentosLegales={documentosLegales}
          geojson={geojson}
          config={config}
          authToken={authToken}
          adminUser={adminUser}
          ufRate={ufRate}
          dolarRate={dolarRate}
          ufFecha={indicators?.uf?.fecha}
          onAuthSuccess={(token, user) => {
            setAuthToken(token);
            setAdminUser(user);
          }}
          onLogout={handleLogout}
          onBackToMap={() => setViewMode('public')}
          onSaveLote={handleSaveLote}
          onBatchUpdateLotes={handleBatchUpdateLotes}
          onSaveConfig={handleSaveConfig}
          onConfigUpdated={syncProyectoConfigInState}
          onUploadGeoJson={handleUploadGeoJson}
          onSaveAvance={handleSaveAvance}
          onDeleteAvance={handleDeleteAvance}
          onUploadAvanceMedia={handleUploadAvanceMedia}
          onUploadHeroVideo={handleUploadHeroVideo}
          onUploadLegalDoc={handleUploadLegalDoc}
          onDeleteLegalDoc={handleDeleteLegalDoc}
          onLotesUpdated={(updatedLotes) => {
            if (Array.isArray(updatedLotes) && updatedLotes.length > 0) {
              const nextLotes = normalizeLotesList(updatedLotes);
              setLotes(nextLotes);
              const savedSnapshot = saveOfflineProyectoCache(
                {
                  proyecto: {
                    config,
                    lotes: nextLotes,
                    avances,
                    documentos_legales: documentosLegales,
                    geojson: geojson ?? { type: 'FeatureCollection', features: [] },
                  },
                },
                undefined,
                1
              );
              if (savedSnapshot) {
                setOfflineLastSavedAt(savedSnapshot.savedAt);
                setOfflineTilePack(savedSnapshot.tilePack ?? null);
              }
            }
          }}
          onOpenLogoModal={() => setLogoModalOpen(true)}
        />
        <LogoDownloadModal open={logoModalOpen} onClose={() => setLogoModalOpen(false)} />
      </Suspense>
    );
  }

  if (!configReady) {
    return (
      <div
        className="min-h-screen flex flex-col bg-stone-50 text-stone-900"
        aria-busy="true"
        aria-label="Cargando proyecto"
      >
        <div className="h-8 w-full bg-stone-200/80 animate-pulse" />
        <div className="w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] max-w-6xl mx-auto mt-4 h-16 rounded-full bg-white border border-stone-200/80 shadow-sm px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-stone-200 animate-pulse" />
            <div className="h-4 w-32 rounded-full bg-stone-200 animate-pulse" />
          </div>
          <div className="hidden md:flex items-center gap-5">
            <div className="h-3 w-12 rounded-full bg-stone-200 animate-pulse" />
            <div className="h-3 w-14 rounded-full bg-stone-200 animate-pulse" />
            <div className="h-3 w-14 rounded-full bg-stone-200 animate-pulse" />
            <div className="h-3 w-16 rounded-full bg-stone-200 animate-pulse" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-24 rounded-full bg-stone-200 animate-pulse" />
            <div className="h-8 w-28 rounded-full bg-stone-300 animate-pulse" />
          </div>
        </div>
        <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-12 space-y-10">
          <div className="w-full h-[58vh] min-h-[380px] rounded-3xl bg-stone-200/75 animate-pulse flex flex-col justify-end p-8 sm:p-12 gap-4">
            <div className="h-5 w-40 rounded-full bg-stone-300/90" />
            <div className="h-10 sm:h-12 w-3/4 max-w-xl rounded-xl bg-stone-300/90" />
            <div className="h-4 w-2/3 max-w-lg rounded-lg bg-stone-300/70" />
            <div className="flex gap-3 pt-2">
              <div className="h-11 w-44 rounded-full bg-stone-300" />
              <div className="h-11 w-36 rounded-full bg-stone-100" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="h-28 rounded-2xl bg-white border border-stone-200/70 animate-pulse" />
            <div className="h-28 rounded-2xl bg-white border border-stone-200/70 animate-pulse" />
            <div className="h-28 rounded-2xl bg-white border border-stone-200/70 animate-pulse" />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col theme-bg">
      <TopMarqueeStrip text={config.marquee_text} />

      <header className="sticky top-3 z-40 w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] max-w-6xl mx-auto mt-3 rounded-full backdrop-blur-xl theme-header border border-stone-200/60 shadow-lg">
        <div className="px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="inline-flex items-center gap-1.5 sm:gap-3 shrink-0">
            <span
              onClick={handleLogoTripleClick}
              className="inline-flex items-center justify-center shrink-0 select-none cursor-default"
            >
              <AmuleyLogo
                className="w-[30px] h-[30px] sm:w-[38px] sm:h-[38px] shrink-0 text-xs sm:text-sm"
                alt={config.brand_name}
                logoUrl={config.logo_url || config.logo_data_url}
                logoDataUrl={config.logo_data_url}
                brandName={config.brand_name}
                slug={config.slug}
                brandColor={config.brand_color}
              />
            </span>
            <a
              href="#plano"
              className="font-display text-sm sm:text-base lg:text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
            >
              <span className="hidden sm:inline">{config.brand_name}</span>
              <span className="sm:hidden max-w-[105px] truncate inline-block align-bottom">
                {config.brand_name}
              </span>
            </a>
          </div>

          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium text-stone-600"
          >
            <a
              href="#plano"
              className="hover:text-stone-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Plano
            </a>
            <a
              href="#parcelas"
              className="hover:text-stone-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Valores
            </a>
            <a
              href="#avances"
              className="hover:text-stone-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Avances
            </a>
            <a
              href="#confianza"
              className="hover:text-stone-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Respaldo
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {indicators && (
              <div
                title={
                  indicators.fuente
                    ? `Fuente: ${indicators.fuente}${indicatorsDateLabel ? ` · Fecha: ${indicatorsDateLabel}` : ''}`
                    : undefined
                }
                className="hidden xl:flex items-center gap-2.5 text-xs text-stone-500 px-2 py-1"
              >
                <span>
                  UF:{' '}
                  <strong className="font-mono-nums tabular-nums text-stone-800">
                    ${indicators.uf.valor.toLocaleString('es-CL')}
                  </strong>
                </span>
                <span className="text-stone-300">|</span>
                <span>
                  USD:{' '}
                  <strong className="font-mono-nums tabular-nums text-stone-800">
                    ${indicators.dolar.valor.toLocaleString('es-CL')}
                  </strong>
                </span>
                {indicatorsDateLabel && (
                  <>
                    <span className="text-stone-300">|</span>
                    <span className="text-[11px] text-stone-400 font-mono-nums tabular-nums">
                      {indicatorsDateLabel}
                    </span>
                  </>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setQuickGuideOpen(true)}
              title="Guía rápida de uso"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium bg-stone-100/90 hover:bg-stone-200/80 text-stone-700 border border-stone-200/70 rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="hidden sm:inline">❓ Guía Rápida</span>
              <span className="sm:hidden">❓</span>
            </button>
            <button
              type="button"
              onClick={() => setOfflineModalOpen(true)}
              data-testid="open-offline-modal-btn"
              className="relative inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-medium bg-stone-900 hover:bg-stone-800 text-white rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="hidden sm:inline">📥 Modo Terreno Offline</span>
              <span className="sm:hidden">📥 Offline</span>
              {offlineTilePack && (
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--brand-accent)' }}
                  title="Paquete offline guardado en el dispositivo"
                  aria-hidden="true"
                />
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleGps}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer ${
                gpsActive
                  ? 'bg-stone-900 text-white'
                  : 'theme-btn-primary'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {gpsActive ? 'GPS Activo' : 'Mi GPS en terreno'}
              </span>
              <span className="sm:hidden">{gpsActive ? 'GPS' : 'Mi GPS'}</span>
            </button>
          </div>
        </div>
      </header>

      {(!isOnline || usingOfflineCache) && (
        <div
          role="status"
          data-testid="offline-mode-capsule"
          className="fixed top-[84px] left-1/2 -translate-x-1/2 z-40 max-w-[calc(100%-24px)] pointer-events-none"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full backdrop-blur-md bg-stone-900/88 text-stone-100 border border-white/15 shadow-lg text-xs font-medium whitespace-nowrap">
            <span>📡 Modo Sin Señal (Datos guardados en dispositivo)</span>
          </div>
        </div>
      )}

      <main className="flex-1">
        <HeroSection
          config={config}
          lotes={lotes}
          ufRate={ufRate}
          dolarRate={dolarRate}
          onScrollToMasterplan={() => scrollToSection('plano')}
          onOpenWhatsApp={() => {
            setActiveWhatsAppLoteNumber(
              selectedLote?.numero_lote ?? lotes[0]?.numero_lote ?? null
            );
            setWhatsappModalOpen(true);
          }}
        />

        <section
          id="plano"
          className="scroll-mt-16 py-12 lg:py-20 theme-bg border-b border-stone-200/70"
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
            <div
              className={
                isMapFullscreen
                  ? 'fixed inset-0 z-50 w-screen h-screen rounded-none bg-stone-200'
                  : 'relative z-0 w-full h-[82vh] min-h-[680px] sm:h-[75vh] sm:min-h-[540px] rounded-3xl overflow-hidden bg-stone-200 shadow-[0_20px_50px_-12px_rgba(28,25,23,0.12)] border border-stone-200/80'
              }
            >
              {loading && !geojson ? (
                <div className="w-full h-full flex items-center justify-center text-sm text-stone-600">
                  Cargando plano satelital y polígonos...
                </div>
              ) : (
                <MapLibreMap
                  geojson={geojson}
                  lotesMap={lotesMap}
                  selectedLoteNumber={selectedLoteNumber}
                  statusFilter={statusFilter}
                  tipoFilter={activeTipoFilter}
                  baseLayer={baseLayer}
                  viewMode3D={viewMode3D}
                  fitTrigger={fitTrigger}
                  focusLoteTrigger={focusLoteTrigger}
                  isFullscreen={isMapFullscreen}
                  ufRate={ufRate}
                  userPosition={userPosition}
                  guidedLoteNumber={guidedLoteNumber}
                  centroLat={config.centro_lat}
                  centroLng={config.centro_lng}
                  puntosMapa360={config.contenido_web?.puntos_mapa_360 ?? []}
                  showTour360Layer={showTour360Layer}
                  onSelectPuntoMapa360={(pin) => setActiveMapPin(pin)}
                  onSelectLote={(num) => {
                    setSelectedLoteNumber(num);
                    setMapPopupOpen(true);
                    setFocusLoteTrigger((c) => c + 1);
                  }}
                />
              )}

              {/* Floating Pill Controls */}
              <div className="absolute top-4 inset-x-4 z-[900] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <div className="pointer-events-auto inline-flex items-center gap-1 p-1 rounded-full backdrop-blur-md bg-stone-900/75 text-white border border-white/15 shadow-lg">
                  <button
                    type="button"
                    onClick={() => setViewMode3D((prev) => !prev)}
                    aria-pressed={viewMode3D}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer ${
                      viewMode3D
                        ? 'theme-btn-primary shadow-xs'
                        : 'text-white/90 hover:bg-white/15'
                    }`}
                  >
                    {viewMode3D ? '🗺️ Vista 2D Plano' : '🏔️ Vista 3D Relieve'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsMapFullscreen((prev) => !prev)}
                    aria-pressed={isMapFullscreen}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer ${
                      isMapFullscreen
                        ? 'bg-white text-stone-900'
                        : 'text-white/90 hover:bg-white/15'
                    }`}
                  >
                    {isMapFullscreen ? '✕ Salir de Pantalla Completa' : '⛶ Ampliar Mapa'}
                  </button>
                </div>

                <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                  <div className="hidden sm:inline-flex items-center gap-1 p-1 rounded-full backdrop-blur-md bg-white/90 text-stone-800 border border-white/60 shadow-lg">
                    {FILTER_OPTIONS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setStatusFilter(option)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer ${
                          statusFilter === option
                            ? 'bg-stone-900 text-white'
                            : 'text-stone-700 hover:bg-stone-200/60'
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 rounded-full backdrop-blur-md bg-white/90 text-stone-800 border border-white/60 shadow-lg">
                    <button
                      type="button"
                      onClick={() =>
                        setBaseLayer((prev) => (prev === 'satellite' ? 'street' : 'satellite'))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-200/60 rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-stone-600" aria-hidden="true" />
                      <span>{baseLayer === 'satellite' ? 'Satélite' : 'Mapa Vial'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFitTrigger((c) => c + 1)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-200/60 rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5 text-stone-600" aria-hidden="true" />
                      <span>Centrar</span>
                    </button>

                    {(config.contenido_web?.puntos_mapa_360?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowTour360Layer((prev) => !prev)}
                        aria-pressed={showTour360Layer}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer ${
                          showTour360Layer
                            ? 'theme-btn-primary shadow-xs'
                            : 'text-stone-800 hover:bg-stone-200/60'
                        }`}
                      >
                        <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Capa Tour 360°</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {(gpsActive || gpsError) && (
                <div
                  className={`absolute top-28 sm:top-16 right-3 z-[920] max-w-[calc(100%-24px)] sm:max-w-xs backdrop-blur-md bg-white/92 text-stone-800 border border-white/60 rounded-2xl shadow-lg px-4 py-2.5 text-xs space-y-1 ${
                    isMapFullscreen ? 'sm:right-28' : 'sm:right-4'
                  }`}
                >
                  {gpsError ? (
                    <div className="space-y-1.5">
                      <p className="text-amber-900 font-medium">{gpsError}</p>
                      <button
                        type="button"
                        onClick={handleSimulateFieldGps}
                        className="text-xs font-semibold theme-link-primary underline underline-offset-4 cursor-pointer"
                      >
                        Probar con posición simulada en terreno
                      </button>
                    </div>
                  ) : userPosition && gpsEvaluation ? (
                    <>
                      <p className="font-semibold text-stone-900" data-testid="gps-status-text">
                        {gpsEvaluation.insideLote
                          ? `Estás dentro de Parcela #${gpsEvaluation.insideLote}`
                          : gpsEvaluation.nearestLote && gpsEvaluation.distanceMeters !== null
                          ? `A ${gpsEvaluation.distanceMeters} m dirección ${gpsEvaluation.compassLabel} de Parcela #${gpsEvaluation.nearestLote}`
                          : 'GPS activo en terreno'}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono-nums tabular-nums text-[11px] text-stone-500">
                          {userPosition.lat.toFixed(5)}, {userPosition.lng.toFixed(5)} · ±
                          {Math.round(userPosition.accuracy)} m
                        </p>
                        {gpsEvaluation.insideLote && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLoteNumber(gpsEvaluation.insideLote);
                              setMapPopupOpen(true);
                            }}
                            className="text-[11px] font-semibold theme-link-primary hover:underline whitespace-nowrap cursor-pointer"
                          >
                            Ver ficha
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-stone-600">Obteniendo señal GPS de alta precisión...</p>
                  )}
                </div>
              )}

              <ParcelMapPopup
                key={selectedLote?.numero_lote ?? 'none'}
                open={mapPopupOpen}
                lote={selectedLote}
                lotes={lotes}
                feature={selectedFeature}
                config={config}
                compareLoteNumbers={compareLoteNumbers}
                guidedLoteNumber={guidedLoteNumber}
                ufRate={ufRate}
                dolarRate={dolarRate}
                onClose={() => setMapPopupOpen(false)}
                onToggleCompareLote={handleToggleCompareLote}
                onOpenComparator={() => setComparadorOpen(true)}
                onOpenCotizacionPdf={() => {
                  if (selectedLote) {
                    setActiveQuoteLoteNumber(selectedLote.numero_lote);
                    setCotizacionModalOpen(true);
                  }
                }}
                onOpenWhatsAppModal={() => {
                  setActiveWhatsAppLoteNumber(selectedLote?.numero_lote ?? null);
                  setWhatsappModalOpen(true);
                }}
                onOpen360={() => setModal360Open(true)}
                onToggleGuideToLote={handleToggleGuideToLote}
                onScrollToContactForm={(num, prefillMessage) => {
                  setMapPopupOpen(false);
                  setIsMapFullscreen(false);
                  setPreselectedInquiryLote(num);
                  if (prefillMessage) {
                    setPrefilledInquiryMsg({ id: Date.now(), text: prefillMessage });
                  }
                  scrollToSection('visita');
                }}
              />

              {/* Fullscreen Right Floating Lot Rail */}
              <FullscreenLotRail
                open={isMapFullscreen}
                lotes={lotes}
                selectedLoteNumber={selectedLoteNumber}
                onSelectLote={handleSelectLotFromRail}
              />

              {/* Legend Pill */}
              <div
                className={`absolute bottom-11 sm:bottom-4 left-3 sm:left-4 z-[900] backdrop-blur-md bg-white/90 text-stone-800 border border-white/60 shadow-lg px-3 sm:px-4 py-1.5 sm:py-2 rounded-full items-center gap-2.5 sm:gap-4 text-[11px] sm:text-xs font-medium ${
                  mapPopupOpen || compareLoteNumbers.length > 0 ? 'hidden sm:flex' : 'flex'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" aria-hidden="true" />
                  <span>Disponible</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#EAB308]" aria-hidden="true" />
                  <span>Reservada</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" aria-hidden="true" />
                  <span>Vendida</span>
                </span>
              </div>

              {error && (
                <div className="absolute top-16 left-4 right-4 z-[900] p-3 rounded-2xl bg-red-50/95 backdrop-blur-md border border-red-200 text-xs text-red-800">
                  {error}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 1. Filtros rápidos por Tipo de Parcela ("Elige tu entorno") */}
        <EntornoFilterStrip
          lotes={lotes}
          selectedTipo={activeTipoFilter}
          onSelectTipo={handleSelectTipoFilter}
        />

        {/* Tabla de Inventario sincronizada con filtro */}
        <ParcelTableSection
          lotes={lotes}
          selectedLoteNumber={selectedLoteNumber}
          tipoFilter={activeTipoFilter}
          ufRate={ufRate}
          dolarRate={dolarRate}
          onResetTipoFilter={() => handleSelectTipoFilter('Todas')}
          onSelectLoteAndFocusMap={(num) => {
            setSelectedLoteNumber(num);
            setMapPopupOpen(true);
            setFocusLoteTrigger((c) => c + 1);
            scrollToSection('plano');
          }}
        />

        {/* 2. Bitácora Visual "Avance de Obra y Urbanización" */}
        <AvancesObraSection avances={avances} config={config} />

        {/* Videos Promocionales y Recorridos (YouTube) - 100% condicional */}
        <VideosSection
          videos={config.videos_promocionales}
          brandName={config.brand_name}
          comuna={config.comuna}
          titulo={config.contenido_web?.videos_titulo}
          bajada={config.contenido_web?.videos_bajada}
        />

        {/* Recorridos Virtuales 360° por Colecciones */}
        <Recorridos360Section
          recorridos={config.contenido_web?.recorridos_360}
          brandName={config.brand_name}
          titulo={config.contenido_web?.recorridos_360_titulo}
          bajada={config.contenido_web?.recorridos_360_bajada}
        />

        {/* 3. Bloque de Confianza y Formas de Pago ("Compra con tranquilidad") */}
        <ConfianzaPagoSection config={config} onScheduleVisit={() => scrollToSection('visita')} />

        {/* 4. Carpeta Legal y Respaldo Jurídico (7 Documentos DL 3.516) */}
        <CarpetaLegalSection
          documentosLegales={documentosLegales}
          config={config}
          authToken={authToken}
          onScheduleVisit={() => scrollToSection('visita')}
        />

        {/* Entorno y Conectividad */}
        <LocationSection config={config} puntosInteres={config.puntos_interes} />

        {/* Formulario de Contacto y Visita */}
        <ContactSection
          lotes={lotes}
          preselectedLote={preselectedInquiryLote}
          prefilledMessage={prefilledInquiryMsg}
          config={config}
        />
      </main>

      <footer className="border-t border-stone-200/70 theme-surface py-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs theme-text-muted">
          <div className="inline-flex items-center gap-2.5">
            <AmuleyLogo
              className="w-8 h-8 shrink-0 text-xs"
              alt={config.brand_name}
              logoUrl={config.logo_url || config.logo_data_url}
              logoDataUrl={config.logo_data_url}
              brandName={config.brand_name}
              slug={config.slug}
              brandColor={config.brand_color}
            />
            <div>
              <p className="font-medium" style={{ color: 'var(--brand-text)' }}>
                © {new Date().getFullYear()} {config.brand_name}. Todos los derechos reservados.
              </p>
              <p className="text-[11px] theme-text-muted">
                {[config.comuna?.trim(), config.sector?.trim() ? `Sector ${config.sector.trim()}` : '', 'Chile']
                  .filter(Boolean)
                  .join(' · ') || config.brand_subtitle}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <a href="#plano" className="hover:text-stone-900 transition-colors">
              Plano Satelital
            </a>
            <a href="#avances" className="hover:text-stone-900 transition-colors">
              Avance de Obra
            </a>
            <a href="#confianza" className="hover:text-stone-900 transition-colors">
              Formas de Pago
            </a>
            <button
              type="button"
              onClick={() => setLogoModalOpen(true)}
              className="hover:text-stone-900 underline-offset-4 hover:underline cursor-pointer"
            >
              Emblema
            </button>
          </div>
        </div>
      </footer>

      <Visor360Modal
        open={modal360Open}
        loteNumber={selectedLote?.numero_lote ?? '1'}
        imageUrl={
          selectedLote?.vista_360_url ||
          '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg'
        }
        fotos360={selectedLote?.fotos_360}
        onClose={() => setModal360Open(false)}
      />

      {activeMapPin && (() => {
        const allPins = config.contenido_web?.puntos_mapa_360 ?? [];
        const allTours = config.contenido_web?.recorridos_360 ?? [];
        const linkedTour = activeMapPin.recorrido_id
          ? allTours.find((r) => r.id === activeMapPin.recorrido_id)
          : undefined;
        let pinEscenas: Tour360Escena[] = [];
        let pinTitulo = activeMapPin.titulo || 'Punto 360° del Mapa';
        let initialEscId: string | undefined;

        if (linkedTour && Array.isArray(linkedTour.escenas) && linkedTour.escenas.length > 0) {
          pinEscenas = linkedTour.escenas.filter((e) => Boolean(e?.url_360?.trim()));
          pinTitulo = `${linkedTour.titulo} · ${activeMapPin.titulo}`;
          if (activeMapPin.escena_id && pinEscenas.some((e) => e.id === activeMapPin.escena_id)) {
            initialEscId = activeMapPin.escena_id;
          }
        } else if (activeMapPin.url_360?.trim()) {
          pinEscenas = [
            {
              id: activeMapPin.id,
              orden: 1,
              titulo: activeMapPin.titulo || 'Vista Panorámica 360°',
              descripcion_escena: activeMapPin.descripcion || '',
              url_360: activeMapPin.url_360.trim(),
              north_offset: Number(activeMapPin.north_offset ?? 0),
              hotspots: [],
            },
          ];
          initialEscId = activeMapPin.id;
        }

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Vista 360° en mapa: ${activeMapPin.titulo}`}
            className="fixed inset-0 z-[2000] bg-black/85 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
            onClick={() => setActiveMapPin(null)}
          >
            <div
              className="w-full max-w-6xl h-[88vh] max-h-[840px] rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-stone-950"
              onClick={(e) => e.stopPropagation()}
            >
              <Suspense fallback={<div className="w-full h-full flex items-center justify-center text-sm text-white/75">Cargando visor 360°...</div>}>
                <Tour360Viewer
                  tituloColeccion={pinTitulo}
                  escenas={pinEscenas}
                  initialEscenaId={initialEscId}
                  mapPins={allPins}
                  activePinId={activeMapPin.id}
                  onSelectMapPin={(nextPin) => setActiveMapPin(nextPin)}
                  onClose={() => setActiveMapPin(null)}
                  showRadar
                />
              </Suspense>
            </div>
          </div>
        );
      })()}

      {/* 4. Modal Inteligente de Captura Previa a WhatsApp */}
      <WhatsAppLeadModal
        open={whatsappModalOpen}
        lote={activeWhatsAppLote}
        config={config}
        onClose={() => {
          setWhatsappModalOpen(false);
          setActiveWhatsAppLoteNumber(null);
        }}
      />

      <CotizacionPdfModal
        open={cotizacionModalOpen}
        lote={activeQuoteLote}
        feature={activeQuoteFeature}
        config={config}
        ufRate={ufRate}
        dolarRate={dolarRate}
        onClose={() => {
          setCotizacionModalOpen(false);
          setActiveQuoteLoteNumber(null);
        }}
      />

      <CompareBar
        selectedLotes={compareLoteNumbers}
        onRemoveLote={(num) =>
          setCompareLoteNumbers((prev) => prev.filter((n) => n !== num))
        }
        onClearAll={() => {
          setCompareLoteNumbers([]);
          setComparadorOpen(false);
        }}
        onOpenComparator={() => setComparadorOpen(true)}
      />

      <ComparadorLotesModal
        open={comparadorOpen}
        lotes={compareLotes}
        ufRate={ufRate}
        dolarRate={dolarRate}
        onClose={() => setComparadorOpen(false)}
        onRemoveLote={(num) =>
          setCompareLoteNumbers((prev) => prev.filter((n) => n !== num))
        }
        onOpenWhatsAppForLote={(num) => {
          setActiveWhatsAppLoteNumber(num);
          setWhatsappModalOpen(true);
        }}
        onOpenCotizacionForLote={(num) => {
          setActiveQuoteLoteNumber(num);
          setCotizacionModalOpen(true);
        }}
      />

      <LogoDownloadModal open={logoModalOpen} onClose={() => setLogoModalOpen(false)} />

      <QuickGuideModal
        open={quickGuideOpen}
        brandName={config.brand_name}
        logoUrl={config.logo_url || config.logo_data_url}
        slug={config.slug}
        brandColor={config.brand_color}
        onClose={() => setQuickGuideOpen(false)}
        onGoToMap={() => {
          setQuickGuideOpen(false);
          scrollToSection('plano');
        }}
      />

      <OfflineFieldModal
        open={offlineModalOpen}
        isOnline={isOnline}
        config={config}
        lotes={lotes}
        avances={avances}
        documentosLegales={documentosLegales}
        geojson={geojson}
        indicadores={indicators}
        tilePackMeta={offlineTilePack}
        lastSavedAt={offlineLastSavedAt}
        onClose={() => setOfflineModalOpen(false)}
        onTilePackComplete={(meta) => {
          setOfflineTilePack(meta);
          setOfflineLastSavedAt(meta.downloadedAt);
        }}
        onActivateFieldGps={() => {
          if (!gpsActive) {
            startGps();
          }
          scrollToSection('plano');
        }}
      />

      <AdminAuthModal
        open={adminAuthModalOpen}
        brandName={config.brand_name}
        logoUrl={config.logo_url || config.logo_data_url}
        slug={config.slug}
        brandColor={config.brand_color}
        onClose={() => setAdminAuthModalOpen(false)}
        onAuthSuccess={(token, user) => {
          setAuthToken(token);
          setAdminUser(user);
          setAdminAuthModalOpen(false);
          setViewMode('admin');
        }}
      />
      <AsistenteParcelas
        brandName={config.brand_name}
        brandColor={config.brand_color}
        onOpenVisitasModal={() => scrollToSection('visita')}
      />
    </div>
  );
}
