from cena import *
from mathutils import Quaternion
# uso: filme.py <paisagem|retrato> <n quadros> <w> <h> <spp> <saida> [i0 passo]
kind,n,w,h,spp,out=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),sys.argv[6]
i0,step=(int(sys.argv[7]),int(sys.argv[8])) if len(sys.argv)>7 else (0,1)
scene('set.glb','r5rk/5p1p/5R2/4B3/8/8/7P/7K')
s,c=setup(w,h,spp)
area('chave',(.95,-.55,1.0),(0,0,0),.7,13,'#ffe3b8'); area('contra',(-.75,-1.25,.45),(0,0,.05),.5,8,'#bfe0d2'); area('frente',(.5,1.4,.9),(0,0,0),1.1,5,'#ffe0b4'); alto=area('alto',(-1.5,.9,1.5),(0,0,0),1.0,0,'#ffedcf')
luz=[bpy.data.objects[k] for k in ('contra','frente')]; pot=[l.data.energy for l in luz]
c.data.sensor_width=36; c.data.sensor_fit='HORIZONTAL'
wide=kind=='paisagem'
lens=52 if wide else 46; c.data.lens=lens
# topo: as 8 casas ocupam FR do lado menor do quadro
FR=.8
side=8*S; field=side/FR if not wide else side/FR*w/h   # largura visível no plano do tabuleiro
D=field*lens/36
a0=dict(az=math.radians(26),el=math.radians(13.5),d=.80) if wide else dict(az=math.radians(24),el=math.radians(15.5),d=.9)
at0=Vector((-.03,-.02,.045)) if wide else Vector((-.045,-.02,.05))
sm=lambda x:x*x*x*(x*(6*x-15)+10)
c.data.dof.use_dof=True
for i in range(i0,n,step):
    t=i/(n-1); e=sm(t); el=a0['el']+(math.pi/2-a0['el'])*e; az=a0['az']*(1-e); d=a0['d']+(D-a0['d'])*e
    at=at0.lerp(Vector((0,0,0)),e)
    # base da câmera por ângulos: não gira ao chegar no topo
    dirv=Vector((math.sin(az)*math.cos(el),math.cos(az)*math.cos(el),math.sin(el)))
    right=Vector((-math.cos(az),math.sin(az),0)); up=dirv.cross(right)
    from mathutils import Matrix
    M=Matrix((right,up,dirv)).transposed(); c.rotation_mode='QUATERNION'; c.rotation_quaternion=M.to_quaternion(); c.location=at+dirv*d
    k=1-sm(min(1,t*1.25))
    c.data.shift_x=(-.26*k-.1*(1-k)) if wide else 0; c.data.shift_y=(.07*k if wide else .24*k)
    c.data.dof.focus_distance=d; c.data.dof.aperture_fstop=4.5+40*e
    alto.data.energy=16*e
    for l,p in zip(luz,pot): l.data.energy=p*(1-.8*e)
    shot(f'{out}/{i:03d}.png')
