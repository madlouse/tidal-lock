"""Salvage operator and lockdown watch. All poses share these original parts."""
from forms import *
from cinder import stud, black, rubber, steel, oxide, edge, blue, inset, pad, gunmetal, ivory

charcoal = swatch('222c32', CLOTH)
elastic = swatch('24292c', RUBBER)
dark = swatch('292e2e', WEB)
webbing = swatch('515749', WEB)
trim = swatch('898975', WEB)
cloth = swatch('495a62', CAMO)
canvas = swatch('505549', CLOTH)
khaki = swatch('737560', CLOTH)
kevlar = swatch('394851', SHELL)
plate = swatch('353e3b', PAINT)
stripe = swatch('fdf4df', BAND)
glass = swatch('b49471', LENS)
optic = swatch('325261', IRIS)
lace = swatch('a79b80', WEB)
boot = swatch('474944', RUBBER)
harness = swatch('4c4d41', WEB)
shemagh = swatch('797663', SCARF)
foam = swatch('333a39', RUBBER)


def mask(m):
    # Nested cheek, mouth, nose and jaw contours below the goggles.
    def face(point,t,k):
        x,y,z = point
        front = max(0,sin(t))
        nose = 23*math.exp(-((z+28)/22)**2)*front**17
        ridge = 1.6*sin(z*.28+abs(x)*.09)*front**3
        y += nose+ridge+6*math.exp(-((z+65)/13)**2)*front**8
        z += 1.7*cos(t*7+k*.54)
        return (x,y,z), 1+ridge*.045
    m.loft(charcoal,[(-145,26,33,40),(-138,44,55,34),(-124,61,71,26),
        (-112,68,79,24),(-104,70,81,23),(-97,72,80,22),(-86,76,82,20),(-80,77,84,19),
        (-70,78,82,16),(-61,80,86,15),(-53,81,88,13),(-46,82,89,13),
        (-39,84,88,10),(-32,84,90,9),(-26,84,92,7),(-19,85,94,5),
        (-7,88,96,0),(19,91,101,0),(55,88,95),(84,73,77),(105,42,46)],44,.92,face)
    m.padded(charcoal,[(-199,63,64,-6),(-155,69,70,-2),(-117,72,72),
                        (-92,77,76),(-58,72,72)],crumple=2)
    for s in (-1,1):
        # Chin strap and buckle are separate from the close-fitting hood.
        m.tube(dark,[(s*95,34,29),(s*91,41,-16),(s*83,44,-62),
               (s*74,52,-91),(s*58,75,-110),(s*39,80,-130),
               (s*16,70,-142),(0,67,-143)],(9,2.8),10,(0,1,0))
        m.tube(webbing,[(s*94,-52,-30),(s*90,-29,-70),
               (s*80,27,-78),(s*77,56,-86),(s*64,76,-91),
               (s*42,97,-96),(s*18,107,-101),(0,107,-101)],(8.5,2.5),10,(0,0,1))
        m.box(black,(s*78,55,-85),(10,30,24),3,(0,13*s,23*s))
        m.box(steel,(s*83,58,-86),(4,21,20),1.6,(0,13*s,23*s))
        m.box(black,(s*85,59,-86),(4,15,14),1,(0,13*s,23*s))
        m.box(webbing,(s*87,60,-86),(4,8,17),1,(0,13*s,23*s))
        if m.mid:
            m.box(oxide,(s*89,43,-45),(9,24,10),2,(0,16*s,23*s))
            m.box(black,(s*87,46,-53),(6,20,4),1,(0,16*s,23*s))
            m.tube(shade(charcoal,1.25),[(s*28,103,-39),(s*47,89,-56),
                   (s*57,81,-67),(s*66,65,-77)],1.2,6)
            m.tube(dark,[(s*31,98,-19),(s*51,82,-39),(s*61,74,-65),
                   (s*56,78,-78)],1,6)


def goggles(m):
    # A concave nose cutout and continuous wrap. Front faces toward positive Y.
    def visor(t,v,d=0):
        a=t*1.25
        ends=max(0,abs(t)-.86)/.14
        notch=21*math.exp(-(t/.19)**2)
        bottom=-37+notch+19*t*t+ends*3
        top=18-3*t*t-ends*4
        z=bottom+(top-bottom)*v
        arch=2.2*(1-4*(v-.5)**2)
        size=1+d*.007
        return (104*sin(a)*size, (113+arch+d)*cos(a)+14+v*.7, z)
    n=m.detail(52)
    rows=[]
    for k in range(m.detail(9)+1):
        v=k/m.detail(9)
        row=[]
        for i in range(n+1):
            t=1-i*2/n
            color=shade(glass, .72+.27*(1-t*t)*sin(pi*v))
            row.append(m.vertex(visor(t,v),color))
        rows.append(row)
    m.surface(rows,sealed=False,cap=False)
    for v in (0,1):
        for c,d,r in [(black,-4,6.2),(oxide,0,3.1),(rubber,1.4,1.4)]:
            m.tube(c,[visor(-1+i*2/n,v,d) for i in range(n+1)],r,8)
    for s in (-1,1):
        m.tube(black,[visor(s,i/4,-1) for i in range(5)],6,9)
        m.box(black,(s*96,51,0),(15,38,32),4,(0,0,15*s))
        m.box(oxide,(s*103,53,1),(6,24,25),2,(0,0,15*s))
        m.box(dark,(s*106,54,1),(4,15,15),1,(0,0,15*s))
        if m.mid:
            m.box(trim,(s*108,54,2),(3,8,2),.6,(0,0,15*s))
            m.box(trim,(s*108,54,-2),(3,8,2),.6,(0,0,15*s))
    m.tube(black,[visor(t,0,-2) for t in (-.2,-.1,0,.1,.2)],5,8)


def helmet(m):
    # Raised sides above the comms. Low back coverage follows the skull.
    def shape(point,t,k):
        x,y,z=point
        arc=sin(t)
        z += (min(0,arc)*53+max(0,arc)*6)*max(0,1-(z-24)/98)
        return (x,y,z),1
    m.loft(kevlar,[(15,110,118,-3),(23,113,122,0),(38,113,121),
        (59,109,116),(83,98,103),(102,82,86),(117,58,63),(125,35,37),(128,14,16)],
        40,.92,shape)
    m.loft(black,[(11,107,117,-1),(15,113,123),(20,115,124),(24,114,123)],
           40,.92,shape,cap=False)
    m.loft(steel,[(21,115,124),(24,115,124),(26,113,122)],40,.92,shape,cap=False)
    # Front plate, counterweight and cloth cover seam.
    m.box(gunmetal,(0,119,57),(69,14,62),5,(-17,0,0))
    m.box(black,(0,126,57),(49,16,53),6,(-17,0,0))
    m.box(blue,(0,136,60),(34,11,38),3,(-17,0,0))
    m.box(black,(0,-122,13),(109,33,57),7,(13,0,0))
    m.box(canvas,(0,-135,13),(92,22,48),6,(13,0,0))
    for s in (-1,1):
        # Accessory rail, retaining clip and edge trim.
        m.tube(oxide,[(s*91,83,39),(s*109,53,54),(s*113,24,52),(s*117,-33,35),
                      (s*100,-76,11),(s*78,-99,-21)],(13,5),9,(0,0,1))
        m.tube(black,[(s*103,77,39),(s*114,48,49),(s*119,17,46),(s*118,-35,31),
                      (s*104,-76,7)],3.7,7)
        m.box(plate,(s*111,-4,54),(14,83,14),3,(14,9*s,0))
        m.box(webbing,(s*34,-137,12),(15,21,56),2,(13,0,0))
        if m.mid:
            m.tube(dark,[(s*30,110,67),(s*29,92,93),(s*24,57,119),
                         (s*22,15,129),(s*24,-43,124),(s*28,-84,103),
                         (s*32,-98,80),(s*38,-104,55)],2.3,6)
            m.tube(webbing,[(s*78,34,91),(s*86,4,89),(s*84,-22,86),(s*74,-55,85)],(18,3),10,(0,0,1))
            m.box(black,(s*83,73,56),(35,10,17),3,(-18,4*s,-45*s))
            for i in range(7):
                m.box(steel,(s*118,26-i*9,64-i*2.35),(4,4,8),1,(14,0,0),1)
            for x,y,z in [(106,67,36),(118,27,41),(120,-38,26),(100,-76,8)]:
                stud(m,(s*x,y,z),(s,0,0),5.2,plate)
            for z in [38,79]:
                stud(m,(s*26,127-(z-38)*.31,z),(0,.96,.3),4.4,steel)
    m.box(black,(0,-30,125),(47,64,14),5,(12,0,0))
    m.box(kevlar,(0,-31,132),(39,52,9),3,(12,0,0))
    if m.mid:
        m.box(trim,(0,-37,137),(19,23,3),1,(12,0,0))


def headset(m):
    for s in (-1,1):
        m.oval(black,(s*94,-7,-25),(27,47,60),20,13,(9,0,0),.8)
        m.oval(plate,(s*109,-7,-23),(24,42,55),20,12,(9,0,0),.68)
        m.box(oxide,(s*127,-6,-23),(16,57,67),7,(9,0,0))
        m.box(kevlar,(s*136,-6,-21),(5,46,52),2,(9,0,0))
        m.tube(gunmetal,[(s*112,-15,57),(s*127,-9,29),(s*137,1,8),
                          (s*139,0,-16),(s*132,13,-34)],3.6,8)
        m.tube(black,[(s*106,-28,-53),(s*117,-49,-43),(s*118,-69,-16),
                      (s*105,-97,7),(s*83,-103,19),(s*47,-117,25)],3.5,7)
        if m.mid:
            m.box(dark,(s*138,-8,-22),(6,49,16),2,(10,0,0))
            m.box(trim,(s*141,-8,-21),(3,33,4),.8,(10,0,0))
            for y,z in [(-24,-42),(10,-37),(-27,0),(5,6)]:
                stud(m,(s*136,y,z),(s,0,0),3)
    # Headset mic on the wearer's left.
    m.tube(black,[(-120,19,-41),(-117,53,-75),(-103,84,-100),
                  (-85,110,-103),(-60,123,-95),(-43,127,-88)],4.5,9)
    m.oval(elastic,(-38,128,-88),(24,13,13),16,8,(0,14,-7),.77)
    if m.mid:
        m.rod(gunmetal,(-68,121,-98),(-57,125,-95),7,10,rim=1.4)
        for y in (-11,0,11):
            m.box(black,(-38+y,141,-88-y*.24),(4,1,12),.4,(0,15,0))


def night_vision(m):
    # Folded twin optical pods above the operator's line of sight.
    m.box(black,(0,145,84),(31,17,44),4,(-14,0,0))
    m.rod(steel,(-23,145,97),(23,145,97),9,15,rim=2)
    m.box(oxide,(0,140,109),(84,20,17),4,(16,0,0))
    for s in (-1,1):
        m.box(black,(s*35,127,113),(22,39,21),4,(30,0,0))
        with m.place((s*34,83,105),(33,0,-s*4)):
            m.rod(black,(0,-16,0),(0,79,0),20,22,rim=2)
            for y,length,r,c in [(-17,9,23,rubber),(-7,17,23,gunmetal),(9,11,24,black),
                                  (18,28,21,oxide),(46,4,22,steel),(50,13,24,black),
                                  (63,18,23,plate),(81,8,24,gunmetal)]:
                m.rod(c,(0,y,0),(0,y+length,0),r,20,rim=1)
            if m.mid:
                for y in (1,6,54,58,66,70,77):
                    m.rod(rubber,(0,y,0),(0,y+2,0),24,18,rim=.5)
                m.box(kevlar,(s*19,22,11),(16,29,16),3)
                stud(m,(s*25,23,12),(s,0,0),5.5)
            m.rod(inset,(0,88,0),(0,90,0),20,22)
            m.oval(optic,(0,90,0),(16,3,16),20,9)
            m.rod(black,(0,-20,0),(0,-16,0),17,18)


def watch(m):
    # Watch issue bridge camera, radio strobe and identification band.
    m.box(plate,(0,140,68),(63,27,38),6,(-12,0,0))
    m.box(black,(0,153,70),(55,8,29),3,(-12,0,0))
    m.rod(steel,(9,144,68),(9,162,68),13,18,rim=2)
    m.rod(inset,(9,162,68),(9,164,68),11,18)
    m.oval(optic,(9,164,68),(8,2,8),14,8)
    m.box(stripe,(-14,158,70),(10,3,7),1.4)
    m.box(stripe,(0,-148,13),(50,6,17),2,(13,0,0))
    for s in (-1,1):
        m.tube(stripe,[(s*27,100,81),(s*51,91,84),(s*71,76,84),
                       (s*86,58,82),(s*99,38,75)],(10,3),8,(0,0,1))


def make_operator(parts):
    head=parts('Head')
    mask(head)
    goggles(head)
    helmet(head)
    headset(head)
    night_vision(parts('Optics'))
    watch(parts('Watch'))
    carrier(parts('Body'))
    pack(parts('Pack'))
    belt(parts('Belt'))
    for s,suffix in [(-1,'L'),(1,'R')]:
        for name,model in [('Upper',upper),('Fore',forearm),('Thigh',thigh),
                           ('Shin',shin),('Shoe',shoe)]:
            model(parts(name+suffix),s)


# Torso coordinates are local to the pelvis. The outer bands, rolled collar,
# pack straps and cables follow the garment section rather than a flat plane.
def scarf(m):
    def drape(point,t,k):
        x,y,z=point
        fall=sin(t)**2*max(0,sin(t))
        y+=13*fall*sin(z*.061-.9)
        f=(z-424)/204
        z-=94*fall*(1-f*.76)+x*.16+6*cos(t*3+f*8)
        dy=3.8*cos(t*9+f*11)+1.6*sin(t*13-f*12)
        # Undersides, the rolled selvage, then the next layer. Each
        # tint follows an actual return of the cloth around the collar.
        fold = (.66,.82,1.03,.64,.91,1.06,.79,.59,1.04,1.09,.82,.62,1.03,1.06,.9,.7,.7)
        return (x+dy*cos(t),y+dy*sin(t),z),(.95+dy*.032)*fold[k]
    m.loft(shemagh,[(453,113,100,42),(460,126,122,44),(475,143,132,41),
        (482,132,126,43),(493,157,134,39),(510,159,141,41),(520,142,132,45),
        (524,139,128,45),(538,156,139,43),(553,148,136,40),(561,132,126,43),
        (566,121,119,47),(577,142,128,44),(584,136,115,45),
        (590,115,107,50),(592,94,86,54),(570,80,75,55)],44,.86,drape)
    # Short folded edges with a diagonal bias below the neck.
    for i in range(3):
        pts=[]
        for j in range(18):
            a=(j/17-.5)*2.18
            x=127*sin(a)
            pts.append((x,44+(138-i*4)*cos(a),
                        495+i*30-(72-10*i)*cos(a)**3-x*(.16-.025*i)))
        m.tube(shade(shemagh,.74+(.14*i)),pts,(14,9),10,(0,0,1))
        if m.mid:
            m.tube(trim,[(x,y+7,z-4) for x,y,z in pts],1.6,6)
    if m.mid:
        for i in range(9):
            x=-72+i*11
            z=426-20*sin(i*.3)
            m.tube(lace,[(x,155,z+22),(x+3,176,z+2),
                         (x+6,181,z-7),(x+10,177,z-9-i%3*5)],1.7,5)


def buckle(m,pos,angle=0,size=1):
    with m.place(pos,(angle,0,0)):
        m.box(dark,(0,0,0),(40*size,11*size,36*size),3)
        m.box(steel,(0,6*size,0),(37*size,5*size,32*size),2)
        m.box(rubber,(0,9*size,0),(29*size,4*size,22*size),1.5)
        m.box(harness,(0,12*size,-4*size),(21*size,5*size,29*size),1)
        m.box(black,(0,14*size,3*size),(26*size,3*size,6*size),1)


def pouch(m,pos,rotation=0,small=False):
    # Tensioned base, stiff inner contents, softer folded flap, tape and closure.
    with m.place(pos,(0,0,rotation)):
        h=97 if small else 147
        c=canvas if not small else khaki
        m.padded(c,[(-3,28,24),(4,36,29),(13,37,32),(22,35,29),
             (h*.48,36,32),(h-25,35,30),(h-8,37,31),(h,33,27)],16,.45,2.4,pos[0]*.017)
        m.box(dark,(0,0,h+2),(62,42,23),5)
        if not small:
            m.box(plate,(0,2,h+13),(59,39,28),4)
            m.box(black,(0,0,h+28),(65,40,8),2)
        m.box(webbing,(0,24,h-21),(72,24,63),5,(-7,0,0))
        m.box(trim,(0,34,h-48),(63,4,5),1,(-7,0,0))
        m.box(harness,(0,36,h-32),(21,7,55),2,(-7,0,0))
        m.box(dark,(0,40,h-55),(25,9,20),2,(-7,0,0))
        m.box(steel,(0,45,h-54),(22,3,15),1)
        m.box(webbing,(0,47,h-57),(16,2,15),.8)
        if m.mid:
            m.tube(dark,[(-32,33,h-5),(-33,36,h-40),(-27,36,h-50),
                         (0,37,h-52),(27,36,h-50),(33,36,h-44),(32,33,h-5)],1.8,6)
            for s in (-1,1):
                m.tube(trim,[(s*28,29,9),(s*33,27,29),(s*32,27,h-23)],1.1,5)
            if not small:
                m.tube(webbing,[(-31,0,h-12),(-28,2,h+31),(0,3,h+39),
                                 (28,2,h+31),(31,0,h-12)],(6,3),8,(0,1,0))
                for z in (18,55):
                    m.box(webbing,(0,31,z),(64,7,19),2)


def carrier(m):
    # From stretched waistband through abdomen and ribcage to shoulder yoke.
    m.padded(cloth,[(-36,143,102,0),(-26,160,118,-4),(-3,169,116,2),
        (24,161,111,1),(48,169,115,8),(65,166,107,7),(84,154,107,4),
        (103,162,118,9),(124,165,117,8),(145,159,116,7),
        (171,155,111,10),(222,156,111,11),(312,177,117,21),
        (386,191,120,23),(441,205,117,32),(484,221,101,35),
        (511,212,93,39),(531,164,84,40),(554,97,68,48)],32,.81,6.5,.9)
    m.padded(canvas,[(123,166,122,11),(139,182,132,14),(211,184,136,15),
        (255,184,139,17),(320,191,139,22),(376,192,133,27),
        (429,169,124,29),(463,154,103,30)],26,.76,2.8)
    m.loft(plate,[(120,155,131,15),(134,175,143,15),
        (309,179,145,20),(388,169,145,22),(439,147,128,27)],24,.56)
    m.box(canvas,(0,149,285),(284,44,286),15,(-4,0,0))
    for j in range(3):
        z=295+38*j
        m.box(dark,(0,175,z),(273,8,24),3)
        for i in range(7):
            m.box(webbing,((i-3)*38,181,z),(33,9,25),1.8,steps=1)
    for s in (-1,1):
        m.tube(dark,[(s*150,-123,151),(s*170,-90,245),(s*165,-85,398),
                 (s*151,-65,488),(s*141,-8,535),(s*142,61,541),
                 (s*153,113,492),(s*153,141,437),(s*132,162,365),
                 (s*111,167,291)],(31,13),10,(1,0,0))
        strap=[(s*136,-94,430),(s*140,-69,511),(s*138,-2,550),
               (s*145,80,544),(s*148,137,480),(s*151,155,437),
               (s*127,173,361),(s*119,177,307)]
        m.tube(harness,strap,(23,8),9,(1,0,0))
        buckle(m,(s*129,177,355),13)
        buckle(m,(s*151,151,467),24,.9)
        if m.mid:
            m.tube(trim,[(x-s*14,y+4,z+3) for x,y,z in strap],1.45,6)
            m.tube(dark,[(x+s*14,y+4,z+3) for x,y,z in strap],1.8,6)
            for i in range(4):
                m.box(webbing,(s*180,6,167+i*38),(16,184,23),4)
        pouch(m,(s*169,97,137),-s*65,True)
    for i in range(4):
        pouch(m,((i-1.5)*76,175-abs(i-1.5)*4,109+(i%2)*5),(1.5-i)*5)
    # Cloth ID patch and sewn diagonal motif.
    m.box(black,(0,192,337),(127,9,55),3)
    m.box(canvas,(0,197,337),(117,4,47),1.5)
    for i in range(3):
        m.box(stripe,((i-1)*22,201,337),(11,4,33),1.5,(0,-23,0))
    # Radio handset, grill and flex lead at the left shoulder.
    with m.place((-157,176,414),(13,-13,14)):
        m.box(black,(0,0,0),(66,33,91),11)
        m.box(blue,(0,15,0),(58,12,79),5)
        m.box(inset,(0,22,6),(44,5,44),2)
        for i in range(5):
            m.box(oxide,(0,25,-9+i*8),(39,3,4),1)
        if m.mid:
            m.box(bright,(0,24,-26),(12,3,5),1)
            for s in (-1,1):
                stud(m,(19*s,21,-27),(0,1,0),3)
        m.rod(gunmetal,(0,0,-34),(0,0,-66),8,11,rim=1.4)
    cable=[(-148,166,356),(-154,188,328),(-170,192,309),(-178,182,278),
           (-164,174,254),(-155,152,238)]
    m.tube(black,cable,5,9)
    if m.fine:
        points=[]
        for i in range(70):
            a=i*.91
            u=i/69
            points.append((-155-u*20+6*cos(a),188+6*sin(a),331-42*u))
        m.tube(black,points,2.4,5)
    scarf(m)


bright=swatch('fdac62',LIGHT)


def cargo_pockets(m):
    # A deep lower pocket sits behind the compression straps. The top
    # pocket is softer, with a small welt and a recessed zip under its lip.
    m.padded(shade(dark,.84),[(67,107,34,-191),(93,142,47,-201),
        (266,147,41,-208),(395,151,38,-204),(438,129,38,-196),
        (458,113,30,-187)],28,.49,3.4,.4)
    m.padded(canvas,[(84,104,22,-217),(92,128,34,-223),
        (119,138,47,-225),(178,141,46,-228),(228,140,44,-228),
        (250,134,37,-230),(258,114,26,-231)],32,.43,3.1,2)
    m.padded(shade(khaki,.89),[(279,114,24,-224),(291,138,39,-229),
        (314,143,44,-228),(354,144,41,-227),(391,143,40,-228),
        (418,140,36,-227),(438,121,29,-216)],32,.43,3.6,5)
    m.padded(shade(dark,.79),[(413,139,33,-226),(421,142,37,-223),
        (430,140,37,-222)],28,.41,1.1,0)
    m.padded(shade(canvas,1.08),[(423,143,40,-223),(433,143,40,-222),
        (447,133,36,-216),(459,122,28,-204),(468,98,19,-193)],32,.43,2.8,3)
    # Repeating webbing has a different path and tension at each cinch.
    for z,d,h in [(150,271,24),(192,275,24),(231,271,26),(306,270,25)]:
        if not m.mid and z in (150,192):
            continue
        path=[(-135,-246,z+1),(-113,-d+2,z+2),(-94,-d,z+2),
            (-41,-d-3,z-2),(0,-d-2,z-3),(49,-d-2,z-1),
            (92,-d,z+1),(112,-d+1,z+1),(136,-247,z-1)]
        m.tube(shade(webbing,1.09),path,(h/2,4),8,(0,0,1))
        if m.fine:
            m.tube(shade(trim,.88),[(x,y-2.1,t+h*.38) for x,y,t in path],.91,5)
            for x in (-54,-19,16,52):
                m.tube(shade(dark,.82),[(x,-d-5,z-12),(x,-d-7,z-3),
                    (x,-d-5,z+9)],1.7,5)
    if not m.mid:
        return
    # Two sliders parked together. Only the dark brake drawcord carries
    # a contrasting end, giving the right shoulder a distinct silhouette.
    lip=[(-137,-238,394),(-130,-249,407),(-112,-257,415),
          (-67,-264,418),(6,-263,417),(72,-263,417),
          (112,-256,418),(138,-245,401),(143,-233,362)]
    m.tube(dark,lip,4.4,7)
    m.tube(shade(trim,.82),[(x,y-2,z+4) for x,y,z in lip],1.8,6)
    for x in (34,56):
        m.box(steel,(x,-267,416),(22,13,9),2,(3,1,3))
        k=1 if x==34 else -1
        m.tube(black,[(x-6,-268,418),(x-3,-280,409),(x+k*5,-289,385),
            (x+k*7,-291,378),(x+k*9,-288,385),(x+6,-270,416)],2.4,6)
        m.box(harness if k==1 else oxide,(x+k*6,-291,380),(8,6,21),1.6,(4,9*k,3))
    if m.fine:
        m.tube(shade(dark,.97),[(-130,-246,305),(-122,-257,296),
              (-58,-268,284),(0,-268,281),(60,-271,284),
              (119,-259,288),(136,-243,311)],3.6,6)
        m.tube(shade(trim,.79),[(-120,-252,439),(-73,-264,438),(0,-263,437),
               (49,-264,436),(113,-254,440)],1.2,5)


def pack(m):
    m.padded(canvas,[(36,122,58,-134),(54,165,84,-143),(106,172,89,-148),
        (163,160,85,-151),(245,175,92,-148),(365,174,96,-142),
        (440,163,98,-133),(458,151,95,-125),(471,149,96,-121),
        (485,138,88,-122),(503,112,72,-118),(517,97,69,-114)],28,.58,5)
    cargo_pockets(m)
    m.box(plate,(0,-273,365),(131,12,66),4)
    m.box(dark,(0,-281,365),(118,6,56),2)
    for i in range(3):
        m.box(stripe,((i-1)*24,-285,366),(13,6,35),1,(0,-23,0))
    if m.fine:
        # Piping around the top seam under both compression straps.
        m.tube(shade(harness,.64),[(-144,-147,470),(-136,-176,470),(-116,-200,472),
               (-81,-213,473),(-49,-215,474),(8,-217,469),(57,-214,466),(99,-210,467),
               (126,-198,470),(144,-162,471)],3.7,6)
    m.tube(shade(dark,.76),[(-69,-132,493),(-54,-144,537),(-32,-146,553),
             (31,-146,553),(54,-145,541),(73,-134,491)],(14,8),10,(0,1,0))
    for s in (-1,1):
        points=[(s*89,-97,53),(s*91,-198,60),(s*96,-268,100),
                (s*94,-281,178),(s*96,-278,219),(s*97,-277,290),
                (s*96,-276,381),(s*97,-273,413),
                (s*99,-268,436),(s*100,-254,454),(s*101,-224,469),
                (s*105,-193,482),(s*109,-146,503),(s*127,-78,500),
                (s*135,-46,474)]
        m.tube(shade(webbing,.83),points,(19,5),10,(1,0,0))
        # The pull of the belt narrows each side pocket. A separate
        # folded cap and a length of tape catch the light above it.
        with m.place((s*154,-167,90),(4,-s*3,0)):
            m.padded(canvas,[(0,26,51,-2),(14,36,58,-1),
                (44,42,64,0),(97,39,62,1),(159,36,59,2),
                (190,35,52,1)],22,.51,2.6,s*2)
            m.padded(shade(khaki,.81),[(134,39,63,0),(140,43,67,0),
                (174,44,65,0),(192,38,61,0),(203,29,54,1)],22,.56,2.3,s)
            m.tube(harness,[(s*24,-34,15),(s*40,-33,51),
                (s*37,-31,103),(s*42,-30,143),(s*43,-30,172),
                (s*31,-31,199),(s*4,-31,201)],(14,3),8,(0,1,0))
            m.box(plate,(s*40,-32,120),(13,37,31),3)
            if m.mid:
                m.box(rubber,(s*46,-32,120),(6,26,14),1.4)
                m.tube(shade(dark,.9),[(s*11,-64,133),(s*35,-48,136),
                       (s*42,-8,136),(s*36,43,138),(s*16,63,137)],3.3,6)
                for z in (43,79):
                    m.tube(webbing,[(s*3,-56,z),(s*14,-65,z),(s*31,-58,z),
                        (s*40,-41,z),(s*44,-23,z),(s*44,16,z+2),(s*40,43,z),
                        (s*27,59,z+3),(s*14,65,z+3),(s*3,56,z+3)],(11,3),8,(0,0,1))
        for z in [144,246,385]:
            m.box(dark,(s*97,-280,z),(53,17,33),4)
            m.box(steel,(s*97,-287,z),(38,8,27),2)
            m.box(webbing,(s*97,-292,z),(28,6,22),1)
        if m.mid:
            m.tube(shade(trim,.83),[(x-11,y-3,z-1) for x,y,z in points],1.2,5)
            m.tube(dark,[(s*114,-243,439),(s*137,-229,420),
                          (s*144,-233,378),(s*141,-242,323),
                          (s*122,-254,297)],3.8,8)
    # Retaining pouch, strain relief and controls on the radio. The wider
    # binding at the mouth of the pouch tucks in under its top wrap.
    with m.place((-146,-141,433),(-7,0,6)):
        m.box(plate,(0,0,0),(67,71,165),6)
        m.box(shade(dark,.8),(0,0,74),(68,73,21),5)
        m.padded(shade(canvas,.88),[(-94,25,27),(-86,37,39),
            (-67,42,43),(-26,40,43),(19,41,43),(31,39,42)],20,.41,2.4,1.3)
        m.loft(shade(harness,.91),[(14,44,47),(34,44,47)],20,.41,cap=False)
        if m.mid:
            m.box(dark,(-38,-4,21),(12,24,21),2)
            m.rod(steel,(-42,-4,22),(-47,-4,22),6.1,9)
            m.rod(rubber,(14,-14,80),(14,-14,98),9,10,rim=1)
            m.rod(oxide,(14,-14,97),(14,-14,99),7,10)
            m.box(webbing,(-40,0,-32),(5,26,94),2)
            m.box(plate,(-34,2,51),(3,46,17),1)
            for i in range(4):
                m.box(black,(-36,-14+i*9,51),(3,4,11),1)
            m.rod(steel,(-6,-15,84),(-6,-15,90),9.1,10)
            m.rod(rubber,(-6,-15,89),(-7,-15,103),8.4,10)
            m.tube(harness,[(-42,-4,19),(-42,-4,66),(-40,-4,80),
                (-32,2,87),(-12,6,88),(21,8,86),(31,9,76),(35,10,30)],
                (9,2.7),8,(0,1,0))
    m.rod(rubber,(-152,-148,474),(-171,-166,594),8,10,r2=6)
    m.rod(black,(-170,-166,581),(-186,-182,777),4.1,10,r2=3.4)
    m.rod(oxide,(-185,-181,763),(-187,-183,785),5,10,rim=1)
    m.tube(black,[(-135,-147,493),(-118,-95,529),(-136,-42,550),
                (-169,13,549),(-175,109,479),(-163,146,449)],5,8)


def belt(m):
    m.padded(cloth,[(-109,113,86,-5),(-91,148,105,-5),(-47,170,120,-2),
        (-11,174,123),(35,165,112),(73,157,112)],26,.72,4)
    m.loft(dark,[(7,179,126),(13,183,130),(59,184,130),(66,175,124)],28,.74)
    m.loft(webbing,[(18,185,132),(56,185,132)],28,.74,cap=False)
    m.box(oxide,(0,133,36),(78,18,50),6)
    m.box(black,(0,144,36),(48,9,35),3)
    m.box(steel,(0,149,36),(28,5,23),2)
    for s in (-1,1):
        m.box(dark,(s*78,122,36),(21,14,66),2,(0,0,-12*s))
        m.box(canvas,(s*162,-72,25),(97,103,119),13,(0,-9*s,28*s))
        m.box(harness,(s*170,-77,59),(99,112,43),9,(0,-9*s,28*s))
        m.box(black,(s*112,114,31),(44,32,78),5,(0,-8*s,-34*s))
        if m.mid:
            m.box(trim,(s*113,124,39),(45,29,14),2,(0,-8*s,-34*s))


def upper(m,s):
    # The segment overlaps the forearm at the olecranon. An asymmetric cap
    # rolls over the shoulder, so the slope stays continuous when raising.
    m.padded(cloth,[(-334,29,35,-5),(-326,52,54,-5),(-307,63,64,-6),
        (-288,63,63,-4),(-274,61,61,-2),(-266,61,64),(-257,62,65),
        (-239,63,65),(-221,65,68,3),(-216,67,68,2),(-201,66,69,3),
        (-173,71,74,5),(-139,77,80,7),(-96,77,86,6),
        (-54,86,95,2),(-25,88,95),(-4,84,91),(19,80,83,-3,-6*s),
        (39,68,71,-5,-13*s),(55,51,56,-8,-21*s),(66,26,31,-10,-29*s)],
        30,.85,6.7,s)
    m.box(kevlar,(0,-60,-284),(84,28,86),12,(4,0,0))
    m.box(plate,(0,-73,-281),(54,16,65),7,(4,0,0))
    # Shorter patch clear of the upper tape. The edge piping follows
    # the sleeve cap around to the tighter back of the upper arm.
    m.box(shade(cloth,.74),(s*78,6,-62),(26,97,107),10,(0,5*s,0))
    m.box(dark,(s*93,6,-58),(9,72,75),4,(0,6*s,0))
    m.box(kevlar,(s*98,6,-60),(7,65,68),3,(0,6*s,0))
    for i in range(3):
        m.box(trim,(s*103,(i-1)*14+6,-56),(3,8,23),1,(23*s,6*s,0))
    if m.mid:
        m.tube(webbing,[(s*80,-43,-21),(s*91,-39,-33),(s*87,-40,-97),
                        (s*84,-27,-109),(s*84,34,-108),(s*88,51,-91),(s*93,48,-24)],2.3,7)
        m.tube(dark,[(s*80,-38,-14),(s*92,-30,-17),(s*95,8,-16),(s*91,50,-16)],2.3,7)
    def armband(p,t,k):
        x,y,z=p
        fold=sin(5*t+.04*z)+.32*sin(11*t-.05*z)
        # A narrow binding pulled tight round the arm. Apply the same
        # bias and taper to the hems, flap and stitching as the tape.
        radial=2.45*fold-4.4+.048*(z+164)
        return (x+radial*cos(t),y+radial*sin(t),
            -166+.724*(z+164)+8.6*cos(t-.8*s)+3*sin(3*t)+1.7*sin(7*t)),(
            1+.123*fold-.15*max(0,cos(t*2+.077*z)))*(.72 if k in (1,4,8) else 1)
    if m.fine:
        for z,w,d in [(-191,82.65,86.7),(-135,85.35,89.45)]:
            stitches=[]
            for i in range(33):
                t=i*2*pi/32
                v,_=armband((w*supercos(t,.89),5+d*supercos(t-pi/2,.89),z),t,0)
                stitches.append(v)
            m.tube(shade(stripe,.68),stitches,.94,4)
        # Rolled edge along the patch, with separate punched eyelets.
        for y in (-19,31):
            for z in (-85,-35):
                m.rod(dark,(s*99,y,z),(s*104,y,z),3,8,rim=.5)
                m.rod(steel,(s*104,y,z),(s*105,y,z),1.66,6)
    m.loft(stripe,[(-196,60,61,5),(-197,79,84,5),(-193,82,86,5),(-175,83,86,5),
        (-164,83,87,5),(-164,86,89,5),(-158,85,89,5),
        (-133,85,89,5),(-129,84,89,5),(-130,64,69,5)],40 if m.fine else 28,.89,armband,cap=False)
    if m.mid:
        # The end wraps around the upper arm. Follow the folded surface
        # at both edges of the band; the top flap is under tension.
        def end(t,z,w,d):
            a=t if s>0 else pi-t
            p=(w*supercos(a,.89),5+d*supercos(a-pi/2,.89),z)
            return armband(p,a,0)[0]
        flap=[end(.295,-190,83,87),end(.29,-179,84,87),
              end(.274,-166,85,88),end(.276,-160,86,90),
              end(.247,-149,86,90),end(.222,-134,86,90)]
        m.tube(shade(stripe,.86),flap,[(11,3),(17,3),(17,4),(17,4),
               (17,3),(13,2.5)],10,(0,1,0))
        if m.fine:
            m.tube(shade(stripe,.61),[end(.37,z,w,d) for z,w,d in
                [(-187,86,89),(-175,87,90),(-161,89,92),(-141,89,92)]],1.45,6)


def forearm(m,s):
    # Along -Z to a gloved wrist, length 0.28 m.
    m.padded(cloth,[(-255,41,44),(-246,48,51),(-234,51,54),(-218,50,51),
        (-207,57,58),(-196,58,58,-2),(-181,55,60,-1),(-166,56,57),
        (-147,57,58,1),(-126,58,60,1),(-107,60,61,1),(-84,62,63),
        (-65,62,64),(-47,65,66),(-30,65,64),(-14,65,65),
        (3,64,65),(21,54,54),(35,32,35)],28,.89,6,2*s)
    m.loft(elastic,[(-300,32,31),(-282,37,36),(-263,39,40),
                    (-251,42,42),(-241,42,42),(-221,38,38)],20,.84)
    m.padded(webbing,[(-253,50,48),(-243,54,52),(-230,53,54),
                      (-216,59,58),(-205,62,61)],24,.86,2.7,s)
    m.box(kevlar,(s*51,0,-226),(16,76,43),4,(0,8*s,0))
    if m.mid:
        for z in (-250,-215):
            m.rod(dark,(0,0,z),(0,0,z+6),52 if z<-240 else 59,20,rim=1)
        for i in range(4):
            m.rod(shade(rubber,.8),(0,0,-275+i*5),(0,0,-273+i*5),41,18)
        for i in range(4):
            m.box(dark,(s*61,(i-1.5)*13,-227),(4,7,31),1.5,(0,8*s,0))
    if s<0:
        # Sealed wrist instrument. The readable face is on the sleeve.
        m.rod(black,(0,0,-261),(0,0,-234),53,20,rim=1.8)
        m.box(black,(-52,-4,-245),(24,53,52),6,(0,0,5))
        m.box(steel,(-64,-6,-245),(7,49,46),3,(0,0,5))
        m.box(inset,(-67,-6,-245),(4,42,39),1.4,(0,0,5))
        if m.mid:
            # Small status bars sit behind the bezel, with a subdued
            # indicator and unlit divisions along the remaining track.
            lit=swatch('be8551',LIGHT)
            for i in range(4):
                m.box(oxide,(-69,-16+6*i,-245),(1.5,3.8,27))
                m.box(lit,(-70,-16+6*i,-251+i*1.65),(1,2.8,12+i*3.3))
            for z in [-261,-229]:
                stud(m,(-66,12,z),(-1,0,0),2)


def thigh(m,s):
    m.padded(cloth,[(-453,42,51),(-433,64,68),(-409,73,78),(-374,74,82),
        (-359,66,81),(-346,72,86),(-328,78,91),(-304,79,88),(-291,73,80),
        (-282,82,93),(-257,85,96),(-239,82,96),(-212,91,101),
        (-151,94,109),(-104,96,114),(-62,98,119),(-14,97,116),(17,82,95),
        (36,74,81),(57,54,61)],26,.81,7,s*2.7)
    m.loft(dark,[(-283,86,96),(-277,88,99),(-245,89,101),(-240,87,100)],
           22,.86,cap=False)
    m.loft(webbing,[(-272,89,100),(-252,90,102)],20,.87,cap=False)
    if s<0:
        m.box(shade(canvas,1.12),(s*88,-12,-174),(66,149,166),14,(0,6*s,0))
        m.box(canvas,(s*95,-10,-124),(70,155,70),9,(0,6*s,0))
        for i in (-1,1):
            m.box(webbing,(s*124,-8+i*44,-152),(14,23,98),5,(0,6*s,0))
            m.box(steel,(s*131,-8+i*44,-185),(8,27,25),3,(0,6*s,0))
            m.box(black,(s*137,-8+i*44,-185),(5,20,16),2,(0,6*s,0))
    else:
        m.box(black,(100,-13,-171),(41,122,207),9,(-14,8,0))
        m.box(plate,(122,-15,-173),(34,101,189),9,(-14,8,0))
        m.box(gunmetal,(126,-53,-85),(37,136,55),7,(20,8,0))
        m.box(rubber,(127,-91,-75),(39,72,58),7,(20,8,0))
        m.box(kevlar,(132,1,-159),(22,99,123),6,(-14,8,0))
        m.box(dark,(138,9,-207),(26,101,33),5,(-4,8,0))
        if m.mid:
            for i in [-22,18]:
                stud(m,(145,i,-167),(1,0,0),5)
                stud(m,(138,i,-213),(1,0,0),4)
    if m.mid:
        m.tube(trim,[(s*43,94,-101),(s*60,86,-185),(s*56,78,-237),
               (s*53,73,-277),(s*43,79,-299),(s*37,76,-346)],1.6,6)
        m.tube(dark,[(s*79,-44,-184),(s*82,-33,-276),
               (s*75,-40,-303),(s*62,-58,-327),(s*58,-52,-371)],3,7)


def shin(m,s):
    m.padded(cloth,[(-365,45,49),(-329,53,58),(-311,57,59),(-289,56,55),
        (-272,66,69,-5),(-253,68,73,-6),(-232,58,68,-9),
        (-224,70,74,-9),(-196,76,80,-11),(-147,77,84,-9),
        (-122,74,82,-11),(-110,67,79,-7),(-94,72,86,-6),(-79,69,78,-4),
        (-66,65,69),(-40,71,79),(-8,73,83),(25,73,78),(54,57,67),(69,40,43)],
        24,.88,6,s*1.9)
    m.loft(dark,[(-103,73,83),(-96,76,85),(-70,77,84),(-64,75,76)],22,.79,cap=False)
    m.oval(black,(0,62,-12),(79,43,105),18,11,(0,0,0),.72)
    m.oval(kevlar,(0,88,-15),(67,30,87),18,12,(-4,0,0),.66)
    m.box(plate,(0,114,-13),(87,16,88),7,(-6,0,0))
    if m.mid:
        for d in (-1,1):
            for z in (-54,29):
                stud(m,(53*d,108,z),(0,1,0),4,oxide)
            m.box(rubber,(d*51,107,-10),(17,20,40),5,(-5,0,-d*20))
        for z in (-30,-10,10):
            m.box(black,(0,123,z),(68,6,8),2,(-6,0,0))
        m.tube(webbing,[(s*58,39,-101),(s*61,43,-160),(s*59,41,-192),
               (s*43,37,-218),(s*50,36,-253)],2,7)
    m.padded(canvas,[(-317,61,67),(-301,63,69),(-276,60,66)],20,.9,3,s)


def shoe(m,s):
    m.loft(boot,[(-63,60,111,29),(-31,61,109,27),(-7,60,98,19),
        (25,55,72,6),(38,56,67,-4),(76,56,66,-4),
        (101,59,65,-5),(123,61,63,-6),(142,53,57,-4)],23,.76)
    m.box(black,(0,50,-75),(134,269,30),13)
    m.box(boot,(0,51,-51),(131,251,27),10)
    m.box(rubber,(0,127,-31),(129,115,53),20,(-9,0,0))
    m.box(dark,(0,42,20),(86,93,99),14,(-22,0,0))
    m.box(black,(0,-63,3),(109,42,105),15,(7,0,0))
    m.rod(canvas,(0,-5,83),(0,-6,124),63,19,rim=3)
    if m.mid:
        for i in range(8):
            m.box(black,(0,-64+i*32,-84),(138,19,17),4)
        for side in (-1,1):
            m.box(boot,(side*55,1,9),(17,104,112),6,(-14,0,0))
            m.box(webbing,(side*62,0,27),(12,100,31),4,(-15,0,0))
            for i in range(5):
                z=-7+i*20
                y=112-11*i
                m.tube(lace,[(41*side,y-13,z),(0,y+2,z+9),(-41*side,y-22,z+16)],3,6)
                m.rod(plate,(40*side,y-15,z),(40*side,y-8,z),6,9)
        m.tube(black,[(-59,108,-16),(-48,142,-17),(-28,161,-22),
                      (27,161,-22),(51,142,-15),(59,108,-16)],3.8,8)
