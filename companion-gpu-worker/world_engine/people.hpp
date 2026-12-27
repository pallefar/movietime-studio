#pragma once
namespace cast {
int scene;
M gold{0xf6c776,.74,.28},silver{0xd7e3ed,.76,.35},iron{0x42546a,.59,.39},skin{0xb87f64,0,.7};
struct Fit{double x,eye,top,chin,left,right;unsigned hair,streak,cloth,cloak;};
Fit refs[]={
 {303,212,37,353,217,388,0x151220,0x373142,0x4b1521,0x1c1c26},
 {418,178,63,287,374,506,0x242737,0x535260,0x183a50,0x0d7380},
 {308,227,49,397,200,415,0xd3a164,0xffdb94,0x80322c,0xa11b32},
 {382,232,51,402,323,522,0x161624,0x3e3951,0x432139,0x642e61},
 {311,256,57,404,217,410,0xbec5ce,0xe4edf9,0x422031,0x11666a},
 {443,197,72,320,402,548,0x934119,0xe59244,0x16131e,0x211c23},
 {346,260,128,398,265,405,0x14111a,0x392937,0x121320,0x1d1521},
 {346,161,75,252,308,406,0x242334,0x383444,0x202c3c,0x1c3143}};
double sq(double x){return x*x;}
#include "dynamics.hpp"
void head(int id,double t){
 auto r=refs[id];bool mask=id==MORDOR;
 double hw=mask?.109:.088,hh=mask?.167:.134;
 double blink=exp(-sq((t-(id==ANNATAR?1.13:scene==20?2.36:2.04))/.056));
 double alarm=scene==20?smooth(2.24,2.52,t):0;
 double speech=id==ANNATAR?.004*sq(sin(10*t))*smooth(.12,.43,t)*smooth(2.,1.62,t):alarm*.003;
 double ox=(id==4||id==6?212:388);
 // Parametric jaw, chin, cheek, brow, nasal bridge and recessed sockets. Project
 // asymmetric source views onto the two sides independently around the eye line.
 if(!mask){
  joint("Jaw","Head",{0,-.035,.035},{0,-.107-speech,.115});
  for(double s:{-1.,1.}){
   double x=s*.037;
   joint("Brow"+side(s),"Head",{x,.026+.004*alarm,.104},{x,.041+.004*alarm,.104});
   joint("Lid"+side(s),"Head",{x,.012-.006*blink,.104},{x,.02-.006*blink,.104});
  }
  bindTo(prefix+"Head");
 }
 struct Pt{V p,n,uv;};
 auto eval=[&](double a,double b){
  double q=sin(a),h=sin(b),front=cos(a),x=q*pow(std::max(.0001,cos(b)),.69)*(1-.18*smooth(-.23,-.93,h));
  double jaw=smooth(-.18,-.93,h);
  double nose=exp(-sq(x/.15)-sq((h+.163)/.24))*.019;
  double brow=exp(-sq((h-.155)/.1)-sq((fabs(x)-.42)/.4))*.004;
  double socket=exp(-sq((h-.04)/.097)-sq((fabs(x)-.43)/.23))*.004;
  double z=.112*pow(std::max(.0001,cos(b)),.86)*(front*.84+.16)+jaw*.070;
  double cheeks=.008*exp(-sq((fabs(x)-.54)/.28)-sq((h+.19)/.19));
  double lips=.006*exp(-sq(x/.34)-sq((h+.58)/.076));
  double chin=.011*exp(-sq(x/.39)-sq((h+.8)/.16));
  double expression=.004*alarm*exp(-sq((h-.16)/.1));
  return V{hw*x,h*hh+(mask?0:expression-speech*smooth(-.52,-.72,h)),
    z+(mask?.016*exp(-sq(x/.125)):nose+brow-socket+cheeks+lips+chin)};
 };
 auto at=[&](double a,double b){
  V p=eval(a,b),n=unit(cross(eval(a+.001,b)-eval(a-.001,b),eval(a,b+.001)-eval(a,b-.001)));
  double h=sin(b),q=p.x/hw;
  double x=r.x+q*(q<0?r.x-r.left:r.right-r.x);
  double y=r.eye+(.065-h)*(h>.065?(r.eye-r.top)/.935:(r.chin-r.eye)/1.065);
  if(!mask){
   // Compress the eye strip between the two lids during a blink.
   double eye=r.eye+(id==ANNATAR?-4*q:-2*q);
   double distance=y-eye;
   double influence=exp(-sq((fabs(q)-.43)/.23)-sq(distance/14));
   y+=blink*influence*(distance>0?12:-14);
   x+=influence*(alarm?2.3:-1.6);
  }
  return Pt{p,n,{ox+x,y,0}};
 };
 M portrait{0xffffff,mask?.23:0,.74,mask?0:.035,id};
 auto face=[&](Pt a,Pt b,Pt c){textri(a.p,b.p,c.p,a.n,b.n,c.n,a.uv,b.uv,c.uv,portrait);};
 Pt row[97];
 for(int j=0;j<=96;j++){
  Pt prev,above;
  for(int k=0;k<=96;k++){
   Pt here=at((k-48)*PI/96.,(j-48)*(PI-.004)/96.);
   if(k&&j){face(above,row[k],here);face(above,here,prev);}
   above=row[k];row[k]=prev=here;
  }
 }
 if(mask){
  orb({0,.007,-.037},{.108,.154,.105},iron,22,15);
  for(double s:{-1.,1.}){
   V a{.082*s,.069,.018},b{.132*s,.177,.04},c{.091*s,.263,.067};
   cone(a,b,.037,.019,iron);cone(b,c,.019,0,iron);
   cone({s*.087,-.02,.024},{s*.145,.047,.003},.032,0,iron);
   cone({s*.083,-.03,.024},{s*.052,-.15,.06},.034,.006,iron);
  }
  return;
 }
 M hair{r.hair,.02,.78},streak{r.streak,.05,.6};
 orb({0,.002,-.053},{.111,.14,.088},hair,26,18);
 // Swept layered hair with continuous normals along thin ribbon bundles.
 auto lock=[&](auto curve,double width,double depth,M color,int K,bool braid=false){
   constexpr int N=7;
   V pp[N],nn[N];
   for(int k=0;k<=K;k++){
    double f=k/double(K),r=width*(.03+.97*sqrt(1-pow(f,2.4)));
    V mid=curve(f),axis=unit(curve(f+.001)-curve(f-.001));
    V h=unit(cross(axis,{0,0,1})),g=unit(cross(h,axis));
    V P[N],D[N];
    for(int j=0;j<N;j++){
     double a=j*TAU/N;
     P[j]=mid+h*(r*cos(a))+g*(depth*r*sin(a));D[j]=unit(h*(cos(a)*depth)+g*sin(a));
    }
    if(k)for(int j=0;j<N;j++){
     int l=(j+1)%N;M m=braid&&k%6==3?(id==FINGON?gold:silver):color;
     smoothTri(pp[j],pp[l],P[l],nn[j],nn[l],D[l],m);
     smoothTri(pp[j],P[l],P[j],nn[j],D[l],D[j],m);
    }
    for(int j=0;j<N;j++){pp[j]=P[j];nn[j]=D[j];}
   }
 };
 for(double s:{-1.,1.}){
  if(id!=ELENDIL){
   V tip{s*.143,.055,-.029};
   cone({s*.083,-.02,.004},tip,.026,.002,skin,10);
   cone({s*.095,-.017,.02},tip,.012,.001,0x995942,10);
  }
  for(int j=0;j<20;j++){
   double rand=hash1(j+42*id);
   auto arc=[&](double f){
    double rad=.982+.064*rand+.019*cos(8*f+j*.19),a=f*2.03+.066*j/20.;
    return V{s*.097*rad*sin(a),.142*rad*cos(a),.046-.0067*j-.028*f+.013*sin(4*f)};
   };
   lock(arc,j%6==1?.005:.010,1.05,j%6==1?streak:hair,12);
   if(j<10){
    auto fine=[&](double v){V p=arc(v);p.x*=.967+rand*.103;p.z+=.013+.011*rand;p.y+=.004*sin(11*v+rand*4);return p;};
    lock(fine,.0019+.0013*rand,.94,j%2?hair:streak,15);
   }
  }
  Guide guide(.49,t,id+2*s,scene==20?1.22:.54,19);
  joint("Hair"+side(s),"Head",{s*.092,.079,0},V{s*.12,-.41,.03}+guide.offset(1));
  for(int j=0;j<33;j++){
   double o=hash1(id+35*j+77),side=hash1(j+147);
   bool braid=(id==FINGON||id==FEANOR||id==FINGOLFIN)&&j<3;
   bool front=j<=7&&id!=ELENDIL&&scene!=15;
   auto strand=[&](double v){
    double wind=(scene==9||scene==10||scene==24)?1:.12;
    double L=(id==ELENDIL?.31:braid?.52:.39)+(braid?0:.19*o);
    double air=.125*v*v*wind*(.5+.45*sin(5*t-4*v+side));
    if(braid)air=.035*v*v*wind*sin(5*t-4*v);
    return guide.offset(v)+V{s*(.084+(braid?.007:.018*side)+.031*v+.009*sin(8*v+(braid?0:o*7))+.007*v*sin(18*v+t))+air+(braid?.006*sin(v*64+j*2.094):0),
      .079-v*L,
      (front?.157*smooth(.018,.58,v)+.031*(braid?.7:side):-.067-.07*v+.067*side)+.011*sin((braid?0:o*6)+v*9+t*2)+(braid?.006*cos(v*64+j*2.094):0)};
   };
   lock(strand,braid?.008:(j%3==2?.003:.009+.004*side),1.2,!braid&&j%3==2?streak:hair,braid?32:14,braid);
   if(front&&!braid){
    auto detail=[&](double v){V p=strand(v);p.z+=.011+.005*o;p.x+=.006*sin(v*15+side*2);return p;};
    for(int fiber=0;fiber<9;fiber++){
     double seed=hash1(117*j+fiber);
     auto fine=[&](double v){V p=detail(v);p.x+=.018*(seed-.5)+.003*sin(13*v+seed*4);p.z+=.003*cos(9*v+seed);return p;};
     lock(fine,.00038+.00036*seed,1.0,fiber%4?hair:streak,15);
    }
   }
  }
  bindTo(prefix+"Head");
 }
 if(scene==10&&id==GALADRIEL){
  V last{-.067,.097,.057};
  for(int i=1;i<=18;i++){double f=i/18.;V p{-.077-.008*cos(6*f+t*4)+.021*sin(PI*f)*smooth(4.,4.9,t),.094-.20*f,.084+.039*sin(PI*f)};
   rod(last,p,.0016,streak,5);last=p;}
 }
}
void tailor(int id,int slot,double t,double u,double step){
 auto r=refs[id];bool mask=id==MORDOR,apron=id==CELEBRIMBOR;
 bool cloak=!mask&&(scene!=16&&scene!=20&&scene!=18);
 M cloth{r.cloth,.04,.86},hem=(id==ANNATAR||id==FINGON||id==GALADRIEL)?gold:silver;
 M body=mask?iron:cloth;
 M outer{r.cloak,.02,.78};
 double X=id==GALADRIEL?.91:mask?1.22:1;
 // shaped doublet
 struct Ring{double y,x,z;};
 Ring shape[]={{.64,.225,.171},{.86,.19,.16},{1.03,.158,.131},{1.19,.176,.134},{1.38,.215,.145},{1.448,.251,.117},{1.498,.159,.091},{1.525,.08,.08}};
 auto vest=[&](int i,double a){
  auto h=shape[i];double fold=.004*cos(31*a+h.y*8)+.002*cos(53*a-4*h.y);
  double flutter=(scene==9||scene==10||scene==15)?smooth(.99,.625,h.y)*(.152-.096*step*sin(a)):0;
  return V{h.x*X*sin(a),h.y,(h.z+fold+flutter)*cos(a)};
 };
 for(int i=1;i<8;i++)for(int j=0;j<52;j++){
  double a=j*TAU/52,b=(j+1)*TAU/52;
  quad(vest(i-1,a),vest(i-1,b),vest(i,b),vest(i,a),body);
  if(i==2||i==1)rod(vest(i,a),vest(i,b),i==2?.019:.005,i==2?M{0x462921}:hem,5);
 }
 cone({0,1.486,0},{0,1.679,.015},.064,.058,id==ELENDIL?M{0x513b33}:M{0x99624d});
 cone({0,1.47,0},{0,1.539,0},.105,.078,body,22);
 torus({0,1.539,0},.078,.004,hem,{PI/2,0,0});
 for(double s:{-1.,1.}){
  if(id==ELENDIL||id==ANNATAR||id==FEANOR){
   rod({0,1.10,.144},{0,1.398,.16},.006,hem);
   for(int j=0;j<4;j++){
    double d=1.114+.051*j;
    V p{0,d,.16};
    for(int k=1;k<=10;k++){
     double f=k*.1;
     V q{s*.12*f,d+.067*f+.015*sin(f*TAU),.161-.04*f*f};
     rod(p,q,.0031,hem,5);
     if(k==5||k==9)cone(q,q+V{-.013*s,.037,.005},.006,0,hem,5);
     p=q;
    }
   }
  }
  if(apron){

   V a{.10*s,1.385,.154},b{.145*s,1.503,.059};
   beam(a,b,.032,0x542522);beam(b,{s*.118,1.453,-.103},.033,0x4e272a);
   box(mix(a,b,.29),{.049,.015,.029},gold,{.77,0,0});
  }
  for(int j=0;j<3;j++){
   V prev;
   for(int k=0;k<15;k++){
    double f=k/14.;
    V p{s*(.165*f+.006*sin(PI*f*4)),1.18+.095*j+.26*f,.154-.085*sq(f)};
    if(k&&p.y<1.46)rod(prev,p,mask?.012:.003,hem,6);
    prev=p;
   }
  }
  if(mask||id==FINGOLFIN||id==ELENDIL||id==FINGON||id==FEANOR){
   for(int j=0;j<3;j++){
    V p{(.228+.014*j)*s*X,1.353+.044*j,0};
    orb(p,{.114,.064,.151},mask?M{0x232934,.48,.37}:iron,18,8);
    push(p+V{0,-.013,0},{PI/2,0,0},{.75,1,1});
    torus({},.147,.005,hem,{},24,5);pop();
   }
   if(mask)for(int j=0;j<3;j++)
    cone({s*(.225+j*.06),1.46,0},{s*(.248+j*.116),1.63-j*.032,-.012},.045,0,iron);
  }
  if(cloak){
   for(int k=0;k<6;k++){
    V a{.058*s,1.43+.012*k,.167},b{(.235+.015*k)*s*X,1.492-.008*k,.068};
    cone(a,b,.018,.042,outer);
    cone(b,{.253*s,1.28,-.135},.039,.111,outer);
   }
   orb({.065*s,1.46,.188},{.025,.027,.009},hem);
  }
 }
 if(id==GALADRIEL){
  orb({0,1.45,.18},{.056,.042,.018},gold);
  orb({0,1.451,.199},{.034,.032,.02},M{0x146cd9,.44,.17,.22},20);
 }
 if(apron){
  Guide hemGuide(.72,t,.3,.44,31);
  for(int i=0;i<32;i++){
   double a=(i-16)/16.,b=a+.0625;
   auto leather=[&](double v,double f){return hemGuide.offset(f)+V{v*(.126+.066*f),1.39-.72*f,.171+.038*f-.051*v*v+.003*sin(24*v)+(scene==15?smooth(.54,1.,f)*(.178-.079*step*v):0)};};
   M hide{0x61292a,.06,.65};
   for(int k=0;k<24;k++){
    double u=k/24.,v=(k+1)/24.;
    quad(leather(a,u),leather(b,u),leather(b,v),leather(a,v),hide);
    if((i==1||i==31)&&k%2==0)rod(leather(a,u)+V{0,0,.001},leather(a,v)+V{0,0,.001},.00095,0xb69165,5);
   }
   rod(leather(a,.02),leather(b,.02),.0025,gold,5);
  }
 }
 if(cloak||mask||id==ANNATAR){
  double wind=scene==24?1.32:(scene==9||scene==10?.94:.29);
  Guide drape(1.37,t,.8,1.4,8);
  auto cape=[&](double f,double v){
   double w=wind*v*v;
   return drape.offset(v)+V{f*(.29+.21*v)+w*(.44+.146*sin(t*4+v*5)),
      1.458-v*1.374+.14*w+.038*v*sin(8*f+3*t),-.119-v*.18-.71*w+.056*sin(18*f-v*5+t*2)+w*.07*sin(t*4+f*7)};
  };
  for(int j=0;j<18;j++)for(int i=0;i<54;i++){
   double a=(i-27)/27.,b=a+1/27.,v=j/18.,w=(j+1)/18.;
   quad(cape(a,v),cape(b,v),cape(b,w),cape(a,w),outer);
   if(j==17)rod(cape(a,w),cape(b,w),.006,hem,4);
  }
 }
}
void limb(int id,double s,V wrist,V tip,bool closed,bool pointing=false){
 bool mask=id==MORDOR;
 auto r=refs[id];
 M sleeve=mask?iron:M{r.cloth},hand=mask?iron:skin,trim=id==ANNATAR?gold:silver;
 V shoulder{s*.215,1.40,0};
 joint("Clavicle"+side(s),"Chest",{0,1.43,0},shoulder);
 V axis=unit(wrist-shoulder),away{s*.45,-1,-.38};
 double bend=sqrt(std::max(.004,.31*.31-sq(len(wrist-shoulder)*.5)));
 V elbow=mix(shoulder,wrist,.495)+unit(away-axis*dot(away,axis))*bend;
 joint("UpperArm"+side(s),"Clavicle"+side(s),shoulder,elbow);
 cone(shoulder,elbow,.092,.068,sleeve,14);
 orb(shoulder,{.089,.094,.1},sleeve);orb(elbow,{.07,.07,.07},sleeve);
 joint("Forearm"+side(s),"UpperArm"+side(s),elbow,wrist);
 for(int i=0;i<24;i++){
  double a=i/24.,b=(i+1)/24.;
  auto r=[](double f){return .073-.03*f+.003*sin(42*f)*exp(-4*f);};
  cone(mix(elbow,wrist,a),mix(elbow,wrist,b),r(a),r(b),sleeve,20);
 }
 for(double d:{.47,.54,.91,.98})rod(mix(elbow,wrist,d-.023),mix(elbow,wrist,d),.076-.029*d,trim);
 if(mask)for(double d:{.2,.45,.67})cone(mix(elbow,wrist,d),mix(elbow,wrist,d+.25),.092-.03*d,.075-.03*d,iron);
 V dir=unit(tip-wrist),w=cross(dir,{0,0,1});
 if(len(w)<.14)w=unit(cross(dir,{0,1,0}));else w=unit(w);
 V front=unit(cross(w,dir));
 double reach=closed?.077:std::clamp(len(tip-wrist)*.51,.063,.095);
 V palm=wrist+dir*reach;
 joint("Hand"+side(s),"Forearm"+side(s),wrist,palm);
 // Elliptical palm sections widen at the metacarpals.
 auto section=[&](double f,double a){
  return wrist+dir*(f*reach)+w*((.027+.014*sin(f*2))*cos(a))+
         front*((.025-.008*f+.002*cos(4*a))*sin(a)+.004*sin(f*PI));
 };
 for(int k=0;k<6;k++)for(int j=0;j<40;j++){
  double a=j*PI/20,b=a+PI/20,u=k/6.,v=u+1./6;
  quad(section(u,a),section(v,a),section(v,b),section(u,b),hand);
 }
 for(int j=0;j<5;j++){
  bool thumb=j==4;
  double f=(j-1.5)*s;
  V p=thumb?wrist+dir*(reach*.38)-w*(.024*s):palm+w*(.020*f)-dir*(.004*f*f);
  double curl=closed?1.0:pointing?(j==1?.02:.83):.115+.037*j;
  double size=thumb?.077:j==3?.061:j==1?.087:.078;
  std::string parent="Hand"+side(s);
  for(int k=0;k<3;k++){
   double angle=curl*(k==0?.49:k==1?1.77:2.86);
   V axis=unit(dir*cos(angle)-front*sin(angle)+w*(.069*f));
   if(thumb)axis=unit(dir*(.66-.18*k)-w*(s*(.78-k*(closed?.85:.33)))-front*(.18+.36*curl));
   V q=p+axis*(size*(k==0?.45:k==1?.31:.24));
   // Keep the index and thumb on the band through the handoff.
   if(scene==20&&s>0&&(thumb||j==0)){
    V contact=tip+V{0,thumb?-.016:.012,-.005};
    q=mix(p,contact,1./(3-k))+V{0,0,k<2?.004:0};
   }
   auto name=std::string(thumb?"Thumb":j==0?"Index":j==1?"Middle":j==2?"Ring":"Little")+std::to_string(k+1)+side(s);
   joint(name,parent,p,q);
   double r=(thumb?.012:.0105)-.00125*k;
   fingerJoint(p,q,r,r-.001,hand,!mask&&k==2,unit(cross(w,axis)));
   if(mask)rod(mix(p,q,.14),mix(p,q,.42),r+.002,silver,8);
   parent=name;p=q;
  }
 }

}
double blow(double t){
 double d=t<1.6?t-11./24:t-59./24;
 return d<0?smooth(0.,-.46,d):.59*smooth(0.,.31,d)-.12*smooth(.31,.53,d)+.53*smooth(.52,1.22,d);
}
void hit(double t){
 double lift=blow(t);
 V a{-.326,1.095+.37*lift,.438+.12*lift},b{.014-.33*lift,1.103+.70*lift,.57-.15*lift};
 V head=b+V{0,.023,0};
 joint("Hammer","Hand.R",a,b);
 rod(a-(b-a)*.36,b,.026,0x714032);
 for(double v:{-.34,-.245,-.15,.22,.78})rod(a+(b-a)*v,a+(b-a)*(v+.049),.031,silver);
 push(head,{0,lift*.35,lift*1.04});
 box({},{.179,.215,.144},M{0x5c5361,.58,.52});
 for(double s:{-1.,1.})box({0,s*.094,0},{.198,.038,.151},iron);
 pop();
 limb(MORDOR,-1,a+V{-.035,0,-.071},a,true);
}
void reaction(int s,double t){
 double pull=smooth(2.45,2.98,t),jerk=smooth(2.25,2.42,t),fall=smooth(2.91,3.55,t);
 V finger{-.189-.057*pull,1.605+.026*jerk-.079*pull-.60*fall,.47-.12*fall};
 V wrist=finger-V{.042,.157,.021};
 V ring=finger+V{.014+.084*pull,-.044+.113*pull,.009};
 if(s<0){
  limb(CELEBRIMBOR,-1,wrist,finger,false);
  joint("Jewel","Hand.R",ring,ring+V{0,.025,0});
  push(ring,{1.27+.11*pull,0,-.21+.53*pull});
  torus({},.015,.0044,gold);
  orb({.001,.018,.001},{.006,.006,.007},M{0x2887c8,.55,.21,.56});
  pop();
 }else{
  V tip=mix({.265,.927,.147},ring+V{.006,0,.006},smooth(1.81,2.4,t));
  limb(CELEBRIMBOR,1,tip+V{.132,-.04,-.026},tip,false,true);
 }
}
void player(int id,int slot,double t,double u){
 prefix=id==ANNATAR?"Annatar:":id==MORDOR?"Sauron:":"Celebrimbor:";
 int n=scene;
 bool walking=n==9||n==10||n==15;
 double phase=TAU*.84*t+slot*1.12,step=walking?sin(phase):0;
 double breath=.003*sin(3*t+slot);
 double bob=walking?(.035*(.42-sq(step))):breath;
 double twist=walking?.101*step:.023*sin(t*2+slot);
 if(n==18)twist=.12*(blow(t)-.5);
 joint("Root","",{},{0,.8,0});
 joint("Pelvis","Root",{0,.8,0},{0,.96+bob,0});
 V look{.08,0,0};
 if(n==8)look={.295-.366*smooth(.95,3.25,t),-.062+.115*u,0};
 if(n==9||n==10)look={.21-.205*smooth(id==GALADRIEL?2.45:1.75,4.2,t)+.028*sin(3*t),id==GALADRIEL?-.08+.12*sin(t):.111,.037*step};
 if(n==15)look={.014+.055*cos(2*t),.371*smooth(slot?1.72:1.04,slot?2.83:2.17,t),0};
 if(n==16)look={.167+.157*smooth(.66,1.94,t)-(slot?0:.32*smooth(2.66,4,t)),slot?-.28:.345,.025};
 if(n==18)look={.35-.26*blow(t),-.09,0};
 if(n==20){double shock=smooth(2.25,2.52,t);look={.18-.24*shock+.02*sin(4*t),-.21+.28*shock+.027*sin(3*t),.035*shock};bob-=.016*shock;}
 if(n==21){
   double v=std::min(t,3.5);
   look={.084-.116*smooth(1.95,2.59,v),
   slot?-.39-.26*smooth(.71,1.8,v)+.86*smooth(2.22,3.49,v):-.49+.71*smooth(.46,2.44,v),.018};
   bob=.006*sin(v*2);t=v;
 }
 if(n==24)look={.02+.059*cos(4*t),-.16+.94*smooth(.49,1.77,t),-.07};
 for(double s:{-1.,1.}){
  V hip{s*.111,.866+bob,0},ankle{s*.146,.083+(walking?.125*std::max(0.,s*cos(phase)):0),.257*s*step+(walking?0:.105*s)};
  if(n==24)ankle.x=s*.29;
  V knee=mix(hip,ankle,.5)+V{0,.012,.055+1.12*(ankle.y-.083)};
  joint("Thigh"+side(s),"Pelvis",hip,knee);
  cone(hip,knee,.116,.071,0x292335);orb(knee,{.073,.07,.073},0x302a31);
  joint("Shin"+side(s),"Thigh"+side(s),knee,ankle);
  cone(knee,ankle,.076,.048,0x34252a);
  joint("Foot"+side(s),"Shin"+side(s),ankle,ankle+V{0,-.029,.16});orb(ankle+V{0,-.029,.05},{.07,.062,.141},0x2b1d22);
  rod(mix(knee,ankle,.07),mix(knee,ankle,.129),.08,iron);
 }
 push({0,bob,0},{0,twist,0});
 joint("Spine","Pelvis",{0,.96,0},{0,1.20,0});
 joint("Chest","Spine",{0,1.20,0},{0,1.49,0});
 tailor(id,slot,t,u,step);
 joint("Neck","Chest",{0,1.49,0},{0,1.6,.019});
 push({0,1.69,.019},look);
 joint("Head","Neck",{0,-.09,0},{0,.12,0});
 head(id,t);pop();
 for(double s:{-1.,1.}){
  V w{s*.266,.848+.043*sq(step),.045-.24*s*step},p=w+V{0,-.123,.046};
  bool closed=false,pointing=false;
  if(n==8&&s<0){p={-.245,1.262-bob,.52};w=p+V{-.02,-.023,-.082};closed=true;}
  if(n==24){p={s*.32,1.075,.46};w=p+V{0,.042,-.09};closed=true;}
  if(n==21&&!slot&&s<0){double h=smooth(2.17,2.79,t);p=mix(p,{-.036,1.346,.218},h);w=mix(w,{-.134,1.285,.23},h);closed=true;}
  if(n==16){
   if((!slot&&s>0)||(slot&&s<0)){
    double h=slot?smooth(1.33,2.5,t):smooth(.23,1.88,t)-smooth(2.53,3.61,t);
    p=mix({s*.201,1.159,.3},{s*.462,1.044-bob,.491},h);
    w=p+V{-.111*s,.084,-.067};pointing=true;
   }else{w={.241*s,1.10,.296};p={.269*s,1.043,.422};}
  }
  if(n==18&&s<0){hit(t);continue;}
  if(n==18){w={.413,1.18,.297};p={.468,1.152,.376};closed=true;}
  if(n==20){reaction(int(s),t);continue;}
  limb(id,s,w,p,closed,pointing);
 }
 bindTo("");
 pop();
}
}
void actor(int id,int slot,double t,double u){cast::player(id,slot,t,u);}
