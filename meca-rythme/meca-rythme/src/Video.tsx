import React from 'react';
import {AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Scene3D, creerMoteur, projeter} from './engine/Scene3D';
import {COULEURS, couleurCyl, PlanVideo, flamme, sceneA, thetaA, trMinA} from './donnees';

const polices = `
@font-face { font-family: 'Titre'; src: url('${staticFile('fonts/ArchivoBlack.woff2')}') format('woff2'); }
@font-face { font-family: 'Mono'; src: url('${staticFile('fonts/JetBrainsMono.woff2')}') format('woff2'); font-weight: 500; }
@font-face { font-family: 'Mono'; src: url('${staticFile('fonts/JetBrainsMono-Bold.woff2')}') format('woff2'); font-weight: 700; }
`;

let ancres: Record<string, THREE.Vector3> | null = null;
function lesAncres(plan: PlanVideo) {
  if (!ancres) ancres = creerMoteur(plan).ancres;
  return ancres;
}

const Titre: React.FC<{plan: PlanVideo; f: number}> = ({plan, f}) => {
  const t = f / plan.fps;
  const {s} = sceneA(plan, t);
  const depuis = (t - s.debut) * plan.fps;
  const sc = interpolate(depuis, [0, 5], [0.88, 1], {extrapolateRight: 'clamp'});
  const op = interpolate(depuis, [0, 3], [0, 1], {extrapolateRight: 'clamp'});
  return (
    <div style={{position: 'absolute', top: 175, left: 60, right: 60, textAlign: 'center', transform: `scale(${sc})`, opacity: op}}>
      {s.texte.map(([txt, coul], i) => (
        <div key={i} style={{fontFamily: 'Titre', fontSize: txt.length > 28 ? 46 : txt.length > 20 ? 54 : 64, lineHeight: 1.12, color: COULEURS[coul] ?? '#fff', textShadow: '0 4px 0 rgba(0,0,0,0.55), 0 0 24px rgba(0,0,0,0.6)', letterSpacing: 0.5}}>
          {txt}
        </div>
      ))}
    </div>
  );
};

const Hud: React.FC<{plan: PlanVideo; f: number}> = ({plan, f}) => {
  const t = f / plan.fps;
  const {s, i} = sceneA(plan, t);
  const rpm = trMinA(plan, f);
  const th = thetaA(plan, f);
  const changement = i > 0 && Math.abs(Math.log(s.tr_min / plan.scenes[i - 1].tr_min)) > 0.3 && t - s.debut < 0.9;
  const label = changement && s.tr_min < plan.scenes[i - 1].tr_min ? 'RALENTISSEMENT' : changement ? 'ACCÉLÉRATION' : s.hud;
  const exp = (rpm / 60) * (plan.cyls.length / 2);
  const fmt = (n: number) => Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ');
  return (
    <div style={{position: 'absolute', top: 1190, left: 66, fontFamily: 'Mono', color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,0.8)'}}>
      <div style={{fontWeight: 700, fontSize: 38, letterSpacing: 2}}>{label}</div>
      <div style={{fontWeight: 500, fontSize: 27, marginTop: 6, opacity: 0.9, letterSpacing: 1}}>
        {fmt(rpm)} TR/MIN&nbsp;&nbsp;&nbsp;{exp < 10 ? exp.toFixed(1).replace('.', ',') : fmt(exp)} EXPLOSIONS/S
      </div>
      <div style={{display: 'flex', gap: plan.cyls.length > 5 ? 12 : 22, marginTop: 22}}>
        {plan.cyls.map((c) => {
          const n = c.num;
          const allume = flamme(th, c.decalage) > 0.3;
          const coul = couleurCyl(plan, n);
          return (
            <div key={n} style={{width: 46, height: 46, borderRadius: 23, border: `3px solid ${coul}`, background: allume ? coul : 'rgba(0,0,0,0.35)', color: allume ? '#111' : '#ddd', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 700, boxShadow: allume ? `0 0 22px ${coul}` : 'none'}}>
              {n}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const Etiquettes: React.FC<{plan: PlanVideo; f: number}> = ({plan, f}) => {
  const t = f / plan.fps;
  const {s} = sceneA(plan, t);
  const depuis = t - s.debut;
  if (!s.etiquettes.length) return null;
  const A = lesAncres(plan);
  return (
    <AbsoluteFill>
      {s.etiquettes.map(([cle, txt], i) => {
        const a = A[cle];
        if (!a) return null;
        const p = projeter(plan, f, a);
        const x = p.x * 1080;
        const y = p.y * 1920;
        const gauche = p.x > 0.55;
        const bx = x + (gauche ? -230 : 70);
        const by = y + 110;
        const op = interpolate(depuis, [0.3 + i * 0.25, 0.6 + i * 0.25], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
        return (
          <React.Fragment key={cle}>
            <svg width={1080} height={1920} style={{position: 'absolute', inset: 0, opacity: op}}>
              <circle cx={x} cy={y} r={7} fill="#fff" />
              <line x1={x} y1={y} x2={bx + (gauche ? 200 : 10)} y2={by} stroke="#fff" strokeWidth={2.5} />
            </svg>
            <div style={{position: 'absolute', left: bx, top: by, opacity: op, transform: 'translateY(-50%)', fontFamily: 'Mono', fontWeight: 700, fontSize: 25, color: '#fff', background: 'rgba(0,0,0,0.72)', border: '2px solid #fff', padding: '6px 12px', whiteSpace: 'nowrap'}}>
              {txt}
            </div>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

const Diagramme: React.FC<{plan: PlanVideo; f: number}> = ({plan, f}) => {
  const t = f / plan.fps;
  const {s} = sceneA(plan, t);
  if (!s.diagramme) return null;
  const Wd = 620;
  const fen = 2.6;
  const x0 = t - fen * 0.78;
  const X = (tt: number) => 110 + ((tt - x0) / fen) * (Wd - 120);
  const lents = plan.evenements.filter((e) => e.tr_min < 200);
  const ref = lents.some((e) => e.tuyau === 'court') ? lents.filter((e) => e.tuyau === 'court') : lents;
  const court = ref.map((e) => e.entendu - e.allumage);
  const aLHeure = court.length ? court.reduce((a, b) => a + b, 0) / court.length : 0.1;
  const vis = plan.evenements.filter((e) => e.allumage > x0 - 0.5 && e.allumage < t + 0.1);
  const op = interpolate(t - s.debut, [0, 0.3], [0, 1], {extrapolateRight: 'clamp'});
  return (
    <svg width={Wd} height={170} style={{position: 'absolute', left: 60, top: 1400, opacity: op}}>
      <rect x={0} y={0} width={Wd} height={170} fill="rgba(0,0,0,0.6)" stroke="rgba(255,255,255,0.5)" strokeWidth={1.5} />
      <text x={14} y={62} fill="#fff" fontFamily="Mono" fontSize={17} fontWeight={700}>ALLUMAGE</text>
      <text x={14} y={132} fill="#ff6b63" fontFamily="Mono" fontSize={17} fontWeight={700}>ENTENDU</text>
      <text x={Wd - 12} y={22} fill="#bbb" fontFamily="Mono" fontSize={14} textAnchor="end">POINTILLÉS = À L'HEURE</text>
      <defs>
        <clipPath id="zone"><rect x={105} y={0} width={Wd - 110} height={170} /></clipPath>
      </defs>
      <g clipPath="url(#zone)">
        {vis.map((e, k) => {
          const coul = couleurCyl(plan, e.cyl);
          return (
            <g key={k}>
              {e.allumage <= t && <rect x={X(e.allumage) - 4} y={38} width={8} height={34} fill={coul} />}
              {e.allumage <= t && <text x={X(e.allumage) + 9} y={50} fill="#fff" fontFamily="Mono" fontSize={13}>{e.cyl}</text>}
              {e.allumage + aLHeure <= t + 0.6 && <line x1={X(e.allumage + aLHeure)} y1={100} x2={X(e.allumage + aLHeure)} y2={150} stroke="#888" strokeDasharray="3 4" strokeWidth={1.5} />}
              {e.entendu <= t && <rect x={X(e.entendu) - 4} y={150 - 44 * e.force} width={8} height={44 * e.force} fill={coul} />}
            </g>
          );
        })}
        <line x1={X(t)} y1={28} x2={X(t)} y2={160} stroke="#fff" strokeWidth={2} />
      </g>
    </svg>
  );
};

export const Video: React.FC<{plan: PlanVideo}> = ({plan}) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{background: '#0b0c0e'}}>
      <style>{polices}</style>
      <Scene3D plan={plan} />
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,0.65) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 58%, rgba(0,0,0,0.45) 100%)'}} />
      <Etiquettes plan={plan} f={f} />
      <Titre plan={plan} f={f} />
      <Hud plan={plan} f={f} />
      <Diagramme plan={plan} f={f} />
      {plan.audio ? <Audio src={staticFile(plan.audio)} /> : null}
    </AbsoluteFill>
  );
};
