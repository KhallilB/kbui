/** A corner of a room. y is up, the left wall is x=0, the right wall is z=0, the floor is y=0. */
export const UMBRA = `
uniform vec3 uE,uX,uU,uF,uC,uLa,uLb;uniform float uTh,uMa;uniform vec4 uNa,uNb;uniform vec2 uHs;uniform sampler2D uG;
precision highp sampler3D;uniform sampler3D uCl;
const vec3 OC=vec3(4.15,1.98,4.15);const float W=.60,CELL=.12;const vec3 GR=vec3(20.,16.,20.),BX=vec3(1.2,.96,1.2);
float dig(float d,vec2 p){vec2 c=clamp(p,-uHs*.985,uHs*.985);vec2 uv=c/uHs*.5+.5;uv.x=(uv.x+d)*.1;return texture(uG,uv).r+length(p-c);}
float pair(vec2 n,vec2 p){return min(dig(n.x,p+vec2(W,0.)),dig(n.y,p-vec2(W,0.)));}
/* Every fragment is a cube, trimmed by whichever number runs through it. */
float cut(vec3 p,bool now){return now?max(pair(uNa.zw,vec2(-p.z,p.y)),pair(uNb.zw,p.xy)):max(pair(uNa.xy,vec2(-p.z,p.y)),pair(uNb.xy,p.xy));}
vec2 stage(vec3 c){float k=fract(sin(dot(c,vec3(12.99,78.23,37.72)))*43758.5);vec2 v=step(.5,texelFetch(uCl,ivec3(c),0).rg);float out_=1.-sat(uMa*2.4-k),in_=sat(uMa*2.4-.4-k);
 if(v.x>.5&&v.y>.5)return vec2(1.,uMa>.5?1.:0.);return v.y>.5?vec2(in_,1.):v.x>.5?vec2(out_,0.):vec2(0.);}
vec3 spin(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}
vec2 box(vec3 o,vec3 d){vec3 m=1./d,n=m*o,k=abs(m)*BX,a=-n-k,b=-n+k;return vec2(max(max(a.x,a.y),a.z),min(min(b.x,b.y),b.z));}
vec3 hN;float hK;
/* Walks the grid cell by cell; only cells that hold a fragment cost anything. */
float march(vec3 ro,vec3 rd,int N){vec3 o=spin(ro-OC,uTh),d=spin(rd,uTh);d+=vec3(equal(d,vec3(0.)))*1e-5;vec2 b=box(o,d);if(b.x>b.y||b.y<0.)return -1.;
 float t=max(b.x,0.)+1e-4;vec3 g=(o+BX)/CELL,dg=d/CELL,st=sign(d),inv=1./dg;vec3 c=clamp(floor(g+dg*t),vec3(0.),GR-1.);
 for(int i=0;i<N;i++){vec2 s=stage(c);
  if(s.x>.02){float r=.512*s.x;vec3 m=(c+.5-g)*inv,k=abs(inv)*r;vec3 lo=m-k,hi=m+k;float t0=max(max(lo.x,lo.y),lo.z),t1=min(min(hi.x,hi.y),hi.z);
   if(t0<t1&&t1>0.){float u=max(t0,1e-3);bool face=t0>1e-3;for(int j=0;j<9;j++){vec3 p=o+d*u;float h=cut(p,s.y>.5);if(h<.0015){hK=fract(dot(c,vec3(.37,.61,.83)));
      if(j==0&&face){vec3 n=-st*vec3(greaterThanEqual(lo,vec3(t0-1e-5)));hN=spin(normalize(n),-uTh);}
      else{vec2 e=vec2(.008,0.);vec3 n=vec3(cut(p+e.xyy,s.y>.5)-cut(p-e.xyy,s.y>.5),cut(p+e.yxy,s.y>.5)-cut(p-e.yxy,s.y>.5),cut(p+e.yyx,s.y>.5)-cut(p-e.yyx,s.y>.5));hN=spin(normalize(n+1e-6),-uTh);}
      return u;}u+=max(h,.003);if(u>t1)break;}}}
  vec3 tm=(c+max(st,0.)-g)*inv;float n=min(min(tm.x,tm.y),tm.z);c+=st*vec3(lessThanEqual(tm,vec3(n)));if(any(lessThan(c,vec3(0.)))||any(greaterThanEqual(c,GR)))return -1.;}
 return -1.;}
/* Threads are thinner than the lamps are wide, so they show but cast nothing. */
float threads(vec3 ro,vec3 rd,float tmax){vec3 o=spin(ro-OC,uTh),d=spin(rd,uTh);d+=vec3(equal(d,vec3(0.)))*1e-5;vec3 lo3=vec3(-1.2,-.96,-1.2),hi3=vec3(1.2,6.,1.2);vec3 m=1./d,p0=(lo3-o)*m,p1=(hi3-o)*m,mn=min(p0,p1),mx=max(p0,p1);float a=max(max(mn.x,mn.y),mn.z),b=min(min(mx.x,mx.y),min(mx.z,tmax));if(a>b||b<0.)return 1.;
 float T=1.,t=max(a,0.)+1e-4;vec2 dg=d.xz/CELL,g=(o.xz+1.2)/CELL,st=sign(d.xz),inv=1./dg;vec2 c=clamp(floor(g+dg*t),vec2(0.),vec2(19.));float L=length(d.xz);
 for(int i=0;i<44;i++){vec2 q=(c+.5)*CELL-1.2-o.xz;float u=dot(q,d.xz)/(L*L);if(u>a&&u<b){float y=o.y+d.y*u;ivec3 k=ivec3(c.x,clamp(floor((y+.96)/CELL),0.,15.),c.y);float v=texelFetch(uCl,k,0).g;if(v>.1&&(v<.9||y>.96||fract((y+.96)/CELL)>.55)){float e=abs(q.x*d.z-q.y*d.x)/L;T*=1.-.17*smoothstep(.0085,.002,e);}}
  vec2 tm=(c+max(st,0.)-g)*inv;float n=min(tm.x,tm.y);if(n>b)break;c+=st*vec2(lessThanEqual(tm,vec2(n)));if(any(lessThan(c,vec2(0.)))||any(greaterThan(c,vec2(19.))))break;}
 return T;}
/* Lamps are far away and nearly parallel; r is where on the lamp this frame looks. */
float seeA(vec3 P,vec2 r){vec3 d=normalize(vec3(1.,r*.006));return march(P+d*.004,d,64)<0.?1.:0.;}
float seeB(vec3 P,vec2 r){vec3 d=normalize(vec3(r*.006,1.));return march(P+d*.004,d,64)<0.?1.:0.;}
/* On a wall the blur moves the ray instead of tilting it, so no light slips between fragments. */
float wallA(vec3 P,vec2 r){return march(P+vec3(.004,r*.022),vec3(1.,0.,0.),64)<0.?1.:0.;}
float wallB(vec3 P,vec2 r){return march(P+vec3(r*.022,.004),vec3(0.,0.,1.),64)<0.?1.:0.;}
float pool(vec2 q){return .30+.70*smoothstep(5.4,1.6,length(q*vec2(1.,1.12)));}
/* Hand-trowelled plaster: long shallow arcs, so its colour drifts instead of speckling. */
float plaster(vec2 p){vec2 w=vec2(fb2(p*.55),fb2(p*.55+31.))*2.4;return .93+.10*fb2(vec2(p.x*1.3,p.y*3.1)+w)+.035*(n2(p*21.+w*3.)-.5);}
float seam(float a,float b){return 1.-.42*exp(-a*3.4)-.30*exp(-b*2.6);}
vec3 leftWall(vec3 P,vec2 r){float s=wallA(P,r);vec3 far=uLb*(.15*exp(-P.z*.16)+.03)+uLa*.035+vec3(.012,.0,.03);return (uLa*1.04*pool(vec2(P.z-OC.z,P.y-OC.y))*s+far)*plaster(P.zy)*seam(P.z,P.y);}
vec3 rightWall(vec3 P,vec2 r){float s=wallB(P,r);vec3 far=uLa*(.07*exp(-P.x*.16)+.012)+uLb*.10+vec3(.012,.0,.03);return (uLb*1.04*pool(vec2(P.x-OC.x,P.y-OC.y))*s+far)*plaster(P.xy+40.)*seam(P.x,P.y);}
vec3 stone(vec3 P,vec3 n,float k,vec2 r){
 float a=n.x>.01?seeA(P+n*.004,r)*n.x:0.,b=n.z>.01?seeB(P+n*.004,r)*n.z:0.;
 /* pieces deep in the cloud sit in each other's shade */
 float deep=1.-.45*exp(-dot(P-OC,P-OC)*.9);
 vec3 c=uLa*a*1.03+uLb*b*1.03;c+=deep*(uLa*.34*sat(.40-.6*n.x)+uLb*.34*sat(.40-.6*n.z)+(uLa+uLb)*(.05+.16*sat(n.y)));
 return c*(.90+.16*k);}
vec3 room(vec3 ro,vec3 rd,vec2 r){float t=march(ro,rd,72);if(t>0.)return stone(ro+rd*t,hN,hK,r);
 float tx=-ro.x/rd.x,tz=-ro.z/rd.z;tx=tx>0.?tx:1e4;tz=tz>0.?tz:1e4;return tx<tz?leftWall(ro+rd*tx,r):rightWall(ro+rd*tz,r);}
vec3 ground(vec3 P,vec3 rd,vec2 r){
 /* the floor has no lamp of its own: it is lit by the walls, so it carries both colours */
 vec3 c=uLa*(.40*exp(-P.x*.30)+.10)+uLb*(.40*exp(-P.z*.30)+.10);vec2 q=P.xz-OC.xz;c*=1.-.46*exp(-dot(q,q)*.42);c*=1.-.40*exp(-P.x*3.2)-.40*exp(-P.z*3.2);
 c*=.80+.16*fb2(P.xz*1.1+7.);
 float rough=.030;vec3 n=normalize(vec3(r.x*rough,1.,r.y*rough));vec3 R=reflect(rd,n);R.y=abs(R.y);float f=.10+.62*pow(1.-sat(-rd.y),4.);return c*(1.-f*.5)+room(P+vec3(0.,.002,0.),R,r)*f;}
void main(){
 vec2 s=(gl_FragCoord.xy+uJ-uC.yz)/uC.x;vec3 rd=normalize(uF+uX*s.x+uU*s.y);
 float a=ign(gl_FragCoord.xy+5.588238*mod(uFr,64.)),b=fract(a*7.13+uFr*.618);vec2 r=sqrt(b)*vec2(cos(a*2.*PI),sin(a*2.*PI));
 float t=march(uE,rd,72),far=t;vec3 c;
 if(t>0.)c=stone(uE+rd*t,hN,hK,r);
 else{float ty=rd.y<0.?-uE.y/rd.y:1e4;vec3 P=uE+rd*ty;far=ty;if(rd.y<0.&&P.x>0.&&P.z>0.)c=ground(P,rd,r);else{far=1e4;c=room(uE,rd,r);}}
 c=mix(vec3(.075,.012,.035)+(uLa+uLb)*.03,c,threads(uE,rd,far));
 o=blend(c);
}`;
