import { useEffect } from 'react';
import { Download, X } from 'lucide-react';
import { AmuleyLogo } from './AmuleyLogo';

interface LogoDownloadModalProps {
  open: boolean;
  onClose: () => void;
}

export function LogoDownloadModal({ open, onClose }: LogoDownloadModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[2000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logo-download-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full p-6 space-y-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <AmuleyLogo
              className="w-12 h-12 shrink-0 text-base"
              alt="Parcelas Trawün"
              brandName="Parcelas Trawün"
            />
            <div>
              <h2
                id="logo-download-title"
                className="font-display text-lg font-bold text-zinc-900"
              >
                Emblema Parcelas Trawün
              </h2>
              <p className="text-xs text-zinc-600">
                Ícono vectorial oficial en formato SVG.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <a
          href="/trawun-icon.svg"
          download="parcelas-trawun-icon.svg"
          style={{
            backgroundColor: 'var(--brand-primary, #2D6A4F)',
            color: 'var(--brand-primary-text, #FFFFFF)',
          }}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl transition-opacity hover:opacity-90"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Descargar ícono SVG</span>
        </a>
      </div>
    </div>
  );
}
