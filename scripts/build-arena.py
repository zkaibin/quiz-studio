"""From quiz-studio run python scripts/build-arena.py with numpy, scipy and Blender.
Use BLENDER to override the Blender executable path."""
from pathlib import Path
import json, os, subprocess, sys, tempfile
root=Path(__file__).resolve().parents[1]
# codename, cut, hair, cloth, trousers, trim, eyes, skin, height, build
profiles = """
ren_kai ponytail 352039 097e83 15223d ff6358 14cec5 f1ad80 1.78 runner
kael_voss undercut dceaff 3c3474 201832 f7b550 a26cff d59573 1.82 armor
soren_vale short 9b3842 293d68 273351 72e7fd 51cbef f4bc89 1.67 scarf
orin_quill long 13354e c66629 2c2837 ffd571 65ebd2 9c5c49 1.96 mantle
lior_ash bob 292945 a9324d 222142 eed7a7 ffc641 efb795 1.74 visor
vesper_lane bun 9b71db 242045 361f59 fe76ad f7baff b07981 1.65 crown
bram_holt short 562634 773341 242339 ffb85e e5803d bc7448 2.09 armor
mira_sol ponytail 26304c 5544a5 282345 6cf8bd 6cf8bd da876a 1.73 runner
pim_reed bun 223d45 66934b 143438 f2d680 4be1a6 ebb48a 1.54 scarf
cinder_holt undercut ba4828 273741 1d2336 ff773d ffad37 80473a 1.94 crown
puff_marsh bob ffa679 4659b6 353058 ffd785 393c88 f7b990 1.62 mantle
holt_frame short 677488 1a5363 152b40 81e7ed 9beefa 975c46 2.06 visor
"""
cast=[]
for line in profiles.strip().splitlines():
    key,style,hair,suit,pants,trim,eye,skin,h,kit=line.split()
    v=dict(figure='feminine' if key in ('mira_sol','vesper_lane') else 'masculine',
        hairStyle=style,hair=hair,outfit=suit,pants=pants,accent=trim,gloves=trim,
        boots=pants,eyeColor=eye,skin=skin,height=float(h),kit=kit)
    cast.append(dict(id=key,name=key.replace('_',' ').title(),visual=v))
with tempfile.TemporaryDirectory() as temp:
    tmp=Path(temp)
    (tmp/'data/realm').mkdir(parents=True)
    (tmp/'assets/realm').mkdir(parents=True)
    (tmp/'data/realm/avatars.json').write_text(json.dumps({'presets':cast}))
    subprocess.run([sys.executable,root/'scripts/build-realm-cast.py'],cwd=temp,check=True)
    subprocess.run([os.getenv('BLENDER','blender'),'-b','--python-exit-code','1','-P',
                    root/'scripts/arena-sculpt.py','--',tmp,root/'assets/arena'],check=True)
