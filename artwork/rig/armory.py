"""Original Tidal Lock props. Local origin at the reticle, +Y faces the scene."""
from forms import *
from cinder import black, rubber, steel, edge, oxide, inset, gunmetal, ivory, stud, pad

# Baked colors and different edge responses. The warmer stock, cold metal sleeve
# and fine brass bands should still read without any HUD on the weapon.
sand = swatch('978266', PAINT)
umber = swatch('574d3f', PAINT)
bronze = swatch('bc9356', STEEL)
slate = swatch('44545d', PAINT)
carbon = swatch('263237', SHELL)
enamel = swatch('0e393a', PAINT)
surf = swatch('46dfcd', LIGHT)
burlap = swatch('827458', WEB)
chalk = swatch('ddd9be', PAINT)
optic = swatch('638cb6', IRIS)


def badge(m, s, x, y, z, code, accent, size=1.6):
    if not m.mid:
        return
    for i in range(3):
        m.box(accent, (s*x, y-i*5, z), (.8, 2.5, 10-i*2.2), .22, (-28,0,0))
    if not m.fine:
        return
    glyphs = dict(S='111100111001111', M='101111111101101', R='110101110101101',
                  dash='000000111000000', five='111100111001111',
                  six='111100111101111', three='111001111001111')
    for i,g in enumerate(code):
        for j,cell in enumerate(glyphs[g]):
            if cell=='1':
                m.box(chalk,(s*x,y-27-(4*i+j%3-2)*size*s*-1,z+(2-j//3)*size),(.73,size*.98,size*.98))


def ring_tube(m, mat, start, end, r, aperture, n=48, finish=None):
    """Revolved wall with an open centre. No hidden front or rear cap."""
    d = min(.24, .8/(end-start))
    r2 = finish if finish is not None else r
    m.revolve(mat,(0,start,0),(0,end,0),
        [(0,r-.57),(d,r),(1-d,r2),(1,r2-.57),(1,aperture+.51),
         (1-d,aperture),(d,aperture),(0,aperture+.51),(0,r-.57)],n,caps=False)


def recess(m, start, rim, end, outside, inside, count):
    """Open muzzle, recessed face with its own normals, and a rolled rim."""
    # A cylindrical side has radial normals. Interpolating them across
    # a closed end gives a zero normal at the centre and a glittering spot.
    if not m.mid:
        # At this distance the mouth spans a pixel. Keep the dark
        # end and the sleeve on the same surface during simplification.
        m.revolve(oxide, (0,start-3,0), (0,end,0),
                  [(0,outside),(.91,outside),(1,outside-1),(1,inside)],count)
        return
    ring_tube(m, steel, start, rim, outside, inside+.4, count)
    ring_tube(m, gunmetal, rim, end, outside-1, inside, count)
    radius = inside+2
    m.faces.append(tuple(m.vertex((radius*cos(a), start+2, -radius*sin(a)), inset, (0,1,0))
                         for a in angles(m.detail(count))))


def serrated(m, mat, y, r, width, count, slot=1.6):
    for a in angles(count if m.fine else count//2):
        m.box(mat, ((r+.4)*sin(a), y, (r+.4)*cos(a)),(slot,width,1.25),
              .32,(0,a*180/pi,0),1)


def long_glass(m):
    # Eye bell, knurled focus ring, light seal, elevation saddle, flared
    # objective and retractable shade. The scope has a genuine clear bore.
    ring_tube(m, rubber,-128,-110,32,25.8)
    ring_tube(m, inset,-129,-126,29.5,24.8)
    ring_tube(m, steel,-111,-76,32.8,25.8)
    ring_tube(m, black,-106,-81,33.5,26.8)
    ring_tube(m, bronze,-78,-74,32.1,26)
    ring_tube(m, oxide,-76,-44,31,22,finish=25.5)
    ring_tube(m, gunmetal,-45,101,25,21.5)
    ring_tube(m, oxide,99,146,25.5,22,finish=39.5)
    ring_tube(m, black,145,171,40,32)
    ring_tube(m, steel,167,172,40.5,34)
    ring_tube(m, umber,172,211,40,36)
    ring_tube(m, black,210,214,40,35)
    if m.mid:
        serrated(m,oxide,-94,33.7,20,40,2.5)
        serrated(m,oxide,156,40,15,46,2.1)
        ring_tube(m, bronze,-129.5,-128,27.4,26.55)
        ring_tube(m, carbon,-69,-64,31.6,28.5)
        for y in [182,187,192]:
            ring_tube(m,rubber,y,y+1.8,40.45,38)
        m.box(oxide,(12,-92,34),(16,22,10),2,(0,19,0))
        m.box(chalk,(13,-91,39),(1.4,15,1.2),.25,(0,19,0))
    if m.fine:
        # Register marks follow the existing taper of the ocular bell.
        for i in range(-8,9):
            a=.113*i
            with m.place((0,-58,0),(0,a*180/pi,0)):
                m.box(bronze if abs(i)==8 else chalk,
                      (0,0,27.94),(.67,4.18 if i%4==0 else 2.28,.46),0,(-9.8,0,0))
    for y in (-23,74):
        ring_tube(m,umber,y-9,y+9,30,23)
        m.box(black,(0,y,-36),(37,31,14),1.7)
        m.box(steel,(0,y,-29),(28,21,14),2)
        for s in (-1,1):
            m.box(sand,(s*30,y,-2),(10,17,12),2)
            stud(m,(s*30,y,3),(0,0,1),3.85)
            m.box(oxide,(s*21,y,-40),(9,32,13),2)
            stud(m,(s*25,y,-40),(s,0,0),5.4)
    # Knobs have exposed tick rings; the tops carry the port's three slash mark.
    for s in (-1,0,1):
        with m.place((0,26,0),(0,s*90,0)):
            m.rod(oxide,(0,0,22),(0,0,29),16,24,rim=1.2)
            m.rod(sand,(0,0,27),(0,0,33),18,32,rim=1)
            m.rod(black,(0,0,33),(0,0,48),20,32,rim=1.7)
            m.rod(gunmetal,(0,0,48),(0,0,50),17,24,rim=.75)
            m.rod(steel,(0,0,50),(0,0,51),6,14)
            if m.mid:
                for j,a in enumerate(angles(24)):
                    x,y=cos(a),sin(a)
                    m.box(slate,(19.9*x,19.9*y,41),(2.5,2.4,9),.42,(0,0,a*180/pi),1)
                    m.box(chalk if j%6 else bronze,(18*x,18*y,30),(1,.92,5 if not j%3 else 2.5),0,(0,0,a*180/pi))
    for s in (-1,1):
        m.box(oxide,(s*11,-19,-42),(20,179,6),1)
    if m.fine:
        for j in range(23):
            a=(j-11)*.12
            m.box(chalk if j%5 else bronze,(29.1*sin(a),-128.2,29.1*cos(a)),
                  (.8,.48,1.55 if j%5 else 3.2),.18,(0,a*180/pi,0),1)


def grip(m):
    # Both new weapons use the same two authored glove contact surfaces.
    m.side(oxide,[(-24,-103),(43,-102),(39,-121),(30,-139),(-21,-140),(-25,-134),
                  (24,-134),(34,-116),(31,-110),(-22,-111)],13)
    m.tube(steel,[(1,8,-106),(1,5,-119),(1,7,-126),(1,13,-131)],3)
    m.box(black,(0,-39,-161),(38,47,128),7,(-17,0,0))
    m.box(rubber,(0,-41,-165),(41,44,95),6,(-17,0,0))
    for i in range(4):
        m.box(pad,(0,-16-i*6,-137-i*18),(29,15,9),3,(-17,0,0))
    m.box(oxide,(0,-58,-220),(43,48,13),4,(-17,0,0))


def marksman(parts):
    m = parts('Precision')
    long_glass(m)
    grip(m)
    # Broad, cut-away stock, suspended cheek pad and contrast butt insert.
    m.side(sand,[(-275,-61),(-106,-58),(-46,-89),(-53,-115),(-118,-133),
                 (-174,-128),(-235,-163),(-255,-178),(-276,-180)],42)
    m.box(black,(0,-273,-114),(49,28,142),8,(-3,0,0))
    m.box(rubber,(0,-283,-117),(44,11,135),4,(-3,0,0))
    m.box(umber,(0,-199,-61),(48,136,22),6)
    m.box(black,(0,-206,-51),(54,111,19),8)
    for s in (-1,1):
        m.side(umber,[(-260,-145),(-245,-106),(-196,-91),(-138,-94),
                      (-119,-112),(-181,-119),(-224,-143)],4,s*21)
        m.box(oxide,(s*23,-196,-101),(2,82,13),1,(7,0,0))
        for y in (-250,-159,-118):
            stud(m,(s*24,y,-82),(s,0,0),5.8)
        m.box(burlap,(s*24,-221,-100),(5,24,91),1,(-13,0,0))
    # The fixed bedding is one continuous surface under the receiver and
    # the support hand. Slots give way to the long exposed barrel.
    m.box(gunmetal,(0,-1,-75),(53,256,49),8)
    m.box(sand,(0,120,-91),(53,386,32),6)
    m.box(umber,(0,151,-103),(49,334,10),2)
    m.box(oxide,(0,73,-111),(52,85,42),5,(5,0,0))
    m.box(black,(0,73,-130),(55,92,11),2,(5,0,0))
    m.box(oxide,(0,-9,-47),(31,194,9),1.5)
    m.rod(steel,(0,82,-76),(0,702,-76),14,26,r2=9)
    for s in (-1,1):
        m.box(sand,(s*22,229,-76),(10,252,43),3)
        m.box(umber,(s*23,193,-98),(8,272,18),2)
        m.box(oxide,(s*24,178,-99),(8,137,15),2)
        m.box(umber,(s*26,1,-76),(3,183,17),1.2)
        m.box(inset,(s*27,-11,-67),(3,122,21),1.5)
        if m.mid:
            for j in range(9):
                y=121+j*26
                m.box(inset,(27*s,y,-65),(1.8,17,7),1)
                m.box(steel,(27*s,y,-84),(1,14,3),.7)
            for y in (-72,-42,88,316):
                stud(m,(s*26,y,-89),(s,0,0),3.25)
            for i in range(3):
                m.rod(bronze,(s*26,-196-i*11,-136-i*4),(s*26,-196-i*11,-84-i*4),5,12,rim=.8)
                m.rod(oxide,(s*26,-196-i*11,-110-i*4),(s*26,-196-i*11,-97-i*4),5.7,10)
    badge(m,-1,29,55,-88,('S','R','dash','five'),bronze)
    m.box(oxide,(0,344,-76),(53,21,43),3)
    # Folded bipod and bundled field wrap along the front silhouette.
    m.box(black,(0,335,-103),(48,35,22),4)
    for s in (-1,1):
        a=(s*21,338,-103)
        b=(s*25,521,-92)
        m.rod(oxide,a,b,7,14)
        m.rod(steel,(s*21,341,-103),(s*22,413,-99),9,14,rim=1.2)
        m.rod(black,(s*25,516,-92),(s*25,536,-91),10,14,rim=1.5)
        stud(m,(s*27,338,-103),(s,0,0),9)
    for i in range(8):
        y=358+i*14
        m.rod(shade(burlap,.84+.2*sin(i*8)), (0,y,-76),(0,y+16,-76),17+.6*sin(i),16,rim=1)
    for y,w,r,c in [(469,15,18,gunmetal),(615,13,14,steel),(628,23,14,oxide),
                     (651,14,23,black),(665,106,23,umber)]:
        m.rod(c,(0,y,-76),(0,y+w,-76),r,24,rim=1.6)
    with m.place((0,0,-76)):
        recess(m, 770, 781, 787, 23, 9, 28)
    if m.mid:
        for y in (671,679,702,744,763):
            m.rod(gunmetal,(0,y,-76),(0,y+2,-76),23.65,22,rim=.4)
    # Separate reciprocating action and short box magazine.
    b=parts('PrecisionAction')
    b.rod(steel,(20,-78,-67),(20,37,-67),13,20,rim=1)
    b.rod(gunmetal,(27,-75,-66),(33,-80,-69),15,20)
    b.rod(steel,(29,-76,-67),(59,-101,-96),6,14)
    b.oval(black,(59,-101,-96),(12,15,12),16,9)
    b.rod(oxide,(58,-101,-96),(65,-106,-102),12,15,rim=2)
    m=parts('PrecisionMag')
    m.loft(oxide,[(-204,20,39,80),(-189,21,39,80),(-102,20,38,75)],20,.25)
    m.box(black,(0,80,-204),(47,85,12),3)
    m.box(bronze,(0,80,-193),(45,81,4),1)
    for s in (-1,1):
        for y in (54,68,94,108):
            m.box(gunmetal,(20.5*s,y,-164),(3,6,49),1.4)
        if m.mid:
            m.box(umber,(22*s,78,-168),(3,39,21),1.4)
            for j in range(5):
                m.box(ivory,(23.5*s,67+j*5,-166),(1,1.8,9),.24,(-19,0,0))

def short_sight(m):
    # Open reflex cradle, broad eyebrow with two short horns. Keep the eye
    # clear at both hip and ready, and carry the turquoise livery to the rear.
    m.box(oxide,(0,1,-33),(43,61,13),2.5)
    m.box(gunmetal,(0,-6,-27),(47,53,13),2)
    m.box(black,(0,-29,-23),(39,19,11),2)
    m.box(enamel,(0,-39,-23),(30,2,7),1)
    m.box(surf,(0,-40.2,-23),(9,.55,1.5),.3)
    for i in range(3):
        m.box(edge,(-11+i*2.35,-40.15,-23),(.7,.44,1.7+1.2*i),.16)
    for s in (-1,1):
        m.box(oxide,(s*22,-3,-30),(9,68,17),2.5)
        m.box(steel,(s*23,-1,-2),(4,13,49),1.2,(0,s*6,0))
        m.box(enamel,(s*25.5,0,-1),(5,16,51),1.3,(0,s*6,0))
        m.box(carbon,(s*26,-10,-17),(8,42,17),2,(16,s*6,0))
        m.box(gunmetal,(s*27,1,22),(9,24,10),2)
        m.box(black,(s*27,-11,23),(7,4,7),1)
        m.rod(surf,(s*27,-13.4,23),(s*27,-12.7,23),1.35,12)
        m.box(edge,(s*23,-9,9),(1.5,1,18),.36,(0,s*6,0))
        for d in (-23,16):
            stud(m,(s*26,d,-33),(s,0,0),4)
        stud(m,(s*23,-37,-28),(0,-1,0),2.8)
        if m.mid:
            m.box(black,(s*30,-4,-17),(2,24,8),.65)
            for i in range(5):
                m.box(steel,(s*31,4-i*4,-17),(1.5,2.1,5),.31)
    m.box(enamel,(0,1,22),(51,13,4),1.1)
    m.box(oxide,(0,2,24),(48,17,3),.85)
    for s in (-1,1):
        m.tube(black,[(s*25,-8,17),(s*24,-8,19),(s*21,-8,20),(0,-8,20)],1,7)
        m.box(ivory,(s*3,-7,24.6),(4,.6,.8),0,(0,s*29,0))


def compact(parts):
    m=parts('Compact')
    grip(m)
    short_sight(m)
    # Retractable, open-frame stock with a padded comb and latch.
    m.side(carbon,[(-252,-60),(-208,-72),(-223,-127),(-254,-161),(-266,-157),(-269,-77)],38)
    m.box(black,(0,-265,-110),(45,25,119),6,(2,0,0))
    m.box(rubber,(0,-275,-110),(47,14,111),5,(2,0,0))
    m.box(oxide,(0,-106,-78),(55,31,54),6)
    m.box(black,(0,-101,-78),(54,8,58),3)
    for s in (-1,1):
        m.rod(steel,(s*14,-236,-73),(s*14,-89,-73),7,14,rim=1)
        m.rod(gunmetal,(s*13,-244,-132),(s*13,-99,-95),5,12)
        m.rod(oxide,(s*14,-218,-126),(s*14,-150,-109),6,14,rim=1)
        m.rod(steel,(s*14,-216,-126),(s*14,-218,-72),5,12)
        m.box(enamel,(s*18,-234,-98),(5,18,32),1.6,(-13,0,0))
        stud(m,(s*19,-239,-76),(s,0,0),5)
        stud(m,(s*19,-242,-124),(s,0,0),4)
        m.box(oxide,(s*18,-122,-73),(8,68,19),3)
        for j in range(4):
            m.box(inset,(s*22,-116-j*9,-73),(1.6,4.5,9),.7,(-18,0,0))
    m.box(black,(0,-198,-65),(42,105,23),5)
    if m.mid:
        for i in range(7):
            m.box(pad,(0,-238+i*12,-62),(44,4,14),1.5)
    # Stacked receiver with a low enamel cover and corner guards.
    m.box(carbon,(0,22,-73),(49,236,49),8)
    m.box(steel,(0,38,-51),(40,240,10),2)
    m.box(oxide,(0,62,-99),(49,257,31),5)
    m.box(gunmetal,(0,73,-110),(45,79,50),6)
    m.box(steel,(0,72,-131),(51,81,11),2)
    m.box(enamel,(0,72,-136),(51,81,6),1.5)
    m.box(black,(0,-78,-52),(48,34,29),4)
    m.box(oxide,(0,-79,-41),(44,14,10),2)
    m.box(steel,(0,-86,-43),(28,2,7),.75)
    m.box(enamel,(0,-88,-42),(20,3,7),.75)
    m.box(surf,(0,-90,-42),(9,1,1),.25)
    if m.fine:
        # The rubber heel used to fill the lower part of the view when
        # aiming. Break it up with the recessed enamel panel of the stock.
        m.box(oxide,(0,-95,-46.7),(36,1.54,11.4),.71,steps=1)
        m.box(inset,(0,-95.87,-46.8),(29,.84,8.74),.39,steps=1)
        m.box(gunmetal,(-1.5,-96.39,-46.8),(19,.98,6.66),.47,steps=1)
        m.box(enamel,(-1.1,-96.94,-46.8),(12.4,.55,4.22),.26,steps=1)
        for i in range(5):
            m.box(slate,(-6.1+1.72*i,-97.29,-46.8),(.72,.52,3))
        m.box(swatch('77aba5', PAINT),(3,-97.28,-46.8),(1.18,.41,2.48))
        for s in (-1,1):
            stud(m,(s*15.48,-95.55,-46.85),(0,-1,0),1.79,steel)
            m.box(steel,(s*16,-78,-35.96),(3.81,8.6,.78),.32,steps=1)
            for y in (-80,-78,-76):
                m.box(black,(s*16,y,-35.48),(2.67,.87,.37))
        m.box(oxide,(10.86,-96.29,-46.8),(4.31,.82,4.81),.38,steps=1)
        m.box(slate,(10.86,-96.72,-46.8),(1.26,.43,3.22),.18,(0,32,0),1)
    for i in range(24):
        y=-50+i*12.1
        if not -31<y<30:
            m.box(oxide,(0,y,-43),(29,7,8),1.25)
    for s in (-1,1):
        m.box(slate,(s*24,28,-76),(6,227,42),4)
        m.box(enamel,(s*26,81,-76),(5,101,40),3)
        m.box(oxide,(s*23,67,-108),(6,53,20),2,(7,0,0))
        m.box(inset,(s*27,-12,-67),(3,124,14),1)
        m.box(black,(s*25,-17,-103),(4,46,11),2)
        m.rod(steel,(s*24,-33,-102),(s*30,-33,-102),6,14,rim=1.2)
        m.box(steel,(s*30,-21,-102),(3,26,5),.7,(11,0,0))
        for y,z in [(-78,-80),(-50,-89),(115,-91),(77,-111)]:
            stud(m,(s*26,y,z),(s,0,0),3.2)
        m.box(black,(s*27,85,-73),(4,62,20),1.5)
        if m.mid:
            for j in range(5):
                m.box(oxide,(s*29,65+10*j,-73),(3,6,14),1,(-25,0,0))
    badge(m,-1,27.5,-33,-87,('S','M','dash','three','six'),surf,1.5)
    badge(m,1,28,10,-87,('S','M','dash','three','six'),surf,1.5)
    # Rounded vented heat shield, heavy muzzle cap and recessed crown.
    m.box(oxide,(0,185,-78),(51,136,55),8)
    m.box(rubber,(0,186,-97),(53,123,21),5)
    m.rod(black,(0,217,-76),(0,302,-76),16,20)
    for y,w,r,c in [(243,13,29,gunmetal),(256,5,28,enamel),(261,13,24,steel),
                    (275,17,23,black),(292,38,26,oxide)]:
        m.rod(c,(0,y,-76),(0,y+w,-76),r,24,rim=1.4)
    with m.place((0,0,-76)):
        recess(m, 329, 337, 342, 27, 12, 28)
        if m.mid:
            serrated(m,steel,309,26,23,14,3)
    for s in (-1,1):
        m.box(inset,(s*24,188,-66),(5,109,13),1.6)
        m.box(enamel,(s*24,186,-85),(6,121,16),2)
        for i in range(7):
            m.box(oxide,(s*26,141+i*15.5,-65),(3,7.5,19),1,(-16,0,0))
            m.box(black,(s*26,138+i*15,-94),(5,6,19),1.7,(19,0,0))
        stud(m,(s*26,230,-84),(s,0,0),4)
    b=parts('CompactAction')
    b.box(steel,(0,9,-67),(58,67,12),2)
    b.rod(oxide,(-26,27,-67),(-44,27,-67),5,12)
    b.box(black,(-43,19,-68),(10,28,14),3,(-9,0,0))
    if b.mid:
        for j in range(4):
            b.box(steel,(-48,26-j*5,-68),(1.5,2,9),.35)
        b.box(edge,(28,-16,-67),(3,6,11),.6)
    m=parts('CompactMag')
    m.box(oxide,(0,74,-207),(32,52,179),4)
    m.box(black,(0,74,-288),(38,59,28),4)
    m.box(enamel,(0,74,-276),(40,58,10),2)
    m.box(steel,(0,74,-270),(39,57,3),.6)
    for s in (-1,1):
        m.box(carbon,(s*16,68,-204),(4,22,114),1.8)
        m.box(inset,(s*18,69,-205),(2,10,104),1)
        m.box(steel,(s*16,91,-204),(4,6,122),1.35)
        if m.mid:
            for j in range(9):
                m.box(steel if j>2 else bronze,(s*19,69,-163-j*10),(1,5,4),.6)

# Guard variants share the human jaw, goggle gasket and headset standards.
# Crests follow the skull. Hoods below the neck follow the bent torso.
from operator_rig import mask, goggles, headset, webbing, dark, stripe, trim, khaki, plate, upper

pearl=swatch('c9c8b9', PAINT)
patina=swatch('a6a99e', PAINT)
moss=swatch('65674c', CLOTH)
rush=swatch('696752', SCARF)
shadow=swatch('353e39', CLOTH)


def rescue_shell(head,crest):
    mask(head)
    goggles(head)
    headset(head)
    def dome(p,t,k):
        x,y,z=p
        z += (min(0,sin(t))*46+max(0,sin(t))*9)*max(0,1-(z-24)/89)
        return (x,y,z),1+.025*cos(t*6)
    head.loft(black,[(13,108,117),(19,114,122),(37,114,122),
        (67,104,110),(104,32,45)],42,.9,dome)
    head.loft(pearl,[(24,114,125),(29,117,128),(48,116,126),
        (72,110,121),(97,93,105),(111,74,82),(120,51,59),(123,12,19)],44,.82,dome)
    head.loft(steel,[(19,114,126),(21,118,129),(26,118,129),(29,115,126)],
              44,.87,dome,False)
    # Thin wrap-around peak and rear bumper.
    for j in (-1,1):
        pts=[(115*sin(i*.105),j*(47+92*cos(i*.105)),
              (28+10*cos(i*.105) if j==1 else 14-35*cos(i*.105))) for i in range(-11,12)]
        head.tube(black,pts,(13,4),10,(0,1,0))
        head.tube(patina,[(x,y,z+4) for x,y,z in pts],(13,3),10,(0,1,0))
    crest.box(oxide,(0,-127,13),(99,27,49),6,(13,0,0))
    crest.box(black,(0,-140,17),(81,14,37),4,(13,0,0))
    crest.box(stripe,(0,-148,16),(60,4,13),1.5,(13,0,0))
    for s in (-1,1):
        # Recessed vents with ceramic bridges and red light strips.
        crest.box(steel,(s*112,-11,37),(17,93,26),4,(15,s*8,0))
        crest.box(oxide,(s*119,-12,39),(10,77,17),3,(15,s*8,0))
        for d in range(5):
            crest.box(black,(s*124,-38+d*13,32+d*3.4),(4,7,9),1.1,(15,0,0))
        crest.tube(stripe,[(s*25,111,86),(s*71,93,82),(s*95,73,78),
                           (s*106,53,73),(s*111,21,69),(s*115,-26,57)],
                           (12,4),10,(0,0,1))
        crest.tube(gunmetal,[(s*47,-110,56),(s*41,-94,94),(s*41,-52,121),
                             (s*41,-12,127),(s*39,49,122),(s*36,79,110)],
                             (10,4),9,(1,0,0))
        crest.tube(patina,[(s*47,-111,58),(s*41,-96,98),(s*41,-52,125),
                           (s*41,-12,131),(s*39,49,126),(s*36,79,114)],
                           (6,3),9,(1,0,0))
        if head.mid:
            for j in range(3):
                crest.box(inset,(s*(82+6*j),63-21*j,99-2*j),(26,10,6),2,(-16,38*s,0))
            for y,z in [(53,56),(-60,19)]:
                stud(crest,(s*113,y,z),(s,0,0),5)
        crest.box(patina,(s*137,-5,-23),(12,49,41),4,(9,0,0))
        crest.box(stripe,(s*143,-4,-23),(5,29,14),2,(9,0,0))
    # Small off-centre service lamp, square profile distinct from front camera.
    crest.box(gunmetal,(-112,70,29),(31,68,35),6,(2,0,8))
    crest.box(black,(-116,103,29),(29,15,29),5,(2,0,8))
    crest.rod(steel,(-116,109,29),(-116,115,29),12,16,rim=2)
    crest.oval(optic,(-116,115,29),(9,3,9),16,9)
    for i in (-1,0,1):
        crest.box(oxide,(i*11,123,57),(6,7,23),1.2,(-22,-20,0))


def boarding_pack(m):
    # Narrow hydration pack with diagonal retention and a paired radio.
    m.padded(shadow,[(111,86,52,-139),(122,111,61,-144),(175,117,73,-146),
        (293,113,74,-143),(401,123,76,-139),(461,106,66,-125),
        (484,85,56,-110)],26,.62,4,.31)
    m.box(carbon,(0,-202,276),(202,58,235),16)
    m.box(oxide,(0,-227,300),(187,32,172),14)
    m.box(rubber,(0,-191,420),(185,62,85),12)
    m.box(stripe,(0,-223,418),(157,8,32),4)
    for s in (-1,1):
        m.tube(dark,[(s*72,-105,105),(s*78,-189,120),(s*74,-238,188),
                     (s*75,-243,284),(s*74,-232,423),(s*89,-162,476),
                     (s*135,-52,513)],(18,6),10,(1,0,0))
        m.box(steel,(s*74,-246,214),(44,12,57),5)
        m.box(webbing,(s*74,-253,215),(29,8,45),3)
        m.box(dark,(s*112,-140,297),(48,72,196),10,(5,-s*6,0))
        if m.mid:
            for z in range(4):
                m.box(black,(s*28,-243,255+z*28),(57,4,14),2,(0,s*29,0))
        m.tube(webbing,[(s*74,-251,370),(s*14,-256,315),(-s*78,-248,251)],(12,4),9,(0,0,1))
    m.box(oxide,(135,-123,348),(62,93,136),7,(11,0,0))
    m.rod(black,(148,-131,412),(159,-143,504),8,12,5)
    m.tube(rubber,[(97,-154,423),(126,-110,495),(135,-29,558),
                   (157,63,547),(178,104,482),(153,142,437)],8,10)


def fray(m,p,slope,length,width,seed,flare=1):
    """One folded strip of water-darkened scrim. Double wall at the turn."""
    mat=[moss,rush,webbing,shadow,khaki,burlap][seed%6]
    out=V((cos(slope),sin(slope),0))*flare
    side=V((-sin(slope),cos(slope),0))
    root=V(p)
    points=[root,root+out*9+V((0,0,-.1*length)),
            root+out*19+side*(8*sin(seed))+V((0,0,-.58*length)),
            root+out*(18+8*cos(seed))+side*(13*sin(seed))+V((0,0,-length))]
    m.tube(mat,points,[(width*.76,2.1),(width,2.5),(width*.72,2.4),(width*.56,1.9)],6,side)


def blind_hood(head,crest):
    mask(head)
    goggles(head)
    # Crescent sections run up from the collar to the brow. The shell
    # then closes over it. The face stays in the shadow of the peak.
    arc=[(-188,157,163,.83,-11),(-155,145,149,.81,-13),
         (-127,135,137,.80,-12),(-84,128,130,.82,-8),(-27,127,135,.79,-5),
         (19,130,145,.62,-1),(40,131,154,.35,4),(52,130,167,0,5),
         (67,130,155,0,0),(91,122,132,0,-8),(116,103,107,0,-18),
         (132,82,83,0,-21),(144,51,58,0,-29),(149,14,17,0,-35)]
    n=head.detail(56)
    def sample(j,k):
        h,w,d,skip,cy=arc[k]
        t=skip+(2*pi-2*skip)*j/n
        wave=cos(12*t-.007*h+sin(t*5))*3.3+2.1*sin(17*t+1+.03*h)
        peak=max(0,cos(t))**7
        x=-(w+wave)*sin(t)
        y=cy+(d+wave)*cos(t)
        z=h+4*sin(7*t+.01*h)+2*cos(4*t-.019*h)-peak*(12 if k in (6,7,8) else 3)
        return (x,y,z),.96+.043*wave
    for layer in (0,1):
        rows=[]
        for k in range(len(arc)):
            row=[]
            for j in range(n+1):
                (x,y,z),value=sample(j,k)
                p=(x*.955,y*.961,z-5) if layer else (x,y,z)
                row.append(head.vertex(p,shade(shadow if layer else rush,value)))
            rows.append(row[::-1] if layer else row)
        head.surface(rows,sealed=False,cap=False)
    head.oval(moss,(0,-37,145),(23,24,7),14,6)
    edge=[sample(0,k)[0] for k in range(7)]+[sample(0,7)[0]]+[sample(n,k)[0] for k in range(6,-1,-1)]
    crest.tube(webbing,edge,8,9)
    crest.tube(trim,[(x,y+4,z-2) for x,y,z in edge],2.2,7)
    for k in (5,9,11):
        seam=[sample(j,k)[0] for j in range(n+1)]
        crest.tube(dark,seam,3.3,7)
    for s in (-1,1):
        crest.tube(stripe,[(s*122,56,59),(s*131,18,57),(s*133,-21,57),
                           (s*121,-64,55)],(10,3),8,(0,0,1))
        crest.tube(black,[(s*91,91,-23),(s*88,105,-69),(s*103,104,-144)],2.5,7)
        crest.rod(oxide,(s*92,98,-53),(s*95,102,-72),5,9)
    # Staggered knots leave a broken silhouette on both sides of the hood.
    for k,count in [(10,22),(8,26),(6,31),(4,29)]:
        for j in range(count if head.mid else count//2):
            f=(j+.33*sin(j*2.34+k))/(count if head.mid else count//2)
            q=round(n*(.095+f*.81)) if k!=4 else round(n*(.07+.86*f))
            x,y,z=sample(q,k)[0]
            fray(crest,(x,y,z),atan2(y,x),25+23*(1+cos(j*8.2+k)),9+j%6,j+k,1.3 if k>7 else 1)


def shawl(m):
    # A cloth yoke and rolled shelter replace the sentry's square pack.
    m.padded(moss,[(88,101,51,-136),(116,132,74,-146),
        (214,144,75,-136),(341,141,78,-124),(456,134,79,-114),
        (495,126,61,-100)],26,.69,5)
    m.box(shadow,(0,-207,241),(233,75,195),18)
    m.box(webbing,(0,-241,292),(244,32,88),11)
    m.box(plate,(0,-260,289),(134,7,48),5)
    m.box(stripe,(0,-265,290),(116,8,27),4)
    m.rod(moss,(-213,-206,399),(213,-206,399),75,32,rim=9)
    for s in (-1,1):
        m.rod(dark,(s*102,-206,399),(s*139,-206,399),78,28,rim=4)
        m.rod(webbing,(s*175,-206,399),(s*188,-206,399),77,28,rim=3)
        m.rod(shadow,(s*211,-206,399),(s*214,-206,399),66,28)
        coil=[]
        for j in range(48):
            a=j*.47
            r=63-j*1.15
            coil.append((s*214,-206+r*cos(a),399+r*sin(a)))
        m.tube(rush,coil,5.8,7)
        m.tube(webbing,[(s*97,-122,86),(s*101,-216,111),(s*99,-243,185),
                (s*106,-263,291),(s*117,-283,402),(s*123,-235,462),
                (s*142,-143,486),(s*143,-68,516)],(17,5),9,(1,0,0))
        m.box(steel,(s*102,-268,284),(42,14,59),5)
        m.box(webbing,(s*102,-275,287),(29,11,41),3)
    def shoulder(p,t,k):
        x,y,z=p
        front=max(0,sin(t))**3
        crease=7*sin(19*t+.013*z)+3*cos(27*t-.04*z)
        # Duck the cloth beneath the scarf, which is already on the carrier.
        return (x+cos(t)*crease,y+sin(t)*crease-87*front,
            z+front*23+sin(t*9+z*.04)*4-(12 if k<3 else 1)*cos(4*t+.5)),1+crease*.024
    m.loft(rush,[(412,306,190,-5),(429,314,198,-5),(461,309,202,-5),
        (491,294,199,-6),(527,265,185,1),(554,228,174,6),
        (574,184,155,16),(581,151,134,31),(588,128,111,44)],56,.86,shoulder,False)
    # Folded edge and retaining cord both follow the yoke.
    for k in range(2):
        size=(307,194) if not k else (239,181)
        row=[shoulder(p,2*pi*j/60,k*3)[0] for j,p in enumerate(ring((424+k*116,*size,-3),60,.86))]
        m.tube(webbing,row+row[:1],6.5,7)
    for k,count in enumerate([68,61,50]):
        n=count if m.mid else count//2
        for i,p in enumerate(ring([(457,308,198,-4),(506,286,192,-3),(540,251,186,5)][k],n,.86)):
            a=i*2*pi/n
            (x,y,z),_=shoulder(p,a,2+k)
            if abs(x)<155 and y>0:continue
            fray(m,(x,y,z),a,42+28*(1+sin(i*7.6+k)),12+i%9,i+k,1+k*.42)
    for s in (-1,1):
        m.tube(stripe,[(s*211,129,482),(s*262,117,480),(s*286,84,476),
                       (s*310,49,469)],(11,4),8,(0,0,1))


def boarding_pad(m,s):
    """Hard cap on the moving sleeve. The port-side shoulder leads in a rush."""
    upper(m,s)
    # The flared rim sweeps up the outside, leaving the elbow and the red
    # cuff free. The shorter right piece lets the user seat the stock.
    v = 1 if s < 0 else .79
    def shape(p,t,k):
        x,y,z=p
        outer=s*cos(t)
        # Cut away the inside and back edge for the armpit. The hard
        # shell rides above the soft tape instead of a concentric cuff.
        taper=1-.34*max(0,-outer)
        relief=max(0,-z/136)*(16+16*max(0,-outer)+8*sin(t))
        return (x*taper+s*8,y*taper,z+(13*outer+8*sin(t)+relief)*v),1+.036*cos(5*t)
    def cap(material,sites):
        m.loft(material,[(z*v,r*v+18*(1-v),d*v+60*(1-v),-5,s*x)
               for z,r,d,x in sites],32,.7,shape)
    cap(rubber,[(-136,91,99,7),(-119,108,109,9),(-56,107,119,11),
                (11,98,101,12),(64,64,71,-3),(86,26,36,-21)])
    cap(patina,[(-122,110,112,10),(-111,114,115,9),(-99,107,112,9),
                (-40,107,113,6),(-22,99,107,4)])
    cap(pearl,[(-76,101,111,10),(-69,122,126,10),(-54,124,127,9),
               (18,111,109,10),(72,76,87,-7),(94,44,52,-17),(97,32,43,-19)])
    cap(carbon,[(-74,115,119,9),(-67,125,127,10),(-61,125,128,10),(-57,120,125,9)])
    cap(stripe,[(-41,121,124,10),(-38,125,128,10),(-28,123,126,10),(-26,118,120,9)])
    # Raised vent guard with a ribbed recess, small fasteners and ID bars.
    x=s*(130 if s<0 else 110)
    m.box(slate,(x,-4,32),(18,91,48),6,(0,-13*s,0))
    m.box(carbon,(x+s*10,-4,31),(8,72,29),3,(0,-13*s,0))
    for i in range(3):
        m.box(pearl,(x+s*14,-19+i*16,33),(4,8,23),1.2,(18,-13*s,0))
    if m.mid:
        for k in (-1,1):
            stud(m,(x,k*52-6,23),(s,0,0),5.4)
            m.box(oxide,(s*82,k*(103 if s<0 else 93)-5,21),(19,12,28),3,(k*14,0,-s*k*19))
    if m.fine:
        for j in range(4):
            m.box(patina,(s*(79+j*7),-9,76-j*6),(13,103,9),3,(7,32*s,0))


def uniforms(parts):
    boarding_pad(parts('RaiderUpperL'),-1)
    boarding_pad(parts('RaiderUpperR'),1)
    rescue_shell(parts('RaiderHead'),parts('RaiderCrest'))
    boarding_pack(parts('RaiderPack'))
    blind_hood(parts('MarksmanHead'),parts('MarksmanCrest'))
    shawl(parts('MarksmanPack'))
