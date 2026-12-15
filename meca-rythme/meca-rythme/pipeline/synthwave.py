"""Musique synthwave / cyberpunk calée sur le moteur (stéréo).

- 120 BPM : au ralenti (60 tr/min), 2 explosions par seconde = 1 temps chacune. La grosse caisse tombe pile sur
  l'allumage, le « vroap » du tuyau long arrive après : le moteur swingue par-dessus le beat.
- 1 mesure = 1 cycle moteur (2 tours). Grille d'accords La mineur : Am - F - C - G.
- Les couches arrivent une par une pendant le ralenti, l'accélération fait monter la tension (montée filtrée,
  roulement), le retour à vitesse réelle lâche tout (gros synthés, caisse claire « gated » années 80, lead).
- Tuyaux égaux : musique étouffée. Impact final : tout coupe.
"""
import numpy as np
from scipy.signal import butter, sosfilt, sosfilt_zi, fftconvolve

SR = 48000
rng = np.random.default_rng(84)
TEMPS = 0.5  # 120 BPM
GRILLE = [(45, 0), (41, 1), (48, 1), (43, 1)]  # fondamentale MIDI (basse), 0 = mineur / 1 = majeur
LEAD = [  # (temps dans la boucle de 4 mesures, durée en temps, note MIDI)
    (0, 1.5, 76), (1.5, 0.5, 74), (2, 2, 72), (4, 1, 72), (5, 1, 74), (6, 2, 76),
    (8, 1.5, 79), (9.5, 0.5, 76), (10, 2, 74), (12, 1, 72), (13, 1, 74), (14, 2, 71),
]


def hz(m):
    return 440.0 * 2 ** ((np.asarray(m, dtype=float) - 69) / 12)


def accord(k):
    r, maj = GRILLE[k % 4]
    return [r + 12, r + 12 + (4 if maj else 3), r + 19]


def blep(ph, dt):
    out = np.zeros_like(ph)
    a = ph < dt
    x = ph[a] / dt[a]
    out[a] = 2 * x - x * x - 1
    b = ph > 1 - dt
    x = (ph[b] - 1) / dt[b]
    out[b] = x * x + 2 * x + 1
    return out


def scie(f, n, phase0=0.0):
    f = np.broadcast_to(np.asarray(f, dtype=float), (n,))
    dt = f / SR
    ph = (phase0 + np.cumsum(dt)) % 1.0
    return 2 * ph - 1 - blep(ph, dt)


def carre(f, n):
    f = np.broadcast_to(np.asarray(f, dtype=float), (n,))
    dt = f / SR
    ph = np.cumsum(dt) % 1.0
    ph2 = (ph + 0.5) % 1.0
    return (2 * ph - 1 - blep(ph, dt)) - (2 * ph2 - 1 - blep(ph2, dt))


def passe_bas_variable(x, fc, bloc=1024, q=0.9):
    """Filtre passe-bas dont la fréquence change au cours du temps (par blocs, état conservé)."""
    y = np.zeros_like(x)
    zi = None
    for i in range(0, len(x), bloc):
        c = float(np.clip(fc[min(i, len(fc) - 1)], 40, SR * 0.45))
        sos = butter(2, c, "low", fs=SR, output="sos")
        if zi is None:
            zi = sosfilt_zi(sos) * 0
        y[i:i + bloc], zi = sosfilt(sos, x[i:i + bloc], zi=zi)
    return y


def filtre(x, fc, typ="low", ordre=2):
    return sosfilt(butter(ordre, fc, typ, fs=SR, output="sos"), x)


def ajoute(buf, t, son, g=1.0):
    i = int(round(t * SR))
    if i >= buf.shape[-1] or i + son.shape[-1] <= 0:
        return
    j = min(buf.shape[-1], i + son.shape[-1])
    buf[..., max(0, i):j] += son[..., max(0, -i): j - i] * g


def enveloppe(n, a, d, s, r_):
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    rel = int(r_ * SR)
    if rel > 0 and rel < n:
        e[-rel:] *= np.linspace(1, 0, rel)
    return e


def reverbe(dur, decroissance, graine):
    g = np.random.default_rng(graine)
    t = np.arange(int(dur * SR)) / SR
    ir = filtre(g.standard_normal(len(t)), 6000) * np.exp(-t / decroissance)
    return ir / np.sqrt(np.sum(ir ** 2))


IR_L = reverbe(3.0, 0.7, 1)
IR_R = reverbe(3.0, 0.7, 2)


def stereo_reverb(x, mix):
    l = fftconvolve(x, IR_L)[: len(x)]
    r = fftconvolve(x, IR_R)[: len(x)]
    return np.stack([x + l * mix, x + r * mix])


# ---------- instruments ----------

def grosse_caisse():
    n = int(0.4 * SR)
    t = np.arange(n) / SR
    f = 48 + 140 * np.exp(-t / 0.025)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22)
    clic = filtre(rng.standard_normal(n), 3000, "high") * np.exp(-t / 0.003) * 0.3
    return np.tanh((s + clic) * 1.6)


def caisse_gated():
    """Caisse claire années 80 : grosse réverbe coupée net."""
    n = int(0.42 * SR)
    t = np.arange(n) / SR
    corps = np.sin(2 * np.pi * 185 * t) * np.exp(-t / 0.06) * 0.7
    bruit = filtre(rng.standard_normal(n), [900, 7000], "band") * np.exp(-t / 0.09)
    s = corps + bruit * 1.4
    rev = filtre(fftconvolve(s, reverbe(0.4, 0.5, 9))[:n], 5000) * 0.9
    porte = np.where(t < 0.22, 1.0, np.maximum(0, 1 - (t - 0.22) / 0.03))
    return (s + rev) * porte


def charley(ouvert=False):
    n = int((0.25 if ouvert else 0.06) * SR)
    t = np.arange(n) / SR
    return filtre(rng.standard_normal(n), 8000, "high") * np.exp(-t / (0.08 if ouvert else 0.015))


def crash():
    n = int(2.5 * SR)
    t = np.arange(n) / SR
    return filtre(rng.standard_normal(n), 4500, "high") * np.exp(-t / 0.8) * 0.6


# ---------- assemblage ----------

def fabriquer_synthwave(plan, N, t_coupe):
    sc = plan["scenes"]
    ev = plan["evenements"]
    duree = plan["duree"]
    r_max = max(s["tr_min"] for s in sc)
    r_lent = min(s["tr_min"] for s in sc)
    lentes = [s for s in sc if s["tr_min"] <= r_lent * 1.01]
    debut_lent = lentes[1]["debut"] if len(lentes) > 1 else lentes[0]["debut"]
    fin_lent = lentes[-1]["fin"]
    acc = [s for s in sc if r_lent * 1.01 < s["tr_min"] < r_max * 0.99 and s["debut"] >= fin_lent - 0.01]
    fin_acc = acc[-1]["fin"] if acc else fin_lent
    egal = [(s["debut"], s["fin"]) for s in sc if s["tuyaux_egaux"]]

    # La grille démarre sur un allumage du cylindre 1 (= temps 1 de la mesure)
    # La grille démarre sur le son ENTENDU du cylindre 1 : le beat colle à ce qu'on entend du moteur
    t0 = plan.get("ancre_grille") or debut_lent
    while t0 - 4 * TEMPS * 2 > 0:  # on recule de 2 mesures en 2 mesures pour couvrir l'intro
        t0 -= 8 * TEMPS
    nb_temps = int((duree - t0) / TEMPS) + 2
    temps = [t0 + i * TEMPS for i in range(nb_temps)]

    def phase(t):
        if t < debut_lent - 0.05:
            return "intro"
        if t < fin_lent - 0.05:
            return "lent"
        if t < fin_acc - 0.05:
            return "monte"
        if t >= t_coupe:
            return "fin"
        return "drop"

    def mesure_lente(t):  # nombre de mesures depuis le début du ralenti
        return int((t - debut_lent + 0.05) // (4 * TEMPS))

    pad = np.zeros(N)
    basse = np.zeros(N)
    arp = np.zeros(N)
    lead = np.zeros(N)
    batt = np.zeros(N)
    side = np.ones(N)  # « pompe » de la grosse caisse

    for i, t in enumerate(temps):
        ph = phase(t)
        if ph == "fin":
            break
        k = (i // 4)  # numéro de mesure
        tps = i % 4
        ml = mesure_lente(t)
        dans_egal = any(a <= t < b for a, b in egal)

        # nappe : une par mesure
        if tps == 0:
            n = int((4 * TEMPS + 0.4) * SR)
            f_notes = accord(k)
            s = np.zeros(n)
            for m in f_notes:
                for d in (-0.12, -0.04, 0.05, 0.11):
                    s += scie(hz(m + d) * np.ones(n), n, rng.uniform())
            s *= enveloppe(n, 0.25, 1.0, 0.8, 0.4) / 12
            ajoute(pad, t, s)

        # basse : croches en octaves (au ralenti, c'est le moteur qui fait la basse)
        if ph == "drop":
            r = GRILLE[k % 4][0]
            for j, dm in enumerate((0, 12)):
                n = int(TEMPS / 2 * 0.9 * SR)
                s = scie(hz(r - 12 + dm), n) * enveloppe(n, 0.003, 0.08, 0.5, 0.02)
                ajoute(basse, t + j * TEMPS / 2, s)

        # arpège en doubles croches (à partir de 2 mesures de ralenti)
        if (ph == "lent" and ml >= 2) or ph == "drop":
            notes = accord(k) + [accord(k)[0] + 12]
            motif = [0, 1, 2, 3, 2, 1, 2, 3]
            for j in range(4):
                m = notes[motif[(tps * 4 + j) % 8]] + 12
                n = int(TEMPS / 4 * SR)
                s = carre(hz(m), n) * enveloppe(n, 0.002, 0.05, 0.15, 0.01) * 0.5
                ajoute(arp, t + j * TEMPS / 4, s)

        # batterie
        kick = ph == "drop"
        if kick:
            ajoute(batt, t, grosse_caisse(), 0.9)
            n = int(0.35 * SR)
            i0 = int(t * SR)
            tt = np.arange(min(n, N - i0)) / SR
            side[i0:i0 + len(tt)] = np.minimum(side[i0:i0 + len(tt)], 1 - 0.65 * np.exp(-tt / 0.09))
        if ((ph == "lent" and ml >= 6) or ph == "drop") and tps in (1, 3) and not dans_egal:
            ajoute(batt, t, caisse_gated(), 0.28)
        if (ph == "lent" and ml >= 6) or ph == "drop":
            ajoute(batt, t + TEMPS / 2, charley(ouvert=(tps == 3)), 0.22)
            ajoute(batt, t + TEMPS / 4, charley(), 0.09)
            ajoute(batt, t + 3 * TEMPS / 4, charley(), 0.09)

    # Lead : au ralenti à partir de 8 mesures, et pendant le drop
    def jouer_lead(debut, fin, g):
        boucle = 16 * TEMPS
        # on cale la boucle sur la grille
        b0 = t0 + np.ceil((debut - t0) / (4 * TEMPS) - 1e-6) * 4 * TEMPS
        t = b0
        while t < fin:
            for (p, d, m) in LEAD:
                ts = t + p * TEMPS
                if ts >= fin or ts < debut:
                    continue
                n = int(d * TEMPS * SR)
                tt = np.arange(n) / SR
                vib = 1 + 0.006 * np.sin(2 * np.pi * 5.5 * tt) * np.minimum(1, tt / 0.3)
                f = hz(m) * vib
                s = (scie(f, n) * 0.6 + carre(f * 1.003, n) * 0.4) * enveloppe(n, 0.02, 0.3, 0.7, 0.06)
                ajoute(lead, ts, s * g)
            t += boucle

    jouer_lead(debut_lent + 8 * 4 * TEMPS, fin_lent, 0.8)
    jouer_lead(fin_acc, t_coupe, 1.0)

    # Filtres : tout s'ouvre petit à petit pendant le ralenti, monte à fond pendant l'accélération
    ts = np.arange(N) / SR
    ouverture = np.interp(ts, [0, debut_lent, fin_lent, fin_acc, fin_acc + 0.01, duree + 1],
                          [500, 600, 2600, 9000, 5500, 5500])
    for a, b in egal:  # tuyaux égaux : étouffé
        m = (ts >= a) & (ts < b)
        ouverture[m] = 450
    pad = passe_bas_variable(pad, ouverture)
    basse = passe_bas_variable(basse, ouverture * 0.25 + 200)
    arp = passe_bas_variable(arp, ouverture * 0.8)
    lead = filtre(lead, 5000)

    # Écho pour l'arpège et le lead (croche pointée)
    def echo(x, d=0.375, fb=0.38, n=4):
        y = x.copy()
        k = int(d * SR)
        for i in range(1, n + 1):
            y[k * i:] += x[: N - k * i] * fb ** i
        return y

    arp = echo(arp)
    lead = echo(lead, fb=0.25, n=3)

    # Montée pendant l'accélération : bruit qui s'ouvre + roulement sur chaque explosion
    effets = np.zeros(N)
    if fin_acc > fin_lent:
        n = int((fin_acc - fin_lent) * SR)
        u = np.linspace(0, 1, n)
        bruit = rng.standard_normal(n) * u ** 2
        montee = passe_bas_variable(bruit, 300 + 9000 * u ** 2) * 0.35
        ajoute(effets, fin_lent, montee)
        for e in ev:
            if fin_lent <= e["entendu"] < fin_acc - 0.05:
                u_ = (e["entendu"] - fin_lent) / (fin_acc - fin_lent)
                ajoute(batt, e["entendu"], caisse_gated()[: int(0.08 * SR)], 0.08 + 0.35 * u_ ** 2)
    ajoute(effets, fin_acc, crash(), 0.6)
    ajoute(effets, fin_acc, grosse_caisse(), 1.1)

    # Pompe sur les synthés
    pad *= side
    basse *= side
    arp *= 0.6 + 0.4 * side

    # Stéréo : nappe et écho élargis
    pad_st = stereo_reverb(pad, 0.5)
    arp_st = np.stack([arp * 0.75 + np.roll(arp, int(0.011 * SR)) * 0.25, arp * 0.25 + np.roll(arp, int(0.017 * SR)) * 0.75])
    arp_st = arp_st + np.stack([fftconvolve(arp, IR_L)[:N], fftconvolve(arp, IR_R)[:N]]) * 0.25
    lead_st = stereo_reverb(lead, 0.35)
    mono = basse * 0.30 + batt * 0.5 + effets * 0.5
    out = pad_st * 0.55 + arp_st * 0.16 + lead_st * 0.17 + np.stack([mono, mono])

    # Tuyaux égaux : moins fort aussi
    for a, b in egal:
        i, j = int(a * SR), int(b * SR)
        out[:, i:j] *= 0.55
    # Coupure nette à l'impact final
    i = int(t_coupe * SR)
    out[:, i:] = 0
    return out
