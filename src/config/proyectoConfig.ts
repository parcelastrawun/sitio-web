export interface ProyectoConfigData {
  brand_name: string;
  slug: string;
  iniciales: string;
  tagline: string;
  comuna: string;
  region: string;
  sector: string;
  project_desc: string;
  project_legal: string;
  whatsapp_numero: string;
  email_contacto: string;
  puntos_interes_json: string[];
}

export const PROYECTO_DEFAULT_CONFIG: ProyectoConfigData = {
  brand_name: "Parcelas Trawün",
  slug: "trawun",
  iniciales: "PT",
  tagline: "Naturaleza, plusvalía y rol propio",
  comuna: "Chile",
  region: "",
  sector: "Sector Trawün",
  project_desc: "Proyecto de parcelación con rol propio SII, entorno natural privilegiado, caminos interiores estabilizados con productos que no contaminan el medio ambiente y documentación legal al día lista para escriturar.",
  project_legal: "Documentación legal revisada, CBR al día y aprobación SAG lista para la inscripción inmediata en el Conservador de Bienes Raíces.",
  whatsapp_numero: "56999999999",
  email_contacto: "contacto@parcelastrawun.cl",
  puntos_interes_json: [
    "Acceso principal pavimentado",
    "Entorno nativo protegido",
    "Caminos estabilizados ecológicos",
    "Factibilidad de luz y agua de pozo"
  ]
};
