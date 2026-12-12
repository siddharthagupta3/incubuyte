/**
 * Responsive layout regression checks for mobile viewports (360px / 390px).
 *
 * NOTE: jsdom does not run a CSS layout engine, so pixel metrics such as
 * scrollWidth and getBoundingClientRect() cannot be measured here. Real mobile
 * viewport overflow was diagnosed in headless Chrome at 360px and 390px; these
 * unit tests guard the Tailwind responsive classes and overflow wrappers that
 * prevent horizontal scrolling on narrow viewports.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import App from '../App';
import { Navbar } from '../components/Navbar';
import { OtpInput } from '../components/OtpInput';
import { EventCard } from '../components/EventCard';
import { Hero } from '../components/Hero';
import { AdminPage } from '../pages/AdminPage';
import { MyBookingsPage } from '../pages/MyBookingsPage';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    listUpcomingEvents: vi.fn(),
    searchEvents: vi.fn(),
    getMyBookings: vi.fn(),
  };
});

import { getMyBookings, listUpcomingEvents, searchEvents } from '../lib/api';

const sampleEvent = {
  id: 'e1',
  code: 'EVT-LONG-100',
  title: 'SuperLongUnbrokenEventTitleForNarrowMobileScreens',
  description: 'A long description for mobile wrapping verification.',
  category: 'concert' as const,
  venue: 'MegaConventionHallDowntownWingB',
  startTime: new Date(Date.now() + 86_400_000 * 3).toISOString(),
  price: 499,
  totalSeats: 100,
  availableSeats: 42,
};

function seedUser(role: 'user' | 'admin') {
  localStorage.setItem('incubyte.token', 'test-jwt');
  localStorage.setItem(
    'incubyte.user',
    JSON.stringify({
      id: 'u1',
      name: 'Siddhartha Gupta',
      email: 'very.long.email.address.for.wrapping@example.com',
      role,
    })
  );
}

describe('Mobile responsive safeguards (360px / 390px)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(listUpcomingEvents).mockResolvedValue({ events: [sampleEvent] });
    vi.mocked(searchEvents).mockResolvedValue({ events: [sampleEvent] });
    vi.mocked(getMyBookings).mockResolvedValue({
      bookings: [
        {
          id: 'b1',
          userId: 'u1',
          eventId: 'e1',
          tickets: 2,
          totalPrice: 998,
          bookingDate: new Date().toISOString(),
          status: 'confirmed',
        },
      ],
    });
  });

  it('allows Navbar links to wrap cleanly instead of overflowing 360px/390px viewports', () => {
    seedUser('admin');
    render(
      <MemoryRouter>
        <AuthProvider>
          <Navbar />
        </AuthProvider>
      </MemoryRouter>
    );

    const nav = screen.getByRole('navigation');
    expect(nav.className).toMatch(/\bflex-wrap\b/);
    expect(nav.className).toMatch(/\bmin-h-16\b/);
    expect(nav.className).not.toMatch(/(?:^|\s)h-16(?:\s|$)/);

    const linksRow = screen.getByRole('link', { name: /admin/i }).parentElement;
    expect(linksRow?.className).toMatch(/\bflex-wrap\b/);
    expect(linksRow?.className).toMatch(/\bmin-w-0\b/);
  });

  it('sizes OtpInput digit boxes and gap to fit inside a 360px mobile auth card', () => {
    render(<OtpInput value="" onChange={() => {}} />);

    const group = screen.getByRole('group', { name: /verification code/i });
    expect(group.className).toMatch(/\bmax-w-full\b/);
    expect(group.className).toMatch(/\bgap-1(?:\.5)?\b/);

    const boxes = within(group).getAllByRole('textbox');
    expect(boxes).toHaveLength(6);
    for (const box of boxes) {
      expect(box.className).toMatch(/\bmin-w-0\b/);
      expect(box.className).not.toMatch(/(?:^|\s)w-10(?:\s|$)/);
    }
  });

  it('applies min-w-0 and max-w-full on App main container so children cannot push page width', async () => {
    render(
      <MemoryRouter initialEntries={['/events']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );

    const main = await screen.findByRole('main');
    expect(main.className).toMatch(/\bmin-w-0\b/);
    expect(main.className).toMatch(/\bmax-w-full\b/);
  });

  it('caps decorative Hero background glow with max-w-full', () => {
    render(
      <MemoryRouter>
        <Hero isAuthenticated={false} />
      </MemoryRouter>
    );

    const hero = screen.getByTestId('hero-section');
    const fixedWidthDiv = hero.querySelector('[class*="w-[42rem]"]');
    expect(fixedWidthDiv).not.toBeNull();
    expect(fixedWidthDiv?.className).toMatch(/\bmax-w-full\b/);
  });

  it('constrains AdminPage root and table scroll wrapper to viewport width', async () => {
    seedUser('admin');
    render(
      <MemoryRouter>
        <AuthProvider>
          <AdminPage />
        </AuthProvider>
      </MemoryRouter>
    );

    const table = await screen.findByRole('table');
    const scrollWrapper = table.parentElement;
    expect(scrollWrapper?.className).toMatch(/\boverflow-x-auto\b/);
    expect(scrollWrapper?.className).toMatch(/\bmax-w-full\b/);

    const pageRoot = scrollWrapper?.parentElement;
    expect(pageRoot?.className).toMatch(/\bmin-w-0\b/);
  });

  it('applies min-w-0 and break-words on EventCard and MyBookingsPage text containers', async () => {
    seedUser('user');
    const { container: cardContainer } = render(
      <MemoryRouter>
        <AuthProvider>
          <EventCard event={sampleEvent} />
        </AuthProvider>
      </MemoryRouter>
    );

    const cardTitle = screen.getByRole('heading', { name: sampleEvent.title });
    expect(cardTitle.className).toMatch(/\bbreak-words\b/);
    expect(cardTitle.parentElement?.className).toMatch(/\bmin-w-0\b/);
    expect(cardContainer.querySelector('article')?.className).toMatch(/\bmin-w-0\b/);

    const { container: bookingsContainer } = render(
      <MemoryRouter>
        <AuthProvider>
          <MyBookingsPage />
        </AuthProvider>
      </MemoryRouter>
    );

    const bookingHeading = await within(bookingsContainer).findByRole('heading', {
      name: sampleEvent.title,
    });
    const bookingTextBlock = bookingHeading.closest('div')?.parentElement;
    expect(bookingTextBlock?.className).toMatch(/\bmin-w-0\b/);
    expect(bookingHeading.className).toMatch(/\bbreak-words\b/);
  });
});
