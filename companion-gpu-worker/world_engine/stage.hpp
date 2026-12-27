#include "forge.hpp"
namespace drama{
void map(double t){
 M walnut{0x68351f,.065,.63},copper{0xb65b32,.61,.43},gilt{0xe0b874,.53,.27};
 for(int i=0;i<6;i++){
  double z=.314+i*.15;
  box({0,.975,z},{2.92,.1,.149},walnut);
  for(int j=0;j<16;j++)box({0,1.0253,z+(hash1(i*19+j)-.5)*.136},{2.88,.0007,.0012},M{j%3?0x794329u:0x502e20u});
 }
 for(double s:{-1.,1.})for(double z:{.34,.919})box({s*1.25,.48,z},{.13,.96,.15},walnut);
 push({0,1.029,.56},{0,-.055,0});
 box({},{.82,.005,.483},0xe3c187);
 for(double s:{-1.,1.})rod({.41*s,.024,-.239},{.41*s,.024,.239},.026,0xe3c187);
 for(int j=0;j<4;j++)for(int k=0;k<76;k++){
   auto p=[&](int h){double a=h*TAU/76;
    return V{(.19+.051*j)*cos(a),.004,.137*sin(a)+.045*sin(3*a+j*2)};};
   rod(p(k),p(k+1),.0014,0x6a4328,4);
 }
 for(int j=0;j<3;j++)for(int k=0;k<3;k++){
  double x=.119*(k-1),z=.096*(j-1);
  rod({x-.096,.005,z-.036},{x+.093,.005,z+.034},.0012,0x93542b,4);
 }
 for(int i=-2;i<3;i++){
  box({i*.17,.006,0},{.016,.002,.48},0x9b7856);
  box({0,.006,i*.097},{.812,.002,.015},0x9b7856);
 }
 pop();
 for(int i=0;i<11;i++){
  V p{.49+.225*hash1(i+153),1.05,.582+.203*hash1(i+63)};
  orb(p,{.029,.029,.04},M{i%3==0?0x07877bu:i%3==1?0x234c9au:0xbb203cu,.37,.09,.04},6,4);
 }
 for(double s:{-1.,1.}){
  V a{-.57+.032*s,1.043,.679},b{-.527+.058*s,1.045,.398};
  rod(a,b,.012,copper);rod(a,{a.x-.024,a.y,a.z+.122},.022,walnut);
  cone(b,b+V{.021,0,-.081},.017,.001,cast::silver);
 }
 rod({-.678,1.056,.449},{-.713,1.056,.828},.028,walnut);
 box({-.679,1.07,.433},{.179,.089,.092},cast::iron);
}
void anvil(double t){
 M black{0x251d23,.49,.5};
 push({.014,0,.57});
 box({0,.366,0},{.696,.732,.472},0x392020);
 for(double y:{.193,.61})box({0,y,0},{.704,.066,.495},black);
 box({0,.752,0},{.583,.071,.39},black);
 cone({0,.72,0},{0,.934,0},.178,.149,black);
 box({0,.91,0},{.561,.134,.31},black);
 cone({.272,.907,0},{.596,.959,0},.079,.009,black);
 for(int i=0;i<16;i++)box({.038*(i-7.5),.979,0},{.031,.003,.302},M{0x49302a,.28,.62});
 box({0,.987,0},{.551,.012,.29},M{0x786061,.43,.57});
 double age=t<1.6?t-11./24:t-59./24;
 double energy=age<-.012?0:exp(-9*std::max(0.,age));
 point({0,.078+1,.085},0xff5d15,.73+2.7*energy,.34);
 torus({0,1.008,0},.079,.017,M{0xffb32c,.55,.09,.98+.74*energy},{PI/2,0,0},76,16);
 if(age>=0&&age<1.04)for(int j=0;j<171;j++){
  double v=age-.071*hash1(j+14),a=hash1(j+457)*TAU,sp=.7+hash1(17*j)*2.8;
  if(v<0)continue;
  auto path=[&](double dt){
   double vy=.092+2.15*hash1(j+754), g=9.81;
   double impact=(vy+sqrt(vy*vy+2*g*1.022))/g;
   double h=1.022+dt*(vy-g*dt*.5);
   if(dt>impact){
    double after=dt-impact;
    h=after*(.34*(impact*g-vy)-g*after*.5);
    dt=impact+after*.65;
   }
   return V{cos(a)*(.056+dt*sp),h,sin(a)*(.053+sp*dt)};
  };
  V p=path(v);
  if(p.y<0)continue;
  cone(p,path(std::max(0.,v-.018)),.0042,.0002,M{j%3==0?0xff6816u:0xffbb39u,0,.35,1.6+hash1(j+127)*3.1},5);
 }
 pop();
}
void shot(int n,double t,double u){
 cast::scene=n;
 double f=.48*u+.52*smooth(0,1,u);
 forge::shot(n,t,u);
 if(n==16){
  map(t);
  V eye=mix({.64,2.38,3.95},{-.264,1.97,2.44},f),target{0,1.3+.061*f,.213};
  cam(eye,target,28-2.42*f,0,.0073);
  for(int i=0;i<2;i++){
   push({i?.477:-.477,0,0});
   actor(i?CELEBRIMBOR:ANNATAR,i,t,u);pop();
  }
 }
 if(n==18){
  anvil(t);actor(MORDOR,0,t,u);
  V eye=mix({-.477,1.31,1.56},{1.35,1.65,3.15},f);
  V aim=mix({0,1.075,.575},{.172,1.234,.23},f);
  cam(eye,aim,30+2*f,0,.009);
 }
 if(n==20){
  double shock=smooth(2.24,2.79,t);
  V eye=mix({-.37,1.51,1.94},{.163,1.727,1.069},f);
  V target{-.071+.071*f,1.51+.132*f,.113};
  double fd=len(eye-target)-.314*(1-smooth(.2,2.15,t));
  cam(eye,target,24.5-2.4*f,fd,.009);
  point({-.324,1.88,.69},0xfffbdb,.31+.45*shock,.364);
  actor(CELEBRIMBOR,0,t,u);
 }
}}
