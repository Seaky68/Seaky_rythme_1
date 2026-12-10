# Moteurs au ralenti — vidéos TikTok automatiques

Le programme fabrique une vidéo verticale de 43 s qui explique, au ralenti, d'où vient le son d'un moteur.
Le moteur est construit en 3D par le code, et **le son est calculé à partir de la mécanique** : chaque explosion
tombe pile au moment où le piston allume. Le décalage du tuyau long crée tout seul le « swing » du boxer.
La vidéo finie arrive sur Telegram.

Version 1 : le **boxer Subaru** (`data/moteurs/boxer.json`).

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
- **Variable** `CONCURRENCE` (onglet Variables) : laissez 1. Au-delà, le rendu 3D sans carte graphique produit des images cassées.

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
