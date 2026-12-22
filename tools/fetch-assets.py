#!/usr/bin/env python3
"""Fetch Poly Haven CC0 glTF assets (1k) into assets/_raw/<asset>/.

Poly Haven assets are CC0 (public domain, no attribution required).
Uses the public API: https://api.polyhaven.com/files/<id>
"""
import json
import os
import sys
import urllib.request

ASSETS = [
    "GothicBed_01",
    "ClassicNightstand_01",
    "wooden_table_02",
    "vintage_wooden_drawer_01",
    "dining_chair_02",
    "wooden_bookshelf_worn",
    "Lantern_01",
    "desk_lamp_arm_01",
    "throw_pillows_01",
    "potted_plant_02",
    "ceramic_vase_01",
]
RES = "1k"
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "_raw")
UA = {"User-Agent": "Mozilla/5.0 (compatible; room3d-asset-fetcher)"}


def get_json(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode())


def fetch(url, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=180) as r, open(dest, "wb") as f:
        f.write(r.read())
    return os.path.getsize(dest)


def main():
    only = sys.argv[1:] or ASSETS
    grand = 0
    for asset in only:
        print(f"\n### {asset}")
        try:
            files = get_json(f"https://api.polyhaven.com/files/{asset}")
            gltf = files["gltf"][RES]["gltf"]
        except Exception as e:
            print(f"  FAIL api: {e}")
            continue
        outdir = os.path.join(ROOT, asset)
        total = 0
        jobs = [(gltf["url"], os.path.basename(gltf["url"]))]
        for rel in gltf.get("include", {}):
            jobs.append((gltf["include"][rel]["url"], rel))
        for url, rel in jobs:
            dest = os.path.join(outdir, rel)
            try:
                size = fetch(url, dest)
                total += size
                print(f"  {rel[:56]:56s} {size/1024:7.0f} KB")
            except Exception as e:
                print(f"  FAIL {rel}: {e}")
        grand += total
        print(f"  -> {total/1024:.0f} KB")
    print(f"\nTOTAL raw: {grand/1024/1024:.2f} MB")


if __name__ == "__main__":
    main()
