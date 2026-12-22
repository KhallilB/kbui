uniform float uMv,uRot,uMelt,uRaw,uHeat,uRun,uGloss,uSl,uCz,uLight,uIron,uWet,uEdge;
uniform vec3 uBody,uThin,uDeep,uBend;uniform vec4 uK;
const vec2 A=vec2(0.,.125),B=vec2(.93,.05),C=vec2(1.,.98);
vec2 bez(vec2 pos){
 vec2 a=B-A,b=A-2.*B+C,c=a*2.,d=A-pos;float kk=1./dot(b,b),kx=kk*dot(a,b),ky=kk*(2.*dot(a,a)+dot(d,b))/3.,kz=kk*dot(d,a);
 float p=ky-kx*kx,p3=p*p*p,q=kx*(2.*kx*kx-3.*ky)+kz,h=q*q+4.*p3;
 if(h>=0.){h=sqrt(h);vec2 x=(vec2(h,-h)-q)/2.,w=sign(x)*pow(abs(x),vec2(1./3.));float t=sat(w.x+w.y-kx);vec2 e=d+(c+b*t)*t;return vec2(length(e),t);}
 float z=sqrt(-p),v=acos(clamp(q/(p*z*2.),-1.,1.))/3.,m=cos(v),n=sin(v)*1.732050808;vec2 t=clamp(vec2(m+m,-n-m)*z-kx,0.,1.);
 vec2 e=d+(c+b*t.x)*t.x,f=d+(c+b*t.y)*t.y;float g=dot(e,e),i=dot(f,f);return g<i?vec2(sqrt(g),t.x):vec2(sqrt(i),t.y);}
float bzs(vec2 p,vec2 a0,vec2 b0,vec2 c0,out float tt){ /* cheap sampled curve for the cones */
 float m=1e9;tt=0.;vec2 l=a0;for(int i=1;i<=9;i++){float t=float(i)/9.;vec2 c=mix(mix(a0,b0,t),mix(b0,c0,t),t),e=c-l,w=p-l;float h=sat(dot(w,e)/dot(e,e));float d=length(w-e*h);if(d<m){m=d;tt=(float(i)-1.+h)/9.;}l=c;}return m;}
/* signed field of the glaze skirt, in arc length by height: negative is glazed */
float skirt(float th,float y){
 float base=uEdge+.026*sin(th*2.+.6)+.012*sin(th*5.+2.);
 float d=base-y,x=th/(2.*PI)*17.,c=floor(x);
 for(int i=-1;i<=1;i++){float k=c+float(i),id=mod(k,17.),r=h1(id+3.1),r2=h1(id+9.7);if(r<.28)continue;
  float cx=(k+.5+(r2-.5)*.5-x)*(2.*PI/17.)*.82,len=(.05+.27*r*r)*uRun,rad=mix(.028,.05,r2);
  vec2 q=vec2(cx,y-base);q.y-=clamp(q.y,-len,.08);d=smin(d,length(q)-rad*(1.+.25*smoothstep(-.5*len,-len,y-base)),.075);}
 return d;}
vec3 warp(vec3 p){p.y/=1.-.17*uSl;p.x-=uSl*.17*p.y*p.y;p.xz/=1.+.10*uSl*p.y;return p;}
struct H{float d,t,th,g,gd,side;};
H bowl(vec3 p0){
 vec3 p=warp(p0);float th=atan(p.z,p.x)+uRot,r=length(p.xz);H h;h.th=th;
 float y=p.y+.014*sin(2.*th+.7)*smoothstep(.45,1.,p.y)*(1.+1.6*uSl);
 float rr=r-(.010*sin(2.*th+1.)+.005*sin(3.*th+2.))*p.y;
 vec2 q=vec2(rr,y),e=bez(q);float t=e.y;vec2 tg=normalize(mix(B-A,C-B,t)),c=mix(mix(A,B,t),mix(B,C,t),t);
 h.t=t;h.side=sign(tg.x*(q.y-c.y)-tg.y*(q.x-c.x)); /* +1 inside */
 float d=e.x-mix(.050,.021,t);
 if(d<.09){
  float ring=sin(t*64.+th+1.5*sin(th*2.))*.0022+(n2(vec2(th*3.,t*30.))-.5)*.004;d-=ring*smoothstep(.1,.3,t);
  float gd=h.side>0.?-.2:skirt(th,y);gd=mix(gd,-.2,smoothstep(.96,1.,t));h.gd=gd;
  h.g=smoothstep(.010,-.030,gd);
  float bead=exp(-pow((gd+.034)/.026,2.))*uMelt;
  d-=h.g*(.007+.004*uMelt)+bead*.0085;
 }else{h.g=0.;h.gd=.2;}
 vec2 f=abs(vec2(rr-.405,y-.058))-vec2(.030,.050);float ft=length(max(f,0.))+min(max(f.x,f.y),0.)-.010;
 d=smin(d,ft,.045);h.d=d*.82;return h;}
float cones(vec3 p,out float id){
 float m=1e9;id=0.;p-=vec3(-1.42,0.,.62);
 for(int i=0;i<3;i++){float b=i==0?uBend.x:i==1?uBend.y:uBend.z;vec3 q=p-vec3(float(i)*.17,0.,float(i)*.05);
  float tt;vec2 tip=vec2(sin(b*1.75)*.25,cos(b*1.75)*.32+.015),md=vec2(.03*b,.20+.05*b);tip.y=max(tip.y,.012);
  float d=bzs(q.xy,vec2(0.),md,tip,tt);float w=mix(.036,.005,tt);vec2 s=abs(vec2(d,q.z))-vec2(w*.62);float e=length(max(s,0.))+min(max(s.x,s.y),0.)-w*.3;
  if(e<m){m=e;id=float(i);}}
 vec3 s=abs(p-vec3(.17,.012,.05))-vec3(.27,.012,.065);m=smin(m,length(max(s,0.))-.012,.02);
 return m*.85;}
float map(vec3 p){float d=1e9;float s=length(p-vec3(0.,.5,0.))-1.3;d=s>.12?s:bowl(p).d;float c=length(p-vec3(-1.22,.14,.67))-.42,i;d=min(d,c>.1?c:cones(p,i));return d;}
float shadow(vec3 ro,vec3 rd,float k,float j){float r=1.,t=.02+.05*j;for(int i=0;i<46;i++){float d=map(ro+rd*t);r=min(r,k*d/t);t+=clamp(d*.75,.014,.12);if(r<-.99||t>3.2)break;}r=max(r,-1.);return .25*(1.+r)*(1.+r)*(2.-r);}
float occ(vec3 p,vec3 n){float a=0.,s=1.;for(int i=0;i<5;i++){float h=.012+.085*float(i);a+=(h-min(map(p+n*h),p.y+h*n.y))*s;s*=.72;}return sat(1.-1.9*a);}
vec3 key(){return normalize(vec3(-1.25+uLight*.9,1.75,1.15));}
vec3 env(vec3 d,float s){
 vec3 c=mix(vec3(.020,.014,.011),vec3(.085,.066,.052),smoothstep(-.2,.9,d.y));
 vec3 K=key()*4.,r=normalize(cross(vec3(0,1,0),K)),u=normalize(cross(K,r));
 float w=card(d,K,r*1.25,u*1.55,.06+s);vec2 m=vec2(dot(d/dot(d,normalize(K))*4.-K,r)/1.25,dot(d/dot(d,normalize(K))*4.-K,u)/1.55);
 float bar=smoothstep(.0,.035+s,abs(m.x)-.035)*smoothstep(0.,.03+s,abs(abs(m.y)-.36)-.028);c+=vec3(9.,8.5,7.7)*w*mix(1.,bar,.92*(1.-sat(s*3.)));
 c+=vec3(1.5,.95,.55)*card(d,vec3(4.4,1.4,-2.2),vec3(.5,0.,1.),vec3(0.,1.9,0.),.35+s);
 c+=vec3(3.4,3.1,2.75)*card(d,vec3(-3.6,.15,2.3),vec3(.34,0.,.53),vec3(0.,1.9,0.),.22+s);
 vec3 kiln=vec3(1.9,.50,.10)*(1.15-.5*d.y);return mix(c,kiln,uHeat*.9);}
vec3 vor(vec2 x,float per,float seed){vec2 n=floor(x),f=fract(x),mg=vec2(0.),mr=vec2(0.);float md=8.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),c=n+g;c.x=mod(c.x,per);vec2 r=g+.12+.76*h22(c+seed)-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 vec2 c0=n+mg;c0.x=mod(c0.x,per);float e=8.,eh=0.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j),c=n+g;c.x=mod(c.x,per);vec2 r=g+.12+.76*h22(c+seed)-f;if(dot(mr-r,mr-r)>1e-5){float d=dot(.5*(mr+r),normalize(r-mr));if(d<e){e=d;eh=h2(c+seed)+h2(c0+seed);}}}
 return vec3(e,fract(eh*3.7),h2(c0+seed));}
float sel(vec2 c){if(c.y<0.||c.y>1.)return 0.;if(c==vec2(1,1))return uK.x;if(c==vec2(0,1))return uK.y;if(c==vec2(2,0))return uK.z;if(c==vec2(3,1))return uK.w;return 0.;}
/* shard seams: an edge is gold once either shard beside it has been mended */
vec2 seam(float th,float t){
 vec2 x=vec2(th/(2.*PI)*6.,t*1.42);x+=.07*(vec2(n2(x*5.+3.),n2(x*5.+19.))-.5)+.022*(vec2(n2(x*19.),n2(x*19.+9.))-.5);
 vec2 n=floor(x),f=fract(x),mg=vec2(0.),mr=vec2(0.);float md=8.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),c=n+g;c.x=mod(c.x,6.);vec2 r=g+.2+.6*h22(c+41.)-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 vec2 c0=n+mg;c0.x=mod(c0.x,6.);float a0=sel(c0),e=8.,am=0.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j),c=n+g;c.x=mod(c.x,6.);vec2 r=g+.2+.6*h22(c+41.)-f;if(dot(mr-r,mr-r)>1e-5){float a=max(a0,sel(c));if(a<=0.)continue;float d=dot(.5*(mr+r),normalize(r-mr));if(d<e){e=d;am=a;}}}
 return vec2(e,am);}
float wrap(float x){return mod(x,2.*PI);}
void main(){
 vec2 px=(gl_FragCoord.xy+uJ-uV.xy)/uV.z;
 vec3 ta=vec3(0.,.43,0.),cd=normalize(vec3(0.,.30,1.)),ro=ta+cd*7.,r=vec3(1,0,0),u=cross(cd,r);vec3 rd=normalize(-cd*7.+r*px.x+u*px.y);
 float jit=ign(gl_FragCoord.xy+5.588238*mod(uFr,64.));vec3 L=key();
 float a1=fract(jit*7.13+uFr*.618),a2=jit*2.*PI;L=normalize(L+.085*(1.-uMv)*sqrt(a1)*(cos(a2)*normalize(cross(L,vec3(0,1,0)))+sin(a2)*vec3(0,1,0)));
 float tP=ro.y/-rd.y,hit=-1.,t=0.;
 vec3 oc=ro-vec3(0.,.5,0.);float b=dot(oc,rd),q=b*b-dot(oc,oc)+1.3*1.3;vec3 o2=ro-vec3(-1.22,.14,.67);float b2=dot(o2,rd),q2=b2*b2-dot(o2,o2)+.42*.42;
 float t0=1e9,t1=0.;if(q>0.){t0=-b-sqrt(q);t1=-b+sqrt(q);}if(q2>0.){t0=min(t0,-b2-sqrt(q2));t1=max(t1,-b2+sqrt(q2));}
 if(t0<1e8){t=t0;t1=min(t1,tP);for(int i=0;i<110;i++){float d=map(ro+rd*t);if(d<.0007){hit=t;break;}t+=d;if(t>t1)break;}}
 vec3 warm=vec3(1.,.93,.83)*3.1*(1.-.86*uHeat),col;
 if(hit>0.){
  vec3 p=ro+rd*hit;vec2 e=vec2(.0011,-.0011);vec3 n=normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));
  float ci;bool bw=bowl(p).d<cones(p,ci);float nl=dot(n,L),sh=nl>-.28?shadow(p+n*.045,L,7.,jit):0.,ao=occ(p,n);
  vec3 amb=mix(vec3(.055,.043,.036),vec3(.17,.145,.125),.5+.5*n.y)*1.15+uHeat*vec3(.62,.17,.035);
  amb+=vec3(.23,.145,.088)*sat(-n.y*.5+.5)*(1.-uHeat);
  if(!bw){
   float grog=n3(p*90.);vec3 al=vec3(.70,.60,.46)*(.82+.3*grog);col=al*(warm*max(nl,0.)*sh+amb*ao);col+=uHeat*uHeat*vec3(1.5,.27,.02);
  }else{
   H h=bowl(p);float th=wrap(h.th),inn=step(0.,h.side),y=p.y;vec3 v=-rd;
   vec3 w3=vec3(cos(h.th)*h.t,y,sin(h.th)*h.t);
   /* clay */
   float gr=n3(w3*130.)*.6+n3(w3*55.)*.4,sp=smoothstep(.71,.80,n3(w3*46.+3.))*uIron;
   vec3 clay=uBody*(.80+.42*gr);clay=mix(clay,vec3(.055,.028,.016),sp*.85);
   float fl=smoothstep(.12,.0,h.gd)*uMelt*(1.-step(h.gd,0.));clay=mix(clay,clay*vec3(1.18,.80,.60),fl*.65*uIron);
   vec3 nc=normalize(n+.22*(vec3(n3(w3*110.),n3(w3*110.+9.),n3(w3*110.+17.))-.5));
   vec3 c0=clay*(warm*max(dot(nc,L),0.)*sh+amb*ao);
   /* raw glaze: chalk */
   float pw=n3(w3*38.)*.5+n3(w3*160.)*.5;vec3 chalk=uRaw*vec3(1.)*vec3(.80,.765,.715)*(.90+.2*pw);vec3 cr=chalk*(warm*max(dot(normalize(mix(n,nc,.5)),L),0.)*sh+amb*ao);
   /* melted glaze: depth of colour follows thickness */
   float ring=.5+.5*sin(h.t*64.+h.th+1.5*sin(h.th*2.));
   float thk=.50+.22*(fb2(vec2(th*1.6+sin(th)*.4,h.t*5.))-.5)+.16*(ring-.5)*smoothstep(.1,.3,h.t);
   thk+=inn*.50*smoothstep(.62,.0,h.t)+(1.-inn)*.42*smoothstep(.72,.40,y)*uRun*.6;thk+=.50*exp(-pow((h.gd+.034)/.030,2.))*(1.-inn);
   thk*=mix(1.,.16,smoothstep(.955,1.,h.t));thk*=smoothstep(.006,-.028,h.gd);
   vec3 gcol=mix(uThin,uDeep,smoothstep(.15,1.15,thk));vec3 trans=exp(-vec3(1.9,1.35,1.75)*thk*2.2);
   vec3 ga=mix(gcol,uBody*gcol*1.5,trans*.75);
   if(uMelt>.02&&uCz>0.){
    vec2 cu=vec2(th/(2.*PI)*26.,h.t*6.1);cu+=.16*(vec2(n2(cu*1.7),n2(cu*1.7+31.))-.5);vec3 v1=vor(cu,26.,0.),v2=vor(cu*vec2(3.,3.)+.5,78.,17.);
    float cen=smoothstep(.40,.60,h.t);if(inn>.5&&cen<1.){vec2 pu=p.xz*4.2+7.+.16*(vec2(n2(p.xz*6.),n2(p.xz*6.+31.))-.5);vec3 i1=vor(pu,999.,5.),i2=vor(pu*2.7,999.,23.);if(cen<.5){v1=i1;v2=i2;}}
    float px1=1.3/uV.z;float l1=smoothstep(.006+.012*v1.y+px1*3.4,.0,v1.x)*(.45+.55*v1.y)*smoothstep(v1.y*.72,v1.y*.72+.1,uCz),l2=smoothstep(.030+px1*9.,.0,v2.x)*smoothstep(.45+v2.y*.45,.55+v2.y*.45,uCz);
    ga*=1.-l1*vec3(.50,.56,.62)*uMelt;ga*=1.-l2*vec3(.10,.16,.27)*uMelt;ga*=1.+.07*(v1.z-.5);
   }
   float wrapL=sat((dot(n,L)+.28)/1.28);vec3 cg=ga*(warm*mix(max(nl,0.),wrapL,.6)*mix(sh,1.,.10)+amb*ao*1.15);
   float rough=mix(.55,.035,uGloss);vec3 ng=normalize(n+.018*(vec3(n3(w3*16.),n3(w3*16.+5.),n3(w3*16.+11.))-.5));
   float fr=.045+.955*pow(1.-sat(dot(ng,v)),5.);vec3 rf=reflect(rd,ng);float so=mix(1.,sat(ao*1.35-.1),.85);if(inn>.5)so*=mix(.35,1.,sat(rf.y*1.4));
   vec3 spc=env(rf,rough*1.1)*fr*mix(.35,1.,uGloss)*so;cg=cg*(1.-fr)+spc;
   vec3 gz=mix(cr,cg,uMelt);col=mix(c0,gz,h.g);
   /* gold */
   if(uK.x>0.){vec2 s=seam(th,h.t);float edge=1.-h.t,gw=.0135*(.75+.6*n2(vec2(th*9.,h.t*14.))),gm=smoothstep(gw+.004,gw-.004,s.x)*smoothstep(0.,.06,s.y*1.35-edge);
    if(gm>0.){vec3 ngd=normalize(n+.40*(vec3(n3(w3*34.),n3(w3*34.+7.),n3(w3*34.+13.))-.5));vec3 rg=reflect(rd,ngd),F=vec3(1.,.70,.29);vec3 g=F*(env(rg,.5)*.9+(.50+.45*ngd.y)*(.35+.65*ao)+warm*.30*max(dot(ngd,L),0.)*sh)*(1.-.7*uHeat);g*=mix(.55,1.,smoothstep(gw,gw*.45,s.x));col=mix(col,g,gm);}}
   /* incandescence */
   float T=uHeat*(.86+.22*fb2(vec2(th*2.,h.t*4.)))*(inn>.5?1.12:1.);T+=.07*(1.-ao)*uHeat;float fz=.55+.45*pow(sat(dot(n,-rd)),.8);col=col*(1.-.6*uHeat)+vec3(1.75,.30,.022)*pow(T,2.)*fz+vec3(.95,.52,.10)*pow(T,9.)*fz*(.45+.55*(1.-ao));
  }
 }else{
  /* kiln shelf running into the dark */
  vec3 p=ro+rd*tP;float rr=length(p.xz);float near=step(rr,3.4);float sh=near>0.?shadow(p+vec3(0.,.003,0.),L,7.,jit):1.,ao=near>0.?occ(p,vec3(0,1,0)):1.;
  vec2 w2=p.xz+.35*(vec2(fb2(p.xz*1.3),fb2(p.xz*1.3+8.))-.5);float g=fb2(w2*2.3),f=fb2(mat2(.8,.6,-.6,.8)*p.xz*46.);vec3 al=vec3(.118,.090,.071)*(.70+.35*g+.45*f);
  al=mix(al,vec3(.235,.200,.168)*(.8+.4*f),smoothstep(.34,.74,fb2(w2*1.15+9.))*.42);al*=1.-.13*smoothstep(.50,.74,fb2(mat2(.6,.8,-.8,.6)*p.xz*21.+3.));
  vec3 q=p-vec3(-.15,0.,.25);float pool=exp(-dot(q.xz,q.xz)*.20);col=al*(warm*L.y*sh*pool+vec3(.10,.08,.068)*ao*(pool+.12));
  float glow=uHeat*uHeat*exp(-max(rr-.45,0.)*1.15);col+=al*vec3(5.2,1.05,.12)*glow*mix(.5,1.,ao);
  vec3 rf=reflect(rd,normalize(vec3(.03*(f-.5),1.,.03*(g-.5))));col+=env(rf,.8)*.018*ao;
  float far=smoothstep(2.2,7.5,-p.z);vec3 wall=vec3(.0125,.0085,.0065)+vec3(.030,.018,.011)*exp(-dot(px-vec2(0.,.4),px-vec2(0.,.4))*.35)+uHeat*vec3(.16,.035,.005)*exp(-dot(px-vec2(0.,.4),px-vec2(0.,.4))*.5);
  if(rd.y>-.02)far=1.;col=mix(col,wall,far);
 }
 o=acc(col);}
