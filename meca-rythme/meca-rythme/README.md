# Moteurs au ralenti — vidéos TikTok automatiques

Le programme fabrique une vidéo verticale de 43 s qui explique, au ralenti, d'où vient le son d'un moteur.
Le moteur est construit en 3D par le code, et **le son est calculé à partir de la mécanique** : chaque explosion
tombe pile au moment où le piston allume. Le décalage du tuyau long crée tout seul le « swing » du boxer.
La vidéo finie arrive sur Telegram.

Moteurs disponibles (un fichier par vidéo dans `data/moteurs/`) :

| Fichier | Vidéo | Le rythme |
|---|---|---|
| `boxer.json` | Le grondement du boxer Subaru | tuyau long en retard d'une double croche |
| `vtwin.json` | Le « potato-potato » de la Harley | 315° puis 405° : coup, coup… pause |
| `v8.json` | Le glouglou du V8 américain | chaque côté boite (gauche/droite en stéréo, à l'octave) |
| `cinq.json` | Le 5 cylindres Audi | 5 coups sur un beat à 4 temps (polyrythme) |
| `mono.json` | Le monocylindre | un coup, trois temps de silence |
| `ducati.json` | Le L-twin Ducati | 450° puis 270° (comparé à la Harley) |
| `trois.json` | Le 3 cylindres | 3 contre 4 : un triolet |
| `quatre.json` | Le 4 cylindres de tous les jours | parfaitement régulier, sans swing |
| `r1.json` | La Yamaha R1 crossplane | 270-180-90-180 : le rythme d'un côté de V8 |
| `six.json` | Le 6 cylindres en ligne | 6 coups par mesure, double triolet |
| `flat6.json` | Le flat-six Porsche | gauche, droite, gauche… en stéréo |
| `v8plat.json` | Le V8 Ferrari à plat | deux 4 cylindres qui s'alternent |
| `v12.json` | Le V12 Ferrari | 12 coups par mesure, qui se fondent en une note |

À chaque lancement, le programme prend le moteur suivant qui n'est pas encore dans `data/historique.txt`.
Pour en forcer un : **Run workflow** et tapez son nom (`v8`, `cinq`…) dans la case.

## Installation (une seule fois)

1. Sur GitHub, créez un **nouveau dépôt** (par exemple `meca-rythme`). En **Public**, les minutes GitHub Actions sont gratuites et illimitées.
2. Cliquez sur **uploading an existing file**, puis faites glisser **le contenu** du dossier décompressé
   (`src`, `pipeline`, `data`, `public`, `package.json`, `package-lock.json`, `requirements.txt`, `remotion.config.ts`, `tsconfig.json`, `.gitignore`, `README.md`).
   Cliquez sur **Commit changes**.
3. Créez le workflow : **Add file**, puis **Create new file**. Comme nom, tapez exactement
   `.github/workflows/moteur.yml`, collez le contenu du fichier `moteur.yml` fourni, puis **Commit changes**.
4. **Settings**, puis **Secrets and variables**, puis **Actions**, onglet **Secrets** : ajoutez
   `TELEGRAM_BOT_TOKEN` et `TELEGRAM_CHAT_ID` (les mêmes que dans vos autres projets).

Aucune clé Anthropic ni fal.ai n'est nécessaire pour cette version : tout est fabriqué par le code, donc gratuit.

## Lancer une vidéo

Onglet **Actions**, puis **Vidéo moteur au ralenti** à gauche, puis **Run workflow**.
Comptez **15 à 25 minutes** (le rendu 3D se fait sur le processeur de GitHub).
La vidéo arrive sur Telegram avec sa légende. Elle reste aussi téléchargeable 7 jours dans **Artifacts**.

**Une vidéo par jour automatiquement** : dans `.github/workflows/moteur.yml`, retirez le `#` devant
`schedule:` et devant la ligne `cron`.

## Réglages

- **Textes, durées, plans de caméra** : tout est dans `data/moteurs/boxer.json`, une scène par bloc.
  Plans disponibles : `heros_bas`, `heros_haut`, `heros_proche`, `heros_dessus`, `heros_cote`, `dessus_avant`,
  `orbite_cote`, `dessus`, `sous_collecteurs`, `collecteur_proche`.
  Couleurs de texte : `blanc`, `rouge`, `orange`, `bleu`.
- **Le groove** : `trajet_tuyau_deg` (retard de chaque tuyau, en degrés de vilebrequin) et `force_tuyau`
  (puissance de chaque pulsation). Plus l'écart entre `court` et `long` est grand, plus ça « boite ».
- **Musique synthwave / cyberpunk** (`pipeline/synthwave.py`) : 120 BPM, en La mineur (Am - F - C - G).
  Au ralenti, ce sont les pistons qui jouent la basse techno et la grosse caisse : le beat est calé sur le son entendu, le côté tuyau long tombe une double croche plus tard. Une mesure = un cycle moteur.
  Les couches arrivent une par une (nappe, basse, arpège, grosse caisse, caisse claire « gated » années 80, lead),
  l'accélération fait monter la tension, le retour à vitesse réelle lâche tout, et tout coupe sur l'impact final.
  Variables `MUSIQUE` (`non` pour l'enlever) et `VOLUME_MUSIQUE` (1 par défaut, 0.6 = plus discret).
- **Bruitages moteur** (`pipeline/musique.py`) : nappe d'harmoniques du moteur, « vroap » à chaque explosion au ralenti,
  sifflement à pleine vitesse, impact final. Variables `AMBIANCE` (`non` pour l'enlever) et `VOLUME_AMBIANCE`.
- **Variable** `CONCURRENCE` (onglet Variables) : laissez 1. Au-delà, le rendu 3D sans carte graphique produit des images cassées.

## Ajouter un moteur

`pipeline/nouveaux_moteurs.py` montre comment la série 2 a été écrite (structure commune des scènes).

Copiez `v8.json`, `vtwin.json` ou `cinq.json` et changez :
- `geometrie` : `type` (`V` ou `ligne`), `angle_v`, `echappement` (`un_cote` ou `par_banc`) et un bloc par cylindre :
  `banc` (`g`, `d` ou `c` pour un moteur en ligne), `x` (position le long du vilebrequin), `allumage`
  (angle dans le cycle de 720°, d'après l'ordre d'allumage), `couleur`, et pour le son `pan` (-1 gauche, 1 droite),
  `note` (demi-tons, 12 = octave) et `force`.
- `tr_min_reel` et `ralenti` : gardez `tr_min_reel ÷ ralenti = 60` pour que le moteur tombe en rythme avec la musique.
- `scenes` : les textes, plans et étiquettes (`collecteur`, `collecteur_g`, `collecteur_d`, `vilebrequin`, `cylindre_1`…).

## À savoir

- À chaque publication sur TikTok, activez **« Contenu généré par l'IA »** dans *Plus d'options*.
- Les autres moteurs (V-twin, V8, rotatif…) demandent un nouveau modèle 3D dans `src/engine/` : c'est la prochaine étape.

## Organisation

- `pipeline/plan.py` : vitesse, angle du vilebrequin, moments d'allumage et d'arrivée des pulsations.
- `pipeline/son.py` : synthèse du son à partir de ces moments.
- `pipeline/main.py` : enchaîne tout, lance le rendu Remotion et envoie sur Telegram.
- `src/engine/` : le moteur 3D (three.js), la caméra et le flou de mouvement.
- `src/Video.tsx` : titres, compteur, pastilles des cylindres, étiquettes, diagramme.
- `public/fonts/` : polices Archivo Black et JetBrains Mono (licence libre OFL).
