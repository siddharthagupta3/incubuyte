import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import App from '../App';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    listUpcomingEvents: vi.fn(),
    searchEvents: vi.fn(),
  };
});

import { listUpcomingEvents } from '../lib/api';

function renderHomePage() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Hero section layout and background image', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(listUpcomingEvents).mockResolvedValue({ events: [] });
  });

  it('renders a full-width hero section unconstrained by max-width containers', async () => {
    renderHomePage();
    await screen.findByRole('heading', { level: 1 });

    const hero = screen.getByTestId('hero-section');
    expect(hero).toHaveClass('w-full');

    // Verify no ancestor wraps the hero in a max-w-* container that causes side gaps.
    let parent = hero.parentElement;
    while (parent && parent !== document.body) {
      expect(parent.className).not.toMatch(/\bmax-w-/);
      parent = parent.parentElement;
    }
  });

  it('renders a full-width purple gradient bottom border on the hero section', async () => {
    renderHomePage();
    await screen.findByRole('heading', { level: 1 });

    const border = screen.getByTestId('hero-border');
    expect(border).toBeInTheDocument();
    expect(border).toHaveClass('w-full');
    expect(border.className).toMatch(/bg-gradient-to-r/);
    expect(border.className).toMatch(/(purple|fuchsia|indigo)/);
  });

  it('renders an aesthetic background image with a dark overlay for text readability', async () => {
    renderHomePage();
    await screen.findByRole('heading', { level: 1 });

    const hero = screen.getByTestId('hero-section');
    const bgImage = hero.querySelector('img');
    expect(bgImage).not.toBeNull();
    expect(bgImage).toHaveAttribute('src', expect.stringMatching(/\S+/));
    expect(bgImage!.className).toMatch(/object-cover/);

    const overlay = screen.getByTestId('hero-overlay');
    expect(overlay).toBeInTheDocument();
    expect(overlay.className).toMatch(/bg-slate-950\/|from-slate-950\//);
  });
});
