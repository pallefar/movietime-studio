// Set builders share the world compiler's Y-up primitives and seeded random stream.
// A tapered stroke is a cylinder with a soft end cap. The local Y axis follows a→b.
void limb(const Group& g, Vec a, Vec b, double d, Finish f) {
    double x=b.x-a.x, y=b.y-a.y, z=b.z-a.z;
    g.drum({(a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5},d,std::hypot(x,y,z),f,
           {std::atan2(z,y),0,std::atan2(-x,std::hypot(y,z))});
    g.orb(b,{d,d,d},f);
}

void observatory() {
    Group space("firmament","Vault of stars");
    space.box({0,1.5,-6.5},{90,50,.1},"#03081b");
    Finish cool("#a5eaff",0,.4,2),warm("#ffce78",0,.4,2.4);
    for(int i=0;i<507;i++){
        const double x=randf(-10,10);
        double y=1.5+randf(-5.4,5.4);
        if(i%3==0)y=1.5+x*.43+randf(-.9,.9);
        Vec p{x,y,randf(-5.9,-1.7)};
        double d=randf(.009,.051);
        auto star=i%5?cool:warm;
        space.add("rock",p,{d,d,d},star);
        if(i%23==0){
            space.orb(p,{.013,.216,.013},star);
            space.orb(p,{.145,.013,.013},star);
        }
    }
    Group system("orrery","Celestial mechanism",{0,1.5,0});
    Group globe("earth","Island world",{}, {.24,-.15,-.34},system.id);
    globe.orb({},{1.63,1.63,1.63},Finish("#1260a1",.29,.21));
    // Irregular shorelines cut out of overlapping spherical caps.
    const Vec masses[]={{-.42,.32,.82},{.05,.48,.86},{.65,-.18,.74},
                        {-.76,-.54,-.27},{.22,.32,-.92},{.78,.57,-.25}};
    constexpr Color terrain[]={"#276858","#237771","#368983","#459374","#1e6261"};
    for(int i=0;i<640;i++){
        double y=(i+.5)/320.-1., t=i*2.39996323;
        double r=std::sqrt(1-y*y),x=r*std::cos(t),z=r*std::sin(t);
        double edge=-1;
        for(auto m:masses)edge=std::max(edge,x*m.x+y*m.y+z*m.z);
        double h=edge+randf(-.072,.072);
        if(h<.866)continue;
        Vec p{x*.819,y*.819,z*.819};
        globe.add("rock",p,{.178,.167,randf(.041,.104)},terrain[rng()%5],
                  {-std::atan2(y,z),std::asin(x),t});
        if(i%11==0) globe.orb({x*.872,y*.872,z*.872},{.026,.026,.026},warm);
    }
    for(int i=0;i<4;i++){
        Group dial("orbit-"+std::to_string(i),"Celestial orbit",{},
                   {.24+i*.51,.43*i-.61,.2*i},system.id);
        double r=1.09+i*.268;
        const auto coord=[r,i](double a){
            return Vec{r*std::cos(a),r*(i%2?.83:.95)*std::sin(a),0};
        };
        for(int j=0;j<68;j++){
            const double a=j*2*pi/68;
            dial.beam(coord(a),coord(a+2*pi/68),i==1?.019:.012,i%2?gold:brass);
            if(j%4==0)dial.box(coord(a),{j%17?.044:.095,.011,.022},warm,{0,0,a});
        }
        Vec p=coord(.64+i*1.94);
        double d=i==0?.34:.123;
        dial.orb(p,{d,d,d},i==0?warm:gold);
        dial.ring(p,d*1.7,brass,{.74,0,0},.36);
    }
}

void grove() {
    Group earth("bank","Mossy riverbanks");
    earth.box({0,-1.08,-1},{48,1.6,42},"#21463f");
    earth.box({-1,-.221,-2},{28,.2,21},Finish("#286e7e",.45,.19));
    for(int side:{-1,1}){
        earth.orb({side*4.74,-.45,-1.91},{8.27,1.15,12},"#385b4d");
        for(int i=0;i<10;i++)
            pine(earth,side*randf(2,12),randf(-16,-9),randf(3,10),false);
    }
    for(int j=0;j<22;j++){
        double z=4-j*.54;
        earth.add("rock",{.17*std::sin(z*1.5),-.11,z},{1.32,.27,.711},
                  j%2?"#96aa9e":"#758587",{0,randf(-.16,.16),0});
    }
    for(int i=0;i<80;i++){
        double z=randf(-7,4), x=(i%2?-1:1)*randf(.61,1.4);
        earth.box({x,-.115,z},{randf(.08,.38),.009,.029},"#99d6d3");
    }
    for(int side:{-1,1}){
        const bool silver=side<0;
        Group trunk(silver?"argent":"aureate",silver?"Tree of silver":"Tree of gold",{2.45*side,0,-2});
        const Finish bark(silver?"#8ca7b4":"#a15e36",.21,.42);
        const Finish line(silver?"#adcbd2":"#ca9344",.23,.32);
        const Finish bloom(silver?"#99e7ff":"#ffc044",.08,.29,.45);
        const Finish light(silver?"#c5f9ff":"#ffdd72",0,.37,1.72);
        for(int i=0;i<7;i++){
            double a=2*pi*i/7;
            Vec start{0,.56,0};
            for(int j=1;j<=4;j++){
                double r=.41*j;
                Vec end{r*std::cos(a+.13*j),.05+.47*std::exp(-j*.78),r*std::sin(a+.13*j)};
                limb(trunk,start,end,.39-j*.078,bark);
                start=end;
            }
        }
        Vec prev{};
        for(int i=1;i<=9;i++){
            Vec p{.16*std::sin(i*.79)*side,i*.48,.18*std::sin(i*.54)};
            limb(trunk,prev,p,.75-.066*i,bark);
            prev=p;
        }
        for(int i=0;i<14;i++){
            const double a=i*2.39996323;
            double radius=2.14-i*.093, height=2.69+i*.178;
            Vec last{0,1.62+i*.163,.03};
            for(int j=1;j<=4;j++){
                double k=.25*j, r=radius*k;
                Vec next{r*std::cos(a-.41*k),height-1.11*(1-k)+.38*std::sin(5*k)+.86*k*k,
                         r*std::sin(a-.41*k)};
                limb(trunk,last,next,.293-.056*j,bark);
                last=next;
                if(j<3)continue;
                double sign=j==3?-1:1;
                Vec tip{next.x+.44*std::cos(a+sign),next.y+randf(.3,.72),next.z+.44*std::sin(a+sign)};
                limb(trunk,next,tip,.059,line);
                trunk.add("rock",tip,{1.27,.598,1.21},silver?"#668990":"#b77a2a",{.15,a,.12});
                for(int n=0;n<6;n++){
                    double phi=a+n*pi/3,dx=.47*std::cos(phi),dz=.47*std::sin(phi);
                    Vec leaf{tip.x+dx,tip.y+randf(-.17,.23),tip.z+dz};
                    trunk.add("rock",leaf,{.784,.366,.569},n%3?bloom:line,{.1,phi,randf(-.31,.31)});
                    if(n%2)trunk.orb({leaf.x,leaf.y-.22,leaf.z},{.051,.131,.051},light);
                }
            }
        }
        for(int i=0;i<59;i++){
            const double x=randf(-1.75,1.78),z=randf(-2,4.2),d=randf(.018,.08);
            trunk.add("rock",{x,randf(.28,3.98),z},{d,d*.94,d},light);
            trunk.add("rock",{x,.15,z},{.261,.296,.345},i%5?"#4d7347":bloom,{.16,i*.183,.23});
        }
    }
}

void citadel() {
    const Finish marble("#dfd5be"), slate("#647183"), roof("#8b4d29",.39,.33);
    const Finish window("#ffdb84",0,.43,.86), heraldry("#1c5872");
    Group sea("harbour","The outer harbour");
    sea.box({0,-1.43,-4},{143,1.08,127},Finish("#1e6373",.39,.27));
    for(int i=0;i<163;i++){
        Vec p{randf(-23,23),-.885,randf(-19,16)};
        sea.box(p,{randf(.16,2.4),.028,randf(.03,.13)},i%6?"#488299":"#a6d9cd",{0,randf(-.17,.17),0});
    }
    for(int i=0;i<22;i++){
        double x=(i-11)*4.,h=randf(6,16),z=randf(-35,-24);
        sea.add("rock",{x,h*.19,z},{11,h*1.41,12},"#697581",{.18,i*.45,.09});
        sea.add("cone",{x,h*.68,z},{7,h*.52,6},"#e5e6da",{.04,0,.135});
    }
    Group bridge("causeway","Bridge of the tides");
    bridge.box({0,-.19,3.8},{3.56,.36,16.9},marble);
    for(int i=0;i<24;i++){
        double z=11.6-i*.69;
        bridge.box({0,-.018,z},{3.11,.036,.665},i%2?"#c8bba5":"#a4978a");
        bridge.box({0,.009,z},{.17,.012,.17},brass,{0,pi/4,0});
    }
    for(int side:{-1,1}){
        double x=side*1.66;
        bridge.box({x,.13,3.81},{.22,.25,16.87},marble);
        bridge.box({x,.264,3.81},{.24,.036,16.87},gold);
        for(int i=0;i<9;i++){
            double z=i*1.78-2.37;
            bridge.box({x,-.59,z},{.505,2.378,.458},marble);
            bridge.drum({x,.608,z},.526,.097,brass);
            bridge.add("rock",{x,.81,z},{.246,.421,.246},window);
            if(i%3==0){
                bridge.drum({x+side*.19,1.449,z},.054,2.53,gold);
                bridge.box({x+side*.546,2.09,z},{.714,1.092,.039},heraldry);
                bridge.box({x+side*.546,2.071,z+.024},{.351,.351,.034},gold,{0,0,pi/4});
                bridge.box({x+side*.546,2.7,z},{.924,.061,.061},brass);
            }
        }
        Group wall(side<0?"left-wall":"right-wall","Sea wall",{side*5.96,0,-4.73},{0,-side*.231,0});
        wall.box({0,.171,0},{9,2.89,1.107},marble);
        wall.box({0,1.482,0},{9.2,.226,1.321},slate);
        wall.box({0,1.616,0},{9.23,.061,1.341},gold);
        for(int i=-7;i<=7;i++){
            wall.box({i*.591,1.83,.347},{.377,.398,.391},marble);
            wall.box({i*.591,.587,.564},{.1,.617,.041},slate);
        }
    }
    Group gate("door","Gate of the sun",{0,0,-3.16});
    arch(gate,0,0,1.77,1.286,.38,marble);
    arch(gate,0,.216,1.77,1.26,.092,gold);
    gate.box({0,3.215,0},{4.721,.3,.771},marble);
    gate.box({0,3.373,0},{4.731,.063,.787},brass);
    gate.ring({0,3.435,.397},.85,gold,{},.87);
    gate.add("rock",{0,3.435,.397},{.412,.62,.155},window);
    gate.box({0,-.1,-3},{4,.188,6},marble);
    for(int i=0;i<3;i++){
        double h=.87+i*1.24;
        gate.drum({0,h*.5-1,-6.76},17.18-i*4.371,h,marble);
        gate.drum({0,h-1.11,-6.76},17.26-i*4.371,.136,brass);
    }
    // A close pair of sentinels, a terraced city, then the narrow crown tower.
    auto tower=[&](int index,double x,double z,double y,double h,double width,bool crown){
        Group g("spire-"+std::to_string(index),"Spire "+std::to_string(index),{x,y,z});
        const double r=width*.5,cap=h*1.018;
        g.drum({0,h*.5,0},width,h,marble);
        g.drum({0,.18,0},width*1.127,.356,slate);
        g.drum({0,h*.65,0},width*1.093,.138,brass);
        g.drum({0,h*.919,0},width*1.16,.19,marble);
        g.drum({0,h*.946,0},width*1.164,.051,brass);
        g.add("cone",{0,cap+width*.424,0},{width*1.24,width*1.02,width*1.24},crown?gold:roof);
        g.drum({0,cap+width*.963,0},.038,width*.582,gold);
        g.orb({0,cap+width*1.192,0},{.097,.097,.097},window);
        for(int a=-3;a<=3;a++){
            double theta=a*pi/8;
            g.box({r*std::sin(theta),h*.792,r*std::cos(theta)},
                  {.118*width,.17*h,.048},a%2?window:slate,{0,theta,0});
            if(crown){
                g.box({r*std::sin(theta),h*.491,r*std::cos(theta)},
                      {.084*width,.235*h,.056},heraldry,{0,theta,0});
                g.box({r*std::sin(theta),h*.34,r*std::cos(theta)},
                      {.1*width,.1*width,.064},brass,{0,theta,pi/4});
            }
        }
    };
    tower(0,0,-9,2.19,5.67,1.905,true);
    int index=1;
    for(int side:{-1,1}){
        tower(index++,2.119*side,-3.243,-1.15,5.274,1.597,true);
        tower(index++,9.793*side,-5.7,-1.15,4.114,1.527,true);
        for(int j=0;j<3;j++){
            tower(index++,side*(6.61-1.98*j),-6.473-j*.699,-.28+j*1.224,3.476+.36*j,1.387,true);
            for(int i=0;i<4;i++){
                double x=side*(1.231+i*1.63+j*.49);
                tower(index++,x,-10.224-j*2.35,-1.07,randf(4.1,7.36),randf(.868,1.632),false);
            }
        }
        for(int i=0;i<19;i++){
            double x=side*randf(7.7,13.3), z=randf(-15.42,-6.121);
            sea.add("rock",{x,-1.2,z},{3.773,randf(1.34,4.42),2.844},slate,{.247,x,-.237});
        }
    }
}
