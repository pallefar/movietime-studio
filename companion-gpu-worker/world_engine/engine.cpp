#include "engine.hpp"
#include <embree4/rtcore.h>
#include <omp.h>
namespace {
struct Basis{
 V a{1,0,0},b{0,1,0},c{0,0,1},p;
 V rot(V q)const{return a*q.x+b*q.y+c*q.z;}
 V norm(V q)const{return unit(a*(q.x/dot(a,a))+b*(q.y/dot(b,b))+c*(q.z/dot(c,c)));}
 V pos(V q)const{return rot(q)+p;}
};
Basis tr,stacked[128]; int top;
void apply(V p,V a,V b,V c){stacked[top++]=tr;tr={tr.rot(a),tr.rot(b),tr.rot(c),tr.pos(p)};}
struct F{
 float x,y,z;
 F():x(0),y(0),z(0){}
 F(V a):x(a.x),y(a.y),z(a.z){}
 F(float x1,float y1,float z1):x(x1),y(y1),z(z1){}
 operator V() const{return {x,y,z};}
 F operator+(F a)const{return {x+a.x,y+a.y,z+a.z};}
 F operator-(F a)const{return {x-a.x,y-a.y,z-a.z};}
 F operator*(F a)const{return {x*a.x,y*a.y,z*a.z};}
 F operator*(float k)const{return {x*k,y*k,z*k};}
 F& operator+=(F a){return *this=*this+a;}
};
inline float satf(float x){return std::clamp(x,0.f,1.f);}
inline float dotf(F a,F b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline F uf(F a){return a*(1.f/sqrtf(std::max(dotf(a,a),1.e-24f)));}
inline F blend(F a,F b,float t){return a+(b-a)*t;}
inline float max3(F a){return std::max({a.x,a.y,a.z});}
struct Face{uint32_t a,b,c;F na,nb,nc;unsigned color;float metal,rough,glow;int tex;};
struct Lamp{F p,c;float r2;};
struct Stage{
 V eye{0,2,6},aim{0,1,0};double fov=38,focus=6,dof=.012;
 F key{-.6,.7,.4},sun{1.4,1.2,.9},sky{.24,.3,.43},back{.9,.8,.69},rim{.45,.42,-.75};
 F zen{.055,.16,.4},haze{.4,.51,.63};
 float density=.024,st=0,ang=0; F sunPos,disc;
 Lamp lamps[6];int count=0;
} sc;
std::vector<F> vert;
std::vector<Face> face;
std::unordered_map<unsigned,std::array<F,3>> texcoords;
RTCDevice device=nullptr;RTCScene scene=nullptr;
void put(V a,V b,V c,V na,V nb,V nc,M m){
 uint32_t i=vert.size();
 vert.push_back(tr.pos(a));vert.push_back(tr.pos(b));vert.push_back(tr.pos(c));
 face.push_back({i,i+1,i+2,tr.norm(na),tr.norm(nb),tr.norm(nc),m.color,float(m.metal),float(m.rough),float(m.glow),m.tex});
}
}
void clearFrame(){top=0;tr={};sc={};face.clear();vert.clear();texcoords.clear();}
void cam(V a,V b,double fov,double focus,double ap){sc.eye=a;sc.aim=b;sc.fov=fov;sc.focus=focus>0?focus:len(a-b);sc.dof=ap;}
void light(V dir,unsigned key,double power,unsigned amb,double ap,unsigned rim,double rp){
 sc.key=unit(dir);sc.sun=col(key)*power;sc.sky=col(amb)*ap;sc.rim=unit({-dir.x,.46,-.84});sc.back=col(rim)*rp;
}
void sky(unsigned a,unsigned b,double k){sc.zen=col(a);sc.haze=col(b);sc.density=k;}
void sun(V a,unsigned b,double power,double angle){sc.sunPos=unit(a);sc.disc=col(b)*power;sc.ang=angle;}
void point(V p,unsigned rgb,double strength,double radius){if(sc.count<6)sc.lamps[sc.count++]={tr.pos(p),col(rgb)*strength,float(radius*radius)};}
void stars(double a){sc.st=a;}
void push(V p,V r,V s){
 double x=cos(r.x),a=sin(r.x),y=cos(r.y),b=sin(r.y),z=cos(r.z),c=sin(r.z);
 apply(p,V{z*y,c*y,-b}*s.x,V{z*b*a-c*x,c*b*a+z*x,y*a}*s.y,V{z*b*x+c*a,c*b*x-z*a,y*x}*s.z);
}
void pop(){tr=stacked[--top];}
V world(V p){return tr.pos(p);}
void tri(V a,V b,V c,M m){V n=unit(cross(b-a,c-a));put(a,b,c,n,n,n,m);}
void quad(V a,V b,V c,V d,M m){tri(a,b,c,m);tri(a,c,d,m);}
void smoothTri(V a,V b,V c,V na,V nb,V nc,M m){put(a,b,c,na,nb,nc,m);}
void textri(V a,V b,V c,V na,V nb,V nc,V ta,V tb,V tc,M m){texcoords[face.size()]={ta,tb,tc};put(a,b,c,na,nb,nc,m);}
void box(V p,V s,M m,V r){
 push(p,r,s*.5);
 for(int i=0;i<3;i++){V a{double(i==0),double(i==1),double(i==2)},b{a.y,a.z,a.x},c{a.z,a.x,a.y};
 for(double k:{-1.,1.})quad(a*k+b+c,a*k-b+c,a*k-b-c,a*k+b-c,m);}
 pop();
}
void beam(V a,V b,double w,M m){
 V q=unit(b-a),u=unit(cross(q,std::abs(q.z)>.9?V{1,0,0}:V{0,0,1}));
 apply((a+b)*.5,u,q,cross(u,q));box({},{w,len(b-a),w},m);pop();
}
void cone(V a,V b,double r,double s,M m,int k){
 V d=unit(b-a);if(len(d)<.99)return;
 V x=unit(cross(d,std::abs(d.z)>.9?V{1,0,0}:V{0,0,1})),y=cross(d,x),e=d*((r-s)/len(b-a));
 V g=x;
 for(int i=1;i<=k;i++){
  V f=x*cos(TAU*i/k)+y*sin(TAU*i/k);
  V n=unit(g+e),l=unit(f+e);
  if(r>0){tri(a,a+f*r,a+g*r,m);put(a+g*r,a+f*r,b+f*s,n,l,l,m);}
  if(s>0){tri(b,b+g*s,b+f*s,m);put(b+f*s,b+g*s,a+g*r,l,n,n,m);}
  g=f;
 }
}
void rod(V a,V b,double r,M m,int k){cone(a,b,r,r,m,k);}
void orb(V p,V r,M m,int k,int h){
 push(p,{},r);
 V x{1,0,0};
 for(int i=1;i<=k;i++){
  V y{cos(TAU*i/k),0,sin(TAU*i/k)},a{0,-1,0},b=a;
  for(int j=1;j<=h;j++){
   double t=PI*j/h;V c=x*sin(t)+V{0,-cos(t),0},d=y*sin(t)+V{0,-cos(t),0};
   if(j>1)put(a,b,d,a,b,d,m);
   if(j<h)put(d,c,a,d,c,a,m);
   a=c;b=d;
  }x=y;
 }pop();
}
void torus(V p,double r,double t,M m,V rot,int k,int h){
 push(p,rot);
 V a{1,0,0};
 for(int i=1;i<=k;i++){
  V b{cos(TAU*i/k),sin(TAU*i/k),0},n=a,o=b;
  for(int j=1;j<=h;j++){
   V z{0,0,sin(TAU*j/h)},q=a*cos(TAU*j/h)+z,l=b*cos(TAU*j/h)+z;
   put(a*r+n*t,b*r+o*t,b*r+l*t,n,o,l,m);
   put(b*r+l*t,a*r+q*t,a*r+n*t,l,q,n,m);
   o=l;n=q;
  }a=b;
 }pop();
}
namespace {
struct Map{int w=0,h=0;std::vector<uint8_t> rgb;
 void load(int i){if(w)return;std::ifstream s("maps/"+std::to_string(i)+".rgb",std::ios::binary);s.read((char*)&w,4);s.read((char*)&h,4);if(!s||w<=0||h<=0)throw std::runtime_error("Missing portrait");rgb.resize(w*h*3);s.read((char*)rgb.data(),rgb.size());}
 F at(int x,int y)const{auto p=&rgb[(x+y*w)*3];return F(p[0],p[1],p[2])*(1.f/255.f);}
 F get(F q)const{float x=std::clamp(q.x,0.f,w-1.01f),y=std::clamp(q.y,0.f,h-1.01f);int a=x,b=y;
 F c=blend(blend(at(a,b),at(a+1,b),x-a),blend(at(a,b+1),at(a+1,b+1),x-a),y-b);return c*c;}
}maps[8];
float rf(int i){unsigned k=i;k^=k>>16;k*=0x7feb352d;k^=k>>15;k*=0x846ca68b;k^=k>>16;return k*2.3283064e-10f;}
F environment(F dir){
 F c=blend(sc.haze,sc.zen,satf(dir.y*1.94f+.07f));
 if(sc.ang>0){
  float d=sqrtf(std::max(0.f,2.f-2.f*dotf(dir,sc.sunPos)))/sc.ang;
  c+=sc.disc*(satf(10.5f-10*d)+.32f/(1+.18f*d*d));
 }
 if(sc.st>0&&dir.y>-.025){
  float x=atan2f(dir.x,-dir.z)*110,y=asinf(dir.y)*110;int i=floorf(x),j=floorf(y);
  unsigned a=i+4361*j;float v=rf(a);if(v>.68f){
   float dx=x-i-.2f-.6f*rf(a+22637),dy=y-j-.2f-.6f*rf(a+37);
   c+=F{.88,1,1.3}*(sc.st*std::max(0.f,1-(dx*dx+dy*dy)*46.f)*v*v*v*satf((dir.y+.025f)*6));
  }
 }return c;
}
F trace(F o,F d,float& z,bool secondary=false){
 RTCRayHit ray{};ray.ray={o.x,o.y,o.z,.00055f,d.x,d.y,d.z,0,380.f,~0u,0,0};ray.hit.geomID=RTC_INVALID_GEOMETRY_ID;
 rtcIntersect1(scene,&ray);
 if(ray.hit.geomID==RTC_INVALID_GEOMETRY_ID){z=300;return environment(d);}
 z=ray.ray.tfar;
 auto& h=ray.hit;auto& m=face[h.primID];float a=1-h.u-h.v;
 F p=o+d*z,n=uf(m.na*a+m.nb*h.u+m.nc*h.v);
 if(dotf(n,d)>0)n=n*(-1.f);
 F al=col(m.color);
 if(m.tex>=0){auto& uv=texcoords.at(h.primID);al=maps[m.tex].get(uv[0]*a+uv[1]*h.u+uv[2]*h.v)*al;}
 if(m.color==0x61292a || m.color==0x422031 || m.color==0x16131e){
   float weave=sinf(1420*p.x+315*p.z)*sinf(1530*p.y+210*p.z);
   al=al*(.94f+.105f*weave+.06f*sinf(115*p.y+6*sinf(51*p.x)));
 }
 float fog=1-expf(-sc.density*std::max(0.f,z-2.f));
 if(m.glow>.8f)return blend(al*(1.f+2.25f*m.glow),sc.haze,fog*.64f);
 float nd=dotf(n,sc.key),edge=1.f+dotf(d,n);edge*=edge;
 float shadow=1;
 F hit=p+n*.0006f;
 if(nd>0&&!secondary&&m.tex<0){
  RTCRay r={hit.x,hit.y,hit.z,.001f,sc.key.x,sc.key.y,sc.key.z,0,80,~0u,0,0};
  rtcOccluded1(scene,&r);if(r.tfar<0)shadow=.12f;
 }
 F refl=d-n*(2*dotf(d,n));
 float e=13+134*(1-m.rough);
 float rim=satf(dotf(n,sc.rim));
 F shine=sc.sun*(shadow*powf(satf(dotf(refl,sc.key)),e))+sc.back*powf(satf(dotf(refl,sc.rim)),27.f);
 F lighting=sc.sky*(.86f+.24f*n.y)+sc.sun*(satf(nd)*shadow)+sc.back*(.42f*rim);
 for(int j=0;j<sc.count;j++){
   auto& l=sc.lamps[j];F delta=l.p-p;
   float f=l.r2/(.33f*l.r2+dotf(delta,delta)+1e-8f);
   F dir=uf(delta);
   lighting+=l.c*(f*(.084f+.98f*satf(dotf(dir,n))));
   shine+=l.c*(f*powf(satf(dotf(refl,dir)),e));
 }
 if(m.tex>=0)lighting=blend(lighting,F{.94,.97,.99},.45f);
 F c=al*(lighting*(1-.32f*m.metal)+F{1,1,1}*(2.25f*m.glow));
 c+=shine*blend(F{1,1,1},al,m.metal)*(.044f+1.36f*m.metal)+sc.back*(edge*.29f*rim);
 if(m.metal>.27f&&!secondary){
  float zz;F env=trace(hit,refl,zz,true);
  c+=env*blend(F{1,1,1},al,.74f)*(.62f*m.metal*m.metal+.26f*edge);
 }
 return blend(c,sc.haze,fog);
}
struct Buffer{
 int w,h;std::vector<F> px;
 Buffer(int width,int height):w(width),h(height),px(width*height){}
 F& at(int x,int y){return px[y*w+x];}
 void integral(){
  for(int y=0;y<h;y++){F s{};for(int x=0;x<w;x++){s+=at(x,y);at(x,y)=s+(y?at(x,y-1):F{});}}
 }
 F blur(int x,int y,int r)const{
  int a=std::max(-1,x-r-1),b=std::max(-1,y-r-1),c=std::min(w-1,x+r),d=std::min(h-1,y+r);
  auto q=[&](int i,int j){return (i<0||j<0)?F{}:px[j*w+i];};
  return (q(c,d)-q(a,d)-q(c,b)+q(a,b))*(1.f/((c-a)*(d-b)));
 }
};
uint8_t gamma8(float x,float noise){
 x=std::max(0.f,x);
 float a=x*(2.51f*x+.03f)/(x*(2.43f*x+.59f)+.14f);
 return uint8_t(std::clamp(255.f*sqrtf(satf(a))+.5f+noise,0.f,255.f));
}
}
void renderFrame(int w,int h,int shot,double t,int index){
 if(top)throw std::runtime_error("Transform stack unbalanced");
 if(!device)device=rtcNewDevice("threads=3");
 scene=rtcNewScene(device);rtcSetSceneBuildQuality(scene,RTC_BUILD_QUALITY_LOW);
 if(!face.empty()){
 for(auto& q:face)if(q.tex>=0)maps[q.tex].load(q.tex);
 auto g=rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
 rtcSetSharedGeometryBuffer(g,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,vert.data(),0,sizeof(F),vert.size());
 rtcSetSharedGeometryBuffer(g,RTC_BUFFER_TYPE_INDEX,0,RTC_FORMAT_UINT3,face.data(),0,sizeof(Face),face.size());
 rtcCommitGeometry(g);rtcAttachGeometry(scene,g);rtcReleaseGeometry(g);}
 rtcCommitScene(scene);
 if(index==0)fprintf(stderr,"Shot %02d   %zu faces   focus %.2f   fov %.1f\n",shot,face.size(),sc.focus,sc.fov);
 V f=unit(sc.aim-sc.eye),right=unit(cross(f,{0,1,0}));float scale=tan(sc.fov*PI/360)/h;
 F forward=f, r=right*scale,up=cross(right,f)*scale,origin=sc.eye;
 Buffer buf(w,h),glow(w,h);std::vector<float> depths(w*h);std::vector<uint8_t> rgb(3*w*h);
 #pragma omp parallel for schedule(dynamic,6)
 for(int y=0;y<h;y++)for(int x=0;x<w;x++){
  F dir=uf(forward+r*(2*x+1-w)+up*(h-2*y-1));
  float z;F c=trace(origin,dir,z);
  depths[y*w+x]=z*dotf(dir,forward);
  buf.at(x,y)=c;
  glow.at(x,y)=c*satf((max3(c)-.84f)*.9f);
 }
 rtcReleaseScene(scene);
 Buffer lens=buf;lens.integral();glow.integral();
 #pragma omp parallel for
 for(int y=0;y<h;y++)for(int x=0;x<w;x++){
  int i=y*w+x;F c=buf.px[i];float z=depths[i];
  float rad=std::min(float(h)*.022f,float(sc.dof*h*std::abs(1-sc.focus/std::max(.01f,z))));
  if(rad>.12f){int k=rad; c=blend(k?lens.blur(x,y,k):c,lens.blur(x,y,k+1),rad-k); if(k>=3)c=blend(c,lens.blur(x,y,int(rad*.55f)),.25f);}
  auto halo=[&](int k){
   int l=(k+1)/2;
   return glow.blur(x,y,k)*.54f+(glow.blur(x-l,y,l)+glow.blur(x+l,y,l)+glow.blur(x,y-l,l)+glow.blur(x,y+l,l))*.115f;
  };
  c+=halo(4)*.16f+halo(13)*.15f+halo(36)*.114f;
  float px=float(x)/w-.5f,py=float(y)/h-.5f;
  float vig=1-.96f*(px*px+py*py);
  c=c*(.96f*vig);
  // Preserve hot highlights and separate warm midtones from cool shadows.
  auto film=[](float v){return v<.55f?v:(.55f+.45f*(1.f-expf(-2.222f*(v-.55f))));};
  c={film(c.x*1.03f),film(c.y),film(c.z*.98f+.004f)};
  float grain=(rf(unsigned(i)+index*560063u)-.5f)*2.6f;
  rgb[i*3]=gamma8(c.x,grain);rgb[i*3+1]=gamma8(c.y,grain);rgb[i*3+2]=gamma8(c.z,grain);
 }
 if(fwrite(rgb.data(),1,rgb.size(),stdout)!=rgb.size())exit(2);
}

// Camera edits are applied after blocking. Keep the focus pull relative to the aim.
void reframe(double degrees, double lens) {
    V v=sc.eye-sc.aim;
    double a=degrees*PI/180;
    sc.eye=sc.aim+V{cos(a)*v.x+sin(a)*v.z,v.y,cos(a)*v.z-sin(a)*v.x};
    sc.fov=360/PI*atan(tan(sc.fov*PI/360)/lens);
}

// Capture the same coordinates used by the ray tracer for Blender editing.
namespace {
struct Joint {std::string name,parent;V head,tail,forward;};
std::vector<Joint> skeleton;
std::vector<std::pair<size_t,std::string>> sections;
}
void bindTo(std::string name){
 if(std::getenv("FORGE_RIG")) sections.emplace_back(face.size(),name);
}
void bone(std::string name,std::string parent,V a,V b){
 if(!std::getenv("FORGE_RIG"))return;
 skeleton.push_back({name,parent,world(a),world(b),world({0,0,1})-world({})});
 bindTo(name);
}
void writeRig(int frame){
 std::ofstream out("pose-"+std::to_string(frame));
 for(auto &j:skeleton)out<<j.name<<" "<<j.parent<<" "<<j.head.x<<" "<<j.head.y<<" "<<j.head.z<<" "<<j.tail.x<<" "<<j.tail.y<<" "<<j.tail.z<<' '<<j.forward.x<<' '<<j.forward.y<<' '<<j.forward.z<<"\n";
 if(!frame){
  std::ofstream mesh("bind");
  sections.emplace_back(face.size(),"");
  for(size_t k=1;k<sections.size();k++){
   auto [start,name]=sections[k-1];
   if(name.empty()) continue;
   for(size_t i=start;i<sections[k].first;i++){
    auto &m=face[i];mesh<<name<<" "<<m.color<<" "<<m.tex;
    for(int v=0;v<3;v++){
     auto p=vert[m.a+v];mesh<<" "<<p.x<<" "<<p.y<<" "<<p.z;
     if(m.tex>=0){auto uv=texcoords.at(i)[v];mesh<<" "<<uv.x<<" "<<uv.y;}
    }
    mesh<<"\n";
   }
  }
 }
 skeleton.clear(); sections.clear();
}
