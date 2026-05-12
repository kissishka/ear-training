/**
 * S9.4 — unknown recipe id redirects to NotFoundPage (Critic Required Change G).
 *
 * Verifies that visiting /play/<unknown-id> renders the NotFoundPage
 * "recipe not found — back to home" CTA rather than crashing.
 *
 * Uses the in-memory SQLite test server (via test-setup.ts) with an empty
 * DB so that any recipe id lookup returns 404.
 *
 * Note: @testing-library/jest-dom is NOT installed — assertions use
 * native Vitest matchers. RTL's findBy* / getBy* throw when absent,
 * so .toBeTruthy() confirms presence after the element is found.
 */

import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// ── Module mocks (hoisted) ────────────────────────────────────────────────────

// Prevent any real AudioContext / Tone.js side-effects.
vi.mock('../../src/audio/player', () => ({
  playMelody: vi.fn(() => Promise.resolve()),
  playNote: vi.fn(),
}));
vi.mock('../../src/audio/cadence', () => ({
  playCadence: vi.fn(() => Promise.resolve()),
}));
vi.mock('../../src/audio/synth', () => ({
  getInstrument: vi.fn(() => ({ triggerAttackRelease: vi.fn() })),
  initAudio: vi.fn(() => Promise.resolve()),
}));

// VexFlow must be mocked in jsdom (no SVG layout engine).
vi.mock('vexflow', () => {
  class MockRenderer {
    static Backends = { SVG: 0 };
    constructor(_c: unknown, _b: unknown) {}
    resize() { return this; }
    getContext() { return {}; }
  }
  class MockStave {
    constructor(_x: unknown, _y: unknown, _w: unknown) {}
    addClef() { return this; }
    addKeySignature() { return this; }
    setContext() { return this; }
    draw() { return this; }
    getYForLine() { return 100; }
    getSpacingBetweenLines() { return 10; }
  }
  return { Renderer: MockRenderer, Stave: MockStave };
});

// ── Imports under test (after mocks) ─────────────────────────────────────────

import SessionPage from '../../src/routes/SessionPage';
import NotFoundPage from '../../src/routes/NotFoundPage';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Render /play/<id> with both the SessionPage route and a catch-all NotFoundPage. */
function renderWithUnknownId(recipeId = 'does-not-exist-at-all') {
  return render(
    <MemoryRouter initialEntries={[`/play/${recipeId}`]}>
      <Routes>
        <Route path="/play/:recipeId" element={<SessionPage />} />
        {/* catch-all — also renders NotFoundPage for unknown routes */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

// ── Setup / teardown ──────────────────────────────────────────────────────────

afterEach(cleanup);

beforeEach(() => {
  // Fresh empty DB is provided by src/test-setup.ts global beforeEach.
  vi.clearAllMocks();
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('S9.4 — /play/:recipeId with unknown id (Critic Required Change G)', () => {
  it('renders "Recipe not found" heading — does not crash', async () => {
    renderWithUnknownId();

    // findByRole retries until the DB lookup resolves and the heading appears.
    const heading = await screen.findByRole('heading', { name: /recipe not found/i });
    expect(heading).toBeTruthy();
  });

  it('shows "Back to home" CTA link — recipe not found CTA present', async () => {
    renderWithUnknownId();

    const link = await screen.findByRole('link', { name: /back to home/i });
    expect(link).toBeTruthy();
    // Must point to the home route.
    expect(link.getAttribute('href')).toBe('/');
  });

  it('does not crash for a second distinct unknown id', async () => {
    renderWithUnknownId('another-missing-recipe');

    const heading = await screen.findByRole('heading', { name: /recipe not found/i });
    expect(heading).toBeTruthy();
  });
});

// ── NotFoundPage standalone — catch-all `*` route renders generic 404 ─────────

describe('NotFoundPage — generic page-not-found (catch-all route)', () => {
  it('renders "Page not found" heading for an unknown URL', () => {
    render(
      <MemoryRouter initialEntries={['/this/does/not/exist']}>
        <Routes>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /page not found/i })).toBeTruthy();
  });

  it('renders "Back to home" link on generic 404', () => {
    render(
      <MemoryRouter initialEntries={['/unknown']}>
        <Routes>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: /back to home/i });
    expect(link).toBeTruthy();
    expect(link.getAttribute('href')).toBe('/');
  });
});
