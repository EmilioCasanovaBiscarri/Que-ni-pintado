#!/usr/bin/env python3
"""Descarga de Wikimedia Commons las imágenes de data/cuadros.json.

Uso, desde la carpeta del proyecto:

    python3 herramientas/descargar-cuadros.py            # solo las que faltan
    python3 herramientas/descargar-cuadros.py --todas    # vuelve a descargarlas todas
    python3 herramientas/descargar-cuadros.py goya-cometa sorolla-vela   # solo esas

Para cada cuadro pide a Commons una copia de 1280 px de ancho, la reduce a 1200 px
de lado mayor (con `sips`, que viene con macOS) y la guarda en la ruta de «archivo».
Después corrige el campo «orientacion» de data/cuadros.json según las medidas reales.
Solo usa la biblioteca estándar de Python.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATOS = os.path.join(RAIZ, "data", "cuadros.json")
AGENTE = "QueNiPintado/1.0 (juego educativo sin animo de lucro)"
LADO_MAYOR = 1200


def pedir(url):
    """Descarga una URL con reintentos si Commons pide calma (error 429)."""
    req = urllib.request.Request(url, headers={"User-Agent": AGENTE})
    for intento in range(6):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503):
                raise
            espera = 15 * (intento + 1)
            print(f"   Commons pide esperar; reintento en {espera} s…")
            time.sleep(espera)
    raise RuntimeError("Commons no responde; pruebe más tarde.")


def info_commons(fuente):
    titulo = urllib.parse.unquote(fuente.split("/wiki/", 1)[1]).replace("_", " ")
    params = {
        "action": "query", "format": "json", "titles": titulo, "prop": "imageinfo",
        "iiprop": "url|size", "iiurlwidth": "1280",
    }
    datos = json.loads(pedir("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params)))
    pagina = next(iter(datos["query"]["pages"].values()))
    if "imageinfo" not in pagina:
        raise RuntimeError(f"No existe en Commons: {titulo}")
    ii = pagina["imageinfo"][0]
    return ii.get("thumburl") or ii["url"]


def medidas(ruta):
    """Ancho y alto de la imagen, con sips (macOS)."""
    salida = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", ruta],
                            capture_output=True, text=True, check=True).stdout
    valores = {}
    for linea in salida.splitlines():
        partes = linea.strip().split(": ")
        if len(partes) == 2 and partes[0] in ("pixelWidth", "pixelHeight"):
            valores[partes[0]] = int(partes[1])
    return valores["pixelWidth"], valores["pixelHeight"]


def main():
    args = sys.argv[1:]
    todas = "--todas" in args
    elegidos = {a for a in args if not a.startswith("--")}
    hay_sips = shutil.which("sips") is not None
    if not hay_sips:
        print("Aviso: no se encuentra `sips` (solo existe en macOS). Las imágenes se guardarán a 1280 px sin reducir.")

    with open(DATOS, encoding="utf-8") as f:
        datos = json.load(f)

    cambios = False
    for c in datos["cuadros"]:
        if elegidos and c["id"] not in elegidos:
            continue
        destino = os.path.join(RAIZ, c["archivo"])
        if os.path.exists(destino) and not todas and not elegidos:
            continue
        print(f"· {c['id']}")
        url = info_commons(c["fuente"])
        contenido = pedir(url)
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
            tmp.write(contenido)
        if hay_sips:
            subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "78",
                            "-Z", str(LADO_MAYOR), tmp.name, "--out", destino],
                           capture_output=True, check=True)
            os.unlink(tmp.name)
            ancho, alto = medidas(destino)
            orientacion = "horizontal" if ancho >= alto else "vertical"
            print(f"   {ancho}×{alto} ({orientacion}), {os.path.getsize(destino) // 1024} KB")
            if c.get("orientacion") != orientacion:
                print(f"   Orientación corregida: {c.get('orientacion')} → {orientacion}")
                c["orientacion"] = orientacion
                cambios = True
        else:
            shutil.move(tmp.name, destino)
        time.sleep(2)  # sin prisas, para no saturar Commons

    if cambios:
        with open(DATOS, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print("data/cuadros.json actualizado.")
    print("Listo.")


if __name__ == "__main__":
    main()
