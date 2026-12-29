import React from 'react';
import type { LoteRecord, EstadoLote } from '../../types/parcela';

interface LotesEditorTabProps {
  lotes: LoteRecord[];
  selectedLote: string;
  onSelectLote: (numero: string) => void;
  rolSii: string;
  setRolSii: (val: string) => void;
  estado: EstadoLote;
  setEstado: (val: EstadoLote) => void;
  precioUf: string;
  handleUfChange: (val: string) => void;
  precioClp: string;
  handleClpChange: (val: string) => void;
  superficie: string;
  setSuperficie: (val: string) => void;
  superficieServidumbre: string;
  setSuperficieServidumbre: (val: string) => void;
  superficieUtil: string;
  setSuperficieUtil: (val: string) => void;
  topografia: string;
  setTopografia: (val: string) => void;
  orientacion: string;
  setOrientacion: (val: string) => void;
  cotaMin: string;
  setCotaMin: (val: string) => void;
  cotaMax: string;
  setCotaMax: (val: string) => void;
  pendiente: string;
  setPendiente: (val: string) => void;
  notas: string;
  setNotas: (val: string) => void;
  savingLote: boolean;
  loteStatusMsg: string | null;
  loteStatusIsError: boolean;
  correlativeInlineError: string | null;
  proportionalInlineError: string | null;
  onSaveLoteSubmit: (e: React.FormEvent) => Promise<void>;
  handleStartCorrelative: () => void;
  handleStartProportionalPricing: () => void;
  handleStartAutoClassifyEntornos: () => void;
  onOpenIaModal: (loteNum: string) => void;
}

export function LotesEditorTab({
  lotes,
  selectedLote,
  onSelectLote,
  rolSii,
  setRolSii,
  estado,
  setEstado,
  precioUf,
  handleUfChange,
  precioClp,
  handleClpChange,
  superficie,
  setSuperficie,
  superficieServidumbre,
  setSuperficieServidumbre,
  superficieUtil,
  setSuperficieUtil,
  topografia,
  setTopografia,
  orientacion,
  setOrientacion,
  cotaMin,
  setCotaMin,
  cotaMax,
  setCotaMax,
  pendiente,
  setPendiente,
  notas,
  setNotas,
  savingLote,
  loteStatusMsg,
  loteStatusIsError,
  correlativeInlineError,
  proportionalInlineError,
  onSaveLoteSubmit,
  handleStartCorrelative,
  handleStartProportionalPricing,
  handleStartAutoClassifyEntornos,
  onOpenIaModal,
}: LotesEditorTabProps) {
  const ESTADOS: readonly EstadoLote[] = ['Disponible', 'Reservado', 'Vendido'];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs p-6 flex flex-col h-[700px]">
        <h3 className="text-base font-semibold text-zinc-900 mb-4 flex items-center justify-between">
          <span>Seleccionar Parcela</span>
          <span className="text-xs font-mono bg-zinc-100 px-2.5 py-1 rounded-full text-zinc-600">
            {lotes.length} lotes
          </span>
        </h3>
        <div className="flex-1 overflow-y-auto space-y-2 pr-2 amuley-subtle-scroll">
          {lotes.map((l) => {
            const isSel = l.numero_lote === selectedLote;
            const badgeBg =
              l.estado === 'Disponible'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : l.estado === 'Reservado'
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-rose-50 text-rose-700 border-rose-200';
            return (
              <button
                key={l.numero_lote}
                type="button"
                onClick={() => onSelectLote(l.numero_lote)}
                className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between ${
                  isSel
                    ? 'border-emerald-700 bg-emerald-50/50 shadow-xs ring-1 ring-emerald-700'
                    : 'border-zinc-200 hover:border-zinc-300 bg-white'
                }`}
              >
                <div>
                  <div className="font-semibold text-zinc-900 flex items-center gap-2">
                    Parcela #{l.numero_lote}
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${badgeBg}`}>
                      {l.estado}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5">
                    {l.superficie_m2 ? `${Math.round(l.superficie_m2).toLocaleString('es-CL')} m²` : 'Sin superficie'} · {l.precio_uf ? `${l.precio_uf} UF` : '$0'}
                  </div>
                </div>
                <div className="text-xs font-mono text-zinc-400">Rol: {l.rol_sii || 'S/N'}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-2 bg-white rounded-2xl border border-zinc-200 shadow-xs p-6">
        <div className="flex items-center justify-between mb-6 pb-4 border-b border-zinc-100">
          <div>
            <h3 className="text-lg font-bold text-zinc-900">
              Editando Parcela #{selectedLote}
            </h3>
            <p className="text-xs text-zinc-500">
              Actualiza precios, roles SII, topografía y atributos técnicos individuales.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenIaModal(selectedLote)}
              className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors flex items-center gap-1.5"
            >
              Foto Real IA
            </button>
            <button
              type="button"
              onClick={handleStartAutoClassifyEntornos}
              className="px-3 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 border border-zinc-200 rounded-lg hover:bg-zinc-200 transition-colors"
            >
              Auto-clasificar Entornos
            </button>
          </div>
        </div>

        {loteStatusMsg && (
          <div
            className={`mb-6 p-4 rounded-xl text-sm border flex items-start gap-3 ${
              loteStatusIsError
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <div className="flex-1 font-medium">{loteStatusMsg}</div>
          </div>
        )}

        <form onSubmit={onSaveLoteSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Rol SII Individual
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={rolSii}
                  onChange={(e) => setRolSii(e.target.value)}
                  placeholder="ej. 1140-367"
                  className="flex-1 px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                />
                <button
                  type="button"
                  onClick={handleStartCorrelative}
                  className="px-3 py-2 text-xs font-medium bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-xl border border-zinc-200 transition-colors whitespace-nowrap"
                  title="Autocompletar roles correlativos siguientes"
                >
                  Autocompletar Correlativos
                </button>
              </div>
              {correlativeInlineError && (
                <p className="text-xs text-rose-600 mt-1">{correlativeInlineError}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Estado de Disponibilidad
              </label>
              <select
                value={estado}
                onChange={(e) => setEstado(e.target.value as EstadoLote)}
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
              >
                {ESTADOS.map((est) => (
                  <option key={est} value={est}>
                    {est}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-zinc-700">Precio en UF</label>
                <button
                  type="button"
                  onClick={handleStartProportionalPricing}
                  className="text-[11px] text-emerald-700 hover:underline font-medium"
                >
                  Aplicar tarifa UF/m² a loteo →
                </button>
              </div>
              <input
                type="number"
                step="0.01"
                value={precioUf}
                onChange={(e) => handleUfChange(e.target.value)}
                placeholder="645"
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 font-mono-nums"
              />
              {proportionalInlineError && (
                <p className="text-xs text-rose-600 mt-1">{proportionalInlineError}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Precio en CLP ($)
              </label>
              <input
                type="number"
                step="1"
                value={precioClp}
                onChange={(e) => handleClpChange(e.target.value)}
                placeholder="24900000"
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 font-mono-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Superficie Total (m²)
              </label>
              <input
                type="text"
                value={superficie}
                onChange={(e) => setSuperficie(e.target.value)}
                placeholder="5000"
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 font-mono-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Servidumbre (m²)
              </label>
              <input
                type="text"
                value={superficieServidumbre}
                onChange={(e) => setSuperficieServidumbre(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 font-mono-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Superficie Útil (m²)
              </label>
              <input
                type="text"
                value={superficieUtil}
                onChange={(e) => setSuperficieUtil(e.target.value)}
                placeholder="5000"
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 font-mono-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Topografía</label>
              <input
                type="text"
                value={topografia}
                onChange={(e) => setTopografia(e.target.value)}
                placeholder="Planicie suave"
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Orientación</label>
              <input
                type="text"
                value={orientacion}
                onChange={(e) => setOrientacion(e.target.value)}
                placeholder="Norte · Vista panorámica"
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Notas Comerciales</label>
            <textarea
              rows={2}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Detalles de deslindes, acceso o condiciones especiales..."
              className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingLote}
              className="px-6 py-2.5 bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold rounded-xl shadow-xs transition-all disabled:opacity-50 flex items-center gap-2"
            >
              {savingLote ? 'Guardando en D1...' : 'Guardar Parcela'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
