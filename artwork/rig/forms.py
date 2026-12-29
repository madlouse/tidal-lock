"""Surface construction for the Tidal Lock characters. Model space is Z up, +Y forward."""
import math
from math import pi, cos, sin, atan2, sqrt, radians
from contextlib import contextmanager
from mathutils import Vector as V, Matrix, Euler
import bmesh

# Runtime surface swatches, matched by src/kit/surface.js.
CLOTH, WEB, RUBBER, PAINT, STEEL, LENS, BAND, SHELL, SCARF, CAMO, LIGHT, IRIS, LEATHER = range(13)


def swatch(rgb, surface):
    return tuple(int(rgb[i:i+2], 16)/255 for i in (0, 2, 4)) + (surface,)


def shade(m, amount):
    return tuple(min(c*amount, 1) for c in m[:3]) + m[3:]


def rotate(degrees):
    return Euler([radians(n) for n in degrees]).to_matrix()


def angles(n):
    return (i*2*pi/n for i in range(n))


def supercos(t, power):
    return math.copysign(abs(cos(t))**power, cos(t))


def ring(profile, n, power, offset=0):
    z, w, d, *rest = profile
    cy, cx = (rest+[0, 0])[:2]
    return [(cx+w*supercos(t+offset, power), cy+d*supercos(t+offset-pi/2, power), z)
            for t in angles(n)]


# A bent sleeve gathers on the inside of the elbow. Shape the valley
# and lip of each fold on an open diagonal arc between the seams.
# Height, azimuth, arc half width, bias, trough radius, depth (mm, rad).
fore_folds = [
    (-191, .34,1.78, 24, 7, 7.8), (-167, 2.83,1.71,-29, 7, 7.7),
    (-147,-.48,1.21,-35, 8, 8.5), (-134, 1.89,1.54, 30, 7, 6.4),
    (-110, .09,1.84, 28, 7, 9.8), ( -95,-2.66,1.61,-24, 6, 8.4),
    ( -72,1.82,1.44,-29, 8,10.2), ( -55,-.48,1.84,-25, 7, 9.1),
    ( -28,2.79,1.62, 14, 7, 6.7)
]
upper_folds = [
    (-264, .41,1.49, 17, 6, 7.6), (-246,-2.76,1.64, 18, 8, 6.4),
    (-228,-.32,1.78,-26, 7, 8.9), (-213, 2.24,1.25,-14, 7, 8.1),
    ( -99,1.87,1.38,-28, 7, 7.7), ( -85,-1.79,1.21, 21,10, 9.5),
    ( -52, .82,1.62,-44, 9, 8.3), ( -13,-1.86,1.73, 17, 9, 8.1),
    ( -40,-1.46,1.47,-32, 8, 8.7), ( -27, 2.16,1.32, 19, 7, 7.2),
    # Tension above the badge pulls into the crown of the sleeve. A
    # broad tuck starts at the shoulder seam and forks toward the back.
    (  16,-1.87,1.92,-24, 8, 9.5), (  38,-1.41,1.74,-19, 7, 9.2),
    (  25, 1.42,1.96,-24, 8, 8.2), (  47, 2.02,1.66, 17, 8,10.1)
]


def wrinkle(folds,t,z,seed):
    angle = t if seed > 0 else pi-t
    offset = .12*seed
    height = value = 0
    for centre,phi,radius,bias,width,depth in folds:
        if abs(z-centre) > abs(bias)+48:
            continue
        a = angle-phi+offset
        u = atan2(sin(a),cos(a))/radius
        if abs(u) >= 1:
            continue
        pinch = (1-u*u)**2
        run = z-centre-bias*sin(u*1.47)-4.2*sin(4*u+centre+offset)
        q = run/width
        trough = math.exp(-q*q)*pinch
        lip = math.exp(-.52*(q-1.83)**2)*pinch
        height += depth*(.39*lip-trough)
        value += .036*lip-.218*trough
    return height,value


class Part:
    def __init__(self, name, quality):
        self.name = name
        self.fine = quality == 'full'
        self.mid = quality != 'far'
        self.vertices, self.faces, self.swatches, self.normals = [], [], [], []
        self.origin = V((0, 0, 0))
        self.axes = Matrix.Identity(3)

    @contextmanager
    def place(self, offset, orientation=(0, 0, 0)):
        pos, axes = self.origin, self.axes
        self.origin = pos+axes@V(offset)
        self.axes = axes@(orientation if isinstance(orientation, Matrix) else rotate(orientation))
        try:
            yield
        finally:
            self.origin, self.axes = pos, axes

    def detail(self, n):
        if self.fine:
            return n
        return min(n, max(5, round(n*(.64 if self.mid else .38))))

    def vertex(self, p, mat, normal=None, edge=0):
        self.vertices.append(self.origin+self.axes@V(p))
        self.normals.append(self.axes@V(normal) if normal else V((0, 0, 0)))
        self.swatches.append((*mat, edge))
        return len(self.vertices)-1

    def surface(self, rows, sealed=True, cap=True):
        for lower, upper in zip(rows, rows[1:]):
            for i in range(0 if sealed else 1, len(lower)):
                self.faces.append((lower[i-1], lower[i], upper[i], upper[i-1]))
        if cap:
            self.faces.extend([tuple(reversed(rows[0])), tuple(rows[-1])])

    def loft(self, mat, profiles, n=24, power=1, deform=None, cap=True):
        n = self.detail(n)
        rows = []
        for k, profile in enumerate(profiles):
            row = []
            for j, point in enumerate(ring(profile, n, power)):
                if deform:
                    point, factor = deform(point, 2*pi*j/n, k)
                    row.append(self.vertex(point, shade(mat, factor)))
                else:
                    row.append(self.vertex(point, mat))
            rows.append(row)
        self.surface(rows, cap=cap)

    def padded(self, mat, profiles, n=28, power=.83, crumple=1, seed=0, cap=True):
        # Breaks and ridges are tied to the garment, never to the camera.
        sleeve = mat[3] == CAMO and self.name.startswith(('Upper','Fore','Thigh'))
        if sleeve and self.fine:
            # Enough cross sections to pull diagonal folds across the loose
            # shell between the fixed cuffs, pads and webbing.
            dense = []
            for left, right in zip(profiles,profiles[1:]):
                a, b = (tuple(v)+(0,)*(5-len(v)) for v in (left,right))
                count = max(1,round((b[0]-a[0])/6))
                dense.extend(tuple(x+(y-x)*i/count for x,y in zip(a,b)) for i in range(count))
            profiles = [*dense, profiles[-1]]
            n = 36 if self.name.startswith('Upper') else max(n,42)
        arm = mat[3] == CAMO and self.name.startswith(('Upper','Fore','RaiderUpper'))
        folds = fore_folds if self.name.startswith('Fore') else upper_folds
        def fabric(p, t, k):
            x, y, z = p
            a = t + seed
            wave = .42*sin(6*a+.033*z)+.32*sin(9*t+.02*z+seed)+.26*cos(4*t-.048*z)
            tuck = sin(3*t+.036*z+seed)+.38*cos(t*5.3+seed)
            d = crumple*wave
            value = 1+.06*wave
            if arm:
                crease, tint = wrinkle(folds,t,z,seed)
                # Deepest near the short side of the bent elbow. Preserve
                # the rounded seam on the far side of each valley.
                d = .56*d+crease*(1.18 if folds is upper_folds else 1.06)
                value += tint*(1.68 if folds is upper_folds else 1.29)
                tuck *= .65
                if folds is upper_folds:
                    # A double-stitched shoulder panel. The curved return
                    # runs from below the strap around the deltoid.
                    u = t if seed>0 else pi-t
                    hem = (z-8+19*cos(u)+10*sin(2*u-.53))/6
                    valley = math.exp(-hem*hem)
                    crown = math.exp(-.83*(hem-1.26)**2)
                    d += -3.7*valley+2.1*crown
                    value *= .94-.44*valley+.23*crown
                    # A narrow compression fold marks the underside of
                    # the sleeve tape. No extra geometry under the cuff.
                    value *= 1-.35*math.exp(-((z+196-7*cos(t-.8*seed))/9)**2)
                    # Dark reinforcement on the same panel. A loose second
                    # shell can break through the sleeve when the elbow flexes.
                    shade_edge = max(0,min(1,(-z-242-8*cos(t))/16,(z+326)/14))
                    value *= 1-.27*shade_edge*(.68-.32*sin(t))
                    # The tight band flattens the ripstop underneath.
                    pressure = max(0,min(1,(z+220)/20,(-95-z)/20))
                    d = d*(1-.72*pressure)-4*pressure
                    tuck *= 1-.75*pressure
            elif self.name == 'Pack' and z>434 and y<-90:
                # Carry handle rooted in two stitched tabs. The loop is
                # attached to the same mesh, so the shadow rolls with it.
                ramp = max(0,min(1,(z-434)/48))
                value *= 1-ramp*(.11+.34*math.exp(-((abs(x)-61)/26)**2-((y+139)/46)**2))
            elif sleeve:
                # Compression makes narrow, dark troughs on one side and
                # wider, lower ridges on the other side of a gathered sleeve.
                roll = .107*z+3.2*sin(t*2+seed+.018*z)+.7*sin(4*t-.02*z)
                tension = .42+.58*sin(1.5*a+.014*z)**2
                crease = ((1+cos(roll))*.5)**4*tension
                ridge = .5*sin(roll-1.4)+.5*sin(roll*1.15+seed)
                d += 2.5*ridge-5.3*crease
                value *= 1-.184*crease+.045*ridge
            return (x+d*cos(t), y+d*sin(t), z+crumple*tuck), value
        self.loft(mat, profiles, n, power, fabric, cap)
        if sleeve and self.name.startswith('Fore') and self.mid:
            # Follow the cut edge of the bent panels even where a tuck runs
            # under the next ridge. A second, fine stitch catches the light.
            count = self.detail(n)
            j = round(count*(.568 if seed<0 else .932))
            t = j*2*pi/count
            seam=[]
            for k,profile in enumerate(profiles):
                if -219<profile[0]<-18:
                    p,_=fabric(ring(profile,count,power)[j],t,k)
                    seam.append(V(p))
            self.tube(shade(mat,.67),seam,2.6,6)
            if self.fine:
                self.tube(swatch('88816e',WEB),[p+V((cos(t),sin(t),0))*2.56 for p in seam],.75,5)

    def box(self, mat, center, size, bevel=0, rotation=None, steps=2):
        # Flat panels with true rolled edges. Corners carry an abrasion weight.
        a, b, h = (s*.5 for s in size)
        r = min(bevel, min(a,b,h)*.94)
        with self.place(center, rotation or (0, 0, 0)):
            if not r or (not self.fine and r < (1.1 if self.mid else 4)):
                rows = []
                for z in (-h,h):
                    rows.append([self.vertex((u*a,v*b,z),mat) for u,v in
                                 ((1,1),(-1,1),(-1,-1),(1,-1))])
                self.surface(rows)
                return
            # Support the flat faces with explicit normals at the tangencies.
            steps = steps if self.fine else 1
            ends = [(-1, -pi/2), (-1, 0), (1, 0), (1, pi/2)]
            if steps > 1 and r > 3:
                ends = [(-1,-pi/2),(-1,-pi/4),(-1,0),(1,0),(1,pi/4),(1,pi/2)]
            rows = []
            for sign, slope in ends:
                row = []
                for side, (sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
                    for i in range(steps+1):
                        t = (side+i/steps)*pi/2
                        nr = V((cos(t)*cos(slope),sin(t)*cos(slope),sin(slope)))
                        mid = V((sx*(a-r),sy*(b-r),sign*(h-r)))
                        # Tiny inset keeps caps non-degenerate while preserving their normals.
                        rad = r if abs(slope) < 1.56 else r*.015
                        p = mid + V((cos(t)*rad*cos(slope*.99),sin(t)*rad*cos(slope*.99),sin(slope)*r))
                        row.append(self.vertex(p,mat,nr, .55 if slope==0 else .22))
                rows.append(row)
            self.surface(rows)

    def oval(self, mat, center, radii, n=16, steps=9, rotation=None, power=1):
        with self.place(center, rotation or (0,0,0)):
            steps = self.detail(steps)
            r = radii
            slices = []
            for i in range(steps+1):
                a = (i/steps-.5)*(pi-.07)
                slices.append((r[2]*math.copysign(abs(sin(a))**power, a),
                               r[0]*cos(a)**power,r[1]*cos(a)**power))
            self.loft(mat, slices, n, power)

    def revolve(self, mat, start, end, profile, n=16, caps=True):
        axis = V(end)-V(start)
        length = axis.length
        with self.place(start, axis.to_track_quat('Z','Y').to_matrix()):
            n = self.detail(n)
            rows = []
            for j, (u,r) in enumerate(profile):
                # Supply normals to preserve the round sides of capped cylinders.
                da = max(0,j-1)
                db = min(j+1,len(profile)-1)
                dz = (profile[db][0]-profile[da][0])*length
                dr = profile[db][1]-profile[da][1]
                row = []
                for a in angles(n):
                    nr = V((cos(a)*dz,sin(a)*dz,-dr)).normalized()
                    row.append(self.vertex((r*cos(a),r*sin(a),length*u),mat,nr,
                                           .6 if abs(dr)>1 else .07))
                rows.append(row)
            self.surface(rows, cap=caps)

    def rod(self, mat, a, b, radius, n=12, r2=None, rim=0):
        r2 = radius if r2 is None else r2
        if rim and self.mid:
            d = min(rim/(V(a)-V(b)).length,.3)
            profile = [(0,radius-rim),(d,radius),(1-d,r2),(1,r2-rim)]
        else:
            profile = [(0,radius),(1,r2)]
        self.revolve(mat,a,b,profile,n)

    def tube(self, mat, points, radii, n=8, width=None):
        n = self.detail(n)
        rows, prev = [], None
        points = list(map(V,points))
        for i,p in enumerate(points):
            direction = (points[min(i+1,len(points)-1)]-points[max(i-1,0)]).normalized()
            if prev is None:
                prev = V(width) if width else direction.orthogonal().normalized()
            v = direction.cross(prev).normalized()
            u = v.cross(direction).normalized()
            prev = u
            r = radii[i] if isinstance(radii,list) else radii
            a,b = r if isinstance(r,tuple) else (r,r)
            rows.append([self.vertex(p+u*(a*cos(t))+v*(b*sin(t)), mat) for t in angles(n)])
        self.surface(rows)

    def side(self, mat, path, thickness, x=0):
        # Extruded silhouette in the Y/Z plane.
        outline = list(path)
        if sum(y0*z1-y1*z0 for (y0,z0),(y1,z1) in zip(path,path[1:]+path[:1])) < 0:
            outline.reverse()
        rows = [[self.vertex((x+d,y,z),mat) for (y,z) in outline] for d in (-thickness/2,thickness/2)]
        self.surface(rows)

    def sculta(self, filename, mat):
        # Import the actual triangulated holes and hard edges from Sculta.
        bm = bmesh.new()
        vertices = []
        with open(filename, encoding='utf-8') as f:
            for line in f:
                fields = line.split()
                if not fields:
                    continue
                if fields[0] == 'v':
                    vertices.append(bm.verts.new(tuple(map(float,fields[1:]))))
                if fields[0] == 'f':
                    bm.faces.new([vertices[int(t.split('/')[0])-1] for t in fields[1:]])
        bm.normal_update()
        if self.mid:
            bmesh.ops.dissolve_limit(bm, angle_limit=.0001, verts=bm.verts[:], edges=bm.edges[:])
            bm.normal_update()
            edges = [e for e in bm.edges if e.calc_face_angle(0)>1.4]
            bmesh.ops.bevel(bm, geom=edges, offset=.52, segments=2 if self.fine else 1, clamp_overlap=True)
            bm.normal_update()
        def hood_normal(p):
            if abs(p.co.y) > 18.98:
                return (0,math.copysign(1,p.co.y),0)
            return p.normal
        indices = {p:self.vertex(p.co, mat, hood_normal(p), .52) for p in bm.verts}
        self.faces.extend(tuple(indices[p] for p in face.verts) for face in bm.faces)
        bm.free()
