// The fleet is a single moving assembly, including its bow waves and wakes.
// Coordinates are metres, with +X downwind and +Y above the waterline.
void voyage() {
    Group fleet("fleet", "West wind convoy");
    const Finish sail("#ffedc5"), sailShade("#eed6a7"), linen("#fff9e0");
    const Finish oak("#774126"), planks("#aa693d"), rope("#3e3030");
    const Finish turquoise("#146674",.25,.4), pennant("#b42631",.04,.61);
    const Finish foam("#b0e1dc",.09,.5,.09), surf("#659eaa",.22,.42);
    auto vessel = [&](int index, Vec pos, double yaw, Finish colors) {
        const string key = "cutter-"+std::to_string(index);
        Group hull(key, "Navigator "+std::to_string(index+1), pos, {0,yaw,0}, fleet.id);
        const bool lead=index==0;
        hull.orb({0,.165,0},{8.01,2.01,2.42},darkWood);
        hull.orb({0,.525,0},{8.18,1.421,2.54},oak);
        hull.orb({0,.89,0},{8.23,.768,2.62},colors);
        hull.orb({0,1.119,0},{7.96,.388,2.361},planks);
        hull.box({-2.536,1.356,0},{1.68,.409,1.219},darkWood);
        hull.box({-2.536,1.594,0},{1.79,.084,1.353},brass);
        hull.beam({3.66,.645,0},{4.354,1.744,0},.173,oak);
        hull.beam({3.16,1.238,0},{5.11,2.103,0},.121,brass);
        hull.beam({-3.54,.733,0},{-3.893,2.116,0},.221,darkWood);
        hull.orb({4.374,1.796,0},{.234,.343,.241},gold);
        hull.ring({4.286,1.954,0},.452,gold,{},.87);
        for(int side : {-1,1}) {
            // The stroke of each gunwale follows the hull in three dimensions.
            int divisions=lead?15:7;
            auto edge = [&](int i, double offset, double width){
                double a=(i/double(divisions)-.5)*2.831;
                return Vec{4.077*std::sin(a),1.205+.196*std::pow(std::sin(a),4)+offset,
                           side*width*std::cos(a)};
            };
            for(int i=0;i<divisions;i++){
                for(double off : {0.,-.447}){
                    double width=off==0?1.06:1.324;
                    hull.beam(edge(i,off,width),edge(i+1,off,width),.065,brass);
                }
                if(lead) {
                    hull.beam(edge(i,.247,1.06),edge(i+1,.247,1.06),.039,oak);
                    hull.beam(edge(i,0,1.06),edge(i,.247,1.06),.039,brass);
                    if(i>=2 && i<divisions-2) {
                        auto p=edge(i,-.231,1.294);
                        hull.orb(p,{.136,.136,.136},gold);
                    }
                }
            }
            for(int j=0;j<3;j++)
                hull.box({-3.017+j*.451,1.385,side*.624},{.294,.211,.039},whiteHot);
            for(double x : {-3.36,3.54}){
                const double y=x<0?2.104:1.909;
                const double z=side*(x<0?.589:.426);
                hull.drum({x,y-.391,z},.047,.79,brass);
                hull.drum({x,y,z},.164,.238,whiteHot);
                hull.add("cone",{x,y+.173,z},{.266,.138,.266},brass);
            }
            for(int i=0;i<(lead?21:10);i++){
                double x=randf(-6.3,3.76);
                double z=std::sqrt(std::max(.01,1-std::pow((x-1.11)/3.3,2)))*1.24;
                z=std::max(z,(3.78-x)*.238)+randf(.02,.469);
                hull.add("rock",{x,randf(.01,.14),z*side},
                         {randf(.43,1.68),randf(.06,.274),.24},i%3?foam:surf,
                         {.06,side*.217,.017});
            }
        }
        // Two square-rigged masts, each carrying a course and topsail.
        for(int mast=0;mast<2;mast++){
            const double x=mast?1.728:-1.105, top=mast?5.637:7.183;
            const double split=1.927+.546*(top-2.162);
            hull.drum({x,(top+1.123)/2,0},.143,top-1.123,oak);
            hull.drum({x,split+.166,0},.411,.101,brass);
            hull.orb({x,top,0},{.141,.163,.141},gold);
            for(int side : {-1,1}){
                hull.beam({x,top-.458,0},{x+.621,1.213,side*.966},.019,rope);
                hull.beam({x,split+.039,0},{x-1.08,1.283,side*.851},.026,rope);
                if(lead) {
                    hull.beam({x,split+.039,0},{x-.36,1.283,side*.851},.023,rope);
                    for(int i=1;i<12;i++){
                        double f=i/14.;
                        double y=split+.039-f*(split-1.244);
                        hull.beam({x-f*1.08,y,side*f*.851},{x-f*.36,y,side*f*.851},.015,rope);
                    }
                }
            }
            hull.beam({x,top-.39,0},{mast?5.088:-3.86,2.083,0},.023,rope);
            // Pennant panels decrease in height along the leech.
            for(int i=0;i<5;i++){
                hull.box({x+.135+i*.239,top-.21+.094*std::sin(i*1.17),-.025*i},
                         {.275,.392-i*.068,.055},i==1?gold:pennant,{0,.1,.325*std::cos(i*1.17)});
            }
            Group rig(key+"-mast-"+std::to_string(mast), mast?"Foremast":"Mainmast",
                      {x,0,0},{0,-.897,0},key);
            for(int upper=0;upper<2;upper++){
                const double y0=upper?split+.234:1.894;
                const double y1=upper?top-.59:split;
                const double h=y1-y0, width=(mast?2.249:3.119)*(upper?.744:1.);
                rig.beam({.072,y1,-width*.553},{.072,y1,width*.553},.082,oak);
                const int strips=lead?10:5;
                const double arc=.212*h;
                // Piecewise tangents to a parabolic billow keep the cloth continuous.
                auto bow=[&](double t){return .127+4*arc*t*(1-t);};
                for(int j=0;j<strips;j++) {
                    double u=j/double(strips),v=(j+1.)/strips;
                    double dx=bow(v)-bow(u),dy=h/strips;
                    double tilt=-std::atan2(dx,dy);
                    double span=width*(.896+.104*u);
                    double cy=y0+(u+v)*h*.5,cx=(bow(u)+bow(v))*.5;
                    const double length=std::hypot(dx,dy)+.019;
                    rig.box({cx,cy,0},{.036,length,span},j==0?colors:j%3?sail:sailShade,{0,0,tilt});
                    if(lead){
                        for(int side : {-1,1}){
                            rig.box({cx+.013,cy,side*(span*.5-.041)},{.035,length,.072},gold,{0,0,tilt});
                            rig.box({cx+.024,cy,side*span*.297},{.012,length,.014},linen,{0,0,tilt});
                        }
                    }
                }
                if(!mast && !upper){
                    double cx=bow(.5)+.043;
                    rig.ring({cx,y0+h*.5,0},.876,colors,{0,pi/2,0},.45);
                    rig.box({cx+.02,y0+h*.5,0},{.036,.393,.393},colors,{pi/4,0,0});
                    rig.orb({cx+.05,y0+h*.5,0},{.084,.241,.241},gold);
                }
            }
        }
        hull.beam({-1.105,6.773,0},{1.728,5.301,0},.024,rope);
    };
    vessel(0,{0,0,0},0,turquoise);
    vessel(1,{-8.36,.017,-6.692},-.145,pennant);
    vessel(2,{1.624,0,-13.93},.13,Finish("#31528d"));
    vessel(3,{-12.671,0,-17.199},-.19,turquoise);

    Group sea("passage","Sapphire Strait");
    sea.box({0,-1,-32},{170,1.997,152},Finish("#134861",.46,.28));
    for(int i=0;i<294;i++) {
        const double x=randf(-24,17),z=randf(-31,11);
        sea.add("rock",{x,randf(-.053,.014),z},{randf(.491,3.237),randf(.071,.23),randf(.117,.331)},
                i%7==0?surf:Finish(i%2?"#1c5a6c":"#24657c",.36,.32),
                {0,randf(-.192,.18),randf(-.062,.062)});
    }
    Group cliff("headland","The copper cliffs");
    for(int i=0;i<19;i++) {
        const double x=-31+i*3.052,z=randf(-40,-31);
        const double h=randf(6,19);
        cliff.add("rock",{x,h*.124,z},{randf(7,13),h,randf(6,9)},"#495164",
                  {.01,randf(-.629,.71),randf(-.243,.221)});
    }
    for(int i=0;i<29;i++) {
        const double x=randf(-23,-16),z=randf(-19,3),h=randf(1,7);
        cliff.add("rock",{x,.1,z},{randf(2,5),h,randf(2,4)},i%2?"#545963":"#364559",
                  {randf(-.37,.37),0,randf(-.35,.35)});
    }
}
