import * as THREE from 'three';

// Moteur boxer 4 cylindres construit par le code.
// Axe X : vilebrequin (avant = +X, courroie ; arrière = -X, volant moteur).
// Banc droit (+Z) : cylindres 1 et 3, tuyaux courts. Banc gauche (-Z) : cylindres 2 et 4, tuyaux longs.

export const ORANGE = new THREE.Color('#e8964a');
export const BLEU = new THREE.Color('#4fd0dc');

const R = 0.38; // rayon de manivelle
const L = 1.25; // bielle
const PISTON_R = 0.4;

export type Cyl = {
  num: number;
  x: number;
  cote: 1 | -1; // +1 = banc droit (+Z)
  calage: number; // angle de l'axe du maneton (deg)
  decalage: number; // position d'allumage dans le cycle (deg)
  tuyau: 'court' | 'long';
};

export const CYLS: Cyl[] = [
  {num: 1, x: 1.15, cote: 1, calage: 0, decalage: 0, tuyau: 'court'},
  {num: 2, x: 0.75, cote: -1, calage: 180, decalage: 360, tuyau: 'long'},
  {num: 3, x: -0.75, cote: 1, calage: 180, decalage: 180, tuyau: 'court'},
  {num: 4, x: -1.15, cote: -1, calage: 0, decalage: 540, tuyau: 'long'},
];

function mat(o: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial(o);
}

export const M = {
  acier: mat({color: '#d3d8dd', metalness: 0.95, roughness: 0.25}),
  acierSombre: mat({color: '#8d939a', metalness: 0.9, roughness: 0.35}),
  noir: mat({color: '#1b1c1f', metalness: 0.5, roughness: 0.5}),
  caoutchouc: mat({color: '#111214', metalness: 0.1, roughness: 0.8}),
  culasse: mat({color: '#a9adb3', metalness: 0.75, roughness: 0.4}),
  bloc: mat({color: '#c04a57', metalness: 0.2, roughness: 0.4, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide}),
  verre: mat({color: '#f0d6d8', metalness: 0.1, roughness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide}),
  laiton: mat({color: '#c9a25a', metalness: 0.9, roughness: 0.3}),
  ceramique: mat({color: '#ecebe6', metalness: 0, roughness: 0.4}),
  cuivre: mat({color: '#d58a52', metalness: 0.85, roughness: 0.3}),
  bleu: mat({color: '#5fc6cf', metalness: 0.35, roughness: 0.3}),
  collier: mat({color: '#3a2e26', metalness: 0.6, roughness: 0.5}),
  socle: mat({color: '#2a2c30', metalness: 0.4, roughness: 0.35}),
  sol: mat({color: '#3c3e42', metalness: 0.2, roughness: 0.55}),
};

function cylindre(r: number, h: number, m: THREE.Material, seg = 32) {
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
  const t = new THREE.CanvasTexture(c);
  return t;
}

export class Moteur {
  cyls = CYLS;
  scene = new THREE.Scene();
  racine = new THREE.Group();
  vilo = new THREE.Group();
  volant = new THREE.Group();
  pouliesCames: THREE.Group[] = [];
  poulieVilo = new THREE.Group();
  cames: THREE.Group[] = [];
  pistons: THREE.Group[] = [];
  bielles: THREE.Mesh[] = [];
  soupapes: {m: THREE.Group; cyl: Cyl; echap: boolean}[] = [];
  flammes: THREE.Sprite[] = [];
  chemins: Record<string, THREE.CatmullRomCurve3> = {};
  bulles: THREE.Sprite[] = [];
  tuyauxLongs: THREE.Mesh[] = [];
  ancres: Record<string, THREE.Vector3> = {};
  lueur = texLueur();

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color('#0b0c0e');
    s.fog = new THREE.Fog('#0b0c0e', 16, 34);
    s.add(this.racine);
    this.construireVilo();
    this.construireCylindres();
    this.construireDistribution();
    this.construireEchappement();
    this.construireSocle();
    this.construireLumieres();
  }

  construireVilo() {
    const v = this.vilo;
    // tourillons
    for (const x of [-1.75, -0.95, 0, 0.95, 1.75]) {
      const t = cylindre(0.2, 0.3, M.acier);
      t.rotation.z = Math.PI / 2;
      t.position.x = x;
      v.add(t);
    }
    const arbre = cylindre(0.12, 4.4, M.acierSombre);
    arbre.rotation.z = Math.PI / 2;
    v.add(arbre);
    for (const c of CYLS) {
      const a = THREE.MathUtils.degToRad(c.calage);
      const dir = new THREE.Vector3(0, Math.sin(a), Math.cos(a));
      // maneton
      const m = cylindre(0.17, 0.3, M.acier);
      m.rotation.z = Math.PI / 2;
      m.position.set(c.x, dir.y * R, dir.z * R);
      v.add(m);
      // bras (flasques) de chaque côté
      for (const dx of [-0.19, 0.19]) {
        const f = boite(0.07, 0.36, R + 0.38, M.acier);
        f.position.set(c.x + dx, dir.y * R * 0.5, dir.z * R * 0.5);
        f.rotation.x = -a;
        v.add(f);
        // contrepoids
        const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 24, 1, false, 0, Math.PI), M.acierSombre);
        cp.rotation.z = Math.PI / 2;
        cp.rotation.x = -a + Math.PI / 2;
        cp.position.set(c.x + dx * 1.35, 0, 0);
        v.add(cp);
      }
    }
    this.racine.add(v);

    // volant moteur à l'arrière, avec couronne dentée
    const vol = this.volant;
    const disque = cylindre(1.05, 0.14, M.noir, 64);
    disque.rotation.z = Math.PI / 2;
    vol.add(disque);
    const moyeu = cylindre(0.32, 0.3, M.acier);
    moyeu.rotation.z = Math.PI / 2;
    vol.add(moyeu);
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
      const b = cylindre(0.06, 0.2, M.acier, 12);
      b.rotation.z = Math.PI / 2;
      b.position.set(0, Math.sin(a) * 0.55, Math.cos(a) * 0.55);
      vol.add(b);
    }
    vol.position.x = -2.15;
    this.racine.add(vol);
  }

  construireCylindres() {
    // carter (bloc rouge translucide)
    const carter = boite(3.9, 1.3, 1.5, M.bloc);
    this.racine.add(carter);
    for (const cote of [1, -1] as const) {
      const bloc = boite(3.1, 1.25, 1.35, M.bloc);
      bloc.position.set(0, 0, cote * 1.45);
      this.racine.add(bloc);
      // culasse
      const cul = boite(3.0, 1.15, 0.55, M.culasse);
      cul.position.set(0, 0, cote * 2.42);
      this.racine.add(cul);
      // couvre-culasse sombre
      const cc = boite(2.8, 0.95, 0.2, M.noir);
      cc.position.set(0, 0, cote * 2.82);
      this.racine.add(cc);
      // arbres à cames (admission en haut, échappement en bas), visibles hors culasse
      for (const y of [0.3, -0.3]) {
        const g = new THREE.Group();
        const a = cylindre(0.07, 3.4, M.acier, 16);
        a.rotation.z = Math.PI / 2;
        g.add(a);
        for (const c of CYLS.filter((c) => c.cote === cote)) {
          for (const dx of [-0.12, 0.12]) {
            const lobe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 20), M.acier);
            lobe.scale.set(1, 1, 1.45);
            lobe.rotation.z = Math.PI / 2;
            lobe.position.set(c.x + dx, 0, 0);
            const pivot = new THREE.Group();
            pivot.add(lobe);
            lobe.position.z = 0.06;
            g.add(pivot);
            // l'ouverture se lit sur l'angle : le lobe est calé selon la soupape
            pivot.userData = {cyl: c, echap: y < 0};
          }
        }
        g.position.set(0, y, cote * 3.05);
        g.userData = {cote, echap: y < 0};
        this.cames.push(g);
        this.racine.add(g);
      }
    }
    for (const c of CYLS) {
      // chemise transparente
      const ch = cylindre(PISTON_R + 0.05, 1.45, M.verre, 40);
      ch.rotation.x = Math.PI / 2;
      ch.position.set(c.x, 0, c.cote * 1.42);
      this.racine.add(ch);
      // piston
      const p = new THREE.Group();
      const corps = cylindre(PISTON_R, 0.5, M.acier, 40);
      corps.rotation.x = Math.PI / 2;
      corps.position.z = 0.12 * c.cote;
      p.add(corps);
      for (const k of [0.05, 0.15]) {
        const seg = new THREE.Mesh(new THREE.TorusGeometry(PISTON_R + 0.002, 0.012, 6, 40), M.acierSombre);
        seg.position.z = (0.12 + k) * c.cote;
        p.add(seg);
      }
      const axe = cylindre(0.08, 0.5, M.laiton, 16);
      axe.rotation.z = Math.PI / 2;
      p.add(axe);
      this.pistons.push(p);
      this.racine.add(p);
      // bielle
      const b = boite(0.14, 0.1, 1, M.acierSombre);
      this.bielles.push(b);
      this.racine.add(b);
      // bougie
      const bg = new THREE.Group();
      const iso = cylindre(0.07, 0.35, M.ceramique, 16);
      iso.rotation.x = Math.PI / 2;
      bg.add(iso);
      const capuchon = cylindre(0.09, 0.25, M.noir, 16);
      capuchon.rotation.x = Math.PI / 2;
      capuchon.position.z = 0.28 * c.cote;
      bg.add(capuchon);
      bg.position.set(c.x, 0, c.cote * 2.98);
      this.racine.add(bg);
      // soupapes
      for (const echap of [false, true]) {
        const sg = new THREE.Group();
        const tige = cylindre(0.03, 0.75, M.acier, 10);
        tige.rotation.x = Math.PI / 2;
        sg.add(tige);
        const tete = cylindre(0.11, 0.03, M.acier, 20);
        tete.rotation.x = Math.PI / 2;
        tete.position.z = -0.37 * c.cote;
        sg.add(tete);
        const ressort = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 16), M.laiton);
        for (let i = 0; i < 4; i++) {
          const r = ressort.clone();
          r.position.z = (0.08 + i * 0.06) * c.cote;
          sg.add(r);
        }
        sg.position.set(c.x, echap ? -0.22 : 0.22, c.cote * 2.55);
        this.soupapes.push({m: sg, cyl: c, echap});
        this.racine.add(sg);
      }
      // flamme de combustion
      const f = new THREE.Sprite(new THREE.SpriteMaterial({map: this.lueur, color: '#ffb35a', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0}));
      f.position.set(c.x, 0, c.cote * 2.1);
      f.scale.setScalar(1.3);
      this.flammes.push(f);
      this.racine.add(f);
    }
  }

  construireDistribution() {
    // courroie de distribution à l'avant
    const xa = 2.05;
    const poulies: [number, number, number][] = [
      [0, 0, 0.36],
      [0.0, 3.05, 0.5],
      [0.0, -3.05, 0.5],
      [-0.85, 1.35, 0.2],
      [-0.85, -1.35, 0.2],
    ];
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
      const d = cylindre(r, 0.16, M.noir, 48);
      d.rotation.z = Math.PI / 2;
      g.add(d);
      const h = cylindre(r * 0.35, 0.22, M.acier, 24);
      h.rotation.z = Math.PI / 2;
      g.add(h);
      // repère pour voir la rotation
      const rep = boite(0.18, r * 0.6, 0.06, M.acierSombre);
      rep.position.y = r * 0.55;
      g.add(rep);
      g.position.set(xa, y, z);
      if (i === 0) this.poulieVilo = g;
      else if (i <= 2) this.pouliesCames.push(g);
      else g.userData.galet = r;
      this.racine.add(g);
    });
    // arbre reliant poulie et vilebrequin
    const a = cylindre(0.12, 0.4, M.acier);
    a.rotation.z = Math.PI / 2;
    a.position.x = 1.9;
    this.racine.add(a);
  }

  construireEchappement() {
    const C = new THREE.Vector3(-0.55, -1.95, 0.95);
    this.ancres.collecteur = C.clone();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const chemins: Record<number, THREE.Vector3[]> = {
      1: [V(1.15, -0.55, 2.3), V(1.15, -1.2, 2.25), V(0.7, -1.75, 1.7), V(0.0, -1.92, 1.15), C],
      3: [V(-0.75, -0.55, 2.3), V(-0.75, -1.25, 2.15), V(-0.7, -1.75, 1.55), C],
      2: [V(0.75, -0.55, -2.3), V(0.75, -1.3, -2.3), V(1.35, -1.9, -1.7), V(2.05, -2.15, -0.5), V(1.9, -2.15, 0.6), V(0.8, -2.05, 1.0), C],
      4: [V(-1.15, -0.55, -2.3), V(-1.15, -1.3, -2.25), V(-0.3, -1.95, -1.9), V(1.6, -2.35, -0.75), V(1.65, -2.35, 0.45), V(0.6, -2.18, 0.82), C],
    };
    for (const c of CYLS) {
      const courbe = new THREE.CatmullRomCurve3(chemins[c.num], false, 'catmullrom', 0.4);
      this.chemins[c.num] = courbe;
      const m = c.tuyau === 'court' ? M.cuivre : M.bleu;
      const t = new THREE.Mesh(new THREE.TubeGeometry(courbe, 120, 0.13, 16, false), m);
      if (c.tuyau === 'long') this.tuyauxLongs.push(t);
      this.racine.add(t);
      // colliers
      for (const u of [0.25, 0.6]) {
        const p = courbe.getPointAt(u);
        const tg = courbe.getTangentAt(u);
        const col = cylindre(0.15, 0.08, M.collier, 20);
        col.position.copy(p);
        col.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tg);
        this.racine.add(col);
      }
      const bulle = new THREE.Sprite(new THREE.SpriteMaterial({map: this.lueur, color: c.tuyau === 'court' ? '#ffcf8a' : '#a6f6ff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, opacity: 0}));
      bulle.scale.setScalar(0.7);
      this.bulles.push(bulle);
      this.racine.add(bulle);
    }
    this.ancres.tuyau_court = this.chemins[1].getPointAt(0.55);
    this.ancres.tuyau_long = this.chemins[2].getPointAt(0.55);
    // sortie vers l'arrière
    const sortie = new THREE.CatmullRomCurve3([C, V(-1.4, -2.0, 0.95), V(-2.4, -2.05, 0.9), V(-3.1, -2.05, 0.9)]);
    const ts = new THREE.Mesh(new THREE.TubeGeometry(sortie, 60, 0.2, 18, false), M.acierSombre);
    this.racine.add(ts);
    const boule = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 16), M.acierSombre);
    boule.position.copy(C);
    this.racine.add(boule);
    this.ancres.sortie = V(-3.0, -2.05, 0.9);
    this.chemins.sortie = sortie;
  }

  construireSocle() {
    const col = cylindre(0.22, 2.6, M.noir, 24);
    col.position.set(-0.2, -2.45, -0.5);
    this.racine.add(col);
    const pied = boite(0.9, 0.12, 0.9, M.noir);
    pied.position.set(-0.2, -3.7, -0.5);
    this.racine.add(pied);
    const socle = boite(8.5, 0.22, 7.2, M.socle);
    socle.position.set(0, -3.87, 0);
    socle.receiveShadow = true;
    this.racine.add(socle);
    const sol = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), M.sol);
    sol.rotation.x = -Math.PI / 2;
    sol.position.y = -3.99;
    sol.receiveShadow = true;
    this.scene.add(sol);
    // flaque de lumière sur le sol
    const tache = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({map: this.lueur, color: '#2e3034', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false}));
    tache.rotation.x = -Math.PI / 2;
    tache.position.y = -3.74;
    this.scene.add(tache);
    this.racine.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o !== socle) {
        o.castShadow = true;
      }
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

  // Place toutes les pièces pour un angle de vilebrequin donné (deg, continu)
  poser(theta: number, cycleFlammes: (c: Cyl) => number, tuyauxEgaux: boolean) {
    const t = THREE.MathUtils.degToRad(theta);
    this.vilo.rotation.x = t;
    this.volant.rotation.x = t;
    this.poulieVilo.rotation.x = t;
    // les cames tournent deux fois moins vite
    for (const p of this.pouliesCames) p.rotation.x = t / 2;
    for (const g of this.cames) g.rotation.x = t / 2;
    CYLS.forEach((c, i) => {
      const a = t + THREE.MathUtils.degToRad(c.calage);
      const pinY = R * Math.sin(a);
      const pinZ = R * Math.cos(a);
      const zp = c.cote === 1 ? pinZ + Math.sqrt(L * L - pinY * pinY) : pinZ - Math.sqrt(L * L - pinY * pinY);
      this.pistons[i].position.set(c.x, 0, zp);
      const b = this.bielles[i];
      const dy = 0 - pinY;
      const dz = zp - pinZ;
      b.position.set(c.x, pinY + dy / 2, pinZ + dz / 2);
      b.scale.z = Math.hypot(dy, dz);
      b.rotation.x = -Math.atan2(dy, dz);
      // flamme
      const f = cycleFlammes(c);
      this.flammes[i].material.opacity = f;
      this.flammes[i].scale.setScalar(0.9 + f * 0.9);
    });
    // soupapes : levée selon la position dans le cycle de 720°
    for (const s of this.soupapes) {
      const cyc = (((theta - s.cyl.decalage) % 720) + 720) % 720;
      // cycle : 0 = explosion, échappement centré à 270°, admission à 450°
      const d = Math.abs(cyc - (s.echap ? 270 : 450));
      const levee = d < 115 ? Math.cos((d / 115) * (Math.PI / 2)) ** 2 : 0;
      s.m.position.z = s.cyl.cote * (2.55 - levee * 0.12);
    }
    for (const g of this.cames) g.rotation.x = t / 2;
    for (const m of this.tuyauxLongs) m.material = tuyauxEgaux ? M.cuivre : M.bleu;
  }

  bulle(i: number, u: number, force: number) {
    const b = this.bulles[i];
    const c = CYLS[i];
    if (u < 0 || u > 1) {
      b.material.opacity = 0;
      return;
    }
    b.position.copy(this.chemins[c.num].getPointAt(u));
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
