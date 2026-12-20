"""Run Blender -b -P scripts/build-realm-pets.py. The editable scene is saved in cwd."""
import bpy as b
from pathlib import Path
from math import pi,cos,sin
from mathutils import Vector
import json,struct
out=Path(__file__).resolve().parents[1]/'assets/realm/pets'
out.mkdir(parents=True,exist_ok=True)
b.ops.wm.read_factory_settings(use_empty=True)
cream='fff3d9';white='ffffff';ink='2a1932';pink='ff8395';gold='ffb12c';mint='45dbbb'
def ball(c,x,y,z,w,h,d,angle=0,n=12,point=0):
    # Model in game coordinates. The Blender scene is Z up.
    start=len(verts)
    for j in range(n//2+1):
        a=2*pi*j/n
        for i in range(n):
            u=i*2*pi/n
            r=sin(a)*(1+point*cos(a))
            X=r*cos(u)*w;Y=-cos(a)*h
            verts.append((x+X*cos(angle)-Y*sin(angle),-z-d*r*sin(u),y+Y*cos(angle)+X*sin(angle)))
            colors.append(c)
            if j:
                k=start+(j-1)*n+i;l=start+(j-1)*n+(i+1)%n
                if j>1:faces.append((k,k+n,l))
                if j<n//2:faces.append((l,k+n,l+n))
def part(name,x=0,y=0,z=0):
    mesh=b.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    obj=b.data.objects.new(name,mesh);group.objects.link(obj)
    obj.location=(offset+x,-z,y)
    attr=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
    mesh.materials.append(mat)
    for f in mesh.polygons:f.use_smooth=True
    for v,c in zip(mesh.vertices,colors):
        light=.64+.36*max(0,v.normal.dot(Vector((-.32,-.55,.77))))
        attr.data[v.index].color=[((i/255+.055)/1.055)**2.4*light for i in bytes.fromhex(c)]+[1]
    nodes.append(dict(name=name,mesh=len(nodes),translation=[x,y,z]))
    pos=access([(a,c,-b) for a,b,c in verts],'f')
    col=access([tuple(round(t*255) for t in v.color) for v in attr.data],'B')
    indices=access([(i,) for tri in faces for i in tri],'H')
    meshes.append(dict(primitives=[dict(material=0,attributes=dict(POSITION=pos,COLOR_0=col),indices=indices)]))
    verts.clear();faces.clear();colors.clear()
def access(rows,fmt):
    n=len(rows[0]);pack=struct.Struct('<'+fmt*n)
    raw=b''.join(pack.pack(*r) for r in rows)
    views.append(dict(buffer=0,byteOffset=len(buf),byteLength=len(raw)))
    buf.extend(raw);buf.extend(bytes(-len(buf)%4))
    a=dict(bufferView=len(views)-1,componentType={'f':5126,'B':5121,'H':5123}[fmt],count=len(rows),type={1:'SCALAR',3:'VEC3',4:'VEC4'}[n])
    if fmt=='f':a.update(min=list(map(min,zip(*rows))),max=list(map(max,zip(*rows))))
    if fmt=='B':a['normalized']=True
    acc.append(a);return len(acc)-1
mat=b.data.materials.new('Candy');mat.use_nodes=True
tree=mat.node_tree;node=tree.nodes.new('ShaderNodeVertexColor');node.layer_name='Color'
em=tree.nodes.new('ShaderNodeEmission');tree.links.new(node.outputs[0],em.inputs[0]);tree.links.new(em.outputs[0],tree.nodes.get('Material Output').inputs[0])
for index,(name,fur,paw,trim) in enumerate([('Maple','ea6836','542a38','159c94'),('Mochi',cream,'f7a64a','ed5578'),('Pebble','304770','ffae27','5ce3e1'),('Boba','ffaecd','ff659a','8d64dc')]):
    panda,cat,bird,ax=[index==i for i in range(4)]
    offset=(index-1.5)*1.26
    group=b.data.collections.new(name);b.context.scene.collection.children.link(group)
    verts=[];faces=[];colors=[];nodes=[];meshes=[];acc=[];views=[];buf=bytearray()
    ball(paw if panda else fur,0,-.125,0,.215,.242,.191,n=20)
    ball(cream,0,-.143,.084,.169,.191,.124,n=16)
    for s in [-1,1]:
        ball(paw if not ax else fur,s*.113,-.302,.071,.087,.072,.114,s*.15)
        ball(pink if ax else paw if panda else fur,s*.187,-.124,.094,.064,.115,.076,s*.48)
    ball(trim,0,-.014,0,.222,.063,.209,n=20)
    if bird:
        ball(trim,.122,-.102,.186,.046,.119,.033,.4)
    ball(gold,0,-.064,.21,.047,.052,.03)
    ball(cream,-.012,-.048,.238,.011,.012,.005)
    part('Body')
    ball(fur,0,0,0,.315,.269,.26,n=24)
    if bird:
        for s in [-1,1]:ball(cream,s*.098,-.033,.135,.169,.185,.13,-s*.16,n=20)
        ball(cream,0,-.122,.133,.125,.104,.112,n=16)
        ball(gold,0,-.067,.276,.066,.039,.053)
        ball('f38228',0,-.089,.264,.047,.025,.037)
        for i in [-1,1]:ball(fur,i*.035,.26,0,.04,.092,.055,-i*.54,point=.45)
    if panda or cat:
        for s in [-1,1]:
            color=fur if panda else ('f19a42' if s<0 else '554456')
            ball(cream if panda else color,s*.209,.192,-.018,.116,.145,.094,-s*.45,16,.32 if panda else .65)
            ball(paw if panda else pink,s*.219,.222,.047,.071,.094,.042,-s*.45,14,.45)
            if panda:
                ball(cream,s*.142,.131,.19,.08,.043,.038,-s*.36)
                ball(cream,s*.196,-.082,.154,.1,.057,.058,s*.43)
                ball(paw,s*.137,-.017,.206,.089,.093,.035,s*.25)
            else:
                ball(color,s*.156,.148,.125,.115,.098,.078,s*.3)
                for j in range(2):ball('865369',s*.261,-.063-j*.035,.157,.065,.006,.009,s*(.115-j*.28))
        ball(cream,0,-.072,.218,.119,.072,.055)
        ball(ink if panda else pink,0,-.047,.279,.03,.021,.013)
    if ax:
        for s in [-1,1]:
            for j in [-1,0,1]:
                ball(paw,s*.343,.027+j*.115,-.012,.126,.051,.046,s*j*.69,16)
                ball('ffddd9',s*.365,.03+j*.136,.024,.063,.014,.015,s*j*.69)
        for j in [-1,0,1]:ball('ffe1eb',j*.046,.132-.014*abs(j),.227,.013,.014,.01)
    for s in [-1,1]:
        z=.262 if bird else .244 if panda else .239
        ball(pink,s*.184,-.068,.235 if bird else .207,.049,.023,.018)
        if not bird:
            for j in range(13):
                t=j/12
                ball(ink,s*(.004+.054*t),-.073-.019*sin(t*pi),.259 if ax else .273,.01,.007,.006,n=8)
    part('Head',0,.222,.019)
    for s in [-1,1]:
        ball(ink,s*.117,0,0,.046,.06,.026,n=16)
        ball('825266',s*.117,-.026,.019,.026,.018,.007)
        ball(white,s*.117-.013,.021,.025,.016,.017,.007)
        ball(white,s*.117+.014,-.017,.026,.008,.008,.005)
    part('Eyes',0,.222,.019+z)
    if panda or cat:
        for j in range(7):
            a=j*.26
            ball((fur if panda else 'ed913b') if j%2==0 else (paw if panda else cream),.19*(1-cos(a)),.13*(1-cos(a)),-.284*sin(a)-.032*j,.115-j*.005,.117-j*.004,.109)
    elif ax:
        ball(paw,0,.034,-.174,.057,.135,.215);ball(fur,0,0,-.157,.084,.096,.193)
    else:ball(fur,0,0,-.088,.115,.091,.151)
    part('Tail',0,-.15,-.12)
    for s in [-1,1]:
        for j in range(3):
            ball(trim if j==1 else cream,s*(.174-.019*j),.073-.067*j,0,.19-.023*j,.055,.036,s*(.52-.19*j))
        part('Left' if s<0 else 'Right',s*.162,-.013,-.092)
    doc=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=list(range(len(nodes))))],nodes=nodes,meshes=meshes,accessors=acc,bufferViews=views,buffers=[dict(byteLength=len(buf))],extensionsUsed=['KHR_materials_unlit'],materials=[dict(extensions={'KHR_materials_unlit':{}})])
    raw=json.dumps(doc,separators=(',',':')).encode();raw+=b' '*(-len(raw)%4)
    (out/(name+'.glb')).write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(raw)+len(buf)+28,len(raw),b'JSON')+raw+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
b.ops.wm.save_as_mainfile(filepath=str(Path.cwd()/'Companions.blend'),compress=True)
