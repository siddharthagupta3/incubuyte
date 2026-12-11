import { useState, type FormEvent } from 'react';
import { useEvents } from '../hooks/useEvents';
import { EventCard } from '../components/EventCard';
import { EmptyState, ErrorBanner, Spinner } from '../components/ui';
import type { EventSearchParams } from '../types';

const inputClass =
  'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none';
const labelClass = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'general'];

const EMPTY_FILTERS: EventSearchParams = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

export function EventsPage() {
  const { events, loading, error, setParams, refresh } = useEvents();
  const [draft, setDraft] = useState<EventSearchParams>(EMPTY_FILTERS);

  const update = (key: keyof EventSearchParams, value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const applySearch = (e: FormEvent) => {
    e.preventDefault();
    setParams(draft);
  };

  const clearSearch = () => {
    setDraft(EMPTY_FILTERS);
    setParams(EMPTY_FILTERS);
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
          <span className="bg-gradient-to-r from-indigo-400 to-fuchsia-400 bg-clip-text text-transparent">
            Upcoming Events
          </span>
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Find something you'll love — filter by name, venue, category, date, or price.
        </p>
      </div>

      <form
        onSubmit={applySearch}
        className="mb-8 grid grid-cols-2 gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 shadow-lg shadow-black/20 backdrop-blur sm:grid-cols-3 lg:grid-cols-6"
      >
        <div className="col-span-2 sm:col-span-1">
          <label className={labelClass} htmlFor="f-name">Name</label>
          <input id="f-name" className={inputClass} placeholder="e.g. jazz" value={draft.name} onChange={(e) => update('name', e.target.value)} />
        </div>
        <div>
          <label className={labelClass} htmlFor="f-venue">Venue</label>
          <input id="f-venue" className={inputClass} placeholder="Arena" value={draft.venue} onChange={(e) => update('venue', e.target.value)} />
        </div>
        <div>
          <label className={labelClass} htmlFor="f-category">Category</label>
          <select id="f-category" className={inputClass} value={draft.category} onChange={(e) => update('category', e.target.value)}>
            <option value="">All</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="f-start">From</label>
          <input id="f-start" type="date" className={inputClass} value={draft.startDate} onChange={(e) => update('startDate', e.target.value)} />
        </div>
        <div>
          <label className={labelClass} htmlFor="f-end">To</label>
          <input id="f-end" type="date" className={inputClass} value={draft.endDate} onChange={(e) => update('endDate', e.target.value)} />
        </div>
        <div className="col-span-2 flex items-end gap-2 sm:col-span-3 lg:col-span-6">
          <div className="flex-1">
            <label className={labelClass} htmlFor="f-min">Min price ($)</label>
            <input id="f-min" type="number" min="0" step="0.01" className={inputClass} value={draft.minPrice} onChange={(e) => update('minPrice', e.target.value)} placeholder="0" />
          </div>
          <div className="flex-1">
            <label className={labelClass} htmlFor="f-max">Max price ($)</label>
            <input id="f-max" type="number" min="0" step="0.01" className={inputClass} value={draft.maxPrice} onChange={(e) => update('maxPrice', e.target.value)} placeholder="∞" />
          </div>
          <button type="submit" className="rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-5 py-2 text-sm font-semibold text-white shadow-md shadow-indigo-950/40 transition hover:brightness-110">
            Search
          </button>
          <button type="button" onClick={clearSearch} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800">
            Clear
          </button>
        </div>
      </form>

      {error && <div className="mb-6"><ErrorBanner message={error} /></div>}
      {loading ? (
        <Spinner />
      ) : events.length === 0 ? (
        <EmptyState title="No events found" hint="Try adjusting your filters or check back later." />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} onBooked={() => void refresh()} />
          ))}
        </div>
      )}
    </div>
  );
}
