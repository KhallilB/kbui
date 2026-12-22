uniform float uMv,uN,uRows,uPg,uFz,uSh,uBp,uWork;uniform vec2 uG,uD;uniform vec3 uY[3];uniform vec3 uYc[3];uniform vec3 uSel,uYa;uniform vec4 uSw,uPan,uBt;uniform sampler2D uPat;
const vec3 IND=vec3(.0195,.032,.155),PNK=vec3(.80,.115,.245),CRM=vec3(.80,.725,.585);
vec2 rt(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
float rr(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec3 L0(){return normalize(vec3(-.56,.66,.70));}
/* felted wool: fibres lie every way, a few catch the light */
float fib(vec2 p){float w=n2(p*2.3)*3.;return .34*n2(rt(p,.5+w*.2)*vec2(11.,95.))+.33*n2(rt(p,1.9+w*.2)*vec2(12.,88.)+7.)+.33*n2(rt(p,2.7-w*.2)*vec2(10.,105.)+19.)+.35*fb2(p*7.);}
vec3 fibN(vec2 p,float k){float e=.006,a=fib(p);return normalize(vec3((a-fib(p+vec2(e,0.)))*k,(a-fib(p+vec2(0.,e)))*k,1.));}
vec3 wool(vec3 al,vec3 n,vec2 p,float sh,float ao,float tx){
 float nl=dot(n,L0()),f=fib(p*1.7+3.);vec3 c=al*(.86+.30*tx*(f-.45));c+=tx*.10*(al+.03)*smoothstep(.72,1.05,f);
 vec3 d=vec3(2.75,2.55,2.25)*sat((nl+.18)/1.18)*sh+vec3(.40,.44,.56)*ao*(.75+.25*n.y);float rim=pow(1.-sat(n.z),2.);return c*d+al*rim*.55*(sh*.7+.3);}
/* running stitch round a rounded rectangle, clockwise from the top left */
float perim(vec2 p,vec2 b,float r,out float tot){float sx=b.x-r,sy=b.y-r,a=r*PI*.5;tot=4.*(sx+sy)+4.*a;vec2 d=p-clamp(p,-vec2(sx,sy),vec2(sx,sy));
 if(p.x>sx&&p.y>sy)return 2.*sx+r*atan(d.x,d.y);if(p.x>sx&&p.y<-sy)return 2.*sx+a+2.*sy+r*atan(-d.y,d.x);
 if(p.x<-sx&&p.y<-sy)return 4.*sx+2.*a+2.*sy+r*atan(-d.x,-d.y);if(p.x<-sx&&p.y>sy)return 4.*sx+3.*a+4.*sy+r*atan(d.y,-d.x);
 if(p.y>=sy)return p.x+sx;if(p.x>=sx)return 2.*sx+a+sy-p.y;if(p.y<=-sy)return 2.*sx+2.*a+2.*sy+sx-p.x;return 4.*sx+3.*a+2.*sy+p.y+sy;}
vec2 along(float s,vec2 b,float r,out vec2 tg){float sx=b.x-r,sy=b.y-r,a=r*PI*.5;
 if(s<2.*sx){tg=vec2(1,0);return vec2(s-sx,b.y);}s-=2.*sx;if(s<a){float k=s/r;tg=vec2(cos(k),-sin(k));return vec2(sx,sy)+r*vec2(sin(k),cos(k));}s-=a;
 if(s<2.*sy){tg=vec2(0,-1);return vec2(b.x,sy-s);}s-=2.*sy;if(s<a){float k=s/r;tg=vec2(-sin(k),-cos(k));return vec2(sx,-sy)+r*vec2(cos(k),-sin(k));}s-=a;
 if(s<2.*sx){tg=vec2(-1,0);return vec2(sx-s,-b.y);}s-=2.*sx;if(s<a){float k=s/r;tg=vec2(-cos(k),sin(k));return vec2(-sx,-sy)+r*vec2(-sin(k),-cos(k));}s-=a;
 if(s<2.*sy){tg=vec2(0,1);return vec2(-b.x,-sy+s);}s-=2.*sy;float k=s/r;tg=vec2(sin(k),cos(k));return vec2(-sx,sy)+r*vec2(-cos(k),sin(k));}
void sew(inout vec3 col,vec2 p,vec2 b,float r,float pg,float sz,vec3 th,float sh){
 float ac=rr(p,b,r);if(abs(ac)>.16)return;float tot,s=perim(p,b,r,tot),n=floor(tot/(.30*sz)+.5),cs=tot/n,i=floor(s/cs);float f=(fract(s/cs)-.5)*cs,hl=cs*.30,rad=.036*sz;
 float head=pg*n;float gr=sat(head-i);if(gr<=0.)return;float f1=-hl+2.*hl*gr;float fc=clamp(f,-hl,f1);float wob=.010*sz*(h1(i+2.)-.5);vec2 d=vec2(f-fc,ac-wob);float D=length(d);
 vec2 tn=normalize(vec2(rr(p+vec2(.003,0.),b,r)-rr(p-vec2(.003,0.),b,r),rr(p+vec2(0.,.003),b,r)-rr(p-vec2(0.,.003),b,r)));vec2 tl=vec2(tn.y,-tn.x);
 /* the cloth puckers where the thread bites */
 float pk=exp(-pow(length(vec2(max(abs(f)-hl*.9,0.),ac))/(.055*sz),2.));col*=1.-.34*pk*gr;float e2=exp(-pow(length(vec2(abs(f)-hl-.012,ac))/(.020*sz),2.));col*=1.-.6*e2*gr;
 vec2 ls=p+L0().xy*.035*sz;float a2=rr(ls,b,r);float t2,s2=perim(ls,b,r,t2);float ff=(fract(s2/cs)-.5)*cs;float Ds=length(vec2(ff-clamp(ff,-hl,f1),a2-wob));col*=1.-.45*smoothstep(rad*1.5,rad*.5,Ds)*gr;
 float m=smoothstep(.6/uV.z,-.6/uV.z,D-rad);if(m>0.){float q=clamp(d.y/rad,-1.,1.),u=f/(hl);float z=sqrt(max(0.,1.-q*q));float ply=sin(f/sz*62.+q*1.9);vec3 N=normalize(vec3(tn*(q+.22*cos(f/sz*62.+q*1.9))+tl*(u*.45+d.x/rad),z+.25));
  vec3 c=th*(.72+.28*smoothstep(-1.,.1,ply))*(.92+.16*n2(vec2(f*160.,q*7.)));float nl=sat((dot(N,L0())+.12)/1.12);c=c*(vec3(2.9,2.7,2.45)*nl*sh+vec3(.42,.45,.55))+.10*pow(sat(dot(reflect(vec3(0,0,-1),N),L0())),14.)*sh;col=mix(col,c,m);}}
/* ---- knitting: every stitch is two legs of yarn leaning out from the same root ---- */
float leg(vec2 q,out float t,out float s){vec2 A=vec2(.045,-.20),B=vec2(.425,.82),d=B-A;t=sat(dot(q-A,d)/dot(d,d));vec2 c=A+d*t;c.x+=.055*sin(PI*t);vec2 e=q-c;float w=.236*(.82+.22*sin(PI*sat(t*1.05)));vec2 nn=normalize(vec2(d.y,-d.x));s=dot(e,nn)/w;float l=length(e)/w;return l>=1.?-1.:sqrt(1.-l*l)*.30+.12*sin(PI*t)-.03*t;}
struct Kn{float z,t,s,sd;vec2 id;float pl;};
vec2 cell(vec2 q,out float w,out float h){w=2.*uSw.z/uN;h=2.*uSw.w/uRows;return vec2(q.x/w,q.y/h);}
/* rounds are worked from the right, so a stitch exists once the count has passed it */
float turn(vec2 id){return id.y+uRows*.5+(uN*.5-id.x)/uN;}
bool made(vec2 id){return uPg>=turn(id);}
int yarnAt(vec2 id){ivec2 n=textureSize(uPat,0);ivec2 u=ivec2(id)+n/2;u.x=int(mod(float(u.x),float(n.x)));return u.y<0||u.y>=n.y?0:int(texelFetch(uPat,u,0).r*255.+.5);}
Kn knit(vec2 q){float w,h;vec2 g=cell(q,w,h);float c=floor(g.x);float x=g.x-c-.5;Kn k;k.z=-.10;k.t=0.;k.s=0.;k.id=vec2(c,floor(g.y));k.sd=sign(x);k.pl=0.;
 vec2 hb=vec2(uN*.5,uSw.w/h);float r0=floor(g.y);bool edge=abs(r0+.5)>hb.y-3.;if(edge)k.pl=1.;
 if(edge){ /* moss border: bumps, offset every row */
  for(int j=-1;j<=1;j++){float r=r0+float(j),o=mod(r,2.)*.5,cc=floor(g.x+o);vec2 e=vec2(g.x+o-cc-.5,(g.y-r-.5)*.8);if(!made(vec2(c,r))||abs(r+.5)>hb.y)continue;e.y+=.05*(e.x*e.x*4.-.5);float l=length(e/vec2(.55,.45));float z=l<1.?sqrt(1.-l*l)*.27+.03:-1.;if(z>k.z){k.z=z;k.t=e.x+.5;k.s=e.y/.45;k.id=vec2(c,r);k.pl=1.;}}return k;}
 for(int j=-1;j<=1;j++){float r=r0+float(j),t,s;if(!made(vec2(c,r)))continue;float z=leg(vec2(abs(x),(g.y-r)*.80),t,s);if(z>k.z){k.z=z;k.t=t;k.s=s;k.id=vec2(c,r);}}return k;}
float kz(vec2 q){return knit(q).z;}
vec2 pull(vec2 q){vec2 e=q-uG;return q-uD*exp(-dot(e,e)/1.15);}
float big(vec2 q){vec2 e=q-uG;float g=exp(-dot(e,e)/1.15);return .42*dot(uD,e)*g+.11*length(uD)*g+.05*fb2(q*.55+4.);}
/* a length of yarn seen from above: d across, s along, both in radii */
vec3 strand(float d,float s,vec2 tn,vec3 th,float sh){float z=sqrt(max(0.,1.-d*d)),ply=sin(s*1.35+d*1.9);vec3 N=normalize(vec3(tn*(d+.24*cos(s*1.35+d*1.9)),z+.25));
 float nl=sat((dot(N,L0())+.14)/1.14);vec3 c=th*(.70+.30*smoothstep(-1.,.1,ply))*(.90+.2*n2(vec2(s*3.,d*6.)));return c*(vec3(2.85,2.62,2.3)*nl*sh+vec3(.42,.46,.56));}
/* pointed wooden needle; o runs back from the tip */
float needle(vec2 o,vec2 dir,float rad,out float v){float u=dot(o,dir);v=dot(o,vec2(-dir.y,dir.x));float w=rad*smoothstep(-.02,1.,sqrt(sat(u/(rad*7.))))+.004;float d=max(abs(v)-w,-u);v/=w;return d;}
vec3 wood(vec2 o,vec2 dir,float v){float u=dot(o,dir);float g=fb2(vec2(u*1.6,v*5.+u*.3));float g2=n2(vec2(u*5.,v*34.));vec3 c=mix(vec3(.40,.19,.07),vec3(.70,.41,.19),g*.75+g2*.25);
 vec3 n=vec3(vec2(-dir.y,dir.x)*v,sqrt(max(0.,1.-v*v)));float nl=sat((dot(n,L0())+.1)/1.1);return c*(vec3(2.7,2.5,2.2)*nl+vec3(.36,.40,.48))+.30*pow(sat(dot(n,normalize(L0()+vec3(0,0,1)))),46.);}
vec3 dye(int ci){return ci==0?uYa:ci==1?IND*1.15:ci==2?PNK:vec3(.74,.36,.055);}
void main(){
 vec2 p=(gl_FragCoord.xy+uJ-.5*uR)/uV.z;float j=ign(gl_FragCoord.xy+5.588238*mod(uFr,64.));vec3 L=L0();float a=j*2.*PI,rj=sqrt(fract(j*7.13+uFr*.618));vec2 so=(L.xy+.20*rj*vec2(cos(a),sin(a)))/L.z;
 float px=.7/uV.z;vec2 sq=p-uSw.xy,pq=p-uPan.xy;vec3 col;vec2 hb=uSw.zw;
 float w=2.*hb.x/uN,h=2.*hb.y/uRows,row=floor(min(uPg,uRows-1.)),along=fract(min(uPg,uRows-.0001)),tipX=hb.x-along*2.*hb.x;
 if(uPg>=uRows){row=uRows-1.;tipX=-hb.x;}
 float lowY=-hb.y+row*h,edge=lowY+(sq.x>tipX?h:0.);
 /* ground cloth, shaded by the band above it */
 float dP=rr(pq,uPan.zw,.34);float dS=max(sq.y-edge,-hb.y-sq.y);
 {vec2 sp=sq+so*.11;float dH=max(sp.y-(lowY+(sp.x>tipX?h:0.)),-hb.y-sp.y);float sh=mix(.30,1.,smoothstep(-.05,.05,dH));sh=min(sh,mix(.32,1.,smoothstep(-.05,.06,rr(pq+so*.12,uPan.zw,.34))));
  float ao=1.-.42*exp(-max(min(dS,dP),0.)*9.);vec3 n=fibN(p,.75);n.xy+=.10*(vec2(fb2(p*.5),fb2(p*.5+7.))-.5);n=normalize(n);vec3 al=IND;
  /* tailor's chalk where the coloured stitches will go */
  vec2 g=vec2(sq.x/w,sq.y/h);vec2 id=floor(g);int gi=yarnAt(id);float x=abs(g.x-id.x-.5),t,s;
  if(abs(sq.y)<hb.y&&sq.y>edge+h*.1&&gi>0){float z=leg(vec2(x,(g.y-id.y)*.80-.06),t,s);vec3 ch=gi==1?vec3(.17,.27,.80):gi==2?vec3(.95,.30,.42):vec3(.92,.58,.17);
   float rub=smoothstep(.16,.62,fib(p*2.1+5.)+.18*n2(p*3.));al=mix(al,ch,.80*rub*smoothstep(-.02,.16,z)*smoothstep(1.,.75,abs(s)));}
  col=wool(al,n,p,sh,ao,1.);
  float v=dot(p/uR.xy*uV.z,p/uR.xy*uV.z);col*=1.12-.85*v;}
 /* the knitting */
 if(dS<.16&&abs(sq.y)<hb.y+.08){
  vec2 q=pull(sq);Kn k=knit(q);vec2 at=floor(vec2(q.x/w,q.y/h));bool in0=made(at)&&abs(at.y+.5)<uRows*.5;
  float m=in0||k.z>.02?1.:0.;if(abs(q.y)>hb.y-h*.5)m*=smoothstep(-.05,.02,k.z);
  if(m>0.){
   float e=.035*w;float z0=k.z*w,zx=kz(q+vec2(e,0.))*w,zy=kz(q+vec2(0.,e))*w;float dm=.10*w;vec2 gz=vec2(clamp(zx-z0,-dm,dm),clamp(zy-z0,-dm,dm))/e;
   float B0=big(sq),Bx=big(sq+vec2(.02,0.)),By=big(sq+vec2(0.,.02));vec2 gb=vec2(Bx-B0,By-B0)/.02;
   /* yarn: three plies twisted together, then loose fibre */
   float tw=k.pl>.5?k.t*9.+k.s*2.4:k.t*11.-k.sd*0.+k.s*2.3;float ply=sin(tw*1.55);float hair=n2(vec2(tw*2.6+k.id.x*3.1+k.id.y*7.7,k.s*9.+k.t*3.))*.6+n2(vec2(tw*6.+k.id.x,k.s*22.))*.4;
   vec3 N=normalize(vec3(-gz*1.05-gb,1.));vec2 ax=normalize(vec2(k.sd*.42,1.));if(k.pl>.5)ax=vec2(1.,0.);N=normalize(N+vec3(ax*cos(tw*1.55)*.26+vec2(ax.y,-ax.x)*(hair-.5)*(.35+.3*uFz),0.));
   int ci=yarnAt(k.id);float wk=uPg-turn(k.id);vec3 ya=uYa*(1.+.10*(h2(k.id)-.5));vec3 al=ci==0?ya:dye(ci)*(1.+.16*(h2(k.id+5.)-.5));
   if(k.pl>.2)al=ya*.97;
   float sh=1.;vec2 st=L.xy/L.z;for(int i=1;i<=5;i++){float f=(float(i)-.5+j)*.115*w;float hh=kz(q+st*f)*w;sh=min(sh,1.-sat((hh-z0-f)/(w*.07)));}sh=mix(.18,1.,sh);
   float ao=smoothstep(-.10,.30,k.z);ao=mix(.10,1.,ao)*(1.-.42*smoothstep(.45,1.,abs(k.s)));al*=.78+.22*smoothstep(-1.,.2,ply)+.16*(hair-.5);
   /* the stitch being worked stands proud and bright */
   float hot=exp(-wk*wk*160.)*uMv;
   float nl=sat((dot(N,L)+.16)/1.16);vec3 c=al*(vec3(2.85,2.62,2.28)*nl*sh+vec3(.44,.48,.60)*ao)*mix(.55,1.,ao);c+=al*hot*.55;
   vec3 hv=normalize(L+vec3(0,0,1));c+=uSh*.22*pow(sat(dot(N,hv)),22.)*sh;
   /* halo of loose fibre */
   float fz=smoothstep(.60,.98,n2(rt(q,.8)*vec2(9.,130.))*.5+n2(rt(q,2.2)*vec2(130.,10.)+3.)*.5+.16*fb2(q*6.));c=mix(c,(ya*.22+al*.92)*(vec3(2.3,2.15,1.9)*.8+.4),fz*uFz*.42);
   c*=mix(1.,.55,smoothstep(.16,0.,edge-sq.y)*uWork);
   col=mix(col,c,m);
  }}
 /* two needles: made stitches ride on the right one, the rest wait on the left */
 if(uWork>.001){float rad=w*.40;float lift=(1.-uWork)*3.;vec2 dR=normalize(vec2(1.,-.012)),dL=normalize(vec2(-1.,-.012));
  vec2 tR=vec2(tipX-w*3.2,lowY+h*1.18+w*.55+lift),tL=vec2(tipX+w*2.6,lowY+h*.22+w*.42+lift);float v;
  for(int pass=0;pass<2;pass++){bool right=pass==1;vec2 tip=right?tR:tL,dir=right?dR:dL;float bow=right?sq.x-tipX:tipX-sq.x;vec2 o=sq-tip;
   float ds=needle(o+so*.09,dir,rad,v);col*=mix(.42,1.,smoothstep(-.03,.05,ds));float d=needle(o,dir,rad,v);float mn=smoothstep(px,-px,d);if(mn>0.)col=mix(col,wood(o,dir,clamp(v,-1.,1.)),mn);
   /* loops over the needle */
   if(bow>-w*.3&&uPg<uRows){float c=floor(sq.x/w);for(int k=-1;k<=1;k++){vec2 id=vec2(c+float(k),row-uRows*.5-(right?0.:1.));float cx=(id.x+.5)*w;if(right?cx<tipX:cx>tipX)continue;
     float base=tip.y+dot(vec2(cx-tip.x,0.),vec2(0.,1.))+(cx-tip.x)*dir.y/dir.x;vec2 A=vec2(cx-w*.22,base-rad*1.75),B=vec2(cx+w*.12,base+rad*1.12);vec2 D=B-A;float tt=sat(dot(sq-A,D)/dot(D,D));vec2 cc=A+D*tt;cc.x+=w*.10*sin(tt*PI);vec2 e=sq-cc;float R=w*.215;
     vec2 e2=e+so*.03;col*=mix(.62,1.,smoothstep(.7,1.4,length(e2)/R));float l=length(e)/R;if(l<1.){vec2 tn=normalize(vec2(D.y,-D.x));int ci=yarnAt(id);vec3 ya=dye(ci)*(1.+.12*(h2(id)-.5));vec3 cy=strand(dot(e,tn)/R,tt*length(D)/R+id.x*2.,tn,ya,1.);cy*=mix(.55,1.,smoothstep(0.,.35,tt));col=mix(col,cy,smoothstep(1.,1.-px/R*1.4,l));}}}
  }
  /* both yarns run off to the right */
  if(uPg<uRows)for(int k=0;k<2;k++){vec2 S=vec2(tipX+w*.4,lowY+h*1.1+w*.6+lift);float f=float(k);float dx=max(sq.x-S.x,0.);float run=2.9-f*.5;float t=dx/run;float yy=S.y+(.52+.26*f)*(1.-exp(-t*2.4))+.10*sin(t*3.2+f*1.7)*sat(t*2.);
   float sl=((.52+.26*f)*2.4*exp(-t*2.4)+.32*cos(t*3.2+f*1.7)*sat(t*2.))/run;float ca=1./sqrt(1.+sl*sl);float R=w*.17;float d=(sq.y-yy)*ca/R;if(sq.x<S.x)d=length(sq-S)/R;
   int ci=0;if(k==1){for(int i=0;i<12;i++){ci=max(ci,yarnAt(vec2(floor(tipX/w)-float(i),row-uRows*.5)));}if(ci==0)continue;}
   float ds=(sq.y+so.y*.10-yy-so.x*.10*sl)*ca/R;if(sq.x>S.x)col*=mix(.55,1.,smoothstep(.4,1.8,abs(ds)));
   if(abs(d)<1.&&sq.x>S.x-R)col=mix(col,strand(d,dx/ca/R,vec2(-sl,1.)*ca,dye(ci),1.),smoothstep(1.,1.-px/R*1.4,abs(d)));}
 }
 /* felt patch that carries the controls */
 {float ed=dP+.022*(fib(p*1.3)-.5);float m=smoothstep(px*1.4,-px*1.4,ed);if(m>0.){vec2 g=normalize(vec2(rr(pq+vec2(.004,0.),uPan.zw,.34)-rr(pq-vec2(.004,0.),uPan.zw,.34),rr(pq+vec2(0.,.004),uPan.zw,.34)-rr(pq-vec2(0.,.004),uPan.zw,.34))+1e-6);
  float b=smoothstep(-.12,0.,dP);vec3 n=fibN(p,.22+.4*b);n=normalize(n+vec3(g*b*b*1.35,0.));vec3 c=wool(CRM,n,p,1.,1.,.42+.5*b);sew(c,pq,uPan.zw-.17,.20,1.,.86,PNK,1.);
  /* yarn balls */
  for(int i=0;i<3;i++){vec3 y=uY[i];vec2 u=(p-y.xy)/y.z;float l=length(u);float sl=i==0?uSel.x:i==1?uSel.y:uSel.z;
   vec2 us=(p+so*y.z*(.55+.12*sl)-y.xy)/y.z;c*=mix(1.,.52,smoothstep(1.12,.72,length(us/vec2(1.,1.))));c*=1.-.25*exp(-max(l-1.,0.)*7.)*step(1.,l);
   if(l<1.03){vec3 n3v=vec3(u,sqrt(max(0.,1.-l*l)));n3v.xy=rt(n3v.xy,sl*.0);vec3 base=uYc[i];float gv=0.,tt=0.,sg=0.;vec3 dr=vec3(1,0,0);
     for(int kx=0;kx<5;kx++){float f=float(kx);vec3 ax=normalize(vec3(sin(f*2.4+.5),cos(f*1.7),.35+.3*sin(f*3.1)));float la=dot(n3v,ax);float wd=kx==4?9.:.30+.05*f;if(abs(la-.12*sin(f*5.))<wd){float ph=la*(7.5+.8*f)+.3*f;sg=fract(ph)*2.-1.;gv=abs(sg);dr=ax;vec3 tn=normalize(cross(ax,n3v));tt=atan(dot(n3v,normalize(cross(ax,vec3(.3,.2,1.)))),dot(n3v,normalize(cross(ax,cross(ax,vec3(.3,.2,1.))))))*17.+sg*2.2;break;}}
     float fr=gv;vec3 N=normalize(n3v+dr*(fr<.0?0.:(1.-gv))*.0+dr*.0);float groove=smoothstep(1.,.45,gv);float tws=.5+.5*sin(tt);N=normalize(n3v*.95+dr*sg*.80);
     vec3 al=base*(.34+.66*groove)*(.78+.28*tws);float nl=sat((dot(N,L)+.15)/1.15);vec3 q3=al*(vec3(2.9,2.7,2.4)*nl+vec3(.52,.50,.54)*(.75+.25*n3v.y));q3*=mix(.72,1.,smoothstep(1.02,.75,l));float fzz=i==1?1.:i==0?.5:.12;float ha=n2(rt(u,1.1)*vec2(7.,70.))*.5+n2(rt(u,2.5)*vec2(80.,7.))*.5;q3=mix(q3,base*2.3,smoothstep(.62,.9,ha)*.35*fzz);
     float me=smoothstep(1.+.03*fzz*(ha-.2)+px/y.z,1.+.03*fzz*(ha-.2)-px/y.z,l);c=mix(c,q3,me);}
   if(sl>.01)sew(c,p-y.xy,vec2(y.z*1.26),y.z*1.259,sl,.60,PNK,1.);}
  /* the button: a thick pad that squashes */
  {float dn=uBp;vec2 t=p-uBt.xy;vec2 hbz=uBt.zw+vec2(.035,-.02)*dn;float rd=uBt.w*.62;float lift=mix(.17,.05,dn);float d=rr(t,hbz,rd)+.014*(fib(p*1.2+9.)-.5);float ds=rr(t+so*lift,hbz,rd);c*=mix(.48,1.,smoothstep(-.05,.07,ds));c*=1.-.28*exp(-max(d,0.)*13.)*step(0.,d);
   float mb=smoothstep(px*1.4,-px*1.4,d);if(mb>0.){vec2 g2=normalize(vec2(rr(t+vec2(.004,0.),hbz,rd)-rr(t-vec2(.004,0.),hbz,rd),rr(t+vec2(0.,.004),hbz,rd)-rr(t-vec2(0.,.004),hbz,rd))+1e-6);float b3=smoothstep(-.20,0.,d);vec3 n=fibN(p,.30+.4*b3);n=normalize(n+vec3(g2*b3*b3*mix(1.5,.9,dn),0.)+vec3(t/uBt.zw*vec2(.04,.12)*(1.-dn),0.));vec3 cb=wool(vec3(.82,.20,.33),n,p,1.,1.,.45+.5*b3);sew(cb,t,hbz-.135,max(rd-.135,.06),1.,.72,vec3(.95,.82,.66),1.);c=mix(c,cb,mb);}}
  col=mix(col,c,m);}}
 o=acc(col);}
