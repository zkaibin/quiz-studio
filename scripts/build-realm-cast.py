"""Run from repo root with Python 3, numpy and scipy. Y up, faces +Z.
Each pivot owns one vertex-colour mesh. Poses are baked locally, travel is game-driven.
"""
import argparse, json, struct
from pathlib import Path
from math import sin, cos, pi
import numpy as np
from scipy.spatial.transform import Rotation

parser = argparse.ArgumentParser(description='Bake Realm Quest cast GLBs.')
parser.add_argument('--only', default='', help='build one cast id, for example ren_kai')
opt = parser.parse_args()

out = Path('assets/realm/cast')
out.mkdir(exist_ok=True)
cast = json.loads(Path('data/realm/avatars.json').read_text())['presets']
cast.append(dict(name='Pia Brook',id='pia_brook',visual=dict(figure='feminine',hairStyle='bob',
    hair='#7b3b2a',skin='#ffc79c',outfit='#208bc3',pants='#253555',accent='#ffcd48',boots='#19325d',eyeColor='#149aa8',height=1.63)))

def accessor(vals, kind='f'):
    a=np.array(vals,dtype={'f':'<f4','B':'u1','H':'<u2'}[kind])
    while len(buf)%4: buf.append(0)
    views.append(dict(buffer=0,byteOffset=len(buf),byteLength=a.nbytes))
    buf.extend(a.tobytes())
    item=dict(bufferView=len(views)-1,componentType={'f':5126,'B':5121,'H':5123}[kind],
        count=len(a),type='SCALAR' if a.ndim==1 else 'VEC'+str(a.shape[1]))
    if kind=='B': item['normalized']=True
    else:
        item.update(min=np.atleast_1d(a.min(0)).tolist(),max=np.atleast_1d(a.max(0)).tolist())
    acc.append(item)
    return len(acc)-1

def joint(name,parent,p):
    global part
    if parent: nodes[ids[parent]].setdefault('children',[]).append(len(nodes))
    ids[name]=len(nodes)
    nodes.append(dict(name=name,translation=p))
    part=pieces[name]=[]

def rgb(c):
    if not isinstance(c,str): return np.array(c)
    x=np.array(list(bytes.fromhex(c.strip('#'))))/255
    return np.where(x<.04045,x/12.92,((x+.055)/1.055)**2.4)

def shade(c,k):return np.clip(rgb(c)*k,0,1)

def poly(c,*pts):
    for i in range(1,len(pts)-1):
        part.append(([pts[0],pts[i],pts[i+1]],rgb(c)))

def rings(c,rows,n=12):
    # rows: vertical coordinate, radii, centre x and z
    old=None
    for y,rx,rz,x,z in rows:
        r=[(x+rx*sin(i*2*pi/n),y,z+rz*cos(i*2*pi/n)) for i in range(n)]
        if old:
            for i in range(n):
                a=(i-.5)*2*pi/n
                light=cos(a+.63)
                k=1 if light>.15 else (.62 if light>-.32 else .41)
                if rx>prev and y<old[0][1]: k*=.78
                poly(shade(c,k),old[i-1],old[i],r[i],r[i-1])
        else: poly(shade(c,.84),*r)
        old,prev=r,rx
    poly(shade(c,.7),*old)

def stack(c,*rows,n=12):
    rings(c,[(*r,*([0]*(5-len(r)))) for r in rows],n)

def oval(c,x,y,z,w,h,d,n=10):
    rings(c,[(y+h*sin(a),w*cos(a),d*cos(a),x,z) for a in np.linspace(-1.55,1.55,7)],n)

def lock(c,base,mid,tip,w):
    x,y,z=base
    a=np.array(mid); e=np.array(tip)
    v=e-base
    side=np.array([-v[1],v[0],0.])
    side*=w/max(.001,np.linalg.norm(side))
    l=a-side; r=a+side; top=a+[0,0,w*.77]; back=a-[0,0,w*.85]
    for p,q,k in [(l,top,.68),(top,r,1.12),(r,back,.54),(back,l,.38)]:
        poly(shade(c,k),base,p,q)
        poly(shade(c,k),p,q,e)
    poly(np.minimum(1,rgb(c)*1.4+.037),top*.85+r*.15+[0,0,.001],top*.55+r*.45+[0,0,.001],top*.65+r*.14+e*.21+[0,0,.001])

ink='161329'; cream='fff3d9'; gold='ffbf37'
def sculpt(hero):
    v=hero['visual']; key=hero['id']
    girl=v.get('figure')=='feminine'
    skin=v['skin']; hair=v['hair']; suit=v['outfit']; pants=v['pants']
    trim=v['accent']; wraps=v.get('gloves',trim); shoe=v['boots']; eye=v['eyeColor']
    style=v['hairStyle']; w=.205 if girl else .245
    joint('Hips',None,[0,1,0])
    stack(pants,(.042,.165,.12),(-.06,.205,.136),(-.15,.145,.11))
    joint('Chest','Hips',[0,.04,0])
    stack(suit,(-.03,.16,.117),(.08,.166,.115),(.12,.18,.128),(.145,.164,.123),
        (.315,w,.161),(.405,w*.99,.133),(.45,.122,.105))
    stack(skin,(.4,.086,.082),(.57,.079,.081))
    stack(ink,(.423,.126,.108),(.485,.118,.102))
    for s in [-1,1]:
        # folded lapels and piping
        def front(c,*points):poly(c,*[(s*x,y,z) for x,y,z in points])
        front(ink,(0,.245,.17),(.154,.44,.126),(0,.45,.142))
        front(cream if key=='ren_kai' else trim,(0,.21,.166),(.17,.43,.132),(.128,.453,.149),(0,.29,.185))
        front(shade(suit,.46),(.012,.128,.132),(.153,.204,.092),(.107,.135,.119))
        front(trim,(.042,.062,.127),(.16,.095,.051),(.13,.065,.089))
    stack(ink,(-.04,.183,.14),(.061,.18,.136))
    stack(wraps,(-.023,.188,.145),(.045,.185,.14))
    for size,c,z in [(.056,ink,.149),(.044,gold,.15),(.026,trim,.152)]:
        poly(c,(-size,.01,z),(0,size+.01,z),(size,.01,z),(0,.01-size,z))
    # asymmetrical sash and back crest
    lock(wraps,(-.1,.024,.11),(-.189,-.113,.15),(-.254,-.329,.19),.047)
    for size,c,z in [(.106,ink,-.162),(.085,cream,-.164),(.053,trim,-.166)]:
        poly(c,(-size,.306,z),(0,.306+size,z),(size,.306,z),(0,.306-size,z))
    if key in ('kael_voss','orin_quill','vesper_lane','pia_brook'):
        for s in [-1,1]:
            lock(suit,(s*.12,.135,-.07),(s*.194,-.095,-.127),(s*.31,-.54,-.22),.103)
    if key in ('mira_sol','scout','ember'):
        for s in [-1,1]:
            stack(ink,(.123,.047,.035,.133*s,.123),(.032,.047,.036,.133*s,.129))
            oval(trim,.133*s,.091,.164,.021,.013,.009)
        oval(ink,.106,.335,.151,.056,.056,.021)
        oval(trim,.106,.335,.172,.042,.042,.012)
        oval(eye,.106,.335,.184,.03,.03,.008)
    if key in ('orin_quill','pia_brook','tide','grove'):
        stack(trim,(.473,.146,.135),(.42,.18,.157),(.383,.157,.159))
        lock(trim,(.081,.445,-.102),(.21,.348,-.168),(.4,.12,-.39),.061)
    if key=='chibi_poppy':
        # Her cat patch sits inside the lapels, above the sash.
        oval(cream,0,.303,.186,.065,.048,.015)
        for sign in (-1,1):
            poly(cream,(sign*.058,.314,.19),(sign*.052,.374,.19),(sign*.013,.34,.19))
            oval(ink,sign*.025,.31,.202,.008,.012,.004,6)
        oval(trim,0,.29,.203,.011,.007,.004,6)
    elif key=='chibi_mint':
        for i in range(5):
            angle=i*2*pi/5
            oval(trim,.112+.036*cos(angle),.336+.036*sin(angle),.176,.023,.023,.012,8)
        oval(gold,.112,.336,.184,.02,.02,.014,8)
    joint('Head','Chest',[0,.502,0])
    stack(skin,(0,.035,.053,0,.098),(.042,.107,.115,0,.067),(.111,.184,.162,0,.043),
        (.221,.208,.196,0,.017),(.34,.202,.186),(.414,.142,.14),(.45,.02,.02),n=24)
    # Planar cheek facets keep the painted features flush at oblique angles.
    for pts,_ in part:
        for i,(x,y,z) in enumerate(pts):
            if .11<=y<=.34 and z>.076:
                pts[i]=(x,y,.222-.46*abs(x))
    for s in [-1,1]:
        oval(skin,s*.199,.15,.005,.046,.067,.036)
        oval('bf6857',s*.217,.152,.034,.017,.034,.008)
        if girl: oval(gold,s*.225,.091,.03,.014,.027,.014)
        def draw(c,z,*points):poly(c,*[(s*x,y,(.223+(z-.225)*.33)-.46*x) for x,y in points])
        draw(ink,.225,(.024,.208),(.172,.244),(.145,.155),(.073,.146),(.038,.165))
        draw('fffefa',.227,(.033,.195),(.153,.224),(.141,.16),(.074,.151),(.042,.17))
        for c,x,y,rx,ry,z in [(ink,.089,.182,.029,.034,.229),(eye,.089,.18,.023,.028,.232),
            (ink,.088,.189,.014,.022,.235),('ffffff',.082,.198,.008,.009,.239)]:
            draw(c,z,*[(x+rx*sin(a*pi/6),y+ry*cos(a*pi/6)) for a in range(12)])
        draw(ink,.233,(.018,.214),(.112,.266),(.164,.257),(.107,.248),(.036,.213))
        draw('a65344',.228,(.103,.126),(.14,.142),(.117,.127))
        draw('a65344',.2281,(.127,.119),(.147,.133),(.14,.123))
    poly('b7654c',(-.012,.12,.221),(.004,.155,.222),(.014,.119,.237),(.002,.112,.226))
    poly(ink,(-.048,.079,.201),(0,.077,.21),(.061,.092,.199),(.028,.071,.205),(-.022,.07,.204))
    stack(hair,(.217,.215,.193,0,-.018),(.304,.234,.221,0,-.008),(.425,.198,.189),(.499,.089,.1),n=16)
    oval(hair,0,.252,-.105,.225,.211,.149,16)
    for s in [-1,1]:
        lock(hair,(s*.138,.4,.02),(s*.2,.278,.076),(s*.19,.135,.099),.047)
        if style in ('bob','long','wavy'):
            for j in range(4):
                lock(hair,(s*.11,.427,-.033),(s*(.206-.027*j),.226,-.082*j+.075),
                     (s*(.235+.024*j),(.034 if style=='bob' else -.24)-.037*j,-.104*j+.05),.075)
        if style in ('bun','ponytail'):
            oval(hair,s*.145,.464,-.087,.11,.106,.115)
            oval(trim,s*.146,.421,-.102,.117,.032,.117)
            if style=='ponytail':lock(hair,(s*.15,.45,-.1),(s*.23,.25,-.205),(s*.36,-.12,-.24),.107)
    if style in ('short','spiky','undercut') or key=='kael_voss':
        for j in range(-4,5):
            a=j*.364
            h=(.44 if style=='spiky' else .343)+.069*(j%2)
            lean=-.162 if key=='kael_voss' else .066
            lock(hair,(0,.252,-.071),(.178*sin(a),.263+.142*cos(a),-.029),
                 (.365*sin(a)+lean*cos(a),.244+h*cos(a),-.144+.065*(j%3)),.105)
    if key in ('vesper_lane','lotus','orin_quill'):
        for s in [-1,1]:
            lock(gold,(0,.309,.231),(s*.095,.332,.205),(s*.201,.402,.092),.021)
        oval(trim,0,.311,.237,.024,.034,.011)
    for j in range(-2,3):
        x=j*.078
        lock(hair,(x*.63-.045,.452,.079),(x-.016,.362,.182-abs(x)*.38),
             (x+.048,.215+.058*(j%2)+abs(x)*.135,.245-abs(x)*.41),.065)
    for side in ['L','R']:
        joint(side+'Arm','Chest',[(-1 if side=='L' else 1)*w,.355,0])
        stack(skin,(.045,.076,.079),(-.095,.084,.079),(-.144,.076,.074),(-.263,.052,.055))
        stack(suit,(.078,.046,.054),(.042,.099,.101),(-.049,.113,.104),(-.087,.101,.092))
        stack(trim,(-.067,.112,.106),(-.086,.105,.101))
        if key=='chibi_kai':
            stack(trim,(-.026,.114,.106),(-.043,.116,.108))
        joint(side+'Elbow',side+'Arm',[0,-.245,0])
        stack(skin,(.032,.054,.054),(-.049,.074,.069),(-.188,.045,.049))
        stack(ink,(-.084,.072,.074),(-.205,.051,.055))
        stack(wraps,(-.102,.071,.074),(-.19,.057,.061))
        stack(gold,(-.121,.07,.074),(-.135,.069,.073))
        if key=='ren_kai':
            # Closed fist on the same wrist pivot. Other heroes keep the open palm.
            oval(skin,0,-.238,.008,.06,.066,.056)
            oval(skin,0,-.272,.028,.056,.032,.038,8)
            oval(skin,.038 if side=='L' else -.038,-.228,.034,.02,.028,.018)
        else:
            oval(skin,0,-.245,0,.068,.08,.066)
            oval(skin,.048 if side=='L' else -.048,-.224,.042,.028,.049,.026)
            for i in range(4):oval(skin,(i-1.5)*.027,-.267,.042,.019,.041,.027,6)
        joint(side+'Leg','Hips',[(-1 if side=='L' else 1)*.101,-.077,0])
        stack(pants,(.069,.091,.098),(-.07,.121,.133),(-.217,.124,.124),(-.28,.097,.102),
              (-.313,.112,.108),(-.399,.076,.078))
        joint(side+'Shin',side+'Leg',[0,-.384,0])
        stack(pants,(.06,.084,.092),(-.023,.104,.101),(-.112,.115,.113),(-.151,.089,.082),
              (-.174,.112,.099),(-.228,.078,.074))
        stack(shoe,(-.19,.093,.09),(-.397,.061,.069))
        stack(trim,(-.194,.095,.093),(-.219,.095,.093))
        stack(wraps,(-.337,.074,.078),(-.37,.072,.076))
        joint(side+'Foot',side+'Shin',[0,-.413,0])
        stack(shoe,(.067,.065,.071),(-.018,.089,.151,0,.055),(-.081,.095,.169,0,.068))
        stack(cream,(-.071,.097,.169,0,.068),(-.096,.097,.17,0,.068))
        stack(ink,(-.096,.098,.171,0,.068),(-.116,.095,.17,0,.068))

durations=dict(idle=2.4,walk=.86,run=.58,jump=.68,fly=1.4,guard=1.2,block=1.2,
    punch=.28,jab=.28,cross=.32,kick=.36,frontkick=.36,roundhouse=.48,
    dash=.3,special=.55,blast=.55,hit=.3,hitreact=.3,victory=1.8,dawn=1.2)
def pose(move,t):
    wave=sin(2*pi*t)
    a=np.interp(t,[0,.17,.43,.58,1],[0,-.16,1,1,0])
    b=sin(t*pi)
    rot=dict(Hips=[0,0,0],Chest=[4+wave*1.7,0,0],Head=[-4-wave,4*wave,0])
    y=.991+.007*wave
    for j,side in enumerate('LR'):
        s=2*j-1
        arm=[8,0,s*16]; elbow=[-32,0,0]; leg=[-7,0,s*7]; knee=[12,0,0]; foot=[-5,0,-s*7]
        if move in ('walk','run'):
            run=move=='run'
            swing=wave*s
            bend=max(0,cos(2*pi*t)*s)
            leg=[-(43 if run else 24)*swing-11,0,s*3]
            knee=[13+bend*(85 if run else 44),0,0]
            foot=[-leg[0]-knee[0]*.67,0,0]
            arm=[(53 if run else 31)*swing+12,0,s*11]
            elbow=[-78 if run else -34,0,0]
            rot['Chest']=[16 if run else 6,-wave*14,0]
            rot['Head']=[-rot['Chest'][0]*.7,wave*10,0]
            y=.962+(.05 if run else .036)*(1-wave**2)
        elif move in ('jump','fly'):
            fly=move=='fly'
            rot['Hips']=[59 if fly else 0,0,0]
            rot['Head']=[-48 if fly else -6,0,0]
            leg=[(-5 if j else -22) if fly else (-66 if j else -20),0,s*8]
            knee=[16 if fly else 63,0,0]
            arm=[(-161 if j else 35) if fly else (-76 if j else 26),0,s*23]
            elbow=[-9 if fly else -47,0,0]
            foot=[26,0,0]
            y=1.026+.025*wave
        elif move in ('guard','block'):
            arm=[-31,-s*20,s*9]; elbow=[-118,0,0]
            rot['Chest']=[12,8,0]; y=.939+.009*wave
            leg[0]=-24; knee[0]=43; foot[0]=-19
        elif move in ('jab','punch','cross','special','blast'):
            both=move in ('special','blast')
            strike=both or (j==int(move=='cross'))
            twist=0 if both else (27 if move=='punch' or move=='jab' else -31)*a
            rot['Chest']=[4+a*7,twist,0];rot['Head']=[-6,-twist,0]
            if strike:
                arm=[8-108*a,-s*13*a,s*(16-13*a)]
                elbow=[-32*(1-a)-44*max(0,b-a),0,0]
            else: elbow[0]-=57*b
        elif move in ('kick','roundhouse','frontkick'):
            rot['Chest']=[4-26*b,25*a if move=='roundhouse' else 0,-13*b]
            if j:
                leg=[-7-104*b,64*sin(2*pi*t)*b if move=='roundhouse' else 0,7+9*b]
                knee=[12+81*b-91*a,0,0];foot=[-5+22*a,0,0]
            arm=[12,0,s*(16+44*b)];elbow[0]-=27*b
        elif move=='dash':
            rot['Chest'][0]=4+32*b;arm[0]+=44*b;leg[0]+=s*41*b;knee[0]+=37*b
        elif move in ('hit','hitreact'):
            rot['Chest']=[4-38*a,-17*a,0];rot['Head'][0]=14*a;arm[2]+=s*36*a
        elif move in ('victory','dawn'):
            arm=[-12,0,s*(16+(134 if move=='victory' else 55)*b)]
            elbow[0]-=31*b;rot['Head'][0]=-4-16*b
        for name,val in zip(('Arm','Elbow','Leg','Shin','Foot'),(arm,elbow,leg,knee,foot)):
            rot[side+name]=val
    return rot,[0,y,0]

# Martial clips for the 14-joint rig. Shared by id so a later cast-wide rollout
# is one call site. Only ren_kai uses them in this pilot.
MARTIAL = {'idle','guard','block','punch','jab','cross','kick','frontkick','roundhouse','hit','hitreact'}

def _smooth(u):
    u=0 if u<0 else 1 if u>1 else u
    return u*u*(3-2*u)

def _mix(a,b,u):
    u=_smooth(u)
    out={}
    for key,val in a.items():
        other=b[key]
        if isinstance(val,list):
            out[key]=[val[i]+(other[i]-val[i])*u for i in range(3)]
        else:
            out[key]=val+(other-val)*u
    return out

def _keys(stops,t):
    if t<=stops[0][0]: return stops[0][1]
    for (t0,p0),(t1,p1) in zip(stops,stops[1:]):
        if t<=t1:
            return _mix(p0,p1,(t-t0)/max(1e-6,t1-t0))
    return stops[-1][1]

def _stance(breath=0, tight=0):
    # Orthodox guard: left side forward, hips turned about 30 degrees.
    b=breath
    return dict(
        y=.952+.008*b,
        Hips=[3, 30+tight*2, 0],
        Chest=[8+tight*2+b*1.4, 7, 0],
        Head=[-4-b, -14, 0],
        LArm=[-64, 30, 6], LElbow=[-126, 0, 0],
        RArm=[-76, -36, -30], RElbow=[-104, 0, 0],
        LLeg=[-18, 8, -5], LShin=[34, 0, 0], LFoot=[-15, -8, 0],
        RLeg=[2, -18, 12], RShin=[18, 0, 0], RFoot=[-8, 28, 0],
    )

def martial_pose(move,t):
    wave=sin(2*pi*t)
    base=_stance(wave if move in ('idle','guard') else 0, 1 if move in ('guard','block') else 0)
    if move=='idle':
        pose=base
        pose['Hips']=[3, 30+wave*2.2, wave*1.5]
        pose['y']=.952+.01*wave
    elif move=='guard':
        pose=base
        pose['LElbow']=[-132,0,0]; pose['RElbow']=[-112,0,0]
    elif move=='block':
        brace=_stance(0, 1)
        brace.update(y=.938, Chest=[14, 4, 0], Head=[-8, -8, 0],
            LArm=[-70, 22, 10], LElbow=[-136, 0, 0],
            RArm=[-74, -24, -18], RElbow=[-128, 0, 0],
            LShin=[42, 0, 0], RShin=[40, 0, 0])
        pose=_mix(base, brace, sin(min(1,t*1.4)*pi) if t<0.72 else _smooth((1-t)/0.28))
        if t>=0.72: pose=_mix(brace, _stance(), (t-0.72)/0.28)
    elif move in ('jab','punch','cross'):
        lead=move!='cross'
        chamber=_stance()
        extend=_stance()
        if lead:
            chamber.update(Hips=[4, 34, 0], Chest=[8, 12, 0],
                LArm=[-48, 24, 10], LElbow=[-138, 0, 0])
            extend.update(y=.948, Hips=[2, 16, 0], Chest=[6, -6, 0], Head=[-2, 4, 0],
                LArm=[-92, 8, 4], LElbow=[-18, 0, 0],
                RArm=[-74, -28, -22], RElbow=[-118, 0, 0],
                RFoot=[-10, 8, 0], RLeg=[6, -8, 10])
        else:
            chamber.update(Hips=[4, 38, -2], Chest=[9, 16, 0],
                RArm=[-58, -20, -16], RElbow=[-132, 0, 0])
            extend.update(y=.946, Hips=[1, -4, 0], Chest=[5, -18, 0], Head=[-2, 10, 0],
                RArm=[-94, -4, -6], RElbow=[-14, 0, 0],
                LArm=[-68, 24, 8], LElbow=[-128, 0, 0],
                RFoot=[-8, -6, 0], RLeg=[4, -4, 8], LLeg=[-14, 4, -4])
        pose=_keys([(0, base),(0.16, chamber),(0.40, extend),(0.58, extend),(1, base)], t)
    elif move in ('kick','frontkick'):
        chamber=_stance()
        chamber.update(y=.94, Chest=[10, 10, 0],
            RLeg=[-88, 0, 6], RShin=[124, 0, 0], RFoot=[12, 0, 0],
            LLeg=[-8, 4, -4], LShin=[28, 0, 0], LFoot=[-12, -4, 0])
        extend=_stance()
        extend.update(y=.95, Hips=[-4, 18, 0], Chest=[4, 8, -4],
            RLeg=[-96, 0, 4], RShin=[10, 0, 0], RFoot=[-16, 0, 0],
            LLeg=[-6, 2, -3], LShin=[24, 0, 0],
            LArm=[-66, 26, 8], RArm=[-74, -30, -24])
        pose=_keys([(0, base),(0.22, chamber),(0.46, extend),(0.64, chamber),(1, base)], t)
    elif move=='roundhouse':
        chamber=_stance()
        chamber.update(y=.938, Hips=[2, 22, 0], Chest=[8, 14, 0],
            RLeg=[-74, 0, -22], RShin=[122, 0, 0], RFoot=[8, -10, 0],
            LLeg=[-10, 6, -6], LShin=[30, 0, 0])
        extend=_stance()
        extend.update(y=.948, Hips=[-2, 78, 0], Chest=[-6, 52, 10], Head=[-4, -28, 0],
            RLeg=[-12, 0, -82], RShin=[8, 0, 0], RFoot=[-8, -16, 0],
            LLeg=[-4, 8, -8], LShin=[26, 0, 0], LFoot=[-10, 18, 0],
            LArm=[-68, 22, 8], LElbow=[-124, 0, 0],
            RArm=[-72, -26, -20], RElbow=[-116, 0, 0])
        pose=_keys([(0, base),(0.20, chamber),(0.46, extend),(0.66, chamber),(1, base)], t)
    elif move in ('hit','hitreact'):
        recoil=_stance()
        recoil.update(y=.94, Hips=[-8, 18, -6], Chest=[-16, 8, -10], Head=[16, 12, 0],
            LArm=[-40, 16, -8], LElbow=[-90, 0, 0],
            RArm=[-36, -12, 16], RElbow=[-80, 0, 0],
            LShin=[40, 0, 0], RShin=[38, 0, 0])
        pose=_keys([(0, base),(0.28, recoil),(0.55, recoil),(1, base)], t)
    else:
        pose=base
    y=pose.pop('y')
    return pose,[0,y,0]

def pose_for(hero_id, move, t):
    if hero_id=='ren_kai' and move in MARTIAL:
        return martial_pose(move, t)
    return pose(move, t)

def animation(name,seconds,hero_id=''):
    times=np.linspace(0,1,25)
    frames=[pose_for(hero_id,name,t) for t in times]
    timeline=accessor(times*seconds)
    samplers=[];channels=[]
    def track(node,path,values):
        channels.append(dict(sampler=len(samplers),target=dict(node=ids[node],path=path)))
        samplers.append(dict(input=timeline,output=accessor(values)))
    track('Hips','translation',[y for r,y in frames])
    for node in ids:
        values=Rotation.from_euler('XYZ',[r[node] for r,y in frames],degrees=True).as_quat()
        track(node,'rotation',values)
    return dict(name=name,samplers=samplers,channels=channels)

def chibi_head(hero):
    # Keep face details indexed. Group the hair by shade for wardrobe and Dawn dyes.
    source=Path(__file__).with_name(hero['id'][6:]+'.npz')
    with np.load(source) as data:
        points,colors,indices=(data[k] for k in ('points','colors','indices'))
    base=rgb(hero['visual']['hair'])*255
    factors=colors@base/(base@base)
    hair=(np.max(abs(factors[:,None]*base-colors),axis=1)<.75) & (factors>.42) & (factors<1.08)
    shade=np.where(hair,np.round(factors,2),0)
    order=np.argsort(shade,kind='stable')
    remap=np.empty_like(order)
    remap[order]=np.arange(len(order))
    values=shade[order]
    edges=np.flatnonzero(np.diff(np.r_[0,values,0]))
    head=nodes[ids['Head']]
    head['extras']={'hair':[[int(a),int(b),float(values[a])] for a,b in zip(edges,edges[1:]) if values[a]]}
    head['mesh']=len(meshes)
    attrs=dict(POSITION=accessor(points[order]),COLOR_0=accessor(colors[order],'B'))
    meshes.append(dict(primitives=[dict(attributes=attrs,indices=accessor(remap[indices],'H'),material=0)]))
    return points[:,1].max()

built=0
for hero in cast:
    # Shared Arena heroes are built by build-duo.py, with the same animation rig.
    if hero['visual'].get('glb','').startswith('assets/arena/'):
        continue
    if opt.only and hero['id']!=opt.only:
        continue
    built+=1
    views=[];buf=bytearray();nodes=[];ids={};meshes=[];acc=[];pieces={}
    sculpt(hero)
    chibi=hero['id'].startswith('chibi_')
    if chibi:
        del pieces['Head']
        crown=chibi_head(hero)
    for name,faces in pieces.items():
        pos,colors=zip(*faces)
        p=accessor(np.array(pos).reshape(-1,3))
        color=accessor(np.repeat(np.round(np.array(colors)*255),3,axis=0),'B')
        # Retain dye masks as ranges of triangles for custom colours and Dawn.
        masks={}
        for dye in ('hair','outfit'):
            base=rgb(hero['visual'][dye])
            factors=np.array(colors)@base/(base@base)
            good=np.max(abs(factors[:,None]*base-colors),axis=1)<1e-6
            indices=np.where(good,np.round(factors,3),0)
            edges=np.flatnonzero(np.diff(np.r_[0,indices,0]))
            masks[dye]=[[int(i*3),int(j*3),float(indices[i])] for i,j in zip(edges,edges[1:]) if indices[i]]
        nodes[ids[name]]['extras']=masks
        nodes[ids[name]]['mesh']=len(meshes)
        meshes.append(dict(primitives=[dict(attributes=dict(POSITION=p,COLOR_0=color),material=0)]))
    clips=[animation(k,d,hero['id']) for k,d in durations.items()]
    height=hero['visual']['height']
    scale=height/(2.258 if hero['visual']['hairStyle']=='spiky' else 2.14)
    if chibi:
        scale=float(height/(1.542+crown))
    nodes.append(dict(name='Rig',scale=[scale]*3,children=[0]))
    g=dict(asset=dict(version='2.0',generator='Realm Quest cast'),scene=0,scenes=[dict(nodes=[len(nodes)-1])],
           nodes=nodes,meshes=meshes,buffers=[dict(byteLength=len(buf))],accessors=acc,bufferViews=views,
           animations=clips,extensionsUsed=['KHR_materials_unlit'],
           materials=[dict(doubleSided=True,extensions={'KHR_materials_unlit':{}})])
    raw=json.dumps(g,separators=(',',':')).encode()
    raw+=b' '*(-len(raw)%4)
    path=out/(hero['id']+'.glb')
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(raw)+len(buf)+28,len(raw),b'JSON')+
                     raw+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
    print('wrote', path)
if opt.only and not built:
    raise SystemExit('no cast id '+opt.only)
