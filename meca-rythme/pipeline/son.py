"""Fabrique la bande-son à partir des explosions calculées : le rythme vient de la mécanique."""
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

    for e in plan["evenements"]:
        r = e["tr_min"]
        le = lenteur(r)
        k = boum(r, e["force"], le)
        i = int(e["entendu"] * SR)
        j = min(N, i + len(k))
        if i < N:
            moteur[i:j] += k[: j - i]
        # tic mécanique (allumage, à l'heure) : bien audible au ralenti
        niv = 0.18 * le + 0.02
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
    env = np.sqrt(np.convolve(moteur ** 2, np.ones(w) / w, mode="same")) + 1e-4
    env = np.maximum(env, np.percentile(env, 60) * 0.3)
    cible = 0.16 + 0.12 * (1 - lent_s)
    moteur *= np.clip(cible / env, 0.1, 10)

    # Réverbe (pièce), surtout présente au ralenti
    ir_t = np.arange(int(1.4 * SR)) / SR
    ir = passe_bas(rng.standard_normal(len(ir_t)), 3000) * np.exp(-ir_t / 0.35)
    ir /= np.sqrt(np.sum(ir ** 2))
    rev = fftconvolve(moteur * lent_s, ir)[:N] * 0.35

    mix = moteur + rev + meca

    # Souffles aux changements de vitesse + impact grave au retour à la vitesse réelle
    prec = None
    for s in plan["scenes"]:
        if prec is not None and abs(np.log(s["tr_min"] / prec)) > 0.3:
            i = int(max(0, s["debut"] - 0.35) * SR)
            n = int(0.8 * SR)
            env = np.sin(np.linspace(0, np.pi, n)) ** 2
            w = passe_bande(rng.standard_normal(n), 300, 4000) * env * 0.12
            mix[i:i + n] += w[: N - i]
            if s["tr_min"] >= r_max * 0.99:
                i = int(s["debut"] * SR)
                n = int(1.5 * SR)
                t = np.arange(n) / SR
                sub = np.sin(2 * np.pi * (38 + 30 * np.exp(-t / 0.08)) * t) * np.exp(-t / 0.5) * 0.7
                mix[i:i + n] += sub[: N - i]
        prec = s["tr_min"]

    mix = passe_haut(mix, 28)
    mix = passe_bas(mix, 6000)
    mix /= np.percentile(np.abs(mix), 99.7) + 1e-9
    mix = np.tanh(mix * 0.9) * 0.89
    fin = int(duree * SR)
    mix = mix[:fin]
    f = int(0.25 * SR)
    mix[-f:] *= np.linspace(1, 0, f)
    wavfile.write(chemin, SR, (mix * 32767).astype(np.int16))
