import { useEffect, useState, type FormEvent } from 'react';
import { createEvent, updateEvent } from '../lib/api';
import { ErrorBanner } from './ui';
import type { CreateEventPayload, PublicEvent, UpdateEventPayload } from '../types';

const inputClass =
  'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none';
const labelClass = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';

interface FormState {
  code: string;
  title: string;
  venue: string;
  category: string;
  startTime: string;
  totalSeats: string;
  price: string;
  description: string;
}

function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function eventToForm(event: PublicEvent | null): FormState {
  if (!event) {
    return {
      code: '', title: '', venue: '', category: 'general',
      startTime: '', totalSeats: '', price: '', description: '',
    };
  }
  return {
    code: event.code,
    title: event.title,
    venue: event.venue,
    category: event.category,
    startTime: toLocalInputValue(event.startTime),
    totalSeats: String(event.totalSeats),
    price: String(event.price),
    description: event.description,
  };
}

interface Props {
  open: boolean;
  /** When set, the form edits this event; otherwise it creates a new one. */
  event: PublicEvent | null;
  onClose: () => void;
  onSaved: () => void;
}

export function EventFormModal({ open, event, onClose, onSaved }: Props) {
  const [form, setForm] = useState<FormState>(() => eventToForm(event));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(eventToForm(event));
      setError(null);
    }
  }, [open, event]);

  if (!open) return null;

  const update = (key: keyof FormState, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload: CreateEventPayload = {
        code: form.code.trim(),
        title: form.title.trim(),
        venue: form.venue.trim(),
        category: form.category.trim() || 'general',
        startTime: new Date(form.startTime).toISOString(),
        totalSeats: Number(form.totalSeats),
        price: Number(form.price),
        description: form.description.trim(),
      };

      if (event) {
        // PATCH accepts a partial payload; send the full form state.
        const updatePayload: UpdateEventPayload = payload;
        await updateEvent(event.id, updatePayload);
      } else {
        await createEvent(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save event');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h2 className="text-lg font-bold text-white">
          {event ? 'Edit event' : 'Add event'}
        </h2>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && <ErrorBanner message={error} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="ev-code">Code</label>
              <input id="ev-code" required className={inputClass} value={form.code} onChange={(e) => update('code', e.target.value)} placeholder="MY-EVENT" />
            </div>
            <div>
              <label className={labelClass} htmlFor="ev-category">Category</label>
              <input id="ev-category" className={inputClass} value={form.category} onChange={(e) => update('category', e.target.value)} placeholder="general" />
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="ev-title">Title</label>
            <input id="ev-title" required className={inputClass} value={form.title} onChange={(e) => update('title', e.target.value)} />
          </div>

          <div>
            <label className={labelClass} htmlFor="ev-venue">Venue</label>
            <input id="ev-venue" required className={inputClass} value={form.venue} onChange={(e) => update('venue', e.target.value)} />
          </div>

          <div>
            <label className={labelClass} htmlFor="ev-desc">Description</label>
            <textarea id="ev-desc" rows={2} className={inputClass} value={form.description} onChange={(e) => update('description', e.target.value)} />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label className={labelClass} htmlFor="ev-start">Start time</label>
              <input id="ev-start" type="datetime-local" required className={inputClass} value={form.startTime} onChange={(e) => update('startTime', e.target.value)} />
            </div>
            <div>
              <label className={labelClass} htmlFor="ev-seats">Total seats</label>
              <input id="ev-seats" type="number" min="1" step="1" required className={inputClass} value={form.totalSeats} onChange={(e) => update('totalSeats', e.target.value)} />
            </div>
            <div>
              <label className={labelClass} htmlFor="ev-price">Price ($)</label>
              <input id="ev-price" type="number" min="0" step="0.01" required className={inputClass} value={form.price} onChange={(e) => update('price', e.target.value)} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
              {submitting ? 'Saving…' : event ? 'Save changes' : 'Create event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
