import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('API axios client & VITE_API_URL configuration', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('defaults axios baseURL to "" when VITE_API_URL is not set', async () => {
    vi.stubEnv('VITE_API_URL', '');
    const { apiClient } = await import('../lib/api');

    expect(apiClient.defaults.baseURL).toBe('');
  });

  it('uses import.meta.env.VITE_API_URL as axios baseURL for all requests', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.incubyte.example');
    const { apiClient, listUpcomingEvents } = await import('../lib/api');

    expect(apiClient.defaults.baseURL).toBe('https://api.incubyte.example');

    const adapterSpy = vi.fn().mockResolvedValue({
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
      data: { events: [] },
    });
    apiClient.defaults.adapter = adapterSpy;

    const result = await listUpcomingEvents();

    expect(result).toEqual({ events: [] });
    expect(adapterSpy).toHaveBeenCalledTimes(1);
    const requestConfig = adapterSpy.mock.calls[0][0];
    expect(requestConfig.baseURL).toBe('https://api.incubyte.example');
    expect(requestConfig.url).toBe('/api/events');
  });

  it('attaches Bearer token for authenticated requests and maps backend errors to ApiError', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.incubyte.example');
    const { apiClient, ApiError, createBooking, storeToken } = await import('../lib/api');

    storeToken('test-jwt-token');

    const adapterSpy = vi
      .fn()
      .mockResolvedValueOnce({
        status: 201,
        statusText: 'Created',
        headers: {},
        config: {},
        data: { booking: { id: 'b1' } },
      })
      .mockResolvedValueOnce({
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: {},
        data: { error: 'Not enough seats available' },
      });
    apiClient.defaults.adapter = adapterSpy;

    await createBooking({ eventId: 'event-1', tickets: 2 });

    const firstConfig = adapterSpy.mock.calls[0][0];
    expect(firstConfig.headers?.Authorization).toBe('Bearer test-jwt-token');
    expect(firstConfig.url).toBe('/api/bookings');

    await expect(
      createBooking({ eventId: 'event-1', tickets: 99 })
    ).rejects.toThrow(ApiError);
    await expect(
      (async () => {
        adapterSpy.mockResolvedValueOnce({
          status: 400,
          statusText: 'Bad Request',
          headers: {},
          config: {},
          data: { error: 'Not enough seats available' },
        });
        return createBooking({ eventId: 'event-1', tickets: 99 });
      })()
    ).rejects.toMatchObject({
      status: 400,
      message: 'Not enough seats available',
    });
  });
});
