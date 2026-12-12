"""Rebuild editable, subdivided costume sculpts and bake the game morphs.
Run from the project root after node tools/export-patterns.js. No add-ons.
"""
import base64
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
work = root / 'dist' / 'art'
source = json.loads((work / 'patterns.json').read_text())
unit = 0.0001


def xyz(coords):
    v = np.asarray(coords).reshape(-1, 3)
    return np.column_stack((v[:, 0], -v[:, 2], v[:, 1]))


def relief(panel):
    # Tailored contour field in millimetres, independent of bone length.
    n = panel['columns'] - 1
    v = np.array(panel['stations'])[:, None]
    u = np.arange(n)[None, :] * (np.pi * 2 / n)
    name = panel['name']
    suit = name.startswith('Pack')
    side = -1 if name.endswith('-1') else 1
    c, s = np.cos(u), np.sin(u)
    def belly(y, width):
        return np.exp(-((v-y)/width)**2)
    def lobe(x, direction, width):
        return np.exp(-((x-direction)/width)**2)
    def fold(y, width, sweep, strength):
        # Folded-over lip with a shallow secondary compression trough.
        d = (v - y - sweep) / width
        return strength * (np.exp(-d*d) - .74*np.exp(-((d-1.32)*.93)**2))
    line = np.zeros_like(v + u)
    if 'chest' in name:
        front = np.maximum(0, -s)
        line += 8.2*belly(.756,.132)*front*lobe(abs(c),.44,.304)
        line += 6.5*belly(.766,.175)*np.maximum(s,0)*lobe(abs(c),.56,.382)
        line -= 4.5*belly(.46,.145)*c**2
        line += fold(.526,.041, .06*np.cos(u*2+.3),4.5)
        line += fold(.366,.021, .043*np.sin(u*2+v*5),3.1)
        line -= 2.7 * lobe(c,0,.094) * belly(.748,.27)
    elif 'sleeve' in name:
        # Deltoid, inside of elbow, triceps and biceps.
        line += belly(.035,.245)*(3.1+6.5*lobe(c*side,.82,.44))
        line += belly(.427,.22)*(6.2*np.maximum(s,0) + 5.1*np.maximum(-s,0))
        line -= 3.9*belly(.682,.074)*(1-c**2)
        for i, spot in enumerate((.441,.568,.707,.806,.892)):
            line += fold(spot,.029,.07*np.sin(u+side+i*.78),3.4+.35*i)
    elif 'forearm' in name:
        line += 6.2*belly(.354,.212)*(.4+.6*np.cos(u-1.87*v*side)**2)
        line -= 2.4*belly(.695,.103)
        for i, spot in enumerate((.115,.23,.51,.676)):
            line += fold(spot,.036,.075*np.sin(u+v*3.7+i*.24),3.7)
    elif 'thigh' in name:
        line += belly(.441,.28)*(6.7*lobe(s,.77,.54)+6.3*lobe(c*side,.75,.49))
        line -= 3.2*belly(.775,.134)*lobe(c*side,-.75,.52)
        line += 4.8*belly(.855,.108)*lobe(s,.88,.24)
        for i, spot in enumerate((.28,.397,.679,.782,.874)):
            line += fold(spot,.025,.053*np.sin(u+i*1.11+side*.21),3.86)
    elif 'calf' in name:
        line += 8.4*belly(.346,.173)*np.maximum(-s,0)
        line += 3.6*belly(.463,.231)*lobe(s,.89,.17)
        for i, spot in enumerate((.192,.425,.55,.642,.771)):
            line += fold(spot,.028,.047*np.sin(u*2+i*.76),3.44)
    else:
        line += fold(.437,.077,.021*np.sin(u*2),2.4)
    # Raised flat-felled seams, avoiding the openings at cuffs and collar.
    taper = np.clip((v-v[0])/.15,0,1) * np.clip((v[-1]-v)/.16,0,1)
    line += 1.55*np.maximum(0, np.cos(u*2-.44*np.sin(4*v)))**24
    return (line*taper*(.00091 if suit else .00069)).reshape(-1,1)


def rig(data, group, offset):
    arm = bpy.data.armatures.new(group.name)
    body = bpy.data.objects.new('Flight rig ' + group.name, arm)
    group.objects.link(body)
    body.location.x = offset
    body.show_in_front = True
    arm.display_type = 'STICK'
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    handles = []
    for source_bone in data['bones']:
        b = arm.edit_bones.new(source_bone['name'])
        b.head = Vector(xyz(source_bone['position'])[0])
        b.tail = b.head + Vector((0,0,.075))
        # The runtime solves both arms in model space to hold the grips.
        # In the editable file, link the arm chain for manual posing.
        name = source_bone['name']
        attach = source_bone['parent']
        if name.startswith('VX-03 '):
            side = name.split()[-1]
            chain = {'VX-03 upper ' + side: 'VX-03 rider',
                     'VX-03 forearm ' + side: 'VX-03 upper ' + side,
                     'VX-03 hand ' + side: 'VX-03 forearm ' + side}
            if name in chain:
                attach = next(i for i, item in enumerate(data['bones']) if item['name'] == chain[name])
        if attach >= 0:
            parent = handles[attach]
            b.parent = parent
            if (b.head-parent.head).length>.035 and len(parent.children)==1:
                parent.tail=b.head
        handles.append(b)
    bpy.ops.object.mode_set(mode='OBJECT')
    body.select_set(False)
    return body


materials={}
def surface(desc):
    key=(*desc['color'],desc['metallic'],desc['roughness'])
    if key in materials:
        return materials[key]
    mat=bpy.data.materials.new('Wardrobe finish')
    mat.diffuse_color=(*key[:3],1)
    mat.metallic,mat.roughness=key[3:]
    materials[key]=mat
    return mat


def model(desc, pos, faces, group, offset):
    mesh = bpy.data.meshes.new(desc['name'] or 'Trim')
    mesh.from_pydata(pos.tolist(), [], faces)
    mesh.update()
    obj = bpy.data.objects.new(mesh.name,mesh)
    group.objects.link(obj)
    obj.location.x = offset
    mesh.materials.append(surface(desc))
    return obj


def sculpt(p, group, body, offset, data):
    rows,cols=len(p['stations']),p['columns']
    n=cols-1
    mask=np.arange(rows*cols).reshape(rows,cols)[:,:n].reshape(-1)
    pos=xyz(p['position'])[mask]
    norm=xyz(p['normal'])[mask]
    faces=[]
    for j in range(rows-1):
        for k in range(n):
            i=j*n+k
            right=j*n+(k+1)%n
            faces.append((i,i+n,right+n,right))
    obj=model(p,pos,faces,group,offset)
    obj.data.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
    uv=obj.data.uv_layers.new(name='Tailoring')
    coords=np.array([[(k/n,j/(rows-1)),(k/n,(j+1)/(rows-1)),((k+1)/n,(j+1)/(rows-1)),((k+1)/n,j/(rows-1))]
                     for j in range(rows-1) for k in range(n)],dtype=np.float32)
    uv.data.foreach_set('uv',coords.reshape(-1))
    obj.shape_key_add(name='Rest')
    key=obj.shape_key_add(name='Tailored relief')
    key.data.foreach_set('co', np.asarray(pos+norm*relief(p),dtype=np.float32).reshape(-1))
    key.value=1
    indices=np.array(p['joints']).reshape(-1,4)[mask]
    weights=np.array(p['weights']).reshape(-1,4)[mask]
    for idx in np.unique(indices):
        w=np.sum(weights*(indices==idx),axis=1)
        if not np.any(w): continue
        channel=obj.vertex_groups.new(name=data['bones'][idx]['name'])
        for weight in np.unique(w):
            if weight>0: channel.add(np.nonzero(w==weight)[0].tolist(),float(weight),'REPLACE')
    obj.modifiers.new('Anatomy','ARMATURE').object=body
    smooth=obj.modifiers.new('Sculpt surface','SUBSURF')
    smooth.levels=smooth.render_levels=2
    return obj


def bake():
    # Sample the editable shape keys back onto the exact runtime topology.
    # Duplicate the continuous meridian only at the texture seam.
    result={}
    for data in source.values():
        for p in data['panels']:
            obj=bpy.data.objects[p['name']]
            keys=obj.data.shape_keys.key_blocks
            pos=np.zeros(len(obj.data.vertices)*3,dtype=np.float32)
            shaped=pos.copy()
            keys['Rest'].data.foreach_get('co',pos)
            keys['Tailored relief'].data.foreach_get('co',shaped)
            shift=(shaped-pos).reshape(-1,p['columns']-1,3)
            normal=xyz(p['normal']).reshape(-1,p['columns'],3)[:,:-1]
            amount=np.rint((shift*normal).sum(axis=2)/unit).clip(-128,127)+128
            raw=np.concatenate((amount,amount[:,0:1]),axis=1).astype('uint8')
            result[p['name']]=base64.b64encode(raw.tobytes()).decode('ascii')
    out=root/'src'/'sculpt-data.js'
    out.write_text('// Blender morph samples. Regenerate with tools/sculpt-pilots.py.\nexport const carvings = '+json.dumps(result,indent=2)+'\n', encoding='utf-8')
    print('Baked',len(result),'panels',out.stat().st_size,'bytes')


if '--rebake' not in sys.argv:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for kind, data in source.items():
        offset=-1 if kind=='pack' else 1
        group=bpy.data.collections.new(kind.upper())
        bpy.context.scene.collection.children.link(group)
        body=rig(data,group,offset)
        for panel in data['panels']: sculpt(panel,group,body,offset,data)
        for part in data['fixtures']:
            pos=xyz(part['position'])
            faces=np.array(part['index'] if part['index'] else np.arange(len(pos))).reshape(-1,3)
            obj=model(part,pos,faces.tolist(),group,offset)
            if part['bone']>=0:
                vg=obj.vertex_groups.new(name=data['bones'][part['bone']]['name'])
                vg.add(list(range(len(pos))),1,'REPLACE')
                obj.modifiers.new('Attachment','ARMATURE').object=body
    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    count=sum(len(o.evaluated_get(deps).data.polygons) for o in bpy.context.scene.objects if o.type=='MESH' and o.data.shape_keys)
    print('Subdivided garment quads:', count)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(work/'SKYLINE-Pilots.blend'),compress=True)
bake()
