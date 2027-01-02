import { useState } from 'react';
import { ExternalLink, Film, Globe, Play, Sparkles } from 'lucide-react';
import type { VideoPromocional } from '../types/parcela';
import {
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  sortVideos,
} from '../utils/youtube';

const YOUTUBE_IFRAME_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; xr-spatial-tracking; fullscreen';

function resolveCleanVideoId(video: VideoPromocional): string {
  return (
    extractYouTubeVideoId(video.video_id).videoId ??
    extractYouTubeVideoId(video.youtube_url).videoId ??
    String(video.video_id ?? '').trim()
  );
}

function Video360ActionBar({ video, centered = false }: { video: VideoPromocional; centered?: boolean }) {
  if (!video.es_360) return null;
  const cleanId = resolveCleanVideoId(video);
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(cleanId)}`;
  return (
    <div
      className={`flex flex-wrap items-center gap-3 pt-1.5 ${
        centered ? 'justify-center' : 'justify-start'
      }`}
    >
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-emerald-800">
        <Globe className="w-3.5 h-3.5" aria-hidden="true" />
        <span>VIDEO 360°</span>
      </span>
      <a
        href={watchUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-900 transition-colors"
      >
        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Abrir experiencia 360° interactiva en YouTube</span>
      </a>
    </div>
  );
}

interface VideosSectionProps {
  videos?: VideoPromocional[];
  brandName?: string;
  comuna?: string;
  titulo?: string;
  bajada?: string;
}

const DEFAULT_VIDEOS_TITULO = 'Videos Promocionales y Recorridos en Terreno';

export function VideosSection({
  videos = [],
  brandName = 'el proyecto',
  comuna,
  titulo,
  bajada,
}: VideosSectionProps) {
  const activeVideos = sortVideos(videos.filter((v) => v.activo));

  // 0 videos activos: la sección se mantiene 100% oculta sin dejar espacios vacíos
  if (activeVideos.length === 0) {
    return null;
  }

  const resolvedTitulo = titulo?.trim() || DEFAULT_VIDEOS_TITULO;
  const resolvedBajada =
    bajada?.trim() ||
    `Descubre las vistas panorámicas, caminos de servidumbre, vegetación nativa y topografía real de ${brandName} a través de nuestros registros audiovisuales.`;

  return (
    <section id="videos" className="py-16 sm:py-24 bg-stone-50/60 border-t border-stone-200/60 scroll-mt-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Encabezado Editorial Común */}
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-14 space-y-2.5">
          <div className="theme-accent-badge inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold uppercase tracking-wider">
            <Film className="theme-accent-text w-3.5 h-3.5" aria-hidden="true" />
            <span>Recorrido Audiovisual{comuna?.trim() ? ` · ${comuna.trim()}` : ''}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-stone-900 tracking-tight">
            {resolvedTitulo}
          </h2>
          <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
            {resolvedBajada}
          </p>
        </div>

        {/* Distribución Adaptativa según cantidad de videos activos */}
        {activeVideos.length === 1 && <LayoutOneVideo video={activeVideos[0]} />}
        {activeVideos.length === 2 && <LayoutTwoVideos videos={activeVideos} />}
        {activeVideos.length === 3 && <LayoutThreeVideos videos={activeVideos} />}
        {activeVideos.length >= 4 && <LayoutFourPlusVideos videos={activeVideos} />}
      </div>
    </section>
  );
}

/**
 * 1 video activo: Layout centrado protagonista (max-w-4xl mx-auto) con reproductor 16:9 redondeado,
 * título editorial y descripción abajo.
 */
function LayoutOneVideo({ video }: { video: VideoPromocional }) {
  const isShort = Boolean(video.is_short);

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-spring-pop">
      <div
        className={`relative overflow-hidden rounded-3xl shadow-xl border border-stone-200/80 bg-stone-950 ${
          isShort ? 'max-w-sm mx-auto aspect-[9/16]' : 'w-full aspect-video'
        }`}
      >
        <iframe
          src={getYouTubeEmbedUrl(resolveCleanVideoId(video))}
          title={video.titulo}
          className="block w-full h-full border-0"
          allow={YOUTUBE_IFRAME_ALLOW}
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          loading="lazy"
        />
      </div>

      <div className="text-center max-w-2xl mx-auto space-y-2">
        {isShort && (
          <span className="inline-block px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-rose-50 border border-rose-200 text-rose-700 rounded-full">
            YouTube Short (9:16)
          </span>
        )}
        <h3 className="font-display text-xl sm:text-2xl font-bold text-stone-900">
          {video.titulo}
        </h3>
        {video.descripcion && (
          <p className="text-sm text-stone-600 leading-relaxed">
            {video.descripcion}
          </p>
        )}
        <Video360ActionBar video={video} centered />
      </div>
    </div>
  );
}

/**
 * 2 videos activos: Grilla simétrica de 2 columnas (grid-cols-1 md:grid-cols-2 gap-6)
 * donde ambos videos se ven lado a lado en igual jerarquía.
 */
function LayoutTwoVideos({ videos }: { videos: VideoPromocional[] }) {
  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
      {videos.map((video) => {
        const isShort = Boolean(video.is_short);
        return (
          <div
            key={video.id}
            className="flex flex-col bg-white rounded-3xl p-4 sm:p-5 border border-stone-200/70 shadow-lg hover:shadow-xl transition-shadow"
          >
            <div
              className={`relative overflow-hidden rounded-2xl bg-stone-950 border border-stone-200/60 ${
                isShort ? 'max-w-xs mx-auto aspect-[9/16]' : 'w-full aspect-video'
              }`}
            >
              <iframe
                src={getYouTubeEmbedUrl(resolveCleanVideoId(video))}
                title={video.titulo}
                className="block w-full h-full border-0"
                allow={YOUTUBE_IFRAME_ALLOW}
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                loading="lazy"
              />
            </div>

            <div className="mt-4 flex-1 flex flex-col justify-between space-y-2">
              <div>
                {isShort && (
                  <span className="inline-block px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider bg-rose-50 border border-rose-200 text-rose-700 rounded-full mb-1">
                    Short
                  </span>
                )}
                <h3 className="font-display text-base sm:text-lg font-bold text-stone-900 leading-snug">
                  {video.titulo}
                </h3>
                {video.descripcion && (
                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed mt-1 line-clamp-3">
                    {video.descripcion}
                  </p>
                )}
              </div>
              <Video360ActionBar video={video} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * 3 videos activos: Layout asimétrico editorial con el video principal grande a la izquierda (lg:col-span-2)
 * y los otros 2 videos apilados como tarjetas clicables a la derecha (lg:col-span-1) con miniatura de YouTube.
 */
function LayoutThreeVideos({ videos }: { videos: VideoPromocional[] }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const currentVideo = videos[selectedIdx] ?? videos[0];
  const isShort = Boolean(currentVideo.is_short);

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 items-start">
      {/* Video Principal Destacado (2 Columnas) */}
      <div className="lg:col-span-2 space-y-4">
        <div
          key={currentVideo.video_id}
          className={`relative overflow-hidden rounded-3xl shadow-xl border border-stone-200/80 bg-stone-950 animate-spring-pop ${
            isShort ? 'max-w-sm mx-auto aspect-[9/16]' : 'w-full aspect-video'
          }`}
        >
          <iframe
            src={getYouTubeEmbedUrl(resolveCleanVideoId(currentVideo))}
            title={currentVideo.titulo}
            className="block w-full h-full border-0"
            allow={YOUTUBE_IFRAME_ALLOW}
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            loading="lazy"
          />
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/70 shadow-xs space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="theme-accent-badge px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md border">
              Reproduciendo
            </span>
            {isShort && (
              <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-rose-100 text-rose-800 rounded-md">
                Short (9:16)
              </span>
            )}
          </div>
          <h3 className="font-display text-lg sm:text-xl font-bold text-stone-900">
            {currentVideo.titulo}
          </h3>
          {currentVideo.descripcion && (
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
              {currentVideo.descripcion}
            </p>
          )}
          <Video360ActionBar video={currentVideo} />
        </div>
      </div>

      {/* Lista Lateral de Videos (1 Columna) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-1">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Lista de Videos ({videos.length})
          </p>
          <span className="text-[11px] text-stone-400">Haz clic para reproducir</span>
        </div>

        <div className="flex flex-col gap-3.5">
          {videos.map((vid, idx) => {
            const isSelected = selectedIdx === idx;
            const thumbUrl = getYouTubeThumbnailUrl(resolveCleanVideoId(vid));

            return (
              <button
                key={vid.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer flex gap-3.5 items-center group ${
                  isSelected
                    ? 'shadow-sm'
                    : 'bg-white border-stone-200/80 hover:border-stone-300 hover:bg-stone-50/80 shadow-xs'
                }`}
                style={
                  isSelected
                    ? {
                        borderColor: 'var(--brand-primary)',
                        backgroundColor: 'color-mix(in srgb, var(--brand-primary) 8%, transparent)',
                      }
                    : undefined
                }
              >
                <div className="relative w-28 sm:w-32 aspect-video shrink-0 rounded-xl overflow-hidden bg-stone-900 border border-stone-200/60">
                  <img
                    src={thumbUrl}
                    alt={vid.titulo}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div
                    className={`absolute inset-0 flex items-center justify-center transition-colors ${
                      isSelected ? 'bg-black/35' : 'bg-black/25 group-hover:bg-black/10'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-transform ${
                        isSelected
                          ? 'theme-btn-primary scale-110'
                          : 'bg-white/90 text-stone-900 group-hover:scale-110'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                    </div>
                  </div>
                </div>

                <div className="flex-1 min-w-0 pr-1">
                  <div className="flex items-center gap-1.5 mb-1">
                    <span
                      className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        isSelected ? 'theme-btn-primary' : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    {vid.is_short && (
                      <span className="text-[9px] font-semibold text-rose-600 uppercase">Short</span>
                    )}
                  </div>
                  <h4
                    className={`text-xs sm:text-sm font-bold leading-snug line-clamp-2 ${
                      isSelected ? 'text-stone-950' : 'text-stone-800 group-hover:text-stone-900'
                    }`}
                  >
                    {vid.titulo}
                  </h4>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * 4 o más videos activos: Reproductor principal destacado arriba (max-w-5xl mx-auto)
 * y una galería inferior en grilla responsiva (grid-cols-2 md:grid-cols-4 gap-4)
 * con las miniaturas y títulos de todos los videos para alternar con un clic y animación suave.
 */
function LayoutFourPlusVideos({ videos }: { videos: VideoPromocional[] }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const currentVideo = videos[selectedIdx] ?? videos[0];
  const isShort = Boolean(currentVideo.is_short);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Reproductor Principal Superior */}
      <div className="space-y-4">
        <div
          key={currentVideo.video_id}
          className={`relative overflow-hidden rounded-3xl shadow-2xl border border-stone-200/80 bg-stone-950 animate-spring-pop ${
            isShort ? 'max-w-md mx-auto aspect-[9/16]' : 'w-full aspect-video'
          }`}
        >
          <iframe
            src={getYouTubeEmbedUrl(resolveCleanVideoId(currentVideo))}
            title={currentVideo.titulo}
            className="block w-full h-full border-0"
            allow={YOUTUBE_IFRAME_ALLOW}
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            loading="lazy"
          />
        </div>

        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200/70 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="theme-accent-badge px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md border">
                Reproduciendo Video {selectedIdx + 1} de {videos.length}
              </span>
              {isShort && (
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-rose-100 text-rose-800 rounded-md">
                  Short 9:16
                </span>
              )}
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-stone-900">
              {currentVideo.titulo}
            </h3>
            {currentVideo.descripcion && (
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-3xl">
                {currentVideo.descripcion}
              </p>
            )}
            <Video360ActionBar video={currentVideo} />
          </div>

          <div className="flex items-center gap-1.5 shrink-0 text-xs font-semibold text-stone-500 bg-stone-50 px-3 py-1.5 rounded-lg border border-stone-200/70 self-start sm:self-auto">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
            <span>{videos.length} videos en galería</span>
          </div>
        </div>
      </div>

      {/* Galería Inferior en Grilla Responsiva (2 col en móvil, 4 col en desktop) */}
      <div className="pt-2">
        <p className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-3.5">
          Galería Completa de Recorridos ({videos.length})
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 sm:gap-4">
          {videos.map((vid, idx) => {
            const isSelected = selectedIdx === idx;
            const thumbUrl = getYouTubeThumbnailUrl(resolveCleanVideoId(vid));

            return (
              <button
                key={vid.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`text-left rounded-2xl p-2.5 sm:p-3 border transition-all cursor-pointer flex flex-col group ${
                  isSelected
                    ? 'shadow-md'
                    : 'bg-white border-stone-200/80 hover:border-stone-300 hover:bg-stone-50 shadow-xs'
                }`}
                style={
                  isSelected
                    ? {
                        borderColor: 'var(--brand-primary)',
                        backgroundColor: 'color-mix(in srgb, var(--brand-primary) 8%, transparent)',
                      }
                    : undefined
                }
              >
                <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-stone-900 border border-stone-200/60 mb-2">
                  <img
                    src={thumbUrl}
                    alt={vid.titulo}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div
                    className={`absolute inset-0 flex items-center justify-center transition-colors ${
                      isSelected ? 'bg-black/35' : 'bg-black/20 group-hover:bg-black/10'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-md transition-transform ${
                        isSelected
                          ? 'theme-btn-primary scale-110'
                          : 'bg-white/95 text-stone-900 group-hover:scale-110'
                      }`}
                    >
                      <Play className="w-3 h-3 fill-current ml-0.5" aria-hidden="true" />
                    </div>
                  </div>

                  {vid.is_short && (
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 text-[8px] font-bold uppercase bg-rose-600/90 text-white rounded shadow-xs">
                      Short
                    </span>
                  )}
                </div>

                <div className="flex-1 flex flex-col justify-between">
                  <h4
                    className={`text-xs font-bold leading-snug line-clamp-2 ${
                      isSelected ? 'text-stone-950' : 'text-stone-800 group-hover:text-stone-900'
                    }`}
                  >
                    {vid.titulo}
                  </h4>
                  <span
                    className={`text-[10px] mt-1 font-medium ${
                      isSelected ? 'theme-link-primary font-bold' : 'text-stone-400'
                    }`}
                  >
                    {isSelected ? '● Activo ahora' : `Video #${idx + 1}`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
