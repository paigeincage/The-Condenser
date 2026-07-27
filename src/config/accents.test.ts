// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { ACCENTS, applyAccent } from './accents';

function relativeLuminance(hex: string): number {
  const channels = hex
    .slice(1)
    .match(/.{2}/g)
    ?.map((channel) => Number.parseInt(channel, 16) / 255)
    .map((channel) =>
      channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4,
    );

  if (!channels || channels.length !== 3) throw new Error(`Invalid color: ${hex}`);
  return (
    0.2126 * channels[0]!
    + 0.7152 * channels[1]!
    + 0.0722 * channels[2]!
  );
}

function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background));
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

describe('selectable accent colors', () => {
  it('keeps white action text at WCAG AA contrast', () => {
    for (const accent of ACCENTS) {
      expect(
        contrastRatio('#FFFFFF', accent.base),
        `${accent.label} should support white button text`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('uses a readable soft token for the active theme', () => {
    for (const accent of ACCENTS.filter((option) => option.id !== 'maroon')) {
      document.documentElement.dataset.theme = 'light';
      applyAccent(accent.id);
      const lightSoft =
        document.documentElement.style.getPropertyValue('--accent-soft');
      expect(lightSoft).toBe(accent.base);
      expect(
        contrastRatio(lightSoft, '#FFFFFF'),
        `${accent.label} soft token on a light card`,
      ).toBeGreaterThanOrEqual(4.5);

      document.documentElement.dataset.theme = 'dark';
      applyAccent(accent.id);
      const darkSoft =
        document.documentElement.style.getPropertyValue('--accent-soft');
      expect(darkSoft).toBe(accent.soft);
      expect(
        contrastRatio(darkSoft, '#26262E'),
        `${accent.label} soft token on a dark card`,
      ).toBeGreaterThanOrEqual(4.5);
    }

    applyAccent(undefined);
    delete document.documentElement.dataset.theme;
  });
});
