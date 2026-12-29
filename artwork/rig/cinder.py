"""Original AR-30 prop, optic and hands. Origin of each group is the optic axis."""
from forms import *

black = swatch('171e24', RUBBER)
rubber = swatch('2e3436',RUBBER)
oxide = swatch('343f47', PAINT)
steel = swatch('52606a', STEEL)
edge = swatch('939fa4', STEEL)
blue = swatch('46535c', PAINT)
brass = swatch('917654', STEEL)
gunmetal = swatch('2c363c', STEEL)
shadegrey = swatch('566066', PAINT)
inset = swatch('0f1418', PAINT)
ivory = swatch('e3e0c2', PAINT)
signal = swatch('ff8534',LIGHT)
glove = swatch('444e4c',LEATHER)
goat = swatch('272f2d', LEATHER)
thread = swatch('939182', WEB)
pad = swatch('45494a', RUBBER)


def stud(m, pos, axis=(1,0,0), size=3, color=steel):
    c,d = V(pos), V(axis)*size
    m.rod(color,c,c+.37*d,size,12,rim=size*.19)
    if m.mid:
        # Socket seen end-on under the point light. Sharing the sidewall
        # normals across its cap makes them cancel at the centre.
        with m.place(c, d.to_track_quat('Z','Y').to_matrix()):
            m.faces.append(tuple(m.vertex((.52*size*cos(a), .52*size*sin(a),
                                           .408*size), inset, (0,0,1)) for a in angles(6)))


def hood(m, filename):
    m.sculta(filename,oxide)
    # Eyebox gasket. The open area is intentionally larger than the central ray.
    if m.mid:
        outline = [(-23,-13),(-17,-19),(17,-19),(23,-13),(23,13),(16,20),(-16,20),(-23,13)]
        for y in (-16,15):
            p = [(x,y,z) for x,z in outline+[outline[0]]]
            m.tube(black,p,2.4,8)
            if y<0:
                m.tube(steel,[(x,y-2,z) for x,_,z in p],.65,6)
    for s in (-1,1):
        stud(m,(26*s,-19,-24),(0,-1,0),2.25)
        m.box(black,(28.5*s,-20,-3),(5,4,20),1.5)
        if m.fine:
            for z in [-6,2]:
                m.box(edge,(28.5*s,-22,z),(2.8,.35,.55))
            m.box(edge,(28.5*s,-22,2),(.55,.35,2.8))
            for i in range(3):
                m.box(shadegrey,(s*24,-19.35,18-i*1.8),(4,.45,.85),.2,(0,46*s,0))
        m.box(blue,(s*23,1,-28),(13,52,7),2)
        m.box(steel,(s*19,1,-35),(8,62,8),2)
        for d in [-19,19]:
            stud(m,(s*23,d,-35),(s,0,0),4.2,gunmetal)
    m.box(black,(0,5,-25),(42,57,9),2)
    m.box(gunmetal,(0,3,-32),(47,58,8),1.3)
    for y,sz,z in [(-23,10,-23),(-29,8,-24)]:
        m.box(oxide,(0,y,z),(32,sz,9),1.4)
    if m.mid:
        m.box(black,(0,-33.5,-24),(26,1,6),.4)
        m.box(steel,(0,-34.05,-24),(19,.6,3),.3)
        m.box(signal,(0,-34.6,-24),(9,.4,.9),.15)
        m.box(black,(0,-19.35,25),(23,.9,4.4),.35)
        # Broken chevron and silk-screen marks visible from the rear.
        for s in (-1,1):
            m.box(ivory,(s*1.1,-20,25.2),(3,.5,.85),0,(0,29*s,0))
            m.box(edge,(s*6,-20,25),(3,.5,.55))
    for s in (-1,1):
        m.rod(gunmetal,(s*31,2,-4),(s*35,2,-4),13,22,rim=.75)
        m.rod(steel,(s*35,2,-4),(s*38,2,-4),11,20,rim=1.2)
        m.rod(oxide,(s*38,2,-4),(s*39,2,-4),9,16)
        if m.fine:
            for a in angles(24):
                m.box(black,(s*36,2+11*cos(a),-4+11*sin(a)),(2.3,1.1,1),.3,(a*180/pi,0,0),1)
            m.box(black,(s*39,-.6,-4),(1,10,2),.4,(30,0,0))
    m.box(blue,(0,36,-30),(49,34,18),4)
    m.box(black,(0,44,-30),(51,8,18),3)
    m.box(steel,(0,50,-30),(42,8,14),3)
    for s in (-1,1):
        stud(m,(s*14,54,-30),(0,1,0),4)


def fore_end(m):
    # Open cage. Daylight passes between the ribs and the recessed tube.
    m.rod(black,(0,114,-76),(0,505,-76),10,18,r2=8)
    for side in (-1,1):
        for h in (-1,1):
            m.box(oxide,(side*19,236,-76+h*17),(12,259,13),2.8,(0,45*side*h,0))
        m.box(blue,(side*23,235,-76),(4,258,10),1.8)
        if m.mid:
            for i in range(12):
                m.box(blue,(side*22.3,119+i*21.8,-76),(5.8,6.4,35),1.4,(0,0,0),1)
            for y in (124,155,312,347):
                stud(m,(25*side,y,-76),(side,0,0),3.5)
    m.box(gunmetal,(0,231,-53),(31,268,9),1.6)
    m.box(oxide,(0,236,-99),(34,259,10),2)
    if m.fine:
        # Rear face at full eye relief. A pressed inset and two rebates,
        # with a scuffed central catch and the existing broken-stripe mark.
        m.box(inset,(0,-101.73,-45),(24.6,.9,7.1),.42,steps=1)
        m.box(oxide,(0,-102.32,-45),(15.1,1.23,5.3),.58,steps=1)
        m.box(black,(0,-103,-45),(11.5,.45,3.3),.16,steps=1)
        for i in (-1,0,1):
            m.box(steel,(-2.3*i,-103.3,-45),(1,.41,2.4),.16,(0,-27,0),1)
        for s in (-1,1):
            stud(m,(s*9.78,-102,-45),(0,-1,0),1.62,gunmetal)
            m.box(steel,(s*12.24,-97.1,-39.93),(6,.61,2.6),.24,steps=1)
        for y in (-83.5,-62.5,-41.5):
            m.box(oxide,(-9,y,-36.18),(3.15,3.2,.43),.14,steps=1)
        for i,y in enumerate((-94,-73,-52)):
            m.box(gunmetal,(8,y,-36.21),(3.9,3.3,.54),.19,steps=1)
            m.box(edge if i else ivory,(8,y,-35.91),(1,1.87,.28))
    for y in [111,357]:
        m.box(blue,(0,y,-76),(51,19,48),4)
    m.box(gunmetal,(0,131,-45),(28,465,9),1.8)
    gap = 10.5 if m.mid else 20
    for i in range(round(454/gap)):
        y = -94+i*gap
        if -27<y<35:
            continue
        m.box(blue,(0,y,-40),(36,6,7),1.45,steps=1)
        if m.fine:
            m.box(steel,(0,y,-36.45),(27,4,.5))
    for y in (64,320):
        m.box(black,(0,y,-36),(29,28,7),2.2)
        m.box(blue,(0,y+1,-34),(23,26,6),2.5)
        m.box(gunmetal,(0,y+3,-31),(12,20,3),1)
        if m.mid:
            m.rod(steel,(-16,y-11,-35),(16,y-11,-35),4,12)
    if m.mid:
        # Offset navigation light, coiled cable, pressure plate and clamping bands.
        m.box(black,(29,306,-70),(18,48,28),3)
        m.rod(blue,(38,270,-72),(38,358,-72),14,18,rim=2)
        for y,l,r,c in [(266,8,12,black),(279,7,15,gunmetal),(323,8,15,gunmetal),
                         (350,12,17,rubber),(362,5,18,steel),(367,10,17,oxide),(377,2,14,inset)]:
            m.rod(c,(38,y,-72),(38,y+l,-72),r,18,rim=.7)
        m.rod(swatch('79a9bb',IRIS),(38,379,-72),(38,381,-72),10,16)
        m.tube(black,[(38,269,-72),(42,245,-63),(37,228,-50),(23,219,-44),(19,209,-45)],2.8)
        m.box(rubber,(-24,205,-72),(9,104,27),4)
        for i in range(6):
            m.box(black,(-28.5,175+i*13,-72),(2,5,15),.9)
    for y,l,r,c in [(372,18,16,blue),(391,20,12,steel),(410,10,18,black),
                     (420,11,21,steel),(431,13,22,blue),(444,97,21,oxide),(541,7,21,gunmetal)]:
        m.rod(c,(0,y,-76),(0,y+l,-76),r,22,rim=min(1.8,l*.2))
    m.revolve(steel,(0,545,-76),(0,549,-76),[(0,19),(.75,18),(1,9),(-1,8)],26,caps=False)
    m.rod(inset,(0,524,-76),(0,542,-76),8,18)
    if m.fine:
        for a in angles(12):
            m.box(gunmetal,(21*sin(a),465,-76+21*cos(a)),(3,32,1),.45,(0,a*180/pi,0),1)
        for y in (405,412,439,525,529):
            r = 22 if y>420 else 18 if y>410 else 12
            m.rod(black,(0,y,-76),(0,y+1.6,-76),r+.4,16)


def receiver(m):
    m.box(oxide,(0,11,-70),(51,213,47),7)
    m.box(blue,(0,-14,-94),(47,160,32),4)
    m.box(black,(0,-95,-77),(56,19,55),6)
    m.box(steel,(0,-105,-69),(57,7,37),3)
    m.box(black,(0,-112,-62),(69,11,15),3.2)
    for s in (-1,1):
        m.box(blue,(s*32,-115,-62),(14,23,16),3)
        m.box(oxide,(s*23,73,-112),(6,85,42),2,(10,0,0))
        m.box(black,(s*25,-3,-87),(4,178,4),1)
        if m.mid:
            for i in range(5):
                m.box(black,(s*32,-127,-68+i*3),(10,2,1))
            for y,z,r in [(-76,-84,3),(-45,-93,5),(25,-94,4),(65,-119,4),(95,-54,2.6)]:
                stud(m,(s*25,y,z),(s,0,0),r)
            m.box(blue,(s*26,-40,-90),(6,23,7),2,(23,0,0))
            m.box(signal,(s*30,-35,-87),(.7,5,1.2),0,(23,0,0))
            m.box(gunmetal,(s*25,57,-106),(6,29,12),1.5)
            for i in range(6):
                m.box(steel,(s*28,47+i*3,-106),(1.2,1,9),.5)
    m.box(shadegrey,(0,77,-119),(53,83,12),2,(10,0,0))
    m.box(oxide,(0,72,-101),(48,80,38),2.5)
    m.box(black,(25,42,-66),(5,85,23),2)
    m.box(blue,(27,42,-80),(5,92,7),1.2)
    if m.mid:
        m.box(gunmetal,(-26,30,-65),(2,82,21),1)
        # Safety pictograms, selector stops and recessed fasteners.
        for sign in (-1,1):
            for i in range(3):
                m.box(gunmetal,(sign*25.3,-73+i*9,-61),(2.2,5,16),.9,(-18,0,0),1)
            m.rod(steel,(sign*24,-24,-95),(sign*28,-24,-95),4.5,12,rim=.7)
            m.box(black,(sign*28,-24,-95),(1,5,1),.35,(14,0,0),1)
            for i in range(3):
                m.box(steel,(sign*25.8,92+i*4,-68),(1,1,13),.3,(-13,0,0),1)
        for y in (-18,77):
            stud(m,(-26,y,-66),(-1,0,0),2.6)
        # Original broken stripe and AR–30 stencil.
        for i in range(3):
            m.box(signal,(-27,60-i*5,-65),(1,2.7,9),.25,(-26,0,0))
        alphabet = ['010101111101101','110101110101101','000000111000000','111001111001111','111101101101111']
        if m.fine:
            for i,glyph in enumerate(alphabet):
                for j,item in enumerate(glyph):
                    if item=='1':
                        m.box(ivory,(-27,36-7*i-(j%3)*1.55,-62-(j//3)*1.55),(.45,1.65,1.65))
    m.side(black,[(-23,-101),(45,-102),(43,-115),(32,-140),(-20,-142),(-29,-135),
                  (26,-135),(37,-113),(-19,-111)],12)
    m.tube(steel,[(1,8,-106),(1,5,-119),(1,7,-126),(1,13,-131)],3)
    m.box(black,(0,-39,-161),(38,47,128),7,(-17,0,0))
    m.box(rubber,(0,-41,-165),(41,44,95),6,(-17,0,0))
    m.box(gunmetal,(0,-57,-219),(42,48,14),4,(-17,0,0))
    for i in range(4):
        m.box(goat,(0,-16-i*6,-137-i*18),(29,15,9),3,(-17,0,0))

    # Hollow stock, cheek rest, securing latch and shoulder pad.
    m.rod(gunmetal,(0,-252,-78),(0,-103,-78),17,22)
    for y in (-126,-134,-145):
        m.rod(steel,(0,y,-78),(0,y-5,-78),18,18,rim=1)
    m.box(oxide,(0,-198,-76),(44,105,40),8)
    m.box(rubber,(0,-207,-61),(46,102,21),7)
    m.side(blue,[(-250,-66),(-155,-79),(-181,-113),(-222,-122),(-232,-166),(-255,-174)],31)
    m.box(black,(0,-256,-118),(42,24,130),6,(-5,0,0))
    m.box(rubber,(0,-269,-118),(40,13,129),5,(-5,0,0))
    for s in (-1,1):
        m.box(oxide,(s*18,-218,-113),(6,58,20),2,(21,0,0))
        m.box(inset,(s*21,-219,-113),(2,35,9),1,(21,0,0))
        stud(m,(s*21,-239,-91),(s,0,0),5)
    if m.mid:
        for i in range(10):
            m.box(black,(0,-280+i,-170+i*11),(32,4,6),1)


def moving_parts(parts):
    m = parts('Slide')
    m.box(steel,(28,43,-66),(3,75,14),1.2)
    m.box(gunmetal,(29,19,-66),(5,24,14),1)
    m.box(oxide,(36,26,-65),(25,11,10),2)
    m = parts('Magazine')
    m.loft(oxide,[(-272,17,34,112),(-259,19,35,106),(-194,19,36,83),
                  (-140,19,36,76),(-96,19,36,75)],22,.28)
    m.box(black,(0,111,-267),(42,78,17),3,(17,0,0))
    for s in (-1,1):
        for i in (-18,0,18):
            m.tube(gunmetal,[(s*19,76+i,-129),(s*19,84+i,-189),
                              (s*19,106+i,-259)],(4,1.8),8,(0,1,0))
        m.box(steel,(s*19,88,-186),(2,64,5),.8,(12,0,0))
        if m.mid:
            m.box(black,(s*20,83,-172),(1,19,13),.4,(10,0,0))
            for j in range(2):
                m.box(ivory,(s*21,80+j*4,-172),(1,1.4,7),.3,(-13,0,0))


def make_rifle(parts, sight):
    m = parts('Carbine')
    hood(m,sight)
    fore_end(m)
    receiver(m)
    moving_parts(parts)
    make_gloves(parts)


def finger(m, path, width):
    # Articulated curved glove outlines. Keep individual phalanges readable
    # without leaving a gap at either knuckle.
    w=width
    path=list(map(V,path))
    points=[path[0]]
    radii=[w*.94]
    for i,q in enumerate(path[1:-1],1):
        inward=(path[i-1]-q).normalized()
        outward=(path[i+1]-q).normalized()
        points.extend([q+inward*4,q,q+outward*4])
        radii.extend([w*.87,w,w*.92])
        w*=.93
    d=(path[-1]-path[-2]).normalized()
    points.extend([path[-1]-d*3,path[-1]+d*2,path[-1]+d*5])
    radii.extend([w,w*.74,w*.26])
    m.tube(glove,points,radii,10)
    if m.fine:
        for i,point in enumerate(path[1:-1],1):
            axis=(path[i+1]-path[i-1]).normalized()
            radius=width*(1.04-i*.047)
            m.rod(goat,point-axis*2.8,point+axis*1.65,radius,10,rim=1)
            m.rod(shade(pad,.76),point-axis*1.55,point-axis*.26,radius+.55,10)
        # Side piping, flex creases and a reinforced fingertip.
        m.tube(shade(thread,.57),[v+V((0,-width*(.94-.048*i),0))
            for i,v in enumerate(path)],.72,6)
        m.rod(goat,path[-1]-d*9,path[-1]+d*2,w*1.09,13,r2=w*.8,rim=1.9)


def thumb_web(m):
    """One continuous glove panel from the heel of the palm to the pad."""
    # Ring centre, radial half widths and bias of the sewn panel in mm.
    # The back is convex over each knuckle, flatter against the receiver.
    shape=[
        (30,-74,-153,16,14,0),(25,-77,-149,20,17,-2),
        (17,-76,-145,21,17.7,-2),(10,-73,-138,19.8,16.6,-1),
        (5,-71,-134,18.1,15.6,0),(-1,-68,-130,16.6,15.1,0),
        (-5,-67,-128,16.5,15.1,0),(-9,-65,-126,15.6,14.7,0),
        (-14,-63,-124,14,14.2,1),(-18,-61,-123,13.2,13.8,1),
        (-21,-58,-122,13.5,13.4,1.2),(-23,-54,-121,13,12.5,1),
        (-24,-50,-121,12.7,12,1),(-25,-44,-121,12.1,11.7,.5),
        (-26,-38,-121,11.4,11.4,.5),(-26,-34,-121,11,11,.4),
        (-26,-31,-122,11.9,11.7,.4),(-25,-28,-123,11.2,11.3,.4),
        (-24,-22,-125,10.8,11,.4),(-23,-16,-128,10.6,10.3,.4),
        (-22,-12,-129,10.5,10.1,0),(-21,-9,-130,9.6,9.6,0),
        (-20,-6,-131,7.5,7.3,0),(-20,-4,-132,3.4,3.9,0)]
    centres=[V(row[:3]) for row in shape]
    last=len(shape)-1
    n=18 if m.fine else 12 if m.mid else 8
    rings=[]
    seam=[]
    for i,(_,_,_,a,b,lean) in enumerate(shape):
        along=(centres[min(last,i+2)]-centres[max(0,i-2)]).normalized()
        outside=V((-along.y,along.x,0)).normalized()
        top=along.cross(outside)
        def point(t,puff=0):
            u,v=supercos(t,.84),supercos(t-pi/2,.88)
            load=max(0,-u)
            return (centres[i]+outside*((a+puff)*u+.08*a*load+lean*v)
                    +top*(b+puff)*v)
        ring=[]
        flex={6:.78,7:-.83,8:.9,11:-.47,14:.51,15:-.51,16:.6}.get(i,0)
        for t in angles(n):
            ridge=max(0,cos(t-.1))
            # Leather rolls on the outside of the bend. Lost volume
            # appears on the palm side, leaving the pad uninterrupted.
            lift=ridge*flex
            seamline=abs(sin(t-.36))<.13 and cos(t)>0
            mat=goat if i>=19 or sin(t-.36)<-.36 else glove
            tint=(.81 if seamline else 1)*(1+.16*lift+.08*sin(t*3+i*.83))
            ring.append(m.vertex(point(t,lift),shade(mat,tint)))
        rings.append(ring)
        seam.append(point(.36,.76+flex))
    m.surface(rings)
    if m.fine:
        m.tube(goat,seam[1:-3],.87,6)
        # Individual raised stitches, broken at the flex line.
        for i in (2,3,4,5,8,9,10,11,12,13,16,17,18):
            v=seam[i]
            d=seam[i+1]-v
            u=centres[i]-v
            out=-u.normalized()*.81
            m.tube(shade(thread,.82),[v+out+d*.11,v+out+d*.68],.47,5)


def make_gloves(parts):
    # Right wrist at (+47, -99, -162), support wrist at (-64, +166, -129).
    m=parts('Trigger')
    m.oval(goat,(31,-54,-159),(26,55,49),18,10,(-18,8,-7),.77)
    m.oval(glove,(38,-60,-159),(21,49,49),20,12,(-22,8,-7),.77)
    m.tube(black,[(45,-118,-166),(45,-94,-164),(36,-67,-160)],[(38,32),(39,34),(43,32)],17,(0,0,1))
    m.box(goat,(53,-56,-164),(14,44,64),6,(-18,7,-9))
    for i in range(4):
        y,z=-23-i*6,-129-i*20
        m.oval(pad,(47,y,z),(13,18,12),12,7,(-16,5,6),.77)
        if m.mid:
            m.box(black,(59,y,z),(3,18,8),1,(-16,6,5))
    if m.fine:
        for i in range(3):
            m.tube(thread,[(61,-75-i*4,-150-i*15),(62,-50-i*4,-149-i*15),
                           (58,-38-i*5,-147-i*15)],.6,5)
    if m.mid:
        m.box(pad,(60,-62,-165),(8,30,52),3.7,(-18,7,-9))
        for i in range(4):
            m.box(goat,(64,-69+i*6,-165),(3,3,39),1.2,(-18,7,-9),1)
        m.rod(goat,(47,-120,-166),(44,-105,-163),41,22,rim=1.8)
        m.tube(shade(thread,.49),[(58,-89,-147),(63,-76,-139),(64,-50,-133),(60,-34,-132)],1.15,6)
    for i in range(3):
        y=-17-6*i
        z=-146-19*i
        finger(m,[(38,y-17,z),(36,y+6,z),(14,y+12,z+1),(-9,y+12,z),(-21,y+2,z)],10-.4*i)
    # Keep the two free fingers independent of the palm during the
    # bolt stroke. They share its origin in the ordinary grip.
    m=parts('TriggerIndex')
    finger(m,[(43,-34,-133),(36,-9,-124),(22,9,-119),(12,15,-120),(5,14,-122)],10.6)
    m=parts('TriggerThumb')
    thumb_web(m)
    m=parts('Cradle')
    m.tube(goat,[(-75,154,-130),(-58,185,-124),(-43,211,-117),(-31,244,-116)],
           [(40,33),(43,34),(38,30),(36,25)],19,(.7,-.4,.2))
    m.oval(glove,(-28,226,-119),(39,52,25),20,11,(3,17,-9),.69)
    for i in range(4):
        y=261-i*20
        finger(m,[(-29,y,-127),(-5,y,-128),(19,y+4,-120),(31,y+3,-100),
                  (29,y-1,-77-max(0,i-1)*5)],10.9-i*.29)
        m.oval(pad,(-24,y-2,-139),(19,10,6),12,6,(0,4,12),.68)
        if m.fine:
            m.tube(thread,[(-51,y-12,-127),(-42,y-5,-137),(-22,y,-144)],.65,5)
    finger(m,[(-61,182,-114),(-56,196,-87),(-45,218,-73),(-36,238,-67),(-33,256,-64)],13)
    m.oval(glove,(-50,209,-108),(23,45,27),17,10,(28,16,-23),.7)
    m.box(pad,(-66,201,-107),(11,39,22),5,(27,19,-19))
    for i in range(3):
        m.box(black,(-72+i*2,193+i*8,-112+i*4),(5,4,17),1.5,(27,19,-19))
    if m.mid:
        m.tube(thread,[(-78,183,-120),(-71,195,-108),(-65,210,-93),(-51,226,-78)],.76,6)
    m.rod(black,(-83,144,-132),(-61,178,-127),37,19,rim=2)
    m.rod(glove,(-80,148,-131),(-64,171,-128),39,19,rim=3)
    m.box(goat,(-102,175,-130),(9,24,30),3,(12,5,-31))
    if m.mid:
        m.rod(goat,(-80,148,-131),(-77,154,-130),40,22,rim=1)
        m.rod(goat,(-68,168,-129),(-64,174,-128),40,22,rim=1)
        m.tube(goat,[(-86,177,-116),(-71,189,-91),(-57,201,-80),
                     (-46,218,-70),(-34,236,-60)],1.7,8)
        m.box(pad,(-110,163,-126),(7,21,27),3.1,(4,-7,-31))
        for i in range(3):
            m.box(black,(-114,163,-134+i*7),(4,13,3.5),1.2,(4,-7,-31),1)
    if m.fine:
        m.tube(shade(thread,.79),[(-86,178,-115),(-71,189,-89),(-57,201,-78),
                     (-46,218,-68),(-34,236,-58)],.61,5)
        for i in range(5):
            m.rod(shade(steel,.7),(-67+i*3.8,183+i*6,-82+i*4),
                  (-63+i*3.8,188+i*6,-80+i*4),1.1,6)
