import * as THREE from 'three';
import { SHOP, UPGRADE_PRICES } from '../config/GameConfig';
import { HumanRig } from '../entities/HumanRig';
import { createPose, poseIdle } from '../entities/Poses';
import type { Storage } from '../save/Storage';
import type { Audio } from '../systems/Audio';
import type { UpgradeKey } from '../systems/Abilities';
import { SKINS, getSkin, type SkinDef } from '../shop/Skins';
import type { Toasts } from './Hud';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const GEAR: { key: UpgradeKey; name: string; blurb: string }[] = [
  { key: 'magnet', name: 'Magnet coil', blurb: 'Longer coin magnet duration' },
  { key: 'jetpack', name: 'Fuel tank', blurb: 'Longer jetpack flights' },
  { key: 'boost', name: 'Turbo cell', blurb: 'Longer dash boost' },
];

/**
 * Shop screen. The 3D preview runs its own small renderer on a second canvas
 * so it can spin the selected character while the main scene is paused.
 */
export class ShopUI {
  private root = $('shop');
  private grid = $('skin-grid');
  private gearList = $('gear-list');
  private coinsEl = $('shop-coins');
  private nameEl = $('preview-name');
  private blurbEl = $('preview-blurb');
  private buyBtn = $<HTMLButtonElement>('btn-buy');

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 0.75, 0.1, 40);
  private rig: HumanRig;
  private pose = createPose();
  private selected: SkinDef = SKINS[0];
  private running = false;
  private time = 0;

  constructor(
    private storage: Storage,
    private audio: Audio,
    private toasts: Toasts,
    private onEquip: (skin: SkinDef) => void,
  ) {
    const canvas = $<HTMLCanvasElement>('preview');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera.position.set(0, 1.05, 3.1);
    this.camera.lookAt(0, 0.95, 0);

    this.scene.add(new THREE.HemisphereLight(0xcfe2ff, 0x2b3140, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(2.5, 4, 3);
    this.scene.add(key);
    const rimLight = new THREE.DirectionalLight(0x7fb4ff, 1.5);
    rimLight.position.set(-3, 2, -2.5);
    this.scene.add(rimLight);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 0.08, 40),
      new THREE.MeshStandardMaterial({ color: 0x1a2130, roughness: 0.5, metalness: 0.4 }),
    );
    disc.position.y = -0.04;
    this.scene.add(disc);

    this.selected = getSkin(storage.data.equippedSkin);
    this.rig = new HumanRig(this.selected, { shadows: false });
    this.scene.add(this.rig.root);

    this.buyBtn.addEventListener('click', () => this.onBuyClick());
    $('btn-shop-close').addEventListener('click', () => {
      this.audio.play('click');
      this.close();
    });
  }

  open() {
    this.root.classList.remove('hidden');
    this.running = true;
    this.selected = getSkin(this.storage.data.equippedSkin);
    this.rig.setSkin(this.selected);
    this.render();
    this.resize();
  }

  close() {
    this.root.classList.add('hidden');
    this.running = false;
    this.onClose?.();
  }

  onClose: (() => void) | null = null;

  get isOpen() {
    return this.running;
  }

  private resize() {
    const canvas = this.renderer.domElement;
    const width = canvas.clientWidth || 300;
    const height = canvas.clientHeight || 400;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;

    // Pull the camera back far enough that the whole character fits whatever
    // shape the preview box ends up being.
    const vFov = (this.camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * this.camera.aspect);
    const distance = Math.max(1.15 / Math.tan(vFov / 2), 0.75 / Math.tan(hFov / 2)) * 1.12;
    this.camera.position.set(0, 1.0, distance);
    this.camera.lookAt(0, 0.92, 0);
    this.camera.updateProjectionMatrix();
  }

  /** Called from the main loop while the shop is open. */
  tick(dt: number) {
    if (!this.running) return;
    this.time += dt;
    poseIdle(this.pose, this.time);
    this.rig.applyPose(this.pose);
    this.rig.root.rotation.y += dt * 0.55;
    this.resize();
    this.renderer.render(this.scene, this.camera);
  }

  private owns(skin: SkinDef) {
    return this.storage.data.ownedSkins.includes(skin.id);
  }

  private select(skin: SkinDef) {
    this.selected = skin;
    this.rig.setSkin(skin);
    this.render();
  }

  private onBuyClick() {
    const skin = this.selected;
    const data = this.storage.data;

    if (this.owns(skin)) {
      if (data.equippedSkin !== skin.id) {
        data.equippedSkin = skin.id;
        this.storage.save();
        this.onEquip(skin);
        this.audio.play('click');
        this.toasts.show(`${skin.name} equipped`);
      }
      this.render();
      return;
    }

    if (data.coins < skin.price) {
      this.audio.play('denied');
      this.toasts.show(`Need ${(skin.price - data.coins).toLocaleString()} more coins`, '#ff5d4d');
      return;
    }

    data.coins -= skin.price;
    data.ownedSkins.push(skin.id);
    data.equippedSkin = skin.id;
    this.storage.save();
    this.onEquip(skin);
    this.audio.play('purchase');
    this.toasts.show(`${skin.name} unlocked!`, '#ffc93c');
    this.render();
  }

  private buyBoard() {
    const data = this.storage.data;
    if (data.coins < SHOP.hoverboardPrice) {
      this.audio.play('denied');
      this.toasts.show('Not enough coins', '#ff5d4d');
      return;
    }
    data.coins -= SHOP.hoverboardPrice;
    data.hoverboards += 1;
    this.storage.save();
    this.audio.play('purchase');
    this.render();
  }

  private buyUpgrade(key: UpgradeKey) {
    const data = this.storage.data;
    const level = data.upgrades[key];
    if (level >= UPGRADE_PRICES.length) return;
    const price = UPGRADE_PRICES[level];
    if (data.coins < price) {
      this.audio.play('denied');
      this.toasts.show('Not enough coins', '#ff5d4d');
      return;
    }
    data.coins -= price;
    data.upgrades[key] = level + 1;
    this.storage.save();
    this.audio.play('purchase');
    this.toasts.show(`${GEAR.find((g) => g.key === key)!.name} upgraded`, '#35d07f');
    this.render();
  }

  /** Rebuilds the whole shop DOM — it is small and only redrawn on change. */
  render() {
    const data = this.storage.data;
    this.coinsEl.textContent = data.coins.toLocaleString();

    this.grid.replaceChildren(
      ...SKINS.map((skin) => {
        const owned = this.owns(skin);
        const card = document.createElement('div');
        card.className = 'skin-card';
        if (skin.id === this.selected.id) card.classList.add('selected');
        if (!owned) card.classList.add('locked');

        const swatches = document.createElement('div');
        swatches.className = 'swatches';
        for (const color of [skin.palette.top, skin.palette.bottom, skin.palette.accent]) {
          const chip = document.createElement('i');
          chip.style.background = `#${color.toString(16).padStart(6, '0')}`;
          swatches.appendChild(chip);
        }

        const name = document.createElement('strong');
        name.textContent = skin.name;

        const price = document.createElement('em');
        if (owned) {
          price.textContent = data.equippedSkin === skin.id ? 'Equipped' : 'Owned';
          price.className = 'owned';
        } else {
          price.textContent = `◉ ${skin.price.toLocaleString()}`;
        }

        card.append(swatches, name, price);
        card.addEventListener('click', () => {
          this.audio.play('click');
          this.select(skin);
        });
        return card;
      }),
    );

    this.nameEl.textContent = this.selected.name;
    this.blurbEl.textContent = this.selected.blurb;

    const owned = this.owns(this.selected);
    const equipped = data.equippedSkin === this.selected.id;
    this.buyBtn.textContent = equipped
      ? 'Equipped'
      : owned
        ? 'Equip'
        : `Buy · ◉ ${this.selected.price.toLocaleString()}`;
    this.buyBtn.disabled = equipped || (!owned && data.coins < this.selected.price);

    // --- gear ---
    const rows: HTMLElement[] = [];

    const boardRow = document.createElement('div');
    boardRow.className = 'gear-row';
    const boardInfo = document.createElement('div');
    boardInfo.className = 'info';
    const boardTitle = document.createElement('strong');
    boardTitle.textContent = `Hoverboard × ${data.hoverboards}`;
    const boardBlurb = document.createElement('small');
    boardBlurb.textContent = 'Absorbs one crash. Press H mid-run.';
    boardInfo.append(boardTitle, boardBlurb);
    boardRow.appendChild(boardInfo);
    const boardBtn = document.createElement('button');
    boardBtn.className = 'btn';
    boardBtn.textContent = `◉ ${SHOP.hoverboardPrice}`;
    boardBtn.disabled = data.coins < SHOP.hoverboardPrice;
    boardBtn.addEventListener('click', () => this.buyBoard());
    boardRow.appendChild(boardBtn);
    rows.push(boardRow);

    for (const gear of GEAR) {
      const level = data.upgrades[gear.key];
      const maxed = level >= UPGRADE_PRICES.length;
      const row = document.createElement('div');
      row.className = 'gear-row';

      const info = document.createElement('div');
      info.className = 'info';
      const title = document.createElement('strong');
      title.textContent = gear.name;
      const blurb = document.createElement('small');
      blurb.textContent = gear.blurb;
      const levels = document.createElement('div');
      levels.className = 'levels';
      for (let i = 0; i < UPGRADE_PRICES.length; i++) {
        const dot = document.createElement('i');
        if (i < level) dot.className = 'on';
        levels.appendChild(dot);
      }
      info.append(title, blurb, levels);

      const btn = document.createElement('button');
      btn.className = 'btn';
      btn.textContent = maxed ? 'Maxed' : `◉ ${UPGRADE_PRICES[level].toLocaleString()}`;
      btn.disabled = maxed || data.coins < UPGRADE_PRICES[level];
      btn.addEventListener('click', () => this.buyUpgrade(gear.key));

      row.append(info, btn);
      rows.push(row);
    }

    this.gearList.replaceChildren(...rows);
  }
}
