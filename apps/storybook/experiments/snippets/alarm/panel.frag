uniform float uMv,uKa,uEa,uTg,uBt,uNd,uAm,uLg,uStop;uniform vec2 uW,uK,uE,uTc,uL;uniform vec4 uB,uG,uD,uP;uniform vec3 uLc;uniform sampler2D uDial;
const float TL=.30;const vec3 KL=vec3(-.46,.62,.78);
vec3 sky(vec3 d){
 float y=d.y*.8+d.z*.12;vec3 up=mix(vec3(.66,.67,.66),vec3(.36,.42,.49),sat(y*1.1)),gd=mix(vec3(.15,.16,.125),vec3(.045,.05,.035),sat(-y*1.6));
 vec3 c=mix(gd,up,smoothstep(-.05,.07,y+.03*sin(d.x*5.+1.)));c+=vec3(3.1,2.85,2.45)*card(d,vec3(-1.7,2.5,2.1),vec3(1.1,0.,.7),vec3(-.2,.6,-.75),.45);
 c+=vec3(.55,.60,.66)*card(d,vec3(1.8,1.2,2.6),vec3(.8,0.,-.5),vec3(0.,.8,-.3),.6);return c;}
float rr(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float ex(float d,float z,float h,float r){vec2 w=vec2(d+r,abs(z-h*.5)-h*.5+r);return min(max(w.x,w.y),0.)+length(max(w,0.))-r;}
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
float knob(vec3 p){p.xy=rot(p.xy,uKa);float r=length(p.xy),a=atan(p.y,p.x);float f=pow(.5+.5*cos(a*14.),.6);
 float d=ex(r-.60,p.z,.11,.028);d=smin(d,ex(r-(.455-.028*f*smoothstep(.06,.16,p.z)-.10*(p.z-.1)),p.z,.46,.045),.035);
 float g=max(abs(r-.302)-.006,.455-p.z);d=max(d,-(length(vec2(r-.302,p.z-.462))-.013));return d*.85;}
float enc(vec3 p){p.xy=rot(p.xy,uEa);float r=length(p.xy),a=atan(p.y,p.x);float kn=.5+.5*cos(a*96.);float band=smoothstep(.055,.085,p.z)*smoothstep(.29,.26,p.z);
 float d=ex(r-.80+.012*kn*band,p.z,.36,.035);vec3 q=p-vec3(0.,.50,.505);d=-smin(-d,length(q)-.215,.02);return d*.8;}
float hex(vec2 p,float r){p=abs(p);return max(dot(p,vec2(.8660254,.5)),p.y)-r;}
float tog(vec3 p,out float m){
 float d=ex(hex(p.yx,.225),p.z,.085,.018);d=max(d,length(p-vec3(0.,0.,-.17))-.335);d=min(d,ex(length(p.xy)-.265,p.z,.022,.008));float b=ex(length(p.xy)-.135+.006*sin(p.z*190.),p.z,.15,.02);d=min(d,b);m=0.;
 float a=uTg*.60-.29;/* -.29 is the camera tilt, so on and off look equally long */vec3 dir=vec3(0.,sin(a),cos(a)),q=p-vec3(0.,0.,.08);float h=clamp(dot(q,dir)/.66,0.,1.);float w=mix(.050,.088,smoothstep(.0,1.,h));float l=length(q-dir*h*.66)-w;if(l<d)m=1.;return min(d,l)*.9;}
float btn(vec3 p){float h=.27-uBt;vec2 q=p.xy;float d=ex(rr(q,uB.zw,.15),p.z,h,.045);return d;}
float lamp(vec3 p){float r=length(p.xy);float ring=length(vec2(r-.165,p.z-.015))-.034;return min(ring,length(p-vec3(0.,0.,-.035))-.155);}
float screw(vec3 p,float a){float r=length(p.xy);float d=ex(r-.098,p.z,.050,.018);p.xy=rot(p.xy,a);d=max(d,-max(hex(p.xy,.047),.012-p.z));return d;}
int id;vec2 cc;float sa;
float obj(vec3 p){vec3 q=p-vec3(cc,0.);float m;if(id==1)return knob(q);if(id==2)return enc(q);if(id==3)return tog(q,m);if(id==4)return btn(q);if(id==5)return lamp(q);if(id==6)return screw(q,sa);return 1e3;}
vec3 spun(vec3 rd,vec2 q,float tilt,float j){vec2 r=normalize(q+1e-5);vec3 c=vec3(0.);for(int i=0;i<9;i++){float k=((float(i)+j)/9.-.5)*1.15;vec3 n=normalize(vec3(r*(k+tilt),1.));c+=sky(reflect(rd,n));}float g=n2(vec2(length(q)*210.,3.))*.6+n2(vec2(length(q)*520.,9.))*.4;return c/9.*(.80+.34*g);}
float inset(vec2 q,vec4 w,float r){return rr(q-w.xy,w.zw,r);}
void main(){
 float u=uV.z;vec2 s=(gl_FragCoord.xy+uJ-.5*uR)/u;float j=ign(gl_FragCoord.xy+5.588238*mod(uFr,64.));
 vec3 L=normalize(KL);float a1=fract(j*7.13+uFr*.618),a2=j*2.*PI;L=normalize(L+.10*(1.-uMv)*sqrt(a1)*vec3(cos(a2),sin(a2),0.));
 vec3 rd=normalize(vec3(0.,TL,-1.));vec2 q=s; /* q: where the ray meets the plate */
 id=0;cc=vec2(0.);sa=0.;float R=0.;
 vec2 corner=sign(q)*(uW-.27);
 if(length(q-corner)<.16){id=6;cc=corner;sa=corner.x*1.7+corner.y;}else if(abs(q.x-uB.x)<uB.z+.03&&abs(q.y-uB.y)<uB.w+.03){id=4;cc=uB.xy;}
 else if(length(q-uL)<.30){id=5;cc=uL;}else if(length(q-uK-vec2(.1,-.06))<1.12){id=1;cc=uK;R=.62;}else if(length(q-uE-vec2(.1,-.06))<1.16){id=2;cc=uE;R=.82;}else if(abs(q.x-uTc.x-.14)<.66&&abs(q.y-uTc.y+.10)<1.12){id=3;cc=uTc;R=.5;}
 else if(abs(q.x-uB.x-.06)<uB.z+.30&&abs(q.y-uB.y+.10)<uB.w+.34){id=4;cc=uB.xy;}
 else{vec2 c=uW-.27;vec2 g=sign(q)*c;if(length(q-g)<.24){id=6;cc=g;sa=g.x*1.7+g.y;}}
 vec3 key=vec3(1.62,1.54,1.42),amb=vec3(.40,.43,.47),col;float t=-1.;
 if(id>0){float zt=.84;vec3 ro=vec3(q,0.)-rd*zt/(-rd.z)*1.;float T=0.;for(int i=0;i<72;i++){vec3 p=ro+rd*T;if(p.z<0.)break;float d=obj(p);if(d<.0009){t=T;break;}T+=d*.92;}
  if(t>=0.){vec3 p=ro+rd*t;vec2 e=vec2(.0016,-.0016);vec3 n=normalize(e.xyy*obj(p+e.xyy)+e.yyx*obj(p+e.yyx)+e.yxy*obj(p+e.yxy)+e.xxx*obj(p+e.xxx));vec3 w=p-vec3(cc,0.);
   float sh=1.,tt=.03;for(int i=0;i<18;i++){float d=obj(p+n*.01+L*tt);sh=min(sh,9.*d/tt);tt+=clamp(d,.02,.12);if(sh<.01||tt>1.)break;}sh=sat(sh);
   float ao=1.;for(int i=1;i<4;i++){float h=.05*float(i);ao-=(h-min(obj(p+n*h),p.z+h*n.z))*(1.5/float(i));}ao=sat(ao);
   float nl=max(dot(n,L),0.);vec3 rf=reflect(rd,n);float fr=pow(1.-sat(-dot(rd,n)),5.);vec3 df=key*nl*sh+amb*ao*(.65+.35*n.y);
   if(id==1){vec2 k=rot(w.xy,uKa);float r=length(k);bool cap=r<.298&&w.z>.42;
    if(cap){col=spun(rd,w.xy,-.05,j)*vec3(.86,.865,.87)*mix(.5,1.,ao);}
    else{vec3 al=vec3(.017,.018,.020);float ln=smoothstep(.020,.013,abs(k.x))*step(0.,k.y)*smoothstep(.300,.312,r);al=mix(al,vec3(.86,.85,.80),ln*step(.5,n.z+.3));col=al*df+sky(normalize(rf+.10*n))*(.042+.85*fr)*ao*1.05;col+=key*.10*pow(sat(dot(rf,L)),22.)*sh;}}
   else if(id==2){bool top=n.z>.93;vec2 k=rot(w.xy,uEa);bool dim=length(k-vec2(0.,.50))<.205;
    if(top&&!dim)col=spun(rd,w.xy,0.,j)*vec3(.84,.85,.86);else{vec3 c=sky(rf)*.55+sky(normalize(rf+vec3(.25,.1,0.)))*.25+sky(normalize(rf-vec3(.25,.1,0.)))*.2;col=c*vec3(.80,.81,.82)*mix(.30,1.,ao)*mix(.62,1.,sh);}}
   else if(id==3){float m;tog(w,m);vec3 c=m>.5?sky(rf):sky(rf)*.6+sky(normalize(rf+vec3(.2,.2,0.)))*.4;col=c*(m>.5?vec3(.93,.935,.95):vec3(.70,.69,.66))*mix(.22,1.,ao)*mix(.60,1.,sh);}
   else if(id==4){vec3 nn=normalize(n+vec3(w.xy/uB.zw*vec2(-.05,-.10),0.)*step(.9,n.z)+.012*(vec3(n2(w.xy*70.),n2(w.xy*70.+9.),0.)-.5));vec3 al=mix(vec3(.86,.145,.018),vec3(.70,.105,.012),uLg*.5);col=al*(key*max(dot(nn,L),0.)*sh+amb*ao*.8)*1.05+sky(normalize(reflect(rd,nn)+.16*nn))*(.040+.6*fr)*ao;col+=key*.16*pow(sat(dot(reflect(rd,nn),L)),16.)*sh;}
   else if(id==5){float r=length(w.xy);if(r>.146){col=sky(rf)*vec3(.80,.81,.82)*ao;}else{float a=atan(w.y,w.x);float f=floor(a/(PI/6.)+.5)*PI/6.,rg=floor(r/.05);vec3 fn=normalize(n+.22*vec3(cos(f+rg*.26),sin(f+rg*.26),0.));vec3 rl=reflect(rd,fn);float gl=.35+.65*pow(sat(1.-r/.16),.5);col=uLc*(.05+gl*uLg+.10*sky(refract(rd,fn,.66)*vec3(1.,1.,-1.)))+uLc*uLg*1.6*pow(sat(1.-r/.13),2.)+sky(rl)*(.05+.7*fr);}}
   else{col=sky(normalize(rf+.05))*vec3(.62,.63,.64)*mix(.12,1.,ao)*mix(.6,1.,sh);}
  }}
 if(t<0.){
  float ed=rr(q,uW,.24);
  /* windows cut into the plate */
  vec4 w=uG;float rad=.10,dp=.17;int k=1;float d=inset(q,uG,.10);float d2=inset(q,uD,.07);if(d2<d){d=d2;w=uD;k=2;rad=.07;dp=.06;}d2=inset(q,uP,.05);if(d2<d){d=d2;w=uP;k=3;rad=.05;dp=.05;}
  if(d<0.){
   vec2 b=q+vec2(0.,TL)*dp;float di=rr(b-w.xy,w.zw,rad);vec2 ls=L.xy/L.z*dp;float sd=rr(b+ls-w.xy,w.zw,rad);float sh=smoothstep(.04,-.07,sd);
   if(di>0.){col=vec3(.028,.030,.032)*(.6+.8*sat((b.y-w.y)*-1.));}
   else if(k==1){vec2 pv0=w.xy+vec2(0.,-w.w-.70);vec2 uv=(b-w.xy)/w.zw*.5+.5;vec3 al=pow(texture(uDial,uv).rgb,vec3(2.2));al*=.965+.05*n2(b*55.);vec2 rv=b-pv0;float rr0=length(rv),an=atan(rv.x,rv.y),R0=2.*w.w+.24;float mir=smoothstep(.006,0.,abs(rr0-R0+.075)-.040)*smoothstep(.004,0.,max(-uAm-an,an-uStop));
    vec2 pv=w.xy+vec2(0.,-w.w-.70);float a=uNd;vec2 nd=rot(b+ls*.55-pv,a);float len=2.*w.w+.70-.34;float ns=abs(nd.x)-mix(.034,.014,sat(nd.y/len));ns=max(ns,nd.y-len);sh*=mix(1.,smoothstep(-.02,.035,ns),.55);
    col=al*(key*L.z*sh*1.02+amb*mix(.55,1.,smoothstep(0.,-.35,di)));
    {float g0=.5+.5*sin(an*5.2+.7)+.18*sin(an*17.);vec3 mc=mix(vec3(.24,.26,.28),vec3(.74,.77,.79),g0)*(.9+.2*smoothstep(-.04,.04,rr0-R0+.075));vec2 md=rot(b+vec2(.012,-.03)-pv,a);mc=mix(mc,vec3(.40,.07,.03),smoothstep(.016,.008,abs(md.x)));col=mix(col,mc*mix(.5,1.,sh),mir);}
    vec2 n2d=rot(q+vec2(0.,TL)*dp*.45-pv,a);float nn=max(abs(n2d.x)-mix(.027,.0105,sat(n2d.y/len)),n2d.y-len),px=.8/u;float na=smoothstep(px,-px,nn);vec3 nc=mix(vec3(.02),vec3(.80,.085,.010),smoothstep(len*.45,len*.452,n2d.y));col=mix(col,nc*(key*L.z*mix(.6,1.,sh)+amb)*(1.+.35*sign(-n2d.x)*smoothstep(0.,.01,abs(n2d.x))),na);
    {vec2 cq=q+vec2(0.,TL)*dp*.40-vec2(w.x,w.y-w.w);float top=.25+.17*exp(-cq.x*cq.x*2.6);float e=top-cq.y;float cv=smoothstep(-px,px,e);float lip=smoothstep(.055,.0,e);
     vec3 cc2=vec3(.020,.021,.023)*(key*.8+amb)+vec3(.016)*n2(cq*150.)+lip*vec3(.20,.205,.21)*(.6+.4*sin(cq.x*1.3+2.));
     vec2 sc=cq-vec2(0.,.215);float sr=length(sc);vec2 sl=rot(sc,.62);if(sr<.088){cc2=mix(vec3(.10),vec3(.50,.51,.52),sat(.5+dot(sc,vec2(-.5,.8))*5.))*(.85+.2*n2(vec2(sr*260.,1.)));cc2*=smoothstep(.088,.076,sr)*.6+.4;cc2=mix(cc2,vec3(.02),smoothstep(.014,.008,abs(sl.x)));}else cc2*=mix(.45,1.,smoothstep(.088,.13,length(sc-vec2(.012,-.02))));
     float cs=smoothstep(.10,0.,-e)*.35*(1.-cv);col*=1.-cs;col=mix(col,cc2,cv);}
    float g=smoothstep(.0,.5,sin((q.x-w.x)*1.05-(q.y-w.y)*.62+1.9));col+=vec3(.055,.060,.066)*g*smoothstep(-1.2,1.1,(q.y-w.y)/w.w)+.012;}
   else if(k==2){col=mix(vec3(.010,.017,.013),vec3(.016,.026,.019),sh);col+=vec3(.030,.034,.036)*smoothstep(-.4,1.,(q.y-w.y)/w.w)*smoothstep(.1,.5,sin((q.x-w.x)*1.6-(q.y-w.y)*1.1+1.4));}
   else col=vec3(.60,.565,.47)*(key*L.z*sh+amb);
  }else{
   /* bead-blasted plate, lit like the things on it */
   float bz=k==1?.075:.045;vec2 gr=normalize(vec2(inset(q+vec2(.004,0.),w,rad)-inset(q-vec2(.004,0.),w,rad),inset(q+vec2(0.,.004),w,rad)-inset(q-vec2(0.,.004),w,rad))+1e-6);
   vec3 n=vec3(0.,0.,1.);vec2 g=vec2(n2(q*88.)-n2(q*88.+vec2(.45,0.)),n2(q*88.+31.)-n2(q*88.+31.+vec2(0.,.45)));n.xy+=g*.055;
   vec3 al=vec3(.530,.522,.478)*(.985+.03*fb2(q*2.));key*=1.10-.045*q.x*.55+.075*q.y*.55;float bl=0.;
   if(d<bz){float x=d/bz;bl=1.;n=normalize(vec3(gr*(x-.5)*2.1,.9));}
   vec2 eg=normalize(vec2(rr(q+vec2(.004,0.),uW,.24)-rr(q-vec2(.004,0.),uW,.24),rr(q+vec2(0.,.004),uW,.24)-rr(q-vec2(0.,.004),uW,.24))+1e-6);float eb=smoothstep(-.075,0.,ed);n=normalize(n+vec3(eg*eb*1.5,0.));
   float sh=1.,ao=1.;if(id>0){vec3 p=vec3(q,0.);float tt=.015+.02*j;for(int i=0;i<34;i++){float dd=obj(p+L*tt);sh=min(sh,6.5*dd/tt);tt+=clamp(dd*.8,.014,.09);if(sh<-.9||tt>1.15)break;}sh=max(sh,-1.);sh=.25*(1.+sh)*(1.+sh)*(2.-sh);for(int i=1;i<5;i++){float h=.055*float(i);ao-=max(h-obj(p+vec3(0.,0.,h)),0.)*(1.5/float(i));}ao=sat(ao);}
   /* printed marks */
   float ink=0.,px=.8/u;vec2 e=q-uE;float er=length(e);if(er<1.06&&er>.9){float a=atan(e.x,e.y)/(PI/30.),i=floor(a+.5);bool M=mod(i,5.)==0.;float wd=abs(a-i)*(PI/30.)*er;ink=max(ink,smoothstep(.0075+px,.0075-px,wd)*step(.925,er)*smoothstep(px,-px,er-(M?1.045:.985)));}
   vec2 kq=q-uK;for(int i=-1;i<2;i++){vec2 m=rot(kq,float(i)*.8727);ink=max(ink,smoothstep(px,-px,max(abs(m.x)-.011,abs(m.y-.735)-.055)));}
   al=mix(al,vec3(.035,.036,.038),ink*.9);
   float nl=max(dot(n,L),0.);col=al*(key*nl*sh+amb*ao*(.8+.2*n.y));vec3 rf=reflect(rd,n);col+=sky(normalize(rf+.22*n))*.035*ao;
   if(bl>.5)col=vec3(.016,.017,.018)*(key*nl+amb)+sky(rf)*.11;
   col+=uLc*uLg*.055*exp(-max(length(q-uL)-.18,0.)*7.)*step(.18,length(q-uL));
  }}
 o=acc(col*.94);}
