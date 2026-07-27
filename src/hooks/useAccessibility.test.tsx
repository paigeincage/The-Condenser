// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAccessibility } from './useAccessibility';

const profile = vi.hoisted(() => ({ fontScale: 1 }));

vi.mock('./useProfile', () => ({
  useProfile: () => profile,
}));

function Harness() {
  useAccessibility();
  return null;
}

beforeEach(() => {
  profile.fontScale = 1;
  document.documentElement.style.removeProperty('--font-scale');
  document.documentElement.removeAttribute('data-large-text');
});

afterEach(cleanup);

describe('useAccessibility', () => {
  it('applies the selected scale and enables large-text reflow at 130% and above', () => {
    const view = render(<Harness />);

    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('1');
    expect(document.documentElement.hasAttribute('data-large-text')).toBe(false);

    profile.fontScale = 1.3;
    view.rerender(<Harness />);

    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('1.3');
    expect(document.documentElement.hasAttribute('data-large-text')).toBe(true);

    profile.fontScale = 1.15;
    view.rerender(<Harness />);

    expect(document.documentElement.hasAttribute('data-large-text')).toBe(false);
  });
});
