#!/usr/bin/env python3
"""Create a new video folder in the workspace.

    python bin/new.py <slug> [--work shorts-work]

Makes <work>/NNN-<slug>/ with a concept.md stub and prints the path. The workspace is kept out of
git (it holds audio and renders).
"""
import argparse, os, re

ap = argparse.ArgumentParser()
ap.add_argument("slug")
ap.add_argument("--work", default=os.environ.get("SHORTS_WORK", "shorts-work"))
a = ap.parse_args()
os.makedirs(a.work, exist_ok=True)
nums = [int(m.group(1)) for d in os.listdir(a.work) if (m := re.match(r"(\d{3})-", d))]
slug = re.sub(r"[^a-z0-9]+", "-", a.slug.lower()).strip("-")
vd = os.path.join(a.work, f"{(max(nums) + 1 if nums else 1):03d}-{slug}")
os.makedirs(os.path.join(vd, "assets"), exist_ok=True)
with open(os.path.join(vd, "concept.md"), "w") as f:
    f.write(f"# {a.slug}\n\nConcept from the user:\n\n> \n\nFacts gathered (with sources):\n\n- \n")
print(vd)
