import { crc32, deflateSync, inflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

// Real next/og renders (no ImageResponse mock), so these check the PNG people
// see. Each sprite is a solid colour block that can be found in the pixels.
const SPECIES = ["Garchomp", "Incineroar", "Rillaboom", "Urshifu-Rapid-Strike", "Amoonguss", "Flutter Mane"];
const COLORS = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0], [255, 0, 255], [0, 255, 255]];

vi.mock("@/lib/sharing/og-sprite", () => ({
  resolveOgSprite: vi.fn(async (species: string) => solidPng(COLORS[SPECIES.indexOf(species)])),
}));

import { resolveOgSprite } from "@/lib/sharing/og-sprite";
import { renderTeamGraphic } from "@/lib/sharing/team-graphic-image";
import { OG_IMAGE_SIZE, OG_IMAGE_STYLE } from "@/lib/sharing/og-image";

function solidPng(rgb: number[]): string {
  const size = 96;
  const chunk = (type: string, body: Buffer) => {
    const typed = Buffer.concat([Buffer.from(type), body]);
    const out = Buffer.alloc(typed.length + 8);
    out.writeUInt32BE(body.length, 0);
    typed.copy(out, 4);
    out.writeUInt32BE(crc32(typed), typed.length + 4);
    return out;
  };
  const header = Buffer.from([0, 0, 0, size, 0, 0, 0, size, 8, 2, 0, 0, 0]);
  const row = Buffer.from([0, ...Array.from({ length: size }, () => rgb).flat()]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: size }, () => row)));
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header), chunk("IDAT", pixels), chunk("IEND", Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

/** Decode the renderer's 8-bit RGBA PNG. */
function decode(png: Buffer) {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  expect([png[24], png[25], png[28]]).toEqual([8, 6, 0]); // 8-bit, RGBA, not interlaced
  const idat: Buffer[] = [];
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") idat.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const at = y * stride + i;
      const a = i >= 4 ? px[at - 4] : 0;
      const b = y > 0 ? px[at - stride] : 0;
      const c = i >= 4 && y > 0 ? px[at - stride - 4] : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      px[at] = raw[y * (stride + 1) + 1 + i] + [0, a, b, (a + b) >> 1, paeth][filter];
    }
  }
  return { width, height, px };
}

/** Bounding box and pixel count of one exact colour. */
function find({ width, height, px }: ReturnType<typeof decode>, [r, g, b]: number[]) {
  const box = { left: width, right: -1, top: height, bottom: -1, count: 0 };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if (px[at] !== r || px[at + 1] !== g || px[at + 2] !== b) continue;
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
      box.count++;
    }
  }
  return box;
}

async function render(data: Record<string, unknown>, style: string = OG_IMAGE_STYLE) {
  const png = Buffer.from(await (await renderTeamGraphic(data, style, "no-store")).arrayBuffer());
  // Set CARD_DUMP to a path prefix to look at the cards these tests render.
  if (process.env.CARD_DUMP) writeFileSync(`${process.env.CARD_DUMP}${style}-${Object.keys(data).length}.png`, png);
  return decode(png);
}

// The branding colour. Held items share it, but end within 70px of their sprite.
const BRANDING = [0xa0, 0xa0, 0xc0];
const paste = SPECIES.map((s) => `${s}\nAbility: Pressure`).join("\n\n");
const pasteWithItems = SPECIES.map((s) => `${s} @ Covert Cloak\nAbility: Pressure`).join("\n\n");
const long = (word: string) => Array.from({ length: 40 }, () => word).join(" ");

describe("team on the card", () => {
  it.each([
    ["a title directly above the first Pokemon", "=== Team ===\nGarchomp @ Life Orb\n- Protect\n\nIncineroar\n- Fake Out"],
    ["a spread and an item split by Unicode separators", "Garchomp @\u2028\u2028Life Orb\nEVs:\u2028\u2028252 Spe\n- Protect\n\nIncineroar\n- Fake Out"],
    ["nicknames that look like set lines", "252 HP (Garchomp) @ Life Orb\n- Protect\n\n- Ace (Incineroar) @\u2028\u2028Choice Band\n- Fake Out"],
    ["bare \\r line endings", "=== Team ===\rGarchomp @ Life Orb\r- Protect\r\rIncineroar\r- Fake Out"],
    ["a set line after a stray blank line", "Garchomp\n\nEVs: 252 Spe\n- Protect\n\nIncineroar\n- Fake Out"],
  ])("lists only the Pokemon with %s", async (_name, team) => {
    for (const privateFields of [[], ["evs", "ivs", "nature", "item"]]) {
      vi.mocked(resolveOgSprite).mockClear();
      await renderTeamGraphic({ paste: team, privateFields }, OG_IMAGE_STYLE, "no-store");
      expect(vi.mocked(resolveOgSprite).mock.calls.map(([species]) => species)).toEqual(["Garchomp", "Incineroar"]);
    }
  });
});

describe("share card PNG", () => {
  it.each([
    ["only a team", { paste }],
    ["a normal header", { paste, tournamentName: "Toronto Regional", creatorName: "Ash", placement: "1st" }],
    ["held items and over-long header text", {
      paste: pasteWithItems, tournamentName: long("Championship"), creatorName: long("Ash"), placement: long("1st"),
      tags: { regulation: long("Reg"), archetype: [long("Rain"), long("Sun")] },
    }],
  ])("with %s is 1200x630 and a square centre crop keeps all six sprites and the branding", async (_, data) => {
    const card = await render(data);
    expect([card.width, card.height]).toEqual([1200, 630]);
    expect(OG_IMAGE_SIZE).toEqual({ width: 1200, height: 630 });

    const cropLeft = (card.width - card.height) / 2;
    const cropRight = card.width - cropLeft - 1;
    const sprites = COLORS.map((color) => find(card, color));
    for (const sprite of sprites) {
      expect(sprite.count).toBeGreaterThan(100 * 100); // whole, not cut by the canvas
      expect(sprite.left).toBeGreaterThanOrEqual(cropLeft);
      expect(sprite.right).toBeLessThanOrEqual(cropRight);
    }

    const branding = find(card, BRANDING);
    expect(branding.count).toBeGreaterThan(0);
    expect(branding.left).toBeGreaterThanOrEqual(cropLeft);
    expect(branding.right).toBeLessThanOrEqual(cropRight);
    expect(branding.bottom).toBeGreaterThan(Math.max(...sprites.map((s) => s.bottom)) + 70);
    expect(branding.bottom).toBeLessThan(card.height - 10);
  }, 30_000);

  it.each([["compact", 800, 600], ["wrapped", 1080, 1920]])("leaves the %s graphic at %ix%i", async (style, width, height) => {
    const card = await render({ paste }, style);
    expect([card.width, card.height]).toEqual([width, height]);
  }, 30_000);
});
