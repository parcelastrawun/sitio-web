import React from 'react';
import type { ProjectConfig, PuntoInteresRecord, CompraTranquilidadConfig } from '../../types/parcela';

interface ContenidoWebTabProps {
  config: ProjectConfig;
  webHeroBadge: string;
  setWebHeroBadge: (val: string) => void;
  webHeroTitle: string;
  setWebHeroTitle: (val: string) => void;
  webHeroSubtitle: string;
  setWebHeroSubtitle: (val: string) => void;
  webHeroDesc: string;
  setWebHeroDesc: (val: string) => void;
  webHeroImgUrl: string;
  setWebHeroImgUrl: (val: string) => void;
  webMarqueeText: string;
  setWebMarqueeText: (val: string) => void;
  webConectTag: string;
  setWebConectTag: (val: string) => void;
  webConectTitle: string;
  setWebConectTitle: (val: string) => void;
  webConectDesc: string;
  setWebConectDesc: (val: string) => void;
  webConectImgUrl: string;
  setWebConectImgUrl: (val: string) => void;
  webPuntosInteres: PuntoInteresRecord[];
  setWebPuntosInteres: React.Dispatch<React.SetStateAction<PuntoInteresRecord[]>>;
  webCompraTitulo: string;
  setWebCompraTitulo: (val: string) => void;
  webCompraSub: string;
  setWebCompraSub: (val: string) => void;
  webCompraConfig: CompraTranquilidadConfig;
  setWebCompraConfig: React.Dispatch<React.SetStateAction<CompraTranquilidadConfig>>;
  webContactoTitulo: string;
  setWebContactoTitulo: (val: string) => void;
  webContactoDesc: string;
  setWebContactoDesc: (val: string) => void;
  webContactoEmail: string;
  setWebContactoEmail: (val: string) => void;
  webContactoPie: string;
  setWebContactoPie: (val: string) => void;
  webWhatsappNum: string;
  setWebWhatsappNum: (val: string) => void;
  savingWebContent: boolean;
  webContentMsg: string | null;
  onSaveWebContentSubmit: (e: React.FormEvent) => Promise<void>;
  onOpenFotoModal: (target: 'hero' | 'conectividad', title: string, currentUrl: string) => void;
  onOpenLogoModal?: () => void;
  logoUrl: string;
  uploadingLogo: boolean;
  logoUploadMsg: string | null;
  logoUploadErr: string | null;
  logoFileInputRef: React.RefObject<HTMLInputElement | null>;
  handleLogoFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleRemoveLogo: () => Promise<void>;
}

export function ContenidoWebTab({
  config,
  webHeroBadge,
  setWebHeroBadge,
  webHeroTitle,
  setWebHeroTitle,
  webHeroSubtitle,
  setWebHeroSubtitle,
  webHeroDesc,
  setWebHeroDesc,
  webHeroImgUrl,
  setWebHeroImgUrl,
  webMarqueeText,
  setWebMarqueeText,
  webConectTag,
  setWebConectTag,
  webConectTitle,
  setWebConectTitle,
  webConectDesc,
  setWebConectDesc,
  webConectImgUrl,
  setWebConectImgUrl,
  webPuntosInteres,
  setWebPuntosInteres,
  webCompraTitulo,
  setWebCompraTitulo,
  webCompraSub,
  setWebCompraSub,
  webCompraConfig,
  setWebCompraConfig,
  webContactoTitulo,
  setWebContactoTitulo,
  webContactoDesc,
  setWebContactoDesc,
  webContactoEmail,
  setWebContactoEmail,
  webContactoPie,
  setWebContactoPie,
  webWhatsappNum,
  setWebWhatsappNum,
  savingWebContent,
  webContentMsg,
  onSaveWebContentSubmit,
  onOpenFotoModal,
  onOpenLogoModal,
  logoUrl,
  uploadingLogo,
  logoUploadMsg,
  logoUploadErr,
  logoFileInputRef,
  handleLogoFileUpload,
  handleRemoveLogo,
}: ContenidoWebTabProps) {
  return (
    <div className="space-y-8">
      {/* Marca y Logotipo */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs p-6">
        <h3 className="text-base font-semibold text-zinc-900 mb-2">Marca y Logotipo de la Parcelación</h3>
        <p className="text-xs text-zinc-500 mb-6">
          Sube el logotipo oficial (SVG, PNG transparente o JPG) para reemplazar la insignia por defecto en el Navbar, Hero y documentos PDF.
        </p>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 p-4 rounded-xl bg-zinc-50 border border-zinc-200">
          <div className="w-20 h-20 rounded-2xl bg-white border border-zinc-200 flex items-center justify-center p-2 shadow-xs shrink-0 overflow-hidden">
            {logoUrl ? (
              <img src={logoUrl} alt="Logo del proyecto" className="max-w-full max-h-full object-contain" />
            ) : (
              <div className="text-xl font-bold font-display text-emerald-800">
                {(config.brand_name || 'PT').slice(0, 2).toUpperCase()}
              </div>
            )}
          </div>
          <div className="flex-1 space-y-2">
            <div className="text-sm font-semibold text-zinc-900">{config.brand_name}</div>
            <div className="text-xs text-zinc-500">
              {logoUrl ? 'Logotipo personalizado activo en Cloudflare R2.' : 'Usando monograma vectorial por defecto.'}
            </div>
            {logoUploadMsg && <div className="text-xs font-medium text-emerald-700">{logoUploadMsg}</div>}
            {logoUploadErr && <div className="text-xs font-medium text-rose-600">{logoUploadErr}</div>}
            <div className="flex items-center gap-3 pt-1">
              <input
                type="file"
                ref={logoFileInputRef}
                onChange={handleLogoFileUpload}
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => logoFileInputRef.current?.click()}
                disabled={uploadingLogo}
                className="px-3.5 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors disabled:opacity-50"
              >
                {uploadingLogo ? 'Subiendo...' : 'Subir Logotipo'}
              </button>
              {logoUrl && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  disabled={uploadingLogo}
                  className="px-3.5 py-1.5 bg-white hover:bg-zinc-100 text-zinc-700 border border-zinc-200 text-xs font-semibold rounded-lg transition-colors"
                >
                  Quitar Logo
                </button>
              )}
              {onOpenLogoModal && (
                <button
                  type="button"
                  onClick={onOpenLogoModal}
                  className="px-3.5 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-semibold rounded-lg transition-colors"
                >
                  Exportar EPS / SVG
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Editor de Textos y Contenido Web */}
      <form onSubmit={onSaveWebContentSubmit} className="bg-white rounded-2xl border border-zinc-200 shadow-xs p-6 space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-100">
          <div>
            <h3 className="text-base font-semibold text-zinc-900">Textos y Secciones de la Landing Page</h3>
            <p className="text-xs text-zinc-500">Personalize los títulos, cintas móviles, imágenes y puntos de interés del proyecto.</p>
          </div>
          <button
            type="submit"
            disabled={savingWebContent}
            className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold rounded-xl shadow-xs transition-all disabled:opacity-50"
          >
            {savingWebContent ? 'Guardando...' : 'Guardar Cambios Web'}
          </button>
        </div>

        {webContentMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
            {webContentMsg}
          </div>
        )}

        <div className="space-y-4">
          <h4 className="text-sm font-bold text-zinc-900 uppercase tracking-wider">Sección Hero Principal</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Nombre de la Parcelación</label>
              <input
                type="text"
                value={webHeroTitle}
                onChange={(e) => setWebHeroTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Subtítulo Descriptivo</label>
              <input
                type="text"
                value={webHeroSubtitle}
                onChange={(e) => setWebHeroSubtitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">Descripción de Cabecera</label>
            <textarea
              rows={2}
              value={webHeroDesc}
              onChange={(e) => setWebHeroDesc(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Cinta Móvil Superior (Marquee)</label>
              <input
                type="text"
                value={webMarqueeText}
                onChange={(e) => setWebMarqueeText(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Imagen de Portada (Hero URL)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={webHeroImgUrl}
                  onChange={(e) => setWebHeroImgUrl(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
                />
                <button
                  type="button"
                  onClick={() => onOpenFotoModal('hero', 'Foto de Portada Hero', webHeroImgUrl)}
                  className="px-3 py-2 bg-emerald-50 text-emerald-800 text-xs font-semibold rounded-xl border border-emerald-200 hover:bg-emerald-100 transition-colors whitespace-nowrap"
                >
                  Generar IA
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-zinc-100 space-y-4">
          <h4 className="text-sm font-bold text-zinc-900 uppercase tracking-wider">Contacto y WhatsApp</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Número de WhatsApp (ej. 56999999999)</label>
              <input
                type="text"
                value={webWhatsappNum}
                onChange={(e) => setWebWhatsappNum(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Correo de Contacto</label>
              <input
                type="email"
                value={webContactoEmail}
                onChange={(e) => setWebContactoEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-4 border-t border-zinc-100">
          <button
            type="submit"
            disabled={savingWebContent}
            className="px-6 py-2.5 bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold rounded-xl shadow-xs transition-all disabled:opacity-50"
          >
            {savingWebContent ? 'Guardando...' : 'Guardar Cambios Web'}
          </button>
        </div>
      </form>
    </div>
  );
}
