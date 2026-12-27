#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <unordered_map>
#include <vector>
#include <map>
#include <stdexcept>
constexpr double PI=M_PI, TAU=2*PI;
struct V{
 double x=0,y=0,z=0;
 V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
 V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
 V operator-()const{return {-x,-y,-z};}
 V operator*(V b)const{return {x*b.x,y*b.y,z*b.z};}
 V operator*(double k)const{return {x*k,y*k,z*k};}
 V operator/(double k)const{return (*this)*(1/k);}
 V& operator+=(V b){return *this=*this+b;}
 V& operator-=(V b){return *this=*this-b;}
 V& operator*=(double k){return *this=*this*k;}
};
inline V operator*(double k,V a){return a*k;}
inline V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline double len(V a){return sqrt(dot(a,a));}
inline V unit(V a){return a/std::max(1e-18,len(a));}
inline V mix(V a,V b,double t){return a+(b-a)*t;}
inline double sat(double a){return std::clamp(a,0.,1.);}
inline double smooth(double a,double b,double x){double t=sat((x-a)/(b-a));return t*t*(3-2*t);}
inline double hash1(int i){uint32_t a=i;a^=a>>16;a*=0x7feb352d;a^=a>>15;a*=0x846ca68b;a^=a>>16;return a*(1./4294967296.);}
inline V col(unsigned c){V a=V{double((c>>16)&255),double((c>>8)&255),double(c&255)}/255.;return a*a;}
struct M{unsigned color;double metal,rough,glow;int tex;
 M(unsigned c=0xffffff,double m=0,double r=.65,double g=0,int id=-1):color(c),metal(m),rough(r),glow(g),tex(id){}
};
void cam(V,V,double,double=0,double=.012);
void sky(unsigned,unsigned,double);
void light(V,unsigned,double,unsigned,double,unsigned,double);
void point(V,unsigned,double,double);
void sun(V,unsigned,double,double=.012);
void stars(double);
void push(V,V={},V={1,1,1});void pop();
V world(V);
void tri(V,V,V,M);void quad(V,V,V,V,M);
void smoothTri(V,V,V,V,V,V,M);
void textri(V,V,V,V,V,V,V,V,V,M);
void box(V,V,M,V={});void beam(V,V,double,M);
void orb(V,V,M,int=12,int=8);
void rod(V,V,double,M,int=8);void cone(V,V,double,double,M,int=10);
void torus(V,double,double,M,V={},int=36,int=8);
void renderFrame(int,int,int,double,int);
void clearFrame();
enum Actor {FEANOR,FINGOLFIN,GALADRIEL,FINGON,CELEBRIMBOR,ANNATAR,MORDOR,ELENDIL};
void actor(int,int,double,double);

#include <string>
void bone(std::string name,std::string parent,V a,V b);
void bindTo(std::string name);
void writeRig(int frame);
