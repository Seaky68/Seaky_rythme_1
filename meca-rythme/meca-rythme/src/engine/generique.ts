import * as THREE from 'three';
import {M} from './model';

// Moteur générique construit à partir du fichier moteur (en ligne ou en V, n'importe quel nombre de cylindres).
// Axe X : vilebrequin (avant = +X). Chaque cylindre a un axe dans le plan YZ, incliné de beta depuis la verticale.
// Le calage de chaque maneton est déduit de l'angle d'allumage : le piston est au point mort haut quand il allume.

const R = 0.38;
const L = 1.25;
const PR = 0.4;

export type CylGeo = {num: number; banc: string; x: number; allumage: number; couleur?: string};
export type Geometrie = {type: 'V' | 'ligne'; angle_v?: number; inclinaison?: number; echappement?: 'un_cote' | 'par_banc'; cylindres: CylGeo[]};

type CylInt = {num: number; decalage: number; x: number; beta: number; calage: number; banc: string; couleur: string; cote: number};

const rad = THREE.MathUtils.degToRad;

function cyl(r: number, h: number, m: THREE.Material, seg = 32) {
  return new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
}
function boite(x: number, y: number, z: number, m: THREE.Material) {
  return new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m);
}

function texLueur() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export class MoteurGenerique {
  scene = new THREE.Scene();
  monture = new THREE.Group(); // mise à l'échelle et centrage
  racine = new THREE.Group();
  vilo = new THREE.Group();
  volant = new THREE.Group();
  poulieVilo = new THREE.Group();
  pouliesCames: THREE.Group[] = [];
  cames: THREE.Group[] = [];
  bancs: Record<string, THREE.Group> = {};
  pistons: THREE.Group[] = [];
  bielles: THREE.Mesh[] = [];
  soupapes: {m: THREE.Group; c: CylInt; echap: boolean}[] = [];
  flammes: THREE.Sprite[] = [];
  chemins: Record<string, THREE.CatmullRomCurve3> = {};
  bulles: THREE.Sprite[] = [];
  ancres: Record<string, THREE.Vector3> = {};
  cyls: CylInt[] = [];
  lueur = texLueur();
  geo: Geometrie;

  constructor(geo: Geometrie) {
    this.geo = geo;
    const v = geo.type === 'V' ? geo.angle_v ?? 90 : 0;
    this.cyls = geo.cylindres
      .map((c) => {
        const beta = (c.banc === 'g' ? -v / 2 : c.banc === 'd' ? v / 2 : 0) + (geo.inclinaison ?? 0);
        // PMH quand theta + calage = beta, et il doit l'être à l'allumage
        const calage = (((beta - c.allumage) % 360) + 360) % 360;
        return {num: c.num, decalage: c.allumage, x: c.x, beta, calage, banc: c.banc, couleur: c.couleur ?? 'orange', cote: beta < 0 ? -1 : 1};
      })
      .sort((a, b) => a.num - b.num);
    const s = this.scene;
    s.background = new THREE.Color('#0b0c0e');
    s.fog = new THREE.Fog('#0b0c0e', 16, 34);
    s.add(this.monture);
    this.monture.add(this.racine);
    this.construireVilo();
    this.construireCylindres();
    this.construireDistribution();
    this.construireEchappement();
    this.cadrer();
    this.construireSocle();
    this.construireLumieres();
  }

  get xmin() {
    return Math.min(...this.cyls.map((c) => c.x));
  }
  get xmax() {
    return Math.max(...this.cyls.map((c) => c.x));
  }
  // passe d'un point local au banc (axe +Y) vers le repère du moteur
  local(c: {beta: number; x: number}, y: number, z: number, dx = 0) {
    const b = rad(c.beta);
    // rotation autour de X de beta : (y, z) -> (y cos - z sin, y sin + z cos)
    return new THREE.Vector3(c.x + dx, y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b));
  }

  construireVilo() {
    const v = this.vilo;
    const x0 = this.xmin - 0.6;
    const x1 = this.xmax + 0.6;
    const arbre = cyl(0.12, x1 - x0 + 0.6, M.acierSombre);
    arbre.rotation.z = Math.PI / 2;
    arbre.position.x = (x0 + x1) / 2;
    v.add(arbre);
    for (const x of [x0, x1]) {
      const t = cyl(0.2, 0.3, M.acier);
      t.rotation.z = Math.PI / 2;
      t.position.x = x;
      v.add(t);
    }
    // un maneton par position X (les cylindres qui partagent un X partagent le maneton)
    const vus = new Map<string, boolean>();
    for (const c of this.cyls) {
      const cle = `${c.x.toFixed(2)}_${c.calage.toFixed(0)}`;
      if (vus.has(cle)) continue;
      vus.set(cle, true);
      const a = rad(c.calage);
      const m = cyl(0.17, 0.32, M.acier);
      m.rotation.z = Math.PI / 2;
      m.position.set(c.x, R * Math.cos(a), R * Math.sin(a));
      v.add(m);
      for (const dx of [-0.2, 0.2]) {
        const f = boite(0.07, R + 0.38, 0.36, M.acier);
        f.position.set(c.x + dx, (R / 2) * Math.cos(a), (R / 2) * Math.sin(a));
        f.rotation.x = a;
        v.add(f);
        const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 24, 1, false, 0, Math.PI), M.acierSombre);
        cp.rotation.z = Math.PI / 2;
        const g = new THREE.Group();
        g.add(cp);
        g.rotation.x = a + Math.PI / 2;
        g.position.x = c.x + dx * 1.35;
        v.add(g);
      }
    }
    this.racine.add(v);
    // volant moteur
    const vol = this.volant;
    const disque = cyl(1.05, 0.14, M.noir, 64);
    disque.rotation.z = Math.PI / 2;
    vol.add(disque);
    const dents = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.09, 0.07), M.acierSombre, 90);
    const o = new THREE.Object3D();
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      o.position.set(0, Math.sin(a) * 1.08, Math.cos(a) * 1.08);
      o.rotation.set(a, 0, 0);
      o.updateMatrix();
      dents.setMatrixAt(i, o.matrix);
    }
    vol.add(dents);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = cyl(0.06, 0.2, M.acier, 12);
      b.rotation.z = Math.PI / 2;
      b.position.set(0, Math.sin(a) * 0.55, Math.cos(a) * 0.55);
      vol.add(b);
    }
    vol.position.x = x0 - 0.45;
    this.racine.add(vol);
    this.ancres.volant = new THREE.Vector3(x0 - 0.45, 0.9, 0.3);
  }

  construireCylindres() {
    const x0 = this.xmin - 0.6;
    const x1 = this.xmax + 0.6;
    // carter
    const carter = boite(x1 - x0, 1.4, 1.5, M.bloc);
    carter.position.x = (x0 + x1) / 2;
    this.racine.add(carter);
    const parBanc = new Map<string, CylInt[]>();
    for (const c of this.cyls) parBanc.set(c.banc, [...(parBanc.get(c.banc) ?? []), c]);
    for (const [banc, liste] of parBanc) {
      const g = new THREE.Group();
      g.rotation.x = rad(liste[0].beta);
      this.bancs[banc] = g;
      this.racine.add(g);
      const bx0 = Math.min(...liste.map((c) => c.x)) - 0.55;
      const bx1 = Math.max(...liste.map((c) => c.x)) + 0.55;
      const cx = (bx0 + bx1) / 2;
      const lx = bx1 - bx0;
      const bloc = boite(lx, 1.4, 1.2, M.bloc);
      bloc.position.set(cx, 1.42, 0);
      g.add(bloc);
      const cul = boite(lx, 0.55, 1.15, M.culasse);
      cul.position.set(cx, 2.42, 0);
      g.add(cul);
      const cc = boite(lx - 0.15, 0.2, 0.95, M.noir);
      cc.position.set(cx, 2.82, 0);
      g.add(cc);
      for (const z of [0.3, -0.3]) {
        const cam = new THREE.Group();
        const a = cyl(0.07, lx + 0.3, M.acier, 16);
        a.rotation.z = Math.PI / 2;
        a.position.x = cx;
        cam.add(a);
        for (const c of liste) {
          for (const dx of [-0.12, 0.12]) {
            const lobe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 20), M.acier);
            lobe.scale.set(1, 1, 1.45);
            lobe.rotation.z = Math.PI / 2;
            lobe.position.set(c.x + dx, 0, 0.06);
            cam.add(lobe);
          }
        }
        cam.position.set(0, 3.05, z);
        this.cames.push(cam);
        g.add(cam);
      }
      for (const c of liste) {
        const ch = cyl(PR + 0.05, 1.45, M.verre, 40);
        ch.position.set(c.x, 1.42, 0);
        g.add(ch);
        const p = new THREE.Group();
        const corps = cyl(PR, 0.5, M.acier, 40);
        corps.position.y = 0.12;
        p.add(corps);
        for (const k of [0.05, 0.15]) {
          const seg = new THREE.Mesh(new THREE.TorusGeometry(PR + 0.002, 0.012, 6, 40), M.acierSombre);
          seg.rotation.x = Math.PI / 2;
          seg.position.y = 0.12 + k;
          p.add(seg);
        }
        const axe = cyl(0.08, 0.5, M.laiton, 16);
        axe.rotation.z = Math.PI / 2;
        p.add(axe);
        p.position.x = c.x;
        this.pistons[this.cyls.indexOf(c)] = p;
        g.add(p);
        const b = boite(0.14, 0.1, 1, M.acierSombre);
        this.bielles[this.cyls.indexOf(c)] = b;
        this.racine.add(b);
        const bg = new THREE.Group();
        const iso = cyl(0.07, 0.35, M.ceramique, 16);
        bg.add(iso);
        const cap = cyl(0.09, 0.25, M.noir, 16);
        cap.position.y = 0.28;
        bg.add(cap);
        bg.position.set(c.x, 2.98, 0);
        g.add(bg);
        for (const echap of [false, true]) {
          const sg = new THREE.Group();
          const tige = cyl(0.03, 0.75, M.acier, 10);
          sg.add(tige);
          const tete = cyl(0.11, 0.03, M.acier, 20);
          tete.position.y = -0.37;
          sg.add(tete);
          for (let i = 0; i < 4; i++) {
            const r = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 16), M.laiton);
            r.rotation.x = Math.PI / 2;
            r.position.y = 0.08 + i * 0.06;
            sg.add(r);
          }
          sg.position.set(c.x, 2.55, (echap ? 0.22 : -0.22) * c.cote);
          this.soupapes.push({m: sg, c, echap});
          g.add(sg);
        }
        const f = new THREE.Sprite(new THREE.SpriteMaterial({map: this.lueur, color: '#ffb35a', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0}));
        f.position.set(c.x, 2.1, 0);
        f.scale.setScalar(1.3);
        this.flammes[this.cyls.indexOf(c)] = f;
        g.add(f);
        this.ancres[`cylindre_${c.num}`] = this.local(c, 2.7, 0);
      }
      this.ancres[`banc_${banc}`] = this.local({beta: liste[0].beta, x: cx}, 2.9, 0);
    }
    this.ancres.vilebrequin = new THREE.Vector3(this.xmin, 0, 0);
  }

  construireDistribution() {
    const xa = this.xmax + 0.95;
    const bancs = Object.keys(this.bancs);
    const poulies: [number, number, number][] = [[0, 0, 0.36]];
    for (const b of bancs) {
      const c = this.cyls.find((c) => c.banc === b)!;
      const p = this.local(c, 3.05, 0);
      poulies.push([p.y, p.z, 0.5]);
    }
    const nCames = poulies.length - 1;
    // galets tendeurs
    poulies.push([-0.85, 1.0, 0.2], [-0.85, -1.0, 0.2]);
    const pts: THREE.Vector2[] = [];
    for (const [y, z, r] of poulies) {
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        pts.push(new THREE.Vector2(z + Math.cos(a) * (r + 0.03), y + Math.sin(a) * (r + 0.03)));
      }
    }
    const hull = enveloppe(pts);
    const courbe = new THREE.CatmullRomCurve3(hull.map((p) => new THREE.Vector3(0, p.y, p.x)), true, 'catmullrom', 0.05);
    const courroie = new THREE.Mesh(new THREE.TubeGeometry(courbe, 300, 0.035, 6, true), M.caoutchouc);
    courroie.scale.set(3, 1, 1);
    courroie.position.x = xa;
    this.racine.add(courroie);
    poulies.forEach(([y, z, r], i) => {
      const g = new THREE.Group();
      const d = cyl(r, 0.16, M.noir, 48);
      d.rotation.z = Math.PI / 2;
      g.add(d);
      const h = cyl(r * 0.35, 0.22, M.acier, 24);
      h.rotation.z = Math.PI / 2;
      g.add(h);
      const rep = boite(0.18, r * 0.6, 0.06, M.acierSombre);
      rep.position.y = r * 0.55;
      g.add(rep);
      g.position.set(xa, y, z);
      if (i === 0) this.poulieVilo = g;
      else if (i <= nCames) this.pouliesCames.push(g);
      this.racine.add(g);
    });
    const a = cyl(0.12, 0.6, M.acier);
    a.rotation.z = Math.PI / 2;
    a.position.x = xa - 0.3;
    this.racine.add(a);
  }

  construireEchappement() {
    const parBanc = this.geo.echappement === 'par_banc';
    // point le plus bas des sorties
    const ports = this.cyls.map((c) => this.local(c, 2.35, 0.62 * c.cote));
    const yBas = Math.min(-1.3, ...ports.map((p) => p.y - 1.2));
    const groupes = new Map<string, CylInt[]>();
    for (const c of this.cyls) {
      const k = parBanc ? c.banc : 'unique';
      groupes.set(k, [...(groupes.get(k) ?? []), c]);
    }
    for (const [k, liste] of groupes) {
      const cote = parBanc ? Math.sign(liste[0].beta || 1) : 1;
      const zMax = Math.max(...liste.map((c) => cote * ports[this.cyls.indexOf(c)].z));
      const zc = cote * Math.min(2.0, Math.max(1.1, zMax + 0.35));
      const C = new THREE.Vector3(this.xmin - 0.2, yBas, zc);
      this.ancres[parBanc ? `collecteur_${k}` : 'collecteur'] = C.clone();
      for (const c of liste) {
        const i = this.cyls.indexOf(c);
        const p0 = ports[i];
        const dehors = this.local({beta: c.beta, x: 0}, 0, c.cote).sub(this.local({beta: c.beta, x: 0}, 0, 0)).normalize();
        const p1 = p0.clone().addScaledVector(dehors, 0.55);
        const p2 = new THREE.Vector3(c.x, Math.max(yBas + 0.55, Math.min(p1.y - 0.4, yBas + 1.4)), zc * 0.95 + (p1.z - zc * 0.95) * 0.4);
        const p3 = new THREE.Vector3(c.x * 0.5 + C.x * 0.5, yBas + 0.12, zc);
        const courbe = new THREE.CatmullRomCurve3([p0, p1, p2, p3, C], false, 'catmullrom', 0.4);
        this.chemins[c.num] = courbe;
        const mat = c.couleur === 'bleu' ? M.bleu : M.cuivre;
        this.racine.add(new THREE.Mesh(new THREE.TubeGeometry(courbe, 100, 0.12, 14, false), mat));
        for (const u of [0.3, 0.65]) {
          const col = cyl(0.14, 0.08, M.collier, 20);
          col.position.copy(courbe.getPointAt(u));
          col.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), courbe.getTangentAt(u));
          this.racine.add(col);
        }
        const bulle = new THREE.Sprite(new THREE.SpriteMaterial({map: this.lueur, color: c.couleur === 'bleu' ? '#a6f6ff' : '#ffcf8a', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, opacity: 0}));
        bulle.scale.setScalar(0.7);
        this.bulles[i] = bulle;
        this.racine.add(bulle);
        this.ancres[`tuyau_${c.num}`] = courbe.getPointAt(0.5);
      }
      const boule = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 16), M.acierSombre);
      boule.position.copy(C);
      this.racine.add(boule);
      const fin = new THREE.Vector3(C.x - 1.3, C.y - 0.05, C.z);
      const sortie = new THREE.CatmullRomCurve3([C, new THREE.Vector3(C.x - 0.8, C.y, C.z), fin]);
      this.racine.add(new THREE.Mesh(new THREE.TubeGeometry(sortie, 40, 0.19, 18, false), M.acierSombre));
      this.ancres[parBanc ? `sortie_${k}` : 'sortie'] = fin.clone();
    }
  }

  // met le moteur à la même taille et à la même place que le boxer, pour réutiliser les plans de caméra
  cadrer() {
    this.racine.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(this.racine);
    const t = bb.getSize(new THREE.Vector3());
    const ech = Math.min(6.0 / Math.max(t.x, t.z), 5.2 / t.y, 1.8);
    this.monture.scale.setScalar(ech);
    const c = bb.getCenter(new THREE.Vector3());
    this.monture.position.set(-c.x * ech, -2.45 - bb.min.y * ech, -c.z * ech);
    this.monture.updateMatrixWorld(true);
    for (const k of Object.keys(this.ancres)) this.ancres[k] = this.racine.localToWorld(this.ancres[k].clone());
    this.basMoteur = -2.45 + 0.0;
  }
  basMoteur = -2.45;

  construireSocle() {
    const col = cyl(0.22, 3.76 + this.basMoteur + 0.2, M.noir, 24);
    col.position.set(0, (-3.76 + this.basMoteur + 0.2) / 2, -0.3);
    this.scene.add(col);
    const pied = boite(0.9, 0.12, 0.9, M.noir);
    pied.position.set(0, -3.7, -0.3);
    this.scene.add(pied);
    const socle = boite(8.5, 0.22, 7.2, M.socle);
    socle.position.set(0, -3.87, 0);
    socle.receiveShadow = true;
    this.scene.add(socle);
    const sol = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), M.sol);
    sol.rotation.x = -Math.PI / 2;
    sol.position.y = -3.99;
    sol.receiveShadow = true;
    this.scene.add(sol);
    const tache = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({map: this.lueur, color: '#2e3034', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false}));
    tache.rotation.x = -Math.PI / 2;
    tache.position.y = -3.74;
    this.scene.add(tache);
    this.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o !== socle && o !== sol && o !== tache) o.castShadow = true;
    });
  }

  construireLumieres() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight('#c9d4e0', '#1a1410', 0.5));
    const cle = new THREE.DirectionalLight('#ffffff', 2.2);
    cle.position.set(5, 11, 6);
    cle.castShadow = true;
    cle.shadow.mapSize.set(1024, 1024);
    const sc = cle.shadow.camera as THREE.OrthographicCamera;
    sc.left = sc.bottom = -7;
    sc.right = sc.top = 7;
    sc.near = 1;
    sc.far = 30;
    cle.shadow.bias = -0.0005;
    s.add(cle);
    const bord = new THREE.DirectionalLight('#5fd7e6', 1.4);
    bord.position.set(-4, 2, -8);
    s.add(bord);
    const chaud = new THREE.DirectionalLight('#ffb27a', 0.7);
    chaud.position.set(-3, 1, 8);
    s.add(chaud);
  }

  poser(theta: number, cycleFlammes: (c: {decalage: number}) => number, _egaux: boolean) {
    const t = rad(theta);
    this.vilo.rotation.x = t;
    this.volant.rotation.x = t;
    this.poulieVilo.rotation.x = t;
    for (const p of this.pouliesCames) p.rotation.x = t / 2;
    for (const g of this.cames) g.rotation.x = t / 2;
    this.cyls.forEach((c, i) => {
      const phi = t + rad(c.calage) - rad(c.beta);
      const sPin = R * Math.cos(phi) + Math.sqrt(L * L - (R * Math.sin(phi)) ** 2);
      this.pistons[i].position.y = sPin;
      // bielle : du maneton (repère moteur) à l'axe du piston
      const a = t + rad(c.calage);
      const pin = new THREE.Vector3(c.x, R * Math.cos(a), R * Math.sin(a));
      const pis = this.local(c, sPin, 0);
      const d = pis.clone().sub(pin);
      const b = this.bielles[i];
      b.position.copy(pin).addScaledVector(d, 0.5);
      b.scale.z = d.length();
      b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize());
      const f = cycleFlammes(c);
      this.flammes[i].material.opacity = f;
      this.flammes[i].scale.setScalar(0.9 + f * 0.9);
    });
    for (const s of this.soupapes) {
      const cyc = (((theta - s.c.decalage) % 720) + 720) % 720;
      const d = Math.abs(cyc - (s.echap ? 270 : 450));
      const levee = d < 115 ? Math.cos((d / 115) * (Math.PI / 2)) ** 2 : 0;
      s.m.position.y = 2.55 - levee * 0.12;
    }
  }

  bulle(i: number, u: number, force: number) {
    const b = this.bulles[i];
    if (!b) return;
    if (u < 0 || u > 1) {
      b.material.opacity = 0;
      return;
    }
    b.position.copy(this.chemins[this.cyls[i].num].getPointAt(u));
    b.material.opacity = Math.min(1, force * 1.1) * (u < 0.1 ? u / 0.1 : 1);
    b.scale.setScalar(0.45 + force * 0.55);
  }
}

function enveloppe(p: THREE.Vector2[]) {
  const pts = [...p].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const bas: THREE.Vector2[] = [];
  for (const q of pts) {
    while (bas.length >= 2 && cross(bas[bas.length - 2], bas[bas.length - 1], q) <= 0) bas.pop();
    bas.push(q);
  }
  const haut: THREE.Vector2[] = [];
  for (const q of pts.reverse()) {
    while (haut.length >= 2 && cross(haut[haut.length - 2], haut[haut.length - 1], q) <= 0) haut.pop();
    haut.push(q);
  }
  haut.pop();
  bas.pop();
  return bas.concat(haut);
}
