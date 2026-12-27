"""Save both cast members and editable motion samples after the GLB export."""
from pathlib import Path
import json
import bpy
from mathutils import Matrix, Vector
from forms import BAND, CAMO, LENS, IRIS, STEEL, PAINT, SHELL, RUBBER


def tint(mesh, member):
    guard=member!='operator'
    # Blender preview colors. The production shader adds weave and scenery.
    colors = mesh.color_attributes['Paint'].data
    uv = mesh.uv_layers['Surface'].data
    seen = set()
    for i,loop in enumerate(mesh.loops):
        k=loop.vertex_index
        if k in seen:
            continue
        seen.add(k)
        kind=int(uv[i].uv[0]*16)
        if kind==BAND:
            factor=(1,.03,.025) if guard else (1,.23,.022)
        elif kind==LENS:
            factor={'raider':(.18,.8,.78),'marksman':(1,.23,.085)}.get(member,(.21,.61,.98) if guard else (1,.39,.07))
        elif kind==CAMO:
            factor={'raider':(.58,.73,.88),'marksman':(2.02,1.47,.72)}.get(member,(1.38,1.3,1.21) if guard else (.79,.87,.9))
        else:
            continue
        col=colors[k].color
        colors[k].color=tuple(col[i]*factor[i] for i in range(3))+(1,)


def bake(path, motion):
    scene=bpy.context.scene
    samples=json.loads(Path(motion).read_text())
    scene.render.fps=24
    scene.frame_start=1
    scene.frame_end=len(next(iter(samples.values())))
    to_y=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))
    source={o.name:o for o in scene.objects}
    for i,name in enumerate(samples):
        x=(i-.5)*1.12
        collection=bpy.data.collections.new(name.title())
        scene.collection.children.link(collection)
        root=bpy.data.objects.new(name.title(),None)
        collection.objects.link(root)
        root.location.x=x
        root.empty_display_size=.18
        for part in samples[name][0]:
            o=source[part].copy()
            o.data=source[part].data.copy()
            collection.objects.link(o)
            o.name=name+'.'+part
            o.parent=root
            o.rotation_mode='QUATERNION'
            tint(o.data,name)
            last=None
            for i,frame in enumerate(samples[name],start=1):
                flat=frame[part]
                matrix=Matrix([flat[j:j+4] for j in range(0,16,4)]).transposed()
                loc,rot,scale=(to_y.transposed()@matrix@to_y).decompose()
                if last and rot.dot(last)<0:
                    rot.negate()
                last=rot
                o.location, o.rotation_quaternion, o.scale=loc, rot, scale
                for channel in ('location','rotation_quaternion','scale'):
                    o.keyframe_insert(data_path=channel,frame=i)
    for obj in source.values():
        bpy.data.objects.remove(obj,do_unlink=True)
    for frame,label in [(1,'Observe'),(25,'Move'),(49,'Raise'),(89,'Fire'),(109,'Reload'),(157,'Recover')]:
        scene.timeline_markers.new(label,frame=frame)
    if 'marksman' in samples:
        scene.timeline_markers.new('Cycle',frame=97)
    scene.frame_set(1)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.shading.type='SOLID'
                view.shading.color_type='VERTEX'
                view.shading.show_cavity=True
                view.overlay.show_overlays=False
                view.region_3d.view_location=Vector((0,.02,.94))
                view.region_3d.view_distance=3.35
                view.region_3d.view_rotation=Vector((.35,-1,-.14)).to_track_quat('-Z','Y')
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(path).resolve()),compress=True)
