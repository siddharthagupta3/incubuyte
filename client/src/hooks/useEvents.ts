import { useCallback, useEffect, useState } from 'react';
import { listUpcomingEvents, searchEvents } from '../lib/api';
import type { EventSearchParams, PublicEvent } from '../types';

function hasAnyFilter(params: EventSearchParams): boolean {
  return Object.values(params).some((v) => v !== undefined && v !== '');
}

/**
 * Loads events for the browse page. With no filters it lists upcoming events;
 * with any filter it delegates to the backend search endpoint.
 */
export function useEvents(initialParams: EventSearchParams = {}) {
  const [params, setParams] = useState<EventSearchParams>(initialParams);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (nextParams: EventSearchParams = params) => {
    setLoading(true);
    setError(null);
    try {
      const result = hasAnyFilter(nextParams)
        ? await searchEvents(nextParams)
        : await listUpcomingEvents();
      setEvents(result.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load events');
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    void refresh(params);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  return { events, loading, error, params, setParams, refresh };
}
