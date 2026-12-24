# 手繪風 SVG 小工具：畫布 1000×1000，地面 y=900
import math, random
INK='#3a2413'
class Art:
    def __init__(s, seed=1): s.o=[]; s.d=[]; s.n=0; s.r=random.Random(seed)
    def id(s): s.n+=1; return f'k{s.n}'
    # Catmull-Rom 取樣；點的第三個值=1 表示尖角
    def curve(s, pts, closed=False, step=5):
        P=[(p[0],p[1]) for p in pts]; C=[len(p)>2 and p[2] for p in pts]; n=len(P); out=[]
        for i in range(n if closed else n-1):
            b=P[i]; c=P[(i+1)%n]
            a=b if C[i] or (not closed and i==0) else P[i-1]
            j=(i+1)%n
            d=c if C[j] or (not closed and i==n-2) else P[(i+2)%n]
            k=max(2,int(math.dist(b,c)/step)); 
            for q in range(k):
                t=q/k; t2=t*t; t3=t2*t
                out.append(tuple(.5*(2*b[m]+(c[m]-a[m])*t+(2*a[m]-5*b[m]+4*c[m]-d[m])*t2+(3*b[m]-a[m]-3*c[m]+d[m])*t3) for m in(0,1)))
        if not closed: out.append(P[-1])
        return out
    def poly(s,q,closed=True): return 'M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in q)+('Z' if closed else '')
    def raw(s,t): s.o.append(t)
    # 有筆壓的線
    def line(s, pts, w=12, col=INK, closed=False, taper=True, sampled=False, op=1):
        q=pts if sampled else s.curve(pts,closed); n=len(q)
        if n<3: q=[q[0],((q[0][0]+q[-1][0])/2,(q[0][1]+q[-1][1])/2),q[-1]]; n=3
        ph=[s.r.uniform(0,6.28) for _ in range(3)]; L=[];R=[]
        for i,(x,y) in enumerate(q):
            a=q[i-1] if (i or closed) else q[0]; b=q[(i+1)%n] if (i<n-1 or closed) else q[-1]
            dx,dy=b[0]-a[0],b[1]-a[1]; l=math.hypot(dx,dy) or 1
            u=i/n*6.283; k=1+.16*math.sin(2*u+ph[0])+.09*math.sin(5*u+ph[1])
            if not taper: k=1
            if taper and not closed: t=i/(n-1); k*=min(1,.3+3.2*min(t,1-t))
            h=w*k/2; L.append((x-dy/l*h,y+dx/l*h)); R.append((x+dy/l*h,y-dx/l*h))
        if closed: d=s.poly(L)+s.poly(R[::-1])
        else: d=s.poly(L+R[::-1])
        s.raw(f'<path d="{d}" fill="{col}" stroke="{col}" stroke-width="1.5" stroke-linejoin="round" opacity="{op}"/>')
    def bump(s, pts, size=34, amp=9, closed=True):
        q=s.curve(pts,closed); out=[];acc=0;k=s.r.uniform(.7,1.3)*size;am=amp
        n=len(q)
        for i,(x,y) in enumerate(q):
            b=q[(i+1)%n]; a=q[i-1]; dx,dy=b[0]-a[0],b[1]-a[1]; l=math.hypot(dx,dy) or 1
            h=am*abs(math.sin(math.pi*min(1,acc/k)))**.7
            out.append((x+dy/l*h,y-dx/l*h)); acc+=math.dist((x,y),b)
            if acc>=k: acc=0;k=s.r.uniform(.6,1.4)*size;am=amp*s.r.uniform(.6,1.4)
        return out          # 順時針點序時往外凸
    def fur(s, pts, size=70, amp=20):   # 尖毛束
        q=s.curve(pts,True); out=[];acc=0;k=size;n=len(q)
        for i,(x,y) in enumerate(q):
            b=q[(i+1)%n]; a=q[i-1]; dx,dy=b[0]-a[0],b[1]-a[1]; l=math.hypot(dx,dy) or 1
            u=min(1,acc/k); h=amp*((u/.72)**1.5 if u<.72 else (1-u)/.28)
            out.append((x+dy/l*h,y-dx/l*h)); acc+=math.dist((x,y),b)
            if acc>=k: acc=0;k=s.r.uniform(.6,1.4)*size
        return out
    def shape(s, pts, fill, w=13, col=INK, shade='#7a3a10', so=.2, sd=(-34,-26), hi=.35, inner=None, sampled=False, tex=.3, op=1):
        q=pts if sampled else s.curve(pts,True); d=s.poly(q); c=s.id()
        xs=[p[0] for p in q]; ys=[p[1] for p in q]; x0,y0,W,H=min(xs)-5,min(ys)-5,max(xs)-min(xs)+10,max(ys)-min(ys)+10
        s.d.append(f'<clipPath id="{c}"><path d="{d}"/></clipPath>')
        s.raw(f'<g opacity="{op}"><path d="{d}" fill="{fill}"/><g clip-path="url(#{c})">')
        big=f'M{x0-200} {y0-200}h{W+400}v{H+400}h{-W-400}Z'
        if so: s.raw(f'<path d="{big}{d}" fill-rule="evenodd" transform="translate({sd[0]} {sd[1]})" fill="{shade}" opacity="{so}"/>')
        if hi: s.raw(f'<path d="{big}{d}" fill-rule="evenodd" transform="translate({-sd[0]*.45} {-sd[1]*.45})" fill="#fff" opacity="{hi}"/>')
        if inner: inner()
        if tex: s.raw(f'<rect x="{x0:.0f}" y="{y0:.0f}" width="{W:.0f}" height="{H:.0f}" filter="url(#tex)" opacity="{tex}"/>')
        s.raw('</g>')
        if w: s.line(q,w,col,True,sampled=True)
        s.raw('</g>')
    def flat(s, pts, fill, op=1, closed=True): s.raw(f'<path d="{s.poly(s.curve(pts,closed))}" fill="{fill}" opacity="{op}"/>')
    def ell(s,x,y,rx,ry,fill,w=0,rot=0,op=1,**k):
        p=[]
        for i in range(12):
            a=i*math.pi/6; u,v=rx*math.cos(a),ry*math.sin(a); r=math.radians(rot)
            p.append((x+u*math.cos(r)-v*math.sin(r),y+u*math.sin(r)+v*math.cos(r)))
        if w: s.shape(p,fill,w,op=op,**k)
        else: s.flat(p,fill,op)
    def crumbs(s, box, n, cols=('#b9641c','#ffe29a'), avoid=(), size=11):
        x0,y0,x1,y1=box; t=0; done=[]
        while len(done)<n and t<4000:
            t+=1; x,y=s.r.uniform(x0,x1),s.r.uniform(y0,y1)
            if any(abs(x-a)<b and abs(y-c)<d for a,c,b,d in avoid) or any(math.dist((x,y),p)<size*3 for p in done): continue
            done.append((x,y)); z=size*s.r.uniform(.7,1.3); a=s.r.uniform(-.5,.5)
            if s.r.random()<.6: s.line([(x-z,y+z*.5*a),(x,y-z*.8),(x+z,y-z*a*.5)],5.5,cols[0],op=.75)
            else: s.ell(x,y,z*.75,z*.55,cols[1],rot=s.r.uniform(0,90),op=.95)
    def eye(s,x,y,rx,ry,iris=None,lid=0,col='#2c190c'):
        # lid>0：內側壓低的兇眼；左右由正負決定
        c=s.id(); s.d.append(f'<clipPath id="{c}"><path d="M{x-rx*2} {y-ry*.35-lid} L{x+rx*2} {y-ry*.35+lid} V{y+ry*2} H{x-rx*2}Z"/></clipPath>' if lid else f'<clipPath id="{c}"><rect x="0" y="0" width="1000" height="1000"/></clipPath>')
        s.raw(f'<g clip-path="url(#{c})">')
        if iris: s.ell(x,y,rx,ry,iris); s.line([(x+rx*math.cos(a/8*6.283),y+ry*math.sin(a/8*6.283)) for a in range(8)],7,closed=True); s.ell(x-rx*.12,y+ry*.08,rx*.42,ry*.62,col)
        else: s.ell(x,y,rx,ry,col)
        s.ell(x-rx*.3,y-ry*(.05 if lid else .38),rx*.28,ry*.24,'#fff')
        s.ell(x+rx*.32,y+ry*.42,rx*.14,ry*.12,'#fff',op=.8)
        s.raw('</g>')
        if lid: s.line([(x-rx*1.12,y-ry*.35-lid*.56),(x,y-ry*.42),(x+rx*1.12,y-ry*.35+lid*.56)],10)
    def blush(s,x,y,col='#f0806a',n=3,h=20):
        for i in range(n): s.line([(x+i*17+4,y),(x+i*17,y+h/2),(x+i*17-3,y+h)],8,col,op=.7)
    def wave(s,x,y,h,amp,w,col,turns=1.2,op=1):
        s.line([(x+amp*math.sin(t/14*turns*6.283),y-h*t/14) for t in range(15)],w,col,op=op)
    def glow(s,x,y,r,col,op=.7):
        i=s.id(); s.d.append(f'<radialGradient id="{i}"><stop offset="0" stop-color="{col}" stop-opacity="{op}"/><stop offset="1" stop-color="{col}" stop-opacity="0"/></radialGradient>')
        s.raw(f'<circle cx="{x}" cy="{y}" r="{r}" fill="url(#{i})"/>')
    def svg(s,size):
        return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 1000 1000"><defs>
<filter id="tex" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.045 0.007" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 .97  0 0 0 0 .88  1.9 0 0 0 -.78"/></filter>
{"".join(s.d)}</defs>{"".join(s.o)}</svg>'''
