import * as THREE from 'three';
import { FrameState } from '../engine/types';

export interface TaladroSceneRig {
  root: THREE.Group;
  update: (state: FrameState) => void;
  dispose: () => void;
}

export function createTaladroSceneRig(): TaladroSceneRig {
  const root = new THREE.Group();
  const cutawayPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 2.0);

  const yellowShell = new THREE.MeshPhysicalMaterial({
    color: '#eab308',
    metalness: 0.2,
    roughness: 0.24,
    clearcoat: 0.85,
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
    clippingPlanes: [cutawayPlane],
    clipShadows: true,
  });

  const gripMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.15,
    roughness: 0.75,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    metalness: 0.4,
    roughness: 0.3,
  });
  const blueMat = new THREE.MeshStandardMaterial({
    color: '#2563eb',
    metalness: 0.4,
    roughness: 0.3,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.92,
    roughness: 0.18,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    metalness: 0.88,
    roughness: 0.22,
  });

  // Main upper motor barrel
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.48, 1.85, 32),
    yellowShell,
  );
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(0.05, 0.58, 0);
  root.add(barrel);

  // Handle + 18V Battery pack
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, 0.36), gripMat);
  handle.position.set(-0.22, -0.25, 0);
  handle.rotation.z = 0.16;
  root.add(handle);

  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.18), redMat);
  trigger.position.set(0.05, 0.05, 0);
  root.add(trigger);

  const battery = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.58), gripMat);
  battery.position.set(-0.32, -0.96, 0);
  root.add(battery);

  const batteryLabel = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.22, 0.6), yellowShell);
  batteryLabel.position.set(-0.32, -0.96, 0);
  root.add(batteryLabel);

  // Internal Magnetic Rotor (Red N / Blue S)
  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(-0.25, 0.58, 0);
  const magN = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 0.24), redMat);
  magN.position.y = 0.12;
  rotorGroup.add(magN);
  const magS = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 0.24), blueMat);
  magS.position.y = -0.12;
  rotorGroup.add(magS);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.55, 20), steelMat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.45;
  rotorGroup.add(shaft);
  root.add(rotorGroup);

  // Copper Stator Coils
  for (const cy of [-0.36, 0.36]) {
    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.32), copperMat);
    coil.position.set(-0.25, 0.58 + cy, 0);
    root.add(coil);
  }

  // Planetary Gears
  const planetCarrier = new THREE.Group();
  planetCarrier.position.set(0.58, 0.58, 0);
  const planetGears: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 16), steelMat);
    gear.rotation.z = Math.PI / 2;
    gear.position.set(0, Math.cos(ang) * 0.22, Math.sin(ang) * 0.22);
    planetCarrier.add(gear);
    planetGears.push(gear);
  }
  root.add(planetCarrier);

  // Chuck + Bit
  const chuckGroup = new THREE.Group();
  chuckGroup.position.set(1.22, 0.58, 0);
  const chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.56, 24), gripMat);
  chuck.rotation.z = Math.PI / 2;
  chuckGroup.add(chuck);
  const bit = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.65, 16), steelMat);
  bit.rotation.z = Math.PI / 2;
  bit.position.x = 0.52;
  chuckGroup.add(bit);
  root.add(chuckGroup);

  const update = (state: FrameState) => {
    rotorGroup.rotation.x = state.machinePhase;
    planetCarrier.rotation.x = state.machinePhase * 0.25;
    chuckGroup.rotation.x = state.machinePhase * 0.25;
    for (const g of planetGears) g.rotation.x = -state.machinePhase * 0.75;

    cutawayPlane.constant = THREE.MathUtils.lerp(2.0, 0.04, state.cutawayAmount);
    yellowShell.opacity = THREE.MathUtils.lerp(1.0, 0.24, state.xrayAmount);
    yellowShell.depthWrite = state.xrayAmount < 0.15;
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material.dispose();
      }
    });
  };

  return { root, update, dispose };
}
