# Motion and pen-font credits

## Motion: CMU Graphics Lab Motion Capture Database
`library.json` is built from clips of the CMU Graphics Lab Motion Capture Database
(http://mocap.cs.cmu.edu), retargeted onto the stickman skeleton by `bin/mocap.py`.
BVH conversion by B. Hahne; files fetched from the public mirror
https://github.com/sfd158/cmu-mocap. The clip behind each move is listed in `moves.json`.

The database's terms (READMEFIRST.txt): "Use this data! This data is free for use in research
and commercial projects worldwide." CMU asks, optionally, for this acknowledgment:
"The data used in this project was obtained from mocap.cs.cmu.edu. The database was created
with funding from NSF EIA-0196217."

## Pen font: EMS Readability
`pen-readability.json` is converted by `bin/penfont.py` from the single-line SVG font
EMS Readability by Sheldon B. Michaels (SVG conversion by Windell H. Oskay), a derivative of
Source Sans Pro Light by Paul D. Hunt, Adobe. SIL Open Font License 1.1
(https://openfontlicense.org). Taken from the hersheytext npm package (MIT,
https://github.com/techninja/hersheytextjs).
