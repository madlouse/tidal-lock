"""Blender export of the additional port equipment, one group per moving part."""
from pathlib import Path
from time import monotonic
import sys
import argparse
import bpy
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import build
from forms import Part
import armory

def forge(a):
    build.start=monotonic()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system='METRIC'
    bpy.context.scene.unit_settings.length_unit='MILLIMETERS'
    parts={}
    def part(name):
        if name not in parts:
            parts[name]=Part(name,a.quality)
        return parts[name]
    material=build.material()
    for block in a.blocks:
        build.info('Author '+block+' · '+a.quality)
        getattr(armory,block)(part)
    for p in parts.values():
        build.object_from(p,material,a.samples)
    target=Path(a.output).resolve()
    build.info('Export '+str(target))
    bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,
        export_vertex_color='ACTIVE',export_materials='EXPORT',export_texcoords=True,
        export_animations=False,export_copyright='Tidal Lock • original equipment')
    if a.motion:
        from cinder import make_gloves
        from operator_rig import make_operator
        from editor import bake
        # Restore the common kit only for the editable scene. The game
        # already has these parts, so the shipping GLB omits duplicates.
        parts.clear()
        make_gloves(part)
        make_operator(part)
        for name,p in parts.items():
            if name not in {'Head','Pack','Watch','Optics'}:
                build.object_from(p,material,a.samples)
        bake(target.with_name('Shift.blend'),a.motion)
    build.info('Done '+str(target.stat().st_size)+' bytes')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--quality',choices=('full','light','far'),default='full')
    parser.add_argument('--samples',type=int,default=9)
    parser.add_argument('--motion')
    parser.add_argument('--output',required=True)
    parser.add_argument('blocks',nargs='+')
    forge(parser.parse_args(sys.argv[sys.argv.index('--')+1:]))
