#!/usr/bin/env python3
"""Build the stickman motion preview page (intro, faces, interaction scenes, move library,
frame-by-frame viewer) into a folder ready to publish as an artifact.

  python3 -I bin/motion_preview.py <out_dir>

Writes index.html, stickman.js, library.json and pen.json side by side; the page fetches the
JSON files by relative URL. Publish index.html with the other three as supporting files.
"""
import os
import shutil
import sys

SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main(out):
    os.makedirs(out, exist_ok=True)
    shutil.copy(os.path.join(SKILL, 'engine', 'motion-preview.html'), os.path.join(out, 'index.html'))
    shutil.copy(os.path.join(SKILL, 'engine', 'stickman.js'), os.path.join(out, 'stickman.js'))
    shutil.copy(os.path.join(SKILL, 'motion', 'library.json'), os.path.join(out, 'library.json'))
    shutil.copy(os.path.join(SKILL, 'motion', 'pen-readability.json'), os.path.join(out, 'pen.json'))
    for f in ('index.html', 'stickman.js', 'library.json', 'pen.json'):
        print(f'{os.path.join(out, f)}  {os.path.getsize(os.path.join(out, f)) / 1024:.0f} KB')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(__doc__); sys.exit(2)
    main(sys.argv[1])
