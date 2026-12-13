import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { zipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { convertCffToTrueType, ensureTrueTypeOutlines, hasGlyphOutlines } from '../src/core/fonts/cff-to-ttf';
import { embedFontsForPptx } from '../src/core/fonts/embed-pipeline';
import { readFontMeta, wrapEot } from '../src/core/fonts/eot';
import { licenseOf, readFsType } from '../src/core/fonts/fsType';
import { subsetIfNeeded } from '../src/core/fonts/subset';
import type { Page, Presentation } from '../src/core/pptd/schema';
import type { DeckBuildResult } from '../src/core/engine/types';

const require = createRequire(import.meta.url);
const candidates = [
  'C:\\Windows\\Fonts\\MiSans-Regular.otf',
  'C:\\Windows\\Fonts\\Noto Sans SC (TrueType).otf',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
];
const fontPath = candidates.find((p) => existsSync(p) && !p.endsWith('.ttc'));

describe('CFF → TrueType → EOT', () => {
  let cff: Uint8Array;
  let ttf: Uint8Array;

  beforeAll(async () => {
    if (!fontPath) return;
    const original = new Uint8Array(await readFile(fontPath));
    const subset = await subsetIfNeeded(original, 'CFF EMBED 2026 精演工坊字体嵌入测试', 'subset', licenseOf(readFsType(original)));
    cff = subset.bytes;
    ttf = convertCffToTrueType(cff);
  });

  it('rebuilds OTTO as a readable glyf font accepted by the existing EOT wrapper', (ctx) => {
    if (!fontPath) ctx.skip('no standalone CFF system font');
    expect(cff[0]).toBe(0x4f);
    expect(hasGlyphOutlines(ttf)).toBe(true);
    const fontkit = require('fontkit') as { create(bytes: Buffer): { numGlyphs: number; familyName: string } };
    const source = fontkit.create(Buffer.from(cff));
    const converted = fontkit.create(Buffer.from(ttf));
    expect(converted.numGlyphs).toBe(source.numGlyphs);
    expect(converted.familyName).toBe(source.familyName);
    const meta = readFontMeta(ttf);
    expect(meta.familyName.length).toBeGreaterThan(0);
    const { eot } = wrapEot(ttf);
    expect(eot.length).toBeGreaterThan(ttf.length);
    expect(new DataView(eot.buffer, eot.byteOffset, eot.byteLength).getUint32(8, true)).toBe(0x00020001);
  });

  it('is deterministic and leaves an existing TrueType font untouched', (ctx) => {
    if (!fontPath) ctx.skip('no standalone CFF system font');
    expect(Buffer.from(convertCffToTrueType(cff)).equals(Buffer.from(ttf))).toBe(true);
    const ensured = ensureTrueTypeOutlines(ttf);
    expect(ensured.converted).toBe(false);
    expect(ensured.bytes).toBe(ttf);
  });

  it('rejects malformed CFF input with a normal error', () => {
    expect(() => convertCffToTrueType(new Uint8Array([0x4f, 0x54, 0x54, 0x4f]))).toThrow();
  });

  it('runs the real embed pipeline and registers the converted EOT', async (ctx) => {
    const standaloneCffFont = fontPath;
    if (!standaloneCffFont) {
      ctx.skip('no standalone CFF system font');
      return;
    }
    await mkdir('.tmp', { recursive: true });
    const projectDir = await mkdtemp(path.join(process.cwd(), '.tmp', 'cff-pipeline-'));
    try {
      await mkdir(path.join(projectDir, 'assets', 'fonts'), { recursive: true });
      await copyFile(standaloneCffFont, path.join(projectDir, 'assets', 'fonts', path.basename(standaloneCffFont)));
      const encode = (text: string) => new TextEncoder().encode(text);
      const pptx = zipSync({
        '[Content_Types].xml': encode('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>'),
        'ppt/presentation.xml': encode('<?xml version="1.0"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'),
        'ppt/_rels/presentation.xml.rels': encode('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>')
      });
      const fontkit = require('fontkit') as { create(bytes: Buffer): { familyName: string } };
      const familyName = fontkit.create(Buffer.from(cff)).familyName;
      const built = { fontsUsed: [familyName] } as DeckBuildResult;
      const deck = { theme: { textStyles: {} } } as Presentation;
      const result = await embedFontsForPptx(pptx, built, deck, [] as Page[], { projectDir, mode: 'subset' });
      expect(result.summary.skipped).toEqual([]);
      expect(result.summary.facesEmbedded).toEqual([{ typeface: familyName, slot: 'regular' }]);
      expect(result.summary.warnings.some((line) => line.includes('CFF 三次轮廓'))).toBe(true);
      expect(result.bytes.length).toBeGreaterThan(pptx.length);
    } finally {
      await rm(projectDir, { recursive: true, force: true });
    }
  });
});
