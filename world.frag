#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 resolution, offset;
uniform float yaw, pitch, zoom, power, twist, lightAngle, reflection, exposure, speedTime;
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
  for(int i=0;i<16;i++){
    if(r>2. || i>=steps) break;
    trap=min(trap,vec3(r,abs(z.x),abs(z.z)));
    float a=formula(z.x,z.y,z.z,r,float(i),speedTime,power,twist);
    r=max(r,1e-6);
    float theta=acos(clamp(z.z/r,-1.,1.))*power;
    float phi=atan(z.y,z.x)*power+clamp(a,-30.,30.);
    float rp=pow(r,power-1.);
    dr=rp*power*dr+1.;
    z=rp*r*vec3(sin(theta)*vec2(cos(phi),sin(phi)),cos(theta))+c;
    r=length(z);
  }
  return .5*log(max(r,1e-6))*r/dr;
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
    if(i>=steps || (draft && i>=6))break;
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
  vec2 p=uv*2.54+vec2(-yaw*.12,pitch*.06);
  float f=fbm(p*2.1);
  float w=fbm(p*4.+f*2.);
  float dust=pow(w,3.)*(1.-smoothstep(.06,.73,abs(p.y-.43*p.x+.66*f-.29)));
  vec3 tint=mix(fillColor,keyColor,smoothstep(-.25,.5,-uv.x+uv.y*.3));
  float halo=exp(-4.4*length(uv));
  vec3 col=vec3(.00048,.00054,.00185)+mix(fillColor,tint,.16)*(dust*.105+halo*halo*.5)*(.15+f);
  float points=stars(p*138.,.052,.011)+stars(p*61.,.052,.003)*.9+stars(p*28.,.07,.0016);
  return col+mix(tint,vec3(1.),.55)*points*points*1.25 + mix(tint,vec3(1.),.6)*(.9*stars(p*16.,.065,.0012)+.12*stars(p*16.,.065,.012));
}

float march(vec3 ro,vec3 rd,float start,float end,float eps,int limit,out vec3 trap){
  float t=start;
  for(int i=0;i<180;i++){
    float d=scene(ro+rd*t,trap);
    if(d<eps*t)return t;
    t+=d*(landscape()?.92:.82);
    if(i>=limit || t>end)break;
  }
  return end;
}

vec3 lightDir;
vec3 bounce(vec3 p,vec3 rd,float eps){
  vec3 tr;
  float end=3.5;
  if(landscape()){
    // A coarse reflected height-field trace avoids isolated misses at grazing angles.
    for(int i=0;i<64;i++){
      float j=draft?float(i)*3.:float(i);
      if(j>63.)break;
      float t=.06+.044*j+j*j*.006;
      vec3 q=p+rd*t;
      if(terrain(q,tr)<.0){
        vec3 c=mix(fillColor,keyColor,.18)*(.13+.24*tr.y);
        return mix(c,sky(rd),1.-exp(-.052*t));
      }
    }
    return sky(rd);
  }
  float t=march(p,rd,.001,end,max(.004,eps),22,tr);
  if(t>=end)return mix(fillColor,keyColor,.5+.5*dot(rd,lightDir))*(.12+pow(max(dot(rd,lightDir),0.),16.));
  vec3 n=normal(p+t*rd,.004);
  vec3 c=mix(fillColor,keyColor,.5+.5*n.y)*(.08+.52*max(0.,dot(n,lightDir)));
  return c;
}
vec3 shade(vec3 p,vec3 rd,vec3 trap,float eps){
  vec3 n=normal(p,max(eps*.55,.00003));
  float ao=1.;
  for(int i=1;i<=5;i++){
    float h=.002*exp2(float(i)*1.27)+eps;
    ao*=.46+.54*clamp(dist(p+n*h)/h*(landscape()?3.2:1.25),0.,1.);
  }
  float ndl=dot(n,lightDir);
  float sh=1., travel=eps*3.+.002;
  if(ndl>0. && !draft){
    for(int i=0;i<14;i++){
      float d=dist(p+n*eps*1.5+lightDir*travel);
      sh=min(sh,10.*d/travel);
      travel+=clamp(d,.002,.14);
      if(sh<.02 || travel>.75)break;
    }
  }
  sh=clamp(sh,0.,1.);
  vec3 refl=reflect(rd,n);
  float rim=pow(1.-max(0.,-dot(n,rd)),3.);
  float vein=.5+.5*cos(13.*trap.x+16.*trap.z);
  float band=1.-smoothstep(.02,.15,trap.y);
  float k=clamp(.5+.4*dot(p,lightDir)+.35*ndl+.28*(vein-.5),0.,1.);
  vec3 base=mix(fillColor,keyColor,k);
  vec3 col=keyColor*pow(max(0.,ndl),2.)*(.035+sh*1.82)*(.3+vein*.95)
    +fillColor*max(0.,dot(n,normalize(-lightDir-rd*.6)))*1.05
    +base*(.03+.08*vein+.075*band);
  col*=.4+.84*band;
  float gloss=pow(max(0.,dot(refl,lightDir)),28.)*sh;
  col+=mix(keyColor,vec3(1.),.64)*gloss*2.7+fillColor*rim*.49;
  if(reflection>.001 && draft){
    vec3 env=mix(fillColor,keyColor,.5+.5*dot(refl,lightDir));
    col+=reflection*(.18+rim)*env*(.12+pow(max(dot(refl,lightDir),0.),16.));
  }else if(reflection>.001){
    col+=reflection*(.18+rim)*bounce(p+n*(eps*3.+.0001),refl,eps);
  }
  return col*pow(ao,1.33);
}

vec3 render(vec2 uv, float magnification){
  vec3 ro=vec3(0.,0.,3.85);
  vec3 rd=normalize(vec3(uv,-1.03));
  float end=6., start=2.38;
  lightDir=normalize(vec3(-cos(lightAngle),sin(lightAngle),.56));
  if(landscape()){
    sun=normalize(vec3(.31*cos(lightAngle),.18,-1.));
    lightDir=normalize(sun+vec3(-.55,.55,0.));
    ro=vec3(0.,.58,4.5);
    rd.yz=turn(pitch)*rd.yz;
    rd.xz=turn(yaw)*rd.xz;
    end=rd.y<0.?min(42.,-ro.y/rd.y):42.;
    start=.08;
  }else{
    ro.yz=turn(pitch)*ro.yz;
    rd.yz=turn(pitch)*rd.yz;
    ro.xz=turn(yaw)*ro.xz;
    rd.xz=turn(yaw)*rd.xz;
    float b=dot(ro,rd);
    if(b*b-dot(ro,ro)+2.2<0.)return space(uv,rd);
  }
  if(!landscape()){
    lightDir.yz=turn(pitch)*lightDir.yz;
    lightDir.xz=turn(yaw)*lightDir.xz;
  }
  vec3 tr;
  float eps=max(.000002,.54/resolution.y/magnification);
  float t=march(ro,rd,start,end,eps,draft? 60 :150,tr);
  if(t<end){
    vec3 col=shade(ro+rd*t,rd,tr,t*eps);
    if(landscape())col=mix(col,sky(rd),1.-exp(-.036*t));
    return col;
  }
  if(!landscape())return space(uv,rd);
  if(end>=42.)return sky(rd);
  vec3 p=ro+rd*t;
  float h=fbm(p.xz*vec2(4.,15.)+speedTime*.22);
  vec3 n=normalize(vec3(.055*(h-.5),1.,.14*(h-.5)));
  vec3 ref=reflect(rd,n);
  vec3 sea=fillColor*.055;
  if(reflection>.001)sea+=reflection*bounce(p,ref,eps);
  return mix(sea,sky(rd),1.-exp(-.032*t));
}

void main(){
  vec2 uv=(gl_FragCoord.xy-resolution*.5)/resolution.y;
  // A new scale enters during the last octave. At 128x its camera
  // exactly matches the next cycle, avoiding a hard reset at float limits.
  float fit=min(1.,resolution.x/resolution.y*1.14);
  float frame=landscape()?1.:1.15*fit;
  uv.y-=landscape()?0.:.037;
  vec3 linear=vec3(0.);
  int layers=zoom>64.?2:1;
  for(int i=0;i<layers;i++){
    float scale=i==0?zoom:zoom/128.;
    vec2 shift=i==0?offset:vec2(0.);
    vec3 sampleColor=render((uv/scale+shift)/frame,scale*frame);
    linear=mix(linear,sampleColor,i==0?1.:smoothstep(64.,128.,zoom));
  }
  vec3 mapped=1.-exp(-linear*exposure);
  color=vec4(pow(max(mapped,vec3(0)),vec3(.48))+.008*(hash(gl_FragCoord.xy)-.5),1.);
}
