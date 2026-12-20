"""Millimetre-scale visual models for Smart Soil. X right, Y up, board at z=0.
Approximate component envelopes for review only. Not manufacturer MCAD.
"""
from pathlib import Path
from math import cos, sin, pi, hypot
from collections import defaultdict

gold=(.94,.71,.26)
tin=(.74,.76,.79)
nickel=(.55,.58,.63)
black=(.065,.071,.088)
rubber=(.13,.14,.16)
ink=(.91,.93,.88)
dark=(.025,.029,.04)
sand=(.70,.52,.34)
glaze=(.04,.22,.53)
blue=(.035,.29,.69)
white=(.93,.91,.83)
meshes=defaultdict(lambda: ([],[]))


def mesh(col, pts, faces):
    verts, polys=meshes[col]
    off=len(verts)
    verts.extend(pts)
    polys.extend(tuple(off+i for i in face) for face in faces)


def export(name):
    root=Path(__file__).parent/"3dmodels"
    root.mkdir(exist_ok=True)
    with (root/(name+'.wrl')).open('w',encoding='ascii') as f:
        f.write("#VRML V2.0 utf8\n# Smart Soil - mm / 2.54 scale in KiCad\n")
        for col,(verts,faces) in meshes.items():
            gloss=.65 if col in (nickel,tin,gold) else .13
            f.write("Shape {\n appearance Appearance {\n material Material {\n diffuseColor %g %g %g "%col)
            f.write("specularColor %g %g %g shininess 0.45\n }\n }\n"%(gloss,gloss,gloss))
            f.write("geometry IndexedFaceSet {\n solid FALSE\n coord Coordinate {\n point [\n")
            f.writelines("%.3f %.3f %.3f,\n"%v for v in verts)
            f.write("]\n }\n coordIndex [\n")
            f.writelines(', '.join(map(str,face))+', -1,\n' for face in faces)
            f.write("]\n }\n }\n")
    meshes.clear()


def prism(poly,z,h,c,axis='z'):
    n=len(poly)
    v=[(x,y,w) if axis=='z' else (w,x,y) if axis=='x' else (y,w,x)
       for w in (z,z+h) for x,y in poly]
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    mesh(c,v,faces)


def box(x,y,z,w,d,h,c,r=0,axis='z'):
    # Origin at the centre of the lower face. Radius is in the extrusion plane.
    if axis=='x': x,y,z,w,d,h=y,z+h/2,x-w/2,d,h,w
    if axis=='y': x,y,z,w,d,h=z+h/2,x,y-d/2,h,w,d
    r=min(w/2,d/2,r)
    pts=[]
    for i,(a,b) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        for j in range(5 if r else 1):
            t=(i+j/4)*pi/2
            pts.append((x+a*(w/2-r)+r*cos(t),y+b*(d/2-r)+r*sin(t)))
    prism(pts,z,h,c,axis)


def cyl(x,y,z,r,h,c,n=32):
    prism([(x+r*cos(i*2*pi/n),y+r*sin(i*2*pi/n)) for i in range(n)],z,h,c)


def line(x,y,X,Y,z,w,h,c):
    dx,dy=X-x,Y-y
    a=w*dy/(2*hypot(dx,dy))
    b=-w*dx/(2*hypot(dx,dy))
    prism([(x+a,y+b),(X+a,Y+b),(X-a,Y-b),(x-a,y-b)],z,h,c)


# Compact raised vector legends, no font dependency.
font=dict(zip("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-+./",
    [int(s,8) for s in
     "75557 26227 71747 71717 55711 74717 74757 71111 75757 75717 25755 65656 74447 65556 74647 74644 74557 55755 72227 11152 55655 44447 57555 57575 25552 75744 25573 65655 74717 72222 55557 55552 55575 55255 55222 71247 00700 02720 00002 11244".split()]))


def label(s,x,y,z,size,c=ink):
    p=size/5
    x-=p*(4*len(s)-1)/2
    for ch in s:
        mask=font.get(ch,0)
        for row in range(5):
            bits=(mask>>(12-3*row))&7
            i=0
            while i<3:
                if not bits&(4>>i):
                    i+=1
                    continue
                start=i
                while i<3 and bits&(4>>i):
                    i+=1
                box(x+p*(start+i)/2,y+p*(2-row),z,(i-start)*p,p,.02,c)
        x+=4*p


def smd(x,y,z,w=1.6,c=sand,d=.8,h=.55):
    box(x,y,z,w,d,h,tin,.09)
    box(x,y,z+.025,w*.64,d+.01,h,c,.06)


def ic(x,y,z,w,d,n,pitch,mark):
    box(x,y,z+.15,w,d,1.05,black,.18)
    for i in range(n):
        for k in (-1,1):
            a=x+(i-(n-1)/2)*pitch
            box(a,y+k*(d/2+.4),z,pitch*.52,.85,.2,tin)
            box(a,y+k*(d/2+.14),z+.2,pitch*.52,.32,.46,nickel)
            box(a,y+k*d/2,z+.6,pitch*.52,.5,.16,tin)
    cyl(x-w/2+.4,y-d/2+.4,z+1.2,.16,.03,nickel)
    label(mark,x,y,z+1.2,min(.8,w/(len(mark)*.95)),nickel)


def pin(x,y,z,socket=False):
    box(x,y,0,2.46,2.46,z-1.6,black,.24)
    if socket:
        box(x,y,z-3.6,2.51,2.51,2,rubber,.27)
    box(x,y,-2.85,.58,.58,z+3.7,gold)
    cyl(x,y,z,.91,.07,gold,20)
    cyl(x,y,z+.07,.66,.25,tin,16)
    cyl(x,y,-1.98,.68,.36,tin,16)


def electrolytic(x,y,z,r,h,mark,volts):
    box(x,y,z,2*r+.25,2*r+.25,.75,black,.7)
    for off,radius,height,col in [(.75,.98,.65,tin),(1.4,.92,.43,nickel),
                                 (1.83,1,h-2.12,tin),(h-.29,.96,.29,nickel),(h,.91,.06,tin)]:
        cyl(x,y,z+off,r*radius,height,col,40)
    for a in range(-3,4):
        t=a*.15
        line(x-.65*r,y+t*r,x-r*(.89**2-t*t)**.5,y+t*r,z+h+.065,.15*r,.02,black)
    label(mark,x+.4,y+.65,z+h+.07,1.05,black)
    label(volts,x+.4,y-.7,z+h+.07,.8,black)


def usb(x,z):
    # Nickel receptacle with open mouth, black liner and contact tongue.
    y=-26.9
    box(x,y,z,9,7.3,3.24,tin,1.19,'y')
    box(x,-30.58,z+.29,8.4,.15,2.65,dark,1.04,'y')
    box(x,-30.69,z+1.35,6.5,.23,.48,rubber,.2,'y')
    for j in range(12):
        box(x+(j-5.5)*.49,-30.8,z+1.79,.21,.2,.06,gold)
    for i in (-1,1):
        box(x+i*2.5,-27.7,z+3.24,1.25,1.95,.04,rubber,.23)
        box(x+i*4.62,-28.6,z,.47,1.32,.47,tin)
        box(x+i*4.62,-24.8,z,.47,1.32,.47,tin)


def esp():
    z=17.6  # 16 mm socket stack leaves space above the fuse
    box(0,1.5,z-1.6,28,63,1.6,(.045,.064,.077),.85)
    labels=["3V 3V EN 4 5 6 7 15 16 17 18 8 3 46 9 10 11 12 13 14 5V G".split(),
            "G G TX RX 1 2 42 41 40 39 38 37 36 35 0 45 48 47 21 20 19 G".split()]
    for k in (-1,1):
        for i in range(22):
            y=26.67-i*2.54
            pin(k*12.7,y,z,True)
            label(labels[int(k>0)][i],k*10.53,y,z+.01,.93)
    box(0,19.8,z,18,25.5,.81,(.03,.10,.105),.28)
    for k in (-1,1):
        for i in range(14):
            box(k*9,8+i*1.27,z+.14,.98,.71,.69,tin)
        for i in range(6):
            box(k*(.64+i*1.27),7.02,z+.14,.69,.96,.67,tin)
    for j in range(7):
        x=-7.2+2.23*j
        box(x,29.6,z+.83,.53,4.45,.045,gold)
        if j<6:box(x+1.115,31.56 if j%2==0 else 27.64,z+.83,2.23,.53,.045,gold)
    box(0,16.97,z+.81,17.43,18.69,2.55,nickel,.86)
    box(0,16.97,z+3.36,17.06,18.31,.18,tin,.76)
    top=z+3.54
    label("ESP32-S3",0,21.2,top,1.9,rubber)
    label("WROOM-1",0,18.5,top,1.16,rubber)
    label("N16R8",0,16.15,top,1.38,rubber)
    label("CE",4.3,11.6,top,2.2,rubber)
    for i in range(15):
        for j in range(4):
            box(-6+i*.46,10+j*.69,top,.28,.31,.04,black if (i*5+j*9+i*j)%7>2 else nickel)
    for k in (-1,1):
        usb(5.36*k,z)
        x,y=k*6.5,-17.25
        box(x,y,z,5.3,4.5,.64,black,.37)
        box(x,y,z+.64,5,4.26,.56,tin,.31)
        for dx in (-1.97,1.97):
            for dy in (-1.55,1.55):
                cyl(x+dx,y+dy,z+1.2,.24,.10,black,12)
        cyl(x,y,z+1.2,1.41,.96,rubber)
        label("BOOT" if k>0 else "RST",x,-13.92,z,.9)
        label("USB" if k>0 else "UART",5.4*k,-21.5,z,.88)
    ic(-4.55,-7.93,z,6,4.48,8,.66,"CH343")
    ic(4.7,2.2,z,6.2,3.39,3,2,"1117")
    box(4.7,4.7,z+.05,3.32,1.8,.52,tin)
    for x in [-7,-4.35,-1.7]:
        smd(x,4.7,z)
        smd(x,2.85,z,c=black)
    for j in range(5):
        smd(1.7,-3.4-j*1.8,z,c=sand if j%2 else black)
    for i in range(4):
        smd(-7.2+2.2*i,-2.2,z,c=black)
    box(6,-7,z,4.95,4.95,1.49,white,.26)
    cyl(6,-7,z+1.49,1.94,.04,(.91,.82,.63))
    for i,col in enumerate([(.7,.08,.06),(.14,.5,.1),(.1,.3,.8)]):
        box(5.28+.73*i,-7,z+1.53,.43,.67,.06,col)
    smd(0,-16,z,2.1,(.92,.12,.05),1.2,.83)
    export("ESP32_S3_DevKitC_1_N16R8")
def boost():
    # 18 x 9 mm nominal body on dielectric adhesive. Short insulated flying leads.
    z=3.1
    box(0,0,0,15,7,1.9,rubber,.38)
    box(0,0,1.9,18.2,9.2,1.2,black,.28)
    for k in (-1,1):
        for j in (-1,1):
            y=3.2*j
            cyl(k*7.85,y,z,.91,.09,tin)
            cyl(k*7.85,y,z+.09,.55,.33,nickel)
            col=(.75,.045,.03) if k==j else dark
            line(k*7.85,y,k*12,j*4,z+.33,1.01,1.0,col)
            cyl(k*12,j*4,.28,.50,z+.62,col)
            cyl(k*12,j*4,0,1,.37,tin)
            cyl(k*12,j*4,-2.2,.4,2.42,tin)
            label("+" if k==j else "-",k*6.39,y,z+.01,.84)
    box(-.67,1.17,z,4.85,4.93,2.1,rubber,.62)
    cyl(-.67,1.17,z+2.1,2.23,.28,(.24,.25,.26))
    label("3R3",-.67,1.17,z+2.4,1.09,dark)
    ic(3.63,1.42,z,2.98,1.66,3,.93,"DC")
    smd(-.69,-2.61,z,4.39,dark,2.17,1.38)
    box(-1.84,-2.61,z+1.45,.25,2.18,.04,nickel)
    for x in (-4.62,6.35):
        box(x,0,z,1.65,3.13,1.05,tin,.14)
        box(x,0,z+.08,1.67,2.13,1.08,sand,.15)
    for i,txt in enumerate("AB"):
        label(txt,7.68,-1.1-i*1.05,z,.71)
        for dx in (-.31,.31):
            box(6.42+dx,-1.19-i*1.05,z,.4,.65,.1,tin,.15)
        smd(3.98,-1.32-i*1.39,z,1.63,dark)
    smd(-7.63,.1,z,1.37,(.94,.8,.26))
    smd(-5.02,-2.8,z,1.55,dark)
    export("Boost_5V_Wire")


def charger():
    z=5.6
    box(0,0,4,45,20,1.6,blue,.49)
    for i,name in enumerate(["IN","G","G","B+"]):
        x=-5.08+i*2.54
        pin(x,-8,z)
        label(name,x,-6.27,z,.75)
    for v in (-1,1):
        label("+" if v<0 else "-",15,v*7,z,1.35)
        for k in (-1,1):
            x,y=18.64*k,4.75*v
            # Open right angle sockets
            box(x,y,z,6.46,6.07,.53,white,.22)
            for sign in (-1,1):
                box(x,y+2.76*sign,z+.53,6.46,.58,4.76,white)
                box(x,y+sign*1.04,z+2.38,5.6,.53,.53,gold)
                box(x-3.65*k,y+sign*1.04,z,.95,.66,2.8,tin)
                box(x,y+sign*1.93,z+5.29,6.46,1.88,.67,white)
            box(x-k*2.8,y,z+.53,.74,5.13,4.76,white)
            box(x-k*1.88,y,z+5.29,2.54,5.5,.67,white)
    electrolytic(-10,4.45,z,3.24,7.1,"47","50V")
    box(5.34,4.1,z,8,8,4.4,(.32,.335,.35),1.19)
    cyl(5.34,4.1,z+4.4,3.33,.14,(.27,.285,.3))
    label("100",5.34,4.1,z+4.55,1.53)
    ic(-2.68,2.47,z,4.65,3.83,5,.81,"CN3791")
    smd(5.53,-3.48,z,6.4,black,3.2,.92)
    label("R050",5.53,-3.48,z+.96,1.06)
    smd(-10.3,-2.57,z,5.21,black,2.85,1.92)
    box(-11.48,-2.57,z+1.97,.37,2.81,.06,ink)
    for i in range(5):
        smd(11.85,6.11-i*2.43,z,2.54,black if i%2 else sand,1.31)
        smd((-5+i*2.5) if i<3 else (6.1+(i-3)*2.1),-3.44 if i<3 else -7.76,z,1.72,black if i%2 else sand)
    label("MPPT",-.57,7.5,z,1.33)
    for i in range(2):
        smd(9.74+2.81*i,-7.96,z,1.95,[(.86,.12,.06),(.17,.66,.06)][i],1.45)
    export("Module_CN3791_MPPT")


def meter(shunt="R100"):
    z=5.6
    box(0,0,4,20.5,19.5,1.6,(.025,.19,.45),.7)
    for i,name in enumerate("VCC GND SDA SCL AL VB - +".split()):
        x=-8.89+2.54*i
        pin(x,7.62,z)
        label(name,x,5.65,z,.87)
    ic(-3.16,.44,z,4.16,3.57,5,.73,"226")
    smd(5.02,-.03,z,6.43,black,3.1,1.05)
    label(shunt,5.02,-.03,z+1.10,1.11)
    for i in range(4):
        smd(-8.12,3.28-i*2.1,z,2.46,sand if i==3 else black,1.21)
    for i in range(3):
        smd(1.54+i*3.14,3.44,z,2.1,black,1.14)
    for k in (-1,1):
        x=6.63*k
        cyl(x,-6.45,z,2.26,.13,gold)
        cyl(x,-6.45,z+.13,1.25,.03,dark)
        label("+" if k>0 else "-",x,-3.15,z,1.0)
        for j in range(3):
            box(k*2.06,-4.11-j*.83,z,1.34,.56,.07,tin,.18)
    label("INA226",0,-8,z,1.07)
    export("Module_INA226" if shunt=="R100" else "Module_INA226_"+shunt)


def fuse():
    # BLX-A covered holder. Longitudinal ribs, end latches and inspection slots.
    box(0,0,.16,26.4,10.36,2.44,black,.65)
    box(0,0,2.6,26.15,10.21,3,rubber,.57)
    box(0,0,5.55,25.86,9.91,7.07,black,1.22,'x')
    for k in (-1,1):
        box(11.25*k,0,-3,.68,1.05,3.55,tin)
        box(11.85*k,0,12.62,1,6.3,.3,rubber,.23)
        box(13.03*k,0,3,.53,5.72,5.56,rubber)
        for j in (-1,1):
            box(8.24*k,4.99*j,3.68,4.42,.63,6.01,black,.24)
            box(8.24*k,5.31*j,4.72,3.1,.1,1.43,dark)
            box(8.24*k,5.37*j,5.01,2.58,.12,.54,nickel)
        for j in range(5):
            box(k*(6.3+j*1.08),0,12.62,.49,7.73,.4,rubber,.15)
    box(0,0,12.62,10.9,5.3,.04,rubber,.27)
    label("BLX-A",0,1.03,12.67,1.45,ink)
    label("5X20",0,-1.05,12.67,1.03,tin)
    export("Fuseholder_BLX_A")


def terminal():
    green=(.024,.38,.18)
    box(1.75,-.45,.17,8,8.3,4.05,green,.26)
    for x in (0,3.5):
        box(x,0,-3.1,.83,.85,3.65,tin)
        box(x,-.45,4.18,3.48,8.25,5.25,green,.21)
        cyl(x,1.58,9.43,1.45,.05,dark)
        cyl(x,1.58,9.48,1.18,.12,tin)
        line(x-.71,.87,x+.71,2.29,9.61,.27,.04,rubber)
        box(x,-2.42,9.44,2.54,2.91,.05,dark,.35)
        box(x,-2.42,9.49,1.85,2.25,.03,nickel,.19)
        box(x,-2.42,9.52,1.46,1.94,.03,dark,.2)
        for side in (-1,1):
            box(x+side*1.56,-.45,9.42,.27,8,.62,green,.075)
        box(x,3.66,5.2,2.34,.11,2.73,(.018,.25,.12),.09)
    export("Terminal_Ext_SW_P3.50")


def bms_external():
    # Separate reference model for pack assembly, never fitted to the main PCB.
    green=(.025,.355,.155)
    box(0,0,0,35,7.5,1,green,.19)
    for i in range(6):
        x=-15.52+3.57*i
        ic(x,0,1,3.12,4.48,4,.73,"8205")
    ic(12.98,1.06,1,3.02,1.74,3,.95,"DW01")
    for x in (7.4,9.2,16):
        smd(x,1.1,1,1.38,sand if x==16 else black)
    for x,y,t in [(-15.4,0,"B-"),(15.4,0,"B+"),(7,2.1,"P-"),(7,-2.1,"P+")]:
        box(x,y,-.07,3.38,2.37 if y else 4.3,.08,tin,.32)
        label(t,x,-2.9 if not y else y,1.03,.76)
    export("BMS_1S_6MOS_external")


def build():
    for model in (esp,boost,charger,meter,fuse,terminal,bms_external):
        model()
    meter("R010")


if __name__ == "__main__":
    build()
