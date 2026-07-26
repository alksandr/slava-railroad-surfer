import type { QualityLevel } from '../config/GameConfig';
import type { AbilityUpgrades } from '../systems/Abilities';

const KEY = 'ss_save_v1';
const VERSION = 1;

export interface SaveData {
  version: number;
  coins: number;
  highScore: number;
  totalRuns: number;
  totalDistance: number;
  ownedSkins: string[];
  equippedSkin: string;
  hoverboards: number;
  upgrades: AbilityUpgrades;
  settings: {
    quality: QualityLevel;
    audio: boolean;
    tutorialSeen: boolean;
  };
}

const defaults = (): SaveData => ({
  version: VERSION,
  coins: 0,
  highScore: 0,
  totalRuns: 0,
  totalDistance: 0,
  ownedSkins: ['runner'],
  equippedSkin: 'runner',
  hoverboards: 1,
  upgrades: { magnet: 0, jetpack: 0, boost: 0 },
  settings: { quality: 'high', audio: true, tutorialSeen: false },
});

/** Older saves are migrated forward rather than discarded. */
function migrate(raw: Partial<SaveData>): SaveData {
  const base = defaults();
  const merged: SaveData = {
    ...base,
    ...raw,
    upgrades: { ...base.upgrades, ...(raw.upgrades ?? {}) },
    settings: { ...base.settings, ...(raw.settings ?? {}) },
    ownedSkins: Array.from(new Set([...base.ownedSkins, ...(raw.ownedSkins ?? [])])),
  };
  merged.version = VERSION;
  return merged;
}

export class Storage {
  data: SaveData;
  private writeTimer: number | null = null;

  constructor() {
    this.data = Storage.load();
  }

  private static load(): SaveData {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      return migrate(JSON.parse(raw) as Partial<SaveData>);
    } catch {
      return defaults();
    }
  }

  /** Debounced so purchases and run-ends do not thrash localStorage. */
  save() {
    if (this.writeTimer !== null) return;
    this.writeTimer = window.setTimeout(() => {
      this.writeTimer = null;
      try {
        localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch {
        /* storage full or blocked — progress is lost, but the run continues */
      }
    }, 250);
  }

  saveNow() {
    if (this.writeTimer !== null) {
      clearTimeout(this.writeTimer);
      this.writeTimer = null;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* ignore */
    }
  }

  reset() {
    this.data = defaults();
    this.saveNow();
  }
}
