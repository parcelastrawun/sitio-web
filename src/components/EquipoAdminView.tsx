import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Camera,
  Check,
  Clock,
  Copy,
  Download,
  FileSpreadsheet,
  Link2,
  ListOrdered,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Plus,
  Search,
  Tags,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { AmuleyLogo } from './AmuleyLogo';
import { CarpetaLegalTab } from './CarpetaLegalTab';
import { FinancialSummaryBar } from './FinancialSummaryBar';
import { VideosYouTubeTab } from './VideosYouTubeTab';
import { ColoresTemaTab } from './admin/ColoresTemaTab';
import { PlanoGeoTab } from './admin/PlanoGeoTab';
import { Recorridos360Tab } from './admin/Recorridos360Tab';
import { DEFAULT_COMPRA_TRANQUILIDAD, DEFAULT_PUNTOS_INTERES } from '../data/fallbackProyecto';
import type {
  AvanceObraRecord,
  CompraTranquilidadConfig,
  ConsultaRecord,
  DocumentoLegalRecord,
  EstadoLote,
  LegalDocSlotId,
  LoteRecord,
  ParcelaFeatureCollection,
  ParcelaFoto360,
  ProjectConfig,
  PuntoInteresRecord,
  WebContentHeroHito,
} from '../types/parcela';
import { exportInventarioExcelCsv } from '../utils/csvExport';
import {
  computeFeatureCentroid,
  formatCLP,
  formatDecimalForInput,
  formatSquareMeters,
  formatUF,
  formatUSD,
  parseSurfaceDecimal,
  roundTo2Decimals,
} from '../utils/formatters';
import { fetchOpenMeteoElevations } from '../utils/herramientas';
import { descargarBrochureProyectoPDF } from '../utils/brochurePdf';
import { formatYmdSpanish, getExpiringLegalDocAlerts } from '../utils/legalDocs';
import {
  classifyParcelEntornos,
  normalizeEntornoLabel,
  STANDARD_ENTORNO_LABELS,
  type AutoClassifyEntornoItem,
} from '../utils/parcelFilters';
import { buildSellerReferralLink } from '../utils/referral';
import { getReservationStatus } from '../utils/reservations';
import { resolveProjectCenterLatLng } from '../utils/osmPoiDetector';
import {
  uploadTour360Queue,
  type Tour360QueueItemProgress,
} from '../utils/tour360Optimizer';

interface AdminUser {
  email: string;
  nombre: string;
  rol: string;
}

interface EquipoAdminViewProps {
  lotes: LoteRecord[];
  avances: AvanceObraRecord[];
  documentosLegales: DocumentoLegalRecord[];
  geojson: ParcelaFeatureCollection | null;
  config: ProjectConfig;
  authToken: string | null;
  adminUser: AdminUser | null;
  ufRate?: number;
  dolarRate?: number;
  ufFecha?: string;
  onAuthSuccess: (token: string, user: AdminUser) => void;
  onLogout: () => void;
  onBackToMap: () => void;
  onSaveLote: (numeroLote: string, patch: Partial<LoteRecord>) => Promise<void>;
  onBatchUpdateLotes?: (
    updates: Array<{ numero_lote: string; patch: Partial<LoteRecord> }>
  ) => Promise<number | void>;
  onSaveConfig: (patch: Partial<ProjectConfig>) => Promise<void>;
  onConfigUpdated?: (updatedConfig: ProjectConfig) => void;
  onUploadGeoJson: (
    payload: ParcelaFeatureCollection,
    options?: { syncSuperficie?: boolean; pruneMissing?: boolean }
  ) => Promise<number>;
  onSaveAvance: (payload: {
    id?: string;
    titulo: string;
    fecha: string;
    descripcion: string;
    imagen_url: string;
    orden: number;
  }) => Promise<void>;
  onDeleteAvance: (id: string) => Promise<void>;
  onUploadAvanceMedia: (file: File) => Promise<string>;
  onUploadHeroVideo?: (file: File) => Promise<string>;
  onUploadLegalDoc: (payload: {
    tipo_doc: LegalDocSlotId;
    filename: string;
    base64Data: string;
    fecha_emision: string;
  }) => Promise<void>;
  onDeleteLegalDoc: (tipo_doc: LegalDocSlotId) => Promise<void>;
  onOpenLogoModal?: () => void;
  onLotesUpdated?: (updatedLotes: LoteRecord[]) => void;
}

const ESTADOS: readonly EstadoLote[] = ['Disponible', 'Reservado', 'Vendido'];

export function EquipoAdminView({
  lotes,
  avances,
  documentosLegales,
  geojson,
  config,
  authToken,
  adminUser,
  ufRate,
  dolarRate,
  ufFecha,
  onAuthSuccess,
  onLogout,
  onBackToMap,
  onSaveLote,
  onBatchUpdateLotes,
  onSaveConfig,
  onConfigUpdated,
  onUploadGeoJson,
  onSaveAvance,
  onDeleteAvance,
  onUploadAvanceMedia,
  onUploadHeroVideo,
  onUploadLegalDoc,
  onDeleteLegalDoc,
  onOpenLogoModal,
}: EquipoAdminViewProps) {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  // Login / First-run setup form
  const [authNombre, setAuthNombre] = useState('Equipo Trawün');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'lotes' | 'plano' | 'content' | 'colores' | 'avances' | 'tour360' | 'legal' | 'consultas'
  >('lotes');
  const [selectedLote, setSelectedLote] = useState<string>(lotes[0]?.numero_lote ?? '1');

  // Lote form state
  const [rolSii, setRolSii] = useState('');
  const [estado, setEstado] = useState<EstadoLote>('Disponible');
  const [precioClp, setPrecioClp] = useState('');
  const [precioUf, setPrecioUf] = useState('');
  const [precioModoMaster, setPrecioModoMaster] = useState<'uf' | 'clp'>('uf');
  const activeUfRate = ufRate || 39850;
  const activeDolarRate = dolarRate || 965;

  const handleUfChange = (val: string) => {
    setPrecioUf(val);
    const ufs = Number(val);
    if (Number.isFinite(ufs) && ufs >= 0) {
      const clp = Math.round(ufs * activeUfRate);
      setPrecioClp(String(clp));
    }
  };

  const handleClpChange = (val: string) => {
    setPrecioClp(val);
    const clps = Number(val);
    if (Number.isFinite(clps) && clps >= 0) {
      const ufs = Math.round((clps / activeUfRate) * 100) / 100;
      setPrecioUf(String(ufs));
    }
  };
  const [superficie, setSuperficie] = useState('');
  const [superficieServidumbre, setSuperficieServidumbre] = useState('0');
  const [superficieUtil, setSuperficieUtil] = useState('');
  const [topografia, setTopografia] = useState('');
  const [orientacion, setOrientacion] = useState('');
  const [cotaMin, setCotaMin] = useState('');
  const [cotaMax, setCotaMax] = useState('');
  const [pendiente, setPendiente] = useState('');
  const [notas, setNotas] = useState('');
  const [fotos360Lote, setFotos360Lote] = useState<ParcelaFoto360[]>([]);
  const [uploadingLot360, setUploadingLot360] = useState(false);
  const [lot360Progress, setLot360Progress] = useState<Tour360QueueItemProgress | null>(null);
  const lot360InputRef = useRef<HTMLInputElement | null>(null);
  const [savingLote, setSavingLote] = useState(false);
  const [loteStatusMsg, setLoteStatusMsg] = useState<string | null>(null);

  const [loteStatusIsError, setLoteStatusIsError] = useState(false);

  // Correlative Roles modal & state
  interface CorrelativeItem {
    numero_lote: string;
    rol_actual: string;
    nuevo_rol: string;
  }
  const [correlativeModalOpen, setCorrelativeModalOpen] = useState(false);
  const [correlativeItems, setCorrelativeItems] = useState<CorrelativeItem[]>([]);
  const [correlativeError, setCorrelativeError] = useState<string | null>(null);
  const [correlativeInlineError, setCorrelativeInlineError] = useState<string | null>(null);
  const [correlativeSaving, setCorrelativeSaving] = useState(false);

  const handleStartCorrelative = () => {
    setLoteStatusMsg(null);
    setLoteStatusIsError(false);
    setCorrelativeError(null);
    setCorrelativeInlineError(null);
    const clean = rolSii.trim();
    if (!clean) {
      setCorrelativeInlineError(
        'Ingresa primero un Rol SII en la parcela actual (ejemplo: 1140-367).'
      );
      return;
    }

    let prefix = '';
    let startNum = NaN;
    let padLength = 0;

    if (clean.includes('-')) {
      const dashIdx = clean.lastIndexOf('-');
      prefix = clean.slice(0, dashIdx + 1);
      const numPart = clean.slice(dashIdx + 1).trim();
      if (prefix.slice(0, -1).trim().length > 0 && /^\d+$/.test(numPart)) {
        startNum = parseInt(numPart, 10);
        padLength = numPart.length;
      }
    } else {
      const match = clean.match(/^(.*?)(\d+)$/);
      if (match && match[1].trim().length > 0) {
        prefix = match[1];
        startNum = parseInt(match[2], 10);
        padLength = match[2].length;
      }
    }

    if (Number.isNaN(startNum) || !prefix) {
      setCorrelativeInlineError(
        'El Rol SII debe incluir un prefijo antes del guion y un número correlativo (ejemplo: 1140-367).'
      );
      return;
    }

    const sortedLotes = [...lotes].sort((a, b) =>
      a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
    );

    const curIdx = sortedLotes.findIndex((l) => l.numero_lote === selectedLote);
    if (curIdx === -1) return;

    const subsequent = sortedLotes.slice(curIdx + 1);
    if (subsequent.length === 0) {
      setCorrelativeInlineError(
        `La Parcela #${selectedLote} es la última de la lista. No hay parcelas siguientes para autocompletar.`
      );
      return;
    }

    const items: CorrelativeItem[] = subsequent.map((lote, idx) => {
      const nextNum = startNum + (idx + 1);
      const formattedNum = String(nextNum).padStart(padLength, '0');
      return {
        numero_lote: lote.numero_lote,
        rol_actual: lote.rol_sii || 'Sin rol',
        nuevo_rol: `${prefix}${formattedNum}`,
      };
    });

    setCorrelativeItems(items);
    setCorrelativeModalOpen(true);
  };

  const handleConfirmCorrelatives = async () => {
    if (correlativeItems.length === 0) return;
    setCorrelativeSaving(true);
    setCorrelativeError(null);
    try {
      const updates = [
        { numero_lote: selectedLote, patch: { rol_sii: rolSii.trim() } },
        ...correlativeItems.map((it) => ({
          numero_lote: it.numero_lote,
          patch: { rol_sii: it.nuevo_rol },
        })),
      ];

      if (onBatchUpdateLotes) {
        await onBatchUpdateLotes(updates);
      } else {
        for (const u of updates) {
          await onSaveLote(u.numero_lote, u.patch);
        }
      }

      setCorrelativeModalOpen(false);
      setLoteStatusIsError(false);
      setLoteStatusMsg(
        `Se autocompletaron y sincronizaron ${correlativeItems.length} roles correlativos exitosamente (desde ${correlativeItems[0].nuevo_rol} hasta ${correlativeItems[correlativeItems.length - 1].nuevo_rol}).`
      );
    } catch (err) {
      setCorrelativeError(
        err instanceof Error ? err.message : 'Error al sincronizar roles correlativos.'
      );
    } finally {
      setCorrelativeSaving(false);
    }
  };

  // Proportional UF/m² pricing modal & state
  const [proportionalModalOpen, setProportionalModalOpen] = useState(false);
  const [proportionalScope, setProportionalScope] = useState<'all' | 'available'>('all');
  const [proportionalRateUfM2, setProportionalRateUfM2] = useState<number>(0);
  const [proportionalBaseUf, setProportionalBaseUf] = useState<number>(0);
  const [proportionalBaseM2, setProportionalBaseM2] = useState<number>(0);
  const [proportionalInlineError, setProportionalInlineError] = useState<string | null>(null);
  const [proportionalError, setProportionalError] = useState<string | null>(null);
  const [proportionalSaving, setProportionalSaving] = useState(false);

  const handleStartProportionalPricing = () => {
    setLoteStatusMsg(null);
    setLoteStatusIsError(false);
    setProportionalError(null);
    setProportionalInlineError(null);

    const parsedUf = Number(precioUf);
    const parsedM2 = parseSurfaceDecimal(superficie);
    const currentLotRecord = lotes.find((l) => l.numero_lote === selectedLote);
    const effectiveM2 =
      Number.isFinite(parsedM2) && parsedM2 > 0
        ? parsedM2
        : Number(currentLotRecord?.superficie_m2 ?? 0);

    if (!Number.isFinite(parsedUf) || parsedUf <= 0) {
      setProportionalInlineError(
        'Ingresa un Precio UF mayor a 0 en la parcela actual para calcular la tarifa UF/m².'
      );
      return;
    }

    if (!Number.isFinite(effectiveM2) || effectiveM2 <= 0) {
      setProportionalInlineError(
        'La parcela actual debe tener una Superficie Total mayor a 0 m².'
      );
      return;
    }

    const rate = parsedUf / effectiveM2;
    setProportionalRateUfM2(rate);
    setProportionalBaseUf(parsedUf);
    setProportionalBaseM2(effectiveM2);
    setProportionalScope('all');
    setProportionalModalOpen(true);
  };

  const proportionalTargetLotes = lotes
    .filter((l) => {
      if (proportionalScope === 'available' && l.estado !== 'Disponible') return false;
      const m2 =
        l.numero_lote === selectedLote && proportionalBaseM2 > 0
          ? proportionalBaseM2
          : Number(l.superficie_m2 ?? 0);
      return Number.isFinite(m2) && m2 > 0;
    })
    .sort((a, b) => a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true }));

  const proportionalPreviewItems = proportionalTargetLotes.map((l) => {
    const m2 =
      l.numero_lote === selectedLote && proportionalBaseM2 > 0
        ? proportionalBaseM2
        : roundTo2Decimals(Number(l.superficie_m2 ?? 0));
    const nuevoUf =
      l.numero_lote === selectedLote
        ? roundTo2Decimals(proportionalBaseUf)
        : roundTo2Decimals(m2 * proportionalRateUfM2);
    const nuevoClp = Math.round(nuevoUf * activeUfRate);
    const nuevoUsd = Math.round(nuevoClp / activeDolarRate);
    return {
      numero_lote: l.numero_lote,
      estado: l.estado,
      superficie_m2: m2,
      precio_uf_anterior: l.precio_uf,
      nuevo_uf: nuevoUf,
      nuevo_clp: nuevoClp,
      nuevo_usd: nuevoUsd,
    };
  });

  const handleConfirmProportionalPricing = async () => {
    if (proportionalPreviewItems.length === 0) return;
    setProportionalSaving(true);
    setProportionalError(null);
    try {
      const updates = proportionalPreviewItems.map((item) => ({
        numero_lote: item.numero_lote,
        patch: {
          precio_uf: item.nuevo_uf,
          precio_clp: item.nuevo_clp,
          precio_modo_master: 'uf' as const,
        },
      }));

      if (onBatchUpdateLotes) {
        await onBatchUpdateLotes(updates);
      } else {
        for (const u of updates) {
          await onSaveLote(u.numero_lote, u.patch);
        }
      }

      setProportionalModalOpen(false);
      setLoteStatusIsError(false);
      const formattedRate = proportionalRateUfM2.toLocaleString('es-CL', {
        minimumFractionDigits: 4,
        maximumFractionDigits: 4,
      });
      setLoteStatusMsg(
        `Tarifa ${formattedRate} UF/m² aplicada a ${updates.length} ${
          updates.length === 1 ? 'parcela' : 'parcelas'
        } (${proportionalScope === 'available' ? 'solo disponibles' : 'todas'}) y sincronizada con Cloudflare D1.`
      );
    } catch (err) {
      setProportionalError(
        err instanceof Error
          ? err.message
          : 'Error al aplicar la valorización proporcional por m².'
      );
    } finally {
      setProportionalSaving(false);
    }
  };

  // Auto-clasificación inteligente de entornos según topografía y cota
  const [autoClassifyModalOpen, setAutoClassifyModalOpen] = useState(false);
  const [autoClassifyItems, setAutoClassifyItems] = useState<AutoClassifyEntornoItem[]>([]);
  const [autoClassifySaving, setAutoClassifySaving] = useState(false);
  const [autoClassifyError, setAutoClassifyError] = useState<string | null>(null);

  const entornoCategorySuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushUnique = (val: string | undefined | null) => {
      const clean = normalizeEntornoLabel(val);
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(clean);
    };
    for (const l of lotes) {
      pushUnique(l.topografia);
    }
    for (const std of STANDARD_ENTORNO_LABELS) {
      pushUnique(std);
    }
    return list;
  }, [lotes]);

  const handleStartAutoClassifyEntornos = () => {
    setLoteStatusMsg(null);
    setLoteStatusIsError(false);
    setAutoClassifyError(null);
    const classified = classifyParcelEntornos(lotes);
    setAutoClassifyItems(classified);
    setAutoClassifyModalOpen(true);
  };

  const handleChangeAutoClassifyItem = (numeroLote: string, nextTopografia: string) => {
    setAutoClassifyItems((prev) =>
      prev.map((it) =>
        it.numero_lote === numeroLote ? { ...it, nextTopografia } : it
      )
    );
  };

  const handleConfirmAutoClassifyEntornos = async () => {
    const validItems = autoClassifyItems.filter(
      (it) => normalizeEntornoLabel(it.nextTopografia).length > 0
    );
    if (validItems.length === 0) return;

    setAutoClassifySaving(true);
    setAutoClassifyError(null);
    try {
      const updates = validItems.map((it) => ({
        numero_lote: it.numero_lote,
        patch: {
          topografia: normalizeEntornoLabel(it.nextTopografia),
        },
      }));

      if (onBatchUpdateLotes) {
        await onBatchUpdateLotes(updates);
      } else {
        for (const u of updates) {
          await onSaveLote(u.numero_lote, u.patch);
        }
      }

      const updatedCurrent = validItems.find((it) => it.numero_lote === selectedLote);
      if (updatedCurrent) {
        setTopografia(normalizeEntornoLabel(updatedCurrent.nextTopografia));
      }

      const uniqueCategoriesCount = new Set(
        validItems.map((it) => normalizeEntornoLabel(it.nextTopografia).toLowerCase())
      ).size;

      setAutoClassifyModalOpen(false);
      setLoteStatusIsError(false);
      setLoteStatusMsg(
        `Entornos auto-clasificados para ${validItems.length} parcelas en ${uniqueCategoriesCount} categorías reales y sincronizados con Cloudflare D1.`
      );
    } catch (err) {
      setAutoClassifyError(
        err instanceof Error
          ? err.message
          : 'Error al guardar la auto-clasificación de entornos.'
      );
    } finally {
      setAutoClassifySaving(false);
    }
  };

  // Avance de Obra form state
  const [editingAvanceId, setEditingAvanceId] = useState<string | null>(
    avances[0]?.id ?? null
  );
  const [avanceTitulo, setAvanceTitulo] = useState('');
  const [avanceFecha, setAvanceFecha] = useState('');
  const [avanceDesc, setAvanceDesc] = useState('');
  const [avanceImgUrl, setAvanceImgUrl] = useState('');
  const [avanceOrden, setAvanceOrden] = useState('1');
  const [savingAvance, setSavingAvance] = useState(false);
  const [uploadingAvanceImg, setUploadingAvanceImg] = useState(false);
  const [avanceMsg, setAvanceMsg] = useState<string | null>(null);
  const avanceFileInputRef = useRef<HTMLInputElement | null>(null);

  // Project config form state
  const [brandName, setBrandName] = useState(config.brand_name);
  const [brandSubtitle, setBrandSubtitle] = useState(config.brand_subtitle);
  const [whatsappNumber, setWhatsappNumber] = useState(config.whatsapp_number);
  const [projectLegal, setProjectLegal] = useState(config.project_legal);
  const [costEscritura, setCostEscritura] = useState(String(config.cost_escritura));
  const [costAgua, setCostAgua] = useState(String(config.cost_agua));
  const [costFosa, setCostFosa] = useState(String(config.cost_fosa));
  const [costCerco, setCostCerco] = useState(String(config.cost_cerco));
  const [calculatingDem, setCalculatingDem] = useState(false);
  const [downloadingBrochure, setDownloadingBrochure] = useState(false);
  const [demStatusMsg, setDemStatusMsg] = useState<string | null>(null);
  const [demStatusIsError, setDemStatusIsError] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string>(config.logo_url || '');
  const logoFileInputRef = useRef<HTMLInputElement | null>(null);
  const webHeroFileInputRef = useRef<HTMLInputElement | null>(null);
  const webHeroVideoFileInputRef = useRef<HTMLInputElement | null>(null);
  const webConectFileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingWebHero, setUploadingWebHero] = useState(false);
  const [uploadingWebHeroVideo, setUploadingWebHeroVideo] = useState(false);
  const [uploadingWebConect, setUploadingWebConect] = useState(false);
  const [logoUploadMsg, setLogoUploadMsg] = useState<string | null>(null);
  const [logoUploadErr, setLogoUploadErr] = useState<string | null>(null);
  const prevConfigIdRef = useRef<number | undefined>(config.id);

  const buildDefaultLocationBadge = (cfg: ProjectConfig) => {
    const parts = [
      cfg.comuna?.trim(),
      cfg.sector?.trim() ? `Sector ${cfg.sector.trim()}` : '',
      'Chile',
    ].filter(Boolean);
    return parts.length > 1 ? parts.join(' · ') : 'Chile';
  };

  const buildDefaultMarquee = (cfg: ProjectConfig) => {
    const loc = [cfg.sector?.trim(), cfg.comuna?.trim()].filter(Boolean).join(', ');
    return `Preventa Exclusiva · ${cfg.brand_name} · Parcelas desde 5.000 m² · Rol Propio Individual${loc ? ` · ${loc}` : ''}`;
  };

  const buildDefaultContactEmail = (cfg: ProjectConfig) => {
    if (cfg.contact_email?.trim()) return cfg.contact_email.trim();
    return 'contacto@parcelastrawun.cl';
  };

  const buildDefaultHeroHitos = (cfg: ProjectConfig): WebContentHeroHito[] => {
    const loc = [cfg.sector?.trim(), cfg.comuna?.trim()].filter(Boolean).join(' · ') || 'Entorno natural';
    if (Array.isArray(cfg.contenido_web?.hero?.hitos) && cfg.contenido_web.hero.hitos.length > 0) {
      return cfg.contenido_web.hero.hitos.slice(0, 4);
    }
    return [
      { label: 'Desde', value: 'Consultar', detail: 'Precios actualizados en UF' },
      { label: 'Superficie', value: '5.000 m² promedio', detail: 'Amplias superficies delimitadas' },
      { label: 'Situación Legal', value: 'Rol Propio SII', detail: 'Listas para escriturar' },
      { label: 'Entorno', value: 'Naturaleza y Plusvalía', detail: loc },
    ];
  };

  // Website Content Editor State
  const [webHeroBadge, setWebHeroBadge] = useState(
    config.contenido_web?.hero?.badge || buildDefaultLocationBadge(config)
  );
  const [webHeroTitle, setWebHeroTitle] = useState(
    config.contenido_web?.hero?.title || config.brand_name
  );
  const [webHeroSubtitle, setWebHeroSubtitle] = useState(
    config.contenido_web?.hero?.subtitle || config.brand_subtitle
  );
  const [webHeroDesc, setWebHeroDesc] = useState(
    config.contenido_web?.hero?.description || ''
  );
  const [webHeroHitos, setWebHeroHitos] = useState<WebContentHeroHito[]>(() =>
    buildDefaultHeroHitos(config)
  );
  const [webHeroImgUrl, setWebHeroImgUrl] = useState(
    config.hero_image_url || '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg'
  );
  const [webHeroVideoUrl, setWebHeroVideoUrl] = useState(config.hero_video_url || '');
  const [webMarqueeText, setWebMarqueeText] = useState(
    config.marquee_text || buildDefaultMarquee(config)
  );

  const [webConectTag, setWebConectTag] = useState(
    config.contenido_web?.conectividad?.tag || `Conectividad y entorno · ${buildDefaultLocationBadge(config)}`
  );
  const [webConectTitle, setWebConectTitle] = useState(
    config.contenido_web?.conectividad?.title || 'Entorno consolidado con excelente conectividad'
  );
  const [webConectDesc, setWebConectDesc] = useState(
    config.contenido_web?.conectividad?.description || ''
  );
  const [webConectImgUrl, setWebConectImgUrl] = useState(
    config.conectividad_image_url || '/src/assets/images/parcela_vista_mar_1797440652100.jpg'
  );
  const [webPuntosInteres, setWebPuntosInteres] = useState<PuntoInteresRecord[]>(
    config.puntos_interes && config.puntos_interes.length > 0
      ? config.puntos_interes
      : DEFAULT_PUNTOS_INTERES
  );
  const [poiSearchQuery, setPoiSearchQuery] = useState('');
  const [searchingPois, setSearchingPois] = useState(false);
  const [calculatingPoiId, setCalculatingPoiId] = useState<string | null>(null);
  const [poiSearchResults, setPoiSearchResults] = useState<
    Array<{
      place_id: number;
      display_name: string;
      name?: string;
      lat: string;
      lon: string;
      type?: string;
      class?: string;
    }>
  >([]);
  const [poiDetectMsg, setPoiDetectMsg] = useState<string | null>(null);
  const [poiDetectIsError, setPoiDetectIsError] = useState(false);

  const handleSearchPoiNominatim = async () => {
    const query = poiSearchQuery.trim();
    if (!query) {
      setPoiDetectIsError(true);
      setPoiDetectMsg('Escribe un lugar para buscar en Chile (ej. Playa Punta de Lobos, Pichilemu, Hospital).');
      return;
    }

    setSearchingPois(true);
    setPoiDetectMsg(null);
    setPoiDetectIsError(false);
    setPoiSearchResults([]);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=cl&limit=6&q=${encodeURIComponent(query)}`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'es',
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Nominatim HTTP ${res.status}`);
      }
      const data = (await res.json()) as Array<{
        place_id: number;
        display_name: string;
        name?: string;
        lat: string;
        lon: string;
        type?: string;
        class?: string;
      }>;
      if (!Array.isArray(data) || data.length === 0) {
        setPoiDetectIsError(true);
        setPoiDetectMsg(`No se encontraron resultados en Chile para "${query}". Prueba con otro nombre.`);
        return;
      }
      setPoiSearchResults(data);
      setPoiDetectIsError(false);
      setPoiDetectMsg(`Se encontraron ${data.length} coincidencia${data.length === 1 ? '' : 's'}. Selecciona el lugar exacto para calcular distancia y tiempo en auto.`);
    } catch (err) {
      setPoiDetectIsError(true);
      setPoiDetectMsg(
        err instanceof Error && err.name === 'AbortError'
          ? 'La búsqueda en Nominatim tardó demasiado. Intenta nuevamente.'
          : err instanceof Error
          ? `Error buscando lugar: ${err.message}`
          : 'No se pudo consultar Nominatim. Intenta nuevamente.'
      );
    } finally {
      window.clearTimeout(timeoutId);
      setSearchingPois(false);
    }
  };

  const handleSelectNominatimResult = async (result: {
    place_id: number;
    display_name: string;
    name?: string;
    lat: string;
    lon: string;
    type?: string;
    class?: string;
  }) => {
    const center = resolveProjectCenterLatLng(config, geojson);
    if (!center) {
      setPoiDetectIsError(true);
      setPoiDetectMsg(
        'No se encontraron coordenadas del predio. Carga el GeoJSON/DXF o define centro_lat y centro_lng.'
      );
      return;
    }

    const destLat = Number(result.lat);
    const destLng = Number(result.lon);
    if (!Number.isFinite(destLat) || !Number.isFinite(destLng)) {
      setPoiDetectIsError(true);
      setPoiDetectMsg('El lugar seleccionado no tiene coordenadas válidas.');
      return;
    }

    const resultKey = String(result.place_id);
    setCalculatingPoiId(resultKey);
    setPoiDetectMsg(null);
    setPoiDetectIsError(false);

    let distanciaKm = 0;
    let tiempoMin = 0;
    let usedOsrm = false;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${center.lng},${center.lat};${destLng},${destLat}?overview=false`;
      const res = await fetch(osrmUrl, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (res.ok) {
        const json = (await res.json()) as {
          code?: string;
          routes?: Array<{ distance?: number; duration?: number }>;
        };
        const route = json?.routes?.[0];
        if (
          json?.code === 'Ok' &&
          route &&
          typeof route.distance === 'number' &&
          Number.isFinite(route.distance) &&
          typeof route.duration === 'number' &&
          Number.isFinite(route.duration)
        ) {
          distanciaKm = Math.max(0.1, Math.round((route.distance / 1000) * 10) / 10);
          tiempoMin = Math.max(1, Math.round(route.duration / 60));
          usedOsrm = true;
        }
      }
    } catch {
      // Fallback a distancia geodésica x 1.35 si OSRM falla o demora
    } finally {
      window.clearTimeout(timeoutId);
    }

    if (!usedOsrm) {
      const toRad = (deg: number) => (deg * Math.PI) / 180;
      const dLat = toRad(destLat - center.lat);
      const dLng = toRad(destLng - center.lng);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(center.lat)) *
          Math.cos(toRad(destLat)) *
          Math.sin(dLng / 2) ** 2;
      const straightKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      distanciaKm = Math.max(0.1, Math.round(straightKm * 1.35 * 10) / 10);
      tiempoMin = Math.max(1, Math.round((distanciaKm / 50) * 60));
    }

    const parts = result.display_name
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const shortName = result.name?.trim() || parts[0] || result.display_name;
    const contextParts = parts.slice(1, 4).join(', ');
    const descripcion = contextParts
      ? `${contextParts}${usedOsrm ? ' · ruta OSRM' : ' · estimación geodésica × 1.35'}`
      : usedOsrm
      ? 'Ruta en auto calculada vía OSRM'
      : 'Distancia estimada (geodésica × 1.35)';

    setWebPuntosInteres((prev) => [
      ...prev,
      {
        id: `poi_${Date.now()}_${result.place_id}`,
        nombre: shortName,
        distancia_km: distanciaKm,
        tiempo_min: tiempoMin,
        descripcion,
      },
    ]);

    setPoiSearchResults([]);
    setPoiSearchQuery('');
    setPoiDetectIsError(false);
    setPoiDetectMsg(
      `Se agregó "${shortName}" (${distanciaKm} km · ${tiempoMin} min en auto via ${usedOsrm ? 'OSRM ruta real' : 'respaldo geodésico × 1.35'}). Recuerda guardar los cambios en D1.`
    );
    setCalculatingPoiId(null);
  };

  const [webCompraTitulo, setWebCompraTitulo] = useState(
    config.contenido_web?.compra?.titulo || 'Compra con tranquilidad'
  );
  const [webCompraSub, setWebCompraSub] = useState(
    config.contenido_web?.compra?.subtitulo || 'Respaldo legal y modalidades comerciales'
  );
  const [webCompraConfig, setWebCompraConfig] = useState<CompraTranquilidadConfig>(
    config.compra_tranquilidad || DEFAULT_COMPRA_TRANQUILIDAD
  );

  const [webContactoTitulo, setWebContactoTitulo] = useState(
    config.contenido_web?.contacto?.titulo || 'Agenda una visita o solicita carpeta legal'
  );
  const [webContactoDesc, setWebContactoDesc] = useState(
    config.contenido_web?.contacto?.descripcion || ''
  );
  const [webContactoEmail, setWebContactoEmail] = useState(
    config.contenido_web?.contacto?.email || buildDefaultContactEmail(config)
  );
  const [webContactoPie, setWebContactoPie] = useState(
    config.contenido_web?.contacto?.pie_legal || 'Rol propio individual, listas para escriturar.'
  );
  const [webWhatsappNum, setWebWhatsappNum] = useState(config.whatsapp_number);
  const [webVideosTitulo, setWebVideosTitulo] = useState(
    config.contenido_web?.videos_titulo || ''
  );
  const [webVideosBajada, setWebVideosBajada] = useState(
    config.contenido_web?.videos_bajada || ''
  );
  const [webRecorridosTitulo, setWebRecorridosTitulo] = useState(
    config.contenido_web?.recorridos_360_titulo || ''
  );
  const [webRecorridosBajada, setWebRecorridosBajada] = useState(
    config.contenido_web?.recorridos_360_bajada || ''
  );

  const [savingWebContent, setSavingWebContent] = useState(false);
  const [webContentMsg, setWebContentMsg] = useState<string | null>(null);

  const handleWebHeroFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingWebHero(true);
    setWebContentMsg(null);
    try {
      const uploadedUrl = await onUploadAvanceMedia(file);
      setWebHeroImgUrl(uploadedUrl);
      setWebContentMsg(
        'Fotografía de portada subida a R2. Haz clic en "Guardar Contenido Web" para publicarla.'
      );
    } catch (err) {
      setWebContentMsg(err instanceof Error ? err.message : 'No se pudo subir la imagen de portada.');
    } finally {
      setUploadingWebHero(false);
      if (webHeroFileInputRef.current) webHeroFileInputRef.current.value = '';
    }
  };

  const handleWebHeroVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!onUploadHeroVideo) {
      setWebContentMsg('El cargador de video MP4 no está disponible en este momento.');
      return;
    }
    setUploadingWebHeroVideo(true);
    setWebContentMsg(null);
    try {
      const uploadedUrl = await onUploadHeroVideo(file);
      setWebHeroVideoUrl(uploadedUrl);
      setWebContentMsg(
        'Video MP4 de portada subido a R2. Haz clic en "Guardar Contenido Web" para publicarlo en vivo.'
      );
    } catch (err) {
      setWebContentMsg(
        err instanceof Error ? err.message : 'No se pudo subir el video MP4 de portada.'
      );
    } finally {
      setUploadingWebHeroVideo(false);
      if (webHeroVideoFileInputRef.current) webHeroVideoFileInputRef.current.value = '';
    }
  };

  const handleWebConectFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingWebConect(true);
    setWebContentMsg(null);
    try {
      const uploadedUrl = await onUploadAvanceMedia(file);
      setWebConectImgUrl(uploadedUrl);
      setWebContentMsg(
        'Fotografía de conectividad subida a R2. Haz clic en "Guardar Contenido Web" para publicarla.'
      );
    } catch (err) {
      setWebContentMsg(
        err instanceof Error ? err.message : 'No se pudo subir la imagen de conectividad.'
      );
    } finally {
      setUploadingWebConect(false);
      if (webConectFileInputRef.current) webConectFileInputRef.current.value = '';
    }
  };

  const handleSaveWebContentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWebContent(true);
    setWebContentMsg(null);
    try {
      await onSaveConfig({
        brand_name: webHeroTitle || brandName,
        brand_subtitle: webHeroSubtitle || brandSubtitle,
        project_legal: projectLegal,
        marquee_text: webMarqueeText,
        hero_image_url: webHeroImgUrl,
        hero_video_url: webHeroVideoUrl.trim(),
        conectividad_image_url: webConectImgUrl,
        whatsapp_number: webWhatsappNum,
        contact_email: webContactoEmail,
        logo_url: (logoUrl || config.logo_url || '').trim(),
        cost_escritura: Number(costEscritura) || 0,
        cost_agua: Number(costAgua) || 0,
        cost_fosa: Number(costFosa) || 0,
        cost_cerco: Number(costCerco) || 0,
        puntos_interes: webPuntosInteres.filter((p) => p.nombre.trim().length > 0),
        compra_tranquilidad: webCompraConfig,
        contenido_web: {
          ...(config.contenido_web ?? {}),
          hero: {
            badge: webHeroBadge,
            title: webHeroTitle,
            subtitle: webHeroSubtitle,
            description: webHeroDesc,
            hitos: webHeroHitos.filter((h) => h.label.trim() || h.value.trim()),
          },
          conectividad: {
            tag: webConectTag,
            title: webConectTitle,
            description: webConectDesc,
            imagen_url: webConectImgUrl,
          },
          compra: {
            titulo: webCompraTitulo,
            subtitulo: webCompraSub,
          },
          contacto: {
            titulo: webContactoTitulo,
            descripcion: webContactoDesc,
            email: webContactoEmail,
            pie_legal: webContactoPie,
          },
          videos_titulo: webVideosTitulo.trim(),
          videos_bajada: webVideosBajada.trim(),
          recorridos_360_titulo: webRecorridosTitulo.trim(),
          recorridos_360_bajada: webRecorridosBajada.trim(),
        },
      });
      setWebContentMsg('✓ Textos, datos de marca y costos guardados en Cloudflare D1.');
    } catch (err) {
      setWebContentMsg(err instanceof Error ? err.message : 'Error al guardar contenido web.');
    } finally {
      setSavingWebContent(false);
    }
  };

  useEffect(() => {
    setBrandName(config.brand_name);
    setBrandSubtitle(config.brand_subtitle);
    setWhatsappNumber(config.whatsapp_number);
    setProjectLegal(config.project_legal);
    setLogoUrl(config.logo_url || config.logo_data_url || '');
    setCostEscritura(String(config.cost_escritura));
    setCostAgua(String(config.cost_agua));
    setCostFosa(String(config.cost_fosa));
    setCostCerco(String(config.cost_cerco));

    setWebHeroBadge(config.contenido_web?.hero?.badge || buildDefaultLocationBadge(config));
    setWebHeroTitle(config.contenido_web?.hero?.title || config.brand_name);
    setWebHeroSubtitle(config.contenido_web?.hero?.subtitle || config.brand_subtitle);
    setWebHeroDesc(config.contenido_web?.hero?.description || '');
    setWebHeroHitos(buildDefaultHeroHitos(config));
    setWebHeroImgUrl(config.hero_image_url || '');
    setWebHeroVideoUrl(config.hero_video_url || '');
    setWebMarqueeText(config.marquee_text || buildDefaultMarquee(config));
    setWebConectTag(
      config.contenido_web?.conectividad?.tag || `Conectividad y entorno · ${buildDefaultLocationBadge(config)}`
    );
    setWebConectTitle(
      config.contenido_web?.conectividad?.title || 'Entorno consolidado con excelente conectividad'
    );
    setWebConectDesc(config.contenido_web?.conectividad?.description || '');
    setWebConectImgUrl(config.conectividad_image_url || '');
    setWebPuntosInteres(
      config.puntos_interes && config.puntos_interes.length > 0
        ? config.puntos_interes
        : DEFAULT_PUNTOS_INTERES
    );
    setWebCompraTitulo(config.contenido_web?.compra?.titulo || 'Compra con tranquilidad');
    setWebCompraSub(
      config.contenido_web?.compra?.subtitulo || 'Respaldo legal y modalidades comerciales'
    );
    setWebCompraConfig(config.compra_tranquilidad || DEFAULT_COMPRA_TRANQUILIDAD);
    setWebContactoTitulo(
      config.contenido_web?.contacto?.titulo || 'Agenda una visita o solicita carpeta legal'
    );
    setWebContactoDesc(config.contenido_web?.contacto?.descripcion || '');
    setWebContactoEmail(config.contenido_web?.contacto?.email || buildDefaultContactEmail(config));
    setWebContactoPie(
      config.contenido_web?.contacto?.pie_legal || 'Rol propio individual, listas para escriturar.'
    );
    setWebWhatsappNum(config.whatsapp_number);
    setWebVideosTitulo(config.contenido_web?.videos_titulo || '');
    setWebVideosBajada(config.contenido_web?.videos_bajada || '');
    setWebRecorridosTitulo(config.contenido_web?.recorridos_360_titulo || '');
    setWebRecorridosBajada(config.contenido_web?.recorridos_360_bajada || '');

    if (prevConfigIdRef.current !== config.id) {
      prevConfigIdRef.current = config.id;
      setWebContentMsg(null);
      setLogoUploadMsg(null);
      setLogoUploadErr(null);
    }
  }, [config]);

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUploadErr(null);
    setLogoUploadMsg(null);

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setLogoUploadErr('Formato no soportado. Sube tu logo en PNG, JPG o WebP.');
      if (logoFileInputRef.current) logoFileInputRef.current.value = '';
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setLogoUploadErr('El logo supera el límite permitido de 4 MB.');
      if (logoFileInputRef.current) logoFileInputRef.current.value = '';
      return;
    }

    setUploadingLogo(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('No se pudo leer el archivo del logo.'));
        reader.readAsDataURL(file);
      });
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const res = await fetch('/api/admin/actualizar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          tipo: 'proyecto_upload_logo',
          proyecto_id: config.id ?? 1,
          contentType: file.type,
          base64Data,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        logo_url?: string;
        config?: ProjectConfig;
        error?: string;
      };
      if (!res.ok || !data.logo_url) {
        throw new Error(data.error || 'No se pudo subir el logo a R2.');
      }
      const nextConfig = data.config ?? null;
      const freshLogoUrl = (nextConfig?.logo_url || data.logo_url || '').trim();
      setLogoUrl(freshLogoUrl);
      if (nextConfig) {
        onConfigUpdated?.(nextConfig);
      } else {
        onConfigUpdated?.({ ...config, logo_url: freshLogoUrl });
      }
      setLogoUploadMsg('✓ Logo guardado en R2 y aplicado en Navbar, Hero y Footer.');
    } catch (err) {
      setLogoUploadErr(err instanceof Error ? err.message : 'Error al subir el logo.');
    } finally {
      setUploadingLogo(false);
      if (logoFileInputRef.current) logoFileInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    setLogoUploadErr(null);
    setLogoUploadMsg(null);
    setUploadingLogo(true);
    try {
      await onSaveConfig({ logo_url: '' });
      setLogoUrl('');
      setLogoUploadMsg('Logo personalizado removido. Se mostrará la insignia del proyecto.');
    } catch (err) {
      setLogoUploadErr(err instanceof Error ? err.message : 'Error al quitar el logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  // Leads & Sellers Referral state
  const [leads, setLeads] = useState<ConsultaRecord[]>([]);
  const [leadsError, setLeadsError] = useState<string | null>(null);
  const [leadSellerFilter, setLeadSellerFilter] = useState<string>('todos');
  const [teamUsers, setTeamUsers] = useState<AdminUser[]>([]);
  const [copiedSellerEmail, setCopiedSellerEmail] = useState<string | null>(null);
  const [newSellerNombre, setNewSellerNombre] = useState('');
  const [newSellerEmail, setNewSellerEmail] = useState('');
  const [newSellerPassword, setNewSellerPassword] = useState('');
  const [newSellerRol, setNewSellerRol] = useState<'vendedor' | 'admin'>('vendedor');
  const [creatingSeller, setCreatingSeller] = useState(false);
  const [sellerMsg, setSellerMsg] = useState<string | null>(null);
  const [sellerErr, setSellerErr] = useState<string | null>(null);
  const [releasingLote, setReleasingLote] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setCheckingAuth(true);
    fetch('/api/admin/me', {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then(
        (data: {
          authenticated?: boolean;
          needsSetup?: boolean;
          user?: AdminUser | null;
          users?: AdminUser[];
        }) => {
          if (!active) return;
          setNeedsSetup(Boolean(data.needsSetup));
          if (data.authenticated && Array.isArray(data.users)) {
            setTeamUsers(data.users);
          }
          if (!data.authenticated && authToken) {
            onLogout();
          }
        }
      )
      .catch(() => {
        if (!active) return;
        setNeedsSetup(false);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });

    return () => {
      active = false;
    };
  }, [authToken, onLogout]);

  useEffect(() => {
    setSelectedLote(lotes[0]?.numero_lote ?? '');
    setEditingAvanceId(avances[0]?.id ?? null);
    setLeads([]);
    setLeadsError(null);
    setLoteStatusMsg(null);
    setAvanceMsg(null);
    setWebContentMsg(null);
    setCorrelativeModalOpen(false);
    setProportionalModalOpen(false);
    setAutoClassifyModalOpen(false);
    if (lotes.length === 0) {
      setRolSii('');
      setEstado('Disponible');
      setPrecioClp('');
      setPrecioUf('');
      setSuperficie('');
      setSuperficieServidumbre('0');
      setSuperficieUtil('');
      setTopografia('');
      setOrientacion('');
      setCotaMin('');
      setCotaMax('');
      setPendiente('');
      setNotas('');
      setFotos360Lote([]);
    }
  }, [config.id]);

  useEffect(() => {
    const current = lotes.find((l) => l.numero_lote === selectedLote) ?? lotes[0];
    if (!current) return;
    if (current.numero_lote !== selectedLote) setSelectedLote(current.numero_lote);
    setRolSii(current.rol_sii);
    setEstado(current.estado);
    setPrecioClp(String(current.precio_clp));
    setPrecioUf(String(current.precio_uf));
    setPrecioModoMaster(current.precio_modo_master || 'uf');
    const totalM2 = roundTo2Decimals(Number(current.superficie_m2 ?? 0));
    const servM2 = Math.max(0, roundTo2Decimals(Number(current.superficie_servidumbre_m2 ?? 0)));
    const utilM2 = Number.isFinite(Number(current.superficie_util_m2))
      ? Math.max(0, roundTo2Decimals(Number(current.superficie_util_m2)))
      : Math.max(0, roundTo2Decimals(totalM2 - servM2));
    setSuperficie(formatDecimalForInput(totalM2));
    setSuperficieServidumbre(formatDecimalForInput(servM2));
    setSuperficieUtil(formatDecimalForInput(utilM2));
    setTopografia(current.topografia);
    setOrientacion(current.orientacion);
    setCotaMin(String(current.cota_min_m));
    setCotaMax(String(current.cota_max_m));
    setPendiente(String(current.pendiente_pct));
    setNotas(current.notas);
    setFotos360Lote(Array.isArray(current.fotos_360) ? current.fotos_360 : []);
  }, [selectedLote, lotes]);

  useEffect(() => {
    if (editingAvanceId === '__new__') return;
    const item = avances.find((a) => a.id === editingAvanceId) ?? avances[0];
    if (!item) return;
    if (item.id !== editingAvanceId) setEditingAvanceId(item.id);
    setAvanceTitulo(item.titulo);
    setAvanceFecha(item.fecha);
    setAvanceDesc(item.descripcion);
    setAvanceImgUrl(item.imagen_url);
    setAvanceOrden(String(item.orden));
  }, [editingAvanceId, avances]);

  useEffect(() => {
    if (activeTab === 'consultas' && authToken) {
      setLeadsError(null);
      const proyectoIdParam = encodeURIComponent(String(config.id ?? 1));
      fetch(`/api/leads?proyecto_id=${proyectoIdParam}`, {
        headers: { Authorization: `Bearer ${authToken}` },
        cache: 'no-store',
      })
        .then(async (r) => {
          const data = (await r.json()) as { leads?: ConsultaRecord[]; error?: string };
          if (!r.ok) throw new Error(data.error || 'No se pudieron cargar los leads.');
          setLeads(data.leads ?? []);
        })
        .catch((err) => {
          setLeadsError(err instanceof Error ? err.message : 'Error al cargar leads.');
        });
    }
  }, [activeTab, authToken, config.id]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/me', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: needsSetup ? 'setup' : 'login',
          nombre: authNombre,
          email: authEmail,
          password: authPassword,
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        token?: string;
        user?: AdminUser;
        error?: string;
      };
      if (!res.ok || !data.authenticated || !data.token || !data.user) {
        throw new Error(data.error || 'No se pudo autenticar la sesión.');
      }
      setAuthPassword('');
      setNeedsSetup(false);
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error de autenticación.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSaveLoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLote(true);
    setLoteStatusMsg(null);
    setLoteStatusIsError(false);
    setCorrelativeInlineError(null);
    try {
      const parsedTotal = parseSurfaceDecimal(superficie);
      const parsedServRaw = parseSurfaceDecimal(superficieServidumbre);
      const parsedUtilRaw = parseSurfaceDecimal(superficieUtil);

      if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
        throw new Error('Ingresa una Superficie Total válida (mayor a 0).');
      }
      if (superficieServidumbre.trim() !== '' && (!Number.isFinite(parsedServRaw) || parsedServRaw < 0)) {
        throw new Error('Ingresa una Superficie de Servidumbre válida (0 o mayor).');
      }
      if (superficieUtil.trim() !== '' && (!Number.isFinite(parsedUtilRaw) || parsedUtilRaw < 0)) {
        throw new Error('Ingresa una Superficie Útil válida (0 o mayor).');
      }

      const finalServ = Number.isFinite(parsedServRaw) ? Math.max(0, parsedServRaw) : 0;
      const finalUtil = Number.isFinite(parsedUtilRaw)
        ? Math.max(0, parsedUtilRaw)
        : Math.max(0, roundTo2Decimals(parsedTotal - finalServ));

      const currentLotObj = lotes.find((l) => l.numero_lote === selectedLote);
      await onSaveLote(selectedLote, {
        rol_sii: rolSii,
        estado,
        precio_clp: Number(precioClp),
        precio_uf: Number(precioUf),
        precio_modo_master: precioModoMaster,
        superficie_m2: parsedTotal,
        superficie_servidumbre_m2: finalServ,
        superficie_util_m2: finalUtil,
        topografia,
        orientacion,
        cota_min_m: Number(cotaMin),
        cota_max_m: Number(cotaMax),
        pendiente_pct: Number(pendiente),
        notas,
        fotos_360: fotos360Lote,
        vista_360_url: fotos360Lote[0]?.url_360 || currentLotObj?.vista_360_url || '',
      });
      setLoteStatusIsError(false);
      setLoteStatusMsg(`Parcela #${selectedLote} guardada en D1.`);
    } catch (err) {
      setLoteStatusIsError(true);
      setLoteStatusMsg(err instanceof Error ? err.message : 'Error al guardar cambios.');
    } finally {
      setSavingLote(false);
    }
  };

  const handleUploadLot360Files = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;
    const files = Array.from(filesList).filter((f) =>
      ['image/jpeg', 'image/webp', 'image/png'].includes(f.type)
    );
    if (files.length === 0) {
      setLoteStatusIsError(true);
      setLoteStatusMsg('Selecciona imágenes válidas (.jpg, .webp o .png).');
      return;
    }

    setUploadingLot360(true);
    setLoteStatusMsg(null);
    setLoteStatusIsError(false);
    try {
      await uploadTour360Queue(files, authToken, {
        proyectoId: config.id || 1,
        onProgress: (p) => setLot360Progress(p),
        onFileUploaded: (res) => {
          const cleanName =
            res.file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() ||
            `Toma 360° Parcela #${selectedLote}`;
          setFotos360Lote((prev) => [
            ...prev,
            {
              id: `lot360_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              titulo: cleanName,
              url_360: res.url,
              north_offset: 0,
            },
          ]);
        },
      });
      setLoteStatusIsError(false);
      setLoteStatusMsg(
        `Fotos 360° subidas a R2 para Parcela #${selectedLote}. Pulsa «Guardar Cambios» para confirmarlas en D1.`
      );
    } catch (err) {
      setLoteStatusIsError(true);
      setLoteStatusMsg(err instanceof Error ? err.message : 'Error al subir foto 360° de la parcela.');
    } finally {
      setUploadingLot360(false);
      if (lot360InputRef.current) lot360InputRef.current.value = '';
    }
  };

  const handleReleaseReservation = async (numeroLote: string) => {
    setReleasingLote(numeroLote);
    setLoteStatusMsg(null);
    setLoteStatusIsError(false);
    try {
      await onSaveLote(numeroLote, { estado: 'Disponible', fecha_reserva: null });
      if (selectedLote === numeroLote) {
        setEstado('Disponible');
      }
      setLoteStatusMsg(`Reserva de Parcela #${numeroLote} liberada a Disponible.`);
    } catch (err) {
      setLoteStatusIsError(true);
      setLoteStatusMsg(
        err instanceof Error ? err.message : 'No se pudo liberar la reserva.'
      );
    } finally {
      setReleasingLote(null);
    }
  };

  const handleCopyReferralLink = async (email: string) => {
    const link = buildSellerReferralLink(email);
    setSellerErr(null);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedSellerEmail(email);
      setTimeout(() => {
        setCopiedSellerEmail((prev) => (prev === email ? null : prev));
      }, 2600);
    } catch {
      setSellerMsg(`Copia este enlace manualmente: ${link}`);
    }
  };

  const handleCreateSellerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setCreatingSeller(true);
    setSellerErr(null);
    setSellerMsg(null);
    try {
      const res = await fetch('/api/admin/me', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          action: 'create_user',
          nombre: newSellerNombre.trim(),
          email: newSellerEmail.trim().toLowerCase(),
          password: newSellerPassword,
          rol: newSellerRol,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        users?: AdminUser[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'No se pudo registrar el vendedor.');
      }
      if (Array.isArray(data.users)) {
        setTeamUsers(data.users);
      }
      setNewSellerNombre('');
      setNewSellerEmail('');
      setNewSellerPassword('');
      setSellerMsg('Usuario registrado y enlace de referido habilitado.');
    } catch (err) {
      setSellerErr(err instanceof Error ? err.message : 'Error al registrar usuario.');
    } finally {
      setCreatingSeller(false);
    }
  };

  const handleStartNewAvance = () => {
    setEditingAvanceId('__new__');
    setAvanceTitulo('');
    setAvanceFecha('Diciembre 2026');
    setAvanceDesc('');
    setAvanceImgUrl('');
    setAvanceOrden(String(avances.length + 1));
    setAvanceMsg(null);
  };

  const handleAvanceImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvanceImg(true);
    setAvanceMsg(null);
    try {
      const uploadedUrl = await onUploadAvanceMedia(file);
      setAvanceImgUrl(uploadedUrl);
      setAvanceMsg('Fotografía subida a R2 / almacenamiento correctamente.');
    } catch (err) {
      setAvanceMsg(err instanceof Error ? err.message : 'No se pudo subir la imagen.');
    } finally {
      setUploadingAvanceImg(false);
      if (avanceFileInputRef.current) avanceFileInputRef.current.value = '';
    }
  };

  const handleSaveAvanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAvance(true);
    setAvanceMsg(null);
    try {
      await onSaveAvance({
        id: editingAvanceId && editingAvanceId !== '__new__' ? editingAvanceId : undefined,
        titulo: avanceTitulo,
        fecha: avanceFecha,
        descripcion: avanceDesc,
        imagen_url: avanceImgUrl,
        orden: Number(avanceOrden) || 1,
      });
      setAvanceMsg('Hito de avance guardado y publicado en la bitácora.');
      if (editingAvanceId === '__new__') {
        setEditingAvanceId(null);
      }
    } catch (err) {
      setAvanceMsg(err instanceof Error ? err.message : 'No se pudo guardar el hito.');
    } finally {
      setSavingAvance(false);
    }
  };

  const handleCalculateDemElevations = async () => {
    if (!geojson || geojson.features.length === 0) {
      setDemStatusIsError(true);
      setDemStatusMsg('No hay polígonos GeoJSON cargados para calcular centroides.');
      return;
    }

    setCalculatingDem(true);
    setDemStatusIsError(false);
    setDemStatusMsg(null);
    try {
      const coords: Array<{ numeroLote: string; lat: number; lng: number }> = [];
      for (const feat of geojson.features) {
        const num = String(feat.properties?.numero_lote ?? '').trim();
        if (!num) continue;
        const center = computeFeatureCentroid(feat);
        if (!center) continue;
        coords.push({ numeroLote: num, lat: center[0], lng: center[1] });
      }

      if (coords.length === 0) {
        throw new Error('No se pudieron obtener coordenadas válidas desde el GeoJSON.');
      }

      const elevationMap = await fetchOpenMeteoElevations(coords);
      const updates = Object.entries(elevationMap).map(([numero_lote, elev]) => ({
        numero_lote,
        patch: { cota_min_m: elev, cota_max_m: elev },
      }));

      if (updates.length === 0) {
        throw new Error('La API DEM satelital no devolvió elevaciones válidas.');
      }

      if (onBatchUpdateLotes) {
        await onBatchUpdateLotes(updates);
      } else {
        for (const u of updates) {
          await onSaveLote(u.numero_lote, u.patch);
        }
      }

      const elevVals = Object.values(elevationMap);
      const minElev = Math.min(...elevVals);
      const maxElev = Math.max(...elevVals);
      const baseDepth = Number(config.pozo_profundidad_base_m ?? 25) || 25;
      const factor = Number(config.pozo_factor_gradiente ?? 0.75) || 0.75;
      const minDepth = Math.round(baseDepth);
      const maxDepth = Math.round(baseDepth + (maxElev - minElev) * factor);

      setDemStatusIsError(false);
      setDemStatusMsg(
        `Cotas DEM satelitales actualizadas en D1 para ${updates.length} parcelas (rango ${minElev}–${maxElev} m s.n.m. · napa estimada entre ${minDepth} y ${maxDepth} m).`
      );
    } catch (err) {
      setDemStatusIsError(true);
      setDemStatusMsg(
        err instanceof Error
          ? err.message
          : 'Error al consultar la API satelital de elevación (Open-Meteo).'
      );
    } finally {
      setCalculatingDem(false);
    }
  };

  const handleDeleteAvanceClick = async (id: string) => {
    setAvanceMsg(null);
    try {
      await onDeleteAvance(id);
      setEditingAvanceId(null);
      setAvanceMsg('Hito eliminado de la bitácora.');
    } catch (err) {
      setAvanceMsg(err instanceof Error ? err.message : 'No se pudo eliminar el hito.');
    }
  };



  return (
    <div className="min-h-screen bg-[#F8F9FA] text-zinc-900 amuley-print-reset-container">
      <header className="theme-primary-bar px-4 sm:px-6 min-h-14 py-2 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30 print:hidden amuley-print-hide">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToMap}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Volver al Plano Público</span>
          </button>
          <div className="inline-flex items-center gap-2.5 min-w-0">
            <AmuleyLogo
              className="w-8 h-8 shrink-0 text-xs"
              alt={config.brand_name}
              logoUrl={logoUrl || config.logo_url || config.logo_data_url}
              logoDataUrl={config.logo_data_url}
              brandName={config.brand_name}
              slug={config.slug}
              brandColor={config.brand_color}
            />
            <span className="font-display font-semibold text-sm truncate">
              Panel de Gestión Equipo · {config.brand_name}
            </span>
          </div>
        </div>
        {adminUser && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">

            <span className="text-xs opacity-85 hidden xl:inline">
              {adminUser.nombre} ({adminUser.email})
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Salir</span>
            </button>
          </div>
        )}
      </header>

      {!authToken || !adminUser ? (
        <div className="max-w-md mx-auto px-6 py-16">
          <div className="rounded-xl border border-zinc-200 bg-white p-7 space-y-5">
            <div className="flex justify-center">
              <AmuleyLogo
                className="w-16 h-16 text-xl"
                alt={config.brand_name}
                logoUrl={logoUrl || config.logo_url || config.logo_data_url}
                logoDataUrl={config.logo_data_url}
                brandName={config.brand_name}
                slug={config.slug}
                brandColor={config.brand_color}
              />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2D6A4F]">
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Autenticación Equipo</span>
              </div>
              <h1 className="font-display text-xl font-bold text-zinc-900">
                {checkingAuth
                  ? 'Verificando sesión...'
                  : needsSetup
                  ? 'Configurar Primer Administrador'
                  : 'Iniciar sesión en Panel de Equipo'}
              </h1>
              <p className="text-xs text-zinc-600 leading-relaxed">
                {needsSetup
                  ? 'Crea la primera cuenta administrativa en la tabla usuarios para proteger los cambios en D1 y R2.'
                  : 'Ingresa tus credenciales para editar precios, hitos de avance, polígonos GeoJSON y revisar leads.'}
              </p>
            </div>

            {!checkingAuth && (
              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {needsSetup && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Nombre completo
                    </label>
                    <input
                      type="text"
                      required
                      value={authNombre}
                      onChange={(e) => setAuthNombre(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="contacto@parcelastrawun.cl"
                    className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    {needsSetup ? 'Contraseña (mínimo 8 caracteres)' : 'Contraseña o clave de equipo'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={needsSetup ? 8 : 1}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                {authError && <p className="text-xs font-medium text-red-700">{authError}</p>}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {authSubmitting
                    ? 'Verificando...'
                    : needsSetup
                    ? 'Crear Administrador y Entrar'
                    : 'Entrar al Panel'}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : (() => {
        const expiringLegalAlerts = getExpiringLegalDocAlerts(documentosLegales);
        return (
        <div className="max-w-6xl mx-auto px-6 py-8 space-y-6 amuley-print-reset-container">
          {expiringLegalAlerts.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs print:hidden amuley-print-hide"
            >
              <div className="flex items-start gap-3 text-amber-950">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-sm text-amber-950">
                    Alerta Preventiva de Vigencia Legal CBR (90 días)
                  </p>
                  <ul className="space-y-0.5 text-amber-900">
                    {expiringLegalAlerts.map((alert) => (
                      <li key={alert.slot.id}>
                        <strong>{alert.slot.shortTitle}:</strong>{' '}
                        <span className="font-semibold">{alert.status.badgeLabel}</span>
                        {alert.status.fechaVencimiento && (
                          <span>
                            {' '}
                            (vence {formatYmdSpanish(alert.status.fechaVencimiento)})
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              {activeTab !== 'legal' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('legal')}
                  className="px-3.5 py-2 text-xs font-semibold text-amber-950 bg-amber-200/80 hover:bg-amber-300/80 border border-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Ir a ⚖️ Carpeta Legal (R2)
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-200/70 rounded-lg w-fit print:hidden amuley-print-hide">
            {(
              [
                ['lotes', 'Lotes y Precios'],
                ['plano', 'Plano Maestro (CAD DXF / GeoJSON)'],
                ['content', 'Textos y Contenido Web'],
                ['colores', 'Colores y Tema'],
                ['avances', 'Avance de Obra y Videos'],
                ['tour360', 'Recorridos Virtuales 360°'],
                ['legal', 'Carpeta Legal'],
                ['consultas', 'Leads'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === id
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'tour360' && (
            <Recorridos360Tab
              config={config}
              geojson={geojson}
              authToken={authToken}
              onSaveConfig={onSaveConfig}
            />
          )}

          {activeTab === 'plano' && (
            <PlanoGeoTab
              geojson={geojson}
              lotes={lotes}
              onUploadGeoJson={onUploadGeoJson}
              onBatchUpdateLotes={onBatchUpdateLotes}
            />
          )}

          {activeTab === 'content' && (
            <form onSubmit={handleSaveWebContentSubmit} className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-zinc-900">
                    Editor de Textos y Contenidos de la Página Pública
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Modifica todos los textos editoriales, fotografías y puntos de interés del sitio público. Se guardan en D1 (contenido_web_json).
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingWebContent}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <span>{savingWebContent ? 'Guardando en D1...' : '💾 Guardar Contenido Web'}</span>
                </button>
              </div>

              {webContentMsg && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                  {webContentMsg}
                </div>
              )}

              {/* Sección 1: Cinta y Portada Hero */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
                <div className="border-b border-zinc-200 pb-3">
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Sección 1: Cinta Móvil Superior y Portada Principal (Hero)
                  </h3>
                  <p className="text-xs text-zinc-500">Titulares principales, subtítulo, insignia y fotografía de portada (subida directa a R2).</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Cinta Móvil Superior (Marquee)
                    </label>
                    <input
                      type="text"
                      value={webMarqueeText}
                      onChange={(e) => setWebMarqueeText(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Etiqueta / Sector Hero
                    </label>
                    <input
                      type="text"
                      value={webHeroBadge}
                      onChange={(e) => setWebHeroBadge(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Titular Principal (Brand Name)
                    </label>
                    <input
                      type="text"
                      value={webHeroTitle}
                      onChange={(e) => setWebHeroTitle(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Subtítulo / Bajada Corta
                    </label>
                    <input
                      type="text"
                      value={webHeroSubtitle}
                      onChange={(e) => setWebHeroSubtitle(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Párrafo Descriptivo de Portada
                  </label>
                  <textarea
                    rows={3}
                    value={webHeroDesc}
                    onChange={(e) => setWebHeroDesc(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg leading-relaxed"
                  />
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-zinc-700">Fotografía de Portada Principal (Hero)</span>
                    <div className="flex items-center gap-2">
                      <input
                        ref={webHeroFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleWebHeroFileUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingWebHero}
                        onClick={() => webHeroFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{uploadingWebHero ? 'Subiendo a R2...' : 'Subir portada a R2'}</span>
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={webHeroImgUrl}
                    onChange={(e) => setWebHeroImgUrl(e.target.value)}
                    placeholder="/api/proyecto?media=..."
                    className="w-full px-3.5 py-2 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                  />
                  {webHeroImgUrl && (
                    <div className="relative aspect-video max-w-md rounded-xl overflow-hidden border border-zinc-200 bg-zinc-900">
                      <img src={webHeroImgUrl} alt="Hero" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-3 border-t border-zinc-200/80">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-semibold text-zinc-700 flex items-center gap-1.5">
                        <Video className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                        <span>Video de Portada Inicial (MP4 H.264)</span>
                      </span>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        Opcional · Solo se reproduce en la portada inicial (máx. 15 MB) con filtros anti-pixelado automáticos.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={webHeroVideoFileInputRef}
                        type="file"
                        accept="video/mp4,.mp4"
                        onChange={handleWebHeroVideoFileUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingWebHeroVideo}
                        onClick={() => webHeroVideoFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {uploadingWebHeroVideo ? 'Subiendo MP4 a R2...' : 'Subir clip MP4 a R2'}
                        </span>
                      </button>
                      {webHeroVideoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setWebHeroVideoUrl('');
                            setWebContentMsg(
                              'Video de portada quitado. Haz clic en "Guardar Contenido Web" para volver a la fotografía estática.'
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Quitar video</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={webHeroVideoUrl}
                    onChange={(e) => setWebHeroVideoUrl(e.target.value)}
                    placeholder="Sin video (se muestra la fotografía estática) o /api/proyecto?media=..."
                    className="w-full px-3.5 py-2 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                  />
                  {webHeroVideoUrl && (
                    <div className="relative aspect-video max-w-md rounded-xl overflow-hidden border border-zinc-200 bg-zinc-900">
                      <video
                        key={webHeroVideoUrl}
                        src={webHeroVideoUrl}
                        autoPlay
                        muted
                        loop
                        playsInline
                        poster={webHeroImgUrl || undefined}
                        className="w-full h-full object-cover hero-video-soft pointer-events-none"
                      />
                      <div className="absolute inset-0 hero-video-mesh pointer-events-none" aria-hidden="true" />
                      <div className="absolute inset-0 hero-video-vignette pointer-events-none" aria-hidden="true" />
                      <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/65 text-[10px] font-medium text-white/90">
                        Vista previa con 3 capas anti-pixelado
                      </span>
                    </div>
                  )}
                </div>

                {/* Hitos / Indicadores de Portada */}
                <div className="space-y-3 pt-4 border-t border-zinc-200">
                  <div>
                    <h4 className="text-xs font-bold text-zinc-800">
                      Hitos de Portada (4 indicadores inferiores del Hero)
                    </h4>
                    <p className="text-[11px] text-zinc-500">
                      Se guardan de forma independiente por proyecto en D1 (`contenido_web.hero.hitos`).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {webHeroHitos.map((hito, idx) => (
                      <div key={idx} className="p-3 rounded-lg border border-zinc-200 bg-zinc-50 space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          Hito #{idx + 1}
                        </p>
                        <input
                          type="text"
                          value={hito.label}
                          placeholder="Etiqueta (ej. Desde / Superficie)"
                          onChange={(e) => {
                            const next = [...webHeroHitos];
                            next[idx] = { ...next[idx], label: e.target.value };
                            setWebHeroHitos(next);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        />
                        <input
                          type="text"
                          value={hito.value}
                          placeholder="Valor destacado (ej. 5.000 m²)"
                          onChange={(e) => {
                            const next = [...webHeroHitos];
                            next[idx] = { ...next[idx], value: e.target.value };
                            setWebHeroHitos(next);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md font-semibold"
                        />
                        <input
                          type="text"
                          value={hito.detail}
                          placeholder="Bajada corta"
                          onChange={(e) => {
                            const next = [...webHeroHitos];
                            next[idx] = { ...next[idx], detail: e.target.value };
                            setWebHeroHitos(next);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sección 2: Conectividad y Entorno */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
                <div className="border-b border-zinc-200 pb-3">
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Sección 2: Conectividad y Entorno (Puntos de Interés)
                  </h3>
                  <p className="text-xs text-zinc-500">Textos, fotografía lateral (subida directa a R2) y tabla de distancias y tiempos a servicios.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Etiqueta Superior Entorno
                    </label>
                    <input
                      type="text"
                      value={webConectTag}
                      onChange={(e) => setWebConectTag(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Titular Conectividad
                    </label>
                    <input
                      type="text"
                      value={webConectTitle}
                      onChange={(e) => setWebConectTitle(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Párrafo Descriptivo Entorno
                  </label>
                  <textarea
                    rows={3}
                    value={webConectDesc}
                    onChange={(e) => setWebConectDesc(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg leading-relaxed"
                  />
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-zinc-700">Fotografía Lateral de Conectividad</span>
                    <div className="flex items-center gap-2">
                      <input
                        ref={webConectFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleWebConectFileUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingWebConect}
                        onClick={() => webConectFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{uploadingWebConect ? 'Subiendo a R2...' : 'Subir foto a R2'}</span>
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={webConectImgUrl}
                    onChange={(e) => setWebConectImgUrl(e.target.value)}
                    placeholder="/api/proyecto?media=..."
                    className="w-full px-3.5 py-2 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                  />
                  {webConectImgUrl && (
                    <div className="relative aspect-video max-w-md rounded-xl overflow-hidden border border-zinc-200 bg-zinc-900">
                      <img src={webConectImgUrl} alt="Conectividad" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-zinc-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display text-xs font-bold text-zinc-900 uppercase tracking-wider">
                      Puntos de Interés Cercanos
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        setWebPuntosInteres((prev) => [
                          ...prev,
                          {
                            id: `poi_${Date.now()}`,
                            nombre: 'Nuevo punto de interés',
                            distancia_km: 10,
                            tiempo_min: 15,
                            descripcion: 'Descripción del lugar...',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-emerald-950 bg-emerald-100 hover:bg-emerald-200 rounded-md cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar Punto</span>
                    </button>
                  </div>

                  <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-lg space-y-2.5">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={poiSearchQuery}
                        onChange={(e) => setPoiSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSearchPoiNominatim();
                          }
                        }}
                        placeholder="Buscar lugar en Chile: Playa Punta de Lobos, Pichilemu, Hospital..."
                        className="flex-1 px-3 py-2 text-xs bg-white border border-sky-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSearchPoiNominatim()}
                        disabled={searchingPois}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-60 disabled:cursor-wait rounded-md cursor-pointer transition-colors whitespace-nowrap"
                      >
                        {searchingPois ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Search className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {searchingPois ? 'Buscando...' : '🔍 Buscar y Calcular Distancia'}
                        </span>
                      </button>
                    </div>

                    {poiSearchResults.length > 0 && (
                      <div className="bg-white border border-sky-200 rounded-md divide-y divide-zinc-100 max-h-64 overflow-y-auto">
                        {poiSearchResults.map((res) => {
                          const key = String(res.place_id);
                          const isBusy = calculatingPoiId === key;
                          const shortTitle =
                            res.name?.trim() ||
                            res.display_name.split(',')[0]?.trim() ||
                            res.display_name;
                          return (
                            <button
                              key={res.place_id}
                              type="button"
                              disabled={Boolean(calculatingPoiId)}
                              onClick={() => void handleSelectNominatimResult(res)}
                              className="w-full text-left px-3 py-2 hover:bg-sky-50 disabled:opacity-60 transition-colors flex items-start justify-between gap-3 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-zinc-900 truncate flex items-center gap-1.5">
                                  <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                  <span className="truncate">{shortTitle}</span>
                                </div>
                                <div className="text-[11px] text-zinc-500 line-clamp-1 pl-5">
                                  {res.display_name}
                                </div>
                              </div>
                              <span className="shrink-0 text-[11px] font-semibold text-sky-700 bg-sky-100 px-2 py-0.5 rounded">
                                {isBusy ? 'Calculando...' : 'Agregar'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {poiDetectMsg && (
                    <div
                      role="status"
                      className={`text-xs px-3 py-2 rounded-lg border ${
                        poiDetectIsError
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-sky-50 text-sky-900 border-sky-200'
                      }`}
                    >
                      {poiDetectMsg}
                    </div>
                  )}

                  <div className="space-y-3">
                    {webPuntosInteres.map((poi, idx) => (
                      <div key={poi.id || idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3 bg-zinc-50 rounded-lg border border-zinc-200 items-center">
                        <div className="sm:col-span-4">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Nombre</label>
                          <input
                            type="text"
                            value={poi.nombre}
                            onChange={(e) => {
                              const val = e.target.value;
                              setWebPuntosInteres((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, nombre: val } : p))
                              );
                            }}
                            className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded-md bg-white"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Km</label>
                          <input
                            type="number"
                            step="0.1"
                            value={poi.distancia_km}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              setWebPuntosInteres((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, distancia_km: val } : p))
                              );
                            }}
                            className="w-full px-2.5 py-1.5 text-xs font-mono-nums border border-zinc-300 rounded-md bg-white"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Minutos</label>
                          <input
                            type="number"
                            value={poi.tiempo_min}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10) || 0;
                              setWebPuntosInteres((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, tiempo_min: val } : p))
                              );
                            }}
                            className="w-full px-2.5 py-1.5 text-xs font-mono-nums border border-zinc-300 rounded-md bg-white"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Descripción</label>
                          <input
                            type="text"
                            value={poi.descripcion}
                            onChange={(e) => {
                              const val = e.target.value;
                              setWebPuntosInteres((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, descripcion: val } : p))
                              );
                            }}
                            className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded-md bg-white"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              setWebPuntosInteres((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                            title="Eliminar punto"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sección 3: Compra con Tranquilidad */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
                <div className="border-b border-zinc-200 pb-3">
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Sección 3: Compra con Tranquilidad (Respaldo y Pagos)
                  </h3>
                  <p className="text-xs text-zinc-500">Títulos, los 4 pilares de respaldo legal y las 2 modalidades comerciales.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Título de Sección</label>
                    <input
                      type="text"
                      value={webCompraTitulo}
                      onChange={(e) => setWebCompraTitulo(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Subtítulo / Bajada</label>
                    <input
                      type="text"
                      value={webCompraSub}
                      onChange={(e) => setWebCompraSub(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <h4 className="font-display text-xs font-bold text-zinc-900 uppercase tracking-wider">
                    4 Pilares de Respaldo Legal y Técnico
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {webCompraConfig.pilares.map((pilar, pIdx) => (
                      <div key={pIdx} className="p-4 bg-zinc-50 rounded-lg border border-zinc-200 space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={pilar.numero}
                            onChange={(e) => {
                              const val = e.target.value;
                              setWebCompraConfig((prev) => ({
                                ...prev,
                                pilares: prev.pilares.map((p, i) => (i === pIdx ? { ...p, numero: val } : p)),
                              }));
                            }}
                            className="w-16 px-2 py-1 text-xs font-mono-nums border border-zinc-300 rounded bg-white font-semibold"
                          />
                          <input
                            type="text"
                            value={pilar.titulo}
                            onChange={(e) => {
                              const val = e.target.value;
                              setWebCompraConfig((prev) => ({
                                ...prev,
                                pilares: prev.pilares.map((p, i) => (i === pIdx ? { ...p, titulo: val } : p)),
                              }));
                            }}
                            className="flex-1 px-2.5 py-1 text-xs border border-zinc-300 rounded bg-white font-semibold"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={pilar.detalle}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWebCompraConfig((prev) => ({
                              ...prev,
                              pilares: prev.pilares.map((p, i) => (i === pIdx ? { ...p, detalle: val } : p)),
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded bg-white leading-relaxed"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-4 border-t border-zinc-200">
                  <h4 className="font-display text-xs font-bold text-zinc-900 uppercase tracking-wider">
                    Modalidades Comerciales (Contado y Crédito)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Modalidad 1 */}
                    <div className="p-4 bg-zinc-50 rounded-lg border border-zinc-200 space-y-2">
                      <p className="text-[11px] font-semibold text-[#2D6A4F]">Modalidad 1 (Contado)</p>
                      <input
                        type="text"
                        value={webCompraConfig.modalidad1.titulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad1: { ...prev.modalidad1, titulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1 text-xs font-semibold border border-zinc-300 rounded bg-white"
                      />
                      <input
                        type="text"
                        value={webCompraConfig.modalidad1.subtitulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad1: { ...prev.modalidad1, subtitulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1 text-xs border border-zinc-300 rounded bg-white text-zinc-500"
                      />
                      <textarea
                        rows={2}
                        value={webCompraConfig.modalidad1.descripcion}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad1: { ...prev.modalidad1, descripcion: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded bg-white leading-relaxed"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={webCompraConfig.modalidad1.tag_izq}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWebCompraConfig((prev) => ({
                              ...prev,
                              modalidad1: { ...prev.modalidad1, tag_izq: val },
                            }));
                          }}
                          className="px-2 py-1 text-xs border border-zinc-300 rounded bg-white"
                        />
                        <input
                          type="text"
                          value={webCompraConfig.modalidad1.tag_der}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWebCompraConfig((prev) => ({
                              ...prev,
                              modalidad1: { ...prev.modalidad1, tag_der: val },
                            }));
                          }}
                          className="px-2 py-1 text-xs border border-zinc-300 rounded bg-white"
                        />
                      </div>
                    </div>

                    {/* Modalidad 2 */}
                    <div className="p-4 bg-zinc-50 rounded-lg border border-zinc-200 space-y-2">
                      <p className="text-[11px] font-semibold text-[#2D6A4F]">Modalidad 2 (Financiamiento)</p>
                      <input
                        type="text"
                        value={webCompraConfig.modalidad2.titulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad2: { ...prev.modalidad2, titulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1 text-xs font-semibold border border-zinc-300 rounded bg-white"
                      />
                      <input
                        type="text"
                        value={webCompraConfig.modalidad2.subtitulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad2: { ...prev.modalidad2, subtitulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1 text-xs border border-zinc-300 rounded bg-white text-zinc-500"
                      />
                      <textarea
                        rows={2}
                        value={webCompraConfig.modalidad2.descripcion}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad2: { ...prev.modalidad2, descripcion: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded bg-white leading-relaxed"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={webCompraConfig.modalidad2.tag_izq}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWebCompraConfig((prev) => ({
                              ...prev,
                              modalidad2: { ...prev.modalidad2, tag_izq: val },
                            }));
                          }}
                          className="px-2 py-1 text-xs border border-zinc-300 rounded bg-white"
                        />
                        <input
                          type="text"
                          value={webCompraConfig.modalidad2.tag_der}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWebCompraConfig((prev) => ({
                              ...prev,
                              modalidad2: { ...prev.modalidad2, tag_der: val },
                            }));
                          }}
                          className="px-2 py-1 text-xs border border-zinc-300 rounded bg-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sección 4: Agenda Visita y Pie de Página */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
                <div className="border-b border-zinc-200 pb-3">
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Sección 4: Agenda Visita, Contacto y Pie de Página
                  </h3>
                  <p className="text-xs text-zinc-500">Titulares de contacto, correo de atención, WhatsApp comercial y texto legal del footer.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Titular de Contacto</label>
                    <input
                      type="text"
                      value={webContactoTitulo}
                      onChange={(e) => setWebContactoTitulo(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">WhatsApp Comercial (Ej. 56987654321)</label>
                    <input
                      type="text"
                      value={webWhatsappNum}
                      onChange={(e) => setWebWhatsappNum(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Descripción del Formulario de Visita</label>
                  <textarea
                    rows={3}
                    value={webContactoDesc}
                    onChange={(e) => setWebContactoDesc(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Correo de Contacto</label>
                    <input
                      type="email"
                      value={webContactoEmail}
                      onChange={(e) => setWebContactoEmail(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Texto Legal del Pie de Página (Footer)</label>
                    <input
                      type="text"
                      value={webContactoPie}
                      onChange={(e) => setWebContactoPie(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Sección Multimedia: Encabezados de Videos y Recorridos Virtuales 360° */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
                <div className="border-b border-zinc-200 pb-3">
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Encabezados de Videos y Recorridos Virtuales 360°
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Si dejas un campo vacío, la web pública mostrará automáticamente el texto por defecto.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-4">
                    <p className="text-xs font-semibold text-zinc-800">
                      Sección Videos Promocionales
                    </p>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Título de Videos
                      </label>
                      <input
                        type="text"
                        value={webVideosTitulo}
                        onChange={(e) => setWebVideosTitulo(e.target.value)}
                        placeholder="Videos Promocionales y Recorridos en Terreno"
                        className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Bajada / Subtítulo de Videos
                      </label>
                      <textarea
                        rows={2}
                        value={webVideosBajada}
                        onChange={(e) => setWebVideosBajada(e.target.value)}
                        placeholder="Descubre las vistas panorámicas, caminos de servidumbre, vegetación nativa y topografía real de nuestro proyecto a través de nuestros registros audiovisuales."
                        className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg leading-relaxed bg-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-4">
                    <p className="text-xs font-semibold text-zinc-800">
                      Sección Recorridos Virtuales 360°
                    </p>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Título de Recorridos 360°
                      </label>
                      <input
                        type="text"
                        value={webRecorridosTitulo}
                        onChange={(e) => setWebRecorridosTitulo(e.target.value)}
                        placeholder="Explora cada sector en vista esférica interactiva"
                        className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Bajada / Subtítulo de Recorridos 360°
                      </label>
                      <textarea
                        rows={2}
                        value={webRecorridosBajada}
                        onChange={(e) => setWebRecorridosBajada(e.target.value)}
                        placeholder="Selecciona una colección para navegar sus tomas panorámicas conectadas, girar libremente en 360° y orientarte con la brújula y el radar."
                        className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg leading-relaxed bg-white"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Sección 5: Logo y Datos de Parcelas Trawün */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
                <div className="border-b border-zinc-200 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <AmuleyLogo
                      className="w-14 h-14 shrink-0 text-base"
                      alt={config.brand_name}
                      logoUrl={logoUrl || config.logo_url || config.logo_data_url}
                      logoDataUrl={config.logo_data_url}
                      brandName={config.brand_name}
                      slug={config.slug}
                      brandColor={config.brand_color}
                    />
                    <div>
                      <h3 className="font-display text-sm font-bold text-zinc-900">
                        Logo Oficial y Datos de {config.brand_name}
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Sube el logo propio en PNG, JPG o WebP a R2 y define los costos llave en mano referenciales.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <input
                      ref={logoFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{uploadingLogo ? 'Subiendo...' : 'Subir Logo'}</span>
                    </button>
                    {logoUrl && (
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={handleRemoveLogo}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Quitar</span>
                      </button>
                    )}
                    {onOpenLogoModal && (
                      <button
                        type="button"
                        onClick={onOpenLogoModal}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 border border-zinc-200 rounded-lg cursor-pointer"
                      >
                        <span>Ver insignia</span>
                      </button>
                    )}
                  </div>
                </div>
                {logoUploadMsg && (
                  <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                    {logoUploadMsg}
                  </p>
                )}
                {logoUploadErr && (
                  <p className="text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                    {logoUploadErr}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Estado legal general</label>
                    <input
                      type="text"
                      value={projectLegal}
                      onChange={(e) => setProjectLegal(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Escrituración y CBR (CLP)</label>
                    <input
                      type="number"
                      value={costEscritura}
                      onChange={(e) => setCostEscritura(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Pozo / Agua (CLP)</label>
                    <input
                      type="number"
                      value={costAgua}
                      onChange={(e) => setCostAgua(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Fosa séptica (CLP)</label>
                    <input
                      type="number"
                      value={costFosa}
                      onChange={(e) => setCostFosa(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Cerco perimetral (CLP)</label>
                    <input
                      type="number"
                      value={costCerco}
                      onChange={(e) => setCostCerco(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>
            </form>
          )}

          {activeTab === 'lotes' && (() => {
            const expiredReservations = lotes.filter((l) => getReservationStatus(l).expired);
            const currentLoteRecord = lotes.find((l) => l.numero_lote === selectedLote);
            const currentResStatus = currentLoteRecord
              ? getReservationStatus(currentLoteRecord)
              : null;

            return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-zinc-900">
                    Resumen Financiero, Inventario y Precios
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Gestión centralizada con vencimiento automático de reservas (72h) y exportación a Excel.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={downloadingBrochure}
                    onClick={async () => {
                      setDownloadingBrochure(true);
                      try {
                        await descargarBrochureProyectoPDF({
                          config,
                          lotes,
                          documentosLegales,
                          ufRate: activeUfRate,
                          dolarRate: activeDolarRate,
                        });
                      } finally {
                        setDownloadingBrochure(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <span>
                      {downloadingBrochure
                        ? 'Generando Brochure PDF...'
                        : '📕 Descargar Brochure del Proyecto (PDF)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStartAutoClassifyEntornos}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-950 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <span>🏷️ Auto-clasificar entornos según topografía y cota</span>
                  </button>
                  <button
                    type="button"
                    disabled={calculatingDem}
                    onClick={() => void handleCalculateDemElevations()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-sky-950 bg-sky-100 hover:bg-sky-200 border border-sky-300 disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <span>
                      {calculatingDem
                        ? 'Consultando DEM Satelital...'
                        : '🛰️ Calcular Cotas y Estimar Napas (DEM Satelital)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportInventarioExcelCsv(
                        lotes,
                        activeUfRate,
                        activeDolarRate,
                        config.brand_name
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                    <span>📊 Exportar Sábana Excel (.CSV)</span>
                  </button>
                </div>
              </div>

              {demStatusMsg && (
                <div
                  className={`rounded-lg border px-4 py-3 text-xs font-medium ${
                    demStatusIsError
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-sky-50 border-sky-200 text-sky-950'
                  }`}
                >
                  {demStatusMsg}
                </div>
              )}

              {expiredReservations.length > 0 && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-red-900 font-semibold text-sm">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                    <span>
                      ⚠️ Reserva Vencida (+72h): {expiredReservations.length}{' '}
                      {expiredReservations.length === 1
                        ? 'parcela excedió el plazo de reserva'
                        : 'parcelas excedieron el plazo de reserva'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {expiredReservations.map((exp) => (
                      <div
                        key={exp.numero_lote}
                        className="inline-flex items-center gap-2.5 bg-white border border-red-200 rounded-lg px-3 py-1.5 text-xs"
                      >
                        <span className="font-semibold text-zinc-900">
                          Parcela #{exp.numero_lote}
                        </span>
                        <span className="text-red-700 font-medium">⚠️ +72h</span>
                        <button
                          type="button"
                          onClick={() => handleReleaseReservation(exp.numero_lote)}
                          disabled={releasingLote === exp.numero_lote}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                        >
                          <Unlock className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {releasingLote === exp.numero_lote ? 'Liberando...' : 'Liberar Reserva'}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <FinancialSummaryBar
                lotes={lotes}
                ufRate={activeUfRate}
                dolarRate={activeDolarRate}
                ufFecha={ufFecha}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 rounded-xl border border-zinc-200 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                  Selecciona una parcela
                </div>
                <div className="divide-y divide-zinc-200">
                  {lotes.map((l) => {
                    const resStatus = getReservationStatus(l);
                    return (
                    <button
                      key={l.numero_lote}
                      type="button"
                      onClick={() => {
                        setSelectedLote(l.numero_lote);
                        setLoteStatusMsg(null);
                        setLoteStatusIsError(false);
                        setCorrelativeInlineError(null);
                      }}
                      className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        l.numero_lote === selectedLote ? 'bg-emerald-50' : 'hover:bg-zinc-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-display text-sm font-semibold text-zinc-900">
                          Parcela #{l.numero_lote}{' '}
                          <span className="text-xs font-normal font-mono-nums text-zinc-500">
                            · Rol {l.rol_sii}
                          </span>
                        </p>
                        <p className="text-xs text-zinc-500 font-mono-nums">
                          {formatSquareMeters(l.superficie_m2)} (Útil{' '}
                          {formatSquareMeters(
                            Number.isFinite(l.superficie_util_m2)
                              ? l.superficie_util_m2
                              : Math.max(0, l.superficie_m2 - (l.superficie_servidumbre_m2 ?? 0))
                          )}
                          ) · {formatCLP(l.precio_clp)}
                        </p>
                        {resStatus.isReserved && (
                          <p
                            className={`text-[11px] font-semibold mt-0.5 ${
                              resStatus.expired ? 'text-red-700' : 'text-amber-700'
                            }`}
                          >
                            {resStatus.remainingLabel}
                          </p>
                        )}
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          l.estado === 'Disponible'
                            ? 'text-emerald-700'
                            : l.estado === 'Reservado'
                            ? resStatus.expired
                              ? 'text-red-700'
                              : 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {l.estado}
                      </span>
                    </button>
                    );
                  })}
                </div>
              </div>

              <form
                onSubmit={handleSaveLoteSubmit}
                className="lg:col-span-8 rounded-xl border border-zinc-200 bg-white p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200">
                  <div>
                    <h2 className="font-display text-lg font-bold text-zinc-900">
                      Editar Parcela #{selectedLote}
                    </h2>
                    {currentResStatus?.isReserved && (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold ${
                            currentResStatus.expired
                              ? 'bg-red-100 text-red-800 border border-red-200'
                              : 'bg-amber-100 text-amber-800 border border-amber-200'
                          }`}
                        >
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>{currentResStatus.remainingLabel}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleReleaseReservation(selectedLote)}
                          disabled={releasingLote === selectedLote}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                        >
                          <Unlock className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {releasingLote === selectedLote
                              ? 'Liberando...'
                              : 'Liberar a Disponible'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-1 p-1 bg-zinc-100 rounded-lg border border-zinc-200">
                    {ESTADOS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setEstado(opt)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          estado === opt
                            ? 'bg-white text-zinc-900 shadow-xs'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-50 p-3 rounded-lg border border-zinc-200">
                  <div>
                    <span className="text-xs font-semibold text-zinc-900">Moneda Maestra del Lote</span>
                    <p className="text-[11px] text-zinc-500">
                      {precioModoMaster === 'uf'
                        ? 'Fijado en UF: el valor en CLP y USD se recalcula cada día según la UF del Banco Central.'
                        : 'Fijado en CLP: el valor maestro en pesos se mantiene fijo y la UF es referencial.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-zinc-500 hidden sm:inline">
                      ≈ {formatUSD(Math.round(Number(precioClp || 0) / activeDolarRate))} USD
                    </span>
                    <div className="flex gap-1 p-1 bg-zinc-200/80 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setPrecioModoMaster('uf')}
                        className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          precioModoMaster === 'uf'
                            ? 'bg-[#2D6A4F] text-white shadow-xs'
                            : 'text-zinc-700 hover:text-zinc-900'
                        }`}
                      >
                        Maestro UF
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrecioModoMaster('clp')}
                        className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          precioModoMaster === 'clp'
                            ? 'bg-[#2D6A4F] text-white shadow-xs'
                            : 'text-zinc-700 hover:text-zinc-900'
                        }`}
                      >
                        Maestro CLP ($)
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">Rol SII</label>
                    <input
                      type="text"
                      value={rolSii}
                      onChange={(e) => {
                        setRolSii(e.target.value);
                        if (correlativeInlineError) setCorrelativeInlineError(null);
                      }}
                      placeholder="Ej. 1140-367"
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                    <button
                      type="button"
                      onClick={handleStartCorrelative}
                      title="Autocompletar roles correlativos siguientes a partir del Rol actual"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#2D6A4F] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer text-center"
                    >
                      <ListOrdered className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Autocompletar roles correlativos siguientes</span>
                    </button>
                    {correlativeInlineError && (
                      <p className="text-[11px] font-medium text-red-700 leading-snug">
                        {correlativeInlineError}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Precio CLP ($) {precioModoMaster === 'clp' ? '· (Maestro)' : '· (Calculado)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={precioClp}
                      onChange={(e) => handleClpChange(e.target.value)}
                      className={`w-full px-3 py-2 text-sm font-mono-nums border rounded-lg ${
                        precioModoMaster === 'clp' ? 'border-[#2D6A4F] bg-emerald-50/30 font-semibold' : 'border-zinc-300'
                      }`}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Precio UF {precioModoMaster === 'uf' ? '· (Maestro)' : '· (Calculado)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={precioUf}
                      onChange={(e) => {
                        handleUfChange(e.target.value);
                        if (proportionalInlineError) setProportionalInlineError(null);
                      }}
                      className={`w-full px-3 py-2 text-sm font-mono-nums border rounded-lg ${
                        precioModoMaster === 'uf' ? 'border-[#2D6A4F] bg-emerald-50/30 font-semibold' : 'border-zinc-300'
                      }`}
                      required
                    />
                    <button
                      type="button"
                      onClick={handleStartProportionalPricing}
                      title="Calcular tarifa UF/m² de esta parcela y aplicarla proporcionalmente"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#2D6A4F] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer text-center"
                    >
                      <Calculator className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Aplicar tarifa UF/m² a todas las parcelas</span>
                    </button>
                    {proportionalInlineError && (
                      <p className="text-[11px] font-medium text-red-700 leading-snug">
                        {proportionalInlineError}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Superficie Total (m²)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Ej. 5000 o 642,2"
                      value={superficie}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSuperficie(val);
                        const parsedTotal = parseSurfaceDecimal(val);
                        const parsedServ = parseSurfaceDecimal(superficieServidumbre);
                        const totalNum = Number.isFinite(parsedTotal) ? parsedTotal : 0;
                        const servNum = Number.isFinite(parsedServ) ? Math.max(0, parsedServ) : 0;
                        setSuperficieUtil(
                          formatDecimalForInput(Math.max(0, roundTo2Decimals(totalNum - servNum)))
                        );
                      }}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Superficie de Servidumbre (m²)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Ej. 0 o 642,2"
                      value={superficieServidumbre}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSuperficieServidumbre(val);
                        const parsedTotal = parseSurfaceDecimal(superficie);
                        const parsedServ = parseSurfaceDecimal(val);
                        const totalNum = Number.isFinite(parsedTotal) ? parsedTotal : 0;
                        const servNum = Number.isFinite(parsedServ) ? Math.max(0, parsedServ) : 0;
                        setSuperficieUtil(
                          formatDecimalForInput(Math.max(0, roundTo2Decimals(totalNum - servNum)))
                        );
                      }}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Superficie Útil (m²) · Auto (Total - Serv.)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Ej. 4357,8"
                      value={superficieUtil}
                      onChange={(e) => setSuperficieUtil(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums font-semibold text-[#2D6A4F] bg-emerald-50/40 border border-emerald-300 rounded-lg"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Topografía / Categoría de Entorno
                    </label>
                    <select
                      aria-label="Seleccionar categoría de entorno"
                      value={
                        entornoCategorySuggestions.find(
                          (cat) => cat.toLowerCase() === normalizeEntornoLabel(topografia).toLowerCase()
                        ) || ''
                      }
                      onChange={(e) => {
                        if (e.target.value) setTopografia(e.target.value);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-300 rounded-lg text-zinc-700"
                    >
                      <option value="">Elegir categoría o escribir texto libre abajo...</option>
                      {entornoCategorySuggestions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={topografia}
                      onChange={(e) => setTopografia(e.target.value)}
                      placeholder="Ej. Loma Alta · Vista Despejada"
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Orientación Solar
                    </label>
                    <input
                      type="text"
                      value={orientacion}
                      onChange={(e) => setOrientacion(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Cota Mínima (m)
                    </label>
                    <input
                      type="number"
                      value={cotaMin}
                      onChange={(e) => setCotaMin(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Cota Máxima (m)
                    </label>
                    <input
                      type="number"
                      value={cotaMax}
                      onChange={(e) => setCotaMax(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Pendiente (%)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      value={pendiente}
                      onChange={(e) => setPendiente(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Notas técnicas
                  </label>
                  <textarea
                    rows={2}
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                {/* Fotos 360° individuales de la parcela (protegidas ante re-importación DXF) */}
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-[#2D6A4F] shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-semibold text-zinc-900">
                          Fotos 360° de Parcela #{selectedLote} ({fotos360Lote.length})
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          Activa el interruptor «Vista 360°» en la ficha pública. Protegidas al re-importar DXF.
                        </p>
                      </div>
                    </div>

                    <input
                      ref={lot360InputRef}
                      type="file"
                      accept="image/jpeg,image/webp,image/png"
                      multiple
                      className="hidden"
                      onChange={(e) => handleUploadLot360Files(e.target.files)}
                    />
                    <button
                      type="button"
                      disabled={uploadingLot360}
                      onClick={() => lot360InputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{uploadingLot360 ? 'Optimizando/subiendo...' : 'Subir fotos 360°'}</span>
                    </button>
                  </div>

                  {uploadingLot360 && lot360Progress && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-emerald-900">
                        <span className="truncate">
                          {lot360Progress.phase === 'optimizing' ? 'Optimizando' : 'Subiendo a R2'}{' '}
                          ({lot360Progress.index + 1}/{lot360Progress.total}): {lot360Progress.filename}
                        </span>
                        <span className="font-mono-nums">{lot360Progress.percent}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-emerald-200 overflow-hidden">
                        <div
                          className="h-full bg-[#2D6A4F] transition-all"
                          style={{ width: `${lot360Progress.percent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {fotos360Lote.length > 0 && (
                    <div className="space-y-2">
                      {fotos360Lote.map((f, idx) => (
                        <div
                          key={f.id || `${idx}`}
                          className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 p-2 rounded-lg border border-zinc-200 bg-white"
                        >
                          <img
                            src={f.url_360}
                            alt={f.titulo}
                            className="w-16 h-9 object-cover rounded border border-zinc-200 shrink-0 bg-zinc-900"
                          />
                          <input
                            type="text"
                            value={f.titulo}
                            onChange={(e) =>
                              setFotos360Lote((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, titulo: e.target.value } : item
                                )
                              )
                            }
                            aria-label={`Título foto 360° ${idx + 1}`}
                            className="flex-1 min-w-[140px] px-2 py-1 text-xs border border-zinc-300 rounded"
                          />
                          <input
                            type="number"
                            min={0}
                            max={359}
                            value={f.north_offset ?? 0}
                            onChange={(e) =>
                              setFotos360Lote((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        north_offset: Math.max(
                                          0,
                                          Math.min(359, Number(e.target.value) || 0)
                                        ),
                                      }
                                    : item
                                )
                              )
                            }
                            title="Offset Norte (°)"
                            className="w-16 px-2 py-1 text-xs font-mono-nums border border-zinc-300 rounded"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setFotos360Lote((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Eliminar foto 360°"
                            className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="submit"
                    disabled={savingLote || uploadingLot360}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{savingLote ? 'Guardando...' : 'Guardar Cambios'}</span>
                  </button>
                  {loteStatusMsg && (
                    <p
                      className={`text-xs font-medium ${
                        loteStatusIsError ? 'text-red-700' : 'text-emerald-800'
                      }`}
                    >
                      {loteStatusMsg}
                    </p>
                  )}
                </div>
              </form>
              </div>
            </div>
            );
          })()}

          {activeTab === 'avances' && (
            <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 rounded-xl border border-zinc-200 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-600">
                    Hitos publicados ({avances.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleStartNewAvance}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Nuevo Hito</span>
                  </button>
                </div>
                <div className="divide-y divide-zinc-200">
                  {avances.map((a) => (
                    <div
                      key={a.id}
                      onClick={() => {
                        setEditingAvanceId(a.id);
                        setAvanceMsg(null);
                      }}
                      className={`p-4 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        editingAvanceId === a.id ? 'bg-emerald-50' : 'hover:bg-zinc-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[#2D6A4F]">{a.fecha}</p>
                        <p className="font-display text-sm font-semibold text-zinc-900 truncate">
                          {a.titulo}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAvanceClick(a.id);
                        }}
                        aria-label={`Eliminar hito ${a.titulo}`}
                        className="p-1.5 text-zinc-400 hover:text-red-600 rounded-md cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleSaveAvanceSubmit}
                className="lg:col-span-7 rounded-xl border border-zinc-200 bg-white p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-bold text-zinc-900 pb-3 border-b border-zinc-200">
                  {editingAvanceId === '__new__'
                    ? 'Agregar nuevo hito de avance'
                    : 'Editar hito de avance'}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Título del hito
                    </label>
                    <input
                      type="text"
                      required
                      value={avanceTitulo}
                      onChange={(e) => setAvanceTitulo(e.target.value)}
                      placeholder="Ej. Estacado topográfico de deslindes"
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Fecha visita terreno
                    </label>
                    <input
                      type="text"
                      required
                      value={avanceFecha}
                      onChange={(e) => setAvanceFecha(e.target.value)}
                      placeholder="Ej. Diciembre 2026"
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      URL de fotografía (R2 o enlace directo)
                    </label>
                    <input
                      type="text"
                      value={avanceImgUrl}
                      onChange={(e) => setAvanceImgUrl(e.target.value)}
                      placeholder="/api/proyecto?media=media/avances/foto.jpg"
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Orden</label>
                    <input
                      type="number"
                      min={1}
                      value={avanceOrden}
                      onChange={(e) => setAvanceOrden(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <input
                    ref={avanceFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvanceImageFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingAvanceImg}
                    onClick={() => avanceFileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-zinc-800 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 rounded-lg cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {uploadingAvanceImg
                        ? 'Subiendo fotografía...'
                        : 'Subir foto desde dispositivo a R2'}
                    </span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Descripción del avance
                  </label>
                  <textarea
                    rows={3}
                    value={avanceDesc}
                    onChange={(e) => setAvanceDesc(e.target.value)}
                    placeholder="Detalle técnico de los trabajos ejecutados en terreno..."
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="submit"
                    disabled={savingAvance}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{savingAvance ? 'Guardando...' : 'Guardar Hito'}</span>
                  </button>
                  {avanceMsg && (
                    <p className="text-xs font-medium text-emerald-800">{avanceMsg}</p>
                  )}
                </div>
              </form>
            </div>
            <VideosYouTubeTab config={config} onSaveConfig={onSaveConfig} />
            </div>
          )}

          {activeTab === 'consultas' && (() => {
            const sellersList: AdminUser[] =
              teamUsers.length > 0 ? teamUsers : adminUser ? [adminUser] : [];
            const referredSet = new Set<string>(
              leads
                .map((l) => (l.vendedor_referido_email || '').trim().toLowerCase())
                .filter(Boolean)
            );
            sellersList.forEach((u) => {
              if (u.email) referredSet.add(u.email.trim().toLowerCase());
            });
            const sellerOptions = Array.from(referredSet).sort();

            const filteredLeads = leads.filter((c) => {
              const ref = (c.vendedor_referido_email || '').trim().toLowerCase();
              if (leadSellerFilter === 'todos') return true;
              if (leadSellerFilter === 'organico') return !ref;
              return ref === leadSellerFilter;
            });

            return (
              <div className="space-y-6">
                <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Link2 className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
                      <h2 className="font-display text-sm font-semibold text-zinc-800">
                        Enlaces de Seguimiento por Vendedor (?ref=email_vendedor)
                      </h2>
                    </div>
                    {adminUser && (
                      <button
                        type="button"
                        onClick={() => void handleCopyReferralLink(adminUser.email)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer"
                      >
                        {copiedSellerEmail === adminUser.email ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {copiedSellerEmail === adminUser.email
                            ? '✓ Enlace copiado'
                            : '🔗 Copiar mi enlace de vendedor'}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="p-5 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {sellersList.map((u) => {
                        const url = buildSellerReferralLink(u.email);
                        const count = leads.filter(
                          (l) =>
                            (l.vendedor_referido_email || '').trim().toLowerCase() ===
                            u.email.trim().toLowerCase()
                        ).length;
                        return (
                          <div
                            key={u.email}
                            className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 flex flex-col justify-between gap-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-zinc-900 truncate">
                                  {u.nombre}{' '}
                                  <span className="font-normal text-zinc-500">({u.rol})</span>
                                </p>
                                <p className="text-[11px] font-mono-nums text-zinc-600 truncate">
                                  {u.email}
                                </p>
                              </div>
                              <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-semibold shrink-0">
                                {count} {count === 1 ? 'lead' : 'leads'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 bg-white border border-zinc-200 rounded-md px-2.5 py-1.5">
                              <span className="text-[11px] font-mono-nums text-zinc-500 truncate">
                                {url}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyReferralLink(u.email)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#2D6A4F] hover:bg-emerald-50 rounded-md shrink-0 cursor-pointer"
                              >
                                {copiedSellerEmail === u.email ? (
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3 h-3" aria-hidden="true" />
                                )}
                                <span>
                                  {copiedSellerEmail === u.email ? 'Copiado' : 'Copiar'}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <form
                      onSubmit={handleCreateSellerSubmit}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 space-y-3"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800">
                        <UserPlus className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
                        <span>Registrar Vendedor o Miembro del Equipo</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          type="text"
                          required
                          placeholder="Nombre completo"
                          value={newSellerNombre}
                          onChange={(e) => setNewSellerNombre(e.target.value)}
                          className="px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                        />
                        <input
                          type="email"
                          required
                          placeholder="vendedor@parcelastrawun.cl"
                          value={newSellerEmail}
                          onChange={(e) => setNewSellerEmail(e.target.value)}
                          className="px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                        />
                        <input
                          type="password"
                          required
                          minLength={8}
                          placeholder="Contraseña (mín. 8 car.)"
                          value={newSellerPassword}
                          onChange={(e) => setNewSellerPassword(e.target.value)}
                          className="px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                        />
                        <div className="flex gap-2">
                          <select
                            aria-label="Rol del nuevo usuario"
                            value={newSellerRol}
                            onChange={(e) =>
                              setNewSellerRol(
                                e.target.value === 'admin' ? 'admin' : 'vendedor'
                              )
                            }
                            className="px-2.5 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                          >
                            <option value="vendedor">Vendedor</option>
                            <option value="admin">Admin</option>
                          </select>
                          <button
                            type="submit"
                            disabled={creatingSeller}
                            className="flex-1 px-3 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            {creatingSeller ? 'Guardando...' : 'Agregar'}
                          </button>
                        </div>
                      </div>
                      {sellerMsg && (
                        <p className="text-xs font-medium text-emerald-800">{sellerMsg}</p>
                      )}
                      {sellerErr && (
                        <p className="text-xs font-medium text-red-700">{sellerErr}</p>
                      )}
                    </form>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-sm font-semibold text-zinc-800">
                      Leads y Referidos (/api/leads) · {filteredLeads.length} registrados
                    </h2>
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="filter-lead-seller"
                        className="text-xs font-medium text-zinc-600"
                      >
                        Filtrar por vendedor:
                      </label>
                      <select
                        id="filter-lead-seller"
                        value={leadSellerFilter}
                        onChange={(e) => setLeadSellerFilter(e.target.value)}
                        className="px-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg"
                      >
                        <option value="todos">Todos ({leads.length})</option>
                        <option value="organico">Orgánico / Directo</option>
                        {sellerOptions.map((email) => (
                          <option key={email} value={email}>
                            {email}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {leadsError ? (
                    <p className="p-6 text-sm text-red-700">{leadsError}</p>
                  ) : filteredLeads.length === 0 ? (
                    <p className="p-8 text-center text-sm text-zinc-500">
                      No hay leads registrados para el filtro seleccionado.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-200">
                      {filteredLeads.map((c) => (
                        <div
                          key={c.id}
                          className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-sm text-zinc-900">
                                {c.nombre} · Parcela #{c.numero_lote}
                              </p>
                              <span className="px-2 py-0.5 rounded-md bg-zinc-100 border border-zinc-200 text-[11px] font-mono-nums font-semibold text-[#2D6A4F]">
                                {c.accion_origen || 'WEB'}
                              </span>
                              {c.vendedor_referido_email ? (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-200 text-[11px] font-semibold text-emerald-900">
                                  Referido por: {c.vendedor_referido_email}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-[11px] text-zinc-500">
                                  Orgánico / Directo
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-600">
                              {c.telefono}
                              {c.email ? ` · ${c.email}` : ''}
                            </p>
                            {c.mensaje && <p className="text-xs text-zinc-700">{c.mensaje}</p>}
                          </div>
                          <span className="text-xs font-mono-nums text-zinc-500 shrink-0">
                            {new Date(c.created_at).toLocaleString('es-CL')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {activeTab === 'legal' && (
            <CarpetaLegalTab
              documentosLegales={documentosLegales}
              onUploadLegalDoc={onUploadLegalDoc}
              onDeleteLegalDoc={onDeleteLegalDoc}
            />
          )}

          {activeTab === 'colores' && (
            <ColoresTemaTab config={config} authToken={authToken} onSaveConfig={onSaveConfig} />
          )}
        </div>
        );
      })()}

      {correlativeModalOpen && correlativeItems.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 bg-[#2D6A4F] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListOrdered className="w-5 h-5 text-emerald-200" aria-hidden="true" />
                <h3 className="font-display font-bold text-base">
                  Confirmar Roles Correlativos
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCorrelativeModalOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded-md cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1 text-sm text-zinc-700">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-1">
                <p className="font-semibold text-emerald-950">
                  Rol base actual (Parcela #{selectedLote}):{' '}
                  <span className="font-mono-nums text-[#2D6A4F] font-bold text-base">
                    {rolSii}
                  </span>
                </p>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  Se conservará el prefijo y se asignará automáticamente el número correlativo incrementado en +1 a las siguientes <strong>{correlativeItems.length} parcelas</strong> ordenadas por número de lote (desde <strong>{correlativeItems[0].nuevo_rol}</strong> hasta <strong>{correlativeItems[correlativeItems.length - 1].nuevo_rol}</strong>).
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                  Vista previa de asignación ({correlativeItems.length} parcelas)
                </p>
                <div className="border border-zinc-200 rounded-lg overflow-hidden max-h-56 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Parcela</th>
                        <th className="py-2 px-3">Rol Anterior</th>
                        <th className="py-2 px-3 text-[#2D6A4F]">Nuevo Rol Asignado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {correlativeItems.map((item) => (
                        <tr key={item.numero_lote} className="hover:bg-zinc-50">
                          <td className="py-2 px-3 font-semibold text-zinc-900">
                            Parcela #{item.numero_lote}
                          </td>
                          <td className="py-2 px-3 text-zinc-400 font-mono-nums">
                            {item.rol_actual}
                          </td>
                          <td className="py-2 px-3 font-bold text-[#2D6A4F] font-mono-nums">
                            {item.nuevo_rol}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {correlativeError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{correlativeError}</span>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setCorrelativeModalOpen(false)}
                disabled={correlativeSaving}
                className="px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmCorrelatives}
                disabled={correlativeSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>
                  {correlativeSaving
                    ? 'Sincronizando con base de datos...'
                    : `Confirmar y Sincronizar (${correlativeItems.length} parcelas)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      {proportionalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-6 py-4 bg-[#2D6A4F] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-emerald-200" aria-hidden="true" />
                <h3 className="font-display font-bold text-base">
                  Valorización Proporcional Automática por m²
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setProportionalModalOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded-md cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1 text-sm text-zinc-700">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-emerald-950">
                    Parcela base #{selectedLote}:{' '}
                    <span className="font-mono-nums">
                      {formatUF(proportionalBaseUf)} / {formatSquareMeters(proportionalBaseM2)}
                    </span>
                  </p>
                  <span className="px-2.5 py-1 rounded-md bg-white border border-emerald-300 font-mono-nums text-xs font-bold text-[#2D6A4F]">
                    Tarifa:{' '}
                    {proportionalRateUfM2.toLocaleString('es-CL', {
                      minimumFractionDigits: 4,
                      maximumFractionDigits: 4,
                    })}{' '}
                    UF/m²
                  </span>
                </div>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  Cada lote seleccionado actualizará su <strong>Precio UF (Maestro)</strong>{' '}
                  multiplicando su superficie por esta tarifa unitaria, junto con su equivalente
                  exacto en CLP y USD (UF hoy: {formatCLP(activeUfRate)} · Dólar:{' '}
                  {formatCLP(activeDolarRate)}).
                </p>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-zinc-700">
                  ¿A qué parcelas deseas aplicar esta tarifa?
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setProportionalScope('all')}
                    className={`px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      proportionalScope === 'all'
                        ? 'border-[#2D6A4F] bg-emerald-50/70 text-emerald-950'
                        : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700'
                    }`}
                  >
                    <p className="text-xs font-semibold">
                      Todas las parcelas ({lotes.filter((l) => l.superficie_m2 > 0).length})
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Incluye Disponibles, Reservadas y Vendidas.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProportionalScope('available')}
                    className={`px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      proportionalScope === 'available'
                        ? 'border-[#2D6A4F] bg-emerald-50/70 text-emerald-950'
                        : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700'
                    }`}
                  >
                    <p className="text-xs font-semibold">
                      Solo parcelas Disponibles (
                      {
                        lotes.filter(
                          (l) => l.estado === 'Disponible' && l.superficie_m2 > 0
                        ).length
                      }
                      )
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Mantiene intactos los valores de lotes Reservados o Vendidos.
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                  Vista previa de valorización ({proportionalPreviewItems.length} parcelas)
                </p>
                {proportionalPreviewItems.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    No hay parcelas dentro del filtro seleccionado para actualizar.
                  </p>
                ) : (
                  <div className="border border-zinc-200 rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200 sticky top-0">
                        <tr>
                          <th className="py-2 px-3">Parcela</th>
                          <th className="py-2 px-3">Estado</th>
                          <th className="py-2 px-3 text-right">Superficie</th>
                          <th className="py-2 px-3 text-right text-[#2D6A4F]">Nuevo UF</th>
                          <th className="py-2 px-3 text-right">Nuevo CLP</th>
                          <th className="py-2 px-3 text-right">Equiv. USD</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200">
                        {proportionalPreviewItems.map((item) => (
                          <tr key={item.numero_lote} className="hover:bg-zinc-50">
                            <td className="py-2 px-3 font-semibold text-zinc-900">
                              Parcela #{item.numero_lote}
                            </td>
                            <td className="py-2 px-3 text-zinc-600">{item.estado}</td>
                            <td className="py-2 px-3 text-right font-mono-nums text-zinc-700">
                              {formatSquareMeters(item.superficie_m2)}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-[#2D6A4F] font-mono-nums">
                              {formatUF(item.nuevo_uf)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono-nums text-zinc-800">
                              {formatCLP(item.nuevo_clp)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono-nums text-zinc-500">
                              {formatUSD(item.nuevo_usd)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {proportionalError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{proportionalError}</span>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setProportionalModalOpen(false)}
                disabled={proportionalSaving}
                className="px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmProportionalPricing}
                disabled={proportionalSaving || proportionalPreviewItems.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>
                  {proportionalSaving
                    ? 'Sincronizando precios...'
                    : `Confirmar y Aplicar (${proportionalPreviewItems.length} parcelas)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      {autoClassifyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-6 py-4 bg-[#2D6A4F] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Tags className="w-5 h-5 text-emerald-200" aria-hidden="true" />
                <h3 className="font-display font-bold text-base">
                  Auto-clasificación inteligente de entornos ({autoClassifyItems.length} parcelas)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAutoClassifyModalOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded-md cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1 text-sm text-zinc-700">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1">
                <p className="font-semibold text-emerald-950 text-xs sm:text-sm">
                  Clasificación automática por cota satelital (m.s.n.m.) y pendiente topográfica (%)
                </p>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  Las cotas superiores del predio se asignan a{' '}
                  <strong>Loma Alta · Vista Despejada</strong>, los paños de baja inclinación a{' '}
                  <strong>Planicie · Loma Suave</strong>, las zonas medias con relieve a{' '}
                  <strong>Loma Media · Pendiente Moderada</strong> y las quebradas o zonas con
                  vegetación densa a <strong>Bosque / Quebrada Nativa</strong>. Puedes editar
                  cualquier etiqueta antes de confirmar.
                </p>
              </div>

              <div className="border border-zinc-200 rounded-lg overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Parcela</th>
                      <th className="py-2 px-3">Cota / Pend.</th>
                      <th className="py-2 px-3">Entorno Actual</th>
                      <th className="py-2 px-3 text-[#2D6A4F]">Entorno Propuesto (Editable)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {autoClassifyItems.map((item) => (
                      <tr key={item.numero_lote} className="hover:bg-zinc-50">
                        <td className="py-2 px-3 font-semibold text-zinc-900 whitespace-nowrap">
                          Parcela #{item.numero_lote}
                        </td>
                        <td className="py-2 px-3 font-mono-nums text-zinc-600 whitespace-nowrap">
                          {item.cotaPromedio} m · {item.pendiente_pct}%
                        </td>
                        <td className="py-2 px-3 text-zinc-500">
                          {item.currentTopografia}
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            value={item.nextTopografia}
                            onChange={(e) =>
                              handleChangeAutoClassifyItem(item.numero_lote, e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-semibold text-[#1B4332] bg-emerald-50/50 border border-emerald-200 rounded-md focus:outline-none focus:border-[#2D6A4F]"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {autoClassifyError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{autoClassifyError}</span>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setAutoClassifyModalOpen(false)}
                disabled={autoClassifySaving}
                className="px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmAutoClassifyEntornos}
                disabled={autoClassifySaving || autoClassifyItems.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>
                  {autoClassifySaving
                    ? 'Sincronizando entornos...'
                    : `Aplicar y Sincronizar (${autoClassifyItems.length} parcelas)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
