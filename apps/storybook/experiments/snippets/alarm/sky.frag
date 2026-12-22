uniform float uT,uRain;
float ridge(float x,float s,float a){return a*(fb2(vec2(x*1.1+s,s))-.5)*2.+a*.25*(n2(vec2(x*7.+s,3.))-.5);}
void main(){
 vec2 p=(gl_FragCoord.xy+uJ)/uR;float as=uR.x/uR.y;float x=(p.x-.5)*as;float y=p.y;
 float h=sat((y-.34)/.66);vec3 c=mix(vec3(.62,.60,.55),vec3(.20,.25,.31),pow(h,.75));
 vec2 q=vec2(x*1.1+uT*.02,y*3.2);q+=.5*vec2(fb2(q*1.2+uT*.008),fb2(q*1.2+9.));float cl=fb2(q*1.5+vec2(uT*.012,0.)),c2=fb2(q*3.1+vec2(uT*.03,4.));
 float m=smoothstep(.34,.72,cl*.75+c2*.3);c=mix(c,mix(vec3(.80,.78,.74),vec3(.25,.285,.335),smoothstep(.42,.80,cl)),m*.85);
 c+=vec3(1.25,.86,.46)*exp(-dot(vec2(x+.62,(y-.52)*1.7),vec2(x+.62,(y-.52)*1.7))*5.)*.55*(1.-uRain*.8);
 vec3 fog=mix(vec3(.60,.595,.56),vec3(.36,.39,.41),uRain);
 for(int i=0;i<5;i++){float f=float(i);float b=.44-.088*f+ridge(x*(1.+.15*f)+f*.6,f*7.3+2.,.052+.014*f);float sf=.016-.0022*f;float e=smoothstep(sf,-sf,y-b);float sl=ridge(x*(1.+.15*f)+f*.6+.02,f*7.3+2.,.052+.014*f)-ridge(x*(1.+.15*f)+f*.6-.02,f*7.3+2.,.052+.014*f);
  vec3 g=mix(vec3(.20,.225,.19),vec3(.032,.040,.022),f/4.);g*=.55+.9*fb2(vec2(x*5.+y*3.,y*19.)+f*11.);g*=1.+clamp(sl*34.,-.55,1.1)*smoothstep(.22,0.,b-y);g+=vec3(.10,.062,.022)*smoothstep(.45,.75,fb2(vec2(x*3.+f,y*13.)))*(f/4.);
  float mist=exp(-max(b-y,0.)*(5.+2.5*f))*0.+smoothstep(.0,.16,b-y);g=mix(g,fog,(1.-f/4.6)*.62*(.55+.45*mist));c=mix(c,g,e);}
 c*=1.-.34*uRain;c*=.92;c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.22);o=acc(c);}
