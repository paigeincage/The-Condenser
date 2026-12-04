// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BottomNav } from './BottomNav';

describe('BottomNav primary navigation', () => {
  it('renders the canonical 5-tab navigation (Today · Sites · Punch · Trades · Me)', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <BottomNav />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('Today').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Sites').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Punch').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Trades').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Me').length).toBeGreaterThanOrEqual(1);
  });

  it('hides navigation on login, signup, and camera walk routes', () => {
    for (const path of ['/login', '/signup', '/project/abc/walk']) {
      const { container, unmount } = render(
        <MemoryRouter initialEntries={[path]}>
          <BottomNav />
        </MemoryRouter>,
      );
      expect(container.querySelector('nav')).toBeNull();
      unmount();
    }
  });
});
