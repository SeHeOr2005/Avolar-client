import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, Send, Sparkles, X } from 'lucide-react';
import { ApiError, api } from '../../lib/api';
import { useDocumentTitle } from '../../hooks/data';

interface Block {
  title: string;
  text?: string;
  rows?: { label: string; value: string; strong?: boolean }[];
  note?: string;
  link?: { to: string; label: string };
}
type Quick = { label: string; query: Record<string, string> };
type Message = { id: number; from: 'me'; text: string } | { id: number; from: 'tofly'; blocks: Block[] } | { id: number; from: 'error'; text: string };

/** Chat de Tofly: preguntas sobre la tienda. Las respuestas las arma nuestro servidor, solo con lo que el usuario puede ver. */
export function ToflyPanel({ open, page, onClose }: { open: boolean; /** Sección propia (celular) en vez de ventana flotante. */ page: boolean; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const nextId = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const { data } = useQuery({
    queryKey: ['admin', 'tofly'],
    queryFn: () => api.get<{ ready: boolean; quick: Quick[] }>('/admin/tofly'),
    enabled: open,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    // En su propia página no se enfoca: en el celular abriría el teclado encima de las preguntas rápidas.
    if (!open || page) return;
    const prev = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => prev?.focus?.();
  }, [open, page]);

  // Deja la última pregunta arriba, para leer la respuesta desde el comienzo.
  useEffect(() => {
    const log = logRef.current;
    const last = [...(log?.querySelectorAll<HTMLElement>('.tofly__me') ?? [])].at(-1);
    if (log && last) log.scrollTop += last.getBoundingClientRect().top - log.getBoundingClientRect().top - 12;
  }, [messages, busy, open, page]);

  if (!open) return null;

  const ask = async (label: string, body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    setMessages((m) => [...m, { id: nextId.current++, from: 'me', text: label }]);
    try {
      const r = await api.post<{ blocks: Block[] }>('/admin/tofly', body);
      setMessages((m) => [...m, { id: nextId.current++, from: 'tofly', blocks: r.blocks }]);
    } catch (e) {
      const msg = e instanceof ApiError ? (Object.values(e.fields)[0] ?? e.message) : 'Algo salió mal. Intenta de nuevo.';
      setMessages((m) => [...m, { id: nextId.current++, from: 'error', text: msg }]);
    } finally {
      setBusy(false);
      if (!page) inputRef.current?.focus();
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const question = text.trim();
    if (question.length < 2 || busy) return;
    const previous = messages.flatMap((m) => (m.from === 'me' ? [m.text] : [])).slice(-3);
    setText('');
    void ask(question, { question, previous });
  };

  return (
    <section
      className={`tofly ${page ? 'tofly--page' : ''}`}
      role={page ? 'region' : 'dialog'}
      aria-label="Tofly, asistente de la tienda"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !page) onClose();
      }}
    >
      <header className="tofly__head">
        <Sparkles aria-hidden />
        <div>
          <strong>Tofly</strong>
          <span className="tiny muted">Pregúntame sobre la tienda</span>
        </div>
        <button className="btn btn--ghost btn--icon" onClick={onClose} aria-label="Cerrar Tofly">
          <X />
        </button>
      </header>

      <div className="tofly__log" ref={logRef} role="log" aria-live="polite" aria-busy={busy}>
        {!messages.length && (
          <p className="muted">
            Escribe tu pregunta, por ejemplo <em>“¿cuánto vendimos el sábado?”</em>, o toca una de abajo.
          </p>
        )}
        {messages.map((m) =>
          m.from === 'me' ? (
            <p key={m.id} className="tofly__me">
              {m.text}
            </p>
          ) : m.from === 'error' ? (
            <p key={m.id} className="alert alert--warn">
              {m.text}
            </p>
          ) : (
            m.blocks.map((b, i) => (
              <article key={`${m.id}-${i}`} className="tofly__answer">
                <h3>{b.title}</h3>
                {b.text && <p>{b.text}</p>}
                {b.rows && (
                  <dl>
                    {b.rows.map((r, j) => (
                      <div key={j} className={r.strong ? 'is-strong' : undefined}>
                        <dt>{r.label}</dt>
                        <dd className="num">{r.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {b.note && <p className="tiny muted">{b.note}</p>}
                {b.link && (
                  <Link to={b.link.to} className="tofly__link" onClick={page ? undefined : onClose}>
                    {b.link.label} <ArrowRight aria-hidden />
                  </Link>
                )}
              </article>
            ))
          ),
        )}
        {busy && (
          <p className="muted row">
            <span className="spinner" aria-hidden /> Buscando…
          </p>
        )}
      </div>

      <div className={`tofly__quick ${messages.length ? '' : 'is-start'}`} role="group" aria-label="Preguntas rápidas">
        {data?.quick.map((q) => (
          <button key={q.label} type="button" disabled={busy} onClick={() => ask(q.label, { quick: q.query })}>
            {q.label}
          </button>
        ))}
      </div>

      <form className="tofly__form" onSubmit={submit}>
        <input
          ref={inputRef}
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder="Escribe tu pregunta"
          aria-label="Tu pregunta para Tofly"
          autoComplete="off"
        />
        <button className="btn btn--primary btn--icon" disabled={busy || text.trim().length < 2} aria-label="Enviar pregunta">
          <Send />
        </button>
      </form>
      {data && !data.ready && (
        <p className="tofly__notice tiny muted">Falta configurar Gemini en el servidor: por ahora solo funcionan los botones.</p>
      )}
    </section>
  );
}

/** Ruta /admin/tofly: solo pone el título; el chat lo dibuja AdminLayout. */
export function ToflyTitle() {
  useDocumentTitle('Tofly');
  return null;
}
