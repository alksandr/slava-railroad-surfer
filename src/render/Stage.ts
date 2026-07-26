import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { CAMERA, COLORS, QUALITY, type QualityLevel } from '../config/GameConfig';
import { skyTexture } from './Textures';

/**
 * Grade pass: vignette + film grain + a touch of chromatic aberration.
 * Applied last, this is most of what separates the render from "raw WebGL".
 */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 0.92 },
    uGrain: { value: 0.016 },
    uAberration: { value: 0.0014 },
    uSpeed: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uAberration;
    uniform float uSpeed;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // Chromatic aberration scales with speed so fast running feels tense.
      float ab = uAberration * (1.0 + uSpeed * 3.0) * dist;
      vec2 dir = normalize(center + 1e-6);
      float r = texture2D(tDiffuse, vUv - dir * ab).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv + dir * ab).b;
      vec3 color = vec3(r, g, b);

      // Radial speed smear towards the edges.
      if (uSpeed > 0.01) {
        vec3 smear = vec3(0.0);
        for (int i = 1; i <= 4; i++) {
          float t = float(i) / 4.0;
          smear += texture2D(tDiffuse, vUv - dir * t * 0.03 * uSpeed * dist).rgb;
        }
        color = mix(color, smear / 4.0, clamp(uSpeed * dist * 1.4, 0.0, 0.55));
      }

      float vig = smoothstep(1.25, 0.2, dist * uVignette);
      color *= mix(0.82, 1.0, vig);

      float grain = (hash(vUv * 900.0 + uTime) - 0.5) * uGrain;
      color += grain;

      gl_FragColor = vec4(color, 1.0);
    }
  `,
};

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;

  private composer: EffectComposer | null = null;
  private gradePass: ShaderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private fxaaPass: ShaderPass | null = null;
  private sky!: THREE.Mesh;
  private quality: QualityLevel = 'high';
  private frameTimes: number[] = [];
  private autoScaleCooldown = 0;

  constructor(canvas: HTMLCanvasElement, quality: QualityLevel) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality === 'low',
      powerPreference: 'high-performance',
      stencil: false,
      // Opt-in only: keeping the drawing buffer lets the asset pipeline read a frame back
      // with canvas.toDataURL(), which otherwise returns black. It costs memory bandwidth
      // every frame, so a normal run never pays for it.
      preserveDrawingBuffer: new URLSearchParams(location.search).has('capture'),
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.32;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 900);
    this.camera.position.set(0, 4, 8);

    this.scene.fog = new THREE.Fog(COLORS.fog, 60, 340);

    // --- lighting -------------------------------------------------------
    const hemi = new THREE.HemisphereLight(0xcbe0f5, 0x6b6459, 1.75);
    this.scene.add(hemi);

    this.sun = new THREE.DirectionalLight(COLORS.sun, 3.1);
    this.sun.position.set(-38, 60, 26);
    this.sun.castShadow = true;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 180;
    const s = 34;
    this.sun.shadow.camera.left = -s;
    this.sun.shadow.camera.right = s;
    this.sun.shadow.camera.top = s;
    this.sun.shadow.camera.bottom = -s;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // A cool rim light from behind separates the player from the track.
    const rim = new THREE.DirectionalLight(0x8fb6ff, 0.7);
    rim.position.set(24, 18, -30);
    this.scene.add(rim);

    this.buildSky();
    this.setQuality(quality);
    this.resize();
  }

  private buildSky() {
    const tex = skyTexture('#5f9ddb', '#c9dcef', '#a8b7c4');
    const geometry = new THREE.SphereGeometry(600, 24, 16);
    const material = new THREE.MeshBasicMaterial({
      map: tex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.sky = new THREE.Mesh(geometry, material);
    this.sky.renderOrder = -1000;
    this.scene.add(this.sky);
    this.buildEnvironment(material);
  }

  /**
   * Image-based lighting derived from the sky itself.
   *
   * A `MeshStandardMaterial` at high metalness reflects the environment and little else, so
   * with no `scene.environment` every metal in the scene resolves to near-black no matter
   * how many direct lights are added — bare rails, chrome, gold and any reference-matched
   * metal prop all read as dark grey. Convolving the existing sky gradient keeps the IBL in
   * the same palette the fog and sun already use, rather than importing a studio interior.
   *
   * Built once from a throwaway scene holding only the sky shell; the PMREM generator is
   * disposed immediately and the resulting cube map is the only thing retained.
   */
  private buildEnvironment(skyMaterial: THREE.Material) {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const source = new THREE.Scene();
    source.add(new THREE.Mesh(new THREE.SphereGeometry(600, 24, 16), skyMaterial));
    const target = pmrem.fromScene(source);
    this.scene.environment = target.texture;
    // Deliberately below 1: the direct sun and hemisphere already carry the key lighting,
    // and a full-strength IBL flattens the stylised contrast the game is graded for.
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();
    source.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
  }

  setQuality(level: QualityLevel) {
    this.quality = level;
    const q = QUALITY[level];

    this.renderer.shadowMap.enabled = q.shadows;
    if (q.shadows) {
      this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.sun.castShadow = q.shadows;

    this.composer?.dispose();
    this.composer = null;
    this.gradePass = null;
    this.bloomPass = null;
    this.fxaaPass = null;

    if (q.post) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      if (q.bloom) {
        this.bloomPass = new UnrealBloomPass(
          new THREE.Vector2(window.innerWidth, window.innerHeight),
          0.42,
          0.7,
          0.86,
        );
        composer.addPass(this.bloomPass);
      }
      this.gradePass = new ShaderPass(GradeShader);
      composer.addPass(this.gradePass);
      this.fxaaPass = new ShaderPass(FXAAShader);
      composer.addPass(this.fxaaPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
    }

    this.resize();
  }

  getQuality() {
    return this.quality;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const q = QUALITY[this.quality];
    const pr = Math.min(window.devicePixelRatio, q.pixelRatioCap);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.composer?.setPixelRatio(pr);
    this.composer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);
    if (this.fxaaPass) {
      const res = this.fxaaPass.material.uniforms['resolution'];
      if (res) res.value.set(1 / (w * pr), 1 / (h * pr));
    }
  }

  /** Keeps the shadow frustum tight around the player for crisp contact shadows. */
  followShadow(target: THREE.Vector3) {
    this.sun.target.position.copy(target);
    this.sun.position.set(target.x - 38, target.y + 60, target.z + 26);
    this.sun.target.updateMatrixWorld();
  }

  setSpeedEffect(normalised: number) {
    if (this.gradePass) this.gradePass.uniforms['uSpeed'].value = normalised;
  }

  render(time: number, dt: number) {
    this.sky.position.copy(this.camera.position);
    if (this.gradePass) this.gradePass.uniforms['uTime'].value = time;

    const start = performance.now();
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
    this.trackFrame(performance.now() - start, dt);
  }

  /** Drops a quality tier if the GPU is clearly struggling for a sustained period. */
  private trackFrame(_gpuMs: number, dt: number) {
    // Ignore obvious stalls (backgrounded tab, tab switch, breakpoint) —
    // otherwise throttled frames would trip the auto-downscaler.
    if (dt > 0.05 || dt <= 0) return;
    this.frameTimes.push(dt * 1000);
    if (this.frameTimes.length > 180) this.frameTimes.shift();
    this.autoScaleCooldown -= dt;
    if (this.autoScaleCooldown > 0 || this.frameTimes.length < 180) return;

    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    if (avg > 23 && this.quality !== 'low') {
      const next: QualityLevel = this.quality === 'high' ? 'medium' : 'low';
      this.setQuality(next);
      this.autoScaleCooldown = 10;
      this.frameTimes.length = 0;
      window.dispatchEvent(new CustomEvent('quality-auto-changed', { detail: next }));
    }
  }

  get frameStats() {
    if (!this.frameTimes.length) return { avg: 0, p95: 0 };
    const sorted = [...this.frameTimes].sort((a, b) => a - b);
    return {
      avg: sorted.reduce((a, b) => a + b, 0) / sorted.length,
      p95: sorted[Math.floor(sorted.length * 0.95)],
    };
  }
}
