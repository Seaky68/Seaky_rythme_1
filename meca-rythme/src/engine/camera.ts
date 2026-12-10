import * as THREE from 'three';

export type Plan = {pos: [number, number, number]; cible: [number, number, number]; fov: number; derive: number};

// Positions de caméra nommées (utilisées dans les fichiers moteur)
export const PLANS: Record<string, Plan> = {
  heros_bas: {pos: [7.2, 1.2, 7.6], cible: [0, -1.9, 0], fov: 40, derive: 9},
  heros_haut: {pos: [6.2, 6.5, 7.2], cible: [0, -1.9, 0], fov: 40, derive: -8},
  heros_proche: {pos: [5.2, 2.6, 5.4], cible: [0, -1.5, 0], fov: 42, derive: 7},
  heros_dessus: {pos: [4.6, 8.8, 6.0], cible: [0, -1.6, 0], fov: 40, derive: -10},
  heros_cote: {pos: [2.2, 3.4, 10.2], cible: [0, -1.9, 0], fov: 40, derive: 8},
  dessus_avant: {pos: [6.0, 9.0, 3.2], cible: [0, -1.6, 0], fov: 40, derive: 10},
  orbite_cote: {pos: [9.6, 3.0, 2.0], cible: [0, -1.9, 0], fov: 40, derive: 28},
  dessus: {pos: [1.6, 11.5, 1.4], cible: [0, -1.4, 0], fov: 40, derive: 6},
  sous_collecteurs: {pos: [6.4, -2.2, 4.4], cible: [0, -2.9, 0], fov: 42, derive: 8},
  collecteur_proche: {pos: [3.2, -2.0, 4.6], cible: [-0.2, -2.8, 0.6], fov: 40, derive: -6},
};

export function poseCamera(cam: THREE.PerspectiveCamera, nom: string, u: number, secousse: number, t: number) {
  const p = PLANS[nom] ?? PLANS.heros_bas;
  const cible = new THREE.Vector3(...p.cible);
  cible.y -= 0.9; // le moteur remonte dans l'image (place pour le HUD en bas)
  const pos = new THREE.Vector3(...p.pos).sub(cible);
  const ease = u * u * (3 - 2 * u) * 0.6 + u * 0.4;
  pos.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(p.derive * (ease - 0.5)));
  pos.multiplyScalar((1.03 - 0.06 * ease) * 1.5);
  pos.add(cible);
  if (secousse > 0) {
    pos.x += Math.sin(t * 91) * 0.025 * secousse;
    pos.y += Math.sin(t * 77 + 1) * 0.025 * secousse;
  }
  cam.fov = p.fov;
  cam.position.copy(pos);
  cam.lookAt(cible);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}
