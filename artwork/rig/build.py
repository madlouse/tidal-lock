"""Build editable Blender objects and the uncompressed delivery GLB in one run."""
from pathlib import Path
from time import monotonic
import argparse
import sys
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from forms import *
from cinder import make_rifle


def info(msg):
    print(f'[{monotonic()-start:6.2f}s] {msg}', flush=True)


def material():
    m = bpy.data.materials.new('Harbor')
    m.use_nodes = True
    nodes = m.node_tree.nodes
    paint = nodes.new('ShaderNodeVertexColor')
    paint.layer_name = 'Paint'
    paint.location = (-340,250)
    m.node_tree.links.new(paint.outputs[0], nodes.get('Principled BSDF').inputs['Base Color'])
    return m


def occlusion(part, mesh, count):
    # Short, cosine-weighted probes. Bake only into the part itself so that
    # an animated magazine cannot leave a dark print in empty air.
    if not count:
        return np.ones(len(part.vertices))
    bvh = BVHTree.FromPolygons(part.vertices, part.faces)
    length = 34 if part.name in ('Carbine','Slide','Magazine') else 72
    hemi = []
    for i in range(count):
        t = (i+.5)/count
        a = i*pi*(3-sqrt(5))
        hemi.append((sqrt(t)*cos(a),sqrt(t)*sin(a),sqrt(1-t)))
    values = []
    for p, normal, vertex in zip(part.vertices,part.normals,mesh.vertices):
        if normal.length_squared<.1:
            normal = vertex.normal.copy()
        a = normal.orthogonal().normalized()
        b = normal.cross(a)
        origin = p+normal*.68
        shade = 0
        for x,y,z in hemi:
            d = bvh.ray_cast(origin,a*x+b*y+normal*z,length)[3]
            if d is not None:
                shade += 1-d/length
        values.append(1-.68*min(1,shade/count))
    return np.array(values)


def object_from(part, paint, samples):
    mesh = bpy.data.meshes.new(part.name)
    mesh.from_pydata([tuple(v*.001) for v in part.vertices],[],part.faces)
    mesh.materials.append(paint)
    mesh.update()
    if mesh.validate():
        raise ValueError('Malformed geometry in '+part.name)
    mesh.polygons.foreach_set('use_smooth',np.ones(len(mesh.polygons),dtype=bool))
    mesh.set_sharp_from_angle(angle=radians(57))
    ao = occlusion(part,mesh,samples)
    if any(n.length_squared for n in part.normals):
        mesh.normals_split_custom_set_from_vertices(part.normals)
    data = np.array(part.swatches)
    color = mesh.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='POINT')
    srgb = np.ones((len(part.vertices),4),dtype='float32')
    srgb[:,:3] = data[:,:3]*np.sqrt(ao[:,None])
    color.data.foreach_set('color_srgb',srgb.ravel())
    mesh.color_attributes.active_color = color
    # First UV encodes the surface preset, second the exposure of a bevel.
    uv = mesh.uv_layers.new(name='Surface')
    indices = np.zeros(len(mesh.loops),dtype='int32')
    mesh.loops.foreach_get('vertex_index',indices)
    values = np.stack(((data[:,3]+.5)/16,1-data[:,4]),axis=1).astype('float32')
    uv.data.foreach_set('uv',values[indices].ravel())
    obj = bpy.data.objects.new(part.name,mesh)
    bpy.context.collection.objects.link(obj)
    faces = sum(len(f)-2 for f in part.faces)
    info(f'{part.name:12}: {len(part.vertices):6} vertices, {faces:6} triangles, probe range {ao.min():.2f}–{ao.max():.2f}')
    return obj


def build(args):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    bpy.context.scene.unit_settings.length_unit = 'MILLIMETERS'
    paint = material()
    parts = {}

    def part(name):
        if name not in parts:
            parts[name] = Part(name,args.quality)
        return parts[name]

    make_rifle(part,args.sight)
    if args.operator:
        from operator_rig import make_operator
        make_operator(part)
    info(f'Created {len(parts)} moving groups at {args.quality} detail')
    for p in parts.values():
        object_from(p,paint,args.samples)
    out = Path(args.output).resolve()
    out.parent.mkdir(exist_ok=True,parents=True)
    info('Exporting local pivot meshes')
    bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,
        export_vertex_color='ACTIVE',export_materials='EXPORT',export_texcoords=True,
        export_animations=False,export_copyright='Tidal Lock • original artwork')
    if args.motion:
        from editor import bake
        bake(out.with_name('Tidal-Lock.blend'),args.motion)
    info(f'Done. {out.stat().st_size} bytes before mesh compression')


if __name__ == '__main__':
    start = monotonic()
    p = argparse.ArgumentParser()
    p.add_argument('--sight',required=True)
    p.add_argument('--operator',action='store_true')
    p.add_argument('--quality',choices=('full','light','far'),default='full')
    p.add_argument('--motion')
    p.add_argument('--samples',type=int,default=10)
    p.add_argument('--output',required=True)
    build(p.parse_args(sys.argv[sys.argv.index('--')+1:]))
