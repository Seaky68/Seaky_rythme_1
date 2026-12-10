"""Construit le plan de la vidéo (vitesse, angle du vilebrequin, explosions) à partir d'un fichier moteur."""
import json
import math

import numpy as np

FPS = 30
PAS = 1 / 2000  # résolution de calcul de l'angle (s)

CYCLE = 720  # un cycle 4 temps = 2 tours


def vitesse_tr_min(v, moteur):
    reel = moteur["tr_min_reel"]
    lent = reel / moteur["ralenti"]
    if v == "reel":
        return reel
    if v == "ralenti":
        return lent
    return lent * float(v)


def etiquette_hud(v, moteur):
    r = moteur["ralenti"]
    if v == "reel":
        return "VITESSE RÉELLE 1x"
    if v == "ralenti":
        return f"RALENTI 1/{r}"
    k = float(v)
    return f"x{int(k)}   1/{round(r / k)}"


def construire(moteur):
    scenes = []
    t = 0.0
    for s in moteur["scenes"]:
        d = dict(s)
        d["debut"], d["fin"] = t, t + s["duree"]
        d["tr_min"] = vitesse_tr_min(s["vitesse"], moteur)
        d["hud"] = s.get("hud") or etiquette_hud(s["vitesse"], moteur)
        scenes.append(d)
        t += s["duree"]
    duree = t

    # Vitesse en fonction du temps, avec rampes douces (interpolation logarithmique)
    temps = np.arange(0, duree + 0.5, PAS)
    rpm = np.empty_like(temps)
    prec = scenes[0]["tr_min"]
    for i, s in enumerate(scenes):
        masque = (temps >= s["debut"]) & (temps < s["fin"] if i < len(scenes) - 1 else temps <= temps[-1])
        cible = s["tr_min"]
        rapport = max(cible, prec) / min(cible, prec)
        rampe = 0 if rapport < 1.01 else (s["duree"] * 0.85 if rapport > 10 else 0.9)
        x = temps[masque] - s["debut"]
        if rampe > 0:
            u = np.clip(x / rampe, 0, 1)
            u = u * u * (3 - 2 * u)
            rpm[masque] = np.exp(np.log(prec) + (np.log(cible) - np.log(prec)) * u)
        else:
            rpm[masque] = cible
        prec = cible

    theta = np.concatenate([[0.0], np.cumsum(rpm[:-1] / 60 * 360 * PAS)])

    def scene_a(tt):
        for s in scenes:
            if s["debut"] <= tt < s["fin"]:
                return s
        return scenes[-1]

    # Cylindres : soit une géométrie complète (moteurs génériques), soit l'ancien format (boxer)
    geo = moteur.get("geometrie")
    cyls = []
    if geo:
        for c in geo["cylindres"]:
            cyls.append({"num": c["num"], "decalage": float(c["allumage"]), "couleur": c.get("couleur", "orange"),
                         "tuyau": c.get("tuyau", "normal"), "note": c.get("note", 0), "pan": c.get("pan", 0.0),
                         "force": c.get("force", 1.0), "faible": bool(c.get("faible", False))})
    else:
        ordre = moteur["ordre_allumage"]
        for i, n in enumerate(ordre):
            info = moteur["cylindres"][str(n)]
            cyls.append({"num": n, "decalage": i * CYCLE / len(ordre),
                         "couleur": "orange" if info["tuyau"] == "court" else "bleu", "tuyau": info["tuyau"],
                         "note": 0, "pan": 0.0, "force": moteur["force_tuyau"][info["tuyau"]],
                         "faible": info["tuyau"] == "long"})
    cyls.sort(key=lambda c: c["num"])
    decalage = {c["num"]: c["decalage"] for c in cyls}
    trajets = moteur.get("trajet_tuyau_deg", {})
    evenements = []
    tours_max = theta[-1]
    for c in cyls:
        cyl = c["num"]
        a = c["decalage"] + CYCLE  # on laisse passer un cycle pour démarrer proprement
        while a < tours_max:
            i = np.searchsorted(theta, a)
            if i >= len(temps):
                break
            tf = float(temps[i])
            s = scene_a(tf)
            trajet = trajets.get(c["tuyau"], 45)
            force = c["force"]
            if s.get("tuyaux_egaux") and trajets:
                trajet = sum(trajets.values()) / len(trajets)
                force = 0.81
            j = np.searchsorted(theta, a + trajet)
            th = float(temps[min(j, len(temps) - 1)])
            if tf < duree:
                evenements.append({"cyl": cyl, "allumage": round(tf, 5), "entendu": round(th, 5),
                                   "force": force, "tuyau": c["tuyau"], "tr_min": float(rpm[i]),
                                   "note": c["note"], "pan": c["pan"],
                                   "faible": c["faible"] and not s.get("tuyaux_egaux")})
            a += CYCLE
    evenements.sort(key=lambda e: e["allumage"])

    n = int(round(duree * FPS))
    idx = np.clip(np.round(np.arange(n + 1) / FPS / PAS).astype(int), 0, len(theta) - 1)
    plan = {
        "fps": FPS, "largeur": 1080, "hauteur": 1920, "images": n,
        "duree": duree,
        "theta": [round(float(x), 2) for x in theta[idx]],
        "tr_min": [round(float(x), 1) for x in rpm[idx]],
        "decalages": {str(k): v for k, v in decalage.items()},
        "cyls": cyls,
        "geometrie": geo,
        "scenes": [{k: s[k] for k in ("debut", "fin", "texte", "plan", "hud", "tr_min")} |
                   {"etiquettes": s.get("etiquettes", []), "diagramme": bool(s.get("diagramme")),
                    "tuyaux_egaux": bool(s.get("tuyaux_egaux"))} for s in scenes],
        "evenements": evenements,
        "modele": moteur.get("modele", "boxer4"),
    }
    return plan, (temps, rpm, theta)


if __name__ == "__main__":
    import sys
    m = json.load(open(sys.argv[1]))
    p, _ = construire(m)
    print(p["duree"], p["images"], len(p["evenements"]))
