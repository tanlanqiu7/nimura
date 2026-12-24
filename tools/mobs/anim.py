# 動作設定：每個動作給 u=0～1，回傳各部位 (旋轉, dx, dy, sx, sy)
import math,parts
from parts import B
S=lambda u,p=0: math.sin((u+p)*2*math.pi)
QUAD=('ebi','tonkatsu','fox','camel'); BI=('mandela','dog','rat','thief')
NAMES=['yuan','mantou','ebi','mandela','tonkatsu','snail','fox','dog','rat','thief','camel']
def ease(a,b,t): t=max(0,min(1,t)); t=t*t*(3-2*t); return a+(b-a)*t
def keys(u,ks):
    for (a,x),(b,y) in zip(ks,ks[1:]):
        if u<=b: return ease(x,y,(u-a)/(b-a))
    return ks[-1][1]
def base(m,u,k=1):      # 呼吸與次要擺動
    s=S(u); p=dict(t=u,tail=(7*s*k,),whisk=(4*S(u,-.1)*k,),flower=(4*S(u,-.15)*k,),leaf=(2.5*s*k,),head=(1.2*S(u,-.1)*k,0,5*s*k),
      fire=(0,0,14*S(u,.2),1,1+.12*S(u*2)),halo=(0,0,9*S(u,-.2)),stalkL=(4*S(u)*k,),stalkR=(4*S(u,-.18)*k,),shell=(1*s*k,),
      tail1=(5*s*k,),tail2=(6*S(u,-.12)*k,),tail3=(7*S(u,-.24)*k,),bag=(1.5*S(u,-.15)*k,),armL=(6*s*k,),armR=(-6*s*k,),arm=(2*s*k,))
    if m=='thief': p['armR']=p['bag']
    p['body']=[0,0,0,1-.012*s*k,1+.02*s*k]; return p
def idle(m,u):
    p=base(m,u); p['blink']=1-.95*max(0,1-abs(u-.8)/.07); return p
def move(m,u):
    p=base(m,u,1.2); b=p['body']; s=S(u)
    if m in QUAD:
        for i,q in enumerate((0,.5,.5,0)): p[f'leg{i}']=(24*S(u,q),0,-14*max(0,math.cos((u+q)*2*math.pi)))
        b[2]=-10*abs(s); b[0]=1.2*s
    elif m in BI:
        for i,q in enumerate((0,.5)): p[f'leg{i}']=(28*S(u,q),0,-16*max(0,math.cos((u+q)*2*math.pi)))
        b[2]=-14*abs(s); b[0]=3.5*s
        if m!='thief': p['armL']=(20*s,);p['armR']=(20*s,)
        else: p['arm']=(18*s,)
    elif m=='yuan':          # 往左滾一圈，蝦尾轉到底下時把身體頂起來
        r=-360*u; c=max(0,-math.cos(math.radians(r))); p['spin']=(r,0,-150*c**3)
    elif m=='mantou':
        h=max(0,S(u)); b[2]=-70*h; b[3]=1+.10*max(0,-s)-.05*h; b[4]=1-.12*max(0,-s)+.07*h
    elif m=='snail':
        b[3]=1+.05*s; b[4]=1-.03*s; p['shell']=(2.5*S(u,-.2),14*S(u,-.2)); p['stalkL']=(8*S(u,-.1),);p['stalkR']=(8*S(u,-.2),)
    return p
def attack(m,u):
    p=base(m,u*1.0,.4)
    if m=='camel': return idle(m,u)      # 商人不戰鬥
    b=p['body']; w=[(0,0),(.34,1),(.5,-1),(.66,-.9),(1,0)]; k=keys(u,w); back=max(0,k); hit=max(0,-k)
    b[1]=45*back-140*hit; b[0]=6*back-7*hit; b[3]=1+.03*back+.05*hit; b[4]=1-.06*back
    p['head']=(5*back-9*hit,0,0); p['tail']=(10*back-18*hit,); p['whisk']=(14*back-16*hit,)
    if m in('dog','rat'): p['arm']=((38 if m=='dog' else 18)*back-(42 if m=='dog' else 30)*hit,); b[1]*=.55
    if m=='rat': b[1]*=.8
    if m=='fox':
        for i,q in enumerate((-10,4,14)): p[f'tail{i+1}']=(q*back*-1.2+q*hit*.4,)
        p['fire']=(0,20*back-150*hit,60*hit,1+.5*back+1.1*hit,1+.5*back+1.1*hit); b[1]*=.6
    if m=='yuan': b[2]=-130*max(0,math.sin(min(1,u/.5)*math.pi)); b[4]=1-.16*max(0,1-abs(u-.55)/.1); b[3]=1+.12*max(0,1-abs(u-.55)/.1)
    if m=='mantou':
        b[2]=-230*max(0,math.sin(max(0,min(1,(u-.18)/.36))*math.pi)); q=max(0,1-abs(u-.58)/.12); b[4]=1-.12*back-.28*q; b[3]=1+.05*back+.2*q; b[0]=0
    if m=='snail': b[1]*=.55;p['stalkL']=(14*back-20*hit,);p['stalkR']=(14*back-20*hit,); b[3]=1-.06*back+.10*hit
    if m=='mandela':
        b[0]=3*hit*S(u*9); b[1]=10*S(u*11)*hit; b[4]=1-.09*back+.05*hit; p['mouth']=(0,0,6*hit,1+1.3*hit,1+1.6*hit); p['armL']=(50*hit,);p['armR']=(-50*hit,)
        p['flower']=(12*S(u*4)*hit,); p['scream']=hit
    if m=='thief': p['bag']=(22*back-34*hit,0,-30*hit); p['armR']=p['bag']
    if m in QUAD: p['leg0']=(22*hit-8*back,);p['leg1']=(14*hit,);p['leg2']=(-16*hit,);p['leg3']=(-22*hit,)
    return p
def hit(m,u):
    if m=='camel': return idle(m,u)
    p=base(m,u,.3); k=keys(u,[(0,.6),(.18,1),(1,0)]); b=p['body']
    b[1]=60*k;b[0]=9*k;b[3]=1+.05*k;b[4]=1-.08*k; p['head']=(7*k,); p['tail']=(-14*k,);p['whisk']=(18*k,);p['flower']=(16*k,);p['stalkL']=p['stalkR']=(16*k,)
    p['blink']=.1 if k>.25 else 1; p['white']=.5 if u<.2 else 0; return p
def death(m,u):
    if m=='camel': return idle(m,u)
    p=base(m,0,0); b=p['body']; f=keys(u,[(0,0),(.12,0),(.55,1),(.68,.93),(.78,1),(1,1)]); p['dead']=u>.1
    p['white']=.6 if u<.1 else 0
    if m=='yuan': p['spin']=(150*f,70*f,-130*f)
    elif m=='mantou': b[3]=1+.18*f; b[4]=1-.55*f; p['steam']=1-f
    elif m=='snail': b[4]=1-.3*f;b[3]=1+.04*f; p['stalkL']=(-48*f,);p['stalkR']=(-38*f,);p['shell']=(8*f,)
    else:
        r,py={'ebi':(180,585),'tonkatsu':(180,535),'fox':(180,500)}.get(m,(86,0)); p['flip']=(r*f,{'dog':22,'thief':-15,'rat':78,'mandela':95}.get(m,110),-120*math.sin(min(1,u/.55)*math.pi),py)
        for i in range(4): p[f'leg{i}']=((-10,8,-8,10)[i]*f,)
    p['alpha']=1-keys(u,[(0,0),(.82,0),(1,1)]) if u<=1 else 0
    return p
ACT=dict(idle=(idle,16,2,'待機'),move=(move,12,3,'移動'),attack=(attack,14,2,'攻擊'),hit=(hit,7,2,'受擊'),death=(death,20,1,'倒下'))
def frag(m,act,u,pre=None):       # 一隻怪一格的 SVG 內容（1000 單位，腳底 y=900）
    p=ACT[act][0](m,u); pre=pre or m; B.pose=p; B.pre=pre; a=getattr(parts,m)(); r,dx,dy,sx,sy=p['body']; t=f'translate({500+dx:.2f} {900+dy:.2f}) rotate({r:.2f}) scale({sx:.3f} {sy:.3f}) translate(-500 -900)'
    if 'spin' in p: q=p['spin']; t+=f' translate(500 {(q+(0,0))[2]+585:.2f}) translate({(q+(0,0))[1]:.2f} 0) rotate({q[0]:.2f}) translate(-500 -585)'
    if 'flip' in p:
        r,gy,up,py=p['flip']
        t=(f'translate(500 {py+up:.2f}) rotate({r:.2f}) translate(-500 {-py})' if py else f'translate({500+60*r/86:.2f} {560+up+gy*r/86:.2f}) rotate({r:.2f}) translate(-500 -560)')
    x=''.join(a.o)
    if p.get('scream'):
        k=p['scream']; x+=''.join(f'<path d="M{486-R*.8:.0f} {650-R*.55:.0f}Q{486-R*1.15:.0f} 650 {486-R*.8:.0f} {650+R*.55:.0f}" fill="none" stroke="#a8281c" stroke-width="15" stroke-linecap="round" opacity="{k:.2f}"/>' for R in(330,410,490))
    w=p.get('white',0); fl=f' filter="url(#{pre}w)"' if w else ''
    d=''.join(a.d)+(f'<filter id="{pre}w"><feColorMatrix values="{1-w} 0 0 0 {w} 0 {1-w} 0 0 {w} 0 0 {1-w} 0 {w} 0 0 0 1 0"/></filter>' if w else '')
    return f'<defs>{d}</defs><g transform="{t}" opacity="{p.get("alpha",1):.2f}"{fl}>{x}</g>'
