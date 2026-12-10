import React from 'react';
import {Composition} from 'remotion';
import {Video} from './Video';
import {PlanVideo} from './donnees';

const vide = {fps: 30, largeur: 1080, hauteur: 1920, images: 30, duree: 1, theta: [0, 0], tr_min: [60, 60], decalages: {}, scenes: [], evenements: []} as unknown as PlanVideo;

export const Racine: React.FC = () => (
  <Composition
    id="Moteur"
    component={Video}
    durationInFrames={30}
    fps={30}
    width={1080}
    height={1920}
    defaultProps={{plan: vide}}
    calculateMetadata={({props}) => ({durationInFrames: props.plan.images, fps: props.plan.fps})}
  />
);
