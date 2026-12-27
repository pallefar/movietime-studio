// Display case and three hand-cut stones. The nested handles make each gem
// independent of the frame and of the rotation of the fine metalwork.
void relics() {
    Group p("prop","Treasury of light",{0,0,.85});
    p.drum({0,.45,0},.68,.9,iron);
    for(double y : {.12,.81,.9})p.drum({0,y,0},.73,.038,brass);
    for(int i=0;i<16;++i){
        double a=pi*i/8;
        p.box({.346*std::sin(a),.455,.346*std::cos(a)},{.023,.681,.022},gold,{0,a,0});
    }
    p.box({0,.946,0},{1.45,.085,.735},darkWood);
    p.box({0,.991,0},{1.47,.016,.751},gold);
    p.box({0,1.005,0},{1.444,.016,.72},"#183041");
    for(int j:{-1,0,1}){
        double y=j?1.076:1.215;
        Group g("stone-"+std::to_string(j+1),"Luminous stone",{j*.44,0,0},{},p.id);
        g.drum({0,(1.012+y)/2,0},.342,y-1.012,iron);
        g.ring({0,y,0},.365,brass);
        g.ring({0,y+.016,0},.29,gold,flat,.42);
        Group facets("facets-"+std::to_string(j+1),"Crystal facets",{0,y+.204,0},{},g.id);
        const Finish gem(j==-1?"#8aeaff":j==1?"#ffba61":"#fff6b8",.27,.12,.98);
        facets.add("rock",{},{.198,.307,.187},gem,{.023,.19*j,.087});
        for(int i=0;i<8;i++){
            double a=pi*i/4, x=std::sin(a), z=std::cos(a);
            facets.add("rock",{.082*x,0,.082*z},{.045,.158,.031},
                      i%2?glass:gem,{.071,a,.072});
            g.beam({.131*x,y,.131*z},{.086*x,y+.132,.086*z},.012,brass);
            g.orb({.086*x,y+.132,.086*z},{.025,.025,.025},gold);
        }
        g.ring({0,y+.18,-.045},.388,gold,{},.19);
        g.ring({0,y+.18,-.053},.417,brass,{},.13);
        for(int s:{-1,1})g.box({s*.182,y+.18,-.04},{.033,.033,.019},whiteHot,{0,0,.785});
    }
}
