"""Blender -b -P scripts/build-duo.py. Writes models beside ren_kai.glb and a Blender scene in cwd."""
import bpy as B,json,struct,sys
from pathlib import Path
from math import sin,cos,pi,sqrt
from mathutils import Vector
# Pass the player-provided profile with -- /path/to/Goku_anime_profile.webp.
ref=Path(sys.argv[-1]) if '--' in sys.argv else None
reuse='--realm-goku' in sys.argv
if not ref:raise SystemExit('Supply the original 1029x2037 WebP after -- to build the current Goku model.')
folder=Path(__file__).resolve().parents[1]/'assets/arena'
B.ops.wm.read_factory_settings(use_empty=True)
realm='--realm-nezha' in sys.argv
if realm:
    import tempfile
    image=B.data.images.load(str(ref))
    if tuple(image.size)!=(576,975):raise ValueError('Expected 576x975 portrait')
    # Embed just the rows used by the portrait and vest UVs.
    import numpy as np
    pixels=np.empty(576*975*4,dtype=np.float32)
    image.pixels.foreach_get(pixels)
    image=B.data.images.new('Portrait and vest',width=576,height=720,alpha=False)
    image.pixels.foreach_set(pixels[-576*720*4:])
    with tempfile.TemporaryDirectory() as directory:
        image.filepath_raw=str(Path(directory)/'portrait.png')
        image.file_format='PNG'
        image.save()
        texture=Path(image.filepath_raw).read_bytes()
    folder=folder.parent/'realm/cast'
elif reuse:
    # Retain the player-supplied atlas without requiring the full profile.
    data=(folder/'son_goku.glb').read_bytes()
    offset=20+int.from_bytes(data[12:16],'little')
    model=json.loads(data[20:offset])
    view=model['bufferViews'][model['images'][0]['bufferView']]
    start=offset+8+view['byteOffset']
    texture=data[start:start+view['byteLength']]
    folder=folder.parent/'realm/cast'
elif ref:
    import tempfile
    image=B.data.images.load(str(ref))
    if tuple(image.size)!=(1029,2037):raise ValueError('Expected 1029 x 2037 profile')
    with tempfile.TemporaryDirectory() as directory:
        atlas=Path(directory)/'profile.png'
        # Bake only the face, neck and gi UV island bounds into the GLB.
        import numpy as np
        pixels=np.empty(1029*2037*4,dtype=np.float32)
        image.pixels.foreach_get(pixels)
        region=pixels.reshape(2037,1029,4)[2037-918:2037-238,280:744].copy()
        image=B.data.images.new('Gi and face',width=464,height=680,alpha=False)
        image.pixels.foreach_set(region.ravel())
        image.filepath_raw=str(atlas)
        image.file_format='PNG'
        image.save()
        texture=atlas.read_bytes()
source=(folder/'ren_kai.glb').read_bytes()
end=20+int.from_bytes(source[12:16],'little')
ink='16131d';white='fff9ed';black='191820';shade='383744';gold='ffc23a';red='da233d';blue='114880';navy='142b56'
def rgb(c):
    return [round(255*((x/255+.055)/1.055)**2.4) for x in bytes.fromhex(c)]
def poly(c,*points):
    for i in range(1,len(points)-1):
        faces.append((len(V),len(V)+1,len(V)+2))
        V.extend((points[0],points[i],points[i+1]))
        C.extend([rgb(c)]*3)
def rings(c,rows,n=16):
    prev=None
    for y,w,d,*rest in rows:
        x,z=rest or (0,0)
        ring=[(x+w*sin(2*pi*j/n),y,z+d*cos(2*pi*j/n)) for j in range(n)]
        if prev:
            for j in range(n):poly(c,prev[j-1],prev[j],ring[j],ring[j-1])
        prev=ring
def oval(c,x,y,z,w,h,d,n=12):
    rings(c,[(y-h*cos(pi*j/8),w*sin(pi*j/8),d*sin(pi*j/8),x,z) for j in range(9)],n)
def tube(c,pts,radii,n=8):
    pts=list(map(Vector,pts));prev=None
    for j,(p,r) in enumerate(zip(pts,radii)):
        axis=(pts[min(j+1,len(pts)-1)]-pts[max(0,j-1)]).normalized()
        u=axis.cross(Vector((0,0,1)) if abs(axis.z)<.94 else Vector((0,1,0))).normalized()
        v=axis.cross(u)
        ring=[tuple(p+r*(u*cos(i*2*pi/n)+v*sin(i*2*pi/n))) for i in range(n)]
        if prev:
            for i in range(n):poly(c,prev[i-1],prev[i],ring[i],ring[i-1])
        prev=ring
def hoop(c,x,y,z,w,h,r,flat=False):
    pts=[(x+w*cos(i*pi/14),y+(0 if flat else h*sin(i*pi/14)),z+(h*sin(i*pi/14) if flat else 0)) for i in range(29)]
    tube(c,pts,[r]*len(pts),6)
def acc(rows,fmt):
    a=g['accessors'];views=g['bufferViews'];n=len(rows[0])
    raw=b''.join(struct.pack('<'+fmt*n,*row) for row in rows)
    views.append(dict(buffer=0,byteOffset=len(buf),byteLength=len(raw)))
    buf.extend(raw);buf.extend(bytes(-len(buf)%4))
    item=dict(bufferView=len(views)-1,type='VEC'+str(n),count=len(rows),componentType=5126 if fmt=='f' else 5121)
    if fmt=='f':item.update(min=list(map(min,zip(*rows))),max=list(map(max,zip(*rows))))
    else:item['normalized']=True
    a.append(item);return len(a)-1
def finish(name):
    # Use the Blender mesh coordinates as the source for each rigid joint.
    m=B.data.meshes.new(name);m.from_pydata([(x,-z,y) for x,y,z in V],[],faces);m.update()
    pos=acc([(v.co.x,v.co.z,-v.co.y) for v in m.vertices],'f')
    col=acc(C,'B')
    node=next(n for n in g['nodes'] if n['name']==name)
    node.pop('extras',None)
    g['meshes'][node['mesh']]=dict(name=name,primitives=[dict(attributes=dict(POSITION=pos,COLOR_0=col),material=0)])
    if UV:
        # A separate material for painted surfaces keeps vertex colors intact.
        prim=g['meshes'][node['mesh']]['primitives'][0]
        painted=sorted(UV)
        base=[i for i in range(len(V)) if i not in UV]
        prim['attributes']=dict(POSITION=acc([V[i] for i in base],'f'),COLOR_0=acc([C[i] for i in base],'B'))
        attr=dict(POSITION=acc([V[i] for i in painted],'f'),TEXCOORD_0=acc([UV[i] for i in painted],'f'))
        g['meshes'][node['mesh']]['primitives'].append(dict(attributes=attr,material=1))
        UV.clear()
    B.data.meshes.remove(m);V.clear();C.clear();faces.clear()
def export(key):
    # Only retain the new geometry and the arena's native animation tracks.
    refs=[]
    for clip in g['animations']:
        for sampler in clip['samplers']:refs.extend([(sampler,'input'),(sampler,'output')])
    for m in g['meshes']:
        for prim in m['primitives']:
            d=prim['attributes'];refs.extend((d,k) for k in d)
    new=bytearray();views=[];access=[];ids={}
    for d,k in refs:
        old=d[k]
        if old not in ids:
            a=g['accessors'][old];v=g['bufferViews'][a['bufferView']]
            off=v['byteOffset'];data=buf[off:off+v['byteLength']]
            v['byteOffset']=len(new);new.extend(data);new.extend(bytes(-len(new)%4))
            a['bufferView']=len(views);views.append(v);ids[old]=len(access);access.append(a)
        d[k]=ids[old]
    if realm or (hero and ref):
        g['images']=[dict(bufferView=len(views),mimeType='image/png')]
        views.append(dict(buffer=0,byteOffset=len(new),byteLength=len(texture)))
        new.extend(texture);new.extend(bytes(-len(new)%4))
        g['textures']=[dict(source=0)]
        g['materials'].append(dict(doubleSided=True,extensions={'KHR_materials_unlit':{}},
                                   pbrMetallicRoughness=dict(baseColorTexture=dict(index=0))))
    g.update(accessors=access,bufferViews=views,buffers=[dict(byteLength=len(new))])
    g['asset']['generator']='Blender / Arena Clash'
    raw=json.dumps(g,separators=(',',':')).encode();raw+=b' '*(-len(raw)%4)
    file=folder/(key+'.glb')
    file.write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(raw)+len(new)+28,len(raw),b'JSON')+raw+struct.pack('<I4s',len(new),b'BIN\0')+new)
    B.ops.object.select_all(action='DESELECT')
    B.ops.import_scene.gltf(filepath=str(file))
    for ob in B.context.selected_objects:
        if not ob.parent:ob.location.x=-.65 if hero else .65
# Pixel coordinates refer to the supplied 1029 x 2037 profile. Each section
# describes a real depth cross-section and a separate front UV interval.
def surface(rows, back, n=36):
    prev=None
    for y,w,d,z,u0,u1,v in rows:
        line=[]
        for i in range(n):
            a=2*pi*i/n
            x=w*sin(a)
            line.append(((x,y,z+d*cos(a)),((u0+u1)/2+(u1-u0)*sin(a)/2,v)))
        if prev:
            for i in range(n):
                pts=[prev[i-1],prev[i],line[i],line[i-1]]
                if cos(2*pi*(i-.5)/n)>0:patch(pts)
                else:poly(back,*(p for p,uv in pts))
        prev=line

def patch(pts):
    start=len(V)
    poly('ffffff',*(p for p,uv in pts))
    for i in range(1,len(pts)-1):
        for j in (0,i,i+1):
            u,v=pts[j][1]
            UV[start]=(u/576,v/720) if realm else ((u-280)/464,(v-238)/680)
            start+=1

def goku_head():
    # The chin, cheeks, temples and brow have different radii. Keep the grin
    # away from the side seam, and carry the jaw colour around to the nape.
    surface([(.007,.009,.012,.084,505,525,516),
             (.015,.033,.042,.061,487,541,507),
             (.039,.064,.077,.037,455,563,482),
             (.063,.082,.096,.025,449,575,459),
             (.092,.097,.108,.021,438,585,433),
             (.123,.107,.116,.014,433,594,403),
             (.161,.111,.12,.009,429,599,373),
             (.20,.114,.115,.008,411,603,338),
             (.248,.104,.097,.002,413,591,299),
             (.286,.066,.061,0,450,560,264)],skin,48)
    ears=len(V)
    for s in [-1,1]:
        oval(skin,s*.108,.10,.003,.035,.054,.029,18)
        tube('a8573d',[(s*.11,.108,.033),(s*.126,.127,.028),(s*.132,.103,.03),(s*.118,.078,.03)],[.002,.005,.004,.001])
    if reuse:
        V[ears:]=[(x*.925,.112+(y-.112)*.79,z) for x,y,z in V[ears:]]
    oval(black,0,.228,-.052,.161,.145,.161,28)
    oval(black,0,.139,-.069,.136,.101,.111,24)
    # Curved, tapered spikes with elliptical sections. Paths run from roots
    # to tips, in the same projection as the photo, with depth in millimetres.
    def spike(controls,rx,highlight=False):
        def point(t):
            a,b,c=controls
            return Vector(((1-t)**2*a[i]+2*t*(1-t)*b[i]+t*t*c[i] for i in range(3)))
        def local(v):return ((v.x-512)*.00112,(519-v.y)*.00112,v.z*.00112)
        prev=None
        for j in range(17):
            t=j/16;p=point(t);tan=(point(t+.002)-point(t-.002)).normalized()
            u=Vector((-tan.y,tan.x,0)).normalized();v=u.cross(tan).normalized()
            width=rx*(1-t**1.38)*(1-.29*t)
            line=[]
            for i in range(16):
                theta=i*pi/8
                q=p+width*(u*cos(theta)+v*sin(theta)*.84)
                line.append(local(q))
            if prev:
                for i in range(16):
                    col='353439' if highlight and i in (3,4) and .34<t<.94 else black
                    poly(col,prev[i-1],line[i-1],line[i],prev[i])
            prev=line
    for mid,tip,w in [
        ((353,290,-53),(176,399,-103),74),
        ((385,373,-84),(254,469,-97),53),
        ((392,100,-45),(217,152,-68),75),
        ((512,176,-47),(442,49,-55),45),
        ((559,190,-73),(529,73,-104),28),
        ((660,278,-64),(838,287,-82),49),
        ((698,320,-58),(842,380,-91),67),
        ((628,414,-82),(750,453,-97),46)]:
        x=426 if tip[0]<400 else 575 if tip[0]>600 else 507
        if reuse:w*=1.22
        spike([(x,323 if tip[1]>260 else 273,-51),mid,tip],w,True)
    for s in [-1,1]:
        spike([(512,297,-95),(512+s*104,298,-233),(512+s*182,340,-346)],83)
    # Fringe joins the dark areas printed at the temples. Leave both eyes clear.
    for a,b,c,w in [((470,265,57),(373,313,93),(426,410,83),31),
                      ((502,254,71),(437,310,118),(441,373,96),31),
                      ((494,241,65),(557,310,139),(521,376,125),24),
                      ((535,260,54),(613,312,91),(574,379,104),31)]:
        spike([a,b,c],w,True)
    for s in ([] if reuse else [-1,1]):
        tube(black,[(s*.057,.258,.048),(s*.245,.313,-.034),(s*.36,.319,-.052)],[.006,.002,.0001])
    V[:]=[(x*1.075,y*1.065-.021,z*1.075) for x,y,z in V]
    if reuse:
        V[:]=[(x*1.21,y*1.18-.033,z*1.18) for x,y,z in V]
    finish('Head')

def goku_top():
    surface([(.377,.098,.094,0,430,570,581),(.411,.084,.081,0,442,562,548),
             (.472,.062,.067,0,450,560,522),(.522,.061,.065,0,458,555,513)],skin)
    # Wrap the printed cotton around the torso, including its real chest badge.
    surface([(.007,.171,.125,0,377,652,886),(.061,.177,.133,0,371,654,852),
        (.11,.194,.143,0,349,671,815),(.18,.215,.156,0,354,686,763),
        (.26,.238,.165,0,368,696,702),(.329,.25,.155,0,353,711,646),
        (.381,.231,.142,0,309,704,590),(.403,.192,.125,0,348,668,559),
        (.427,.123,.105,0,398,603,541)],suit)
    rings(blue,[(-.018,.187,.147),(.005,.185,.153),(.028,.189,.15),(.047,.185,.144)])
    for h in [-.008,.023,.045]:hoop('10305b',0,h,0,.188,.15,.003,True)
    for s in [-1,1]:
        tube(blue,[(.072,.034,.142),(.097+s*.024,-.069,.187),(.109+s*.069,-.352+.04*s,.208)],[.027,.031,.039])
        tube('0a3357',[(.067,.012,.176),(.097+s*.024,-.069,.219),(.109+s*.069,-.352+.04*s,.248)],[.001,.005,.001])
    oval(blue,.075,.019,.15,.044,.041,.036)
    finish('Chest')

def head():
    rings(skin,[(0,.04,.046,0,.082),(.048,.106,.12,0,.057),(.117,.166,.158,0,.03),(.206,.191,.174,0,.012),(.32,.191,.168),(.413,.127,.119),(.44,.01,.02)],24)
    for i,(x,y,z) in enumerate(V):
        if z>.068 and .1<y<.34:V[i]=(x,y,.212-.39*abs(x))
    def paint(c,z,*pts):poly(c,*[(x,y,z-.39*abs(x)) for x,y in pts])
    def disc(c,x,y,w,h,z):
        paint(c,z,*[(x+w*cos(i*pi/12),y+h*sin(i*pi/12)) for i in range(24)])
    for s in (-1,1):
        oval(skin,s*.195,.178,.012,.05,.082,.038)
        tube('a85a44',[(s*.18,.196,.054),(s*.206,.22,.052),(s*.221,.185,.05),(s*.19,.143,.05)],[.002,.008,.006,.001])
        x=s*.079
        for c,w,h,z in [(ink,.063,.070,.215),(white,.058,.065,.217)]:
            paint(c,z,(x-w,.174),(x+w,.174),*[(x+w*cos(i*pi/14),.205+h*sin(i*pi/14)) for i in range(15)])
        disc(ink,s*.054,.21,.016 if hero else .024,.022 if hero else .032,.22)
        if not hero:disc(white,s*.054-.008,.224,.008,.01,.224)
        paint(ink,.222,(s*.02,.262),(s*.104,.312),(s*.153,.309),(s*.083,.285),(s*.025,.249))
        for i in range(3):
            u=.057+i*.026
            paint('713a35',.218,(s*u,.143),(s*(u+.044),.166),(s*(u+.027),.163))
    poly('ae5436',(-.014,.137,.213),(-.005,.162,.214),(.017,.137,.23),(0,.125,.222))
    if not hero:
        for s in [-1,1]:
            disc('f28871',s*.116,.134,.04,.012,.223)
        poly(ink,(-.046,.093,.211),(.05,.107,.211),(.023,.086,.211),(-.012,.084,.211))
    else:
        poly(ink,(-.065,.105,.211),(.064,.122,.211),(.047,.077,.211),(0,.064,.211),(-.048,.071,.211))
        poly(white,(-.054,.099,.213),(.054,.114,.213),(.04,.082,.213),(0,.071,.213),(-.039,.078,.213))
    poly('9f6553',(-.032,.052,.196),(.031,.057,.197),(0,.046,.197))
    oval(black,0,.335,-.057,.237,.21,.244,24)
    oval(black,0,.22,-.095,.205,.162,.17,20)
    if hero:
        # Large swept fans and fine descending locks from the supplied profile.
        for x,y,mx,my in [(-.66,.685,-.335,.614),(-.75,.22,-.396,.363),(-.59,.07,-.337,.171),(-.16,.90,-.045,.634),(.07,.836,.101,.596),(.646,.46,.39,.434),(.682,.241,.385,.31),(.534,.105,.343,.163)]:
            tube(black,[(x*.17,.335,-.121),(mx,my,-.125),(x,y,-.164)],[.168,.091 if y<.6 else .08,.001],12)
            tube(shade,[(mx,my+.023,-.034),(.63*mx+.37*x,.63*my+.37*y+.017,-.064),(.18*mx+.82*x,.18*my+.82*y,-.135)],[0,.009,0],6)
        for s in (-1,1):
            tube(black,[(0,.32,-.14),(s*.24,.31,-.34),(s*.4,.32,-.56)],[.14,.12,0])
        for x,y,m in [(-.168,.19,-.18),(-.106,.249,-.115),(.024,.248,.068),(.12,.258,.16)]:
            tube(black,[(0,.45,.043),(m,.353,.159),(x,y,.216-.33*abs(x))],[.129,.055,0],12)
    else:
        for s in [-1,1]:
            oval(black,s*.216,.461,-.059,.126,.133,.13,18)
            hoop(red,s*.194,.403,-.047,.105,.112,.018,True)
            oval(gold,s*.244,.406,.065,.034,.038,.024)
            tube(red,[(s*.245,.41,.018),(s*.322,.331,-.062),(s*.355,.134,-.202)],[.03,.031,.002])
            tube(black,[(s*.09,.407,.091),(s*.165,.339,.131),(s*.182,.211,.121)],[.091,.053,0])
        for i in range(-2,3):
            tube(black,[(i*.046,.432,.078),(i*.057,.358,.167),(i*.064,.305+.011*(i%2),.199-.021*abs(i))],[.087,.046,.001])
        paint(red,.219,(0,.263),(.021,.299),(0,.329),(-.021,.299))
    finish('Head')
def trousers(sign,upper):
    # Asymmetric ripples and seams follow the leg rather than the torso.
    if upper:
        rows=[(-.431,.077,.09),(-.39,.104,.116),(-.356,.103,.117),
              (-.336,.123,.123),(-.288,.118,.137),(-.175,.139,.15),
              (-.07,.135,.144),(.058,.106,.107)]
    else:
        rows=[(-.221,.083,.094),(-.201,.123,.135),(-.174,.137,.146),
              (-.135,.14,.153),(-.088,.131,.141),(-.042,.112,.134),
              (-.034,.128,.132),(.012,.119,.12),(.066,.09,.101)]
    last=None
    for j,(y,w,d) in enumerate(rows):
        line=[]
        for i in range(32):
            a=i*pi/16
            wave=sin(a*5+sign*y*8)*.045+sin(a*9+y*8)*.02
            bias=.02*sign*sin(a)*sin(pi*j/(len(rows)-1))
            line.append((w*(1+wave)*sin(a),y+bias,d*(1+wave)*cos(a)))
        if last:
            for i in range(32):
                lit=cos((i-.5)*pi/16+.48)
                c='ffab14' if lit>.72 else 'ff8f09' if lit>-.15 else 'e76a08'
                if (j==3 if upper else j==6):c='b54b0c'
                poly(c,last[i-1],last[i],line[i],line[i-1])
        last=line
    for k in range(3):
        y=-.341 if upper else -.191
        a=(k-1)*.76
        w=.119 if upper else .131
        tube('b65310',[(sin(a)*w,y,cos(a)*w),
          (sin(a+.13)*w*1.03,y+.047,cos(a+.13)*w*1.15),
          (sin(a+.25)*w,y+.104,cos(a+.25)*w*1.21)],[.001,.004,.0001],6)

def costume():
    rings(pants,[(-.158,.128,.107),(-.096,.21,.135),(.042,.186,.125)])
    finish('Hips')
    if not (hero and ref):rings(suit,[(-.018,.18,.136),(.078,.193,.124),(.111,.182,.13),(.16,.21,.135),(.307,.265,.17),(.402,.26,.147),(.45,.129,.117)])
    if hero and ref:
        goku_top()
    else:
        rings(skin,[(.405,.119,.103),(.558,.089,.081)])
        rings(belt,[(-.046,.201,.145),(-.01,.19,.153),(.036,.199,.151),(.067,.195,.143)])
        for s in [-1,1]:
            poly(blue if hero else gold,(0,.175,.198),(s*.158,.431,.151),(0,.413,.195))
            tube(suit,[(0,.157,.174),(s*.13,.342,.15),(s*.175,.442,.088)],[.018,.03,.016])
            tube(belt,[(.078,.014,.15),(.111+s*.035,-.077,.187),(.126+s*.068,-.213 if s<0 else -.148,.207)],[.027,.036,.029])
            for i in range(3):
                poly('d95e14' if hero else '961933',(s*(.08+i*.032),.071,.131-i*.015),(s*(.17+i*.014),.196,.112-i*.015),(s*(.11+i*.025),.119,.132-i*.014))
        oval(belt,.08,.011,.157,.051,.062,.03)
        if hero:
            x=.139;y=.29
            oval(ink,x,y,.166,.074,.075,.017,20);oval(white,x,y,.183,.066,.068,.009,20)
            for x1,y1,x2,y2 in [(-31,-47,-31,46),(-46,-12,-42,19),(-26,24,-18,11),(-16,37,33,37),(7,37,0,0),(-12,20,28,20),(28,20,28,0),(-20,0,44,0),(-11,-13,31,-13),(-11,-13,-11,-40),(31,-13,31,-40),(-11,-37,31,-37)]:
                tube(ink,[(x+x1*.001,y+y1*.001,.194),(x+x2*.001,y+y2*.001,.194)],[.0045,.0045],6)
        else:
            hoop(gold,0,.431,0,.184,.18,.021,True)
            oval(gold,0,.277,.193,.067,.075,.028)
            oval(red,0,.277,.218,.041,.046,.012)
            for s in [-1,1]:
                tube(red,[(s*.095,.401,-.119),(s*.34,.44,-.205),(s*.404,.244,-.356),(s*.368,.125,-.511),(s*.482,.215,-.676)],[.039,.044,.036,.032,.002])
        finish('Chest')
    for sign,side in [(-1,'L'),(1,'R')]:
        rings(skin,[(.059,.052,.052),(.01,.095,.092),(-.126,.074,.079),(-.21,.065,.069),(-.26,.052,.053)])
        oval(skin,0,-.151,.035,.076,.106,.066)
        if hero and ref:
            rings(blue,[(.018,.083,.084),(-.056,.106,.11),(-.091,.097,.1)])
        else:
            rings(blue if hero else gold,[(.064,.045,.052),(.01,.106,.11),(-.089,.096,.1)])
        rings(suit,[(.071,.005,.005),(.055,.075,.084),(.023,.109,.118),(-.057,.113,.117)]) if hero and ref else rings(suit,[(.091,.031,.043),(.063,.089,.082),(.017,.113,.122),(-.048,.111,.114)])
        finish(side+'Arm')
        rings(skin,[(.031,.051,.053),(-.059,.08,.081),(-.178,.052,.051),(-.208,.041,.043)])
        rings(belt,[(-.089,.078,.081),(-.19,.062,.061)])
        oval(skin,0,-.235,0,.077,.079,.069)
        for i in range(4):oval(skin,(i-1.5)*.029,-.26,.038,.023,.046,.027,8)
        oval(skin,-sign*.051,-.222,.045,.032,.048,.032)
        finish(side+'Elbow')
        if hero:
            trousers(sign,True)
            finish(side+'Leg')
            trousers(sign,False)
        else:
            rings(pants,[(.064,.092,.097),(-.088,.137,.139),(-.235,.132,.151),(-.325,.111,.121),(-.391,.092,.108),(-.433,.069,.083)])
            finish(side+'Leg')
            rings(pants,[(.065,.092,.094),(-.035,.121,.133),(-.138,.129,.149),(-.211,.095,.108),(-.219,.07,.085)])
            for i in range(3):
                poly('d65b17' if hero else '57324a',(-sign*.084,-.195,.07),(sign*(.04+i*.035),-.069-i*.022,.131-i*.022),(sign*.023,-.153,.14))
        rings(navy,[(-.196,.09,.093),(-.401,.069,.079)])
        rings(red,[(-.201,.095,.095),(-.231,.089,.096)])
        tube(red,[(0,-.223,.093),(0,-.415,.078)],[.012,.011])
        hoop(gold,0,-.361,0,.081,.085,.009,True)
        finish(side+'Shin')
        rings(navy,[(.056,.068,.081),(-.026,.09,.159,0,.059),(-.092,.091,.17,0,.068)])
        rings(gold if not hero else 'f1ce97',[(-.089,.093,.172,0,.068),(-.114,.096,.17,0,.068),(-.115,0,0)])
        tube(red,[(0,.024,.074),(0,-.025,.212),(0,-.083,.236)],[.013,.012,.012])
        if not hero:
            hoop(gold,0,-.068,.03,.154,.156,.018,True)
            tube('ff6523',[(0,-.074,-.09),(0,-.049,-.158),(0,.012,-.279)],[.047,.052,0])
        finish(side+'Foot')
for hero in ([False] if realm else [True] if reuse else (True,False)):
    UV={};V=[];C=[];faces=[]
    g=json.loads(source[20:end]);buf=bytearray(source[end+8:])
    scale=(.92 if ref else .823) if hero else (.674 if realm else .749)
    next(n for n in g['nodes'] if n['name']=='Rig')['scale']=[scale]*3
    skin='ffbf94' if hero else 'ffd2ab'
    suit='ff900d' if hero else 'ed3043'
    pants=suit if hero else '312849'
    belt=blue if hero else gold
    if realm:
        path=Path(__file__).with_name('realm-nezha.py')
        exec(compile(path.read_text(),str(path),'exec'))
        export('nezha')
        continue
    if hero and ref:goku_head()
    else:head()
    costume();export('son_goku' if hero else 'nezha')
if not (realm or reuse):B.ops.wm.save_as_mainfile(filepath=str(Path.cwd()/'Arena-Duo.blend'),compress=True)
