import { useState } from 'react';
import { Compass, Eye, Globe } from 'lucide-react';
import type { Recorrido360 } from '../types/parcela';
import { Tour360Viewer } from './Tour360Viewer';

interface Recorridos360SectionProps {
  recorridos?: Recorrido360[];
  brandName?: string;
  titulo?: string;
  bajada?: string;
}

const DEFAULT_RECORRIDOS_TITULO = 'Explora cada sector en vista esférica interactiva';
const DEFAULT_RECORRIDOS_BAJADA =
  'Selecciona una colección para navegar sus tomas panorámicas conectadas, girar libremente en 360° y orientarte con la brújula y el radar.';

export function Recorridos360Section({
  recorridos = [],
  brandName = 'el proyecto',
  titulo,
  bajada,
}: Recorridos360SectionProps) {
  const [openRecorridoId, setOpenRecorridoId] = useState<string | null>(null);

  const visibleRecorridos = recorridos.filter(
    (r) => r && Array.isArray(r.escenas) && r.escenas.some((e) => Boolean(e?.url_360?.trim()))
  );

  if (visibleRecorridos.length === 0) {
    return null;
  }

  const activeRecorrido =
    visibleRecorridos.find((r) => r.id === openRecorridoId) ?? null;

  const resolvedTitulo = titulo?.trim() || DEFAULT_RECORRIDOS_TITULO;
  const resolvedBajada = bajada?.trim() || DEFAULT_RECORRIDOS_BAJADA;

  return (
    <section
      id="recorridos-360"
      className="theme-bg scroll-mt-24 py-16 sm:py-24 border-t border-stone-200/70"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-14 space-y-2.5">
          <p className="theme-text-muted text-xs font-medium tracking-wide">
            Recorridos Virtuales 360° · {brandName}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-balance">
            {resolvedTitulo}
          </h2>
          <p className="theme-text-muted text-sm sm:text-base leading-relaxed">
            {resolvedBajada}
          </p>
        </div>

        <div
          className={
            visibleRecorridos.length === 1
              ? 'max-w-2xl mx-auto'
              : visibleRecorridos.length === 2
              ? 'max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8'
              : 'flex flex-wrap justify-center gap-6'
          }
        >
          {visibleRecorridos.map((rec) => {
            const validEscenas = rec.escenas.filter((e) => Boolean(e?.url_360?.trim()));
            const coverUrl = rec.portada_url?.trim() || validEscenas[0]?.url_360 || '';
            const countLabel =
              validEscenas.length === 1 ? '1 escena 360°' : `${validEscenas.length} escenas 360°`;

            return (
              <button
                key={rec.id}
                type="button"
                onClick={() => setOpenRecorridoId(rec.id)}
                className={`group theme-surface text-left rounded-2xl border border-stone-200/80 overflow-hidden shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col ${
                  visibleRecorridos.length >= 3
                    ? 'w-full md:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)]'
                    : 'w-full'
                }`}
              >
                <div className="relative aspect-[16/10] w-full bg-stone-900 overflow-hidden">
                  {coverUrl ? (
                    <img
                      src={coverUrl}
                      alt={rec.titulo}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-stone-800 to-stone-950 flex items-center justify-center text-white/60">
                      <Globe className="w-10 h-10" aria-hidden="true" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-xs text-white/95">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Compass className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                      <span>Abrir tour 360°</span>
                    </span>
                    <span className="font-mono-nums tabular-nums text-[11px] text-white/85">
                      {countLabel}
                    </span>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-xs theme-text-muted">
                    <span>{rec.categoria || 'Predio'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{countLabel}</span>
                  </div>
                  <h3 className="font-display text-lg font-bold tracking-tight leading-snug group-hover:underline underline-offset-4">
                    {rec.titulo}
                  </h3>
                  {rec.descripcion && (
                    <p className="theme-text-muted text-sm leading-relaxed line-clamp-2">
                      {rec.descripcion}
                    </p>
                  )}
                  <div className="mt-auto pt-3 inline-flex items-center gap-1.5 text-xs font-semibold theme-link-primary">
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Explorar recorrido</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {activeRecorrido && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Recorrido Virtual 360°: ${activeRecorrido.titulo}`}
          className="fixed inset-0 z-[2000] bg-black/85 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
          onClick={() => setOpenRecorridoId(null)}
        >
          <div
            className="w-full max-w-6xl h-[88vh] max-h-[840px] rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-stone-950"
            onClick={(e) => e.stopPropagation()}
          >
            <Tour360Viewer
              tituloColeccion={`${activeRecorrido.titulo} · ${activeRecorrido.categoria || 'Predio'}`}
              escenas={activeRecorrido.escenas.filter((e) => Boolean(e?.url_360?.trim()))}
              onClose={() => setOpenRecorridoId(null)}
              showRadar={activeRecorrido.escenas.length > 1}
            />
          </div>
        </div>
      )}
    </section>
  );
}
