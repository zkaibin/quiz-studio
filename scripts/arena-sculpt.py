"""Blender stage of build-arena.py. Bake shaped locks, collars and gear into rigid joint meshes."""
import bpy as b, math, json, sys, struct
from pathlib import Path
from mathutils import Vector
from math import sin,cos,pi
tmp,out=map(Path,sys.argv[-2:])
out.mkdir(exist_ok=True,parents=True)
b.ops.wm.read_factory_settings(use_empty=True)
def rgb(s):
    return tuple(round(255*((v/255+.055)/1.055)**2.4) for v in bytes.fromhex(s))
def form(joint,color,rows,n=8):
    # Elliptical cross-sections in rig coordinates, bottom to top.
    verts=[]; faces=[]
    for j,(x,y,z,w,d) in enumerate(rows):
        for i in range(n):
            a=2*pi*i/n
            verts.append((x+w*cos(a),-z-d*sin(a),y))
            if j:
                k=(j-1)*n+i;l=(j-1)*n+(i+1)%n
                faces.append((k,k+n,l+n,l))
    faces.extend([tuple(range(n)),tuple(reversed(range(len(verts)-n,len(verts))))])
    mesh=b.data.meshes.new(joint);mesh.from_pydata(verts,[],faces);mesh.update()
    obj=b.data.objects.new(joint,mesh);collection.objects.link(obj)
    obj.location=offsets[joint]
    mat=materials.get(color)
    if not mat:
        mat=materials[color]=b.data.materials.new(color)
        mat.diffuse_color=tuple(c/255 for c in rgb(color))+(1,)
    mesh.materials.append(mat)
    mesh.calc_loop_triangles()
    for tri in mesh.loop_triangles:
        shade=.82+.18*max(0,tri.normal.dot(Vector((-.4,-.5,.75))))
        for i in tri.vertices:
            x,y,z=mesh.vertices[i].co
            extra[joint][0].append((x,z,-y))
            extra[joint][1].append(tuple(round(c*shade) for c in rgb(color)))
def add(rows,kind):
    fmt=struct.Struct('<3'+kind)
    payload=b''.join(fmt.pack(*v) for v in rows)
    g['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=len(payload)))
    buf.extend(payload);buf.extend(bytes(-len(buf)%4))
    a=dict(bufferView=len(g['bufferViews'])-1,count=len(rows),type='VEC3',componentType=5126 if kind=='f' else 5121)
    if kind=='B':a['normalized']=True
    else:a.update(min=list(map(min,zip(*rows))),max=list(map(max,zip(*rows))))
    g['accessors'].append(a)
    return len(g['accessors'])-1
def merge(node):
    attr=g['meshes'][node['mesh']]['primitives'][0]['attributes']
    node.pop('extras',None)
    for key,kind,rows in zip(('POSITION','COLOR_0'),'fB',extra[node['name']]):
        a=g['accessors'][attr[key]];v=g['bufferViews'][a['bufferView']]
        start=v['byteOffset']
        original=list(struct.iter_unpack('<3'+kind,buf[start:start+v['byteLength']]))
        if node['name']=='Head' and key=='POSITION':
            # Deform the painted face and its decal vertices together.
            jaw=[1,.93,.89,1.12,.96,.91,1.26,.92,1.1,1.04,1.17,1.23][index]
            tilt=[0,.05,-.12,.13,.02,.11,.17,-.04,-.18,.18,-.16,.1][index]
            def contour(x,y,z):
                low=max(0,min(1,(.16-y)/.12))
                eye=max(0,1-abs(y-.2)/.1)*max(0,min(1,z/.1))
                return x*(1+low*(jaw-1)),y+eye*(abs(x)-.07)*tilt,z
            original=[contour(*pt) for pt in original]
        attr[key]=add(original+rows,kind)
materials={}
for index,hero in enumerate(json.loads((tmp/'data/realm/avatars.json').read_text())['presets']):
    key=hero['id'];v=hero['visual'];kit=v['kit'];hair=v['hair'];trim=v['accent'];suit=v['outfit']
    collection=b.data.collections.new(hero['name']);b.context.scene.collection.children.link(collection)
    x0=(index%4)*1.6;y0=(index//4)*1.7
    offsets={'Chest':(x0,y0,1.04),'Head':(x0,y0,1.542)}
    extra={k:([],[]) for k in offsets}
    # Sweep a layered crest off the centre line. Alternate long and short locks.
    direction=1 if index%2 else -1
    for i in range(-3,4):
        x=i*.056
        tip=.56+.032*(index%3)+.064*cos(i*1.68)-abs(x)*.55
        lean=direction*(.14+.025*(index%4))
        if kit in ('scarf','mantle'):tip-=.086
        form('Head',hair,[(x,.32,.036,.085,.087),(x+lean*.29,.428-abs(x)*.22,.061,.078,.099),
                  (x+lean,tip,-.109,.004,.004)],6)
    if kit in ('visor','runner'):
        for s in [-1,1]:
            form('Head',trim,[(s*.214,.153,.019,.022,.032),(s*.229,.243,.023,.04,.047),
                   (s*.278,.381,-.095,.006,.006)],6)
    if kit=='visor':
        form('Head',trim,[(0,.255,.025,.235,.218),(0,.294,.02,.238,.217)],16)
    if kit=='crown':
        for s in [-1,1]:
            form('Head',trim,[(s*.161,.263,.073,.038,.031),(s*.232,.412,.055,.045,.042),
                                (s*.281,.59,-.057,.003,.003)],5)
    if kit in ('mantle','scarf','runner'):
        form('Chest',trim,[(0,.351,0,.16,.175),(0,.421,0,.226,.191),(0,.501,0,.15,.135)],14)
        for s in [-1,1]:
            form('Chest',trim,[(s*.26,.07 if kit!='mantle' else -.47,-.34,.021,.009),
                 (s*.175,.266,-.222,.105 if kit=='mantle' else .047,.023),(0,.44,-.115,.11,.048)],6)
    if kit in ('armor','mantle','crown','visor'):
        for s in [-1,1]:
            for j,c in enumerate([trim,suit]):
                h=.30+.037*j
                form('Chest',c,[(s*.255,h,0,.146,.142),(s*.26,h+.048,0,.162,.152),
                         (s*.23,h+.134,0,.079,.078)],8)
        form('Chest',trim,[(0,.135,.165,.005,.009),(0,.253,.17,.093,.025),(0,.346,.17,.008,.009)],4)
    # Painted cheek stripes on the outer plane of the face.
    if index in (0,3,6,8,9,11):
        for side in (-1,1):
            for j in range(1+index%3):
                y=.112+.012*j
                for x,h in [(.084,y),(.156,y+.032),(.13,y)]:
                    extra['Head'][0].append((side*x,h,.227-.46*x))
                    extra['Head'][1].append(rgb(trim))
    data=(tmp/'assets/realm/cast'/(key+'.glb')).read_bytes()
    end=20+int.from_bytes(data[12:16],'little')
    g=json.loads(data[20:end]);buf=bytearray(data[end+8:])
    for node in g['nodes']:
        if node['name'] in extra:merge(node)
        if node['name']=='Rig':
            node['scale'][0]*=1.24 if index in (6,11,10) else 1.04
    g['buffers'][0]['byteLength']=len(buf)
    raw=json.dumps(g,separators=(',',':')).encode();raw+=b' '*(-len(raw)%4)
    (out/(key+'.glb')).write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(raw)+len(buf)+28,len(raw),b'JSON')+raw+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
b.ops.wm.save_as_mainfile(filepath=str(Path.cwd()/'Arena-details.blend'),compress=True)
