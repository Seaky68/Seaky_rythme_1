"""Génère les fichiers de la série 2 de moteurs dans data/moteurs/ (à lancer une fois, en local)."""
import json
from pathlib import Path

B, R, O, L = "blanc", "rouge", "orange", "bleu"
DOSSIER = Path(__file__).resolve().parent.parent / "data" / "moteurs"


def sc(d, v, plan, texte, **kw):
    s = {"duree": d, "vitesse": v, "plan": plan, "texte": texte}
    s.update(kw)
    return s


def scenes(accroche, ralenti, milieu, x8, reel, final):
    """Structure commune : accroche, ralenti, 6 scènes d'explication, x2/x4/x8, vitesse réelle, chute, question."""
    plans = ["dessus_avant", "orbite_cote", "heros_cote", "dessus", "heros_proche", "sous_collecteurs"]
    duree = [4.0, 3.5, 4.0, 4.0, 4.0, 3.5]
    m = []
    for i, bloc in enumerate(milieu):
        texte = bloc[0]
        kw = bloc[1] if len(bloc) > 1 else {}
        m.append(sc(duree[i], "ralenti", kw.pop("plan", plans[i]), texte, **kw))
    return ([sc(3.0, "reel", "heros_bas", accroche),
             sc(2.0, "ralenti", "heros_haut", [[f"RALENTI x{ralenti}", B]], hud="RALENTI")]
            + m
            + [sc(1.6, 2, "heros_haut", [["x2", B]]),
               sc(1.6, 4, "heros_haut", [["x4", B]]),
               sc(1.8, 8, "heros_bas", [[f"x8 : {x8} PAR SECONDE", B]]),
               sc(2.2, "reel", "heros_proche", [[f"{reel} PAR SECONDE", B]]),
               sc(2.6, "reel", "heros_dessus", final),
               sc(2.6, "reel", "heros_bas", [["QUEL MOTEUR ENSUITE ?", B]])])


def cyl(num, banc, x, allumage, couleur="orange", pan=0.0, note=0, force=1.0):
    return {"num": num, "banc": banc, "x": x, "allumage": allumage, "couleur": couleur, "pan": pan, "note": note, "force": force}


def allumages(ordre, pas):
    return {n: i * pas for i, n in enumerate(ordre)}


def moteur(id_, titre, reel, ralenti, legende, geo, sc_):
    assert reel / ralenti == 60, id_
    return {"id": id_, "titre": titre, "tr_min_reel": reel, "ralenti": ralenti, "trajet_tuyau_deg": {"normal": 45},
            "legende_tiktok": legende, "geometrie": geo, "scenes": sc_}


M = []

# --- Monocylindre ---
M.append(moteur("mono", "Le monocylindre", 3000, 50,
    "Pourquoi un monocylindre fait « poum-poum » ? 🔊 #moto #monocylindre #mecanique #asmr",
    {"type": "ligne", "echappement": "un_cote", "cylindres": [cyl(1, "c", 0.0, 0)]},
    scenes([["POURQUOI UN MONOCYLINDRE", B], ["FAIT « POUM-POUM » ?", R]], 50, [
        ([["UN SEUL CYLINDRE :", B], ["LE MOTEUR LE PLUS SIMPLE", O]],),
        ([["UNE SEULE EXPLOSION", B], ["TOUS LES 2 TOURS", O]],),
        ([["LE RESTE DU TEMPS,", B], ["IL TOURNE SUR SON ÉLAN", L]], {"diagramme": True}),
        ([["C'EST LE VOLANT MOTEUR", B], ["QUI GARDE L'ÉLAN", O]], {"etiquettes": [["volant", "VOLANT MOTEUR"]], "plan": "heros_cote"}),
        ([["UN COUP… PUIS TROIS TEMPS", B], ["DE SILENCE", R]], {"diagramme": True}),
        ([["UN SEUL TUYAU,", B], ["UNE SEULE NOTE", L]], {"etiquettes": [["collecteur", "ÉCHAPPEMENT"]]}),
    ], 4, 25, [["ÇA, C'EST LE", B], ["TOC-TOC DU MONO", R]])))

# --- Ducati L-twin 90° ---
M.append(moteur("ducati", "Le L-twin Ducati", 1200, 20,
    "Pourquoi une Ducati ne sonne pas comme une Harley ? 🔊 #ducati #moto #vtwin #mecanique #asmr",
    {"type": "V", "angle_v": 90, "inclinaison": -45, "echappement": "un_cote", "cylindres": [
        cyl(1, "g", 0.0, 0, "orange", -0.5), cyl(2, "d", 0.0, 450, "bleu", 0.5, force=0.9)]},
    scenes([["POURQUOI UNE DUCATI NE", B], ["SONNE PAS COMME UNE HARLEY ?", R]], 20, [
        ([["UN V À 90° COUCHÉ :", B], ["LE « L-TWIN »", O]], {"etiquettes": [["vilebrequin", "MANETON COMMUN"]]}),
        ([["UN CYLINDRE PRESQUE À PLAT,", O], ["L'AUTRE DEBOUT", L]],),
        ([["UNE EXPLOSION,", O], ["L'AUTRE 450° PLUS TARD", L]], {"diagramme": True}),
        ([["PUIS 270° JUSQU'À", B], ["LA SUIVANTE", B]], {"diagramme": True}),
        ([["HARLEY : 315° / 405°", L], ["DUCATI : 270° / 450°", O]],),
        ([["UN V PLUS OUVERT,", B], ["UN AUTRE GROOVE", R]], {"etiquettes": [["collecteur", "COLLECTEUR"]]}),
    ], 8, 20, [["ÇA, C'EST LE", B], ["GROOVE DUCATI", R]])))

# --- 3 cylindres en ligne ---
a = allumages([1, 2, 3], 240)
M.append(moteur("trois", "Le 3 cylindres", 3000, 50,
    "Pourquoi un 3 cylindres sonne si bizarre ? 🎧 #3cylindres #moteur #mecanique #asmr",
    {"type": "ligne", "echappement": "un_cote", "cylindres": [
        cyl(1, "c", 1.0, a[1], "orange", -0.6), cyl(2, "c", 0.0, a[2], "bleu", 0.0), cyl(3, "c", -1.0, a[3], "rouge", 0.6)]},
    scenes([["POURQUOI UN 3 CYLINDRES", B], ["SONNE SI BIZARRE ?", R]], 50, [
        ([["3 CYLINDRES EN LIGNE", B], ["UN NOMBRE IMPAIR", O]],),
        ([["UNE EXPLOSION TOUS LES 240°", B], ["720° ÷ 3", O]],),
        ([["3 COUPS PAR CYCLE", B], ["SUR UN BEAT À 4 TEMPS", O]], {"diagramme": True}),
        ([["3 CONTRE 4 :", B], ["UN TRIOLET", R]], {"diagramme": True}),
        ([["COMME UN 6 EN LIGNE", B], ["COUPÉ EN DEUX", L]],),
        ([["UN RONRONNEMENT", B], ["QUI NE RESSEMBLE À RIEN", L]], {"etiquettes": [["collecteur", "COLLECTEUR"]]}),
    ], 12, 75, [["LE RONRON", B], ["DU 3 CYLINDRES", R]])))

# --- 4 cylindres en ligne classique ---
a = allumages([1, 3, 4, 2], 180)
M.append(moteur("quatre", "Le 4 cylindres de tous les jours", 3000, 50,
    "Pourquoi une citadine sonne si banal ? 🔊 #moteur #4cylindres #mecanique #asmr",
    {"type": "ligne", "echappement": "un_cote", "cylindres": [
        cyl(n, "c", [1.5, 0.5, -0.5, -1.5][n - 1], a[n], "orange", [-0.6, -0.2, 0.2, 0.6][n - 1]) for n in range(1, 5)]},
    scenes([["POURQUOI UNE CITADINE", B], ["SONNE SI BANAL ?", R]], 50, [
        ([["4 CYLINDRES EN LIGNE :", B], ["LE PLUS RÉPANDU", O]],),
        ([["ORDRE D'ALLUMAGE", B], ["1-3-4-2", O]],),
        ([["UNE EXPLOSION TOUS LES 180°", B], ["PILE SUR LE TEMPS", L]], {"diagramme": True}),
        ([["AUCUN DÉCALAGE,", B], ["AUCUN SWING", R]], {"diagramme": True}),
        ([["TOUS LES TUYAUX", B], ["SE REJOIGNENT", L]],),
        ([["RÉGULIER = EFFICACE…", B], ["MAIS SANS CARACTÈRE", R]], {"etiquettes": [["collecteur", "COLLECTEUR"]]}),
    ], 16, 100, [["LE BOURDONNEMENT", B], ["DU 4 CYLINDRES", R]])))

# --- Yamaha R1 crossplane (écarts 270-180-90-180) ---
a = {1: 0, 3: 270, 2: 450, 4: 540}
M.append(moteur("r1", "La Yamaha R1 crossplane", 6000, 100,
    "Pourquoi la Yamaha R1 sonne comme un V8 ? 🔊 #yamaha #r1 #crossplane #moto #asmr",
    {"type": "ligne", "echappement": "un_cote", "cylindres": [
        cyl(n, "c", [1.5, 0.5, -0.5, -1.5][n - 1], a[n], "orange" if n in (1, 2) else "bleu", [-0.6, -0.2, 0.2, 0.6][n - 1]) for n in range(1, 5)]},
    scenes([["POURQUOI LA YAMAHA R1", B], ["SONNE COMME UN V8 ?", R]], 100, [
        ([["4 CYLINDRES EN LIGNE…", B], ["MAIS VILEBREQUIN EN CROIX", O]],),
        ([["CHAQUE MANETON", B], ["DÉCALÉ DE 90°", O]],),
        ([["ÉCARTS : 270°, 180°,", B], ["90°, 180°", O]], {"diagramme": True}),
        ([["LE MÊME RYTHME QU'UN", B], ["CÔTÉ DE V8 AMÉRICAIN", R]], {"diagramme": True}),
        ([["VENU DE LA MOTOGP,", B], ["SUR LA ROUTE EN 2009", L]],),
        ([["UN 4 CYLINDRES", B], ["QUI BOITE EXPRÈS", R]], {"etiquettes": [["collecteur", "COLLECTEUR"]]}),
    ], 16, 200, [["LE GRONDEMENT", B], ["CROSSPLANE", R]])))

# --- 6 en ligne ---
a = allumages([1, 5, 3, 6, 2, 4], 120)
M.append(moteur("six", "Le 6 cylindres en ligne", 3000, 50,
    "Pourquoi le 6 en ligne sonne si soyeux ? 🎧 #bmw #6cylindres #moteur #mecanique #asmr",
    {"type": "ligne", "echappement": "un_cote", "cylindres": [
        cyl(n, "c", 2.5 - (n - 1), a[n], "orange" if n <= 3 else "bleu", -0.7 + (n - 1) * 0.28) for n in range(1, 7)]},
    scenes([["POURQUOI LE 6 EN LIGNE", B], ["SONNE SI SOYEUX ?", R]], 50, [
        ([["6 CYLINDRES EN LIGNE", B], ["LA SPÉCIALITÉ DE BMW", O]],),
        ([["UNE EXPLOSION TOUS LES 120°", B], ["720° ÷ 6", O]],),
        ([["ORDRE D'ALLUMAGE", B], ["1-5-3-6-2-4", O]], {"diagramme": True}),
        ([["L'AVANT ET L'ARRIÈRE", O], ["S'ÉQUILIBRENT PARFAITEMENT", L]], {"diagramme": True}),
        ([["6 COUPS PAR CYCLE :", B], ["UN DOUBLE TRIOLET", R]],),
        ([["PRESQUE AUCUNE VIBRATION,", B], ["UN SON TOUT LISSE", L]], {"etiquettes": [["collecteur", "COLLECTEUR"]]}),
    ], 24, 150, [["LE CHANT SOYEUX", B], ["DU 6 EN LIGNE", R]])))

# --- Flat-6 Porsche ---
a = allumages([1, 6, 2, 4, 3, 5], 120)
xs = {1: -1.2, 2: -0.2, 3: 0.8, 4: -0.8, 5: 0.2, 6: 1.2}
M.append(moteur("flat6", "Le flat-six Porsche", 3000, 50,
    "Pourquoi une Porsche 911 sonne comme ça ? 🎧 Au casque. #porsche #911 #flat6 #mecanique #asmr",
    {"type": "V", "angle_v": 180, "echappement": "par_banc", "cylindres": [
        cyl(n, "g" if n <= 3 else "d", xs[n], a[n], "orange" if n <= 3 else "bleu", -0.8 if n <= 3 else 0.8, 0 if n <= 3 else 7) for n in range(1, 7)]},
    scenes([["POURQUOI UNE PORSCHE 911", B], ["SONNE COMME ÇA ?", R]], 50, [
        ([["6 CYLINDRES À PLAT", B], ["FACE À FACE", O]],),
        ([["UNE EXPLOSION TOUS LES 120°", B], ["720° ÷ 6", O]],),
        ([["ORDRE D'ALLUMAGE", B], ["1-6-2-4-3-5", O]], {"diagramme": True}),
        ([["UN CÔTÉ, PUIS L'AUTRE", O], ["À CHAQUE COUP", L]], {"diagramme": True}),
        ([["AU CASQUE :", B], ["GAUCHE, DROITE, GAUCHE…", L]],),
        ([["CHAQUE CÔTÉ A", B], ["SON ÉCHAPPEMENT", R]], {"etiquettes": [["collecteur_g", "CÔTÉ GAUCHE"], ["collecteur_d", "CÔTÉ DROIT"]]}),
    ], 24, 150, [["LE HURLEMENT", B], ["DU FLAT-SIX", R]])))

# --- V8 Ferrari vilebrequin à plat ---
a = allumages([1, 5, 3, 7, 4, 8, 2, 6], 90)
xs = {1: 1.5, 2: 0.5, 3: -0.5, 4: -1.5, 8: 1.15, 7: 0.15, 6: -0.85, 5: -1.85}
M.append(moteur("v8plat", "Le V8 Ferrari à plat", 6000, 100,
    "Pourquoi une Ferrari V8 hurle au lieu de glouglouter ? 🎧 #ferrari #v8 #flatplane #mecanique #asmr",
    {"type": "V", "angle_v": 90, "echappement": "par_banc", "cylindres": sorted([
        cyl(n, "d" if n <= 4 else "g", xs[n], a[n], "orange" if n <= 4 else "bleu", 0.8 if n <= 4 else -0.8, 12 if n <= 4 else 0)
        for n in range(1, 9)], key=lambda c: c["num"])},
    scenes([["POURQUOI UNE FERRARI V8", B], ["HURLE AU LIEU DE GLOUGLOUTER ?", R]], 100, [
        ([["8 CYLINDRES EN V À 90°", B], ["MAIS VILEBREQUIN À PLAT", O]],),
        ([["ORDRE D'ALLUMAGE", B], ["1-5-3-7-4-8-2-6", O]],),
        ([["LES DEUX CÔTÉS", O], ["S'ALTERNENT", L]], {"etiquettes": [["collecteur_g", "CÔTÉ GAUCHE"], ["collecteur_d", "CÔTÉ DROIT"]], "plan": "sous_collecteurs"}),
        ([["CHAQUE CÔTÉ : UN COUP", B], ["TOUS LES 180°, RÉGULIER", R]], {"diagramme": True}),
        ([["COMME DEUX 4 CYLINDRES", B], ["COLLÉS ENSEMBLE", L]], {"diagramme": True}),
        ([["PAS DE GLOUGLOU,", B], ["UN CRI", R]], {"plan": "heros_cote"}),
    ], 32, 400, [["LE CRI", B], ["DU V8 À PLAT", R]])))

# --- V12 Ferrari classique 60° ---
ordre = [1, 7, 5, 11, 3, 9, 6, 12, 2, 8, 4, 10]
a = allumages(ordre, 60)
xs = {n: 2.5 - (n - 1) for n in range(1, 7)}
xs.update({12: 2.2, 11: 1.2, 10: 0.2, 9: -0.8, 8: -1.8, 7: -2.8})
M.append(moteur("v12", "Le V12 Ferrari", 6000, 100,
    "Pourquoi un V12 Ferrari chante comme ça ? 🎧 #ferrari #v12 #moteur #mecanique #asmr",
    {"type": "V", "angle_v": 60, "echappement": "par_banc", "cylindres": [
        cyl(n, "d" if n <= 6 else "g", xs[n], a[n], "orange" if n <= 6 else "bleu", 0.8 if n <= 6 else -0.8, 12 if n <= 6 else 0)
        for n in range(1, 13)]},
    scenes([["POURQUOI UN V12 FERRARI", B], ["CHANTE COMME ÇA ?", R]], 100, [
        ([["12 CYLINDRES EN V À 60°", B], ["LE V12 CLASSIQUE", O]],),
        ([["UNE EXPLOSION TOUS LES 60°", B], ["720° ÷ 12", O]],),
        ([["ORDRE D'ALLUMAGE", B], ["1-7-5-11-3-9-6-12-2-8-4-10", O]], {"diagramme": True}),
        ([["CHAQUE CÔTÉ EST", B], ["UN 6 EN LIGNE COMPLET", L]], {"etiquettes": [["collecteur_g", "CÔTÉ GAUCHE"], ["collecteur_d", "CÔTÉ DROIT"]], "plan": "sous_collecteurs"}),
        ([["12 COUPS PAR CYCLE :", B], ["LES TRIOLETS SE SERRENT", R]], {"diagramme": True}),
        ([["LES COUPS SE FONDENT", B], ["EN UNE SEULE NOTE", L]], {"plan": "heros_cote"}),
    ], 48, 600, [["LE CHANT", B], ["DU V12", R]])))

if __name__ == "__main__":
    for m in M:
        (DOSSIER / f"{m['id']}.json").write_text(json.dumps(m, ensure_ascii=False, indent=1))
        print(m["id"], sum(s["duree"] for s in m["scenes"]), "s")
