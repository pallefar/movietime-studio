#pragma once
// Damped, inextensible guides in metres. Integrate from rest for random
// access, with four substeps per film frame and a pinned root.
struct Guide {
 static constexpr int N=8;
 V p[N+1]{}, old[N+1]{};
 Guide(double length,double t,double phase,double gust,double stiffness){
  double step=length/N,dt=1./96;
  for(int j=0;j<=N;j++)old[j]=p[j]={0,-step*j,0};
  for(int i=-48;i<int(std::round(96*t));i++){
   double time=i*dt;
   double air=gust*(.42*sin(4*time+phase)+.25*sin(8*time+phase)+
                      2.7*exp(-sq((time-2.36)/.12)));
   for(int j=1;j<=N;j++){
    V a{air-stiffness*p[j].x,-9.81,air*.4-stiffness*p[j].z};
    V x=p[j];p[j]+=(p[j]-old[j])*.965+a*(dt*dt);old[j]=x;
   }
   for(int k=0;k<5;k++)for(int j=1;j<=N;j++){
    V d=p[j]-p[j-1], correction=d-unit(d)*step;
    p[j]-=correction*(j==1?1:.5);
    if(j>1)p[j-1]+=correction*.5;
   }
  }
 }
 V offset(double v) const {
  double f=sat(v)*N;int i=std::min(int(f),N-1);
  auto q=mix(p[i],p[i+1],f-i);
  return {q.x,0,q.z};
 }
};

std::string prefix;
std::string side(double s){return s<0?".R":".L";}
void joint(std::string n,std::string parent,V a,V b){
 bone(prefix+n,parent.empty()?"-":prefix+parent,a,b);
}
void fingerJoint(V a,V b,double r,double end,M skin,bool nail,V dorsal){
 cone(a,b,r,end,skin,10);
 orb(a,{r,r,r},skin,10,7);
 if(nail){
  orb(b,{end,end,end},skin,10,7);
  V axial=unit(b-a),width=unit(cross(axial,dorsal));
  V p=b-axial*.004+dorsal*(end*.94);
  for(int i=-4;i<4;i++){
   auto edge=[&](double u,double v){
    return p+width*(.005*u)+axial*(v*(.006-.002*u*u))-dorsal*(.0018*u*u);
   };
   double x=i*.25;
   quad(edge(x,-1),edge(x,1),edge(x+.25,1),edge(x+.25,-1),M{0xd6a088,.02,.41});
  }
 }
}
