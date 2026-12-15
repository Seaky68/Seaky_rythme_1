export type Evenement = {cyl: number; allumage: number; entendu: number; force: number; tuyau: string; tr_min: number};
export type Scene = {
  debut: number;
  fin: number;
  texte: [string, string][];
  plan: string;
  hud: string;
  tr_min: number;
  etiquettes: [string, string][];
  diagramme: boolean;
  tuyaux_egaux: boolean;
};
export type PlanVideo = {
  fps: number;
  largeur: number;
  hauteur: number;
  images: number;
  duree: number;
  theta: number[];
  tr_min: number[];
  decalages: Record<string, number>;
  scenes: Scene[];
  evenements: Evenement[];
  audio?: string;
  cyls: {num: number; decalage: number; couleur: string}[];
  geometrie?: any;
};

export function sceneA(p: PlanVideo, t: number) {
  let i = p.scenes.findIndex((s) => t >= s.debut && t < s.fin);
  if (i < 0) i = p.scenes.length - 1;
  const s = p.scenes[i];
  return {s, i, u: Math.min(1, Math.max(0, (t - s.debut) / (s.fin - s.debut)))};
}

export function thetaA(p: PlanVideo, f: number) {
  const i = Math.max(0, Math.min(p.theta.length - 2, Math.floor(f)));
  const k = Math.min(1, Math.max(0, f - i));
  return p.theta[i] * (1 - k) + p.theta[i + 1] * k;
}

export function trMinA(p: PlanVideo, f: number) {
  return p.tr_min[Math.max(0, Math.min(p.tr_min.length - 1, Math.round(f)))];
}

export function flamme(theta: number, decalage: number) {
  const cyc = (((theta - decalage) % 720) + 720) % 720;
  return cyc < 160 ? Math.exp(-cyc / 50) : 0;
}

export const COULEURS: Record<string, string> = {
  blanc: '#ffffff',
  rouge: '#ff6b63',
  orange: '#f2a35e',
  bleu: '#5fd6e2',
};
export function couleurCyl(p: PlanVideo, num: number) {
  const c = p.cyls?.find((c) => c.num === num);
  return COULEURS[c?.couleur ?? 'orange'] ?? '#f2a35e';
}
