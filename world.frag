#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 resolution, offset;
uniform vec3 eye, right, up, forward, pickRay;
uniform bool picking;
uniform float focal, power, twist, lightAngle, reflection, exposure, speedTime;
uniform vec3 keyColor, fillColor;
uniform int world, steps;
uniform bool draft;

mat2 turn(float a) {
  float s=sin(a),c=cos(a);
  return mat2(c,s,-s,c);
}
float hash(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  float s=0.,a=.5;
  for(int i=0;i<6;i++){
    s+=a*noise(p);
    p=mat2(1.65,1.21,-1.21,1.65)*p+7.53;
    a*=.51;
  }
  return s;
}
float stars(vec2 p,float density,float radius){
  float h=hash(floor(p));
  vec2 f=fract(p)-.15-.7*vec2(fract(h*43.),fract(h*107.));
  return smoothstep(1.-density,1.,h)*exp(-dot(f,f)/radius);
}

bool landscape(){return world==1 || world==3;}
// The expression is parsed and restricted to scalar math before substitution.
float denominator(float d){return abs(d)<1e-6?1e-6:d;}
float formula(float x,float y,float z,float r,float n,float t,float p,float k){
  float v=/*EXPRESSION*/;
  return isnan(v)||isinf(v)?0.:clamp(v,-30.,30.);
}

float bulb(vec3 c,out vec3 trap){
  vec3 z=c;
  float dr=1.,r=length(c);
  trap=vec3(4.);
  for(int i=0;i<64;i++){
    if(r>4. || i>=steps) break;
    trap=min(trap,vec3(r,abs(z.x),abs(z.z)));
    float a=formula(z.x,z.y,z.z,r,float(i),speedTime,power,twist);
    r=max(r,1e-6);
    float theta=acos(clamp(z.z/r,-1.,1.))*power;
    float phi=(dot(z.xy,z.xy)>0.?atan(z.y,z.x):0.)*power+a;
    float rp=pow(r,power-1.);
    dr=rp*power*dr+1.;
    z=rp*r*vec3(sin(theta)*vec2(cos(phi),sin(phi)),cos(theta))+c;
    r=length(z);
  }
  // A bounded orbit has no exterior distance. The standard radial
  // derivative is a distance estimate, not a signed distance function.
  if(r<=4.)return 0.;
  return .5*r*log(r)/dr;
}
// A folded and rotated iterated function system, terminated by a beveled box.
float crystal(vec3 q,out vec3 trap){
  float scale=1.;
  trap=vec3(3.);
  float b=1.6+.065*power;
  for(int i=0;i<14;i++){
    if(i>=steps || dot(q,q)>50.)break;
    float a=formula(q.x,q.y,q.z,length(q),float(i),speedTime,power,twist);
    q.xy=turn(.06+a)*q.xy;
    q=abs(q);
    if(q.y>q.x)q.xy=q.yx;
    if(q.z>q.y)q.yz=q.zy;
    if(q.y>q.x)q.xy=q.yx;
    trap=min(trap,vec3(length(q),q.y,q.z));
    q=b*q-(b-1.)*vec3(1.,.11,.02);
    q.yz=turn(.28)*q.yz;
    scale*=b;
  }
  return (length(max(abs(q)-.47,0.))-.055)/scale;
}
float terrain(vec3 pos,out vec3 trap){
  vec2 uv=pos.xz;
  float a=formula(pos.x,pos.y,pos.z,length(pos),0.,speedTime,power,twist);
  uv+=.35*vec2(sin(uv.y+a),cos(uv.x+a));
  float ridge=smoothstep(.05,2.7,abs(pos.x+.6*sin(pos.z*.9+a)));
  float h=0., amp=1.;
  uv*=.23+.024*power;
  for(int i=0;i<9;i++){
    if(i>=steps)break;
    float v=noise(uv);
    h+=amp*(world==1 ? 1.-abs(v*2.-1.) : v);
    uv=mat2(1.66,1.21,-1.21,1.66)*uv+vec2(3.72,.1);
    amp*=.49;
  }
  float height=ridge*(world==1 ? pow(.68*h,3.)*2.5 : h*1.6)-.48;
  trap=vec3(h,abs(fract(9.*height)-.5),h*.3);
  return (pos.y-height)*(world==1?.23:.36);
}
float scene(vec3 p,out vec3 trap){
  if(landscape())return terrain(p,trap);
  if(world==2)return crystal(p,trap);
  return bulb(p,trap);
}
float dist(vec3 p){vec3 unused;return scene(p,unused);}
vec3 normal(vec3 p,float e){
  vec2 k=vec2(e,-e);
  return normalize(k.xyy*dist(p+k.xyy)+k.yyx*dist(p+k.yyx)
                  +k.yxy*dist(p+k.yxy)+k.xxx*dist(p+k.xxx));
}
vec3 sun;
vec3 sky(vec3 rd){
  float s=max(0.,dot(sun,rd));
  vec3 haze=mix(fillColor*.6,keyColor,.42)*.7;
  return mix(haze,fillColor*.045,smoothstep(-.05,.48,rd.y))
      +keyColor*(pow(s,26.)*.5+pow(s,500.)*.55)
      +vec3(1.5)*smoothstep(.9961,.9965,s);
}
vec3 space(vec2 uv,vec3 rd){
  vec2 p=vec2(atan(rd.x,-rd.z),asin(clamp(rd.y,-1.,1.)))*2.58;
  float f=fbm(p*2.1);
  float w=fbm(p*4.+f*2.);
  float dust=pow(w,3.)*(1.-smoothstep(.06,.73,abs(p.y-.43*p.x+.66*f-.29)));
  vec3 tint=mix(fillColor,keyColor,smoothstep(-.25,.5,-uv.x+uv.y*.3));
  float halo=exp(-4.4*length(uv));
  vec3 col=vec3(.00048,.00054,.00185)+mix(fillColor,tint,.16)*(dust*.105+halo*halo*.5)*(.15+f);
  float points=stars(p*138.,.052,.011)+stars(p*61.,.052,.003)*.9+stars(p*28.,.07,.0016);
  return col+mix(tint,vec3(1.),.55)*points*points*1.25 + mix(tint,vec3(1.),.6)*(.9*stars(p*16.,.065,.0012)+.12*stars(p*16.,.065,.012));
}

// The pinhole and the depth query share this tracer. eps is an angular
// pixel footprint. The absolute floor reflects highp precision near |p|=1.
const float floorDist=0.00000032;
float tolerance(float t,float eps){return max(floorDist,t*eps);}
float march(vec3 ro,vec3 rd,float end,float eps,int limit,out vec3 trap){
  float t=0.;
  if(!landscape()){
    // A power >= 3 has an escape radius <= sqrt(2) for c. The folded
    // crystal uses a looser bound. Intersect the sphere from either side.
    float radius=world==2?2.:1.42;
    float b=dot(ro,rd),disc=b*b-dot(ro,ro)+radius*radius;
    if(disc<0.)return end;
    t=max(0.,-b-sqrt(disc));
  }
  for(int i=0;i<1024;i++){
    if(t>=end || i>=limit)break;
    float d=scene(ro+rd*t,trap);
    if(d<=tolerance(t,eps))return t;
    t+=d*(landscape()?.90:.72);
  }
  return end;
}
vec3 lightDir;
vec3 environment(vec3 rd){
  if(landscape())return sky(rd);
  return mix(fillColor,keyColor,.5+.5*dot(rd,lightDir))*(.13+pow(max(0.,dot(rd,lightDir)),24.));
}
vec3 bounce(vec3 p,vec3 rd,float footprint){
  vec3 tr;
  float end=landscape()?42.:4.;
  float t=march(p,rd,end,.003,draft?36:80,tr);
  if(t>=end)return environment(rd);
  vec3 n=normal(p+t*rd,max(footprint,.002*t));
  vec3 c=mix(fillColor,keyColor,.5+.5*n.y)*(.09+.62*max(0.,dot(n,lightDir)));
  return landscape()?mix(c,sky(rd),1.-exp(-.036*t)):c;
}

const float pi=3.14159265;
vec3 fresnel(vec3 f0,float cosine){
  return f0+(1.-f0)*pow(1.-clamp(cosine,0.,1.),5.);
}
// Cook-Torrance BRDF with GGX distribution, Smith masking and Schlick Fresnel.
vec3 direct(vec3 N,vec3 V,vec3 L,vec3 albedo,vec3 f0,float roughness){
  float nl=dot(N,L),nv=max(dot(N,V),.0001);
  if(nl<=0.)return vec3(0.);
  vec3 H=normalize(V+L);
  float nh=clamp(dot(N,H),0.,1.);
  float a2=pow(roughness,4.);
  float k=nh*nh*(a2-1.)+1.;
  float D=a2/(pi*k*k);
  float vis=.5/(nl*sqrt(a2+(1.-a2)*nv*nv)+nv*sqrt(a2+(1.-a2)*nl*nl));
  vec3 F=fresnel(f0,dot(V,H));
  return nl*((1.-F)*albedo/pi+F*D*vis);
}
vec3 shade(vec3 p,vec3 rd,vec3 trap,float eps){
  float h0=max(floorDist*2.2,eps*.75);
  vec3 n=normal(p,h0);
  if(dot(n,rd)>0.)n=-n;
  vec3 origin=p+n*(eps*3.5);
  float ao=1.;
  for(int i=1;i<=5;i++){
    float h=eps*(1.+exp2(float(i)*1.38));
    ao*=.5+.5*clamp(dist(p+n*h)/h*(landscape()?3.2:1.25),0.,1.);
  }
  float sh=1., travel=eps*2.;
  if(dot(n,lightDir)>0.){
    for(int i=0;i<32;i++){
      float d=dist(origin+lightDir*travel);
      sh=min(sh,12.*d/travel);
      travel+=max(d*.75,eps);
      if(sh<.02 || travel>1.5 || (draft && i>=10))break;
    }
  }
  float vein=.5+.5*cos(13.*trap.x+16.*trap.z);
  float band=1.-smoothstep(.02,.15,trap.y);
  vec3 albedo=vec3((.36+.42*band)*(.55+.45*vein));
  float roughness=.32+.3*(1.-band);
  vec3 f0=vec3(.04+.18*reflection);
  vec3 fillDir=normalize(vec3(.85,-.46,.24));
  vec3 col=keyColor*5.2*clamp(sh,0.,1.)*direct(n,-rd,lightDir,albedo,f0,roughness)
          +fillColor*3.1*direct(n,-rd,fillDir,albedo,f0,.56);
  col+=mix(fillColor,keyColor,.5+.36*n.y)*albedo*.32;
  if(reflection>.001){
    vec3 r=reflect(rd,n);
    vec3 indirect=draft?environment(r):bounce(origin,r,eps);
    col+=reflection*fresnel(f0,-dot(n,rd))*indirect;
  }
  return col*ao;
}

// Local coordinates are in eye-to-focus distances. At every subdivision
// remove cells whose middle-third count is >= 2. Offsets are the absolute
// ternary address tails, evaluated on the CPU to avoid cancellation.
uniform vec2 addressXY[16];
uniform float spongeSide;
float sponge(vec3 p){
  vec3 lo=vec3(-addressXY[0]*spongeSide,-spongeSide);
  vec3 hi=vec3((1.-addressXY[0])*spongeSide,0.);
  vec3 outside=max(lo-p,p-hi);
  float d=max(max(outside.x,outside.y),outside.z);
  if(d>0.05)return d;
  float side=spongeSide;
  for(int i=0;i<16;i++){
    if(side<.00015)break;
    vec3 q=fract(p/side+vec3(addressXY[i],0.));
    vec3 gap=vec3(1./6.)-abs(q-.5);
    float cavity=max(min(gap.x,gap.y),min(max(gap.x,gap.y),gap.z));
    d=max(d,side*cavity);
    if(d>=side/18.)break; // No smaller cut can have a larger positive distance.
    side/=3.;
  }
  return d;
}
float spongeTrace(vec3 start,vec3 dir,float end,float eps){
  float t=0.;
  for(int i=0;i<176;i++){
    float d=sponge(start+t*dir);
    if(d<eps)return t;
    t+=d;
    if(t>=end)break;
  }
  return end;
}
vec3 spongeNormal(vec3 p,float e){
  vec2 d=vec2(e,0.);
  return normalize(vec3(sponge(p+d.xyy)-sponge(p-d.xyy),
                        sponge(p+d.yxy)-sponge(p-d.yxy),
                        sponge(p+d.yyx)-sponge(p-d.yyx)));
}
vec3 renderSponge(vec3 rd, vec2 uv){
  float eps=.26/(focal*resolution.y);
  float t=spongeTrace(eye,rd,5.,eps);
  if(t>=5.)return space(uv,rd);
  vec3 p=eye+t*rd;
  vec3 n=spongeNormal(p,eps*.8);
  vec3 hit=p+n*(eps*2.);
  float shadow=spongeTrace(hit,lightDir,1.45,eps)<1.45?0.:1.;
  float ao=1.;
  for(int i=0;i<5;i++){
    float h=.004*exp2(float(i)*1.8);
    ao*=.55+.45*clamp(sponge(p+n*h)/h,0.,1.);
  }
  float variation=formula(p.x,p.y,p.z,length(p),0.,speedTime,3.,0.);
  vec3 tint=mix(fillColor,keyColor,.5+.45*sin(variation+dot(n,vec3(1.4,.7,-1.1))));
  vec3 c=keyColor*4.*shadow*direct(n,-rd,lightDir,vec3(.36),vec3(.08),.38)
    +tint*(.22+.22*dot(n,normalize(vec3(-.64,-.55,.54))));
  vec3 reflected=reflect(rd,n);
  if(reflection>0.){
    vec3 incoming=environment(reflected);
    if(!draft && spongeTrace(hit,reflected,1.45,eps)<1.45)incoming=tint*.13;
    c+=reflection*fresnel(vec3(.2),-dot(rd,n))*incoming;
  }
  return c*ao;
}

void main(){
  vec2 uv=(gl_FragCoord.xy-resolution*.5)/resolution.y;
  if(!landscape())uv.y-=.037;
  uv+=offset;
  vec3 rd=picking?pickRay:normalize(forward*focal+right*uv.x+up*uv.y);
  // Lights have world-space directions independent of camera orientation.
  sun=normalize(vec3(.31*cos(lightAngle),.18,-1.));
  lightDir=landscape()?sun:normalize(vec3(-cos(lightAngle),sin(lightAngle),.56));
  if(world==5){
    vec3 radiance=renderSponge(rd,uv);
    color=vec4(pow(1.-exp(-radiance*exposure),vec3(.48)),1.);
    return;
  }
  float farPlane=landscape()?42.:8.;
  float water=(landscape() && rd.y<0.)?-eye.y/rd.y:farPlane;
  float end=min(water,farPlane);
  float eps=picking?0.:.46/(resolution.y*focal);
  vec3 tr;
  float t=march(eye,rd,end,eps,picking?1024:(draft?112:320),tr);
  if(picking){
    uint bits=floatBitsToUint(t<farPlane?t:0.);
    color=vec4(uvec4(bits,bits>>8,bits>>16,bits>>24)&255u)/255.;
    return;
  }
  vec3 p=eye+rd*t;
  float footprint=tolerance(t,eps);
  vec3 linear;
  if(t<end){
    linear=shade(p,rd,tr,footprint);
    if(landscape())linear=mix(linear,sky(rd),1.-exp(-.036*t));
  }else if(!landscape()){
    linear=space(uv,rd);
  }else if(water>=farPlane){
    linear=sky(rd);
  }else{
    float h=fbm(p.xz*vec2(4.,15.)+speedTime*.22);
    vec3 n=normalize(vec3(.055*(h-.5),1.,.14*(h-.5)));
    vec3 ref=reflect(rd,n);
    float F=fresnel(vec3(.0204),-dot(n,rd)).x*reflection;
    vec3 sea=mix(fillColor*.055,bounce(p,ref,footprint),F);
    linear=mix(sea,sky(rd),1.-exp(-.032*t));
  }
  vec3 mapped=1.-exp(-linear*exposure);
  color=vec4(pow(max(mapped,vec3(0)),vec3(.48))+.008*(hash(gl_FragCoord.xy)-.5),1.);
}
