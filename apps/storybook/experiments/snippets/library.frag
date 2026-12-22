uniform vec3 uV;
float h1(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+1.),f.x),f.y),f.z);}
float fb3(vec3 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*n3(p);p=p.yzx*2.03+7.1;a*=.5;}return s;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
/* soft-edged rectangle light: centre c, half axes u,v; returns 0..1 coverage seen along d */
float card(vec3 d,vec3 c,vec3 u,vec3 v,float s){vec3 n=normalize(cross(u,v));float k=dot(d,n);float t=dot(c,n)/k;if(t<=0.)return 0.;vec3 h=d*t-c;vec2 q=abs(vec2(dot(h,u)/dot(u,u),dot(h,v)/dot(v,v)));return smoothstep(1.+s,1.-s,q.x)*smoothstep(1.+s,1.-s,q.y);}
vec4 acc(vec3 c){vec3 p=texelFetch(uPrev,ivec2(gl_FragCoord.xy),0).rgb;return vec4(mix(p,min(c,vec3(40.)),uA),1.);}
