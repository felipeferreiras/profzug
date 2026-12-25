import bpy, math, sys, json, time
from mathutils import Vector
S=0.0628; TOP=0.0
def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]+[1]
def mat(name,col,rough=.4,metal=0,coat=0,spec=.5,normal=None,sss=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=lin(col) if isinstance(col,str) else col
    b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.12
    b.inputs['Specular IOR Level'].default_value=spec
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Scale'].default_value=.006
    if normal:
        t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=normal; n=m.node_tree.nodes.new('ShaderNodeNormalMap'); n.inputs['Strength'].default_value=.6
        m.node_tree.links.new(t.outputs['Color'],n.inputs['Color']); m.node_tree.links.new(n.outputs['Normal'],b.inputs['Normal'])
    return m
def grain(m,scale,amt,dark):
    "veio sutil de madeira, por código"
    nt=m.node_tree; b=nt.nodes['Principled BSDF']; c=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(scale,scale*.09,scale)
    n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=9; n.inputs['Detail'].default_value=8; n.inputs['Distortion'].default_value=.6
    oi=nt.nodes.new('ShaderNodeObjectInfo'); add=nt.nodes.new('ShaderNodeVectorMath'); add.operation='ADD'
    mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[6].default_value=b.inputs['Base Color'].default_value[:]; mx.inputs[7].default_value=lin(dark)
    r=nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value=.35; r.inputs[2].default_value=.75; r.inputs[4].default_value=amt
    L=nt.links.new; L(c.outputs['Object'],mp.inputs['Vector']); L(mp.outputs['Vector'],add.inputs[0]); L(oi.outputs['Location'],add.inputs[1]); L(add.outputs[0],n.inputs['Vector']); L(n.outputs[0],r.inputs[0]); L(r.outputs[0],mx.inputs[0]); L(mx.outputs[2],b.inputs['Base Color'])
def img(n):
    for i in bpy.data.images:
        if i.name.lower().startswith(n.lower()): return i
    return None
def load(glb):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import logging; logging.disable(logging.CRITICAL)
    bpy.ops.import_scene.gltf(filepath=glb)
    src={}
    for k,o in dict(K='King_W',Q='Queen_W',R='Castle_W1',N='Knight_W1',B='Bishop_W1',P='Pawn_Body_W1').items(): src[k]=bpy.data.objects[o].data
    bpy.context.view_layer.update()
    top=bpy.data.objects['Pawn_Top_W1']; body=bpy.data.objects['Pawn_Body_W1']
    zt=top.matrix_world.translation.z-body.matrix_world.translation.z; topmesh=top.data
    global OFF; OFF=list(top.matrix_world.translation-body.matrix_world.translation)
    meshes=set(src.values())|{topmesh}
    for me in meshes: me.use_fake_user=True
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    return src,topmesh,zt
def scene(glb,fen,yaw=None):
    src,topmesh,zt=load(glb)
    W=mat('marfim','#e6d9bd',.34,coat=.35,sss=.12); K=mat('ebano','#161d1a',.3,coat=.5); L=mat('latao','#bd995b',.24,metal=1)
    casa_c=mat('casa clara','#ddd2b4',.32,coat=.3); grain(casa_c,14,.5,'#b9a67c')
    casa_v=mat('casa verde','#1f4a3c',.3,coat=.35); grain(casa_v,14,.7,'#12302a')
    mold=mat('moldura','#152a24',.34,coat=.4); grain(mold,9,.7,'#0c1a16')
    def box(n,x,y,z,sx,sy,sz,m,bev=.0006):
        bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z)); o=bpy.context.object; o.scale=(sx,sy,sz); bpy.ops.object.transform_apply(scale=True,location=False); o.name=n; o.data.materials.append(m)
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3; return o
    for f in range(8):
        for r in range(8): box(f'c{f}{r}',(3.5-f)*S,(3.5-r)*S,-.005,S-.0002,S-.0002,.01,casa_c if (f+r)%2 else casa_v,.0004)
    e=4*S; fw=.034
    for s in (-1,1):
        box('filete',s*(e+.0016),0,-.0048,.0026,2*e+.0058,.01,L,.0003); box('filete',0,s*(e+.0016),-.0048,2*e+.0058,.0026,.01,L,.0003)
        box('mold',s*(e+.003+fw/2),0,-.007,fw,2*e+2*fw+.006,.018,mold,.002); box('mold',0,s*(e+.003+fw/2),-.007,2*e+.006,fw,.018,mold,.002)
    pcs={}
    rows=fen.split()[0].split('/')
    for i,row in enumerate(rows):
        f=0
        for ch in row:
            if ch.isdigit(): f+=int(ch); continue
            r=7-i; k=ch.upper(); w=ch.isupper()
            o=bpy.data.objects.new(ch+'abcdefgh'[f]+str(r+1),src[k].copy()); bpy.context.collection.objects.link(o)
            o.data.materials.clear(); o.data.materials.append(W if w else K)
            zmin=min(v.co.z for v in o.data.vertices); o.location=((3.5-f)*S,(3.5-r)*S,-zmin)
            o.rotation_mode='XYZ'
            if k=='N': o.rotation_euler=(0,0,(math.radians(yaw) if yaw is not None else (0 if w else math.pi)))
            if k=='P':
                t=bpy.data.objects.new('topo',topmesh.copy()); bpy.context.collection.objects.link(t); t.data.materials.clear(); t.data.materials.append(W if w else K); t.location=(o.location.x+OFF[0],o.location.y+OFF[1],o.location.z+OFF[2])
                pcs[o.name+'t']=t
            pcs[o.name]=o; f+=1
    fl=box('mesa',0,0,-.036,30,30,.04,mat('mesa','#0f1312',.5,spec=.35))
    return pcs
def area(n,loc,at,size,power,col,sy=None):
    l=bpy.data.lights.new(n,'AREA'); l.energy=power; l.color=lin(col)[:3]; l.size=size
    if sy: l.shape='RECTANGLE'; l.size_y=sy
    o=bpy.data.objects.new(n,l); bpy.context.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def setup(w,h,spp,bounces=6):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=spp; s.cycles.use_denoising=True; s.cycles.denoiser='OPENIMAGEDENOISE'; s.cycles.adaptive_threshold=.03
    s.cycles.max_bounces=bounces; s.cycles.device='CPU'; s.render.use_persistent_data=True
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100
    s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'
    s.render.image_settings.file_format='PNG'
    wd=bpy.data.worlds.new('w'); s.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=lin('#1c2a26'); wd.node_tree.nodes['Background'].inputs[1].default_value=.12
    c=bpy.data.cameras.new('cam'); o=bpy.data.objects.new('cam',c); bpy.context.collection.objects.link(o); s.camera=o; c.clip_start=.01
    return s,o
def look(cam,loc,at,up=(0,0,1)):
    cam.location=loc; cam.rotation_mode='QUATERNION'; cam.rotation_quaternion=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y')
def shot(p): 
    t=time.time(); bpy.context.scene.render.filepath=p; bpy.ops.render.render(write_still=True); print('T',p,round(time.time()-t,1),flush=True)
