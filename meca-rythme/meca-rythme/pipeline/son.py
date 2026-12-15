"""Fabrique la bande-son à partir des explosions calculées : le rythme vient de la mécanique."""
import os

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
rng = np.random.default_rng(7)


def passe_bas(x, fc, ordre=2):
    return sosfilt(butter(ordre, fc, "low", fs=SR, output="sos"), x)


def passe_haut(x, fc, ordre=2):
    return sosfilt(butter(ordre, fc, "high", fs=SR, output="sos"), x)


def passe_bande(x, f1, f2):
    return sosfilt(butter(2, [f1, f2], "band", fs=SR, output="sos"), x)


BRUIT = rng.standard_normal(SR)
BRUIT_GRAVE = passe_bas(BRUIT, 700)
BRUIT_AIGU = passe_haut(BRUIT, 2500)


def hz_midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def boum(tr_min, force, lent):
    """Une pulsation d'échappement. lent = 1 au ralenti (gros boum), 0 à vitesse réelle (impulsion courte)."""
    dt = 60 / tr_min / 2  # écart moyen entre deux explosions
    if lent > 0.5:
        L = 0.45
    else:
        L = min(0.45, max(0.03, 2.5 * dt))
    n = int(L * SR)
    t = np.arange(n) / SR
    # Corps : sinus grave qui descend (comme un enregistrement ralenti)
    f_haut = 120 + (1 - lent) * 60
    f_bas = 42 + (1 - lent) * 50
    tau_f = 0.06 * lent + 0.4 * dt * (1 - lent)
    f = f_bas + (f_haut - f_bas) * np.exp(-t / max(tau_f, 0.002))
    phase = 2 * np.pi * np.cumsum(f) / SR
    tau = 0.13 * lent + 0.55 * dt * (1 - lent)
    corps = np.sin(phase) * np.exp(-t / max(tau, 0.002))
    # Souffle : bruit grave
    tau_b = 0.035 * lent + 0.3 * dt * (1 - lent)
    souffle = BRUIT_GRAVE[:n] / 0.25 * np.exp(-t / max(tau_b, 0.0015)) * 0.35
    # Claquement d'attaque
    crack = BRUIT[:n] * np.exp(-t / 0.0025) * (0.25 * lent + 0.08)
    s = corps + souffle + crack
    att = np.minimum(1, t / 0.0015)
    return s * att * force


GRILLE_BASSE = [33, 29, 36, 31]  # La, Fa, Do, Sol (une mesure = un cycle moteur au ralenti)


def basse_techno(f, force, ecart, long_):
    """Une explosion au ralenti jouée comme une basse techno : attaque sèche, grave saturé, filtre qui se ferme."""
    L = min(0.42, max(0.06, ecart * 0.92))
    n = int(L * SR)
    t = np.arange(n) / SR
    fi = f * (1 + 1.5 * np.exp(-t / 0.01))  # petit « punch » de hauteur
    ph = np.cumsum(fi) / SR
    sinus = np.sin(2 * np.pi * ph)
    dent = 2 * (ph % 1.0) - 1
    dent = passe_bas(dent, 260 if long_ else 420)
    corps = sinus * 0.8 + dent * 0.9
    if not long_:  # le côté tuyau court frappe comme une grosse caisse
        fk = 48 + 120 * np.exp(-t / 0.02)
        corps += np.sin(2 * np.pi * np.cumsum(fk) / SR) * np.exp(-t / 0.09) * 1.1
    env = np.minimum(1, t / 0.002) * np.exp(-t / (0.11 if long_ else 0.15))
    rel = min(n, int(0.012 * SR))
    env[-rel:] *= np.linspace(1, 0, rel)
    return np.tanh(corps * env * 2.2) * force


def tic(niveau):
    n = int(0.012 * SR)
    t = np.arange(n) / SR
    return BRUIT_AIGU[:n] / 0.6 * np.exp(-t / 0.0018) * niveau


def fabriquer(plan, courbes, chemin):
    temps, rpm, theta = courbes
    duree = plan["duree"]
    N = int((duree + 1.0) * SR)
    moteur = np.zeros(N)
    meca = np.zeros(N)
    r_lent = plan["scenes"][1]["tr_min"] if len(plan["scenes"]) > 1 else 60
    r_max = max(s["tr_min"] for s in plan["scenes"])

    def lenteur(r):
        return float(np.clip(1 - np.log(r / r_lent) / np.log(r_max / r_lent) * 1.6, 0, 1))

    # grille : le temps 1 tombe sur le son entendu du cylindre 1 au début du ralenti
    lents = [x for x in plan["scenes"] if x["tr_min"] <= r_lent * 1.01]
    debut_lent = lents[1]["debut"] if len(lents) > 1 else 0
    uns = [x["entendu"] for x in plan["evenements"] if x["cyl"] == 1 and x["entendu"] >= debut_lent]
    ancre = uns[0] if uns else 0.0
    plan["ancre_grille"] = ancre

    ncyl = max(1, len(plan.get("cyls") or [0, 0, 0, 0]))
    droite = np.zeros(N)  # le moteur est en stéréo : chaque cylindre peut avoir sa place (pan)
    for e in plan["evenements"]:
        r = e["tr_min"]
        le = lenteur(r)
        ecart = (720 / ncyl) / (r / 60 * 360)  # temps moyen entre deux explosions
        if 1 / ecart < 18:
            mes = int(np.floor((e["entendu"] - ancre + 0.05) / 2.0)) % 4
            k = basse_techno(hz_midi(GRILLE_BASSE[mes] + e.get("note", 0)), e["force"], ecart, e.get("faible", False))
        else:
            k = boum(r, e["force"], le)
        pan = float(e.get("pan", 0.0)) * (0.6 + 0.4 * le)
        gl = np.cos((pan + 1) * np.pi / 4) * np.sqrt(2)
        gd = np.sin((pan + 1) * np.pi / 4) * np.sqrt(2)
        i = int(e["entendu"] * SR)
        j = min(N, i + len(k))
        if i < N:
            moteur[i:j] += k[: j - i] * gl
            droite[i:j] += k[: j - i] * gd
        # tic mécanique (allumage, à l'heure) : bien audible au ralenti
        niv = 0.03 * le + 0.015
        c = tic(niv)
        i = int(e["allumage"] * SR)
        j = min(N, i + len(c))
        if i < N:
            meca[i:j] += c[: j - i]

    # Ronronnement mécanique continu qui suit la vitesse
    ts = np.arange(N) / SR
    r_s = np.interp(ts, temps, rpm)
    th_s = np.interp(ts, temps, theta)
    f_tour = r_s / 60
    hum = (np.sin(np.radians(th_s) * 2) * 0.5 + np.sin(np.radians(th_s) * 4) * 0.25)
    hum *= np.clip((f_tour - 3) / 20, 0, 1) * 0.12
    bruit_meca = passe_bande(rng.standard_normal(N), 800, 3000) * 0.02 * np.clip(f_tour / 55, 0.05, 1)
    meca += hum + bruit_meca

    # Niveau : le grondement final doit être le plus fort (compression lente qui garde le rythme)
    lent_s = np.clip(1 - np.log(np.maximum(r_s, 1) / r_lent) / np.log(r_max / r_lent), 0, 1)
    w = int(0.5 * SR)
    env = np.sqrt(np.convolve(((moteur + droite) / 2) ** 2, np.ones(w) / w, mode="same")) + 1e-4
    env = np.maximum(env, np.percentile(env, 60) * 0.3)
    cible = 0.16 + 0.12 * (1 - lent_s)
    gain = np.clip(cible / env, 0.1, 10)
    moteur *= gain
    droite *= gain

    # Réverbe (pièce), surtout présente au ralenti
    ir_t = np.arange(int(1.4 * SR)) / SR
    ir = passe_bas(rng.standard_normal(len(ir_t)), 3000) * np.exp(-ir_t / 0.35)
    ir /= np.sqrt(np.sum(ir ** 2))
    rev = fftconvolve((moteur + droite) / 2 * lent_s, ir)[:N] * 0.12

    mix = np.stack([moteur, droite]) + rev + meca

    # Ambiance « moteur musical » (nappe d'harmoniques, vroap, sifflement, impact final). AMBIANCE=non pour l'enlever
    if (os.environ.get("AMBIANCE") or "oui").lower() != "non":
        from musique import fabriquer_ambiance
        avec_musique = (os.environ.get("MUSIQUE") or "oui").lower() != "non"
        amb, coupe = fabriquer_ambiance(plan, courbes, N, nappe_g=0.35 if avec_musique else 1.0)
        amb += fftconvolve(amb, ir)[:N] * 0.15
        mix = mix * coupe + amb * float(os.environ.get("VOLUME_AMBIANCE") or 1.0)
    else:
        coupe = np.ones(N)

    # Souffles aux changements de vitesse + impact grave au retour à la vitesse réelle
    prec = None
    for s in plan["scenes"]:
        if prec is not None and abs(np.log(s["tr_min"] / prec)) > 0.3:
            i = int(max(0, s["debut"] - 0.35) * SR)
            n = int(0.8 * SR)
            env = np.sin(np.linspace(0, np.pi, n)) ** 2
            w = passe_bande(rng.standard_normal(n), 300, 4000) * env * 0.12
            mix[:, i:i + n] += w[: N - i]
            if s["tr_min"] >= r_max * 0.99:
                i = int(s["debut"] * SR)
                n = int(1.5 * SR)
                t = np.arange(n) / SR
                sub = np.sin(2 * np.pi * (38 + 30 * np.exp(-t / 0.08)) * t) * np.exp(-t / 0.5) * 0.7
                mix[:, i:i + n] += sub[: N - i] * coupe[i:i + n][: len(sub)]
        prec = s["tr_min"]

    mix = passe_haut(mix, 28)
    mix = passe_bas(mix, 6000)
    mix /= np.percentile(np.abs(mix), 99.7) + 1e-9
    sortie = mix * 0.8

    # Musique synthwave calée sur l'allumage (MUSIQUE=non pour l'enlever)
    if (os.environ.get("MUSIQUE") or "oui").lower() != "non":
        from synthwave import fabriquer_synthwave
        t_coupe = plan["scenes"][-1]["debut"] + 0.15
        mus = fabriquer_synthwave(plan, N, t_coupe)
        mus /= np.percentile(np.abs(mus), 99.7) + 1e-9
        sortie += mus * 0.3 * float(os.environ.get("VOLUME_MUSIQUE") or 1.0)

    sortie /= np.percentile(np.abs(sortie), 99.8) + 1e-9
    sortie = np.tanh(sortie * 0.95) * 0.89
    fin = int(duree * SR)
    sortie = sortie[:, :fin]
    f = int(0.25 * SR)
    sortie[:, -f:] *= np.linspace(1, 0, f)
    wavfile.write(chemin, SR, (sortie.T * 32767).astype(np.int16))
