#pragma once
namespace forge {

// All ornament is modelled in local coordinates so the cameras can travel freely.
static unsigned tint(unsigned c, unsigned d, double a) {
    unsigned out=0;
    for(int k: {0,8,16}) out |= unsigned(((c>>k)&255)*(1-sat(a))+((d>>k)&255)*sat(a)+.5)<<k;
    return out;
}
static M material(unsigned c,double metal,double rough,double glow=0,double fade=1.) {
    return M{tint(0x000000,c,fade),metal*fade,rough,glow*fade};
}
static const M gold{0xca8b3b,.83,.26}, brass{0x976438,.79,.38}, darkbronze{0x50342b,.61,.5},
    patina{0x255357,.48,.42}, charcoal{0x212327,.45,.54}, warmstone{0xa98768,.02,.78};
static V arc(double x,double y,double z,double r,double a) {
    return {x+r*cos(a),y+r*sin(a),z};
}
static V ground(double x,double y,double z,double r,double a) {
    return {x+r*cos(a),y,z+r*sin(a)};
}
static void disk(double x,double y,double z,double r,double h,M m,int sides=32) {
    rod({x,y-h*.5,z},{x,y+h*.5,z},r,m,sides);
}
static void edging(V a,double radius,double wire,M m,int sides=40) {
    torus(a,radius,wire,m,{PI*.5,0,0},sides,6);
}
static void moulding(V p,double r,double lo,double hi,double wire,M m,int steps=16) {
    auto f=[&](double a){return arc(p.x,p.y,p.z,r,a);};
    for(int i=0;i<steps;i++) rod(f(lo+(hi-lo)*i/steps),f(lo+(hi-lo)*(i+1)/steps),wire,m,6);
}

// Glazed windows with cut stone voussoirs, doubled mullions and brass lozenge tracery.
static void window(double cx,double z,int seed) {
    push({cx,.68,z});
    double r=1.00, rise=2.28;
    M chalk{0xc7ab85,.05,.79};
    M sunwash{0xffe6bc,.0,.76,1.25};
    for(int j=0;j<20;j++) {
        double f=double(j)/20;
        M glass{tint(0xe4ceab,0xffffee,f),0,.86,1.0+.87*f};
        box({0,rise*(f+.025),0},{2*r,.115,.04},glass);
    }
    V top{0,rise,.03};
    for(int j=0;j<20;j++) {
        double a=PI*j/20,b=PI*(j+1)/20;
        V a0=arc(0,rise,.028,r,a),b0=arc(0,rise,.028,r,b);
        tri(top,a0,b0,sunwash);
        V a1=arc(0,rise,.26,r+.20,a),b1=arc(0,rise,.26,r+.20,b);
        M stone{tint(0x977154,0xd4b898,hash1(seed+j))};
        quad(a0,b0,b1,a1,stone);
        quad(a1,b1,b1-V{0,0,.24},a1-V{0,0,.24},stone);
        if(j%2==0) rod(a0,a1,.008,darkbronze,5);
    }
    for(int s:{-1,1}) {
        box({s*1.10,rise/2,.095},{.20,rise,.21},chalk);
        rod({s*.996,0,.28},{s*.996,rise,.28},.041,brass,8);
        rod({s*1.198,0,.16},{s*1.198,rise,.16},.055,chalk,8);
        for(int k=0;k<6;k++) box({s*1.09,.205+.4*k,.21},{.16,.393,.08},warmstone);
    }
    moulding({0,rise,.28},1.,0,PI,.038,brass,26);
    moulding({0,rise,.245},1.20,0,PI,.036,chalk,26);
    for(double x:{-.5,0.,.5}) {
        double y=rise+sqrt(1-x*x);
        box({x,y*.5,.135},{.044,y,.065},patina);
        rod({x,0,.17},{x,y,.17},.010,brass,5);
    }
    for(double y:{.16,1.22,2.27}) box({0,y,.145},{2.03,.047,.085},patina);
    // Clip each sloping lead strip to the arched reveal.
    for(int side:{-1,1}) for(int i=-5;i<=17;i++) {
        double q=.297*i;
        double a=std::max(-1.,-q/1.26),b=std::min(1.,(rise+1.-q)/1.26);
        if(a>=b) continue;
        auto inner=[=](double x){return 1.-x*x-pow(std::max(0.,q+1.26*x-rise),2);};
        double x0=a,x1=b;
        for(int j=0;j<=32;j++) {
            double xx=a+(b-a)*j/32.;
            if(inner(xx)>=-1e-6) {x0=xx;break;}
        }
        for(int j=32;j>=0;j--) {
            double xx=a+(b-a)*j/32.;
            if(inner(xx)>=-1e-6) {x1=xx;break;}
        }
        if(x1>x0+.03 && inner((x0+x1)*.5)>0)
            rod({side*x0,q+1.26*x0,.092},{side*x1,q+1.26*x1,.092},.008,darkbronze,4);
    }
    torus({0,2.36,.187},.352,.027,brass,{},32,6);
    for(int j=0;j<8;j++) {
        V a=arc(0,2.36,.19,.175,j*PI*.25);
        torus(a,.148,.014,patina,{},14,4);
    }
    box({0,-.055,.126},{2.6,.139,.54},chalk);
    box({0,-.155,.112},{2.39,.064,.38},brass);
    pop();
}

static void lamp(V p,double scale,double glow) {
    push(p,{},V{scale,scale,scale});
    rod({0,.335,0},{0,4.6,0},.011,darkbronze,6);
    cone({0,.15,0},{0,.349,0},.18,.025,brass,8);
    cone({0,-.213,0},{0,-.13,0},.084,.18,darkbronze,8);
    cone({0,-.13,0},{0,.15,0},.138,.161,{0xffb452,.03,.77,glow},8);
    for(int k=0;k<8;k++) {
        double a=k*PI/4;
        rod(ground(0,-.15,0,.153,a),ground(0,.15,0,.178,a),.014,darkbronze,5);
    }
    orb({0,-.24,0},{.047,.07,.047},gold,8,4);
    for(double y:{-.139,.15}) edging({0,y,0},.17,.014,gold,12);
    pop();
}

static void shelf(double x,double z,int seed) {
    push({x,0,z});
    const M oak{0x623720,.04,.68};
    box({0,1.5,-.135},{1.4,3.,.15},{0x321f18});
    for(int s:{-1,1}) box({s*.736,1.52,0},{.11,3.04,.38},oak);
    for(int j=0;j<5;j++) {
        double y=.25+j*.52;
        box({0,y,0},{1.52,.083,.46},oak);
        box({0,y-.012,.24},{1.53,.014,.014},brass);
        unsigned colors[6]={0x9b4726,0x476367,0x392438,0xad8750,0x623631,0x735546};
        for(int k=0;k<8;k++) {
            int m=seed+j*60+k*3;
            double xx=-.595+.17*k;
            if((k==1||k==5)&&j%2) {
                double h=.26+hash1(m)*.09;
                cone({xx,y+.04,.082},{xx,y+h*.76,.082},.07,.077,patina,8);
                cone({xx,y+h*.76,.082},{xx,y+h,.082},.077,.031,patina,8);
                disk(xx,y+h,.082,.046,.026,gold,8);
                continue;
            }
            double h=.22+.193*hash1(m+1), w=.09+.063*hash1(m+2);
            box({xx,y+.045+h*.5,.076},{w,h,.252},M{colors[int(hash1(m)*5.999)]});
            for(double f:{.18,.79}) box({xx,y+.046+h*f,.206},{w,.012,.014},brass);
        }
    }
    box({0,3.02,0},{1.69,.13,.61},oak);
    box({0,3.11,.03},{1.51,.053,.5},brass);
    pop();
}

static void eregion(int n,double t) {
    sky(0x465f88,0xecc298,.018);
    light({-.65,.80,.54},0xffe6bb,.91,0x93b5e5,.28,0xffce8f,1.04);
    point({-2.,2.85,-1.7},0xffce84,.68,1.52);
    point({2.27,1.6,-.6},0xffb770,.32,1.13);
    // Rear gallery. Window glass is backed by stone to prevent leaks at grazing angles.
    box({0,2.3,-4.76},{23,5.8,.24},warmstone);
    for(int j=0;j<13;j++) for(int k=-9;k<=9;k++) {
        unsigned c=tint(0x73523c,0xa78364,hash1(382+j*87+k));
        box({k*1.25+(j%2)*.625,j*.43+.214,-4.56},{1.234,.423,.204},M{c,.02,.82});
    }
    for(int k=-2;k<=2;k++) {
        double x=k*4.68-.24;
        if(std::abs(k)<=1) window(x,-4.38,6861+k*83);
        for(int s:{-1,1}) {
            double xx=x+s*1.4;
            rod({xx,.0,-4.34},{xx,4.51,-4.34},.154,warmstone,12);
            for(double y:{.065,.19,.41,2.965,3.107,4.33})
                disk(xx,y,-4.34,.206,.078,y<.38?warmstone:brass,12);
            beam({xx,3.25,-4.25},{xx+s*.84,4.19,-4.25},.143,darkbronze);
        }
        box({x,4.39,-4.13},{4.70,.22,.52},darkbronze);
        if(k>=-1&&k<=0) shelf(x+2.34,-4.05,87+k*200);
    }
    for(int j=-7;j<=7;j++) for(int k=-5;k<=5;k++)
        box({k*1.65,-.08,j*1.202},{1.642,.16,1.19},M{tint(0x4c372c,0x90725c,hash1(868+j+k*79)),.08,.72});
    for(int s:{-1,1}) {
        box({s*6.4,2.,-.8},{.26,5.3,12.},warmstone);
        box({s*3.97,.65,-2.14},{2.42,.15,1.05},M{0x4c3021});
        for(int j=0;j<9;j++) {
            double xx=s*(2.94+j*.244),h=.2+.31*hash1(j*32+s*101);
            cone({xx,.71,-2.25},{xx,.71+h,-2.25},.086,.060,j%2?brass:patina,9);
            disk(xx,.71+h,-2.25,.078,.033,darkbronze,9);
        }
        lamp({s*2.7,2.51,-2.03},.95,2.22);
        lamp({s*3.37,2.93,-3.46},.72,1.85);
        for(int j=0;j<4;j++) {
            double z=-3.6+1.91*j;
            box({0,4.31,z},{13,.26,.23},darkbronze);
            box({s*5.48,2.2,z},{.45,4.4,.51},darkbronze);
            beam({s*5.48,2.3,z},{s*3.68,4.31,z},.21,darkbronze);
        }
    }
    // Slow dust in the distant sunbeam, never in front of the performers.
    if(n==16) for(int i=0;i<90;i++) {
        V p{-3.2+6.4*hash1(i*5)+.055*t,.8+2.95*hash1(i*5+1)+.026*sin(t+i),-3.63+1.5*hash1(i*5+2)};
        double d=.0018+.003*hash1(i*5+3);
        tri(p+V{-d,-d,0},p+V{d,-d,0},p+V{0,d,0},M{0xffe4ae,0,.5,1.13});
    }
}

// Cooling basalt shears into jointed columns. Each column has a tilted, sheared cap,
// a rough crust, and a narrow orange edge on its hot side.
static void column(double x,double z,double radius,double height,int id,double hot,double bottom=-.41) {
    constexpr int N=7;
    V rim[5][N];
    for(int k=0;k<5;k++) for(int j=0;j<N;j++) {
        double f=k*.25;
        double a=TAU*(j+.16*hash1(id+2*j))/N+hash1(id+58);
        double r=radius*(.89+.31*hash1(id+3*j)+.066*hash1(id+k*7+j))*(1.-.048*k);
        rim[k][j]=ground(x+.15*radius*f,bottom+height*f+radius*.24*(hash1(id+22*k+5*j)-.5),z,r,a);
    }
    for(int j=0;j<N;j++) {
        int l=(j+1)%N;
        double h=hash1(id+j+6);
        for(int k=0;k<4;k++) {
            double q=hash1(id+7*j+27*k);
            unsigned rgb=tint(0x17131b,0x42353b,h*.6+.32*q);
            M m{rgb,.12,.66,.03+.09*hot};
            quad(rim[k][j],rim[k][l],rim[k+1][l],rim[k+1][j],m);
            if(q>.65) {
                V r=rim[k][j],s=rim[k+1][j];
                V off=(s-r)*.25+V{.015,.0,.01};
                tri(r,r+off,s,{0xb94510,.1,.59,.48*hot*(q-.65)});
            }
        }
        tri(rim[4][j],rim[4][l],{x+.13*radius,bottom+height-.04*radius,z},{0x362932,.05,.84});
    }
}
static void firefall(double t,double amount) {
    for(int i=-18;i<18;i++) {
        double a=i*.225;
        for(int j=0;j<21;j++) {
            double h=.31*j-.36,b=a+.225;
            auto p=[t](double x,double y) {
                return V{x-2.85+.22*sin(y*2.35)+.12*sin(y*5.2), y,
                         -6.68+.54*sin(x*1.23+y*.51)+.042*sin(16*x+y*5.2+t)};
            };
            double glow=(.74+.26*sin(t*4.3+i+j))*(1-smooth(.06,3.8,std::abs(a)))*(.74+.32*cos(.87*j+i*.45));
            unsigned rgb=tint(0xa21808,0xffba39,sat(glow));
            quad(p(a,h),p(b,h),p(b,h+.32),p(a,h+.32),material(rgb,.08,.56,(2.75+2.42*glow)*glow,amount));
        }
    }
    for(int i=0;i<43;i++) {
        double a=hash1(104+i*7)*4.7-2.35;
        double w=.009+hash1(i*87+541)*.045;
        auto p=[a,t,i](double y,double dx) {
            double j=y+t*.76;
            return V{-2.88+a+.22*sin(y*2.35)+.12*sin(y*5.2)+.052*sin(i+j*3.94)+dx,y,-5.95+.12*sin(2.1*y+i)};
        };
        for(int k=0;k<16;k++) {
            double y=k*.4-.45;
            double e=(.56+.42*sin(k+i+3*t));
            quad(p(y,-w),p(y,w),p(y+.4,w),p(y+.4,-w),
                 material(0xff7624,.01,.43,1.3+1.6*e,amount));
        }
    }
}
static void sparks(double t,double alpha) {
    for(int i=0;i<260;i++) {
        double f=fmod(hash1(i*17+10)+t*(.09+.13*hash1(i)),1.);
        V p{-3.73+8.8*hash1(i*6)-1.21*f+.26*sin(i+6*f),
            -.43+5.88*f,-5.32+hash1(91+i)*4.3};
        double h=.017+.06*pow(hash1(i*5),4);
        double s=.1+1.7*sin(f*PI);
        M m=material(tint(0xfa3a08,0xffda73,hash1(i*11)),.04,.63,2.25*s,alpha);
        V a{h*.12,0,0},b{.24*h,h,0};
        quad(p-a,p-b*.6,p+a,p+b,m);
    }
}
static void doom(double t) {
    sky(0x140b11,0x802315,.057);
    light({-.7,.58,.67},0xffbd83,.88,0x9c94b1,.24,0xff5726,2.5);
    point({-2.,1.21,-1.92},0xff5817,2.7,1.38);
    point({1.8,.12,-.74},0xfa3810,1.44,.94);
    // Secondary opening on the right, visible only at the start of the pullback.
    box({3.54,1.34,-5.65},{5.45,3.5,.18},M{0xf4400f,.03,.68,1.27+.16*sin(2.4*t)});
    box({0,2.7,-8.01},{27,9,.56},M{0x281622});
    box({0,-.165,0},{22,.29,15},M{0x201c24,.13,.69});
    firefall(t,1.);
    for(int i=-11;i<12;i++){
        double x=.89*i;
        double hot=1.-smooth(.4,4.,std::abs(x+2.86));
        double h=1.+5.47*pow(1-hot,.55);
        if(std::abs(x-3.1)<1.02) h=.47+hash1(i*4);
        column(x,-5.08+.31*hash1(i+435),.73,h+.8*(hash1(13*i)-.5),673+137*i,hot);
        column(x,-4.73,.79,3.35,1275+383*i,.16,3.31+.8*hash1(i*28));
    }
    for(int i=0;i<49;i++) {
        double x=-6.66+hash1(17+i*13)*13.32,z=-4.15+hash1(23+i*47)*2.27;
        double h=.45+1.12*pow(hash1(37+i*7),3);
        if(std::abs(x)<1.5)h*=.61;
        column(x,z,.27+.43*hash1(i*62),h,i*1019,1.);
    }
    for(int s:{-1,1}) for(int i=0;i<26;i++) {
        double r=.35+.44*hash1(i*79+s);
        column(s*(3.46+.76*hash1(i*39+s)),-3.12+i*.26,r,
               1.24+4.4*hash1(i*5+s+3),23261*i+s,.5);
    }
    for(int j=0;j<3;j++) {
        auto fissure=[j](double p,double k) {
            return V{p,.03+.008*j,-2.61-.38*j+.12*sin(p*6.53+j)+.08*sin(p*21.55)+k};
        };
        for(int i=-80;i<80;i++) {
            double a=.093*i,b=.093*(i+1),w=.028+.016*sin(i*8.);
            quad(fissure(a,-w),fissure(b,-w),fissure(b,w),fissure(a,w),
                 {0xff6914,.0,.3,1.8+.6*cos(9.*a+t*3)});
        }
    }
    sparks(t,1.);
}

static void goldband(int n,double t,double u);
static void pouring(double t,double u);
static void silmarils(int n,double t,double u);
void shot(int n,double t,double u) {
    if(n==16||n==20)eregion(n,t);
    else if(n==17)pouring(t,u);
    else if(n==6||n==22||n==26)silmarils(n,t,u);
    else if(n==18)doom(t);
    else if(n==19||n==23)goldband(n,t,u);
}

// The ring uses a rounded closed lathe profile with continuous tangent normals.
// No seams, bezels, wire borders or ornament. The single inner glint is heat.
static constexpr double circleFraction=.548; // diameter as a fraction of picture height at the 22 / 23 cut
static constexpr double bandR=.115;
static constexpr double bandBore=.100;
static void bandmesh(double heat,double t) {
    constexpr int N=180;
    struct Profile {double r,z,nr,nz;};
    std::vector<Profile> edge;
    for(int j=0;j<=12;j++) {
        double a=PI*(j/12.-.5);
        // convex outside and rounded shoulder
        double nr=cos(a)/.008,nz=sin(a)/.033;
        double l=hypot(nr,nz);
        edge.push_back({bandR+.008*cos(a),.033*sin(a),nr/l,nz/l});
    }
    for(int j=0;j<=4;j++) {
        double a=PI*.5*(1+j/4.);
        edge.push_back({.104+.004*cos(a),.029+.004*sin(a),cos(a),sin(a)});
    }
    for(double z:{.004,.002,-.002,-.004}) edge.push_back({bandBore,z,-1,0});
    for(int j=0;j<=4;j++) {
        double a=PI*(1.+j/8.);
        edge.push_back({.104+.004*cos(a),-.029+.004*sin(a),cos(a),sin(a)});
    }
    for(int i=0;i<N;i++) {
        double a=TAU*i/N,b=TAU*(i+1)/N;
        V ca{cos(a),sin(a),0},cb{cos(b),sin(b),0};
        int count=int(edge.size());
        for(int j=0;j<count;j++) {
            Profile lhs=edge[j],rhs=edge[(j+1)%count];
            auto p=[](V d,Profile k){return d*k.r+V{0,0,k.z};};
            auto norm=[](V d,Profile k){return d*k.nr+V{0,0,k.nz};};
            V la=p(ca,lhs),ra=p(ca,rhs),lb=p(cb,lhs),rb=p(cb,rhs);
            V nla=norm(ca,lhs),nra=norm(ca,rhs),nlb=norm(cb,lhs),nrb=norm(cb,rhs);
            double hot=0.;
            if(lhs.nr<-.99&&rhs.nr<-.99) {
                double d=std::abs((lhs.z+rhs.z)/2.);
                hot=heat*(1-smooth(.0008,.004,d))*(.5+.45*cos(a+5*t));
            }
            M aurum{tint(0xffb337,0xffd474,hot),.992,.12,.018+hot*.98};
            smoothTri(la,lb,rb,nla,nlb,nrb,aurum);
            smoothTri(la,rb,ra,nla,nrb,nra,aurum);
        }
    }
    // A soft contact stain on the dark ash.
    orb({0,-.12289,0},{.032,.00037,.038},M{0x0d0a11},24,4);
}

static void goldband(int n,double t,double u) {
    bool insert=n==23;
    double v=.16*u+.84*smooth(-.03,1.055,u);
    double theta=(insert?1.18:1.291)*v;
    double exposure=insert?1.:1.-.94*smooth(.87,1.,u);
    double heat=insert?smooth(.09,.9,u):.67*smooth(.848,.962,u);
    double flash=insert?pow(smooth(.847,1.,u),3.):0.;
    const double fov=29.;
    // Front inner wall is a touch nearer than the centre of the profile.
    double dist0=insert?.029+bandBore/(circleFraction*tan(fov*PI/360.)):.591;
    double distance=dist0+v*(insert?.044:.13);
    V eye{distance*sin(theta),.042*v,distance*cos(theta)};
    V target{0,-.005*v,0};
    double focus=len(eye-target)-.085*sin(theta)-.011;
    if(insert)focus-=.062*(1-smooth(0.,.21,u));
    cam(eye,target,fov,focus,insert?.044:.022);
    sky(0x161926,0x36211c,.071);
    light({-.47,.78,.32},0xffddaa,.64,0xa0a6cc,.125,0xff9f4e,.9*exposure);
    point({-.27,.17,.12},0xffd17c,.8,.153);
    point({.21,.07,-.29},0xff690d,1.52*exposure,.24);
    point({.088,.094,.111},0xffdf8f,.16+1.84*flash,.049);
    // Rough cooled lava, small inclusions and darker rake marks.
    box({0,-.203,0},{4,.16,4},M{0x242128,.16,.75});
    for(int i=0;i<570;i++) {
        double x=hash1(87*i+12)*1.46-.73,z=hash1(177*i+5)*.81-.59;
        if(std::abs(x)<.042&&std::abs(z)<.06)continue;
        double h=.0006+.007*pow(hash1(653+i*778),5.);
        unsigned c=tint(0x17141c,0x433634,hash1(i*185));
        orb({x,-.123,z},{h*1.26,h*.61,h*.8},M{c,.13,.69},5,3);
    }
    for(int j=0;j<21;j++) {
        double a=(PI*.26+PI*.076*j);
        double radius=.86+.19*hash1(j*117);
        double h=.22+.24*hash1(j*709);
        column(-radius*cos(a),-radius*sin(a),.138,h,614+j*221,.0,-.229);
    }
    for(int j=0;j<29;j++) {
        double a=-.75+PI*1.11*j/28;
        double radius=1.38;
        double h=.79+.35*hash1(j*709);
        column(-radius*cos(a),-radius*sin(a),.153,h,j*3567,.0,-.258);
    }
    // Orange ribbons of fire behind the stone; reflected in the curved gold.
    for(int j=0;j<32;j++){
        double x=hash1(38+j*51)*1.96-1.42;
        double y=-.176+.4*hash1(j*15);
        V p{x,y,-.68-.08*hash1(j*76)};
        V dir{.4+.22*cos(t*1.77+j),1.,0.};
        double h=.023+.117*hash1(55+j*76);
        double d=.004+.024*hash1(j*91);
        M m=material(tint(0xeb3004,0xff8c16,hash1(j+529)),.0,.81,.98+hash1(j*272),exposure);
        if(std::abs(x)>.16||j%4==0) cone(p,p+dir*h,d,0,m,6);
    }
    for(int i=0;i<63;i++) {
        double x=-.6+.95*hash1(i+571),f=fmod(t*.29+hash1(i*78+8),1.);
        V p{x+.021*sin(7*f+i),-.146+.49*f,-.29-.64*hash1(i*24)};
        if(p.x>.05&&p.z>-.2)continue;
        double d=.00067+.0021*hash1(i*4);
        orb(p,{d,d*1.42,d},material(0xff7d1c,.0,.61,1.64,exposure),5,3);
    }
    // Broad luminous openings outside the lens give gold shape under the moving lens.
    box({-.17,.518,.36},{1.4,.15,.78},M{0xffd188,.0,.95,.93},{-.39,0,-.12});
    box({.178,.041,1.29},{.226,.93,.01},M{0xffc674,.0,.9,1.53},{0,0,.25});
    box({1.17,.0,.231},{.02,.94,.198},M{0xffdaae,.0,.8,1.68},{.15,0,0});
    box({-.33,.064,.412},{.058,.48,.019},M{0xffd89d,.0,.82,1.8},{0,-.54,-.22});
    box({.505,-.041,-.38},{.023,.211,.017},material(0xffbf57,.0,.61,.86+flash*6,exposure),{0,0,-.28});
    bandmesh(heat,t);
}
} // namespace forge

namespace forge {

static constexpr double trough=.139, width=.023;
static void castingBlock(){
    // The top face has an actual open, bevelled slot. Square contours coincide at each corner.
    const M clay{0x957664,.04,.89},dust{0x6d5448,.03,.87},ash{0x382928,.0,.93};
    const int slices=128;
    for(int i=0;i<slices;i++){
        double a=TAU*i/slices,b=TAU*(i+1)/slices;
        auto at=[](double t,double y,double r,bool square=false){
            return ground(0,y,0,square?r/std::max(std::abs(cos(t)),std::abs(sin(t))):r,t);
        };
        auto strip=[&](double r,double y,double R,double Y,M shade,int mode=0){
            quad(at(a,y,r,mode==2),at(a,Y,R,mode>0),at(b,Y,R,mode>0),at(b,y,r,mode==2),shade);
        };
        double ri=trough-width,ro=trough+width;
        tri({0,0,0},at(a,0,ri-.007),at(b,0,ri-.007),clay);
        strip(ri-.007,.0,ri,-.004,dust);
        strip(ri,-.004,ri+.002,-.027,ash);
        strip(ri+.002,-.027,ro-.002,-.027,M{0x211d1f});
        strip(ro-.002,-.027,ro,-.004,ash);
        strip(ro,-.004,ro+.007,.0,dust);
        strip(ro+.007,0,.259,0,clay,1);
        strip(.259,0,.273,-.012,dust,2);
        strip(.273,-.012,.273,-.122,M{0x715048},2);
    }
    box({0,-.126,0},{.57,.026,.57},darkbronze);
    for(int s:{-1,1}) {
        for(double y:{-.119,-.097}) {
            box({0,y,s*.275},{.554,.011,.008},brass);
            box({s*.275,y,0},{.008,.011,.554},brass);
        }
        for(int p:{-1,1}){
            box({s*.26,-.072,p*.26},{.045,.106,.045},darkbronze);
            rod({s*.26,-.072,p*.265},{s*.26,-.072,p*.288},.009,brass);
        }
    }
    // Individual flecks of grit and pitting survive the focus travel.
    for(int i=0;i<3050;i++) {
        double x=.515*(hash1(i*178+99)-.5),z=.515*(hash1(i*556+951)-.5);
        if(std::abs(hypot(x,z)-trough)<width+.007)continue;
        double r=.00028+.0018*pow(hash1(i*71+466),3.);
        M m{tint(0x413333,0xd4b68f,hash1(i*357+495)),.02,.93};
        V p{x,.00004,z},a=p+V{r,0,r*.26},b=p+V{0,0,-r},c=p+V{-r,0,r*.69};
        tri(a,b,c,m);
        if(i%4==0) {
            V e=p+V{0,r*.71,0};
            tri(a,b,e,m);tri(b,c,e,m);tri(c,a,e,m);
        }
    }
    for(int i=0;i<10;i++) {
        double a=hash1(42+86*i)*TAU;
        double r=trough+width+.007;
        V p=ground(0,.00013,0,r,a);
        for(int j=0;j<6;j++){
            a+=(hash1(83+i*617+j)-.5)*.11;
            r+=.004+.009*hash1(i*193+j);
            V q=ground(0,.00013,0,r,a);
            V w=V{sin(a),0,-cos(a)}*(.00069-.000086*j);
            quad(p-w,p+w,q+w,q-w,ash);
            p=q;
        }
    }
}

static constexpr double lipHeight=.363;
static void crucible(double u){
    V lip{0,lipHeight,-trough};
    const M graphite{0x292326,.18,.79}, oxidized{0x312c29,.37,.73};
    const double r=.174,a=-.623-.031*sin(u*PI);
    V axis=lip+V{-r*cos(a)+.082*sin(a),-r*sin(a)-.082*cos(a),0};
    // Forged clevis and hand wheel, with a ceramic bushing around the trunnion.
    for(int s:{-1,1}) {
        V pin=axis+V{0,0,s*.188};
        V elbow={-.462,pin.y,pin.z};
        V foot={elbow.x,-.14,pin.z};
        beam(pin,elbow,.045,oxidized);
        beam(elbow,foot,.052,darkbronze);
        beam(elbow-V{0,.183,0},pin,.023,oxidized);
        for(double y:{-.10,-.084,.199,.225})disk(foot.x,y,foot.z,.042,.016,brass,8);
        rod(pin,pin+V{0,0,.051*s},.059,charcoal,16);
        rod(pin,pin+V{0,0,.055*s},.039,brass,16);
        rod(pin-V{0,0,.088*s},pin+V{0,0,.079*s},.023,darkbronze,6);
        torus(pin+V{0,0,.049*s},.052,.005,brass);
        rod(elbow-V{0,0,.037},elbow+V{0,0,.037},.046,brass,10);
    }
    push(lip,{0,0,a});
    for(int i=0;i<48;i++){
        double a=TAU*i/48,b=TAU*(i+1)/48;
        auto edge=[&](double v,double R,double y) {
            return ground(-r,y,0,R-.009*pow(cos(v*2.),18.)*sat(-y/.12),v);
        };
        auto wall=[&](double R,double y,double S,double Y,M m){
            quad(edge(a,R,y),edge(b,R,y),edge(b,S,Y),edge(a,S,Y),m);
        };
        wall(r,0,r-.024,0,M{0x49352f,.14,.67});
        wall(r,0,r-.005,-.054,graphite);
        wall(r-.024,0,r-.04,-.093,M{0x652921,.14,.58});
        wall(r-.04,-.093,r-.057,-.183,graphite);
        M m{tint(0x16161b,0x383232,hash1(31*i+420)),.15,.85};
        wall(r-.005,-.054,r-.041,-.189,m);
        wall(r-.041,-.189,r-.057,-.205,m);
    }
    disk(-r,-.2,0,.118,.008,graphite,36);
    disk(-r,-.084,0,.169,.045,charcoal,48);
    for(double y:{-.102,-.067})edging({-r,y,0},.17,.0038,brass,48);
    for(int i=0;i<26;i++){
        V p=ground(-r,-.084,0,.17,TAU*i/26);
        orb(p,{.007,.007,.007},darkbronze,8,4);
    }
    edging({-r,-.17,0},.14,.005,oxidized);
    // The V-shaped refractory spout narrows to the molten thread.
    for(int s:{-1,1}){
        V p{0,.008,0},q{-.062,-.017,0},r{-.006,.015,s*.019};
        quad(p,q,q+V{0,.006,s*.032},r,graphite);
        rod(q+V{0,.006,s*.032},r,.0041,graphite,6);
    }
    pop();
    // Horizontal free surface seen in the tilted cup.
    for(int i=0;i<48;i++){
        double a=TAU*i/48,b=TAU*(i+1)/48;
        auto f=[&](double v){return lip+V{-.146+.148*cos(v),.005,.126*sin(v)};};
        tri(lip+V{-.146,.005,0},f(a),f(b),M{0xf76814,.01,.46,1.6});
    }
}
static void pourMetal(double t,double u){
    auto golden=[](double p) {
        return M{tint(0xef4207,0xffb93c,p),.04,.39,.88+1.27*p};
    };
    double stop=smooth(.92,.983,u);
    point({0,.093,-trough},0xff981d,.61*(1-stop),.129);
    for(int s:{-1,1}){
        double fill=sat(.033+u*1.048);
        double arcMax=PI*(fill+.014*s*sin(fill*TAU));
        point(ground(0,.054,0,trough,-PI/2+s*arcMax*.65),0xff8616,.6,.095);
        auto front=[&](double x,double v){
            double a=arcMax*x;
            double taper=.36+.64*smooth(0.,.11,arcMax-a+smooth(.935,1.,fill)*.049);
            double swell=.0021*sin(12*a-5.8*t)+.0018*sin(24*a-8.52*t);
            double y=-.0062-.0061*v*v+.0038*smooth(.0,.84,u)+(1-stop)*swell;
            y+=.0032*(1-smooth(.012,.19,arcMax-a));
            return ground(0,y,0,trough+.0223*v*taper,-PI/2+s*a);
        };
        int count=std::max(5,int(88*fill)+1);
        for(int i=0;i<count;i++){
            double x=(double)i/count,y=(double)(i+1)/count;
            for(int j=-5;j<5;j++){
                double v=j*.20,w=v+.2,mid=v+.10;
                double streak=sin(8.7*arcMax*x-6.46*t+mid*.9);
                double l=.79-.73*std::abs(mid)+(.074*streak+.076*cos(25*x-8*t))*(1-stop);
                l+=.19*(1-smooth(.0,.16,1-x))-.14*stop;
                quad(front(x,v),front(y,v),front(y,w),front(x,w),golden(l));
                if(i==count-1)quad(front(1,v),front(1,w),front(1,w)-V{0,.018,0},front(1,v)-V{0,.018,0},golden(l*.4));
            }
        }
    }
    // A stream accelerates as it falls, narrowing through the middle.
    double halt=smooth(.837,.921,u);
    double threadTop=lipHeight*(1-halt);
    if(halt<.999) {
        auto thread=[&](double f,double a){
            double y=-.008+(threadTop+.014)*f;
            double r=(.0051+.0041*pow(f,4)+.0065*pow(1.-f,10))*(1-halt);
            r*=1.+.117*sin(21*f+t*13.7)+.095*cos(39*f+t*36.5);
            double shake=.00087*sin(13.*f+11.*t);
            return ground(shake,y,-trough,r,a);
        };
        for(int i=0;i<43;i++)for(int j=0;j<15;j++){
            double a=TAU*j/15,b=TAU*(j+1)/15;
            double f=i/43.,g=(i+1)/43.;
            quad(thread(f,a),thread(f,b),thread(g,b),thread(g,a),
                 golden(.26+.67*pow(sin(a+.2),4)+.14*sin(16*f+17*t)));
        }
        orb({0,0,-trough},{.019,.008,.021},golden(.78),12,7);
    }
    double v=(u-.753)*4.37;
    if(v>0&&v<1){
        double r=.0038*(1.-v*v);
        V p{.102+.083*v,.015+.45*v*(1-v),.089+.045*v};
        cone(p,p+V{.0015,.008*(1.-2*v),.001},r,.0002,golden(1.-v),8);
        point(p,0xffbc47,.54*(1.-v),.033);
    }
}
static void pouring(double t,double u){
    eregion(17,t);
    light({-.7,.9,.43},0xffe6bc,.72,0x91a9cb,.21,0xffba70,1.06);
    double travel=u*.24+smooth(0.,1.,u)*.76;
    V eye=mix({.425,1.88,1.16},{-.146,1.665,.874},travel);
    V aim=mix({-.092,1.152,-.041},{-.026,1.120,-.04},travel);
    cam(eye,aim,30.,len(eye-aim)+.008,.011);
    push({0,1,0});
    for(int i=-5;i<5;i++){
        double z=.167*i-.0835;
        box({0,-.184,z},{3.74,.092,.166},M{tint(0x43241c,0x7f492e,hash1(i+400))});
        for(int j=-5;j<5;j++)
            box({0,-.13766,z+j*.0152},{3.74,.0009,.00087},M{0x5b3524});
    }
    for(int i=0;i<4;i++){
        double x=.36+.17*i,z=-.36+.027*i;
        disk(x,-.063,z,.072,.15,patina);
        for(double y:{-.119,.013})edging({x,y,z},.068,.007,brass);
        for(int j=0;j<6;j++){
            V a=ground(x,.0,z,.025,j*TAU/6),b=a+V{.051*sin(8*j+i),.076+hash1(i*7+j)*.197,.02};
            rod(a,b,.006,charcoal,7);
            cone(b,b+unit(b-a)*.029,.006,.003,gold,6);
        }
    }
    point({0,lipHeight+.049,-trough},0xff7a19,.93,.129);
    castingBlock(); crucible(u); pourMetal(t,u);
    pop();
}
} // namespace forge

namespace forge {

// The mount and the bore use the same angular diameter at the match cut.
static constexpr double mountR=.151, separation=.361, centreY=.316;
static constexpr V gemSize{.098,.124,.084};
static V jewel(int id) { return {(id-1)*separation,id==1?centreY:.223,0}; }

static void aman(double sun,double fade){
    auto wood=material(0x56352c,.11,.44,0,fade);
    auto marble=material(0x424f62,.13,.61,0,fade);
    auto brass=material(0xb2793d,.7,.33,0,fade);
    // Closed alcoves behind the lapidary's bench, with no windows.
    box({0,.69,-1.827},{8.,3.,.22},material(0x192741,.04,.57,0,fade));
    for(int k=-3;k<=3;k++){
        double x=k*.808;
        double daylight=sat(sun*1.7-.58-.15*k);
        M panel=material(tint(0x182439,0xb0926b,daylight),.04,.84,.13*daylight,fade);
        box({x,.496,-1.706},{.776,1.66,.08},panel);
        for(int s:{-1,1}){
            double xx=x+s*.373;
            box({xx,.47,-1.649},{.068,1.57,.156},wood);
            rod({xx,-.25,-1.556},{xx,1.32,-1.556},.016,brass);
            beam({x,.62,-1.647},{xx,.332,-1.647},.032,marble);
            box({xx,.85,-1.596},{.1,.07,.155},brass);
        }
        for(int j=0;j<2;j++){
            double y=-.05+j*.38;
            box({x,y-.025,-1.526},{.813,.049,.294},wood);
            box({x,y-.013,-1.374},{.81,.008,.009},brass);
            if(!k&&j)continue;
            for(int i=0;i<6;i++) {
                int seed=k*137+j*63+i;
                double xx=x-.269+i*.102,h=.098+.159*hash1(seed);
                auto glaze=material(tint(0x0c2e3e,0x985e35,hash1(seed*391)),.47,.38,0,fade);
                cone({xx,y,-1.49},{xx,y+h*.68,-1.49},.036,.044,glaze,8);
                cone({xx,y+h*.68,-1.49},{xx,y+h,-1.49},.044,.019,glaze,8);
                disk(xx,y+h,-1.49,.026,.016,brass,8);
            }
        }
        if(k!=0){
            M shade=material(0xffad48,.04,.87,.82,fade);
            cone({x,.602,-1.225},{x,.773,-1.225},.026,.061,shade,8);
            for(double y:{.598,.78})disk(x,y,-1.225,y>.7?.08:.04,.017,brass,8);
            rod({x,.78,-1.225},{x,1.6,-1.225},.004,brass);
        }
    }
    // Deep blue bench edged in warm leaf and silver wire.
    auto blue=material(0x152744,.24,.64,0,fade);
    box({0,-.074,.026},{2.92,.148,1.127},blue);
    for(double z:{-.278,-.261,.252,.263,.318,.341}) {
        box({0,.00063,z},{2.84,.0018,.00171},brass);
    }
    for(int j=-17;j<=17;j++) {
        V left{.055*j,.00092,.29},right=left+V{.055,0,0};
        for(int s:{-1,1}) {
            V m=left+V{.0275,0,.018*s};
            beam(left,m,.0011,brass); beam(m,right,.0011,brass);
        }
    }
}

// The lamp-like pools are engraved in the plane of the bench, with real point
// lights on the supporting gold and on the wall behind the gems.
static void cradle(double height,double fade){
    auto gilt=material(0xf4be66,.89,.24,.076,fade);
    auto rose=material(0xae6228,.79,.27,.07,fade);
    auto silver=material(0xdad7c0,.86,.21,.036,fade);
    auto ebony=material(0x182439,.62,.34,0,fade);
    double base=-height;
    int count=64;
    for(int i=0;i<count;i++){
        double a=i*TAU/count,b=(i+1)*TAU/count;
        auto at=[&](double v,double r){return ground(0,base+.00036,0,r,v);};
        double channel=pow(.5+.5*cos(a*8),6.);
        for(int k=0;k<8;k++){
            double r=.055+k*.014,R=r+.014,lum=pow(1.-k/8.,1.66);
            unsigned c=tint(0x162744,tint(0x428996,0xd4e5cf,channel),lum);
            quad(at(a,r),at(b,r),at(b,R),at(a,R),material(c,.07,.64,lum*.44,fade));
        }
    }
    for(double r:{.137,.145})edging({0,base+.00045,0},r,.00076,rose,48);
    disk(0,base+.007,0,.084,.013,ebony,40);
    edging({0,base+.014,0},.081,.0029,gilt);
    cone({0,base+.014,0},{0,base+.024,0},.077,.046,rose,32);
    disk(0,base+.026,0,.051,.003,gilt);
    // Slender nested stems and leaf ribs cast visible shadows across the base.
    double rise=height-mountR-.025;
    cone({0,base+.026,0},{0,base+.026+.51*rise,0},.021,.008,gilt,14);
    cone({0,base+.026+.51*rise,0},{0,-mountR+.002,0},.008,.014,rose,14);
    for(int j=0;j<8;j++){
        double a=TAU*j/8;
        V a0=ground(0,base+.026,0,.042,a);
        V a1=ground(0,base+.031+rise*.17,0,.038,a);
        V a2=ground(0,base+.024+rise*.59,0,.013,a);
        V a3=ground(0,-mountR+.014,0,.034,a);
        rod(a0,a1,.0026,rose,5);
        rod(a1,a2,.0023,gilt,5);
        rod(a2,a3,.0019,gilt,5);
    }
    torus({0,0,-.003},mountR,.0051,gilt,{},80,8);
    torus({0,0,-.009},mountR+.0078,.00149,rose,{},80,6);
    // Split cups form an open setting, with no supporting bar across the gem.
    for(int s:{-1,1}){
        auto rim=[&](double v,double d,double z) {
            double a=PI*.5-.86*v;
            return V{s*d*cos(a),-d*sin(a),z};
        };
        for(int j=0;j<15;j++){
            double v=j/15.,w=(j+1)/15.;
            auto curl=[&](double f,int p){
                return rim(f,mountR-.004-.036*sin(PI*f),p*.026*sin(PI*f));
            };
            for(int p:{-1,1})rod(curl(v,p),curl(w,p),.0025,gilt,5);
            if(j>2&&j<13&&j%2) {
                for(int p:{-1,1})rod(curl(v,p),rim(v-.09,mountR,0),.00127,rose,5);
            }
        }
        for(int p:{-1,1}){
            V a{s*.081,-.091,.02*p},b{s*.071,-.087,.027*p};
            rod(a,b,.0029,gilt,7);
            orb(b,{.004,.007,.004},silver,7,5);
        }
    }
    for(int i=0;i<16;i++){
        V p=arc(0,0,.001,mountR,TAU*i/16);
        orb(p,{.0028,.0028,.0028},silver,6,4);
    }
}

// Optical colours are evaluated on a fine triangulation *within* each cut face.
// Facet boundaries and vertex positions remain fixed as the two lights mingle.
static M fireWithin(V p,int id,int face,double t,double memory,double fade){
    double h=hash1(13+2017*face),g=hash1(377*face+11);
    double x=p.x,y=p.y,phase=.95*t+.89*id;
    double r=hypot(x,y);
    double a=atan2(y,x);
    double q=sin(4.4*x+1.4*cos(2.8*y+phase)+.47*phase+(h-.5)*1.95);
    double signedWave=q+.23*sin(5*a+2.7*r-phase)+.33*(g-.5);
    double warmth=smooth(-.32,.42,signedWave);
    double flare=pow(.5+.5*sin(5.1*x-3.8*y+phase+5*g),6.);
    double caustic=pow(.5+.5*cos(17.*r+2.24*sin(5*a+phase)+13*h),8.);
    double inner=1.-smooth(.08,.81,r);
    double intensity=sat(.10+.58*h+flare*.27+caustic*.17+inner*.32);
    double rim=smooth(.74,.97,r);
    unsigned silver=tint(0x123358,0xbeefff,intensity);
    unsigned auric=tint(0x7d2b09,0xffd469,intensity);
    unsigned c=tint(silver,auric,warmth);
    double sparkle=sat((h-.77)*3.2+caustic*.33+flare*.14);
    c=tint(c,0xffffef,inner*.39+sparkle*.6);
    c=tint(c,tint(0x224769,0xedfeff,g),rim*.51);
    double glow=.14+.26*intensity+.26*flare+.39*sparkle+.64*inner;
    if(memory>.0001){
        unsigned night=0x071425;
        double lume=.064;
        if(id==0){
            double swell=.134*sin(x*3.1+t*1.77)+.054*sin(x*6.8-t*.93);
            double wave=pow(.5+.5*sin(24*(y-swell)+1.16*sin(x*5.7+t)+g),7.);
            double crest=1.-smooth(.017,.12,std::abs(y-swell-.16));
            double depth=smooth(-1.,.28,y);
            if(y>swell+.16)night=tint(0x476e82,0x0b1630,smooth(.0,.79,y-swell));
            else night=tint(0x081933,0x158790,depth*.72+.25*(g-.5));
            night=tint(night,0xb1f4ff,(wave*.66+crest)*depth);
            lume+=wave*.27+.34*crest;
        } else if(id==2){
            double x0=y*.31+.17*asin(sin(7*y))+.09*asin(sin(19*y));
            double d=std::abs(x-x0);
            if(y<.025)d=std::min(d,.023+std::abs(x+.67*y+.073*sin(18*y)));
            double red=1.-smooth(.023,.16,d);
            double hot=1.-smooth(0.,.052,d);
            night=tint(tint(0x090d1c,0x422328,g),0xff3308,red);
            night=tint(night,0xffac49,hot);
            lume+=.78*red+1.23*hot;
        } else {
            night=tint(0x040a18,0x274168,h*.6+.27*rim);
            double halo=pow(1.-sat(r*1.71),6.);
            night=tint(night,0xd7f9ff,halo);
            lume+=halo*.78;
        }
        night=tint(night,tint(0x47607b,0xc0eaff,h),rim*.69);
        c=tint(c,night,memory);
        glow=glow*(1.-memory)+lume*memory;
    }
    return material(c,.15,.11,glow,fade);
}

static void cutStone(int id,double t,double memory,double fade){
    const int sides=16,belts=6,n=7;
    int face=0;
    auto vertex=[&](int i,int j) {
        double a=TAU*(i+.50*(j%2))/sides;
        double b=PI*.5*j/belts;
        return V{sin(b)*cos(a),sin(b)*sin(a),cos(b)};
    };
    auto facet=[&](V a,V b,V c) {
        ++face;
        auto at=[&](int i,int j){return a+(b-a)*(double(i)/n)+(c-a)*(double(j)/n);};
        auto draw=[&](V A,V B,V C) {
            M glass=fireWithin((A+B+C)/3.,id,face,t,memory,fade);
            tri(A*gemSize,B*gemSize,C*gemSize,glass);
        };
        for(int i=0;i<n;i++)for(int j=0;j<n-i;j++){
            V v=at(i,j),w=at(i+1,j),q=at(i,j+1);
            draw(v,w,q);
            if(i+j+1<n)draw(q,w,at(i+1,j+1));
        }
        if(face%13==0||face%29==0) {
            auto line=material(0xc8f4ff,.36,.19,.54,fade);
            rod(a*gemSize,b*gemSize,.00045,line,4);
        }
    };
    for(int j=0;j<belts;j++)for(int i=0;i<sides;i++){
        V a=vertex(i,j),b=vertex(i+1,j),c=vertex(i+(j%2),j+1);
        // Alternate the diagonal to maintain the cut's rotational symmetry.
        if(j%2==0){
            if(j)facet(a,b,c);
            facet(b,c,vertex(i+1,j+1));
        }else {
            facet(a,b,c);
            facet(a,c,vertex(i,j+1));
        }
        M back=material(tint(0x2a4663,0x9ac4ca,hash1(i*19+j)),.36,.26,.23,fade);
        V rear{.098,.124,-.084};
        if(j)tri(a*rear,b*rear,c*rear,back);
        if(j%2==0)tri(b*rear,c*rear,vertex(i+1,j+1)*rear,back);
        else tri(a*rear,c*rear,vertex(i,j+1)*rear,back);
    }
}

// Fine white points, with tapered two-sided rays on the nearest facet.
static void glint(V p,double r,double phase,bool star=false){
    if(r<=.00006)return;
    orb(p,{r,r,r},M{0xf8fdff,.02,.2,star?2.45:9.},12,6);
    for(int j=0;j<8;j++){
        double a=TAU*j/8.+phase;
        V q=arc(p.x,p.y,p.z,r*(j%2?2.61:j%4?11.2:7.7),a);
        V d=V{-sin(a),cos(a),0}*(r*.54);
        tri(p-d,p+d,q,M{0xd6edff,.03,.19,j%2?.94:star?1.25:3.37});
    }
}
static void silmarils(int n,double t,double u){
    double v=.16*u+.84*smooth(.0,1.,u);
    double fade=1.,room=1.,memory=0.;
    const double fov=29.;
    V target,eye;
    double focal=0.,aperture=.025,day=.0;
    if(n==6){
        day=1.-smooth(.10,.87,u);
        eye=mix({.591,.517,1.56},{-.033,.371,1.166},v);
        target=mix({.081,.182,.0},{0,.269,.012},v);
        focal=len(eye-target)-.147*(1.-smooth(.06,.41,u))-.019;
        aperture=.045;
    }else if(n==22){
        day=.14;
        double distance=mountR/(circleFraction*tan(PI*fov/360.))-.003;
        eye=mix({-.44,.276,.603},{0,centreY,distance},v);
        target=mix({-separation,.223,.0},{0,centreY,0},v);
        focal=len(eye-target)-.045;
    }else {
        fade=1.-smooth(.565,.746,u);
        room=1.-smooth(.213,.551,u);
        memory=smooth(.21,.455,u);
        double h=smooth(-.056,.715,u);
        h=h*(.51+.49*h);
        eye=mix({.067,.358,.207},{-.083,.362,1.55},h);
        target=mix({.006,centreY+.015,.082},{0,centreY,.082},h);
        aperture=.008+.011*h;
        focal=len(eye-target)+.017*h;
    }
    cam(eye,target,fov,focal,aperture);
    sky(tint(0,0x142444,room),tint(0,0x26263b,room),.0);
    light({-.7,.78,.29},0xffda94,(.52+day*.92)*fade,0x879eca,.31*fade,0x89ceff,.79*std::min(room*2.,1.));
    if(room>.001)aman(day,room);
    for(int id=0;id<3;id++){
        push(jewel(id));
        if(room>.001)cradle(jewel(id).y,room);
        if(fade>.001){
            point({0,-.1,.023},id==1?0xffdc8c:0x9fe0ff,.83*room,.155);
            cutStone(id,t,memory,fade);
        }
        if(n==22&&id==0) {
            double a=smooth(-.08,.40,u);
            V q{-.765+.79*a,.19+.63*a,0};
            q.z=sqrt(1.-q.x*q.x-q.y*q.y);
            glint(q*gemSize+V{0,0,.00062},.0052*sin(a*PI),.39*(1.-a));
        }
        if(n==26&&id==1) {
            double strength=smooth(.08,.424,u);
            double radius=.00483*strength*(1.+.117*(1.-memory)*sin(11*t));
            glint({0,0,.0842},radius,.13*(1.-memory),true);
            if(fade<1.) {
                // A faint halo lives behind the star. Project its centre down the
                // eye ray to keep it concentric through the last part of the move.
                V p{0,0,.0842};
                V q=p+(p-(eye-jewel(id)))*.163;
                auto circle=[&](double k,int i){
                    return arc(q.x,q.y,q.z,k*.0079,TAU*i/32.);
                };
                for(int k=0;k<15;k++)for(int i=0;i<32;i++){
                    unsigned c=tint(0,0xa7cfe9,(1.-fade)*pow(1.-k/15.,4.));
                    quad(circle(k,i),circle(k,i+1),circle(k+1,i+1),circle(k+1,i),M{c,.0,.95,.94});
                }
            }
        }
        pop();
    }
}

} // namespace forge
