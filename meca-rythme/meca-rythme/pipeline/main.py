"""Fabrique une vidéo « moteur au ralenti » et l'envoie sur Telegram.

Usage : python pipeline/main.py [--moteur boxer] [--sans-telegram] [--images 0-300]
"""
import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import requests

ICI = Path(__file__).resolve().parent
RACINE = ICI.parent
sys.path.insert(0, str(ICI))
import plan as planif  # noqa: E402
import son  # noqa: E402

MOTEURS = RACINE / "data" / "moteurs"
HISTORIQUE = RACINE / "data" / "historique.txt"
SORTIE = RACINE / "out"


def choisir_moteur(demande):
    if demande:
        return demande
    tous = sorted(p.stem for p in MOTEURS.glob("*.json"))
    faits = HISTORIQUE.read_text().split() if HISTORIQUE.exists() else []
    for m in tous:
        if m not in faits:
            return m
    # tous faits : on recommence par le plus ancien
    for m in faits:
        if m in tous:
            return m
    return tous[0]


def rendre(props, video, plage=None):
    cmd = ["npx", "remotion", "render", "src/index.ts", "Moteur", str(video),
           f"--props={props}", "--gl=swangle", "--codec=h264", "--crf=20",
           f"--concurrency={os.environ.get('CONCURRENCE') or 1}", "--log=error"]
    chrome = os.environ.get("CHROME")
    if chrome:
        cmd.append(f"--browser-executable={chrome}")
    if plage:
        cmd.append(f"--frames={plage}")
    print(" ".join(cmd), flush=True)
    subprocess.run(cmd, cwd=RACINE, check=True)


def envoyer_telegram(video, legende):
    jeton = os.environ.get("TELEGRAM_BOT_TOKEN")
    chat = os.environ.get("TELEGRAM_CHAT_ID")
    if not jeton or not chat:
        print("Pas de TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID : vidéo non envoyée.")
        return
    for essai in range(4):
        try:
            with open(video, "rb") as f:
                r = requests.post(f"https://api.telegram.org/bot{jeton}/sendVideo",
                                  data={"chat_id": chat, "caption": legende[:1000], "supports_streaming": "true",
                                        "width": 1080, "height": 1920},
                                  files={"video": f}, timeout=300)
            if r.ok:
                print("Vidéo envoyée sur Telegram.")
                return
            print("Telegram a refusé :", r.status_code, r.text[:300])
        except requests.RequestException as e:
            print("Telegram injoignable :", e)
        time.sleep(10 * (essai + 1))
    raise SystemExit("Échec de l'envoi Telegram.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--moteur", default=os.environ.get("MOTEUR") or "")
    ap.add_argument("--sans-telegram", action="store_true")
    ap.add_argument("--images", default="", help="plage d'images pour un essai rapide, ex. 0-120")
    a = ap.parse_args()

    nom = choisir_moteur(a.moteur.strip())
    moteur = json.loads((MOTEURS / f"{nom}.json").read_text())
    print(f"Moteur : {nom} — {moteur['titre']}", flush=True)

    SORTIE.mkdir(exist_ok=True)
    plan, courbes = planif.construire(moteur)
    son.fabriquer(plan, courbes, RACINE / "public" / "son.wav")
    plan["audio"] = "son.wav"
    props = SORTIE / "props.json"
    props.write_text(json.dumps({"plan": plan}))
    print(f"Plan : {plan['duree']:.1f} s, {plan['images']} images, {len(plan['evenements'])} explosions", flush=True)

    video = SORTIE / f"{nom}.mp4"
    t0 = time.time()
    rendre(props, video, a.images or None)
    print(f"Rendu terminé en {(time.time() - t0) / 60:.1f} min : {video}", flush=True)

    if not a.sans_telegram and not a.images:
        envoyer_telegram(video, moteur.get("legende_tiktok", moteur["titre"]))
    if not a.images:
        with open(HISTORIQUE, "a") as f:
            f.write(nom + "\n")


if __name__ == "__main__":
    main()
