import * as THREE from 'three';
import { hashInt } from '../engine/prng';
import { FrameState } from '../engine/types';

export interface TurboSceneRig {
  root: THREE.Group;
  carGroup: THREE.Group;
  carWheels: THREE.Group[];
  turboGroup: THREE.Group;
  turbineRotor: THREE.Group;
  compressorRotor: THREE.Group;
  shaftGroup: THREE.Group;
  blowOffPiston: THREE.Group;
  blowOffSpring: THREE.Mesh;
  update: (state: FrameState) => void;
  dispose: () => void;
}

interface XrayShellEntry {
  material: THREE.MeshPhysicalMaterial;
  baseColor: THREE.Color;
  baseRoughness: number;
  baseMetalness: number;
  baseOpacity: number;
  rimUniform: { value: THREE.Color };
  xrayUniform: { value: number };
}

function createSoftGlowSpriteTexture(coreHex: string, edgeHex: string): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.28, coreHex);
  g.addColorStop(0.65, edgeHex);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRadialBlurTexture(hexPrimary: string, hexSecondary: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  for (let i = 0; i < 24; i++) {
    const start = (i / 24) * Math.PI * 2;
    const span = (Math.PI * 2) / 36;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.45, start, start + span);
    ctx.arc(cx, cy, size * 0.14, start + span, start, true);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? hexPrimary : hexSecondary;
    ctx.fill();
  }

  const fade = ctx.createRadialGradient(cx, cy, size * 0.12, cx, cy, size * 0.48);
  fade.addColorStop(0, 'rgba(255,255,255,0)');
  fade.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  fade.addColorStop(0.8, 'rgba(255,255,255,0.5)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural increasing-radius spiral volute housing (true variable cross-section scroll).
 */
function createTaperedVoluteGeometry(
  baseScrollRadius: number,
  tubeMinRadius: number,
  tubeMaxRadius: number,
  turns: number,
  direction: 1 | -1,
): THREE.BufferGeometry {
  const pathSegs = 64;
  const radialSegs = 22;

  const centers: THREE.Vector3[] = [];
  const radii: number[] = [];
  for (let i = 0; i <= pathSegs; i++) {
    const t = i / pathSegs;
    const ang = t * Math.PI * 2 * turns * direction + Math.PI * 0.25;
    const scrollR = baseScrollRadius + t * 0.24;
    const cx = Math.cos(ang) * scrollR * 0.09 * direction;
    const cy = Math.sin(ang) * scrollR;
    const cz = Math.cos(ang) * scrollR;
    centers.push(new THREE.Vector3(cx, cy, cz));
    radii.push(THREE.MathUtils.lerp(tubeMinRadius, tubeMaxRadius, Math.pow(t, 0.85)));
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i <= pathSegs; i++) {
    const prev = centers[Math.max(0, i - 1)];
    const next = centers[Math.min(pathSegs, i + 1)];
    tangent.subVectors(next, prev).normalize();
    normal.crossVectors(tangent, xAxis);
    if (normal.lengthSq() < 1e-4) normal.set(0, 1, 0);
    normal.normalize();
    binormal.crossVectors(tangent, normal).normalize();

    const r = radii[i];
    const c = centers[i];
    for (let j = 0; j <= radialSegs; j++) {
      const v = (j / radialSegs) * Math.PI * 2;
      const cosV = Math.cos(v);
      const sinV = Math.sin(v);
      const nx = normal.x * cosV + binormal.x * sinV;
      const ny = normal.y * cosV + binormal.y * sinV;
      const nz = normal.z * cosV + binormal.z * sinV;

      positions.push(c.x + r * nx, c.y + r * ny, c.z + r * nz);
      normals.push(nx, ny, nz);
      uvs.push(i / pathSegs, j / radialSegs);
    }
  }

  const rowStride = radialSegs + 1;
  for (let i = 0; i < pathSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * rowStride + j;
      const b = (i + 1) * rowStride + j;
      const c = (i + 1) * rowStride + (j + 1);
      const d = i * rowStride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * High-detail turbine or compressor rotor:
 * Tapered LatheGeometry cone hub + 11 thin curved airfoil blades.
 */
function createCurvedBladeRotor(params: {
  bladeCount: number;
  radius: number;
  depth: number;
  bladeMat: THREE.Material;
  hubMat: THREE.Material;
  direction: 1 | -1;
}): THREE.Group {
  const g = new THREE.Group();

  // Smooth LatheGeometry tapered nose cone (aligned along X axis)
  const lathePts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, params.depth * 0.68),
    new THREE.Vector2(params.radius * 0.13, params.depth * 0.56),
    new THREE.Vector2(params.radius * 0.26, params.depth * 0.12),
    new THREE.Vector2(params.radius * 0.42, -params.depth * 0.48),
    new THREE.Vector2(params.radius * 0.46, -params.depth * 0.54),
    new THREE.Vector2(0.001, -params.depth * 0.54),
  ];
  const hubGeo = new THREE.LatheGeometry(lathePts, 32);
  const hub = new THREE.Mesh(hubGeo, params.hubMat);
  hub.rotation.z = params.direction === 1 ? Math.PI / 2 : -Math.PI / 2;
  g.add(hub);

  // Curved thin swept airfoil blade shape nested cleanly behind cone tip
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-params.depth * 0.42, params.radius * 0.18);
  bladeShape.quadraticCurveTo(
    -params.depth * 0.12,
    params.radius * 0.64,
    params.depth * 0.24,
    params.radius * 0.88,
  );
  bladeShape.lineTo(params.depth * 0.34, params.radius * 0.85);
  bladeShape.quadraticCurveTo(
    params.depth * 0.04,
    params.radius * 0.5,
    -params.depth * 0.22,
    params.radius * 0.15,
  );
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 12,
  });
  bladeGeo.translate(0, 0, -0.008);

  for (let i = 0; i < params.bladeCount; i++) {
    const angle = (i / params.bladeCount) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.x = angle;
    const blade = new THREE.Mesh(bladeGeo, params.bladeMat);
    blade.rotation.y = 0.42 * params.direction;
    blade.rotation.x = 0.28 * params.direction;
    pivot.add(blade);
    g.add(pivot);
  }

  return g;
}

function createXrayPhysicalMaterial(params: {
  color: string;
  rimColor: string;
  metalness: number;
  roughness: number;
  emissive?: string;
  emissiveIntensity?: number;
  cutawayPlane: THREE.Plane;
}): XrayShellEntry {
  const baseColor = new THREE.Color(params.color);
  const rimUniform = { value: new THREE.Color(params.rimColor) };
  const xrayUniform = { value: 0 };

  const mat = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    metalness: params.metalness,
    roughness: params.roughness,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    emissive: params.emissive ? new THREE.Color(params.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: params.emissiveIntensity ?? 0,
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
    clippingPlanes: [params.cutawayPlane],
    clipShadows: true,
  });

  // Clean subtle Fresnel rim glow (NO diagonal stripes)
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uXrayRimColor = rimUniform;
    shader.uniforms.uXrayAmount = xrayUniform;
    shader.fragmentShader =
      `uniform vec3 uXrayRimColor;\nuniform float uXrayAmount;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6);
      totalEmissiveRadiance += uXrayRimColor * fresnel * (0.28 + uXrayAmount * 0.82);
      `,
    );
  };

  return {
    material: mat,
    baseColor,
    baseRoughness: params.roughness,
    baseMetalness: params.metalness,
    baseOpacity: 1.0,
    rimUniform,
    xrayUniform,
  };
}

function buildHdSportsCar(): {
  group: THREE.Group;
  wheels: THREE.Group[];
  wheelBlurDiscs: THREE.Mesh[];
  hoodFadeMaterials: THREE.Material[];
  allCarMaterials: THREE.Material[];
} {
  const car = new THREE.Group();
  const wheels: THREE.Group[] = [];
  const wheelBlurDiscs: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: '#d62839',
    metalness: 0.42,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: '#f8fafc',
    metalness: 0.1,
    roughness: 0.18,
    clearcoat: 0.9,
  });
  const cabinGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#090d16',
    metalness: 0.2,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    metalness: 0.35,
    roughness: 0.55,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#0b0f17',
    metalness: 0.08,
    roughness: 0.85,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.92,
    roughness: 0.18,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#ff2a40',
    emissive: new THREE.Color('#ef4444'),
    emissiveIntensity: 2.0,
    roughness: 0.1,
  });

  // Sculpted wedge coupe silhouette
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.05, 0.24);
  hullShape.lineTo(1.98, 0.24);
  hullShape.quadraticCurveTo(2.22, 0.34, 2.12, 0.56);
  hullShape.quadraticCurveTo(1.75, 0.78, 0.72, 0.86);
  hullShape.quadraticCurveTo(0.28, 1.24, -0.15, 1.25);
  hullShape.lineTo(-1.05, 1.23);
  hullShape.quadraticCurveTo(-1.55, 1.02, -1.96, 0.86);
  hullShape.lineTo(-2.1, 0.58);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.54,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.07,
    bevelSegments: 5,
    curveSegments: 20,
  });
  hullGeo.center();
  const hullMesh = new THREE.Mesh(hullGeo, bodyMat);
  hullMesh.position.set(0, 0.69, 0);
  car.add(hullMesh);

  // Twin white racing stripes along hood, roof & rear deck
  for (const offsetZ of [-0.15, 0.15]) {
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.024, 0.12), stripeMat);
    hoodStripe.position.set(1.3, 0.84, offsetZ);
    hoodStripe.rotation.z = -0.11;
    car.add(hoodStripe);

    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.024, 0.12), stripeMat);
    roofStripe.position.set(-0.62, 1.245, offsetZ);
    car.add(roofStripe);
  }

  // Gloss black cabin windshield + rear glass + side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.04, 1.34), cabinGlassMat);
  windshield.position.set(0.28, 1.09, 0);
  windshield.rotation.z = -0.5;
  car.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.035, 1.28), cabinGlassMat);
  rearGlass.position.set(-1.32, 1.08, 0);
  rearGlass.rotation.z = 0.42;
  car.add(rearGlass);

  for (const side of [-1, 1]) {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.25, 0.04), cabinGlassMat);
    sideWin.position.set(-0.46, 1.05, side * 0.78);
    car.add(sideWin);

    // Side aero vents
    for (let v = 0; v < 3; v++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.04), carbonMat);
      vent.position.set(0.55 - v * 0.11, 0.56, side * 0.86);
      vent.rotation.z = -0.35;
      car.add(vent);
    }

    // Sculpted side mirror
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.16), bodyMat);
    mirror.position.set(0.28, 0.93, side * 0.91);
    car.add(mirror);

    // Glowing LED Headlights
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.34), headlightMat);
    hl.position.set(2.04, 0.58, side * 0.54);
    hl.rotation.z = -0.2;
    car.add(hl);

    // Glowing LED Taillights
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.38), taillightMat);
    tl.position.set(-2.09, 0.72, side * 0.52);
    car.add(tl);
  }

  // Front carbon splitter & rear aero wing
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 1.68), carbonMat);
  splitter.position.set(2.02, 0.26, 0);
  car.add(splitter);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 1.66), carbonMat);
  wing.position.set(-1.92, 1.12, 0);
  wing.rotation.z = 0.06;
  car.add(wing);
  for (const sz of [-0.56, 0.56]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.05), carbonMat);
    strut.position.set(-1.9, 0.96, sz);
    car.add(strut);
  }

  // 4 Metallic 5-Spoke Wheels + radial spin blur discs
  const wheelCoords: [number, number][] = [
    [1.3, 0.84],
    [1.3, -0.84],
    [-1.26, 0.84],
    [-1.26, -0.84],
  ];
  const tireGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 32);
  const rimDiscGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.3, 24);
  const spokeGeo = new THREE.BoxGeometry(0.055, 0.44, 0.31);
  const wheelBlurTex = createRadialBlurTexture('rgba(203, 213, 225, 0.65)', 'rgba(148, 163, 184, 0.2)');

  for (const [wx, wz] of wheelCoords) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.38, wz);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.x = Math.PI / 2;
    wg.add(tire);
    const rim = new THREE.Mesh(rimDiscGeo, carbonMat);
    rim.rotation.x = Math.PI / 2;
    wg.add(rim);
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.z = (s / 5) * Math.PI;
      wg.add(spoke);
    }

    const blurDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.31, 32),
      new THREE.MeshBasicMaterial({
        map: wheelBlurTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    blurDisc.position.z = wz > 0 ? 0.165 : -0.165;
    wg.add(blurDisc);
    wheelBlurDiscs.push(blurDisc);

    wheels.push(wg);
    car.add(wg);
  }

  // Soft dark contact shadow under chassis (never clipped or cloned)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const sg = sCtx.createRadialGradient(64, 64, 12, 64, 64, 62);
  sg.addColorStop(0, 'rgba(3, 5, 12, 0.88)');
  sg.addColorStop(0.65, 'rgba(3, 5, 12, 0.45)');
  sg.addColorStop(1, 'rgba(3, 5, 12, 0)');
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.1, 2.45),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.02, 0);
  car.add(shadow);

  car.position.set(-0.18, 0.0, 0);
  car.rotation.y = -0.22;
  const hoodFadeMaterials: THREE.Material[] = [bodyMat, stripeMat, cabinGlassMat];
  const allCarMaterials: THREE.Material[] = [
    bodyMat,
    stripeMat,
    cabinGlassMat,
    carbonMat,
    tireMat,
    rimMat,
    headlightMat,
    taillightMat,
  ];
  return { group: car, wheels, wheelBlurDiscs, hoodFadeMaterials, allCarMaterials };
}

function createSoftParticlePoints(
  count: number,
  size: number,
  texture: THREE.CanvasTexture,
  vertexColors: boolean,
  baseColorHex = 0xffffff,
): {
  points: THREE.Points;
  positions: Float32Array;
  colors: Float32Array;
} {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (vertexColors) {
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  const mat = new THREE.PointsMaterial({
    size,
    map: texture,
    color: vertexColors ? 0xffffff : baseColorHex,
    vertexColors,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, positions, colors };
}

export function createTurboSceneRig(): TurboSceneRig {
  const root = new THREE.Group();
  const cutawayPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 2.2);
  const xrayEntries: XrayShellEntry[] = [];

  // 1. Sports Car (Zero motion-blur ghost clones, clean PBR metallic red)
  const {
    group: carGroup,
    wheels: carWheels,
    wheelBlurDiscs,
    hoodFadeMaterials,
    allCarMaterials,
  } = buildHdSportsCar();
  root.add(carGroup);

  // 2. High-Detail PBR Turbocharger Assembly
  const turboGroup = new THREE.Group();
  root.add(turboGroup);

  const hotShell = createXrayPhysicalMaterial({
    color: '#c85a32',
    rimColor: '#fb923c',
    metalness: 0.72,
    roughness: 0.32,
    emissive: '#7c2d12',
    emissiveIntensity: 0.35,
    cutawayPlane,
  });
  xrayEntries.push(hotShell);

  const coldShell = createXrayPhysicalMaterial({
    color: '#cbd5e1',
    rimColor: '#38bdf8',
    metalness: 0.88,
    roughness: 0.2,
    cutawayPlane,
  });
  xrayEntries.push(coldShell);

  const chraShell = createXrayPhysicalMaterial({
    color: '#475569',
    rimColor: '#94a3b8',
    metalness: 0.82,
    roughness: 0.28,
    cutawayPlane,
  });
  xrayEntries.push(chraShell);

  const turbineBladeMat = new THREE.MeshStandardMaterial({
    color: '#f97316',
    metalness: 0.78,
    roughness: 0.24,
    emissive: new THREE.Color('#ea580c'),
    emissiveIntensity: 0.55,
  });
  const compressorBladeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.94,
    roughness: 0.14,
  });
  const chromeShaftMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    metalness: 0.98,
    roughness: 0.08,
  });
  const bronzeBearingMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    metalness: 0.9,
    roughness: 0.18,
  });
  const intercoolerCoreMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    metalness: 0.85,
    roughness: 0.26,
  });
  const blowOffRedMat = new THREE.MeshPhysicalMaterial({
    color: '#dc2626',
    metalness: 0.55,
    roughness: 0.22,
    clearcoat: 0.9,
  });

  // Hot Exhaust Volute (Left side x = -1.15) with true increasing-radius tapered scroll
  const hotVolute = new THREE.Mesh(
    createTaperedVoluteGeometry(0.54, 0.18, 0.38, 1.08, 1),
    hotShell.material,
  );
  hotVolute.position.set(-1.15, 0.12, 0);
  turboGroup.add(hotVolute);

  const exhaustInlet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.29, 0.98, 28),
    hotShell.material,
  );
  exhaustInlet.position.set(-1.62, -0.58, 0);
  exhaustInlet.rotation.z = -0.45;
  turboGroup.add(exhaustInlet);

  // Subtle warm interior light inside hot turbine housing
  const hotCoreLight = new THREE.PointLight(0xff6b2b, 2.2, 2.6);
  hotCoreLight.position.set(-1.15, 0.12, 0.15);
  turboGroup.add(hotCoreLight);

  // 11-Blade Curved Exhaust Turbine Wheel
  const turbineRotor = createCurvedBladeRotor({
    bladeCount: 11,
    radius: 0.55,
    depth: 0.34,
    bladeMat: turbineBladeMat,
    hubMat: turbineBladeMat,
    direction: 1,
  });
  turbineRotor.position.set(-1.12, 0.12, 0);
  turboGroup.add(turbineRotor);

  // Center CHRA Cartridge with machined ribs & longitudinal cutaway
  const chraHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 1.32, 32, 1, false),
    chraShell.material,
  );
  chraHousing.rotation.z = Math.PI / 2;
  chraHousing.position.set(0, 0.12, 0);
  turboGroup.add(chraHousing);

  const oilFeedBoss = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.44, 20),
    bronzeBearingMat,
  );
  oilFeedBoss.position.set(0, 0.68, 0);
  turboGroup.add(oilFeedBoss);

  // Chrome Steel Central Shaft + Twin Bronze Journal Bearings
  const shaftGroup = new THREE.Group();
  shaftGroup.position.set(0, 0.12, 0);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.1, 2.38, 24),
    chromeShaftMat,
  );
  shaft.rotation.z = Math.PI / 2;
  shaftGroup.add(shaft);
  const shaftCollar = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.24, 0.08),
    bronzeBearingMat,
  );
  shaftGroup.add(shaftCollar);
  turboGroup.add(shaftGroup);

  for (const bx of [-0.36, 0.36]) {
    const bearing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.22, 28),
      bronzeBearingMat,
    );
    bearing.rotation.z = Math.PI / 2;
    bearing.position.set(bx, 0.12, 0);
    turboGroup.add(bearing);
  }

  // Cold Brushed-Aluminum Compressor Volute (Right side x = 1.05)
  const coldVolute = new THREE.Mesh(
    createTaperedVoluteGeometry(0.56, 0.18, 0.39, 1.08, -1),
    coldShell.material,
  );
  coldVolute.position.set(1.05, 0.12, 0);
  turboGroup.add(coldVolute);

  const intakeBell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.31, 0.56, 28, 1, true),
    coldShell.material,
  );
  intakeBell.rotation.z = Math.PI / 2;
  intakeBell.position.set(1.68, 0.12, 0);
  turboGroup.add(intakeBell);

  // 11-Blade Curved Cold Compressor Impeller
  const compressorRotor = createCurvedBladeRotor({
    bladeCount: 11,
    radius: 0.57,
    depth: 0.34,
    bladeMat: compressorBladeMat,
    hubMat: chromeShaftMat,
    direction: -1,
  });
  compressorRotor.position.set(1.02, 0.12, 0);
  turboGroup.add(compressorRotor);

  // Translucent HD Radial Motion Blur Discs + Luminous Rings around spinning wheels (high speed only)
  const hotBlurMat = new THREE.MeshBasicMaterial({
    map: createRadialBlurTexture('rgba(251, 146, 60, 0.72)', 'rgba(250, 204, 21, 0.38)'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const hotBlurDisc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 36), hotBlurMat);
  hotBlurDisc.rotation.y = Math.PI / 2;
  hotBlurDisc.position.set(-1.12, 0.12, 0);
  turboGroup.add(hotBlurDisc);

  const coldBlurMat = new THREE.MeshBasicMaterial({
    map: createRadialBlurTexture('rgba(56, 189, 248, 0.72)', 'rgba(224, 242, 254, 0.38)'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const coldBlurDisc = new THREE.Mesh(new THREE.CircleGeometry(0.64, 36), coldBlurMat);
  coldBlurDisc.rotation.y = Math.PI / 2;
  coldBlurDisc.position.set(1.02, 0.12, 0);
  turboGroup.add(coldBlurDisc);

  const speedRingMat = new THREE.MeshBasicMaterial({
    color: '#facc15',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const hotSpeedRing = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.65, 48), speedRingMat);
  hotSpeedRing.rotation.y = Math.PI / 2;
  hotSpeedRing.position.set(-1.12, 0.12, 0);
  turboGroup.add(hotSpeedRing);

  const coldSpeedRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.67, 48), speedRingMat);
  coldSpeedRing.rotation.y = Math.PI / 2;
  coldSpeedRing.position.set(1.02, 0.12, 0);
  turboGroup.add(coldSpeedRing);

  // Charge Pipe from Compressor -> Blow-Off Valve -> Intercooler
  const chargeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.12, 0.72, 0.0),
    new THREE.Vector3(1.42, 0.92, 0.0),
    new THREE.Vector3(1.74, 0.55, 0.0),
    new THREE.Vector3(1.72, -0.95, 0.0),
    new THREE.Vector3(1.38, -1.15, 0.0),
  ]);
  const chargePipe = new THREE.Mesh(
    new THREE.TubeGeometry(chargeCurve, 44, 0.14, 18, false),
    coldShell.material,
  );
  turboGroup.add(chargePipe);

  // Detailed Finned Intercooler Core (bottom y = -1.15)
  const intercoolerGroup = new THREE.Group();
  intercoolerGroup.position.set(0.48, -1.15, 0);
  for (let row = 0; row < 6; row++) {
    const tube = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, 0.38), intercoolerCoreMat);
    tube.position.y = (row - 2.5) * 0.13;
    intercoolerGroup.add(tube);
  }
  for (let fin = -9; fin <= 9; fin++) {
    const finMesh = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.74, 0.35), chromeShaftMat);
    finMesh.position.x = fin * 0.075;
    intercoolerGroup.add(finMesh);
  }
  const tankR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.84, 0.42), coldShell.material);
  tankR.position.x = 0.84;
  intercoolerGroup.add(tankR);
  const tankL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.84, 0.42), coldShell.material);
  tankL.position.x = -0.84;
  intercoolerGroup.add(tankL);
  turboGroup.add(intercoolerGroup);

  // Anodized Red/Aluminum Blow-Off Valve with helical TubeGeometry spring
  const bovBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.14, 0.22, 24),
    chromeShaftMat,
  );
  bovBase.position.set(1.32, 1.05, 0);
  turboGroup.add(bovBase);

  const springPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const a = t * Math.PI * 10;
    springPts.push(new THREE.Vector3(Math.cos(a) * 0.08, t * 0.24, Math.sin(a) * 0.08));
  }
  const blowOffSpring = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springPts), 48, 0.018, 10, false),
    bronzeBearingMat,
  );
  blowOffSpring.position.set(1.32, 1.12, 0);
  turboGroup.add(blowOffSpring);

  const blowOffPiston = new THREE.Group();
  blowOffPiston.position.set(1.32, 1.32, 0);
  const bovCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.2, 0.18, 28),
    blowOffRedMat,
  );
  blowOffPiston.add(bovCap);
  turboGroup.add(blowOffPiston);

  // Soft Glowing Radial HD Particle Trails (THREE.Points)
  const warmGlowTex = createSoftGlowSpriteTexture('rgba(255, 190, 90, 0.95)', 'rgba(234, 88, 12, 0.45)');
  const coolGlowTex = createSoftGlowSpriteTexture('rgba(186, 230, 253, 0.95)', 'rgba(56, 189, 248, 0.45)');
  const oilGlowTex = createSoftGlowSpriteTexture('rgba(254, 240, 138, 0.95)', 'rgba(245, 158, 11, 0.45)');

  const EXHAUST_COUNT = 96;
  const exhaustSys = createSoftParticlePoints(EXHAUST_COUNT, 0.11, warmGlowTex, true);
  turboGroup.add(exhaustSys.points);

  const COLD_COUNT = 96;
  const coldSys = createSoftParticlePoints(COLD_COUNT, 0.1, coolGlowTex, false, 0x7dd3fc);
  turboGroup.add(coldSys.points);

  const OIL_COUNT = 56;
  const oilSys = createSoftParticlePoints(OIL_COUNT, 0.085, oilGlowTex, false, 0xfacc15);
  turboGroup.add(oilSys.points);

  const IC_COUNT = 84;
  const icSys = createSoftParticlePoints(IC_COUNT, 0.1, coolGlowTex, true);
  turboGroup.add(icSys.points);

  const BOV_COUNT = 110;
  const bovSys = createSoftParticlePoints(BOV_COUNT, 0.14, coolGlowTex, false, 0xbae6fd);
  turboGroup.add(bovSys.points);

  const internalTurboMaterials: THREE.Material[] = [
    turbineBladeMat,
    compressorBladeMat,
    chromeShaftMat,
    bronzeBearingMat,
    intercoolerCoreMat,
    blowOffRedMat,
  ];

  const _col = new THREE.Color();

  const update = (state: FrameState) => {
    carGroup.visible = state.carVisible && state.carOpacity > 0.01;
    turboGroup.visible = state.turboVisible && state.turboOpacity > 0.01;

    // Position & scale turbo cleanly inside hood during transitions and 0.86 studio framing
    turboGroup.position.set(state.turboOffset.x, state.turboOffset.y, state.turboOffset.z);
    turboGroup.scale.setScalar(state.turboScale);

    // Smooth hood transparency & car fade-out / fade-in
    if (carGroup.visible) {
      const baseAlpha = state.carOpacity;
      const hoodAlpha = baseAlpha * (1 - state.carHoodTransparent * 0.78);
      for (const m of allCarMaterials) {
        const isHood = hoodFadeMaterials.includes(m);
        const targetOp = isHood ? hoodAlpha : baseAlpha;
        m.transparent = targetOp < 0.99;
        m.opacity = targetOp;
        m.depthWrite = targetOp >= 0.98;
      }
    }

    // Spin car wheels cleanly (NO ghost car clones!)
    const wheelAngle = -state.roadOffset * Math.PI * 8;
    for (let i = 0; i < carWheels.length; i++) {
      carWheels[i].rotation.z = wheelAngle;
      const mat = wheelBlurDiscs[i].material as THREE.MeshBasicMaterial;
      const baseBlur = state.isRealSpeed ? 0.55 : state.motionBlurAmount * 0.4;
      mat.opacity = baseBlur * state.carOpacity;
    }

    // Spin turbine, compressor & central shaft in deterministic lockstep
    turbineRotor.rotation.x = state.machinePhase;
    compressorRotor.rotation.x = state.machinePhase;
    shaftGroup.rotation.x = state.machinePhase;

    // Longitudinal Cutaway plane (slices front z > 0.04 when cutawayAmount = 1)
    cutawayPlane.constant = THREE.MathUtils.lerp(2.2, 0.04, state.cutawayAmount);

    // Update X-Ray shells & internal turbo materials with smooth turboOpacity
    const tOp = state.turboOpacity;
    for (const entry of xrayEntries) {
      entry.xrayUniform.value = state.xrayAmount;
      const opacity = THREE.MathUtils.lerp(1.0, 0.22, state.xrayAmount) * tOp;
      entry.material.transparent = opacity < 0.99;
      entry.material.opacity = opacity;
      entry.material.roughness = THREE.MathUtils.lerp(entry.baseRoughness, 0.1, state.xrayAmount);
      entry.material.depthWrite = state.xrayAmount < 0.15 && tOp >= 0.98;
    }
    for (const m of internalTurboMaterials) {
      m.transparent = tOp < 0.99;
      m.opacity = tOp;
      m.depthWrite = tOp >= 0.98;
    }

    // High-Speed Motion Blur Radial Discs & Luminous Rings (0 at slow-mo, bright at real speed)
    const mb = state.motionBlurAmount * tOp;
    hotBlurMat.opacity = mb * 0.65;
    coldBlurMat.opacity = mb * 0.65;
    speedRingMat.opacity = mb * 0.72;
    hotBlurDisc.rotation.x = -state.machinePhase * 1.4;
    coldBlurDisc.rotation.x = -state.machinePhase * 1.4;

    // Blow-Off Valve lift & spring expansion
    blowOffPiston.position.y = 1.32 + state.blowOffOpen * 0.24;
    blowOffSpring.scale.y = 1 + state.blowOffOpen * 0.7;

    // Exhaust 900°C Particles
    exhaustSys.points.visible = state.showExhaustParticles;
    if (exhaustSys.points.visible) {
      for (let i = 0; i < EXHAUST_COUNT; i++) {
        const seed = hashInt(i, 11);
        const t = (seed + state.machinePhase * 0.08) % 1;
        const idx = i * 3;
        if (t < 0.45) {
          const u = t / 0.45;
          exhaustSys.positions[idx] = -1.75 + u * 0.58 + (hashInt(i, 12) - 0.5) * 0.14;
          exhaustSys.positions[idx + 1] = -0.75 + u * 0.85;
          exhaustSys.positions[idx + 2] = (hashInt(i, 13) - 0.5) * 0.16;
        } else {
          const u = (t - 0.45) / 0.55;
          const ang = u * Math.PI * 2.5 + seed * 6.28;
          const rad = 0.22 + (1 - u) * 0.44;
          exhaustSys.positions[idx] = -1.15 + (u - 0.5) * 0.18;
          exhaustSys.positions[idx + 1] = 0.12 + Math.sin(ang) * rad;
          exhaustSys.positions[idx + 2] = Math.cos(ang) * rad;
        }
        _col.setHex(i % 3 === 0 ? 0xfef08a : i % 3 === 1 ? 0xf97316 : 0xef4444);
        exhaustSys.colors[idx] = _col.r;
        exhaustSys.colors[idx + 1] = _col.g;
        exhaustSys.colors[idx + 2] = _col.b;
      }
      exhaustSys.points.geometry.attributes.position.needsUpdate = true;
      exhaustSys.points.geometry.attributes.color.needsUpdate = true;
    }

    // Cold Air Intake Particles
    coldSys.points.visible = state.showColdAirParticles;
    if (coldSys.points.visible) {
      for (let i = 0; i < COLD_COUNT; i++) {
        const seed = hashInt(i, 21);
        const t = (seed + state.machinePhase * 0.085) % 1;
        const spiralR = (1 - t) * 0.36 + 0.14;
        const ang = t * Math.PI * 3.2 + seed * 6.28;
        const idx = i * 3;
        coldSys.positions[idx] = 1.98 - t * 0.96;
        coldSys.positions[idx + 1] = 0.12 + Math.sin(ang) * spiralR;
        coldSys.positions[idx + 2] = Math.cos(ang) * spiralR;
      }
      coldSys.points.geometry.attributes.position.needsUpdate = true;
    }

    // Golden Pressurized Oil Particles
    oilSys.points.visible = state.showOilParticles;
    if (oilSys.points.visible) {
      for (let i = 0; i < OIL_COUNT; i++) {
        const seed = hashInt(i, 31);
        const t = (seed + state.machinePhase * 0.06) % 1;
        const idx = i * 3;
        if (t < 0.35) {
          const u = t / 0.35;
          oilSys.positions[idx] = (hashInt(i, 32) - 0.5) * 0.1;
          oilSys.positions[idx + 1] = 0.85 - u * 0.68;
          oilSys.positions[idx + 2] = (hashInt(i, 33) - 0.5) * 0.08;
        } else {
          const u = (t - 0.35) / 0.65;
          const ang = u * Math.PI * 4 + seed * 6.28;
          oilSys.positions[idx] = (u - 0.5) * 0.85;
          oilSys.positions[idx + 1] = 0.12 + Math.sin(ang) * 0.19;
          oilSys.positions[idx + 2] = Math.cos(ang) * 0.19;
        }
      }
      oilSys.points.geometry.attributes.position.needsUpdate = true;
    }

    // Intercooler Thermal Transition Particles (Hot Orange -> Dense Cold Cyan)
    icSys.points.visible = state.showIntercoolerParticles;
    if (icSys.points.visible) {
      for (let i = 0; i < IC_COUNT; i++) {
        const seed = hashInt(i, 41);
        const t = (seed + state.machinePhase * 0.075) % 1;
        const row = (i % 6) - 2.5;
        const idx = i * 3;
        icSys.positions[idx] = 1.24 - t * 2.48;
        icSys.positions[idx + 1] = -1.15 + row * 0.12;
        icSys.positions[idx + 2] = (hashInt(i, 42) - 0.5) * 0.22;
        if (t < 0.35) _col.setHex(0xfb923c);
        else if (t < 0.55) _col.setHex(0xfde68a);
        else _col.setHex(0x38bdf8);
        icSys.colors[idx] = _col.r;
        icSys.colors[idx + 1] = _col.g;
        icSys.colors[idx + 2] = _col.b;
      }
      icSys.points.geometry.attributes.position.needsUpdate = true;
      icSys.points.geometry.attributes.color.needsUpdate = true;
    }

    // Dense Cyan Blow-Off Jet Burst (Bar 11.2)
    bovSys.points.visible = state.showBlowOffParticles && state.blowOffOpen > 0.05;
    if (bovSys.points.visible) {
      for (let i = 0; i < BOV_COUNT; i++) {
        const seed = hashInt(i, 51);
        const t = (seed + (state.globalBeat - 41) * 0.95) % 1;
        const spreadX = (hashInt(i, 52) - 0.35) * 1.15;
        const spreadZ = (hashInt(i, 53) - 0.5) * 0.72;
        const idx = i * 3;
        bovSys.positions[idx] = 1.32 + spreadX * t;
        bovSys.positions[idx + 1] = 1.32 + t * 1.3;
        bovSys.positions[idx + 2] = spreadZ * t;
      }
      bovSys.points.geometry.attributes.position.needsUpdate = true;
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material.dispose();
      }
    });
  };

  return {
    root,
    carGroup,
    carWheels,
    turboGroup,
    turbineRotor,
    compressorRotor,
    shaftGroup,
    blowOffPiston,
    blowOffSpring,
    update,
    dispose,
  };
}
