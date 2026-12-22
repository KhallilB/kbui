uniform float uMv,uPl,uFd,uNt,uK,uT;uniform vec3 uLd,uSc,uAm;uniform vec4 uPan;uniform float uPr;uniform vec4 uNew[4],uOld[4],uCw;uniform sampler2D uPg,uPn,uGb;
const vec2 HP=vec2(.74,1.);const float PH=-.055,CAM=6.5;
mat2 Rp;vec2 nd,md;float cr;float J;
float rr(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float edge(vec2 q){return smoothstep(.75/uV.z,-.75/uV.z,rr(q,HP,.012));}
float hemE(vec2 q){return smoothstep(.02,-.02,rr(q,HP,.012));}
float ink(sampler2D t,vec2 q){vec2 u=q/HP*.5+.5;float k=textureLod(t,u,max(0.,log2(1480./(2.*uV.z))-.6)).r;return mix(1.-pow(1.-k,2.3),k,uNt);}
/* what changed: light comes through the paper exactly there */
float lit(vec4 r[4],vec2 q){float s=0.;for(int i=0;i<4;i++)s+=uCw[i]*smoothstep(.035,-.02,rr(q-r[i].xy,r[i].zw,.03));return s;}
float ghost(vec2 q){vec2 u=q/HP*.5+.5;return 1.-pow(1.-textureLod(uPg,u,max(0.,log2(1480./(2.*uV.z))-.6)).b,2.3);}
/* the leaf is flat, rolls round a cylinder, then lies flat again upside down: every piece is exact */
vec2 src(vec2 q,float d,float S){return q+nd*(S-d);}
float dst(vec2 q){return dot(q-vec2(HP.x,-HP.y),nd)+uPl;}
vec3 leafT(vec3 P,vec3 L){
 if(uFd<=0.)return vec3(1.);vec3 T=vec3(1.);vec3 tv=mix(vec3(.66,.565,.44),vec3(.20,.21,.26),uNt);
 vec2 q=Rp*P.xy,l=Rp*L.xy;float d=dst(q),dl=dot(l,nd);
 if(P.z<2.*cr-.004&&L.z>0.){float t=(2.*cr-P.z)/L.z;float e=d+dl*t;if(e<=0.){float S=PI*cr-e;T*=mix(vec3(1.),tv,hemE(src(q+l*t,e,S))*uFd);}}
 vec2 o=vec2(d,P.z-cr),v=vec2(dl,L.z);float a=dot(v,v),b=dot(o,v),c=dot(o,o)-cr*cr,h=b*b-a*c;
 if(h>0.&&a>1e-5){h=sqrt(h);for(int i=0;i<2;i++){float t=(-b+(i==0?-h:h))/a;if(t>.006){vec2 w=o+v*t;if(w.x>0.){float S=cr*atan(w.x,-w.y);T*=mix(vec3(1.),tv,hemE(src(q+l*t,w.x,S))*uFd);}}}}
 return T;}
/* window, and two branches outside it that sway on their own */
float gob(vec3 P,vec3 L,vec2 j){
 vec2 g=P.xy+L.xy/L.z*(3.1-P.z)+j;g-=uLd.xy/uLd.z*3.1*.80;float s=sin(.30),c=cos(.30);g=mat2(c,-s,s,c)*g;vec2 u=g/5.6+.5;
 vec2 w=.0045*vec2(sin(uT*.62+g.y*1.1),cos(uT*.47+g.x*.9))+.0020*vec2(sin(uT*1.31+g.y*4.),cos(uT*1.07+g.x*5.));
 float f=textureLod(uGb,u,2.).r,a=textureLod(uGb,u+w,1.2).g,b=textureLod(uGb,u*1.0+w.yx*1.7+vec2(.0,.01),2.5).b;return f*(1.-.94*a)*(1.-.80*b);}
vec3 light(vec3 P,vec3 N,float tr,float soft){
 vec3 s=vec3(0.);for(int i=0;i<5;i++){float a=(float(i)+J)*2.39996+uFr*.7,r=sqrt((float(i)+J)/5.);vec2 k=vec2(cos(a),sin(a))*r;
  vec3 L=normalize(uLd+vec3(k*.055,0.));float nl=dot(N,L);vec3 f=nl>0.?vec3(nl):vec3(1.,.84,.62)*-nl*tr;s+=f*mix(gob(P,uLd,k*.045),.55,soft)*leafT(P+N*.004*sign(nl+1e-4),L);}
 s/=5.;vec3 ao=vec3(0.);for(int i=0;i<3;i++){float a=(float(i)+J)*2.0944+uFr*1.3,r=.35+.6*fract(J*5.3+float(i)*.37);ao+=leafT(P+N*.004,normalize(vec3(cos(a)*r,sin(a)*r,.75)));}
 return uSc*s+uAm*ao/3.*(.72+.28*abs(N.z));}
vec3 vel(vec2 q,float k){float m=fb2(q*3.1+k*7.),f=n2(vec2(q.x*9.+m*3.,q.y*150.))*.5+n2(vec2(q.x*160.,q.y*11.+m*4.)+9.)*.5,g=n2(q*240.);
 return mix(vec3(.905,.872,.800),vec3(.040,.050,.082),uNt)*(.935+.085*m+.035*f+.022*g);}
vec3 inkc(){return mix(vec3(.016,.019,.028),vec3(.74,.70,.60),uNt);}
float glow(vec2 q){return exp(-dot(q*vec2(.95,.72)-vec2(.02,-.10),q*vec2(.95,.72)-vec2(.02,-.10))*1.15);}
void main(){
 vec2 p=(gl_FragCoord.xy+uJ-uV.xy)/uV.z;J=ign(gl_FragCoord.xy+5.588238*mod(uFr,64.));
 float an=.055;Rp=mat2(cos(an),-sin(an),sin(an),cos(an));float al=mix(.74,.13,smoothstep(.35,1.7,uPl));nd=vec2(cos(al),-sin(al));cr=mix(.30,.205,smoothstep(.4,1.5,uPl));
 vec3 ro=vec3(0.,0.,CAM),rd=normalize(vec3(p,-CAM));vec3 up=vec3(0.,0.,1.);
 vec3 bloom=vec3(1.50,.93,.46)*uK;
 /* pale plaster, so the light is the only event */
 float gr=fb2(p*1.15+3.),g2=fb2(mat2(.8,.6,-.6,.8)*p*2.7+gr*2.),g3=n2(p*210.);vec3 al0=mix(vec3(.70,.645,.565),vec3(.80,.755,.685),smoothstep(.25,.75,gr))*(.955+.07*g2+.025*g3);al0=mix(al0,al0*vec3(.20,.23,.31),uNt);
 vec2 q=Rp*p;vec3 Pd=vec3(p,PH);vec3 li=light(Pd,up,0.,.92*smoothstep(-.02,.75,rr(p,vec2(.90,1.12),.1)));
 vec2 sh=p+(uLd.xy+.10*vec2(cos(J*6.28),sin(J*6.28)))/uLd.z*.085;float st=rr(Rp*sh,HP+.03,.03);float ss=smoothstep(-.025,.035,st);
 vec2 sp=p+(uLd.xy+.14*vec2(sin(J*6.28),cos(J*6.28)))/uLd.z*.15;float ps=smoothstep(-.05,.06,rr(sp-uPan.xy,uPan.zw,uPr));
 float co=1.-.38*exp(-max(rr(q,HP+.02,.02),0.)*22.);co*=1.-.22*exp(-max(rr(p-uPan.xy,uPan.zw,uPr),0.)*9.);
 vec3 col=al0*(li-uAm*.0)*mix(.46,1.,min(mix(ss,1.,.72*uK),mix(.35,1.,ps)))*co;
 float hd=max(rr(q,HP+.02,.05),0.);col+=al0*bloom*(.40*exp(-hd*5.)+.24*exp(-hd*1.5))*mix(1.,2.1,uNt);
 /* the stack: lower sheets peek out at their own angles */
 for(int i=4;i>=1;i--){float f=float(i);vec2 o=vec2(.013*sin(f*2.7),.010*cos(f*4.1))*f*.75+vec2(.006,-.007)*f;float a=.011*sin(f*5.3)*1.3;vec2 k=mat2(cos(a),-sin(a),sin(a),cos(a))*(q-o);
  float e=edge(k);if(e>0.){float dk=1.-.30*smoothstep(.06,.0,-rr(q,HP,.012)*0.+max(rr(q-vec2(0.),HP,.01),0.)*-1.+.03);vec3 b=vel(k+f,f);vec3 c=b*li*mix(.80,1.,smoothstep(.0,.022,rr(q-o*.5,HP,.01)))*dk;c+=bloom*b*(.95-.12*f);col=mix(col,c,e);}}
 /* the page below */
 {float e=edge(q);if(e>0.){vec3 b=vel(q,0.);float k=ink(uPn,q);vec3 P=vec3(p,0.);vec3 l0=light(P,up,0.,0.);vec3 c=mix(b,inkc(),k*.992)*l0;c+=bloom*mix(b,vec3(.056,.043,.043),uNt)*glow(q)*(1.-.94*k)*1.1;c+=uNt*k*vec3(.50,.44,.35);c+=vec3(1.25,.66,.18)*b*lit(uOld,q)*(1.-.95*k)*.75;col=mix(col,c,e);}}
 /* the leaf itself, lowest piece first */
 if(uFd>0.){
  float d0=dst(q);vec2 dr=Rp*rd.xy;
  for(int i=0;i<4;i++){
   float t=-1.,S,d;vec3 N=up;bool back=false;vec3 P;vec2 qq;
   if(i==0){if(d0>0.)continue;t=CAM/-rd.z;d=d0;S=d0;P=ro+rd*t;qq=q;}
   else if(i==3){t=(CAM-2.*cr)/-rd.z;P=ro+rd*t;qq=Rp*P.xy;d=dst(qq);if(d>0.)continue;S=PI*cr-d;back=true;}
   else{vec2 r0=Rp*ro.xy;vec2 oo=vec2(dst(r0),CAM-cr),v=vec2(dot(dr,nd),rd.z);float a=dot(v,v),b=dot(oo,v),c=dot(oo,oo)-cr*cr,h=b*b-a*c;if(h<0.)continue;h=sqrt(h);t=(-b+(i==1?h:-h))/a;vec2 w2=oo+v*t;if(w2.x<=0.)continue;
    P=ro+rd*t;qq=Rp*P.xy;d=w2.x;S=cr*atan(w2.x,-w2.y);vec2 nn=w2/cr;N=vec3(nn.x*(nd*Rp),nn.y);back=dot(N,-rd)>0.;if(!back)N=-N;}
   vec2 s0=src(qq,d,S);float e=edge(s0)*uFd;if(e<=0.)continue;
   float k=ink(uPg,s0);vec3 b=vel(s0,3.);float graz=sat(abs(dot(N,rd)));
   vec3 l=light(P,N,.80,0.);vec3 in2=inkc();vec3 body=mix(b,in2,k*(back?.30:.992));
   vec3 c=body*l;float op=mix(i==0?.935:.80,.97,pow(1.-graz,1.5));op=mix(op,max(op,.90),uNt);
   /* what lies beneath still reads through the vellum, softened by the gap */
   float gap=P.z;vec3 thru=col*mix(vec3(.96,.90,.80),vec3(.25,.27,.33),uNt);c=mix(thru*(1.-.93*k*(back?.3:1.)),c,op);
   if(i==0){c+=bloom*mix(b,vec3(.056,.043,.043),uNt)*glow(s0)*(1.-.99*k)*1.35*(1.-.13*ink(uPn,q)*(1.-uNt));}
   else c+=bloom*b*.40*exp(-gap*2.2)*(1.-.5*k);
   if(!back){c+=vec3(1.25,.66,.18)*b*lit(uNew,s0)*(1.-.95*k)*(.75+.5*uK);float g=ghost(s0)*uK;c=mix(c,vec3(.34,.022,.008),g*.97);}
   c+=uNt*k*(back?.08:1.)*vec3(.50,.44,.35);
   /* satin sheen and a bright cut edge */
   vec3 H=normalize(uLd-rd);c+=uSc*.16*pow(sat(dot(N,H)),26.)*mix(1.,.5,uNt)*(1.-.9*k);
   float rim=smoothstep(2.2/uV.z,0.,abs(rr(s0,HP,.012)));c=mix(c,c*1.22+.04*uSc*(1.-uNt),rim*.7);
   col=mix(col,c,e);
  }}
 /* the sheet under the controls */
 {float e=smoothstep(.8/uV.z,-.8/uV.z,rr(p-uPan.xy,uPan.zw,uPr));if(e>0.){vec2 k=p-uPan.xy;vec3 b=vel(k,6.);vec3 l=light(vec3(p,.10),up,0.,.45);vec3 c=mix(col*mix(vec3(.96,.92,.85),vec3(.3,.32,.4),uNt),b*l,.86);c+=bloom*b*.30*exp(-dot(k-vec2(0.,-.1),k-vec2(0.,-.1))*1.1);float rim=smoothstep(2./uV.z,0.,abs(rr(k,uPan.zw,uPr)));c+=rim*.16*uSc*(1.-.7*uNt);col=mix(col,c,e);}}
 o=acc(col);}
