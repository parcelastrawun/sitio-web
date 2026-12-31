import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  CalendarCheck,
  CheckCircle2,
  Lock,
  MessageCircle,
  Pencil,
  Send,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';

export interface AsistenteParcelasProps {
  onOpenVisitasModal: () => void;
  brandName?: string;
  brandColor?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isInstant?: boolean;
  capa?: 1 | 2 | 3;
}

interface MemoriaItem {
  id: number;
  pregunta_clave: string;
  respuesta_entrenada: string;
  categoria?: string;
  variaciones?: string;
  aprobada: number;
  valoracion: number;
  created_at: string;
}

const QUICK_REPLIES: Array<{ label: string; answer?: string; opensVisitas?: boolean }> = [
  {
    label: 'Ubicación y cómo llegar',
    answer:
      '**Ubicación y entorno natural**\n- Proyecto de parcelación con entorno natural privilegiado y excelente acceso.\n- Caminos interiores estabilizados y cercanía a servicios y conectividad.\n- Puedes revisar el trazado exacto y las coordenadas en el **Plano Satelital** interactivo de esta página.\n- ¿Te gustaría conocerlo en persona? Pulsa **Agendar visita** para ver las próximas jornadas.',
  },
  {
    label: 'Superficies (desde 5.000 m²)',
    answer:
      '**Distribución de las parcelas con Rol Propio**\n- El proyecto contempla amplias parcelas desde 5.000 m² con subdivisión aprobada por el **SAG**.\n- Ideales para primera o segunda vivienda, con amplias superficies delimitadas.\n- El entorno integra áreas naturales protegidas y excelente asoleamiento.\n- Revisa qué unidades están disponibles directamente en el mapa interactivo.',
  },
  {
    label: 'Caminos, agua y luz',
    answer:
      '**Infraestructura y factibilidades**\n- **Caminos interiores:** Estabilizados con productos ecológicos de alta durabilidad.\n- **Agua:** Factibilidad mediante pozo profundo o sistemas de acumulación.\n- **Electricidad:** Factibilidad eléctrica y excelente radiación para soluciones solares autónomas.\n- En la ficha de cada lote del mapa puedes simular los costos y características.',
  },
  {
    label: 'Documentación y valores',
    answer:
      '**Respaldo legal y valores**\n- Cada parcela cuenta con **Rol Propio individual** y subdivisión aprobada.\n- Venta mediante **escritura pública** e inscripción en el Conservador de Bienes Raíces.\n- Los antecedentes legales vigentes están disponibles en la sección **Carpeta Legal** de este portal.\n- Los valores actualizados en **UF, CLP y USD** se consultan en el **Plano Satelital**.',
  },
  {
    label: 'Agendar visita',
    opensVisitas: true,
    answer:
      '**Visitas a terreno**\n- Abrí el formulario de **Visitas a Terreno** para que elijas la jornada con cupos disponibles.\n- Si no ves una fecha publicada hoy, escríbenos tu consulta aquí o en la sección **Contacto** y coordinamos un recorrido personalizado.',
  },
];

function renderBoldSegments(text: string, keyPrefix: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-stone-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-t-${idx}`}>{part}</span>;
  });
}

function SafeFormattedText({ content, isUser }: { content: string; isUser: boolean }) {
  if (isUser) {
    return <p className="whitespace-pre-wrap leading-relaxed">{content}</p>;
  }

  const lines = content.split(/\r?\n/);
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={`sp-${idx}`} className="h-1" />;
        if (line.startsWith('- ') || line.startsWith('• ')) {
          const itemText = line.slice(2).trim();
          return (
            <div key={`li-${idx}`} className="flex items-start gap-2 pl-0.5">
              <span
                className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--brand-primary)' }}
                aria-hidden="true"
              />
              <div className="flex-1 text-stone-700">
                {renderBoldSegments(itemText, `li-${idx}`)}
              </div>
            </div>
          );
        }
        return (
          <p key={`p-${idx}`} className="text-stone-800">
            {renderBoldSegments(line, `p-${idx}`)}
          </p>
        );
      })}
    </div>
  );
}

export function AsistenteParcelas({
  onOpenVisitasModal,
  brandName = 'Parcelas Trawün',
  brandColor = '#2D6A4F',
}: AsistenteParcelasProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'msg_welcome',
      role: 'assistant',
      content: `Hola, soy el asistente virtual de **${brandName}**.\n- Elige una pregunta rápida para obtener respuesta al instante.\n- O escribe cualquier duda sobre lotes, factibilidades, legalidad o visitas a terreno.`,
      isInstant: true,
      capa: 1,
    },
  ]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [adminMode, setAdminMode] = useState(false);
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [adminVerified, setAdminVerified] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  // Training state
  const [memoriaList, setMemoriaList] = useState<MemoriaItem[]>([]);
  const [trainPregunta, setTrainPregunta] = useState('');
  const [trainCategoria, setTrainCategoria] = useState('');
  const [trainVariaciones, setTrainVariaciones] = useState('');
  const [trainRespuesta, setTrainRespuesta] = useState('');
  const [trainAprobada, setTrainAprobada] = useState<0 | 1>(1);
  const [trainEditId, setTrainEditId] = useState<number | null>(null);
  const [trainMsg, setTrainMsg] = useState<string | null>(null);
  const [trainLoading, setTrainLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [isOpen, messages]);

  const handleQuickReply = (qr: (typeof QUICK_REPLIES)[number]) => {
    if (qr.opensVisitas) {
      onOpenVisitasModal();
      return;
    }
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: qr.label,
    };
    const asstMsg: ChatMessage = {
      id: `a_${Date.now()}`,
      role: 'assistant',
      content: qr.answer || 'Información oficial disponible en el portal.',
      isInstant: true,
      capa: 1,
    };
    setMessages((prev) => [...prev, userMsg, asstMsg]);
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = inputValue.trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setLoading(true);

    try {
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'chat',
          message: text,
          history: historyPayload,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        reply?: string;
        capa?: number;
        error?: string;
      };

      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'No se pudo procesar la consulta.');
      }

      const asstMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        capa: data.capa === 2 ? 2 : 3,
      };
      setMessages((prev) => [...prev, asstMsg]);
    } catch (err) {
      const errMsg: ChatMessage = {
        id: `err_${Date.now()}`,
        role: 'assistant',
        content:
          err instanceof Error
            ? `Lo siento, ocurrió un inconveniente: ${err.message}`
            : 'Lo siento, no pudimos conectar con el servidor en este momento.',
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    const key = adminKeyInput.trim();
    if (!key) {
      setAdminError('Ingresa la clave de administrador.');
      return;
    }

    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': key,
        },
        body: JSON.stringify({ action: 'verify_admin' }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Clave de administrador incorrecta.');
      }
      setAdminVerified(true);
      loadMemoriaList(key);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Error de autenticación.');
    }
  };

  const loadMemoriaList = async (key: string) => {
    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': key,
        },
        body: JSON.stringify({ action: 'list_memoria' }),
      });
      const data = (await res.json()) as { items?: MemoriaItem[]; error?: string };
      if (res.ok && Array.isArray(data.items)) {
        setMemoriaList(data.items);
      }
    } catch {
      // Ignorar
    }
  };

  const handleSaveTrain = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrainMsg(null);
    const p = trainPregunta.trim();
    const r = trainRespuesta.trim();
    if (!p || !r) {
      setTrainMsg('Completa el tema/pregunta y la respuesta oficial.');
      return;
    }

    setTrainLoading(true);
    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKeyInput.trim(),
        },
        body: JSON.stringify({
          action: 'train',
          id: trainEditId,
          pregunta_clave: p,
          respuesta_entrenada: r,
          categoria: trainCategoria.trim(),
          variaciones: trainVariaciones.trim(),
          aprobada: trainAprobada,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'No se pudo guardar el entrenamiento.');
      }
      setTrainMsg(
        trainAprobada === 1
          ? '✓ Memoria oficial guardada y aprobada exitosamente.'
          : '✓ Memoria guardada como pendiente de revisión (aprobada = 0).'
      );
      setTrainPregunta('');
      setTrainCategoria('');
      setTrainVariaciones('');
      setTrainRespuesta('');
      setTrainAprobada(1);
      setTrainEditId(null);
      loadMemoriaList(adminKeyInput.trim());
    } catch (err) {
      setTrainMsg(err instanceof Error ? err.message : 'Error al guardar.');
    } finally {
      setTrainLoading(false);
    }
  };

  const handleQuickApproveMemoria = async (item: MemoriaItem) => {
    setTrainMsg(null);
    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKeyInput.trim(),
        },
        body: JSON.stringify({
          action: 'train',
          id: item.id,
          pregunta_clave: item.pregunta_clave,
          respuesta_entrenada: item.respuesta_entrenada,
          categoria: item.categoria || '',
          variaciones: item.variaciones || '',
          aprobada: 1,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'No se pudo aprobar el registro.');
      }
      setTrainMsg(`✓ Registro #${item.id} aprobado y activo en Capa 2.`);
      loadMemoriaList(adminKeyInput.trim());
    } catch (err) {
      setTrainMsg(err instanceof Error ? err.message : 'Error al aprobar.');
    }
  };

  const handleDeleteMemoria = async (id: number) => {
    if (!confirm('¿Estás seguro de eliminar este registro de memoria oficial?')) return;
    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKeyInput.trim(),
        },
        body: JSON.stringify({ action: 'delete_memoria', id }),
      });
      if (res.ok) {
        loadMemoriaList(adminKeyInput.trim());
      }
    } catch {
      // Ignorar
    }
  };

  return (
    <>
      <div className="fixed bottom-6 right-6 z-50">
        {!isOpen ? (
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            data-testid="open-assistant-btn"
            className="group relative flex items-center gap-3 px-4.5 py-3 rounded-full shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer border border-white/20"
            style={{
              backgroundColor: 'var(--chat-header-bg, var(--brand-primary))',
              color: 'var(--brand-primary-text, #FFFFFF)',
            }}
          >
            <span
              className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full animate-ping"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            />
            <span
              className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            />
            <Sparkles
              className="w-5 h-5 shrink-0"
              style={{ color: 'color-mix(in srgb, var(--brand-accent) 75%, white)' }}
              aria-hidden="true"
            />
            <div className="text-left">
              <p className="text-xs font-bold leading-tight">Asistente Territorial</p>
              <p className="text-[10px] opacity-80">Respuesta instantánea 24/7</p>
            </div>
          </button>
        ) : (
          <div className="w-[92vw] sm:w-[420px] h-[600px] max-h-[85vh] theme-surface rounded-3xl shadow-2xl border border-stone-200 flex flex-col overflow-hidden animate-spring-sheet">
            <div
              className="px-5 py-4 flex items-center justify-between shrink-0 transition-colors duration-300"
              style={{
                backgroundColor: 'var(--chat-header-bg, var(--brand-primary))',
                color: 'var(--brand-primary-text, #FFFFFF)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center font-bold text-sm">
                  PT
                </div>
                <div>
                  <h3 className="text-sm font-bold leading-tight">Asistente {brandName}</h3>
                  <p className="text-[11px] opacity-85 flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full inline-block animate-pulse"
                      style={{ backgroundColor: 'color-mix(in srgb, var(--brand-accent) 75%, white)' }}
                    />
                    En línea · 3 Capas Inteligentes
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAdminMode(!adminMode)}
                  title="Modo Entrenador Administrador"
                  className={`p-2 rounded-full transition-colors ${
                    adminMode ? 'bg-white/30' : 'opacity-85 hover:bg-white/10 hover:opacity-100'
                  }`}
                >
                  {adminVerified ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-2 opacity-85 hover:opacity-100 hover:bg-white/10 rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {adminMode ? (
              <div className="flex-1 p-5 overflow-y-auto bg-stone-50 space-y-4 amuley-subtle-scroll text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-stone-200">
                  <h4 className="font-bold text-stone-900">Entrenamiento del Asistente (D1)</h4>
                  <button
                    type="button"
                    onClick={() => setAdminMode(false)}
                    className="text-stone-500 hover:text-stone-900 font-medium"
                  >
                    ← Volver al Chat
                  </button>
                </div>

                {!adminVerified ? (
                  <form onSubmit={handleVerifyAdmin} className="space-y-3 pt-2">
                    <p className="text-stone-600">
                      Ingresa la clave administrativa del servidor para desbloquear la memoria oficial de entrenamiento y respuestas supervisadas.
                    </p>
                    <input
                      type="password"
                      value={adminKeyInput}
                      onChange={(e) => setAdminKeyInput(e.target.value)}
                      placeholder="Clave administrativa (PARCELAS_ADMIN_KEY)"
                      className="theme-input w-full px-3 py-2 bg-white border border-stone-200 rounded-xl"
                    />
                    {adminError && <p className="text-rose-600 font-medium">{adminError}</p>}
                    <button
                      type="submit"
                      className="theme-btn-primary w-full py-2 font-semibold rounded-xl transition-colors"
                    >
                      Desbloquear Entrenador
                    </button>
                  </form>
                ) : (
                  <div className="space-y-5">
                    {trainMsg && (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl font-medium">
                        {trainMsg}
                      </div>
                    )}
                    <form onSubmit={handleSaveTrain} className="bg-white p-4 rounded-2xl border border-stone-200 space-y-3">
                      <h5 className="font-bold text-stone-900">
                        {trainEditId ? `Editando Memoria #${trainEditId}` : 'Nueva Respuesta Oficial'}
                      </h5>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">Tema / Pregunta Clave</label>
                        <input
                          type="text"
                          value={trainPregunta}
                          onChange={(e) => setTrainPregunta(e.target.value)}
                          placeholder="ej. agua, pozo profundo, reserva, notaría"
                          className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-2.5">
                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">Categoría</label>
                          <input
                            type="text"
                            value={trainCategoria}
                            onChange={(e) => setTrainCategoria(e.target.value)}
                            placeholder="ej. agua, legal, financiamiento, visitas"
                            className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Variaciones / Sinónimos (separados por coma)
                          </label>
                          <input
                            type="text"
                            value={trainVariaciones}
                            onChange={(e) => setTrainVariaciones(e.target.value)}
                            placeholder="ej. pozo profundo, puntera, napa, agua potable"
                            className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">Respuesta Oficial Asistida</label>
                        <textarea
                          rows={3}
                          value={trainRespuesta}
                          onChange={(e) => setTrainRespuesta(e.target.value)}
                          placeholder="Escribe la respuesta exacta que dará el asistente..."
                          className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-[11px] font-medium text-stone-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={trainAprobada === 1}
                          onChange={(e) => setTrainAprobada(e.target.checked ? 1 : 0)}
                          className="accent-[var(--brand-primary,#2D6A4F)]"
                        />
                        <span>
                          Aprobada y activa en Capa 2 (desmarca para dejar pendiente de revisión)
                        </span>
                      </label>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="submit"
                          disabled={trainLoading}
                          className="theme-btn-primary flex-1 py-2 font-semibold rounded-xl transition-colors disabled:opacity-50"
                        >
                          {trainLoading
                            ? 'Guardando...'
                            : trainEditId
                            ? trainAprobada === 1
                              ? 'Actualizar y Aprobar'
                              : 'Guardar como Pendiente'
                            : trainAprobada === 1
                            ? 'Guardar y Aprobar'
                            : 'Guardar Pendiente'}
                        </button>
                        {trainEditId && (
                          <button
                            type="button"
                            onClick={() => {
                              setTrainEditId(null);
                              setTrainPregunta('');
                              setTrainCategoria('');
                              setTrainVariaciones('');
                              setTrainRespuesta('');
                              setTrainAprobada(1);
                            }}
                            className="px-3 py-2 bg-stone-100 text-stone-700 rounded-xl hover:bg-stone-200"
                          >
                            Cancelar
                          </button>
                        )}
                      </div>
                    </form>

                    <div className="space-y-2">
                      <h5 className="font-bold text-stone-900">Memoria Registrada ({memoriaList.length})</h5>
                      {memoriaList.map((m) => (
                        <div
                          key={m.id}
                          className={`bg-white p-3 rounded-xl border flex items-start justify-between gap-3 ${
                            m.aprobada === 1 ? 'border-stone-200' : 'border-amber-300 bg-amber-50/40'
                          }`}
                        >
                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md border ${
                                  m.aprobada === 1
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-amber-100 text-amber-900 border-amber-300'
                                }`}
                              >
                                {m.aprobada === 1 ? 'Aprobada' : 'Pendiente'}
                              </span>
                              {m.categoria && (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-stone-100 text-stone-700 border border-stone-200">
                                  {m.categoria}
                                </span>
                              )}
                            </div>
                            <div className="font-semibold text-stone-900 break-words">🔑 {m.pregunta_clave}</div>
                            {m.variaciones && (
                              <div className="text-[10px] text-stone-500 break-words">
                                Sinónimos: {m.variaciones}
                              </div>
                            )}
                            <div className="text-stone-600 line-clamp-2">{m.respuesta_entrenada}</div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {m.aprobada !== 1 && (
                              <button
                                type="button"
                                onClick={() => void handleQuickApproveMemoria(m)}
                                className="p-1.5 text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer"
                                title="Aprobar y activar"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setTrainEditId(m.id);
                                setTrainPregunta(m.pregunta_clave);
                                setTrainCategoria(m.categoria || '');
                                setTrainVariaciones(m.variaciones || '');
                                setTrainRespuesta(m.respuesta_entrenada);
                                setTrainAprobada(m.aprobada === 1 ? 1 : 0);
                              }}
                              className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg cursor-pointer"
                              title="Editar"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMemoria(m.id)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                              title="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="flex-1 p-4 overflow-y-auto space-y-4 amuley-subtle-scroll bg-stone-50/70 text-xs">
                  {messages.map((m) => {
                    const isUser = m.role === 'user';
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[86%] px-4 py-3 rounded-2xl shadow-xs ${
                            isUser
                              ? 'bg-stone-900 text-white rounded-br-xs'
                              : 'bg-white text-stone-800 border border-stone-200 rounded-bl-xs'
                          }`}
                        >
                          <SafeFormattedText content={m.content} isUser={isUser} />
                        </div>
                        {!isUser && m.capa && (
                          <span className="text-[9px] text-stone-400 mt-1 pl-1">
                            Capa {m.capa} {m.capa === 1 || m.capa === 2 ? '⚡ (0ms)' : '🤖 (IA)'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {loading && (
                    <div className="flex items-center gap-2 px-4 py-3 bg-white rounded-2xl border border-stone-200 w-fit text-stone-500 text-xs">
                      <span
                        className="w-2 h-2 rounded-full animate-bounce"
                        style={{ backgroundColor: 'var(--brand-primary)' }}
                      />
                      <span
                        className="w-2 h-2 rounded-full animate-bounce [animation-delay:0.2s]"
                        style={{ backgroundColor: 'var(--brand-primary)' }}
                      />
                      <span
                        className="w-2 h-2 rounded-full animate-bounce [animation-delay:0.4s]"
                        style={{ backgroundColor: 'var(--brand-primary)' }}
                      />
                      <span>Analizando inventario y bases...</span>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <div className="p-3 bg-white border-t border-stone-200 shrink-0 space-y-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 amuley-subtle-scroll">
                    {QUICK_REPLIES.map((qr) => (
                      <button
                        key={qr.label}
                        type="button"
                        onClick={() => handleQuickReply(qr)}
                        className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-medium rounded-full whitespace-nowrap transition-all border border-stone-200 cursor-pointer shrink-0"
                      >
                        {qr.label}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      placeholder="Escribe tu consulta sobre parcelas, roles o visitas..."
                      className="theme-input flex-1 px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-2xl text-xs"
                    />
                    <button
                      type="submit"
                      disabled={loading || !inputValue.trim()}
                      className="theme-btn-primary p-2.5 rounded-2xl transition-all disabled:opacity-40 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
