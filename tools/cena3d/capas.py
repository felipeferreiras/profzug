from cena import *
which,w,h,spp,out=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),sys.argv[5]
C=dict(
 taticas=('6k1/5ppp/8/3N4/8/8/5PPP/6K1',(.34,.46,.12),(-.01,.0,.05),58,.55),
 finais=('8/8/8/4k3/8/3KP3/8/R7',(-.42,.50,.17),(.02,.06,.045),50,.5),
 repertorio=('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R',(.46,.60,.30),(.0,.05,.0),46,.7))
fen,loc,at,lens,foc=C[which]
scene('set.glb',fen,yaw=None)
s,c=setup(w,h,spp)
area('chave',(.95,-.55,1.0),(0,0,0),.7,13,'#ffe3b8'); area('contra',(-.75,-1.25,.45),(0,0,.05),.5,9,'#bfe0d2'); area('frente',(.5,1.4,.9),(0,0,0),1.1,5,'#ffe0b4')
c.data.lens=lens; c.data.dof.use_dof=True; c.data.dof.aperture_fstop=4; c.data.dof.focus_distance=foc
look(c,loc,at); shot(f'{out}/{which}.png')
