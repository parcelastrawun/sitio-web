import type {
  AvanceObraRecord,
  LoteRecord,
  ParcelaFeatureCollection,
  ProjectConfig,
  PuntoInteresRecord,
} from '../types/parcela';

export const DEFAULT_PUNTOS_INTERES: PuntoInteresRecord[] = [
  {
    id: 'poi_1',
    nombre: 'Acceso principal pavimentado',
    distancia_km: 2.5,
    tiempo_min: 5,
    descripcion: 'Conexión directa con ruta principal y servicios.',
  },
  {
    id: 'poi_2',
    nombre: 'Zona nativa protegida',
    distancia_km: 1.0,
    tiempo_min: 3,
    descripcion: 'Reserva natural con flora nativa y senderos de trekking.',
  },
  {
    id: 'poi_3',
    nombre: 'Sector comercial y servicios',
    distancia_km: 8.0,
    tiempo_min: 12,
    descripcion: 'Comercio local, abastecimiento y centros de servicios.',
  },
];

export const DEFAULT_COMPRA_TRANQUILIDAD = {
  pilares: [
    {
      numero: '01.',
      titulo: 'Rol propio individual SII',
      detalle:
        'Cada parcela cuenta con su propio rol de avalúo asignado e inscripción independiente en el Conservador de Bienes Raíces.',
    },
    {
      numero: '02.',
      titulo: 'Estacado topográfico en terreno',
      detalle:
        'Deslindes marcados físicamente con estacas visibles para verificar vértices exactos y polígono real durante tu recorrido.',
    },
    {
      numero: '03.',
      titulo: 'Documentación legal al día',
      detalle:
        'Subdivisión predial aprobada, plano archivado y carpeta legal disponible para revisión previa de tu abogado o notaría.',
    },
    {
      numero: '04.',
      titulo: 'Atención directa sin comisiones',
      detalle:
        'Trato directo con el equipo del proyecto, sin recargos de corretaje ni intermediarios.',
    },
  ],
  modalidad1: {
    titulo: 'Pago al Contado con descuento',
    subtitulo: 'Modalidad 01 · Escritura rápida',
    descripcion:
      'Accede a un descuento preferencial sobre el valor lista cerrando compra directa. Reserva tu parcela con $500.000 (descontables del precio total) y firma escritura en notaría.',
    tag_izq: 'Reserva: $500.000',
    tag_der: 'Plazo escritura: 15 a 30 días',
  },
  modalidad2: {
    titulo: 'Crédito Directo · Pie + Cuotas',
    subtitulo: 'Modalidad 02 · Financiamiento',
    descripcion:
      'Financiamiento directo con el proyecto sin evaluación bancaria. Pie desde el 40% al firmar promesa y saldo pactado en cuotas fijas en UF de hasta 36 meses.',
    tag_izq: 'Pie mínimo: 40%',
    tag_der: 'Cuotas directas: hasta 36 meses',
  },
};

export const FALLBACK_CONFIG: ProjectConfig = {
  id: 1,
  slug: 'parcelas-trawun',
  brand_name: 'Parcelas Trawün',
  brand_subtitle: 'Sector Trawün · Rol Propio',
  brand_color: '#2D6A4F',
  whatsapp_number: '56999999999',
  project_desc:
    'Proyecto de parcelación con rol propio SII, entorno natural privilegiado, caminos interiores estabilizados con productos que no contaminan el medio ambiente y documentación legal al día lista para escriturar.',
  project_legal: 'Rol propio individual, listas para escriturar.',
  marquee_text:
    'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Sector Trawün',
  hero_image_url: '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg',
  conectividad_image_url: '/src/assets/images/parcela_vista_mar_1797440652100.jpg',
  cost_escritura: 690000,
  cost_agua: 3500000,
  cost_fosa: 1800000,
  cost_cerco: 3480000,
  pozo_profundidad_base_m: 25,
  pozo_factor_gradiente: 0.75,
  pozo_costo_metro_clp: 120000,
  cierre_costo_metro_clp: 12000,
  puntos_interes: DEFAULT_PUNTOS_INTERES,
  compra_tranquilidad: DEFAULT_COMPRA_TRANQUILIDAD,
  videos_promocionales: [],
  contenido_web: {
    hero: {
      badge: 'Sector Trawün · Chile',
      title: 'Parcelas Trawün',
      subtitle: 'Sector Trawün · Rol Propio',
      description: 'Parcelas desde 5.000 m² rodeadas de naturaleza y entorno privilegiado con vista abierta, acceso estabilizado y factibilidad real para tu proyecto de vida.',
    },
    conectividad: {
      tag: 'Conectividad y entorno · Sector Trawün',
      title: 'Naturaleza, plusvalía y rol propio',
      description: 'Cada parcela cuenta con estacado topográfico en terreno, servidumbre interior compactada y documentación lista para escrituración inmediata.',
      imagen_url: '/src/assets/images/parcela_vista_mar_1797440652100.jpg',
    },
    compra: {
      titulo: 'Compra con tranquilidad',
      subtitulo: 'Respaldo legal y modalidades comerciales',
    },
    contacto: {
      titulo: 'Agenda una visita o solicita carpeta legal',
      descripcion: 'Coordinamos recorridos presenciales por los deslindes de cada lote y enviamos plano de subdivisión aprobado, certificados de dominio y factibilidad.',
      email: 'contacto@parcelastrawun.cl',
      pie_legal: 'Rol propio individual, listas para escriturar.',
    },
  },
};

export const FALLBACK_LOTES: LoteRecord[] = [
  {
    numero_lote: '1',
    rol_sii: '1234-1',
    estado: 'Disponible',
    precio_clp: 24900000,
    precio_uf: 645,
    precio_modo_master: 'uf',
    superficie_m2: 5000,
    superficie_util_m2: 5000,
    superficie_servidumbre_m2: 0,
    orientacion: 'Norte · Vista panorámica',
    topografia: 'Planicie suave',
    cota_min_m: 142,
    cota_max_m: 148,
    pendiente_pct: 4.2,
    rol_propio: true,
    vista_360_url: '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg',
    notas:
      'Acceso directo por camino interior estabilizado, estacado certificado y factibilidad de empalme.',
    updated_at: '2026-12-16T00:00:00.000Z',
  },
  {
    numero_lote: '2',
    rol_sii: '1234-2',
    estado: 'Reservado',
    precio_clp: 27500000,
    precio_uf: 712,
    precio_modo_master: 'uf',
    superficie_m2: 5050,
    superficie_util_m2: 5050,
    superficie_servidumbre_m2: 0,
    orientacion: 'Norponiente',
    topografia: 'Loma suave',
    cota_min_m: 146,
    cota_max_m: 155,
    pendiente_pct: 5.8,
    rol_propio: true,
    vista_360_url: '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg',
    notas: 'Reserva vigente por 72 horas. Terreno despejado con vista amplia.',
    updated_at: '2026-12-16T00:00:00.000Z',
  },
  {
    numero_lote: '3',
    rol_sii: '1234-3',
    estado: 'Vendido',
    precio_clp: 23900000,
    precio_uf: 619,
    precio_modo_master: 'uf',
    superficie_m2: 5120,
    superficie_util_m2: 5120,
    superficie_servidumbre_m2: 0,
    orientacion: 'Poniente',
    topografia: 'Terraza alta semiplana',
    cota_min_m: 138,
    cota_max_m: 143,
    pendiente_pct: 3.4,
    rol_propio: true,
    vista_360_url: '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg',
    notas: 'Parcela escriturada e inscrita en el Conservador de Bienes Raíces.',
    updated_at: '2026-12-16T00:00:00.000Z',
  },
];

export const FALLBACK_AVANCES: AvanceObraRecord[] = [
  {
    id: 'av_1',
    titulo: 'Estacado topográfico de deslindes',
    fecha: 'Diciembre 2026',
    descripcion:
      'Marcación perimetral georreferenciada con estacas visibles en vértices.',
    imagen_url: '/src/assets/images/avance_estacado_topografico_1797446044111.jpg',
    orden: 1,
    updated_at: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'av_2',
    titulo: 'Compactación de servidumbre interior',
    fecha: 'Noviembre 2026',
    descripcion:
      'Perfilado, estabilización y cunetas de evacuación pluvial en ruta central.',
    imagen_url: '/src/assets/images/avance_camino_servidumbre_1797446043159.jpg',
    orden: 2,
    updated_at: '2026-11-20T00:00:00.000Z',
  },
  {
    id: 'av_3',
    titulo: 'Portón de acceso',
    fecha: 'Octubre 2026',
    descripcion:
      'Instalación de pilares y portón para acceso controlado de propietarios.',
    imagen_url: '/src/assets/images/avance_porton_acceso_1797446043227.jpg',
    orden: 3,
    updated_at: '2026-10-15T00:00:00.000Z',
  },
];

export const FALLBACK_GEOJSON: ParcelaFeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { numero_lote: '1' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-71.9865, -34.4145],
            [-71.9855, -34.4145],
            [-71.9855, -34.4152],
            [-71.9865, -34.4152],
            [-71.9865, -34.4145],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { numero_lote: '2' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-71.9855, -34.4145],
            [-71.9845, -34.4145],
            [-71.9845, -34.4152],
            [-71.9855, -34.4152],
            [-71.9855, -34.4145],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { numero_lote: '3' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-71.9865, -34.4152],
            [-71.9855, -34.4152],
            [-71.9855, -34.4159],
            [-71.9865, -34.4159],
            [-71.9865, -34.4152],
          ],
        ],
      },
    },
  ],
};
