import { useCallback, useEffect, useState } from 'react';
import { getMyBookings, listUpcomingEvents } from '../lib/api';
import type { PublicBooking, PublicEvent } from '../types';

export interface BookingWithEvent extends PublicBooking {
  /** Resolved event details, when the event is still listed as upcoming. */
  event?: PublicEvent;
  /** True when the booking can still be cancelled (confirmed + event upcoming). */
  canCancel: boolean;
}

/**
 * Loads the current user's bookings and joins them with upcoming event data.
 * The bookings API returns only eventId, so we resolve titles/venues via
 * GET /api/events. Bookings whose event is past or deleted cannot be
 * cancelled, so `canCancel` stays false for them.
 */
export function useMyBookings() {
  const [bookings, setBookings] = useState<BookingWithEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ bookings: mine }, { events }] = await Promise.all([
        getMyBookings(),
        listUpcomingEvents(),
      ]);
      const byId = new Map(events.map((e) => [e.id, e]));
      setBookings(
        mine.map((booking) => {
          const event = byId.get(booking.eventId);
          return {
            ...booking,
            event,
            canCancel: booking.status === 'confirmed' && event !== undefined,
          };
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { bookings, loading, error, refresh };
}
