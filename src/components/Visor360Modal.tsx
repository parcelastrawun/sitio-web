import { useMemo } from 'react';
import type { ParcelaFoto360, Tour360Escena } from '../types/parcela';
import { Tour360Viewer } from './Tour360Viewer';

interface Visor360ModalProps {
  open: boolean;
  loteNumber: string;
  imageUrl: string;
  fotos360?: ParcelaFoto360[];
  onClose: () => void;
}

export function Visor360Modal({
  open,
  loteNumber,
  imageUrl,
  fotos360,
  onClose,
}: Visor360ModalProps) {
  const escenas: Tour360Escena[] = useMemo(() => {
    const valid = (fotos360 ?? []).filter((f) => f && f.url_360?.trim());
    if (valid.length > 0) {
      return valid.map((f, idx) => ({
        id: f.id || `lote_${loteNumber}_${idx + 1}`,
        orden: idx + 1,
        titulo: f.titulo || `Toma 360° #${idx + 1}`,
        descripcion_escena: `Vista panorámica de Parcela #${loteNumber}`,
        url_360: f.url_360,
        north_offset: Number(f.north_offset ?? 0),
        hotspots: [],
      }));
    }
    if (!imageUrl) return [];
    return [
      {
        id: `lote_${loteNumber}_main`,
        orden: 1,
        titulo: `Vista Panorámica · Parcela #${loteNumber}`,
        descripcion_escena: 'Arrastra para explorar en 360°',
        url_360: imageUrl,
        north_offset: 0,
        hotspots: [],
      },
    ];
  }, [fotos360, imageUrl, loteNumber]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Visor 360° Parcela #${loteNumber}`}
      className="fixed inset-0 z-[2000] bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[86vh] max-h-[820px] rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-stone-950"
        onClick={(e) => e.stopPropagation()}
      >
        <Tour360Viewer
          tituloColeccion={`Parcela #${loteNumber} · Vista 360°`}
          escenas={escenas}
          onClose={onClose}
          showRadar={escenas.length > 1}
        />
      </div>
    </div>
  );
}
