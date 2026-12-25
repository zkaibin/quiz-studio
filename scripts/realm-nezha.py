# Loaded by build-duo.py -- --realm-nezha <576x975 portrait>.
# Each ring pairs model-space radii with a horizontal span of the portrait.
def portrait(rows, back, tilt=0):
    prev=None
    for y,w,d,left,right,v in rows:
        row=[]
        for i in range(64):
            a=i*pi/32
            u=(left+right+(right-left)*sin(a))/2
            row.append(((w*sin(a),y,d*cos(a)),(u,v+tilt*(u-295))))
        if prev:
            for i in range(64):
                points=[prev[i-1],prev[i],row[i],row[i-1]]
                if cos((i-.5)*pi/32)>0:patch(points)
                else:poly(back,*(p for p,uv in points))
        prev=row

portrait([
 (0,.012,.04,290,310,566),(.018,.127,.16,235,362,556),
 (.056,.225,.236,202,392,539),(.11,.284,.28,188,414,516),
 (.174,.309,.305,181,422,493),(.25,.315,.31,177,424,462),
 (.34,.32,.311,176,421,427),(.425,.345,.32,165,425,391),
 (.52,.38,.346,154,435,354),(.63,.359,.33,163,425,310),
 (.722,.29,.28,183,398,268),(.80,.155,.168,239,344,232),
 (.83,0,0,289,290,225)],black,-.075)
oval(black,0,.367,-.113,.373,.421,.288,40)
skin='eea076'
for s in [-1,1]:
    # Wrap the portrait's ear and bun details around separate rounded volumes.
    for x,y,z,w,h,d,u,v,r,t,back in [
        (.36,.297,.045,.097,.106,.067,150 if s<0 else 454,449 if s<0 else 427,27,37,skin),
        (.355,.799,-.05,.135,.133,.14,147 if s<0 else 425,233 if s<0 else 208,48,47,black)]:
        start=len(V)
        portrait([(y-h*cos(i*pi/20),w*sin(i*pi/20),d*sin(i*pi/20),
                   u-r*sin(i*pi/20),u+r*sin(i*pi/20),v+t*cos(i*pi/20)) for i in range(21)],back)
        V[start:]=[(a+s*x,b,c+z) for a,b,c in V[start:]]
    oval(black,s*.326,.38,-.04,.041,.23,.095)
    tube('c0141e',[(s*.255,.685,-.05),(s*.296,.734,-.05)],[.114,.119],32)
    tube('bd1016',[(s*.32,.716,-.025),(s*.412,.58,-.047),(s*.454,.496,-.068)],[.018,.036,.054])
    for i in range(5):
        x=.204+i*.024
        tube(black,[(s*x,.345,-.13),(s*x,.136,-.116),(s*(x+.066),.003+i*.018,-.14)],[.073,.067,.001])
V[:]=[(x*1.39,y*1.39-.045,z*1.39) for x,y,z in V]
finish('Head')
portrait([(-.059,.209,.144,211,383,717),(.016,.213,.15,235,385,696),
 (.13,.191,.139,244,385,663),(.274,.21,.15,251,381,621),
 (.387,.22,.142,257,371,590),(.456,.119,.107,271,350,572)],suit)
rings(skin,[(.41,.099,.09),(.55,.092,.09)])
hoop('dd921c',0,.417,0,.15,.126,.021,True)
hoop(gold,0,-.027,0,.212,.152,.014,True)
for s in [-1,1]:
    tube('e69517',[(0,-.035,.166),(s*.089,-.159,.17),(s*.214,-.207,.13),(s*.25,-.162,.007)],[.021,.035,.036,.017])
    tube(gold,[(0,-.035,.18),(s*.078,-.065,.184),(s*.05,-.118,.194),(0,-.035,.188)],[.014,.024,.02,.014])
oval('d98316',0,-.045,.194,.033,.044,.023)
finish('Chest')
rings('371a20',[(-.165,.153,.123),(-.1,.207,.14),(.04,.193,.13)])
finish('Hips')
for sign,side in [(-1,'L'),(1,'R')]:
    oval(skin,0,-.109,0,.071,.187,.085,24)
    finish(side+'Arm')
    oval(skin,0,-.09,0,.066,.149,.071,24)
    oval(skin,0,-.233,0,.071,.083,.066,20)
    oval(skin,-sign*.051,-.211,.031,.032,.049,.029)
    finish(side+'Elbow')
    rings('35191e',[(.046,.093,.1),(-.087,.158,.157),(-.241,.163,.17),(-.403,.143,.157)],32)
    finish(side+'Leg')
    for i,c in enumerate(['43191d','70131b','98111b','b7171e']):
        y=.055-.082*i
        r=[.143,.155,.16,.145,.084]
        rings(c,[(y,r[i],r[i]+.014),(y-.082,r[i+1],r[i+1]+.014)],32)
    rings('ce741b',[(-.27,.095,.106),(-.344,.081,.089)],24)
    rings(skin,[(-.34,.073,.077),(-.437,.063,.07)])
    finish(side+'Shin')
    oval(skin,0,-.045,.036,.085,.07,.137,24)
    for i in range(5):oval(skin,sign*(i-2)*.031,-.084,.147-.008*i,.024,.031,.045)
    finish(side+'Foot')
