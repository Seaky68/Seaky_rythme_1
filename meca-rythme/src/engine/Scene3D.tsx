import React, {useLayoutEffect, useRef} from 'react';
import {continueRender, delayRender, useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {Moteur} from './model';
import {MoteurGenerique} from './generique';
import {poseCamera} from './camera';
import {PlanVideo, flamme, sceneA, thetaA, trMinA} from '../donnees';

const W = 720;
const H = 1280;

type UnMoteur = Moteur | MoteurGenerique;
type Ctx = {r: THREE.WebGLRenderer; m: UnMoteur; cam: THREE.PerspectiveCamera};

export function creerMoteur(plan: PlanVideo): UnMoteur {
  return plan.geometrie ? new MoteurGenerique(plan.geometrie) : new Moteur();
}

function creer(canvas: HTMLCanvasElement, plan: PlanVideo): Ctx {
  const r = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
  r.setPixelRatio(1);
  r.setSize(W, H, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  const m = creerMoteur(plan);
  const pm = new THREE.PMREMGenerator(r);
  m.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  m.scene.environmentIntensity = 0.55;
  const cam = new THREE.PerspectiveCamera(40, W / H, 0.1, 100);
  return {r, m, cam};
}

function poserTout(ctx: Ctx, plan: PlanVideo, f: number) {
  const t = f / plan.fps;
  const {s, u} = sceneA(plan, t);
  const th = thetaA(plan, f);
  const rpm = trMinA(plan, f);
  ctx.m.poser(th, (c: {decalage: number}) => flamme(th, c.decalage), s.tuyaux_egaux);
  // bulles de pression dans les tuyaux (seulement quand c'est assez lent pour les suivre)
  ctx.m.cyls.forEach((c: {num: number}, i: number) => {
    if (rpm > 400) return ctx.m.bulle(i, -1, 0);
    let ev = null;
    for (const e of plan.evenements) {
      if (e.cyl === c.num && e.allumage <= t && t <= e.entendu + 0.02) ev = e;
      if (e.allumage > t) break;
    }
    if (!ev) return ctx.m.bulle(i, -1, 0);
    ctx.m.bulle(i, Math.min(1, (t - ev.allumage) / Math.max(1e-3, ev.entendu - ev.allumage)), ev.force);
  });
  const secousse = rpm > 900 ? 1 : 0;
  poseCamera(ctx.cam, s.plan, u, secousse, t);
}

export const Scene3D: React.FC<{plan: PlanVideo}> = ({plan}) => {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLCanvasElement>(null);
  const ctx = useRef<Ctx | null>(null);

  useLayoutEffect(() => {
    const h = delayRender('rendu 3D');
    // le rendu WebGL se fait hors écran ; l'image visible est une toile 2D (moyenne des sous-images)
    if (!ctx.current) ctx.current = creer(document.createElement('canvas'), plan);
    const c = ctx.current;
    const g = ref.current!.getContext('2d')!;
    const dTheta = Math.abs(thetaA(plan, frame + 0.5) - thetaA(plan, frame));
    const K = Math.max(1, Math.min(8, Math.ceil(dTheta / 30)));
    for (let i = 0; i < K; i++) {
      poserTout(c, plan, frame + (i / K) * 0.5);
      c.r.render(c.m.scene, c.cam);
      g.globalAlpha = 1 / (i + 1);
      g.drawImage(c.r.domElement, 0, 0);
    }
    g.globalAlpha = 1;
    continueRender(h);
  }, [frame, plan]);

  return <canvas ref={ref} width={W} height={H} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />;
};

// Projection d'un point 3D nommé vers l'écran (pour les étiquettes)
const camProj = new THREE.PerspectiveCamera(40, W / H, 0.1, 100);
export function projeter(plan: PlanVideo, f: number, p: THREE.Vector3) {
  const t = f / plan.fps;
  const {s, u} = sceneA(plan, t);
  poseCamera(camProj, s.plan, u, 0, t);
  const v = p.clone().project(camProj);
  return {x: (v.x + 1) / 2, y: (1 - v.y) / 2};
}
