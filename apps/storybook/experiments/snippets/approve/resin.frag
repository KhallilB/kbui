uniform float uMv,uF,uFt,uYaw,uPit,uBob,uSq,uHit,uLab,uT;uniform vec3 uBody,uFilm;uniform sampler2D uSpr,uTxt;
const vec3 HB=vec3(1.42,.80,.33);const float RB=.10,VX=.066,ETA=1.49;
mat3 Mb;vec3 Cb;vec3 sig;
float box(vec3 p){vec3 q=abs(p)-HB+RB;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-RB;}
vec3 nbox(vec3 p){vec3 q=abs(p)-HB+RB;vec3 m=max(q,0.);float l=length(m);if(l>1e-4)return sign(p)*m/l;return q.x>max(q.y,q.z)?vec3(sign(p.x),0,0):q.y>q.z?vec3(0,sign(p.y),0):vec3(0,0,sign(p.z));}
vec2 slab(vec3 ro,vec3 rd,vec3 b){vec3 m=1./rd,n=m*ro,k=abs(m)*b,a=-n-k,c=-n+k;return vec2(max(max(a.x,a.y),a.z),min(min(c.x,c.y),c.z));}
const vec3 BL=vec3(-.50,.95,-.62);
/* colour arrives as a plume of dye, not a wipe */
float dye(vec3 p){
 if(uF<=.001)return 0.;if(uF>=.999)return 1.;
 float s=(p.x*.80+p.y*.35)/1.5;vec3 q=p*1.9+vec3(-uFt*.22,uFt*.05,0.);q+=1.1*(vec3(n3(q+3.),n3(q+11.),n3(q+23.))-.5);
 float w=(fb3(q*1.35)-.44)*1.25,e=mix(-1.75,1.75,uF);return smoothstep(-.10,.42,e-s+w*(1.-.55*smoothstep(.65,1.,uF)));}
float dens(vec3 a,vec3 d,float l,float j){if(uF<=.001)return 0.;if(uF>=.999)return l;float s=0.;for(int i=0;i<9;i++)s+=dye(a+d*l*(float(i)+j)/9.);return s*l/9.;}
vec4 vox(vec2 g){vec2 u=(g+.5)/16.;if(g.x<0.||g.y<0.||g.x>15.||g.y>15.)return vec4(0.);return textureLod(uSpr,u,0.);}
vec3 toS(vec3 p){vec3 q=p-vec3(0.,-.06+uBob,.02);q.y+=.5*16.*VX*uSq;return vec3(q.x/(1.+uSq),q.y/(1.-uSq),q.z);}
vec3 wall(vec3 d){
 vec2 e=d.xy-vec2(.0,-.165);float g=exp(-dot(e,e*vec2(19.,62.)))+.10*exp(-dot(e,e*vec2(3.5,9.)));return vec3(.0035,.004,.0055)+mix(vec3(.150,.168,.205),vec3(.10)+uFilm*.30,uF*.85)*g*smoothstep(.2,-.4,d.z);}
vec3 env(vec3 d){
 vec3 c=wall(d);c+=vec3(6.2,6.5,7.)*card(d,vec3(-.5,3.4,.9),vec3(2.7,0.,.2),vec3(0.,.35,-.75),.10);
 c+=vec3(3.2,3.4,3.8)*card(d,vec3(-4.4,.9,1.2),vec3(.28,0.,.8),vec3(0.,1.7,0.),.14);
 c+=vec3(1.0,1.1,1.35)*card(d,vec3(4.2,.8,-.6),vec3(.10,0.,.9),vec3(0.,1.5,0.),.3);
 c+=vec3(1.5,1.55,1.7)*card(d,vec3(-.2,1.1,-4.),vec3(1.9,0.,0.),vec3(0.,.16,0.),.6);return c;}
vec3 table(vec3 p,vec3 rd,float j){
 vec3 L=normalize(BL);float a=fract(j*7.13+uFr*.618),b=j*2.*PI;L=normalize(L+.17*sqrt(a)*mix(1.,.45,uMv)*vec3(cos(b),0.,sin(b)));
 vec3 o=Mb*(p-Cb),d=Mb*L;vec2 h=slab(o,d,HB);vec3 tr=vec3(1.);
 vec3 key=vec3(2.6,2.7,2.95);
 float w=.05;float l=max(min(h.y,20.)-max(h.x,0.),0.);
 if(h.y>max(h.x,0.)){
  vec3 m=o+d*(max(h.x,0.)+l*.5);float den=uF<=.001?0.:uF>=.999?l:dens(o+d*max(h.x,0.),d,l,.5);
  float rim=smoothstep(0.,.9,l);tr=mix(vec3(1.),exp(-sig*den*.95)*mix(.60,1.25,uF)*.92,rim);
  tr*=1.+1.1*exp(-pow((l-.95)*2.2,2.))*(.7+.6*n2(m.xy*vec2(2.2,3.)+4.)); /* light gathered by the block, loosely */
  float tz=(.02-o.z)/d.z;vec3 s=toS(o+d*tz);vec2 g=s.xy/VX+8.;float k=0.;for(int i=0;i<4;i++){vec2 f=g+vec2(i&1,i>>1)*1.1-.55;k+=vox(floor(f)).a*.25;}tr*=1.-.86*k*rim;
 }
 float pool=exp(-dot(p.xz-vec2(.35,.75),(p.xz-vec2(.35,.75))*vec2(.16,.22)));
 float gr=fb2(p.xz*vec2(7.,60.)),f=n2(p.xz*170.);vec3 al=vec3(.034,.037,.044)*(.82+.28*gr+.12*f);
 vec2 q=abs((Mb*(p-Cb)).xz)-HB.xz+.06;float ds=length(max(q,0.));float ao=mix(.16,1.,smoothstep(-.02,.5,ds));
 vec3 c=al*(key*L.y*tr*pool*1.45+vec3(.10,.11,.13)*ao);
 vec3 rr=reflect(rd,normalize(vec3(.02*(f-.5)+.085*(a-.5),1.,.02*(gr-.5)+.085*(j-.5))));float fr=.035+.6*pow(1.-sat(-rd.y),5.);
 vec3 ob=Mb*(p-Cb),db=Mb*rr;vec2 hb=slab(ob,db,HB);vec3 rf=wall(rr)+.12*env(rr);
 if(hb.y>max(hb.x,0.)){float y=(ob+db*max(hb.x,0.)).y+HB.y;vec3 k=mix(vec3(.10,.115,.14),uFilm*.34+uBody*.4,uF);rf=mix(rf,k,exp(-y*2.6)*.8);}
 return c+rf*fr;}
vec3 world(vec3 ro,vec3 rd,float j){
 if(rd.y<-.004){float t=-ro.y/rd.y;vec3 p=ro+rd*t;float far=smoothstep(.9,5.5,-p.z+.25*abs(p.x));return mix(table(p,rd,j),wall(rd),far);}return env(rd);}
void main(){
 vec2 px=(gl_FragCoord.xy+uJ-uV.xy)/uV.z;float j=ign(gl_FragCoord.xy+5.588238*mod(uFr,64.));
 vec3 ta=vec3(0.,.80,0.),cd=normalize(vec3(0.,.20,1.)),ro=ta+cd*8.,u=normalize(cross(cd,vec3(1,0,0))),rd=normalize(-cd*8.+vec3(1,0,0)*px.x+u*px.y);
 float cy=cos(uYaw),sy=sin(uYaw),cp=cos(uPit),sp=sin(uPit);Mb=mat3(1,0,0,0,cp,sp,0,-sp,cp)*mat3(cy,0,sy,0,1,0,-sy,0,cy);Cb=vec3(0.,HB.y+.004,0.);
 sig=-log(max(uBody,vec3(.012)))*.46;
 vec3 oo=Mb*(ro-Cb),d=Mb*rd,col;vec2 h=slab(oo,d,HB);float t=h.x;bool hit=false;
 if(h.y>max(h.x,0.)){for(int i=0;i<40;i++){float e=box(oo+d*t);if(e<.0006){hit=true;break;}t+=e;if(t>h.y)break;}}
 if(!hit){col=world(ro,rd,j);}
 else{
  mat3 Mi=transpose(Mb);vec3 p=oo+d*t,n=nbox(p);float c0=sat(-dot(d,n)),fr=.039+.961*pow(1.-c0,5.);
  vec3 wr=Mi*reflect(d,n);vec3 refl=wr.y<-.02?world(Mi*p+Cb,wr,j)*.6:env(wr);
  col=refl*fr;vec3 T=vec3(1.-fr);
  vec3 q=p-n*.002,v=refract(d,n,1./ETA);bool edge=max(abs(n.x),max(abs(n.y),abs(n.z)))<.995;
  for(int s=0;s<4;s++){
   vec2 hb=slab(q,v,HB);float te=max(hb.y,0.);/* rounded exit: step back to the true surface */bool fc=s>0||edge;if(!fc)for(int i=0;i<20;i++){float e=box(q+v*te);if(abs(e)<.0003)break;te-=e;}te=max(te,.001);
   float tl=te;int mat=0;vec3 sc=vec3(0.),sn=vec3(0.);
   /* voxel creature */
   vec3 a=toS(q),b=toS(q+v)-a;vec3 ga=a/VX+vec3(8.,8.,2.),gb=b/VX;vec2 hs=slab(ga-vec3(8.,8.,2.),gb,vec3(8.,8.,2.));
   if(hs.y>max(hs.x,0.)&&max(hs.x,0.)<te){
    float ts=max(hs.x,0.)+1e-4;vec3 g=ga+gb*ts,c=floor(g),st=sign(gb),dl=abs(1./gb),sd=(st*(c-g)+st*.5+.5)*dl;vec3 m=vec3(0.);
    {vec3 f=abs(g-vec3(8.,8.,2.))/vec3(8.,8.,2.);m=f.x>max(f.y,f.z)?vec3(1,0,0):f.y>f.z?vec3(0,1,0):vec3(0,0,1);}
    float tt=0.;for(int i=0;i<42;i++){
     if(any(lessThan(c,vec3(-.5)))||any(greaterThan(c,vec3(15.5,15.5,3.5)))){if(i>0)break;}
     vec4 x=vox(c.xy);bool thin=x.r+x.g+x.b<.45&&x.a>.5;
     if(x.a>.5&&!(thin&&(c.z<.5||c.z>2.5)&&vox(c.xy+vec2(1,0)).a*vox(c.xy-vec2(1,0)).a*vox(c.xy+vec2(0,1)).a*vox(c.xy-vec2(0,1)).a<.5)){
      float th=ts+tt;if(th<te){tl=th;mat=1;sc=pow(x.rgb,vec3(2.2));sn=-st*m;
       vec3 fp=ga+gb*th-c;vec2 e=vec2(0.);float ao=1.;
       if(m.z>.5){float z=c.z+sn.z;for(int k=0;k<4;k++){vec2 o2=k==0?vec2(1,0):k==1?vec2(-1,0):k==2?vec2(0,1):vec2(0,-1);vec4 y=vox(c.xy+o2);bool tn=y.r+y.g+y.b<.45;if(y.a>.5&&!tn&&thin)ao*=1.-.5*smoothstep(.55,0.,dot(o2,o2*.5)-dot(o2,fp.xy-.5));}}
       vec2 ed=min(fp.xy,1.-fp.xy);sc*=ao*(.93+.07*smoothstep(0.,.10,min(ed.x,ed.y)))+.05*smoothstep(.12,.0,1.-fp.y)*step(fp.y,1.);}
      break;}
     m=step(sd.xyz,sd.yzx)*step(sd.xyz,sd.zxy);tt=dot(sd*m,vec3(1.));sd+=m*dl;c+=m*st;}}
   /* ink cast just under the front face */
   float zt=(HB.z-.085-q.z)/v.z;if(s==0&&uLab>0.&&zt>0.&&zt<tl){vec3 w=q+v*zt;vec2 k=(w.xy-vec2(-1.26,-.685))/vec2(1.1,.1375);if(all(greaterThan(k,vec2(0.)))&&all(lessThan(k,vec2(1.)))){float m=texture(uTxt,k).r*uLab;col+=T*m*vec3(.80,.86,.95)*exp(-sig*dens(q,v,zt,j)*.5);T*=1.-m;}}
   /* hit box: four thin strokes at the creature's front plane */
   float zh=(.02+2.*VX+.03-q.z)/v.z;if(s==0&&uHit>0.&&zh>0.&&zh<te){vec3 w=toS(q+v*zh);vec2 e=abs(w.xy-vec2(-.0,.033))-vec2(.505,.505)*mix(1.12,1.,uHit);float bd=abs(max(e.x,e.y)),pw=.9/uV.z,m=smoothstep(.003+pw,.003-pw,bd)*uHit*mix(.30,1.,smoothstep(.33,.37,abs(w.x))*smoothstep(.33,.37,abs(w.y-.033)));col+=T*m*mix(vec3(.9,.95,1.),uFilm*1.3,.5);T*=1.-m;}
   /* air caught while pouring */
   for(int i=0;i<6;i++){float f=float(i);vec3 bc=vec3((h1(f+1.3)*2.-1.)*1.2,(h1(f+5.1)*2.-1.)*.62,(h1(f+9.7)*2.-1.)*.18);if(abs(bc.x)<.58)bc.x=sign(bc.x)*(.62+.4*h1(f));float r=.011+.020*h1(f+3.);vec3 oc=q-bc;float bb=dot(oc,v),q1=bb*bb-dot(oc,oc)+r*r;float tb=-bb-sqrt(max(q1,0.));if(q1>0.&&tb>0.&&tb<tl){vec3 bn=(q+v*tb-bc)/r;float f2=pow(1.-sat(-dot(bn,v)),2.);col+=T*(env(Mi*reflect(v,bn))*.30*f2+.25*env(Mi*bn)*step(.7,bn.y));T*=1.-.45*f2;}}
   float dn=dens(q,v,tl,j);T*=exp(-sig*dn);
   vec3 mid=q+v*tl*.5;col+=T*mix(uBody,uFilm,.35)*(1.-exp(-dn*1.5))*(.30+.46*pow(sat(.5+.5*mid.y/HB.y),1.5)+.12*sat(-mid.x))*1.2+T*vec3(.5,.56,.66)*(1.-exp(-tl*.022));
   if(mat==1){vec3 wn=Mi*sn,k1=normalize(vec3(-.55,.75,.9)),k2=normalize(BL);vec3 l=vec3(1.75,1.72,1.66)*max(dot(wn,k1),0.)*(.86+.30*sat(.5+mid.y))+vec3(1.5,1.6,1.8)*max(dot(wn,k2),0.)+mix(vec3(.30,.32,.37),vec3(.30)+uFilm*.35,uF);col+=T*sc*l*.95;T=vec3(0.);break;}
   q+=v*te;vec3 ni=-nbox(q);if(fc){vec3 k=abs(q)/HB;ni=-sign(q)*(k.x>max(k.y,k.z)?vec3(1,0,0):k.y>k.z?vec3(0,1,0):vec3(0,0,1));} /* past a bevel, keep facets clean rather than streaked */float ci=sat(-dot(v,ni));vec3 ou=refract(v,ni,ETA);
   if(dot(ou,ou)>.01){float f=.039+.961*pow(1.-ci,5.);f=mix(f,1.,smoothstep(.80,.742,ci)*.8);vec3 wo=Mi*ou;vec3 wc=s>1?wall(wo)*2.2:world(Mi*q+Cb,wo,j);col+=T*(1.-f)*wc/(1.+max(wc.r,max(wc.g,wc.b))*(s==0?.10:.42));T*=f;}
   if(max(T.r,max(T.g,T.b))<.02)break;v=reflect(v,ni);q+=ni*.003;}
  col+=T*wall(Mi*v)*2.;
 }
 o=acc(col);}
