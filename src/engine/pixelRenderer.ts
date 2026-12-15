import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { renderHdBackground } from './backgroundHd';
import { renderHdHud, ProjectedCalloutHd } from './uiHudHd';
import { FrameState, MachineId, ThemeId } from './types';
import { createTurboSceneRig, TurboSceneRig } from '../machines/turbo';
import { createTaladroSceneRig, TaladroSceneRig } from '../machines/taladro';
import { getMachineFrameState } from './timeline';

export const INTERNAL_WIDTH = 270;
export const INTERNAL_HEIGHT = 480;
export const MASTER_WIDTH = 1080;
export const MASTER_HEIGHT = 1920;

export function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class PixelMachineCompositor {
  public readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly envTarget: THREE.WebGLRenderTarget;

  private readonly bgCanvas: HTMLCanvasElement;
  private readonly bgCtx: CanvasRenderingContext2D;
  private readonly hudCanvas: HTMLCanvasElement;
  private readonly hudCtx: CanvasRenderingContext2D;
  public readonly masterCanvas: HTMLCanvasElement;
  private readonly masterCtx: CanvasRenderingContext2D;

  private readonly turboRig: TurboSceneRig;
  private readonly taladroRig: TaladroSceneRig;
  private readonly _projVec = new THREE.Vector3();

  constructor() {
    this.isSoftwareGl = detectSoftwareWebGL();

    // Native 1080x1920 Full HD WebGL canvas (antialias on GPU; safe fast path on software GL)
    const webglCanvas = document.createElement('canvas');
    webglCanvas.width = MASTER_WIDTH;
    webglCanvas.height = MASTER_HEIGHT;

    this.renderer = new THREE.WebGLRenderer({
      canvas: webglCanvas,
      antialias: !this.isSoftwareGl,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(MASTER_WIDTH, MASTER_HEIGHT, false);
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.localClippingEnabled = true;

    this.scene = new THREE.Scene();

    // 100% procedural studio PBR reflections via RoomEnvironment + PMREMGenerator
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // 3-Point Cinematographic Studio Lighting (warm key, cool cyan fill, rear rim lights)
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e1b4b, 0.45);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.35);
    keyLight.position.set(4.5, 6.5, 6.0);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    fillLight.position.set(-5.5, 2.0, 4.5);
    this.scene.add(fillLight);

    const rimWarm = new THREE.DirectionalLight(0xfb923c, 1.65);
    rimWarm.position.set(-3.5, 3.0, -5.5);
    this.scene.add(rimWarm);

    const rimCyan = new THREE.DirectionalLight(0x7dd3fc, 1.45);
    rimCyan.position.set(3.5, -1.5, -5.5);
    this.scene.add(rimCyan);

    this.camera = new THREE.PerspectiveCamera(38, MASTER_WIDTH / MASTER_HEIGHT, 0.1, 100);

    // Mount both high-detail PBR machine rigs
    this.turboRig = createTurboSceneRig();
    this.taladroRig = createTaladroSceneRig();
    this.scene.add(this.turboRig.root);
    this.scene.add(this.taladroRig.root);

    // Pre-warm shaders when hardware GPU is active
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Native 1080x1920 2D Canvases for smooth backdrop + glassmorphic HUD + final composition
    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = MASTER_WIDTH;
    this.bgCanvas.height = MASTER_HEIGHT;
    this.bgCtx = this.bgCanvas.getContext('2d')!;
    this.bgCtx.imageSmoothingEnabled = true;

    this.hudCanvas = document.createElement('canvas');
    this.hudCanvas.width = MASTER_WIDTH;
    this.hudCanvas.height = MASTER_HEIGHT;
    this.hudCtx = this.hudCanvas.getContext('2d')!;
    this.hudCtx.imageSmoothingEnabled = true;

    this.masterCanvas = document.createElement('canvas');
    this.masterCanvas.width = MASTER_WIDTH;
    this.masterCanvas.height = MASTER_HEIGHT;
    this.masterCtx = this.masterCanvas.getContext('2d')!;
    this.masterCtx.imageSmoothingEnabled = true;
    this.masterCtx.imageSmoothingQuality = 'high';
  }

  private projectTo1080x1920(pos: { x: number; y: number; z: number }): { sx: number; sy: number } {
    this._projVec.set(pos.x, pos.y, pos.z).project(this.camera);
    const sx = Math.round((this._projVec.x * 0.5 + 0.5) * MASTER_WIDTH);
    const sy = Math.round((-this._projVec.y * 0.5 + 0.5) * MASTER_HEIGHT);
    return { sx, sy };
  }

  /**
   * Native 1080x1920 Full HD PBR deterministic pipeline:
   * 1. Evaluates deterministic FrameState
   * 2. Renders Three.js PBR scene at native 1080x1920 (ACESFilmic + RoomEnvironment)
   * 3. Draws 1080x1920 smooth backdrop + 1080x1920 WebGL + 1080x1920 glassmorphic vector HUD
   */
  public renderFrame(
    frameIndex: number,
    options: {
      machineId: MachineId;
      themeId: ThemeId;
      bpm?: number;
      userHandle?: string;
    },
  ): FrameState {
    const state = getMachineFrameState(options.machineId, frameIndex, options.bpm);

    // Switch active machine rig
    this.turboRig.root.visible = options.machineId === 'turbo';
    this.taladroRig.root.visible = options.machineId === 'taladro';
    if (options.machineId === 'turbo') {
      this.turboRig.update(state);
    } else {
      this.taladroRig.update(state);
    }

    // Update camera deterministically
    this.camera.fov = state.cameraFov;
    this.camera.position.set(state.cameraPos.x, state.cameraPos.y, state.cameraPos.z);
    this.camera.lookAt(state.cameraLookAt.x, state.cameraLookAt.y, state.cameraLookAt.z);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);

    // 1. Render Native 1080x1920 PBR 3D Scene
    this.renderer.clear(true, true, true);
    this.renderer.render(this.scene, this.camera);

    // 2. Render 1080x1920 Backdrop & Vector HUD
    renderHdBackground(this.bgCtx, options.themeId, state);

    const projectedCallouts: ProjectedCalloutHd[] = state.callouts.map((c) => {
      const p = this.projectTo1080x1920(c.worldPos);
      return {
        id: c.id,
        label: c.label,
        sx: p.sx,
        sy: p.sy,
        anchorOffset: c.anchorOffset,
        accent: c.accent,
        tabColor: c.tabColor,
      };
    });

    renderHdHud(
      this.hudCtx,
      options.themeId,
      state,
      projectedCallouts,
      options.userHandle ?? '',
    );

    // 3. Smooth Composite onto 1080x1920 Master Canvas
    this.masterCtx.clearRect(0, 0, MASTER_WIDTH, MASTER_HEIGHT);
    this.masterCtx.drawImage(this.bgCanvas, 0, 0);
    this.masterCtx.drawImage(this.renderer.domElement, 0, 0);
    this.masterCtx.drawImage(this.hudCanvas, 0, 0);

    return state;
  }

  /**
   * Draws the 1080x1920 master frame onto a visible preview canvas with smooth HD scaling.
   */
  public copyToDisplayCanvas(target: HTMLCanvasElement): void {
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.masterCanvas, 0, 0, target.width, target.height);
  }

  public dispose(): void {
    this.turboRig.dispose();
    this.taladroRig.dispose();
    this.envTarget.dispose();
    this.renderer.dispose();
  }
}
