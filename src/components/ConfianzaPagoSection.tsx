import type { ProjectConfig } from '../types/parcela';
import { DEFAULT_COMPRA_TRANQUILIDAD } from '../data/fallbackProyecto';

interface ConfianzaPagoSectionProps {
  config?: ProjectConfig;
  onScheduleVisit: () => void;
}

export function ConfianzaPagoSection({ config, onScheduleVisit }: ConfianzaPagoSectionProps) {
  const data = config?.compra_tranquilidad || DEFAULT_COMPRA_TRANQUILIDAD;
  const pilares = data.pilares?.length ? data.pilares : DEFAULT_COMPRA_TRANQUILIDAD.pilares;
  const mod1 = data.modalidad1 || DEFAULT_COMPRA_TRANQUILIDAD.modalidad1;
  const mod2 = data.modalidad2 || DEFAULT_COMPRA_TRANQUILIDAD.modalidad2;

  return (
    <section id="confianza" className="theme-bg scroll-mt-16 py-20 lg:py-24 border-b border-stone-200/70">
      <div className="max-w-7xl mx-auto px-6 space-y-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="theme-text-muted text-[11px] uppercase tracking-wider font-medium">
              {config?.contenido_web?.compra?.subtitulo || 'Respaldo legal y modalidades comerciales'}
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight">
              {config?.contenido_web?.compra?.titulo || 'Compra con tranquilidad'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onScheduleVisit}
            className="theme-btn-primary inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap self-start md:self-auto cursor-pointer"
          >
            Solicitar carpeta legal completa
          </button>
        </div>

        {/* 4 Pilares de Confianza */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {pilares.map((pilar, idx) => (
            <div
              key={pilar.numero || `pilar_${idx}`}
              className="theme-surface rounded-2xl border border-stone-200/70 p-6 space-y-3 shadow-[0_4px_20px_rgba(0,0,0,0.025)]"
            >
              <span className="theme-accent-text font-mono-nums tabular-nums text-xs font-semibold">
                {pilar.numero || `0${idx + 1}.`}
              </span>
              <h3 className="font-display text-base font-semibold">
                {pilar.titulo}
              </h3>
              <p className="theme-text-muted text-sm leading-relaxed">{pilar.detalle}</p>
            </div>
          ))}
        </div>

        {/* Modalidades de Pago */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="theme-surface rounded-2xl border border-stone-200/70 p-7 flex flex-col justify-between gap-5 shadow-[0_4px_20px_rgba(0,0,0,0.025)]">
            <div className="space-y-2">
              <p className="theme-accent-text text-[10px] uppercase tracking-wider font-semibold">
                {mod1.subtitulo}
              </p>
              <h3 className="font-display text-xl font-bold">
                {mod1.titulo}
              </h3>
              <p className="theme-text-muted text-sm leading-relaxed">{mod1.descripcion}</p>
            </div>
            <div className="theme-text-muted pt-4 border-t border-stone-200/50 flex items-center justify-between text-xs tabular-nums">
              <span>{mod1.tag_izq}</span>
              <span>{mod1.tag_der}</span>
            </div>
          </div>

          <div className="theme-surface rounded-2xl border border-stone-200/70 p-7 flex flex-col justify-between gap-5 shadow-[0_4px_20px_rgba(0,0,0,0.025)]">
            <div className="space-y-2">
              <p className="theme-accent-text text-[10px] uppercase tracking-wider font-semibold">
                {mod2.subtitulo}
              </p>
              <h3 className="font-display text-xl font-bold">
                {mod2.titulo}
              </h3>
              <p className="theme-text-muted text-sm leading-relaxed">{mod2.descripcion}</p>
            </div>
            <div className="theme-text-muted pt-4 border-t border-stone-200/50 flex items-center justify-between text-xs tabular-nums">
              <span>{mod2.tag_izq}</span>
              <span>{mod2.tag_der}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
