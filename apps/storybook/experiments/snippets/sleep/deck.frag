/* World units are centimetres. z is up, the deck is z=0, the viewer sits at -y. */
uniform float uMv,uPk,uRo,uRh,uTip,uBd,uLift,uEx,uDn,uRed,uPin,uPr,uWd,uGls,uBb,uRun,uSpl,uSplice,uKey,uLit,uTk,uFl;
uniform vec4 uS[24];uniform int uNs;uniform vec2 uGl,uO,uTg;uniform vec4 uCam;
uniform vec3 uSt,uLd;uniform vec4 uMo;uniform float uBn[24];uniform vec3 uFg[3];
uniform vec4 uWg,uBx[3],uTp,uSw,uBt,uRk;uniform vec3 uSel;
const vec2 HX=vec2(.9,5.1);const float W=1.27,Z0=.13,ZT=1.40,HR=5.;
const vec2 cA=vec2(-9.,4.),cB=vec2(10.6,5.5),cG=vec2(13.2,-11.2),cC=vec2(9.2,-11.93),cL=vec2(7.6,-4.7);
const vec3 LP=vec3(-25.,-17.,29.),LC=vec3(1.,.80,.57)*3.5,RC=vec3(1.,.055,.022);
vec2 cP(){return vec2(9.2,-13.65-1.5*(1.-uPin));}
/* ---- light ---- */
float cone(vec3 p){vec3 a=normalize(vec3(-5.5,3.5,0.)-LP);return .05+.95*smoothstep(.72,.99,dot(normalize(p-LP),a));}
vec3 lamp(vec3 p,vec3 n,out vec3 L){vec3 d=LP-p;float q=dot(d,d);L=d/sqrt(q);return LC*sat(dot(n,L))*(1700./q)*cone(p);}
vec3 redl(vec3 p,vec3 n,out vec3 L){vec3 d=vec3(cL,2.1)-p;float q=dot(d,d);L=d/sqrt(q);return RC*uRed*sat(dot(n,L)*.85+.15)*(26./(q+3.));}
float gMir=0.,gSoft=3.4;
vec3 room(vec3 r){ /* what polished things see: a dark studio, the lamp, the green deck */
 vec3 c=mix(vec3(.016,.030,.023),vec3(.012,.013,.016),smoothstep(-.25,.12,r.z));c+=vec3(.10,.085,.06)*smoothstep(.25,.0,abs(r.z-.10))*smoothstep(.3,-.8,r.y);
 vec3 l=normalize(LP);float k=dot(r,l);return c+LC*(5.5*(1.-gMir)*smoothstep(.955,.975,k)+.16*pow(max(k,0.),5.));}
/* ---- intersection ---- */
float hT,hM,hS;vec3 hN;vec2 hQ;
void hit(float t,float m,vec3 n,vec2 q){hT=t;hM=m;hN=n;hQ=q;}
/* the stretch of a ray below 2.7 cm, seen from above: anything outside its box cannot be hit */
vec2 gL,gH;void span(vec3 ro,vec3 rd){float a=max((2.7-ro.z)/rd.z,0.),b=max(-ro.z/rd.z,0.);vec2 p=ro.xy+rd.xy*a,q=ro.xy+rd.xy*b;gL=min(p,q);gH=max(p,q);}
bool near(vec2 c,float r){return all(greaterThan(gH,c-r))&&all(lessThan(gL,c+r));}
void cyl(vec3 ro,vec3 rd,vec2 c,float r,float z0,float z1,float m){
 if(!near(c,r))return;
 float t=(z1-ro.z)/rd.z;vec2 q=ro.xy+rd.xy*t-c;if(t>1e-3&&t<hT&&dot(q,q)<r*r)hit(t,m,vec3(0,0,1),q);
 vec2 o=ro.xy-c;float a=dot(rd.xy,rd.xy),b=dot(o,rd.xy),d=b*b-a*(dot(o,o)-r*r);if(d>0.){t=(-b-sqrt(d))/a;float z=ro.z+rd.z*t;if(t>1e-3&&t<hT&&z>z0&&z<z1){vec2 n=(o+rd.xy*t)/r;hit(t,m+.5,vec3(n,0.),vec2(atan(n.y,n.x),z));}}}
float ease(float a,float b,float x){float t=sat((x-a)/max(b-a,1e-3));return t*t*(3.-2.*t);}
float rise(float s){return Z0+uLift*ease(0.,2.4,s)*(1.-ease(uEx,uEx+uDn,s));}
void ribbon(vec3 ro,vec3 rd){
 for(int i=0;i<uNs;i++){vec4 a=uS[i*2],b=uS[i*2+1];
  if(b.z<.5){vec2 e=a.xy+a.zw*b.x;if(any(lessThan(gH,min(a.xy,e)))||any(greaterThan(gL,max(a.xy,e))))continue; /* straight run: start, direction; length, s */
   vec2 n=vec2(a.w,-a.z);float t=dot(a.xy-ro.xy,n)/dot(rd.xy,n);if(t<1e-3||t>=hT)continue;float u=dot(ro.xy+rd.xy*t-a.xy,a.zw);if(u<0.||u>b.x)continue;float s=b.y+u;if(s>uTip)continue;float z=ro.z+rd.z*t-rise(s);if(z<0.||z>W)continue;hit(t,4.,vec3(n*-sign(dot(rd.xy,n)),0.),vec2(s,z));hS=sign(dot(rd.xy,n));}
  else{if(!near(a.xy,a.z))continue; /* arc: centre, radius, start angle; sweep, s */
   vec2 o=ro.xy-a.xy;float A=dot(rd.xy,rd.xy),B=dot(o,rd.xy),D=B*B-A*(dot(o,o)-a.z*a.z);if(D<0.)continue;D=sqrt(D);
   for(int k=0;k<2;k++){float t=(-B+(k==0?-D:D))/A;if(t<1e-3||t>=hT)continue;vec2 q=o+rd.xy*t;float g=(atan(q.y,q.x)-a.w)*sign(b.x);g=mod(g,2.*PI);if(g>abs(b.x))continue;float s=b.y+g*a.z;if(s>uTip)continue;float z=ro.z+rd.z*t-rise(s);if(z<0.||z>W)continue;vec2 n=q/a.z;float f=-sign(dot(rd.xy,n));hit(t,4.,vec3(n*f,0.),vec2(s,z));hS=f<0.?1.:-1.;break;}}}}
float rbox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float head1(vec3 p,float x,float w){vec3 q=p-vec3(x,-11.2,.95);float d=rbox(q,vec3(w,1.02,.80),.10);float nose=length(vec2(q.x*.92,q.y+1.02-w*1.35))-w*1.35;float m=max(d,nose),h=max(.12-abs(d-nose),0.)/.12;return m+h*h*.12*.25;}
float heads(vec3 p){float d=head1(p,-3.1,.95);d=min(d,head1(p,HX.x,1.3));d=min(d,head1(p,HX.y,1.3));return min(d,rbox(p-vec3(1.2,-10.55,.22),vec3(6.3,1.55,.22),.10));}
void block(vec3 ro,vec3 rd,int N){if(any(lessThan(gH,vec2(-5.1,-12.4)))||any(greaterThan(gL,vec2(7.5,-8.6))))return;vec3 c=vec3(1.2,-10.5,1.),b=vec3(6.2,1.85,1.02),m=1./rd,n=m*(ro-c),k=abs(m)*b;float t0=max(max(-n.x-k.x,-n.y-k.y),-n.z-k.z),t1=min(min(-n.x+k.x,-n.y+k.y),-n.z+k.z);if(t0>t1||t1<0.||t0>hT)return;float t=max(t0,1e-3),l=length(rd);
 for(int i=0;i<N;i++){float d=heads(ro+rd*t);if(d<.004){if(t<hT){vec3 p=ro+rd*t;vec2 e=vec2(.004,0.);hit(t,p.z<.455?8.:7.,normalize(vec3(heads(p+e.xyy)-heads(p-e.xyy),heads(p+e.yxy)-heads(p-e.yxy),heads(p+e.yyx)-heads(p-e.yyx))),p.xy);}return;}t+=d/l;if(t>t1)return;}}
void slips(vec3 ro,vec3 rd){for(int i=0;i<3;i++){vec3 f=uFg[i];if(f.x<.5)continue;vec2 n=vec2(cos(f.y),sin(f.y)),c=cA+n*f.x;if(!near(c,.8))continue;vec3 N=normalize(vec3(n,-.04));float t=dot(vec3(c,ZT)-ro,N)/dot(rd,N);if(t<1e-3||t>=hT)continue;vec3 q=ro+rd*t-vec3(c,ZT);float u=dot(q.xy,vec2(-n.y,n.x)),v=q.z;if(abs(u)<.42&&v>-.02&&v<1.15*f.z)hit(t,10.,N*-sign(dot(rd,N)),vec2(u,v));}}
void trace(vec3 ro,vec3 rd,bool sh){
 hM=-1.;span(ro,rd);if(any(lessThan(gH,vec2(-23.,-16.6)))||any(greaterThan(gL,vec2(22.,18.))))return;
 cyl(ro,rd,cA,uPk,Z0,ZT,1.);cyl(ro,rd,cB,uTk,Z0,ZT,2.);
 cyl(ro,rd,cA,1.7,ZT-.6,2.5,6.);cyl(ro,rd,cB,1.7,ZT-.6,2.5,6.);
 ribbon(ro,rd);slips(ro,rd);
 cyl(ro,rd,uGl,1.1,.05,1.46,5.);cyl(ro,rd,uGl,1.42,1.46,1.66,5.);cyl(ro,rd,cG,1.1,.05,1.46,5.);cyl(ro,rd,cG,1.42,1.46,1.66,5.);
 cyl(ro,rd,cC,.36,.0,2.15,5.);{vec2 q=cP();cyl(ro,rd,q,1.35,.1,1.42,9.);cyl(ro,rd,q,.62,1.4,1.75,5.);}
 block(ro,rd,sh?14:34);
 if(!sh){if(near(cL,1.4)){cyl(ro,rd,cL,1.35,0.,.42,5.);
  vec3 o=ro-vec3(cL,.42);float a=dot(rd,rd),b=dot(o,rd),d=b*b-a*(dot(o,o)-1.02*1.02);if(d>0.){float t=(-b-sqrt(d))/a;vec3 q=o+rd*t;if(t>1e-3&&t<hT&&q.z>0.)hit(t,11.,q/1.02,q.xy);}}}
 /* tension arm under the left roller */
 {if(near(vec2(-17.4,-9.3),5.)){float t=(.42-ro.z)/rd.z;vec2 q=ro.xy+rd.xy*t,pv=vec2(-19.2,-7.2),e=uGl-pv;float h=sat(dot(q-pv,e)/dot(e,e));if(t>1e-3&&t<hT&&length(q-pv-e*h)<mix(.85,.62,h))hit(t,12.,vec3(0,0,1),q-pv);}}
}
float shade(vec3 p,vec3 n,float j){ /* the lamp's shade is 9 cm across, so shadows soften with distance */
 float a=j*2.*PI,r=sqrt(fract(j*7.13+uFr*.618));vec3 l=normalize(LP),u=normalize(vec3(-l.y,l.x,0.)),v=cross(l,u);vec3 d=LP+(u*cos(a)+v*sin(a))*r*gSoft-p;hT=1.;trace(p+n*.02,d,true);return hM<0.?1.:0.;}
/* ---- materials ---- */
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
vec3 satin(vec3 V,vec3 L,vec3 T,vec3 R,vec2 tilt,float at,float ar,vec3 E){ /* highlight of something wound or turned: thin across the winding, long along the radius */
 vec3 H=normalize(L+V);float a=dot(H,T)+tilt.y,b=dot(H,R)+tilt.x,c=max(H.z,.05);return E*exp(-(a*a/(at*at)+b*b/(ar*ar))/(c*c));}
vec3 wound(vec2 q,float rot,float R,vec3 V,vec3 P,float sh,vec3 stock,bool sup){
 float r=length(q),px=1.2/uV.z;vec2 rd=q/r;vec3 Rv=vec3(rd,0.),T=vec3(-rd.y,rd.x,0.);float th=atan(q.y,q.x)-rot;
 /* layers never wind dead level: some stand proud, so bands catch the light differently */
 float a=n1(r*3.1+7.),b=n1(r*9.7),c=n1(r*27.),d=n1(r*61.+sin(th)*.6);float f2=smoothstep(.06,.02,px),lay=(a-.5)*.5+(b-.5)*.5+(c-.5)*.55+(d-.5)*.5*f2;
 float spoke=(fb2(vec2(cos(th),sin(th))*3.+r*.15)-.5);
 vec3 al=stock*(.80+.40*lay+.25*spoke);float cr=0.;
 if(sup)for(int i=0;i<24;i++){float b0=uBn[i];if(b0<1.)break;float bw=.022+.034*h1(b0*7.);float k=smoothstep(bw+px,bw-px,abs(r-b0-.012*sin(th+b0)));cr=max(cr,k);}
 al=mix(al,uLd*(.85+.3*d),cr);
 vec3 L,L2,E=lamp(P,vec3(0,0,1),L)*sh,E2=redl(P,vec3(0,0,1),L2);vec2 tl=vec2(lay*.34,(c-.5)*.035+(d-.5)*.05*f2+spoke*.05);
 vec3 sc=mix(stock*1.5+.05,vec3(.42),.22)*uGls;sc=mix(sc,uLd*.5,cr);
 vec3 o=al*(E*.62+E2+vec3(.018,.021,.024));
 o+=sc*satin(V,L,T,Rv,tl,.10,.70,LC*cone(P)*sh*3.4)+sc*satin(V,L,T,Rv,tl*1.6,.34,.9,LC*cone(P)*sh*.55);
 o+=sc*satin(V,L2,T,Rv,tl,.10,.70,E2*9.+RC*uRed*.8*exp(-dot(P.xy-cL,P.xy-cL)*.006));
 o*=mix(.35,1.,smoothstep(R,R-.10,r))*mix(.30,1.,smoothstep(HR,HR+.09,r));return o;}
vec3 alu(vec2 q,float rot,vec3 V,vec3 P,float sh,vec3 nt,float tone){ /* lathe-turned aluminium */
 float r=length(q);vec2 rd=q/max(r,1e-3);vec3 Rv=normalize(vec3(rd,0.)+vec3(0,0,-dot(nt.xy,rd))),T=vec3(-rd.y,rd.x,0.);float g=n1(r*38.)*.6+n1(r*95.)*.4-.5;vec3 L,L2;vec3 n=normalize(nt);vec3 E=lamp(P,n,L)*sh,E2=redl(P,n,L2);vec3 c=vec3(.50,.49,.47)*tone;
 vec3 H=normalize(L+V);float hr=dot(H,vec3(rd,0.))-dot(n,vec3(rd,0.))*1.+g*.20,ht=dot(H,T)+(n1(r*17.)-.5)*.03;vec3 o=c*(E*.20+E2*.5+vec3(.030,.034,.036));float w=LC.x*cone(P)*sh;
 o+=c*LC*cone(P)*sh*(1.9*exp(-(ht*ht/.0065+hr*hr/.30))+.42*exp(-(ht*ht/.10+hr*hr/.6)));vec3 H2=normalize(L2+V);ht=dot(H2,T);o+=c*RC*uRed*2.2*exp(-ht*ht/.012)*exp(-dot(P.xy-cL,P.xy-cL)*.008);return o;}
vec3 hub(vec2 q,float rot,vec3 V,vec3 rd,vec3 P,float sh){
 float r=length(q);vec3 n=vec3(0,0,1);vec2 u=q/r;
 /* outer ring, a web cut away in three windows, and a seat for the clamp */
 float c=cos(-rot),s=sin(-rot);vec2 m=vec2(c*q.x-s*q.y,s*q.x+c*q.y);float a=atan(m.y,m.x),k=2.*PI/3.,w=abs(mod(a+k*.5,k)-k*.5);
 float rr=r,aw=(k*.5-w)*r;float win=max(abs(r-3.02)-.80,.42-aw);win=min(win,9.);float rd2=.28;{vec2 e=vec2(abs(r-3.02)-.80+rd2,.42-aw+rd2);win=length(max(e,0.))+min(max(e.x,e.y),0.)-rd2;}
 float slot=max(abs((m.y*sin(.55)+m.x*cos(.55)-4.45))-.62,abs(-m.x*sin(.55)+m.y*cos(.55))-.10);
 float px=1./uV.z;
 if(win>0.&&slot>0.){float ch=smoothstep(HR-.12,HR-.02,r)-smoothstep(2.35,2.15,r)*0.;n.xy+=u*ch*.9;float ce=smoothstep(.09,0.,win);vec2 gd=u*sign(r-3.02);n.xy-=gd*ce*.55*step(abs(abs(r-3.02)-.80),.1);vec3 o=alu(q,rot,V,P,sh,n,1.);o*=mix(.5,1.,smoothstep(0.,.05,min(win,slot)));return o;}
 /* through the window: wall first, then the dark platter below */
 float dz=1.02,tz=dz/-rd.z;vec2 q2=q+rd.xy*tz;vec2 m2=vec2(c*q2.x-s*q2.y,s*q2.x+c*q2.y);float r2=length(q2),a2=atan(m2.y,m2.x),w2=abs(mod(a2+k*.5,k)-k*.5);float in2=max(abs(r2-3.02)-.80,.42-(k*.5-w2)*r2);
 if(slot<=0.)return vec3(.004);
 float depth=smoothstep(.0,.5,-win);if(in2<0.){vec3 L;vec3 E=lamp(P,vec3(0,0,1),L)*sh;float lit=smoothstep(.0,-.35,max(abs(length(q2+L.xy/L.z*dz)-3.02)-.80,-9.));return vec3(.030,.032,.033)*(E*lit+.05);}
 vec2 wn=-u*sign(r2-3.02);vec3 L;lamp(P,vec3(0,0,1),L);return vec3(.22,.215,.205)*(LC*.35*sat(dot(wn,L.xy))*sh*cone(P)+.03)*depth;}
vec3 knob(vec2 q,float rot,vec3 V,vec3 P,float sh,bool side){ /* moulded clamp: black, with a brass screw */
 float r=length(q);vec3 n=vec3(0,0,1);vec2 u=q/max(r,1e-3);vec3 al=vec3(.010,.0095,.009);
 if(!side){float b=smoothstep(1.28,1.7,r);n=normalize(vec3(u*(b*1.3-.35*smoothstep(1.15,.75,r)*smoothstep(.5,.72,r)),1.));if(r<.48){float sl=abs(dot(q,vec2(cos(rot),sin(rot))));vec3 o=alu(q,rot,V,P,sh,normalize(vec3(u*smoothstep(.36,.48,r)*.9,1.)),1.)*vec3(1.35,.98,.50);return o*(sl<.065?.12:1.)*mix(.4,1.,smoothstep(.49,.44,r));}}
 else{float a=atan(q.y,q.x)-rot;n=normalize(vec3(u,0.)+vec3(-u.y,u.x,0.)*.5*sin(a*36.));}
 vec3 L,L2;vec3 E=lamp(P,n,L)*sh,E2=redl(P,n,L2);vec3 H=normalize(L+V),H2=normalize(L2+V);float f=.04+.5*pow(1.-sat(dot(n,V)),5.);return al*(E+E2+.03)+LC*cone(P)*sh*(.85*pow(sat(dot(n,H)),90.)+.05*pow(sat(dot(n,H)),9.))+E2*.5*pow(sat(dot(n,H2)),30.)+room(reflect(-V,n))*f;}
vec3 steel(vec3 n,vec3 V,vec3 P,float sh,bool top,vec2 q){
 vec3 L,L2;vec3 E=lamp(P,n,L)*sh,E2=redl(P,n,L2);
 if(top){float r=length(q);return alu(q,0.,V,P,sh,n,.8)*mix(.45,1.,smoothstep(0.,.05,abs(r-.45)));}
 vec3 r=reflect(-V,n);vec3 c=room(r)*vec3(.80,.79,.77)*mix(.35,1.,sh);c+=vec3(.5)*(E*.14+E2*.55);float o=smoothstep(.0,.35,P.z);return c*mix(.35,1.,o)*mix(.5,1.,smoothstep(1.46,1.38,P.z)+step(1.46,P.z));}
vec3 tapeC(vec2 q,vec3 n,vec3 V,vec3 P,float sh,float side){
 float s=q.x,z=q.y,g=s-uRun;vec3 L,L2;vec3 E=lamp(P,n,L)*sh,E2=redl(P,n,L2);
 float wh=smoothstep(uBd-.02,uBd+.02,s);vec3 ox=uSt*(.92+.10*n2(vec2(g*.7,z*9.)));
 /* leader: printed every 1.9 cm so you can judge its speed by eye */
 float tk=smoothstep(.11,.06,abs(fract(g/1.9)-.5)*1.9)*step(z,.46);tk*=1.;vec3 ld=mix(vec3(.80,.755,.645),vec3(.05,.05,.055),tk*.85);
 vec3 al=mix(ox,ld,wh);
 if(uSpl>0.){float d=abs(s-uSpl+(z-.63)*.9);al=mix(al,vec3(.86,.83,.74),step(abs(s-uSpl),1.1)*.9);al*=mix(.25,1.,smoothstep(.0,.05,d));}
 vec3 T=vec3(-n.y,n.x,0.);vec3 H=normalize(L+V);float ht=dot(H,T)+.05*(n2(vec2(g*.35,z*1.2))-.5),hz=H.z-.35;float gl=mix(uGls*.22,.10,wh);
 vec3 c=al*(E*.78+E2+vec3(.17,.165,.14)*(.65+.35*smoothstep(0.,W,z))+vec3(.75,.55,.38)*uLift*.6*step(1.6,P.z)*cone(P));c+=gl*LC*cone(P)*sh*exp(-ht*ht/.02)*exp(-hz*hz/.2);c+=gl*2.*room(reflect(-V,n))*(.4+pow(1.-sat(dot(n,V)),3.));
 /* thin base lets a little lamp light through from behind */
 vec3 Lb=normalize(LP-P);c+=al*LC*cone(P)*mix(.10,.20,wh)*sat(-dot(n,Lb))*sh;
 c*=mix(.72,1.,smoothstep(0.,.10,z)*smoothstep(W,W-.06,z)+step(W-.05,z)*.6);c+=step(W-.055,z)*(al*.5+.03)*LC*cone(P)*(.35+.65*sh)*.8;return c;}
vec3 enamel(vec3 p,vec3 n,vec3 V,float sh,float ao,float smooth_){ /* stove enamel: sprayed, so it sets with a faint orange peel */
 vec2 e=vec2(.05,0.);vec2 u=p.xy;if(smooth_>1.)u=p.xz*1.3;vec2 k=u*2.6;float h=n2(k),peel=.055*min(smooth_,1.);vec2 g=vec2(h-n2(k+vec2(.13,0.)),h-n2(k+vec2(0.,.13)));g+=.6*vec2(n2(k*2.3)-n2(k*2.3+vec2(.2,0.)),n2(k*2.3)-n2(k*2.3+vec2(0.,.2)));
 vec3 N=normalize(n+vec3(g*peel*2.2,0.));vec3 al=vec3(.018,.066,.047);vec3 L,L2;vec3 E=lamp(p,N,L)*sh,E2=redl(p,N,L2);
 vec3 c=al*(E+vec3(.060,.072,.078)*ao)+vec3(.030,.012,.010)*E2*1.6+al*E2*2.2;vec3 H=normalize(L+V);float nh=sat(dot(N,H));c+=LC*cone(p)*sh*(.035*pow(nh,50.)+.010*pow(nh,8.));vec3 H2=normalize(L2+V);c+=E2*.10*pow(sat(dot(N,H2)),40.);return c;}
vec3 surf(vec3 p,vec3 rd,float m,vec3 n,vec2 q,float side,float j,bool full){
 vec3 V=-rd;float sh=full&&m<10.9?shade(p,n,j):.7;vec3 c=vec3(0.);int k=int(m+.01);bool sd=fract(m+.01)>.4;
 if(k==1||k==2){bool A=k==1;float R=A?uPk:uTk,rot=A?uRo:uRh;
  if(!sd){float r=length(q);c=r<HR?hub(q,rot,V,rd,p,sh):wound(q,rot,R,V,p,sh,uSt,A);}
  else if(!A&&uTk<HR+.004)c=steel(n,V,p,sh,false,q)*.7;
  else{ /* the outside turn of the pack */vec3 L,L2;vec3 E=lamp(p,n,L)*sh,E2=redl(p,n,L2);float z=(p.z-Z0)/W;vec3 H=normalize(L+V);vec3 T=vec3(-n.y,n.x,0.);float ht=dot(H,T);float wh=A?(uTip>0.&&uBd<.5?1.:0.):1.;vec3 al=mix(uSt,vec3(.78,.74,.63),A?sat(1.-smoothstep(-.5,.5,uBd)):0.);c=al*(E*.8+E2+.03)+uGls*.14*LC*cone(p)*sh*exp(-ht*ht/.01)+uGls*.35*room(reflect(rd,n))*.4;c*=mix(.35,1.,smoothstep(-.02,.22,z));}}
 else if(k==4)c=tapeC(q,n,V,p,sh,side);
 else if(k==5)c=steel(n,V,p,sh,!sd,q);
 else if(k==6)c=knob(sd?vec2(cos(q.x),sin(q.x))*1.7:q,p.x<0.?uRo:uRh,V,p,sh,sd);
 else if(k==7){ /* mu-metal head covers: matt nickel, polished where the tape rubs */
  float gap=min(abs(p.x-HX.x),min(abs(p.x-HX.y),abs(p.x+3.1)));vec2 sc=vec2(p.x<-1.5?p.x+3.1:p.x<3.?p.x-HX.x:p.x-HX.y,p.y+10.85);vec3 L,L2;vec3 E=lamp(p,n,L)*sh,E2=redl(p,n,L2);vec3 H=normalize(L+V);float nh=sat(dot(n,H));c=vec3(.30,.285,.255)*(E*.34+E2*.5+.028)+vec3(.62,.57,.49)*LC*cone(p)*sh*(.55*pow(nh,26.)+.10*pow(nh,5.))+vec3(.5,.47,.42)*room(reflect(rd,n))*.5+.25*E2*pow(sat(dot(n,normalize(L2+V))),18.);if(n.y<-.5)c*=mix(.08,1.,smoothstep(.012,.035,gap));if(n.z>.9){float l=length(sc);c*=mix(.35,1.,smoothstep(.0,.035,abs(l-.27)));if(l<.25)c*=abs(sc.x*.8+sc.y*.6)<.045?.12:1.12;}}
 else if(k==8){vec3 L,L2;vec3 E=lamp(p,n,L)*sh,E2=redl(p,n,L2);vec3 H=normalize(L+V);c=vec3(.012,.013,.013)*(E+E2+.05)+LC*cone(p)*sh*.10*pow(sat(dot(n,H)),16.);}
 else if(k==9){vec3 L,L2;vec3 E=lamp(p,n,L)*sh,E2=redl(p,n,L2);float r=length(q);if(!sd)n=normalize(vec3(q/max(r,1e-3)*smoothstep(1.2,1.35,r)*.9,1.));vec3 H=normalize(L+V);c=vec3(.017,.016,.016)*(E+E2+.04)+LC*cone(p)*sh*.045*pow(sat(dot(n,H)),7.);if(!sd)c*=mix(.5,1.,smoothstep(.62,.72,r));}
 else if(k==10){vec3 L,L2;vec3 E=lamp(p,n,L)*sh,E2=redl(p,n,L2);vec3 L3=normalize(LP-p);c=vec3(.82,.77,.66)*(E*.8+E2+.17+LC*cone(p)*.42*sat(-dot(n,L3))*sh);}
 else if(k==11){ /* red jewel: dark glass until there is sound on the tape */
  float f=.04+.9*pow(1.-sat(dot(n,V)),4.);float fc=max(abs(sin(atan(n.y,n.x)*6.)),0.);vec3 b=vec3(.10,.004,.003)*(.4+.6*sat(n.z));float core=pow(sat(dot(n,V)),1.6);vec2 fq=q*3.1;float fac=.82+.18*cos(fq.x*3.)*cos(fq.y*3.);c=b*(.25+.5*sat(dot(n,normalize(LP))))+vec3(1.,.035,.012)*uRed*(.9+3.2*core)*fac+vec3(1.,.30,.10)*uRed*2.1*pow(core,9.);c+=room(reflect(rd,n))*f;}
 else if(k==12){vec3 L;vec3 E=lamp(p,n,L)*sh;float l=length(q);c=alu(q,0.,V,p,sh,vec3(0,0,1),.42);c=mix(c,vec3(.03),smoothstep(.34,.30,l));}
 return c;}
vec3 deck(vec3 ro,vec3 rd,float j){
 float t=-ro.z/rd.z;vec3 p=ro+rd*t;vec3 n=vec3(0,0,1);float sh=shade(p,n,j);
 /* contact: how much sky each standing thing hides from the paint */
 float dA=length(p.xy-cA)-uPk,dB=length(p.xy-cB)-uTk;float ao=1.-.62*exp(-max(dA,0.)*.85)-.50*exp(-max(dB,0.)*1.);
 {vec2 b=abs(p.xy-vec2(1.2,-10.5))-vec2(6.1,1.75);ao*=1.-.5*exp(-length(max(b,0.))*1.3);ao*=1.-.45*exp(-max(length(p.xy-uGl)-1.1,0.)*1.6);ao*=1.-.45*exp(-max(length(p.xy-cG)-1.1,0.)*1.6);ao*=1.-.4*exp(-max(length(p.xy-cP())-1.35,0.)*1.6);}
 vec3 c=enamel(p,n,-rd,sh,max(ao,.1),1.);
 {float l=length(p.xy-cL);c*=mix(.4,1.,smoothstep(1.35,1.8,l));}
 /* gloss: the paint mirrors what stands on it */
 vec2 k=p.xy*2.6;vec3 N=normalize(vec3((n2(k)-.5)*.018+(h2(gl_FragCoord.xy+mod(uFr,16.))-.5)*.02,(n2(k+9.)-.5)*.018,1.));vec3 r=reflect(rd,N);float f=.035+.965*pow(1.-sat(-dot(rd,N)),5.);hT=60.;trace(p+vec3(0,0,.01),r,false);
 gMir=1.;vec3 rc=hM<0.?room(r)*.6:surf(p+r*hT,r,hM,hN,hQ,hS,j,false);gMir=0.;return c+min(rc,vec3(1.6))*f*1.05;}
/* ---- the control wing: the same enamelled sheet, folded up to face you. Lengths here are CSS pixels. ---- */
float rr(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec2 rn(vec2 p,vec2 b,float r){vec2 e=vec2(.5,0.);return normalize(vec2(rr(p+e.xy,b,r)-rr(p-e.xy,b,r),rr(p+e.yx,b,r)-rr(p-e.yx,b,r))+1e-6);}
vec3 wing(vec2 q,float e,vec3 P,vec3 rd,vec3 X,vec3 U,vec3 F){
 float k=uWg.w,px=.7/k;vec3 n=-F;float roll=sat(1.-e/20.);vec2 od=uWg.z>.5?vec2(-1.,0.):vec2(0.,1.);{float a=roll*roll*1.35;n=normalize(-F*cos(a)+(X*od.x+U*od.y)*sin(a));}
 vec3 L;vec3 E=lamp(P,-F,L);vec3 l=vec3(dot(L,X),dot(L,U),dot(L,-F));vec2 sd=-l.xy/max(l.z,.35);sd=normalize(sd)*min(length(sd),1.5);float lum=.55+.45*cone(P);
 vec3 N=n;vec3 c=enamel(P,N,-rd,1.,1.,1.6);c=c*1.15+vec3(.018,.066,.047)*1.75*lum*vec3(1.,.95,.88)+vec3(.9,.8,.62)*.10*lum*pow(roll,1.5)*(1.-roll)*3.;
 c*=mix(.55,1.,smoothstep(0.,7.,e));
 vec3 key=vec3(1.,.86,.66)*1.5*lum,amb=vec3(.10,.11,.11);
 /* rack */
 {vec4 b=uRk/k;vec2 p=q-b.xy,h=b.zw+9.;float d=rr(p,h,9.);float m=smoothstep(px,-px,d);c*=1.-.25*exp(-max(d,0.)*.22)*step(0.,d);
  float lit=smoothstep(-2.,10.,-rr(p-sd*13.,h,9.));vec3 f=vec3(.010,.034,.025)*(key*lit*.8+amb*1.2);vec2 g=rn(p,h,9.);f+=vec3(.05,.12,.09)*sat(dot(g,-sd))*smoothstep(-4.,0.,d)*.0;c=mix(c,f,m);
  for(int i=0;i<3;i++){vec4 x=uBx[i]/k;float sl=i==0?uSel.x:i==1?uSel.y:uSel.z;vec2 t=q-x.xy,hb=x.zw*(1.+vec2(.030,.075)*sl);float lift=mix(3.,20.,sl);
   float ds=rr(t-sd*lift*.75,hb,5.);c*=mix(1.,.32,smoothstep(mix(3.,12.,sl),mix(-3.,-9.,sl),ds)*m+smoothstep(12.,-9.,ds)*(1.-m)*sl);
   float db=rr(t,hb,5.);float mb=smoothstep(px,-px,db);if(mb>0.){vec2 g2=rn(t,hb,5.);float ed=smoothstep(-6.,0.,db);vec3 al=i==0?vec3(.135,.048,.026):i==1?vec3(.030,.027,.025):vec3(.265,.125,.034);
     /* paper wrapped over board: fibres, and a paper band in the leader colour of that tape */
     float fb=n2(vec2(q.x*.07+q.y*.4,q.y*1.1))*.5+n2(q*.9+9.)*.5;al*=1.+.10*(fb-.5);float bx=t.x-(hb.x-30.);vec3 bd=i==0?vec3(.40,.54,.58):i==1?vec3(.70,.42,.06):vec3(.80,.74,.60);float band=smoothstep(px,-px,abs(bx)-5.);al=mix(al,bd*(.92+.16*fb),band);
     float li=mix(.62,1.18,sl);vec3 b3=al*(key*li*(1.+.9*ed*dot(g2,-normalize(sd)))+amb);b3+=vec3(.05,.042,.034)*ed*sat(dot(g2,-normalize(sd)))*li;b3*=mix(.55,1.,smoothstep(0.,-1.6,db));c=mix(c,b3,mb);}}}
 /* timed leader, drawn through two slots */
 {vec4 b=uTp/k;vec2 p=q-b.xy+vec2(0.,3.);vec2 h=vec2(b.z+9.,b.w+5.);float ds=rr(p,vec2(h.x+3.,h.y+4.),3.);c*=1.-.35*exp(-max(ds,0.)*.2)*step(0.,ds);float dd=abs(p.y)-h.y;
  float ms=smoothstep(px,-px,max(abs(abs(p.x)-h.x)-3.,abs(p.y)-h.y-4.));
  float shd=smoothstep(6.,-5.,abs(p.y-sd.y*6.)-h.y)*step(abs(p.x),h.x);c*=1.-.45*shd;float m=smoothstep(px,-px,max(dd,abs(p.x)-h.x));
  float bow=smoothstep(60.,0.,h.x-abs(p.x));vec3 t=vec3(.88,.83,.71)*(key*1.02+amb)*mix(1.,.34,bow*bow)*(1.-.10*smoothstep(h.y-5.,h.y,abs(p.y)));c=mix(c,t,m);c=mix(c,vec3(.004,.007,.006),ms);}
 /* loop switch: two cut ends and the splice that joins them */
 {vec4 b=uSw/k;vec2 p=q-b.xy;float d=rr(p,b.zw,7.);c*=1.-.22*exp(-max(d,0.)*.25)*step(0.,d);float m=smoothstep(px,-px,d);float lit=smoothstep(-1.,8.,-rr(p-sd*9.,b.zw,7.));vec3 f=vec3(.008,.024,.018)*(key*lit+amb);
  float th=15.,jx=b.z-38.,cut=p.x-jx+p.y*.55,gp=mix(20.,0.,uSplice);float dl=max(abs(p.y)-th,cut+.6),dr=max(abs(p.y)-th,-(cut-gp-.6));float dt=min(dl,dr);
  float ds=min(max(abs(p.y-sd.y*4.)-th,cut-sd.x*4.),max(abs(p.y-sd.y*4.)-th,-(cut-sd.x*4.-gp)));f*=mix(1.,.35,smoothstep(3.,-3.,ds));
  vec3 tp=uSt*1.15*(key*1.1+amb)+.05*uGls*key*exp(-pow((p.y-5.)/6.,2.));tp*=mix(.5,1.,smoothstep(0.,1.5,th-abs(p.y)));f=mix(f,tp,smoothstep(px,-px,dt));
  vec2 w=p-vec2(mix(-b.z+26.,jx,uSplice),0.);vec2 wh=vec2(17.,20.);float lf=3.+9.*(4.*uSplice*(1.-uSplice));f*=mix(1.,.40,smoothstep(4.,-4.,rr(w-sd*lf,wh,2.)));float dw=rr(w,wh,2.);vec3 wc=vec3(.86,.83,.75)*(key*.80+amb)*(.96+.08*n2(q*.8));wc*=mix(.75,1.,smoothstep(0.,-1.5,dw));wc*=1.-.5*smoothstep(1.2,.4,abs(abs(w.x)-6.))*step(abs(w.y),9.);f=mix(f,wc,smoothstep(px,-px,dw));c=mix(c,f,m);}
 /* the key: a translucent cap with a lamp under it; it latches down */
 {vec4 b=uBt/k;vec2 p=q-b.xy;float up=1.-clamp(uKey,-.3,1.2);vec2 ho=b.zw+5.;float d0=rr(p,ho,12.);c*=1.-.28*exp(-max(d0,0.)*.15)*step(0.,d0);c+=vec3(1.,.10,.04)*uLit*.16*exp(-max(d0,0.)*.030)*step(0.,d0);c=mix(c,vec3(.004,.006,.006)+vec3(.30,.02,.008)*uLit,smoothstep(px,-px,d0));
  float lift=1.+9.*up;float ds=rr(p-sd*lift,b.zw,8.);c*=mix(1.,.40,smoothstep(1.+lift*.5,-lift*.5,ds)*(1.-.6*uLit));
  float d=rr(p,b.zw,8.);float m=smoothstep(px,-px,d);if(m>0.){vec2 g=rn(p,b.zw,8.);float ed=smoothstep(-9.,0.,d);vec2 u=p/b.zw;vec3 iv=vec3(.82,.735,.57);vec3 t=iv*(key*1.0*(1.+.8*ed*dot(g,-normalize(sd)))+amb)*(1.-.16*clamp(uKey,0.,1.));t+=vec3(.10)*exp(-pow((p.y-b.w*.62)/5.,2.))*smoothstep(1.,.8,abs(u.x))*.5;
   float bulb=.62+.38*exp(-dot(u*vec2(1.5,.7),u*vec2(1.5,.7)));vec3 g2=vec3(1.30,.130,.040)*bulb*1.2+iv*.05;t=mix(t,g2*(1.-.30*ed),uLit);t*=mix(.6,1.,smoothstep(0.,-1.5,d));c=mix(c,t,m);}}
 return c;}
vec3 look(vec2 fc,float j,out float m){
 vec2 s=(fc-uO)/uCam.w;vec3 F=vec3(0.,uCam.x,-uCam.y),U=vec3(0.,uCam.y,uCam.x),ro=vec3(uTg,0.)-F*uCam.z,rd=normalize(F+vec3(1,0,0)*s.x+U*s.y);
 float e=uWg.z>.5?(fc.x-uWg.x)/uWg.w:(uWg.y-fc.y)/uWg.w;m=-2.;
 if(e>0.)return wing(fc/uWg.w,e,ro+rd*(82./dot(rd,F)),rd,vec3(1,0,0),U,F);
 hT=400.;trace(ro,rd,false);m=hM;gSoft=m==1.||m==2.||m==4.?1.5:3.0;vec3 c=m<0.?deck(ro,rd,j):surf(ro+rd*hT,rd,m,hN,hQ,hS,j,true);
 return min(c,vec3(30.))*mix(.34,1.,smoothstep(1.,-22.,e)*.7+.3*smoothstep(0.,-60.,e));}
void main(){
 float j=ign(gl_FragCoord.xy+5.588238*mod(uFr,64.)),m,A=uA;vec3 col=look(gl_FragCoord.xy+uJ,j,m);
 if(m<-1.5&&uMv>.5)A=max(A,.6); /* the wing has no noise to average, so its controls never lag */
 /* what turns needs fresh frames, and where a paper slip passes it needs more samples as well */
 if(uFl>.5&&m>-2.){bool tn=m==1.||m==2.||m==6.||m==10.;if(tn||m==4.)A=max(A,uMo.z>.5?.28:.15);
  vec2 s=(gl_FragCoord.xy-uO)/uCam.w;vec3 F=vec3(0.,uCam.x,-uCam.y),U=vec3(0.,uCam.y,uCam.x),ro=vec3(uTg,0.)-F*uCam.z,rd=F+vec3(1,0,0)*s.x+U*s.y;vec2 q=ro.xy+rd.xy*(ZT-ro.z)/rd.z-cA;float nr=0.;if(tn&&(dot(q,q)<HR*HR||dot(q+cA-cB,q+cA-cB)<HR*HR))nr=.8;
  for(int i=0;i<3;i++)if(uFg[i].x>.5&&length(q-vec2(cos(uFg[i].y),sin(uFg[i].y))*uFg[i].x-vec2(0.,.5))<2.2+uMo.w*5.)nr=1.;vec2 qd=q+cA;if(uMo.z>.5&&length(qd-uMo.xy-vec2(0.,-.8))<3.6+uMo.w*4.)nr=1.;if(uMo.z>1.5||uMo.z<-.5)if(abs(length(q)-uPk)<3.)A=max(A,.45);
  if(nr>.5){A=nr>.9?.85:.6;float m2;col+=look(gl_FragCoord.xy+vec2(-uJ.y,uJ.x),fract(j+.33),m2)+look(gl_FragCoord.xy-uJ,fract(j+.66),m2)+look(gl_FragCoord.xy+vec2(uJ.y,-uJ.x),fract(j+.5),m2);col*=.25;}}
 vec3 pv=texelFetch(uPrev,ivec2(gl_FragCoord.xy),0).rgb;o=vec4(mix(pv,min(col,vec3(40.)),A),1.);
}
