"""Draws the Distinction shields, Commendations and record signs: python3 web/artwork/honours/draw.py [symbol ...]
Needs numpy, Pillow and node with Playwright. It writes straight into web/public/court. Review the pictures before committing.
The High Distinctions, trophies and Schools are finished paintings and are not drawn here. Never add an honour here that
nobody has been told of: this repository is public."""
import functools,json,os,subprocess,sys,tempfile
from multiprocessing import Pool
import numpy as np
from PIL import Image,ImageFilter
from symbols import SYM,FAM,P
HERE=os.path.dirname(os.path.abspath(__file__));OUT=os.path.normpath(HERE+'/../../public/court')+'/'
METAL={'gold':['#1f0e02','#744210','#cf9430','#f7d67c','#fffbe0'],'silver':['#17181a','#55585c','#a3a6a8','#dcddda','#ffffff'],
'bronze':['#1d0d05','#6a3a1c','#ae6d40','#dda476','#ffe6cc'],
'gilded':['#15120c','#645a42','#b3a684','#ece3c6','#fffef4'],'cord':['#1c0303','#5a0f10','#96201f','#c9443a','#ffb9a4']}
hexs=lambda h:np.array([int(h[i:i+2],16) for i in (1,3,5)],float)
def masks(jobs):
    """jobs: name->(svg inner, w, h, px width). A browser turns each drawing into a height map."""
    with tempfile.TemporaryDirectory() as t:
        json.dump({k:f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{p}" height="{round(p*h/w)}">{s}</svg>' for k,(s,w,h,p) in jobs.items()},open(t+'/jobs.json','w'))
        subprocess.run(['node',HERE+'/rasterise.cjs',t],check=True)
        return {k:Image.open(f'{t}/{k}.png').convert('RGBA') for k in jobs}
def blur(a,r):
    k=max(1,int(np.ceil(r*3)));x=np.exp(-.5*(np.arange(-k,k+1)/max(r,.05))**2);x/=x.sum()
    for ax in (0,1):
        n=a.shape[ax]+2*k;pad=[(0,0),(0,0)];pad[ax]=(k,k);b=np.pad(a,pad,mode='edge');L=n+2*k
        F=np.fft.rfft(b,L,axis=ax);K=np.fft.rfft(x,L);F=F*(K[:,None] if ax==0 else K[None,:])
        b=np.fft.irfft(F,L,axis=ax);a=b[2*k:2*k+a.shape[0]] if ax==0 else b[:,2*k:2*k+a.shape[1]]
    return a
rng=np.random.default_rng(7)
def enamel(im,light,dark):
    a=np.asarray(im).astype(float)/255;al=a[...,3];H,W=al.shape
    y,x=np.mgrid[0:H,0:W];r=np.clip(np.hypot((x/W-.42)/.75,(y/H-.3)/.85),0,1)
    n=blur(rng.normal(size=al.shape),W/90)*W/90*.12
    inner=np.clip((blur(al,W/45)-.5)*2,0,1)
    t=(1-r)*.9+n;rgb=hexs(dark)*(1-t[...,None])+hexs(light)*t[...,None]
    rgb*=(.45+.55*inner)[...,None]
    return Image.fromarray(np.dstack([np.clip(rgb,0,255),al*255]).astype('uint8'),'RGBA')
def shadow(im,r,dy,op=.7):
    a=im.split()[3].filter(ImageFilter.GaussianBlur(r));s=Image.new('RGBA',im.size,(0,0,0,0))
    s.putalpha(a.point(lambda v:int(v*op)));o=Image.new('RGBA',im.size,(0,0,0,0));o.paste(s,(0,dy));return o
def over(*ims):
    o=ims[0].copy()
    for i in ims[1:]:o=Image.alpha_composite(o,i)
    return o
PX=800;K=PX/160
def erode(m,plus):
    p=np.pad(m,1);o=p[1:-1,1:-1]&p[:-2,1:-1]&p[2:,1:-1]&p[1:-1,:-2]&p[1:-1,2:]
    return o if plus else o&p[:-2,:-2]&p[2:,2:]&p[:-2,2:]&p[2:,:-2]
def chamfer(m,n):
    d=np.zeros(m.shape);c=m
    for i in range(n):
        if not c.any():break
        d+=c;c=erode(c,i%2)
    return d
def chisel(im,metal,bev=1.5,round_=0.0):
    """crisp planes: a narrow chamfer along every edge and cut line, flat faces, then a light polish"""
    a=np.asarray(im).astype(float)/255;al=a[...,3];l=a[...,0]*(al>.4);n=round(bev*K);h=np.zeros(al.shape)
    for lv,wt in ((.45,1.),(.9,.55)): h+=chamfer(l>lv,n if lv<.8 else max(2,n//2))*wt
    if round_:h+=blur((l>.45)*1.,round_*K)*round_*K*.9
    h=blur(h,1.1);h+=blur(rng.normal(size=h.shape),2.2)*.33+blur(rng.normal(size=h.shape),14)*5
    gy,gx=np.gradient(h);nz=1/np.sqrt(gx**2+gy**2+1);nx,ny=-gx*nz,-gy*nz
    Lx=np.array([-.55,-.68,.62]);Lx/=np.linalg.norm(Lx);d=np.clip(nx*Lx[0]+ny*Lx[1]+nz*Lx[2],0,1)
    H=Lx+np.array([0,0,1]);H/=np.linalg.norm(H);sp=np.clip(nx*H[0]+ny*H[1]+nz*H[2],0,1)**40
    t=.03+d*.83+.12*sp;Hh=al.shape[0];y=np.linspace(0,1,Hh)[:,None];x=np.linspace(0,1,al.shape[1])[None]
    t=t+.07*np.sin((x*.7+y*1.3)*7.5+.6);t*=np.where(l<.45,.28,1);t=np.clip(t*(.86+.14*np.clip(l,0,1)),0,1)
    ramp=np.array([hexs(c) for c in METAL[metal]]);q=t*4;i=np.clip(q.astype(int),0,3);f=(q-i)[...,None]
    return Image.fromarray(np.dstack([ramp[i]*(1-f)+ramp[i+1]*f,al*255]).clip(0,255).astype('uint8'),'RGBA')
sc=lambda k,x='fill="#fff"':f'<g transform="translate(80 83) scale({k}) translate(-80 -83)"><path d="{P}" {x}/></g>'
MK=lambda a,b,i:f'<mask id="{i}"><rect width="160" height="180" y="-9" fill="#fff"/>{sc(b,"fill=\'#000\'")}</mask><g mask="url(#{i})">{sc(a)}</g>'
mir=lambda s:s+f'<g transform="translate(160 0) scale(-1 1)">{s}</g>'
rope=lambda k,w,d:sc(k,f'fill="none" stroke="#000" stroke-width="{w}" stroke-dasharray="{d}"')
lf=lambda x,y,t,k:f'<g transform="translate({x} {y}) rotate({t}) scale({k})"><path d="M0 0C-7-6-7-15 0-27 7-15 7-6 0 0Z" fill="#fff"/><path d="M0-2V-21" stroke="#000" stroke-width="1.3"/></g>'
laurel=mir('<path d="M70 156C36 150 12 126 9 84L11.5 84C15 124 39 147 71 153Z" fill="#d0d0d0"/>'+''.join(lf(x,y,a,.8)+lf(x,y,b,.8) for x,y,a,b in [(10,86,-20,28),(11.5,99,-28,20),(16,112,-38,10),(23,124,-48,0),(33,135,-58,-10),(46,145,-70,-22),(60,151,-82,-34)]))
crown='<path d="M52 27 45 4 58 15 65 1 72 14 80-6 88 14 95 1 102 15 115 4 108 27Q80 20 52 27Z" fill="#fff"/><path d="M53 22.5Q80 15.5 107 22.5" fill="none" stroke="#000" stroke-width="1.3"/>'+''.join(f'<path d="M{x} {y-4}l3 4-3 4-3-4Z" fill="#fff"/>' for x,y in [(45,3),(65,0),(80,-5),(95,0),(115,3)])+'<path d="M80 14l3.4 3.4-3.4 3.4-3.4-3.4Z" fill="#000"/>'
crest='<path d="M80 2C86 9 84 13 82 17H92C88 14 90 8 96 8 103 9 102 19 93 21L88 26Q80 22 72 26L67 21C58 19 57 9 64 8 70 8 72 14 68 17H78C76 13 74 9 80 2Z" fill="#fff"/>'
scroll=mir('<path d="M26 92C12 92 5 103 9 114 12 123 23 123 25 115 26 109 19 106 16 111 17 104 27 102 31 110 36 121 46 135 66 146 44 141 30 131 25 121 20 128 8 126 5 115 1 101 12 88 26 88Z" fill="#fff"/>')
J=lambda s:('<g transform="translate(0 11)">'+s+'</g>',160,170,PX)
FRAMES={'n_f':J(sc(1)),'n_e':J(sc(.86)),'n_r1':J(MK(1,.89,'a')),'n_r2':J(MK(1,.95,'a')+MK(.925,.875,'b')),'n_r3':J(MK(1,.875,'a')+rope(.937,3.2,'1.1 2.6')),
 'n_l':J(laurel),'n_c':J(crown),'n_s':J(scroll),'n_t':J(crest)}
RED=[('#70452a','#24120a'),('#565e67','#1a1e23'),('#28517f','#08142a'),('#9c1a1e','#2f0305')];MET=['bronze','silver','gilded','gold']
key=lambda n:functools.reduce(lambda h,c:((h^ord(c))*0x01000193)&0xffffffff,n,0x811c9dc5)
VAR={'Drush Flush':'swords','Naval Rush':'ship','Perfect Dark Age to Feudal':'hour','Thriving Trade':'wagon','King Slayer Treachery':'betrayal','Last Man Standing':'treaty'}
SM={'elephant':.84,'shrine':.84,'siege':.80,'chest':.82,'hall':.84,'wall':.80,'kinghouse':.82,'fields':.82,'wagonseal':.84,'ship':.84,'threetowers':.82,'tools':.92,'axes':.92,'eye':.84,'map':.80,'swift':.92,'horn':.80,'trap':.86,'threefish':.90,'scales':.88}
sj=lambda k,dy=0,m=1:J(f'<g transform="translate(80 {(80 if k in SM else 78.5)+dy}) scale({SM.get(k,.89)*m}) translate(-50 -50)">{SYM[k]}</g>')
EMB={'crown':'crown','laurel':'laurel','axes':'axes','shield':'shield','swords':'swords','coins':'coins','castle':'castle','tower':'tower','helmet':'helm','wheat':'sheaf','villager':'villager','settlement':'hall','banner':'banner','compass':'compass','hourglass':'hour','hand':'gauntlet','pickaxe':'pick'}
REC=['swords','horse','bow','hive','threefish','sheaf','villager','tools','chest','torches','shields','castle','spears','horn','wall','map','forward','coins','shrine','fields','gauntlet','hour','laurel','swift','hall']
ribbon='<path d="M16 111 34 106V127L16 132 23 121ZM144 111 126 106V127L144 132 137 121Z" fill="#d0d0d0"/><path d="M28 103Q80 121 132 103V122Q80 140 28 122Z" fill="#fff"/><path d="M28 106.500Q80 124.500 132 106.500M28 118.500Q80 136.500 132 118.500" fill="none" stroke="#000" stroke-width="1.300"/>'
def st():
  g=[];return g,lambda l,dy=5,r=5,op=.8:g.extend([shadow(l,r,dy,op),l])
def save(im,path,w,q=84):
  im.resize((w,round(w*im.height/im.width)),Image.LANCZOS).save(OUT+path+'.webp',quality=q,method=5)
def zoom(c):
  k=1.13;w,h=c.size;z=c.resize((round(w*k),round(h*k)),Image.LANCZOS);x=(z.width-w)//2;y=(z.height-h)//2-round(h*.006);return z.crop((x,y,x+w,y+h))
def base(r):
  g,put=st();g+=[shadow(M['n_f'],8,8,.8),enamel(M['n_e'],*RED[r-1])];put(chisel(M[['n_r1','n_r2','n_r3','n_r3'][r-1]],MET[r-1] if r!=3 else 'gold',1.3),4,5,.8);c=over(*g)
  bk,tp=None,None
  if r>2:
    g,put=st();put(chisel(M['n_l' if r==4 else 'n_s'],MET[r-1],1.2));g.append(zoom(c));c=over(*g)
    g,put=st();put(chisel(M['n_c' if r==4 else 'n_t'],'gold',1.3));tp=over(*g)
  return c,tp
def fam(a):
  n,k,ranks,var=a
  for r in ranks:
    c,tp=BASE[r];l=chisel(M[('v_' if var else 's_')+k],MET[r-1],1.25,1.2);l=over(shadow(l,5,6,.95),l)
    if r>2:l=zoom(l)
    g=[c,l]+([tp] if tp else [])
    if var:x=chisel(M['rib'],'cord',1.2);g+=[shadow(x,5,5,.8),x]
    save(over(*g),f'honours/{key(n):08x}-{r}',256)
def com(a):
  e,t=a;im=M[f'c_{e}_{min(t,4)}'];l=chisel(im,MET[[0,1,3,3][t-1]],1.3,1.2);save(over(shadow(l,6,6,.8),l),f'commendations/{e}-{t}',300)
def rec(k):
  a=np.asarray(M['r_'+k]).astype(float)/255;g=np.where(a[...,0]>.45,1,.0)*a[...,3];o=np.zeros(g.shape+(4,));o[...,3]=blur(g,1.2)*255
  im=Image.fromarray(o.clip(0,255).astype('uint8'),'RGBA').resize((120,120),Image.LANCZOS);im.save(OUT+'records/'+k+'.webp',lossless=True,method=6)
def job(a):return a[0](a[1])
if __name__=='__main__':
  for d in ('honours','commendations','records'):os.makedirs(OUT+d,exist_ok=True)
  part=sys.argv[1:];jobs=dict(FRAMES)
  jobs|={'s_'+k:sj(k) for k in set(FAM.values())}|{'v_'+k:sj(k,-9,.86) for k in VAR.values()}|{'rib':J(ribbon)}
  tiers=[(e,t) for e in EMB if e!='crown' for t in (1,2,3)]+[('crown',4)]
  for e,t in tiers:
    d=''.join(f'<path transform="translate({80+(i-(t-1)/2)*15} 150)" d="M0-8L5.500 0 0 8-5.500 0Z" fill="#fff"/>' for i in range(t))
    jobs[f'c_{e}_{t}']=(f'<g transform="translate(80 68) scale(1.22) translate(-50 -50)">{SYM[EMB[e]]}</g><path d="M14 150 {68-t*8} 148.500V151.500ZM146 150 {92+t*8} 148.500V151.500Z" fill="#fff"/>{d}',160,166,640)
  jobs|={'r_'+k:(SYM[k],100,100,480) for k in REC}
  jobs={k:((v[0],)+v[1:] if k[:2]!='r_' else (f'<g transform="translate(50 50) scale(.92) translate(-50 -50)">{v[0]}</g>',)+v[1:]) for k,v in jobs.items()}
  M=masks(jobs)
  BASE={r:base(r) for r in (1,2,3,4)}
  T=[(fam,(n,k,(1,2),0)) for n,k in FAM.items()]+[(fam,(n,k,(3,4),0)) for n,k in FAM.items()]+[(fam,(n,k,(4,),1)) for n,k in VAR.items()]+[(com,x) for x in tiers]+[(rec,k) for k in REC]
  if part:T=[x for x in T if (x[1][1] if x[0] is fam else x[1][0] if x[0] is com else x[1]) in part]
  with Pool(4) as p:p.map(job,T,1)
