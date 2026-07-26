export type Accessory =
  | 'hood'
  | 'cap'
  | 'helmet'
  | 'visor'
  | 'backpack'
  | 'scarf'
  | 'jacket'
  | 'headphones'
  | 'antenna';

export type SkinMaterialStyle = 'cloth' | 'metal' | 'neon' | 'ghost';

export interface SkinPalette {
  skin: number;
  hair: number;
  top: number;
  bottom: number;
  shoe: number;
  accent: number;
}

export interface SkinDef {
  id: string;
  name: string;
  price: number;
  blurb: string;
  palette: SkinPalette;
  accessories: Accessory[];
  style: SkinMaterialStyle;
  trail?: { color: number; intensity: number };
}

/**
 * Skins are pure data. `HumanRig` reads the palette and accessory list and
 * rebuilds itself, so all eight characters share one rig and one build path.
 * All skins are cosmetic — nothing here changes gameplay numbers.
 */
export const SKINS: SkinDef[] = [
  {
    id: 'runner',
    name: 'Jake',
    price: 0,
    blurb: 'Standard issue. Fast shoes, faster reflexes.',
    palette: {
      skin: 0xc98d63,
      hair: 0x2b2019,
      top: 0xe4b23c,
      bottom: 0x3f6ea8,
      shoe: 0xe8e8ea,
      accent: 0xd9403a,
    },
    accessories: ['cap'],
    style: 'cloth',
  },
  {
    id: 'hoodie',
    name: 'Nova',
    price: 500,
    blurb: 'Hood up, headphones on, city blurred out.',
    palette: {
      skin: 0x8a5a3b,
      hair: 0x140f0c,
      top: 0x4a4f58,
      bottom: 0x22252b,
      shoe: 0xf05a3c,
      accent: 0xf05a3c,
    },
    accessories: ['hood', 'headphones'],
    style: 'cloth',
  },
  {
    id: 'skater',
    name: 'Rev',
    price: 1200,
    blurb: 'Grew up on grind rails. Trains are just bigger rails.',
    palette: {
      skin: 0xe0b48c,
      hair: 0x7c4b1f,
      top: 0xd6d9de,
      bottom: 0x2f3a4d,
      shoe: 0x1c1c1e,
      accent: 0x28c76f,
    },
    accessories: ['helmet', 'backpack'],
    style: 'cloth',
  },
  {
    id: 'courier',
    name: 'Rin',
    price: 2500,
    blurb: 'Delivers in under ten minutes. Through anything.',
    palette: {
      skin: 0xd8a172,
      hair: 0x101010,
      top: 0xd93a2b,
      bottom: 0x1d1f24,
      shoe: 0x2b2b2e,
      accent: 0xffd23f,
    },
    accessories: ['jacket', 'backpack', 'scarf'],
    style: 'cloth',
  },
  {
    id: 'neon',
    name: 'Volt',
    price: 5000,
    blurb: 'Leaves a light trail on the retinas of everyone watching.',
    palette: {
      skin: 0xf0c8a0,
      hair: 0x22ffe0,
      top: 0x101426,
      bottom: 0x0b0e1a,
      shoe: 0x22ffe0,
      accent: 0x22ffe0,
    },
    accessories: ['visor', 'jacket'],
    style: 'neon',
    trail: { color: 0x22ffe0, intensity: 1 },
  },
  {
    id: 'hazmat',
    name: 'Unit 7',
    price: 8000,
    blurb: 'Sealed suit. Whatever is in that tunnel, it is not a problem.',
    palette: {
      skin: 0xf3d9a4,
      hair: 0x333333,
      top: 0xf2c53d,
      bottom: 0xf2c53d,
      shoe: 0x2a2a2c,
      accent: 0x1f6feb,
    },
    accessories: ['helmet', 'visor', 'backpack'],
    style: 'cloth',
  },
  {
    id: 'chrome',
    name: 'Chrome',
    price: 15000,
    blurb: 'Polished to a mirror. The trains see themselves coming.',
    palette: {
      skin: 0xd7dee8,
      hair: 0xa8b3c2,
      top: 0xc9d4e2,
      bottom: 0xa9b5c6,
      shoe: 0x8d99a8,
      accent: 0xffffff,
    },
    accessories: ['helmet', 'antenna'],
    style: 'metal',
    trail: { color: 0xbfd4ff, intensity: 0.6 },
  },
  {
    id: 'phantom',
    name: 'Phantom',
    price: 30000,
    blurb: 'Not entirely present. Very hard to hit.',
    palette: {
      skin: 0x9fd8ff,
      hair: 0x6fb8ff,
      top: 0x2a4a80,
      bottom: 0x1a2b4d,
      shoe: 0x8fd0ff,
      accent: 0xbfefff,
    },
    accessories: ['hood', 'scarf'],
    style: 'ghost',
    trail: { color: 0x8fd0ff, intensity: 1.2 },
  },
];

export const getSkin = (id: string): SkinDef => SKINS.find((s) => s.id === id) ?? SKINS[0];
