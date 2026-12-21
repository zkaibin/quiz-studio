"""Rebuild the shared Arena Clash fighters into assets/realm/cast.

The five overlapping heroes use the Realm Quest GLBs. Goku and Nezha are
built by scripts/build-duo.py. This script does not write per-game copies
or the retired Arena-only roster.
"""
from pathlib import Path
import subprocess, sys

root = Path(__file__).resolve().parents[1]
shared = ('ren_kai', 'kael_voss', 'mira_sol', 'orin_quill', 'vesper_lane')
for cast_id in shared:
    subprocess.run(
        [sys.executable, root / 'scripts/build-realm-cast.py', '--only', cast_id],
        cwd=root,
        check=True,
    )
