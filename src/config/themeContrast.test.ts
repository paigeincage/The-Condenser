/// <reference types="node" />

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const stylesheet = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

function themeBlock(selector: string): string {
  const start = stylesheet.indexOf(selector);
  if (start < 0) throw new Error(`Missing theme selector: ${selector}`);
  const open = stylesheet.indexOf('{', start);
  const close = stylesheet.indexOf('\n}', open);
  if (open < 0 || close < 0) throw new Error(`Invalid theme block: ${selector}`);
  return stylesheet.slice(open + 1, close);
}

function color(block: string, variable: string): string {
  const match = block.match(new RegExp(`${variable}:\\s*(#[0-9A-Fa-f]{6})`));
  if (!match?.[1]) throw new Error(`Missing literal color token: ${variable}`);
  return match[1];
}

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

describe('theme contrast tokens', () => {
  const light = themeBlock(':root,');
  const dark = themeBlock('html[data-theme="dark"]');

  it('keeps secondary light-theme text readable on tinted cards', () => {
    expect(contrastRatio(color(light, '--text-3'), color(light, '--card-2')))
      .toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(color(light, '--color-g400'), color(light, '--card-2')))
      .toBeGreaterThanOrEqual(4.5);
  });

  it('keeps control boundaries visible in both themes', () => {
    expect(contrastRatio(color(light, '--border-2'), color(light, '--bg')))
      .toBeGreaterThanOrEqual(3);
    expect(contrastRatio(color(dark, '--border-2'), color(dark, '--card-3')))
      .toBeGreaterThanOrEqual(3);
  });

  it('keeps compact status text at normal-text contrast', () => {
    const pairs = [
      ['--green', '--status-done-bg'],
      ['--amber', '--status-wip-bg'],
      ['--red', '--status-danger-bg'],
      ['--status-queued', '--status-queued-bg'],
    ] as const;

    for (const [foreground, background] of pairs) {
      expect(
        contrastRatio(color(light, foreground), color(light, background)),
        `${foreground} on ${background}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
