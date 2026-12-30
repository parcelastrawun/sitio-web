import { useEffect, useState } from 'react';
import { Trees } from 'lucide-react';
import type { LoteRecord, ProjectConfig } from '../types/parcela';
import {
  computeLoteLivePrices,
  DEFAULT_DOLAR_RATE,
  DEFAULT_UF_RATE,
  formatCLP,
  formatUF,
  formatUSD,
} from '../utils/formatters';
import { isAiGeneratedMediaUrl } from '../utils/herramientas';
import { AmuleyLogo } from './AmuleyLogo';

interface HeroSectionProps {
  config: ProjectConfig;
  lotes: LoteRecord[];
  ufRate: number;
  dolarRate?: number;
  onScrollToMasterplan: () => void;
  onOpenWhatsApp: () => void;
}

const DEFAULT_HERO_IMAGE = '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg';

export function HeroSection({
  config,
  lotes,
  ufRate,
  dolarRate,
  onScrollToMasterplan,
  onOpenWhatsApp,
}: HeroSectionProps) {
  const [imgError, setImgError] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const heroImageUrl =
    (config.hero_image_url && config.hero_image_url.trim()) || DEFAULT_HERO_IMAGE;
  const heroVideoUrl = (config.hero_video_url && config.hero_video_url.trim()) || '';

  useEffect(() => {
    setVideoError(false);
  }, [heroVideoUrl]);

  useEffect(() => {
    setImgError(false);
  }, [heroImageUrl]);

  const showHeroVideo = Boolean(heroVideoUrl && !videoError);

  const activeUf = ufRate > 0 ? ufRate : DEFAULT_UF_RATE;
  const activeDolar = dolarRate && dolarRate > 0 ? dolarRate : DEFAULT_DOLAR_RATE;
  const availableWithPrice = lotes
    .filter((l) => l.estado === 'Disponible')
    .map((l) => computeLoteLivePrices(l, activeUf, activeDolar))
    .filter((p) => p.clp > 0);
  const poolForMin =
    availableWithPrice.length > 0
      ? availableWithPrice
      : lotes
          .filter((l) => l.estado !== 'Vendido')
          .map((l) => computeLoteLivePrices(l, activeUf, activeDolar))
          .filter((p) => p.clp > 0);
  const hasMinPrice = poolForMin.length > 0;
  const lowestLotPrice = hasMinPrice
    ? poolForMin.reduce((min, item) => (item.clp < min.clp ? item : min))
    : null;

  const locationParts = [
    config.comuna?.trim(),
    config.sector?.trim() ? `Sector ${config.sector.trim()}` : '',
    'Chile',
  ].filter(Boolean);
  const dynamicLocationBadge =
    config.contenido_web?.hero?.badge?.trim() ||
    (locationParts.length > 1 ? locationParts.join(' · ') : 'Chile');
  const dynamicSubtitleLocation =
    [config.sector?.trim(), config.comuna?.trim()].filter(Boolean).join(' · ') || 'Entorno natural';
  const dynamicRegionText = config.region?.trim() ? ` en la Región de ${config.region.trim()}` : '';

  const customHitos = Array.isArray(config.contenido_web?.hero?.hitos)
    ? config.contenido_web.hero.hitos.filter((h) => h && (h.label?.trim() || h.value?.trim()))
    : [];

  const defaultHitos = [
    {
      label: 'Desde',
      value: lowestLotPrice ? formatUF(lowestLotPrice.uf) : 'No disponible',
      detail: lowestLotPrice
        ? `≈ ${formatCLP(lowestLotPrice.clp)} · ${formatUSD(lowestLotPrice.usd)} USD`
        : 'Sin unidades disponibles',
    },
    {
      label: 'Superficie',
      value: '5.000 m² promedio',
      detail: 'Amplias superficies delimitadas',
    },
    {
      label: 'Situación Legal',
      value: 'Rol Propio SII',
      detail: 'Listas para escriturar',
    },
    {
      label: 'Entorno',
      value: 'Naturaleza y Plusvalía',
      detail: dynamicSubtitleLocation,
    },
  ];

  const heroHitos = customHitos.length > 0 ? customHitos.slice(0, 4) : defaultHitos;

  return (
    <section
      aria-label={`Portada de ${config.brand_name}`}
      className="relative min-h-[600px] lg:min-h-[calc(100vh-96px)] flex flex-col justify-between overflow-hidden bg-[#14281D] text-white border-b border-zinc-200"
    >
      {showHeroVideo ? (
        <>
          <video
            key={heroVideoUrl}
            src={heroVideoUrl}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster={heroImageUrl}
            onError={() => setVideoError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center hero-video-soft pointer-events-none"
          />
          <div
            className="absolute inset-0 hero-video-mesh pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 hero-video-vignette pointer-events-none"
            aria-hidden="true"
          />
        </>
      ) : (
        <>
          {!imgError ? (
            <img
              src={heroImageUrl}
              alt={`Vista aérea y entorno de ${config.brand_name}${config.comuna ? `, ${config.comuna}` : ''}`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{
                background:
                  'linear-gradient(135deg, color-mix(in srgb, var(--brand-primary) 72%, black), var(--brand-primary), color-mix(in srgb, var(--brand-primary) 45%, black))',
              }}
              aria-hidden="true"
            >
              <Trees className="w-24 h-24 text-white/15" />
            </div>
          )}

          <div
            className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/45 to-black/85 pointer-events-none"
            aria-hidden="true"
          />
        </>
      )}

      {!showHeroVideo && isAiGeneratedMediaUrl(heroImageUrl) && (
        <span className="absolute top-3 right-4 z-20 px-2.5 py-1 rounded-md bg-black/55 backdrop-blur-xs border border-white/15 text-[11px] font-medium text-white/90">
          Visualización referencial del entorno (IA)
        </span>
      )}

      <div className="relative z-10 flex-1 flex items-center">
        <div
          className={`max-w-5xl mx-auto px-6 py-16 sm:py-20 w-full text-center flex flex-col items-center gap-6 ${
            showHeroVideo ? 'drop-shadow-[0_2px_12px_rgba(0,0,0,0.48)]' : ''
          }`}
        >
          <p
            className="text-xs sm:text-sm font-medium tracking-wide"
            style={{ color: 'color-mix(in srgb, var(--brand-accent) 70%, white)' }}
          >
            {dynamicLocationBadge}
          </p>

          <div className="flex flex-col items-center gap-4">
            <AmuleyLogo
              className="w-16 h-16 sm:w-20 sm:h-20 drop-shadow-lg shrink-0 text-xl sm:text-2xl"
              alt={config.brand_name}
              logoUrl={config.logo_url || config.logo_data_url}
              logoDataUrl={config.logo_data_url}
              brandName={config.brand_name}
              slug={config.slug}
              brandColor={config.brand_color}
            />
            <h1 className="font-display font-bold tracking-tight text-white text-balance text-[clamp(2.25rem,4.5vw,3.85rem)] leading-[1.08] max-w-3xl">
              {config.contenido_web?.hero?.title || config.brand_name}
            </h1>
          </div>

          <p className="max-w-2xl text-base sm:text-lg text-white/90 leading-relaxed">
            {config.contenido_web?.hero?.description ||
              `${config.brand_subtitle} · Parcelas desde 5.000 m² con entorno natural privilegiado, acceso estabilizado y factibilidad real para tu proyecto${dynamicRegionText}.`}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={onScrollToMasterplan}
              className="theme-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold rounded-xl shadow-md transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Ver Masterplan Interactivo</span>
            </button>

            <button
              type="button"
              onClick={onOpenWhatsApp}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/30 rounded-xl transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>💬 Conversemos por WhatsApp</span>
            </button>
          </div>
        </div>
      </div>

      <div className="relative z-10 border-t border-white/15 bg-black/55 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-white/15">
          {heroHitos.map((hito, idx) => (
            <div key={`${hito.label}-${idx}`} className="py-4 px-3 sm:px-5">
              <p className="text-xs text-white/70">{hito.label}</p>
              <p
                className={`font-display text-lg sm:text-xl font-bold text-white mt-0.5 ${
                  idx === 0 || idx === 1 ? 'font-mono-nums' : ''
                }`}
              >
                {hito.value}
              </p>
              {hito.detail && (
                <p
                  className={`text-[11px] mt-0.5 ${idx === 0 ? 'font-mono-nums font-medium' : 'text-white/75'}`}
                  style={
                    idx === 0
                      ? { color: 'color-mix(in srgb, var(--brand-accent) 65%, white)' }
                      : undefined
                  }
                >
                  {hito.detail}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
