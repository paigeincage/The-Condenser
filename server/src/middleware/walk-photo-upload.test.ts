import { afterEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { declaredMimeMatches, detectImageMime } from './walk-photo-upload';

const tempPaths: string[] = [];

async function writeFixture(bytes: number[]): Promise<string> {
  const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'condenser-photo-'));
  const fixturePath = path.join(directory, 'capture.bin');
  await fs.promises.writeFile(fixturePath, Buffer.from(bytes));
  tempPaths.push(directory);
  return fixturePath;
}

afterEach(async () => {
  await Promise.all(
    tempPaths.splice(0).map((directory) =>
      fs.promises.rm(directory, { recursive: true, force: true }),
    ),
  );
});

describe('walk photo validation', () => {
  it('detects JPEG and PNG from their binary signatures', async () => {
    const jpeg = await writeFixture([0xff, 0xd8, 0xff, 0xe0, 0x00]);
    const png = await writeFixture([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    await expect(detectImageMime(jpeg)).resolves.toBe('image/jpeg');
    await expect(detectImageMime(png)).resolves.toBe('image/png');
  });

  it('rejects text or executable content disguised with an image extension', async () => {
    const spoofed = await writeFixture(Array.from(Buffer.from('not an image')));
    await expect(detectImageMime(spoofed)).resolves.toBeNull();
  });

  it('only permits matching declared and detected formats', () => {
    expect(declaredMimeMatches('image/jpeg', 'image/jpeg')).toBe(true);
    expect(declaredMimeMatches('image/png', 'image/jpeg')).toBe(false);
    expect(declaredMimeMatches('image/heif', 'image/heic')).toBe(true);
  });
});
