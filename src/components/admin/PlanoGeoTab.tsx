import React, { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { CadDxfImporterTab } from '../CadDxfImporterTab';
import { PdfSurfacesImporterCard } from '../PdfSurfacesImporterCard';
import type { LoteRecord, ParcelaFeatureCollection } from '../../types/parcela';

interface PlanoGeoTabProps {
  geojson: ParcelaFeatureCollection | null;
  lotes: LoteRecord[];
  onUploadGeoJson: (
    payload: ParcelaFeatureCollection,
    options?: { syncSuperficie?: boolean; pruneMissing?: boolean }
  ) => Promise<number>;
  onBatchUpdateLotes?: (
    updates: Array<{ numero_lote: string; patch: Partial<LoteRecord> }>
  ) => Promise<number | void>;
}

export function PlanoGeoTab({
  geojson,
  lotes,
  onUploadGeoJson,
  onBatchUpdateLotes,
}: PlanoGeoTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadMsg(null);
    setUploadErr(null);
    setUploading(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ParcelaFeatureCollection;
      if (parsed?.type !== 'FeatureCollection' || !Array.isArray(parsed.features)) {
        throw new Error('El archivo debe ser un GeoJSON FeatureCollection válido.');
      }
      const count = await onUploadGeoJson(parsed, { syncSuperficie: true });
      setUploadMsg(`Plano GeoJSON publicado en R2 y D1 (${count} polígonos sincronizados).`);
    } catch (err) {
      setUploadErr(
        err instanceof Error ? err.message : 'No se pudo procesar el archivo GeoJSON.'
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadGeoJson = () => {
    const payload = geojson ?? { type: 'FeatureCollection', features: [] };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/geo+json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'parcelas_trawun_plano.geojson';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* 1. Motor CAD DXF completo e intacto */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs p-5 sm:p-6">
        <div className="mb-5">
          <h2 className="font-display text-lg font-bold text-zinc-900">
            Plano Maestro · Importador CAD (.DXF)
          </h2>
          <p className="text-xs text-zinc-600 mt-1 leading-relaxed">
            Extrae automáticamente polígonos, coordenadas, superficies totales/útiles/servidumbre y
            correlación de roles SII directamente desde tu plano original .DXF hacia D1 y el mapa
            interactivo.
          </p>
        </div>
        <CadDxfImporterTab
          onPublishGeoJson={async (payload, opts) => {
            return await onUploadGeoJson(payload, opts);
          }}
        />
      </div>

      {/* 2. Subida y descarga directa de GeoJSON */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-zinc-900">
            Subida Directa de Polígonos GeoJSON (Cloudflare R2 + D1)
          </h3>
          <p className="text-xs text-zinc-600 mt-1 leading-relaxed">
            Si ya tienes un archivo <code className="font-mono text-zinc-900">.geojson</code>{' '}
            exportado, súbelo aquí para publicarlo en <code className="font-mono text-zinc-900">MEDIA_BUCKET</code>{' '}
            y sincronizar los lotes en D1.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".geojson,.json,application/geo+json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 rounded-xl cursor-pointer"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>{uploading ? 'Subiendo GeoJSON...' : 'Subir GeoJSON'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadGeoJson}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-zinc-800 border border-zinc-300 hover:bg-zinc-50 rounded-xl cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Descargar GeoJSON actual ({geojson?.features.length ?? 0} lotes)</span>
          </button>
        </div>

        {uploadMsg && <p className="text-xs font-medium text-emerald-800">{uploadMsg}</p>}
        {uploadErr && <p className="text-xs font-medium text-rose-700">{uploadErr}</p>}
      </div>

      {/* 3. Parser complementario de cuadro de superficies PDF */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs p-5 sm:p-6">
        <h3 className="font-display text-base font-bold text-zinc-900 mb-1">
          Cuadro de Superficies PDF (Opcional)
        </h3>
        <p className="text-xs text-zinc-600 mb-4">
          Extrae y actualiza superficies totales, útiles y de servidumbre desde planos oficiales en
          PDF.
        </p>
        <PdfSurfacesImporterCard lotes={lotes} onBatchUpdateLotes={onBatchUpdateLotes} />
      </div>
    </div>
  );
}
