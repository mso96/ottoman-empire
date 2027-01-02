# Building the court

```
./setup.sh                    # once: Blender add-on (MPFB), CC0 body packs, Met Museum textiles, Python venv
./build.sh cellat             # one person, all stages; writes public/models/cellat.glb
./build.sh cellat dress move  # only some stages
```

Needs Blender 5.2 in /Applications. Work files, check renders (`<who>_mv_*.png`) and logs go to `$SARAY_WORK` (default `~/Library/Caches/saray-people`).

| Stage | What it does |
| --- | --- |
| `body` | MakeHuman body, face shapes and Mixamo-named skeleton |
| `drape` | cuts two robes from the body's suit surface and drops them with cloth simulation as the arms come down |
| `dress` | beard, turban, sash, fur or trim, slippers or boots, what they carry; textures; skin weights |
| `move` | idle, talk, bow, walk (`work` for the Kâtip, `execute` for the Cellat); exports the GLB |

- `people.py`: who is who (age, build, face, cloth, headgear, beard). Add a person here, their props in `props.py` and their hand positions in `motion.py`.
- `page.jpg`: the Kâtip's page, a couplet by Sultan Süleyman (Muhibbi). His pen is seated in his fingers by `writing_hand` in `motion.py`.
- `condemned.py`: the man at the block, a still pose cut into body and head. Run it with `BLENDER_USER_RESOURCES=$SARAY_WORK/bl blender -b --python condemned.py -- <out.glb>`.
- `../lighten.mjs` makes what comes out of Blender light enough for a page that draws twelve people sixty times a second (a courtier's 98,000 triangles become about 49,000, a door guard's 76,000 about 18,000). `build.sh` runs it at the end; run it by hand after `condemned.py` and after adding anything to `public/props` or `public/tex2k`. What it has been through carries a mark and is left alone.
- The Cellat's blade lands at frame 35 of `execute` (1.42 s); `execute()` in `src/controller.ts` relies on it.

`../drive.mjs` opens the running app in headless Chrome, runs steps and takes screenshots.
