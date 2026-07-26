import * as THREE from 'three';
import { CAMERA, PICKUPS, QUALITY, SPEED, type QualityLevel } from '../config/GameConfig';
import { Player } from '../entities/Player';
import { crateColor } from '../entities/Pickups';
import { Stage } from '../render/Stage';
import { Storage } from '../save/Storage';
import { getSkin, type SkinDef } from '../shop/Skins';
import { Abilities } from '../systems/Abilities';
import { Audio } from '../systems/Audio';
import { checkHits, computeSupport } from '../systems/Collision';
import { Difficulty } from '../systems/Difficulty';
import { Particles } from '../systems/Particles';
import { Score } from '../systems/Score';
import { Flash, Hud, Toasts } from '../ui/Hud';
import { ShopUI } from '../ui/ShopUI';
import { Track } from '../world/Track';
import { Input, type Intent } from './Input';
import { clamp, damp } from './MathUtils';

export type GameState = 'menu' | 'running' | 'paused' | 'dead' | 'shop' | 'settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// Dust is additive, so it is kept deliberately dim — a bright value reads as
// glowing ping-pong balls rather than kicked-up grit.
const DUST_COLOR = new THREE.Color(0x3a3226);
const COIN_COLOR = new THREE.Color(0xffd34d);
const JET_COLOR = new THREE.Color(0x4fc3ff);
const CRASH_COLOR = new THREE.Color(0xff6b4a);

export class Game {
  readonly stage: Stage;
  readonly track = new Track();
  readonly player: Player;
  readonly abilities = new Abilities();
  readonly score = new Score();
  readonly difficulty = new Difficulty();
  readonly particles = new Particles();
  readonly audio = new Audio();
  readonly storage = new Storage();
  readonly hud = new Hud();
  readonly toasts = new Toasts();
  readonly flash = new Flash();
  readonly shop: ShopUI;
  readonly input: Input;

  state: GameState = 'menu';
  private shake = 0;
  private cameraX = 0;
  private cameraY = CAMERA.offset[1];
  private deathTimer = 0;
  private showFps = false;
  private dustTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas, this.storage.data.settings.quality);
    this.player = new Player(getSkin(this.storage.data.equippedSkin));

    this.stage.scene.add(this.track.group);
    this.stage.scene.add(this.player.group);
    this.stage.scene.add(this.particles.points);
    this.particles.setScale(QUALITY[this.storage.data.settings.quality].particleScale);

    this.abilities.upgrades = this.storage.data.upgrades;
    this.audio.setEnabled(this.storage.data.settings.audio);

    this.input = new Input(document.body);
    this.input.onIntent((intent) => this.onIntent(intent));

    this.shop = new ShopUI(this.storage, this.audio, this.toasts, (skin) => this.equipSkin(skin));
    this.shop.onClose = () => {
      this.state = 'menu';
      $('menu').classList.remove('hidden');
    };

    this.wireAbilityEvents();
    this.wireMenus();
    this.track.reset();
    this.player.reset();
    this.player.state = 'idle';
    this.refreshMenu();

    window.addEventListener('resize', () => this.stage.resize());
    window.addEventListener('quality-auto-changed', ((event: CustomEvent<QualityLevel>) => {
      this.storage.data.settings.quality = event.detail;
      this.particles.setScale(QUALITY[event.detail].particleScale);
      this.storage.save();
      this.toasts.show(`Quality lowered to ${event.detail}`);
      $<HTMLSelectElement>('set-quality').value = event.detail;
    }) as EventListener);
  }

  // -- wiring --------------------------------------------------------------

  private wireAbilityEvents() {
    this.abilities.onActivate = (kind) => {
      switch (kind) {
        case 'boost':
          this.audio.play('boost');
          this.shake = Math.max(this.shake, 0.6);
          break;
        case 'hoverboard':
          this.audio.play('powerup');
          this.player.hovering = true;
          break;
        case 'jetpack':
          this.audio.play('powerup');
          this.player.flying = true;
          break;
        default:
          this.audio.play('powerup');
      }
    };

    this.abilities.onExpire = (kind) => {
      if (kind === 'hoverboard') this.player.hovering = false;
      if (kind === 'jetpack') this.player.flying = false;
    };

    this.abilities.onAbsorb = (kind) => {
      this.flash.fire('white', 0.35);
      this.shake = Math.max(this.shake, 0.5);
      if (kind === 'shield') {
        this.audio.play('shieldBreak');
        this.toasts.show('Shield absorbed the hit', '#35d07f');
      } else {
        this.audio.play('boardBreak');
        this.player.hovering = false;
        this.toasts.show('Hoverboard destroyed', '#39d7ff');
      }
      this.score.breakStreak();
      this.particles.burst(
        this.player.group.position.x,
        this.player.worldY + 0.6,
        0,
        26,
        CRASH_COLOR,
        { speed: 6, life: 0.7, size: 8 },
      );
    };
  }

  private wireMenus() {
    $('btn-play').addEventListener('click', () => this.startRun());
    $('btn-again').addEventListener('click', () => this.startRun());
    $('btn-menu').addEventListener('click', () => this.toMenu());
    $('btn-resume').addEventListener('click', () => this.resume());
    $('btn-quit').addEventListener('click', () => {
      this.state = 'dead';
      this.player.kill();
      this.endRun();
    });
    $('btn-shop').addEventListener('click', () => this.openShop());

    $('btn-settings').addEventListener('click', () => {
      this.audio.play('click');
      this.state = 'settings';
      $('menu').classList.add('hidden');
      $('settings').classList.remove('hidden');
    });
    $('btn-settings-close').addEventListener('click', () => {
      this.audio.play('click');
      this.state = 'menu';
      $('settings').classList.add('hidden');
      $('menu').classList.remove('hidden');
    });

    const quality = $<HTMLSelectElement>('set-quality');
    quality.value = this.storage.data.settings.quality;
    quality.addEventListener('change', () => {
      const level = quality.value as QualityLevel;
      this.storage.data.settings.quality = level;
      this.storage.save();
      this.stage.setQuality(level);
      this.particles.setScale(QUALITY[level].particleScale);
    });

    const audioToggle = $<HTMLInputElement>('set-audio');
    audioToggle.checked = this.storage.data.settings.audio;
    audioToggle.addEventListener('change', () => {
      this.storage.data.settings.audio = audioToggle.checked;
      this.storage.save();
      this.audio.setEnabled(audioToggle.checked);
    });

    const fpsToggle = $<HTMLInputElement>('set-fps');
    fpsToggle.addEventListener('change', () => {
      this.showFps = fpsToggle.checked;
      this.hud.setFpsVisible(this.showFps);
    });

    $('btn-wipe').addEventListener('click', () => {
      if (!confirm('Erase all coins, skins and scores?')) return;
      this.storage.reset();
      this.abilities.upgrades = this.storage.data.upgrades;
      this.equipSkin(getSkin(this.storage.data.equippedSkin));
      this.shop.render();
      this.refreshMenu();
      this.toasts.show('Progress erased');
    });
  }

  private equipSkin(skin: SkinDef) {
    this.player.setSkin(skin);
  }

  // -- state transitions ---------------------------------------------------

  private refreshMenu() {
    const data = this.storage.data;
    $('menu-high').textContent = Math.floor(data.highScore).toLocaleString();
    $('menu-coins').textContent = data.coins.toLocaleString();
    $('menu-runs').textContent = String(data.totalRuns);
  }

  startRun() {
    this.audio.unlock();
    this.audio.play('click');
    this.audio.startMusic();

    this.track.reset();
    this.player.reset();
    this.abilities.reset();
    this.abilities.upgrades = this.storage.data.upgrades;
    this.score.reset();
    this.difficulty.reset();
    this.particles.clear();
    this.hud.clearPills();

    this.state = 'running';
    this.deathTimer = 0;
    this.resultsShown = false;
    this.shake = 0;
    $('menu').classList.add('hidden');
    $('gameover').classList.add('hidden');
    $('pause').classList.add('hidden');
    this.hud.show();
    this.input.enabled = true;
  }

  private pause() {
    if (this.state !== 'running') return;
    this.state = 'paused';
    $('pause').classList.remove('hidden');
    this.audio.stopMusic();
  }

  private resume() {
    if (this.state !== 'paused') return;
    this.state = 'running';
    $('pause').classList.add('hidden');
    this.audio.startMusic();
  }

  private toMenu() {
    this.state = 'menu';
    $('gameover').classList.add('hidden');
    $('pause').classList.add('hidden');
    $('menu').classList.remove('hidden');
    this.hud.hide();
    this.player.state = 'idle';
    this.refreshMenu();
  }

  private openShop() {
    this.audio.unlock();
    this.audio.play('click');
    this.state = 'shop';
    $('menu').classList.add('hidden');
    this.shop.open();
    this.shop.render();
  }

  /** Ends the run: banks coins, updates records, shows the summary. */
  private endRun() {
    if (this.resultsShown) return;
    this.resultsShown = true;
    const data = this.storage.data;
    data.coins += this.score.coins;
    data.totalRuns += 1;
    data.totalDistance += this.score.distance;
    const isBest = this.score.score > data.highScore;
    if (isBest) data.highScore = this.score.score;
    this.storage.saveNow();

    this.state = 'dead';
    this.audio.stopMusic();
    $('pause').classList.add('hidden');
    $('result-score').textContent = this.score.displayScore.toLocaleString();
    $('result-coins').textContent = this.score.coins.toLocaleString();
    $('result-distance').textContent = `${Math.floor(this.score.distance)} m`;
    $('result-best').textContent = isBest ? 'New personal best!' : '';
    $('gameover').classList.remove('hidden');
    this.hud.hide();
    this.refreshMenu();
    this.shop.render();
  }

  // -- input ---------------------------------------------------------------

  private onIntent(intent: Intent) {
    if (intent === 'pause') {
      if (this.state === 'running') this.pause();
      else if (this.state === 'paused') this.resume();
      else if (this.state === 'shop') this.shop.close();
      return;
    }

    if (this.state === 'menu' && (intent === 'jump' || intent === 'boost')) {
      this.startRun();
      return;
    }
    if (this.state === 'dead' && intent === 'jump') {
      this.startRun();
      return;
    }
    if (this.state !== 'running') return;

    switch (intent) {
      case 'left':
        this.player.moveLane(-1);
        break;
      case 'right':
        this.player.moveLane(1);
        break;
      case 'jump':
        if (this.player.jump()) this.audio.play('jump');
        break;
      case 'roll':
        if (this.player.roll()) this.audio.play('roll');
        break;
      case 'board':
        if (this.abilities.tryHoverboard(this.storage.data.hoverboards)) {
          this.storage.data.hoverboards -= 1;
          this.storage.save();
        } else if (this.storage.data.hoverboards <= 0) {
          this.audio.play('denied');
          this.toasts.show('No hoverboards — buy one in the shop', '#ff5d4d');
        }
        break;
      case 'boost':
        if (!this.abilities.tryBoost()) {
          this.audio.play('denied');
          this.toasts.show('Boost meter not full', '#ff5d4d');
        }
        break;
    }
  }

  // -- frame ---------------------------------------------------------------

  /** Fixed-step simulation. Called zero or more times per rendered frame. */
  step(dt: number) {
    this.input.pollGamepad();
    if (this.state === 'shop') return;
    if (this.state === 'running') this.simulate(dt);
    else if (this.state === 'dead') this.simulateDeath(dt);
    else this.simulateIdle(dt);
  }

  /** Runs exactly once per rendered frame. */
  render(elapsed: number, frameDt: number) {
    if (this.state === 'shop') this.shop.tick(frameDt);

    this.updateCamera(frameDt, this.currentSpeed, this.state !== 'running');
    this.stage.followShadow(this.player.group.position);
    this.stage.render(elapsed, frameDt);

    if (this.showFps) {
      const stats = this.stage.frameStats;
      this.hud.setFps(stats.avg, stats.p95);
    }
  }

  private currentSpeed = 0;

  private simulateIdle(dt: number) {
    this.currentSpeed = 0;
    this.player.update(dt, 0, 0);
    this.particles.update(dt, 0);
  }

  private simulateDeath(dt: number) {
    this.deathTimer += dt;
    // Bleed the world to a stop rather than cutting instantly.
    const speed = Math.max(0, SPEED.start * (1 - this.deathTimer * 1.6));
    this.currentSpeed = speed;
    this.track.update(dt, speed);
    this.player.update(dt, speed, 0);
    this.particles.update(dt, speed * dt);
  }

  private simulate(dt: number) {
    const speedNorm = this.difficulty.normalised;
    const speed = this.difficulty.baseSpeed * this.abilities.speedMultiplier;
    const metres = speed * dt;
    this.currentSpeed = speed;

    this.difficulty.update(metres);
    this.score.update(metres, this.abilities.scoreMultiplier);
    this.abilities.update(dt);

    this.player.groundY = computeSupport(this.player, this.track);
    this.player.update(dt, speed, speedNorm);
    this.track.update(dt, speed);

    const report = checkHits(this.player, this.track, this.abilities, dt);

    if (report.coinsCollected.length) {
      const count = report.coinsCollected.length;
      this.score.addCoin(count * PICKUPS.coinValue, this.abilities.scoreMultiplier);
      this.abilities.addBoostCharge(count);
      this.audio.play('coin');
      for (const coin of report.coinsCollected) {
        this.particles.burst(coin.x, coin.y, coin.z, 4, COIN_COLOR, {
          speed: 2.4,
          life: 0.35,
          size: 4,
          gravity: -3,
        });
      }
    }

    if (report.crate) {
      const kind = report.crate.kind;
      this.abilities.collectPowerUp(kind);
      this.toasts.show(this.crateLabel(kind), `#${crateColor(kind).toString(16).padStart(6, '0')}`);
      this.particles.burst(
        report.crate.object.position.x,
        report.crate.object.position.y,
        report.crate.z,
        34,
        new THREE.Color(crateColor(kind)),
        { speed: 5.5, life: 0.8, size: 9, gravity: -2 },
      );
      this.flash.fire('white', 0.22);
    }

    for (const smashed of report.smashed) {
      this.particles.burst(smashed.object.position.x, 0.7, smashed.z, 22, CRASH_COLOR, {
        speed: 7,
        life: 0.6,
        size: 8,
      });
      this.shake = Math.max(this.shake, 0.25);
    }

    if (report.launchedBy) this.audio.play('jump');

    if (report.nearMisses) {
      this.score.addNearMiss(this.abilities.scoreMultiplier);
      this.audio.play('nearMiss');
      this.shake = Math.max(this.shake, 0.16);
    }

    if (report.absorbedBy) {
      // Handled by the ability callbacks; nothing else needed here.
    } else if (report.crash) {
      this.crash();
      return;
    }

    this.emitTrailParticles(dt, speed);
    this.particles.update(dt, metres);

    this.audio.setIntensity(speedNorm);
    this.stage.setSpeedEffect(clamp((speedNorm - 0.15) * 0.85 + (this.abilities.isBoosting ? 0.6 : 0), 0, 1));
    this.hud.update(this.score, this.abilities, this.storage.data.hoverboards);
  }

  private crateLabel(kind: string) {
    switch (kind) {
      case 'magnet':
        return 'Coin magnet!';
      case 'jetpack':
        return 'Jetpack!';
      case 'shield':
        return 'Shield up!';
      case 'x2':
        return 'Score x2!';
      default:
        return 'Score x3!';
    }
  }

  private emitTrailParticles(dt: number, speed: number) {
    const x = this.player.group.position.x;
    const y = this.player.worldY;

    if (this.player.flying) {
      for (let i = 0; i < 2; i++) {
        this.particles.stream(x, y + 0.7, 0.1, JET_COLOR, {
          speed: 3,
          life: 0.35,
          size: 9,
          gravity: -1,
        });
      }
      return;
    }

    this.dustTimer -= dt;
    if (this.dustTimer > 0) return;
    this.dustTimer = 0.06;

    if (this.player.state === 'run' || this.player.state === 'roll') {
      this.particles.stream(x, y + 0.05, -0.35, DUST_COLOR, {
        speed: 1.1 + speed * 0.04,
        life: 0.38,
        size: 2.6,
        gravity: -1.5,
      });
    }
    if (this.abilities.isBoosting) {
      this.particles.stream(x, y + 0.9, 0.2, new THREE.Color(0xff8a3c), {
        speed: 3.5,
        life: 0.3,
        size: 10,
        gravity: 0,
      });
    }
  }

  private resultsShown = true;

  private crash() {
    this.audio.play('crash');
    this.player.kill();
    // Switch state immediately so the dead player stops scoring; the results
    // panel follows once the crash animation has played out.
    this.state = 'dead';
    this.deathTimer = 0;
    this.flash.fire('hit', 0.55);
    this.shake = 1.2;
    this.particles.burst(this.player.group.position.x, 1.0, 0, 60, CRASH_COLOR, {
      speed: 9,
      life: 1,
      size: 11,
    });
    this.score.breakStreak();
    window.setTimeout(() => this.endRun(), 1100);
  }

  private updateCamera(dt: number, speed: number, idle: boolean) {
    const player = this.player.group.position;
    const targetX = player.x * 0.62;
    const flying = this.player.flying;
    const offset = flying ? CAMERA.jetpackOffset : CAMERA.offset;
    const targetY = offset[1] + this.player.worldY * (flying ? 0.75 : 0.32);

    this.cameraX = damp(this.cameraX, targetX, CAMERA.followStiffness, dt);
    this.cameraY = damp(this.cameraY, targetY, CAMERA.followStiffness * 0.8, dt);

    this.shake = Math.max(0, this.shake - dt * 2.4);
    const shakeAmount = this.shake * this.shake * 0.35;
    const jitterX = (Math.random() - 0.5) * shakeAmount;
    const jitterY = (Math.random() - 0.5) * shakeAmount;

    const camera = this.stage.camera;
    camera.position.set(this.cameraX + jitterX, this.cameraY + jitterY, -offset[2]);
    camera.lookAt(
      player.x * 0.35,
      1.25 + this.player.worldY * (flying ? 0.8 : 0.35),
      CAMERA.lookAhead,
    );

    // Field of view opens up with speed to sell the acceleration.
    const speedNorm = idle ? 0 : clamp((speed - SPEED.start) / (SPEED.max * 1.6 - SPEED.start), 0, 1);
    const targetFov = CAMERA.fov + (CAMERA.fovAtMaxSpeed - CAMERA.fov) * speedNorm;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = damp(camera.fov, targetFov, 3, dt);
      camera.updateProjectionMatrix();
    }
  }
}
