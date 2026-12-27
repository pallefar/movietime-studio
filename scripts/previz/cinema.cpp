// CPU cinema pass for Studio's evaluated Blender meshes.
// Input is the little-endian MS3D stream emitted by cinema.py. Output is RGB24.
#include <embree4/rtcore.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include <stdexcept>
#include <omp.h>

namespace {
using std::vector;
using U = uint32_t;
struct V {
    float x=0, y=0, z=0;
    V operator+(V v)const{return {x+v.x,y+v.y,z+v.z};}
    V operator-(V v)const{return {x-v.x,y-v.y,z-v.z};}
    V operator*(V v)const{return {x*v.x,y*v.y,z*v.z};}
    V operator*(float s)const{return {x*s,y*s,z*s};}
    V& operator+=(V v){return *this=*this+v;}
};
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
V unit(V a){return a*(1.f/sqrtf(std::max(1e-22f,dot(a,a))));}
float sat(float v){return std::clamp(v,0.f,1.f);}
V mix(V a,V b,float n){return a+(b-a)*n;}
struct Vertex {V p,n;};
struct Face {U a,b,c,smooth;};
struct Mesh {vector<Vertex> vertices; vector<Face> faces;};
struct Material {V color;float metal,rough,glow;};
struct Header {U objects,light;V eye,forward,right,up;float tangent,focus,seconds;};
struct Item {U mesh; Material material;float matrix[12];};
static_assert(sizeof(Item)==76 && sizeof(Header)==68);
template<class T> void read(T* dst, size_t count=1) {
    if(fread(dst,sizeof(T),count,stdin)!=count) throw std::runtime_error("Incomplete scene data");
}
struct Triangle {U a,b,c,material,smooth;};
struct Scene {
    Header shot;
    vector<Vertex> vertices;
    vector<Triangle> triangles;
    vector<Material> materials;
    RTCScene scene;
    V key, sun, haze, ambient, back, rim, practical;
    float density=0, fire=0;
    void append(const Item& item,const Mesh& mesh) {
        const auto m=item.matrix;
        V a{m[0],m[4],m[8]}, b{m[1],m[5],m[9]}, c{m[2],m[6],m[10]}, d{m[3],m[7],m[11]};
        V i=cross(b,c), j=cross(c,a), k=cross(a,b);
        U first=vertices.size(),mat=materials.size();
        for(auto v:mesh.vertices)
            vertices.push_back({a*v.p.x+b*v.p.y+c*v.p.z+d,unit(i*v.n.x+j*v.n.y+k*v.n.z)});
        for(auto f:mesh.faces)
            triangles.push_back({first+f.a,first+f.b,first+f.c,mat,f.smooth});
        materials.push_back(item.material);
    }
    void build(RTCDevice device) {
        scene=rtcNewScene(device);
        rtcSetSceneBuildQuality(scene,RTC_BUILD_QUALITY_LOW);
        RTCGeometry geom=rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
        rtcSetSharedGeometryBuffer(geom,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,vertices.data(),0,sizeof(Vertex),vertices.size());
        rtcSetSharedGeometryBuffer(geom,RTC_BUFFER_TYPE_INDEX,0,RTC_FORMAT_UINT3,triangles.data(),0,sizeof(Triangle),triangles.size());
        rtcCommitGeometry(geom);
        rtcAttachGeometry(scene,geom);
        rtcReleaseGeometry(geom);
        rtcCommitScene(scene);
        // A Scene is reused between cuts. Clear the previous practical light.
        fire=0;
        const float t=shot.seconds;
        key=unit({-.58f,.78f,.44f});
        rim=unit({.65f,.67f,-.89f});
        switch(shot.light){
        case 4:
            ambient={.105,.19,.3};sun={1.87,1.4,.89};haze={.002,.004,.015};
            back={.82,1.72,3.8};density=.013;
            break;
        case 1:
            ambient={.26,.23,.29};sun={1.92,.98,.44};haze={.23,.061,.025};
            back={4.5,1.15,.22};density=.075;
            fire=.93+.08*sin(17*t)+.06*sin(31*t);
            practical={0,1.44,.95};
            break;
        case 2:
            ambient={.16,.22,.35};sun={1.12,1.72,2.1};haze={.056,.13,.26};
            back={1.28,1.8,3.8};density=.065;
            break;
        case 3:
            ambient={.27,.23,.29};sun={2.25,1.29,.5};haze={.88,.47,.23};
            back={3,1.2,.46};density=.023;
            break;
        default:
            ambient={.30,.35,.43};sun={2.3,1.83,1.26};haze={.55,.64,.78};
            back={2.09,1.69,1.34};density=.017;
        }
    }
    bool shadow(V p,V dir)const{
        RTCRay ray{p.x,p.y,p.z,.001f,dir.x,dir.y,dir.z,0,35.f,~0u,0,0};
        rtcOccluded1(scene,&ray);
        return ray.tfar<0;
    }
    V trace(V origin,V dir,float& depth,bool secondary=false)const{
        RTCRayHit ray{};
        ray.ray={origin.x,origin.y,origin.z,.001f,dir.x,dir.y,dir.z,0,150.f,~0u,0,0};
        ray.hit.geomID=RTC_INVALID_GEOMETRY_ID;
        rtcIntersect1(scene,&ray);
        if(ray.hit.geomID==RTC_INVALID_GEOMETRY_ID){
            depth=50;
            float height=sat((dir.y+.08f)*2.1f);
            V zenith=shot.light==3?V{.18,.123,.294}:shot.light==2?V{.009,.022,.076}:V{.088,.35,.72};
            V gradient=mix(haze*1.35f,zenith,height);
            if(shot.light==3 || shot.light==0){
                float sunDisc=sat(dot(dir,unit({.23f,.16f,-1})));
                gradient+=V{1.f,.67f,.18f}*(6.f*powf(sunDisc,740.f)+.56f*powf(sunDisc,12.f));
            }
            return gradient;
        }
        const RTCHit& h=ray.hit;
        const auto& tri=triangles[h.primID];
        const auto& m=materials[tri.material];
        depth=ray.ray.tfar;
        V pos=origin+dir*depth;
        V gn=unit({h.Ng_x,h.Ng_y,h.Ng_z});
        V n=tri.smooth?unit(vertices[tri.a].n*(1-h.u-h.v)+vertices[tri.b].n*h.u+vertices[tri.c].n*h.v):gn;
        if(dot(n,dir)>0)n=n*(-1);
        V hit=pos+gn*(dot(gn,dir)>0?-.0006f:.0006f);
        V albedo=m.color;
        if(m.glow>0){
            float heat=fire>0?fire:1.f;
            return mix(albedo*(.75f+heat*m.glow*2.7f),haze,sat(.018f*depth));
        }
        float ndl=sat(dot(n,key));
        float vis=ndl>0&&!secondary&&shadow(hit,key)?.14f:1;
        V light=ambient*(.65f+.35f*n.y)+sun*(ndl*vis);
        V bounce=back*(.32f*sat(dot(n,rim)));
        V reflected=dir-n*(2*dot(n,dir));
        float edge=1-sat(-dot(n,dir)); edge*=edge*edge;
        float spec=powf(sat(dot(reflected,key)),16.f+84.f*(1-m.rough))*vis;
        float rimSpec=powf(sat(dot(reflected,rim)),18.f);
        V shine=sun*spec+back*rimSpec;
        if(fire>0){
            V offset=practical-pos;
            float d=dot(offset,offset);
            V to=unit(offset);
            light+=V{1.f,.24f,.029f}*(fire*(.03f+sat(dot(to,n)))*.32f/(.14f+d));
            shine+=V{2.8f,.96f,.11f}*(fire*powf(sat(dot(to,reflected)),18.f)/(.15f+d));
            bounce+=V{1.15f,.23f,.025f}*(fire*sat(-n.z));
        }
        V white={1,1,1};
        V col=albedo*(light+bounce)*(1-.28f*m.metal)
            +shine*mix(white,albedo,m.metal)*(.06f+1.28f*m.metal)
            +back*(edge*.23f*sat(dot(n,rim)));
        if(m.metal>.3f && !secondary){
            float dist;
            V environment=trace(hit,reflected,dist,true);
            col+=environment*mix(white,albedo,.67f)*(.52f*m.metal*m.metal+.2f*edge);
        }
        float fog=1.f-expf(-density*std::max(0.f,depth-1.6f));
        return mix(col,haze,fog);
    }
};
struct Image {
    int w,h;
    vector<V> pixels;
    Image(int width,int height):w(width),h(height),pixels(width*height){}
    V& at(int x,int y){return pixels[y*w+x];}
    // An integral image gives a radius-independent filter for glow and defocus.
    void integrate(){
        for(int y=0;y<h;y++){
            V sum;
            for(int x=0;x<w;x++){
                sum+=at(x,y);
                at(x,y)=sum+(y?at(x,y-1):V{});
            }
        }
    }
    V area(int x,int y,int r)const{
        const int x0=std::max(-1,x-r-1),y0=std::max(-1,y-r-1),x1=std::min(w-1,x+r),y1=std::min(h-1,y+r);
        auto s=[&](int a,int b){return a<0||b<0?V{}:pixels[b*w+a];};
        return (s(x1,y1)-s(x0,y1)-s(x1,y0)+s(x0,y0))*(1.f/((x1-x0)*(y1-y0)));
    }
};
unsigned char encode(float c) {
    c=std::max(0.f,c);
    float v=c*(2.51f*c+.03f)/(c*(2.43f*c+.59f)+.14f);
    return static_cast<unsigned char>(255*sqrtf(sat(v))+.5f);
}
void render(const Scene& scene,int w,int h){
    auto cam=scene.shot;
    Image raw(w,h),glow(w,h);
    vector<float> depth(w*h);
    vector<unsigned char> output(w*h*3);
    const float inv=1.f/h;
    #pragma omp parallel for schedule(dynamic,4)
    for(int y=0;y<h;y++){
        for(int x=0;x<w;x++){
            // Diagonal subpixel pair reduces shimmer on wire and jewelry.
            V col;
            float& d=depth[y*w+x];
            d=150;
            for(float q:{-.5f,.5f}){
                V dir=unit(cam.forward+(cam.right*(2*x+1-w+q)+cam.up*(h-2*y-1+q))*(cam.tangent*inv));
                float dist;
                col+=scene.trace(cam.eye,dir,dist)*.5f;
                d=std::min(d,dist*dot(cam.forward,dir));
            }
            raw.at(x,y)=col;
            glow.at(x,y)=col*sat((std::max({col.x,col.y,col.z})-.98f)*.65f);
        }
    }
    Image defocus=raw;
    defocus.integrate();
    glow.integrate();
    #pragma omp parallel for schedule(static)
    for(int y=0;y<h;y++){
        for(int x=0;x<w;x++){
            float z=depth[y*w+x];
            const float softness=cam.light==4?.001f:cam.focus>6?.0065f:.014f;
            float r=std::min(h*.023f,h*softness*std::abs(1.f-cam.focus/std::max(.01f,z)));
            V color=raw.at(x,y);
            if(r>.1f){
                int k=int(r);
                V a=k?defocus.area(x,y,k):color;
                color=mix(a,defocus.area(x,y,k+1),r-k);
            }
            color+=glow.area(x,y,5)*.136f+glow.area(x,y,18)*.115f+glow.area(x,y,38)*.09f;
            float dx=(x+.5f)/w-.5f, dy=(y+.5f)/h-.5f;
            color=color*(.814f*(1.f-.89f*(dx*dx+dy*dy)));
            auto dst=&output[3*(y*w+x)];
            dst[0]=encode(color.x);dst[1]=encode(color.y);dst[2]=encode(color.z);
        }
    }
    if(fwrite(output.data(),1,output.size(),stdout)!=output.size())throw std::runtime_error("Cannot write RGB frame");
}
}
int main(){
    try{
        U h[4];read(h,4);
        if(h[0]!=0x4433534d||!h[1]||!h[2]||h[1]>4096||h[2]>4096||h[3]>200)
            throw std::runtime_error("Invalid stage header");
        vector<Mesh> meshes(h[3]);
        for(auto& m:meshes){
            U counts[2];read(counts,2);
            if(counts[0]>100000||counts[1]>200000)throw std::runtime_error("Invalid mesh");
            m.vertices.resize(counts[0]);m.faces.resize(counts[1]);
            read(m.vertices.data(),counts[0]);read(m.faces.data(),counts[1]);
            for(auto& f:m.faces)if(std::max({f.a,f.b,f.c})>=counts[0])throw std::runtime_error("Invalid face");
        }
        omp_set_num_threads(std::min(4,omp_get_max_threads()));
        RTCDevice device=rtcNewDevice("threads=4");
        if(!device)throw std::runtime_error("Cannot start Embree");
        Scene s;
        while(fread(&s.shot,sizeof(Header),1,stdin)==1){
            if(s.shot.objects>5000)throw std::runtime_error("Too many objects");
            s.vertices.clear();s.triangles.clear();s.materials.clear();
            for(U i=0;i<s.shot.objects;i++){
                Item item;read(&item);
                s.append(item,meshes.at(item.mesh));
            }
            s.build(device);
            render(s,h[1],h[2]);
            rtcReleaseScene(s.scene);
        }
        rtcReleaseDevice(device);
    }catch(const std::exception& e){fprintf(stderr,"Cinema: %s\n",e.what());return 1;}
}
