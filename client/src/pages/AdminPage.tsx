import { useCallback, useEffect, useState } from 'react';
import { addSeats, deleteEvent, searchEvents } from '../lib/api';
import { EventFormModal } from '../components/EventFormModal';
import { categoryBadgeClass, formatDateTime, formatPrice } from '../lib/format';
import { EmptyState, ErrorBanner, Spinner, SuccessBanner } from '../components/ui';
import type { PublicEvent } from '../types';

/** Admin dashboard: list every event (including past) and manage them. */
export function AdminPage() {
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PublicEvent | null>(null);
  const [seatInputs, setSeatInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // No filters -> search returns all events regardless of date.
      const { events: all } = await searchEvents({});
      setEvents(all);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load events');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const runAction = async (id: string, action: () => Promise<unknown>, done: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(done);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddSeats = (event: PublicEvent) => {
    const seats = Number(seatInputs[event.id]);
    if (!Number.isInteger(seats) || seats < 1) {
      setError('Enter a whole number of seats (at least 1).');
      return;
    }
    void runAction(event.id, () => addSeats(event.id, seats), `Added ${seats} seats to ${event.title}.`);
  };

  const handleDelete = (event: PublicEvent) => {
    if (!window.confirm(`Delete "${event.title}"? This cannot be undone.`)) return;
    void runAction(event.id, () => deleteEvent(event.id), `Deleted ${event.title}.`);
  };

  return (
    <div className="min-w-0 max-w-full">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            <span className="bg-gradient-to-r from-indigo-400 to-fuchsia-400 bg-clip-text text-transparent">
              Admin Dashboard
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Create, edit, and remove events; adjust seat inventory.
          </p>
        </div>
        <button
          onClick={() => { setEditing(null); setModalOpen(true); }}
          className="rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-indigo-950/40 transition hover:brightness-110"
        >
          + Add event
        </button>
      </div>

      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
      {notice && <div className="mb-4"><SuccessBanner message={notice} /></div>}

      {loading ? (
        <Spinner />
      ) : events.length === 0 ? (
        <EmptyState title="No events yet" hint="Create your first event to get started." />
      ) : (
        <div className="max-w-full overflow-x-auto rounded-2xl border border-slate-800">
          <table className="min-w-full divide-y divide-slate-800 text-sm">
            <thead className="bg-slate-900 text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Seats</th>
                <th className="px-4 py-3">Add seats</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 bg-slate-950/50">
              {events.map((event) => (
                <tr key={event.id} className="align-top">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${categoryBadgeClass(event.category)}`}>
                        {event.category}
                      </span>
                      <span className="font-medium text-white">{event.title}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{event.code} · {event.venue}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{formatDateTime(event.startTime)}</td>
                  <td className="px-4 py-3 text-slate-300">{formatPrice(event.price)}</td>
                  <td className="px-4 py-3 text-slate-300">
                    {event.availableSeats}/{event.totalSeats}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        aria-label={`Seats to add for ${event.title}`}
                        className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm"
                        value={seatInputs[event.id] ?? ''}
                        onChange={(e) => setSeatInputs((s) => ({ ...s, [event.id]: e.target.value }))}
                      />
                      <button
                        onClick={() => handleAddSeats(event)}
                        disabled={busyId === event.id}
                        className="rounded-lg border border-slate-600 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                      >
                        Add
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => { setEditing(event); setModalOpen(true); }}
                      className="mr-2 rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(event)}
                      disabled={busyId === event.id}
                      className="rounded-lg border border-red-800 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-950 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <EventFormModal
        open={modalOpen}
        event={editing}
        onClose={() => setModalOpen(false)}
        onSaved={() => { setNotice(editing ? 'Event updated.' : 'Event created.'); void refresh(); }}
      />
    </div>
  );
}
