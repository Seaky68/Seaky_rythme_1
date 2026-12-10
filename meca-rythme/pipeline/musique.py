"""Ambiance sonore « moteur musical », dans l'esprit de la vidéo de référence (pas de batterie ni de mélodie) :

- une nappe continue faite des harmoniques du moteur (fondamentale 55 Hz au ralenti, qui monte à 110 Hz
  à vitesse réelle : 110 explosions/s = 110 Hz = un La). La nappe monte donc avec la vitesse ;
- chaque explosion au ralenti est un « vroap » : un paquet d'harmoniques dont la hauteur grimpe vite,
  plus grave et plus faible côté tuyau long ;
- un sifflement de distribution qui glisse à vitesse réelle ;
- un gros impact final suivi d'un silence.
"""
import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
rng = np.random.default_rng(5)


def filtre(x, fc, typ="low", ordre=2):
    return sosfilt(butter(ordre, fc, typ, fs=SR, output="sos"), x)


def ajoute(buf, t, son, g=1.0):
    i = int(t * SR)
    if i >= len(buf) or i + len(son) <= 0:
        return
    j = min(len(buf), i + len(son))
    buf[max(0, i):j] += son[max(0, -i): j - i] * g


def poids_harmonique(f):
    # pente douce + « formants » métalliques (bosses vers 260, 520 et 800 Hz, comme dans la référence)
    p = (f / 55.0) ** -0.75
    for c, l, g in ((262, 60, 1.6), (520, 90, 1.0), (800, 140, 0.6)):
        p += g * (55 / c) ** 0.75 * np.exp(-0.5 * ((f - c) / l) ** 2)
    return p


def vroap(force, long_):
    """Une explosion au ralenti : harmoniques qui montent vite en hauteur."""
    T = 0.42
    n = int(T * SR)
    t = np.arange(n) / SR
    f_dep, f_arr = (62, 170) if long_ else (80, 235)
    u = np.minimum(1, t / 0.3)
    f0 = f_dep * (f_arr / f_dep) ** (u ** 0.8)
    ph = 2 * np.pi * np.cumsum(f0) / SR
    s = np.zeros(n)
    for k in range(1, 26):
        if k * f_arr > 3500:
            break
        s += np.sin(k * ph + k * 0.7) * poids_harmonique(k * f0)
    env = np.minimum(1, t / 0.025) * np.exp(-np.maximum(0, t - 0.06) / 0.11)
    grain = 1 + 0.35 * filtre(rng.standard_normal(n), 60)  # un peu de rugosité
    return s * env * grain * force


def impact():
    n = int(2.2 * SR)
    t = np.arange(n) / SR
    f = 32 + 70 * np.exp(-t / 0.05)
    corps = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.6)
    bruit = filtre(rng.standard_normal(n), 2500) * np.exp(-t / 0.12) * 0.5
    metal = sum(np.sin(2 * np.pi * fr * t) * np.exp(-t / d) * g
                for fr, d, g in ((523, 0.9, 0.18), (787, 0.7, 0.12), (1046, 0.5, 0.08)))
    return corps + bruit + metal


def fabriquer_ambiance(plan, courbes, N, nappe_g=1.0):
    """Renvoie (nappe et effets, enveloppe de coupure finale pour le moteur)."""
    temps, rpm, theta = courbes
    sc = plan["scenes"]
    r_max = max(s["tr_min"] for s in sc)
    r_lent = min(s["tr_min"] for s in sc)
    ts = np.arange(N) / SR
    r_s = np.interp(ts, temps, rpm)
    th_s = np.interp(ts, temps, theta)
    vit = np.clip(np.log(r_s / r_lent) / np.log(r_max / r_lent), 0, 1)  # 0 = ralenti, 1 = réel

    # Nappe d'harmoniques : 55 Hz au ralenti -> 110 Hz à vitesse réelle
    f0 = 55 * 2 ** vit
    ph = 2 * np.pi * np.cumsum(f0) / SR
    nappe = np.zeros(N)
    for k in range(1, 40):
        # harmoniques légèrement désaccordées et qui respirent chacune à leur rythme : une nappe, pas un buzz
        desac = 1 + rng.normal(0, 0.0025)
        derive = 1 + 0.35 * np.sin(2 * np.pi * rng.uniform(0.07, 0.35) * ts + rng.uniform(0, 6.3))
        nappe += np.sin(k * desac * ph + rng.uniform(0, 6.3)) * poids_harmonique(k * f0) * derive * (k * f0 < 4500)
    # respiration lente calée sur le cycle moteur, plus présente à vitesse réelle
    nappe *= 1 + 0.18 * np.sin(np.radians(th_s) / 2)
    nappe *= (0.03 + 0.10 * vit) * nappe_g
    sortie = nappe.copy()

    # Explosions « vroap » au ralenti (et pendant le début de l'accélération)
    for e in plan["evenements"]:
        cad = e["tr_min"] / 30
        if cad > 12:
            continue
        g = np.clip((12 - cad) / 6, 0, 1)
        pass  # les explosions au ralenti sont maintenant la basse techno (voir son.py)

    # Sifflement de distribution qui glisse à vitesse réelle
    siff_f = 880 * (1 + 0.04 * np.sin(ts * 0.9)) * 2 ** (vit - 1)
    siff = np.sin(2 * np.pi * np.cumsum(siff_f) / SR) * 0.035 * vit ** 3
    sortie += siff

    # Impact final, puis silence : au début de la dernière scène
    coupe = np.ones(N)
    t_fin = sc[-1]["debut"] + 0.15
    ajoute(sortie, t_fin, impact(), 0.75)
    i = int(t_fin * SR)
    n = int(0.06 * SR)
    coupe[i:i + n] = np.linspace(1, 0.0, min(n, N - i))
    coupe[i + n:] = 0
    nappe_fin = np.ones(N)
    nappe_fin[i:] = 0
    # la nappe et le sifflement s'arrêtent net avec l'impact
    sortie = sortie - (nappe + siff) * (1 - nappe_fin)
    return sortie, coupe
