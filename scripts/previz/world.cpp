// studio-world <set> <cast count> <hero prop> <seed>
// Right-handed Y-up metres, XYZ Euler radians, unit primitives. Children use local
// transforms. Stable group IDs are the editable handles for posing and staging.
#include <algorithm>
#include <array>
#include <charconv>
#include <cmath>
#include <cstdint>
#include <iostream>
#include <random>
#include <string>
#include <string_view>

namespace {
using std::string;
using Color = const char*;
constexpr double pi = 3.141592653589793;
struct Vec {
    double x = 0, y = 0, z = 0;
};
std::ostream& operator<<(std::ostream& s, Vec v) {
    return s << '[' << v.x << ',' << v.y << ',' << v.z << ']';
}
struct Finish {
    Color color;
    double metal, rough, emission;
    Finish(Color c, double m = 0, double r = .76, double e = 0)
        : color(c), metal(m), rough(r), emission(e) {}
};
const Finish brass("#cf9448", .68, .34), gold("#f7bc53", .62, .28),
    steel("#758491", .66, .32), iron("#302e34", .48, .47),
    wood("#734032"), darkWood("#3f2826"), stone("#626172"),
    fire("#ff6b20", 0, .6, 1.65), whiteHot("#ffd578", 0, .4, 2.0),
    glass("#87c8d6", .1, .32, .62), jade("#63ede0", .14, .2, .75);
const Vec flat{pi/2, 0, 0};
std::mt19937 rng;
double randf(double low, double high) {
    return low + (high-low) * (rng()/double(rng.max()));
}

// All names and colors below come from fixed internal vocabularies. No user
// strings are interpolated into the JSON stream.
struct Group {
    string id;
    mutable int pieces = 0;

    static void emit(const string& id, const string& parent, const string& name,
                     Color shape, Vec p, Vec r, Vec size, Finish f) {
        static bool first = true;
        if (!first) std::cout << ',';
        first = false;
        std::cout << "{\"id\":\"" << id << "\",\"name\":\"" << name << '"';
        if (!parent.empty()) std::cout << ",\"parent\":\"" << parent << '"';
        std::cout << ",\"shape\":\"" << shape << "\",\"position\":" << p
                  << ",\"rotation\":" << r << ",\"scale\":" << size
                  << ",\"color\":\"" << f.color << "\",\"metal\":" << f.metal
                  << ",\"rough\":" << f.rough << ",\"emission\":" << f.emission << '}';
    }
    Group(string key, const string& name, Vec p = {}, Vec r = {}, const string& parent = "")
        : id(key) {
        emit(key, parent, name, "group", p, r, {1,1,1}, "#ffffff");
    }
    void add(Color shape, Vec p, Vec size, Finish f, Vec r = {}) const {
        emit(id+"-part-"+std::to_string(++pieces), id, shape, shape, p, r, size, f);
    }
    void box(Vec p, Vec size, Finish f, Vec r = {}) const { add("box", p, size, f, r); }
    void orb(Vec p, Vec size, Finish f, Vec r = {}) const { add("sphere", p, size, f, r); }
    void drum(Vec p, double d, double h, Finish f, Vec r = {}) const {
        add("cylinder", p, {d,h,d}, f, r);
    }
    void ring(Vec p, double d, Finish f, Vec r = flat, double thickness = 1) const {
        add("torus", p, {d,d,d*thickness}, f, r);
    }
    void beam(Vec a, Vec b, double width, Finish f) const {
        const double x=b.x-a.x, y=b.y-a.y, z=b.z-a.z;
        box({(a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5},
            {width,std::hypot(x,y,z),width},f,
            {std::atan2(z,y),0,std::atan2(-x,std::hypot(y,z))});
    }
};

void performer(int index, int count) {
    constexpr Color coats[] = {"#28515d","#932f31","#5c456b","#457060","#285083","#9a5732"};
    constexpr Color skin[] = {"#c27d56","#f3ba87","#965941","#e4a775","#ad6646","#724231"};
    const Finish cloth(coats[index]), face(skin[index]);
    const Finish hair(index%3==1 ? "#ead7ad" : "#291d22");
    const double x = (index-(count-1)*.5)*1.75;
    const string key = "actor-"+std::to_string(index);
    // Keep articulation anchors and existing piece IDs even on crowd shots.
    // Allocate the finest hand and costume detail to the leads.
    const bool closeDetail = count <= 3 || (count <= 5 && index < 2);
    Group body(key,"Performer "+std::to_string(index+1),{x,0,0},{0,-std::atan(x*.28),0});
    for (int side : {-1,1}) {
        Group leg(key+(side>0?"-leftLeg":"-rightLeg"),side>0?"Left leg":"Right leg",
                  {side*.102,.91,0},{},key);
        leg.orb({0,-.824,.055},{.142,.17,.29},darkWood,{0,side*.13,0});
        leg.drum({0,-.603,0},.133,.405,darkWood);
        leg.drum({0,-.469,0},.143,.049,brass);
        leg.orb({0,-.219,0},{.165,.46,.165},cloth);
    }
    body.add("cone",{0,.99,-.007},{.563,1.12,.415},cloth);
    body.orb({0,1.162,0},{.417,.675,.282},cloth);
    body.orb({0,1.113,-.143},{.46,.79,.142},cloth,{.18,0,0});
    body.box({0,.749,.131},{.141,.51,.026},darkWood,{-.187,0,0});
    body.add("cylinder",{0,1.025,0},{.412,.088,.281},darkWood);
    body.box({0,1.024,.151},{.106,.084,.026},brass);
    body.drum({0,1.446,0},.137,.197,face);
    body.orb({0,1.398,0},{.448,.153,.311},cloth);
    body.ring({0,1.433,0},.258,brass);
    body.box({0,1.339,.136},{.071,.071,.04},gold,{0,0,.785});
    body.add("rock",{0,1.34,.16},{.047,.047,.03},jade);

    Group head(key+"-head","Head",{0,1.488,0},{.055,0,0},key);
    head.orb({0,.147,.009},{.222,.288,.238},face);
    head.orb({0,.193,-.043},{.239,.236,.208},hair);
    head.orb({0,.244,.004},{.231,.149,.245},hair,{-.14,0,.09});
    head.add("rock",{0,.127,.121},{.037,.059,.046},face);
    head.orb({0,.076,.117},{.056,.009,.014},"#7a3d32");
    for (int side : {-1,1}) {
        head.orb({side*.104,.122,.008},{.042,.078,.042},face);
        head.orb({side*.045,.15,.124},{.019,.021,.013},"#231e27");
        head.box({side*.046,.176,.118},{.048,.01,.009},"#48302c",{0,0,side*.086});
        head.orb({side*.101,.202,.019},{.043,.121,.133},hair);
        if (index%2)
            head.orb({side*.101,.083,-.059},{.087,.34,.105},hair,{.22,0,-.093*side});
        else
            head.ring({side*.111,.075,.038},.038,brass,{});

        const bool left = side>0;
        Group arm(key+(left?"-leftArm":"-rightArm"),left?"Left arm":"Right arm",
                  {side*.221,1.35,0},{left?-.13:-.27,0,side*.102},key);
        arm.orb({0,-.141,0},{.141,.381,.154},cloth);
        arm.orb({0,.006,0},{.165,.149,.185},iron);
        arm.ring({0,-.025,0},.181,brass);
        Group forearm(key+(left?"-leftForearm":"-rightForearm"),left?"Left forearm":"Right forearm",
                      {0,-.289,0},{-.374,0,0},arm.id);
        forearm.orb({0,-.137,0},{.113,.321,.129},darkWood);
        forearm.drum({0,-.068,0},.132,.033,brass);
        forearm.drum({0,-.254,0},.111,.048,brass);
        forearm.orb({0,-.333,0},{.084,closeDetail?.119:.159,.095},face);
        forearm.orb({-side*.033,-.316,.034},{.041,.076,.049},face,{-.266,0,0});
        if (closeDetail) {
            for (int finger=0;finger<4;finger++) {
                const double span=.077-.008*std::abs(finger-1);
                forearm.orb({-side*.012,-.359-span*.45,(1.5-finger)*.021},
                            {.028,span,.023},face,{-.07+.047*finger,0,-side*.41});
            }
            forearm.drum({0,-.206,0},.103,.009,gold,{-.09,0,0});
            arm.orb({0,.006,.091},{.093,.055,.011},brass);
            arm.add("rock",{0,.006,.099},{.035,.035,.02},jade);
        }
    }
    for (int side : {-1,1}) {
        head.orb({side*.045,.15,.116},{.037,.018,.016},"#fff0d4",{0,side*.31,0});
        head.orb({side*.045-.003,.154,.13},{.004,.004,.004},"#ffffff");
        body.box({side*.068,1.393,.148},{.14,.017,.021},brass,{0,0,side*.576});
        body.box({side*.076,.75,.132},{.012,.507,.028},brass,{-.187,0,0});
    }
    head.orb({.043,.239,.102},{.145,.046,.054},hair,{.09,.471,-.24});
    body.box({0,.735,.155},{.074,.074,.009},brass,{-.184,0,pi/4});
    if (closeDetail) {
        head.orb({0,.062,.105},{.057,.011,.021},"#aa5651");
        head.orb({0,.138,.123},{.024,.071,.032},face,{-.239,0,0});
        for (int side : {-1,1}) {
            head.orb({side*.051,.103,.089},{.049,.037,.019},face,{0,side*.4,0});
            head.orb({side*.085,.209,.081},{.067,.041,.045},hair,{.22,side*.51,.17});
            body.beam({side*.154,1.342,.111},{side*.046,1.267,.141},.009,gold);
            body.box({side*.067,1.154,.135},{.014,.199,.014},brass,{.026,0,-side*.05});
        }
        body.box({0,1.024,.169},{.046,.046,.008},iron,{0,0,pi/4});
    }
}

void table(const Group& g, double w, double depth) {
    g.box({0,.765,0},{w,.109,depth},wood);
    g.box({0,.701,0},{w*.97,.032,depth*.96},brass);
    for(int x : {-1,1}) {
        for(int z : {-1,1})
            g.box({x*w*.415,.34,z*depth*.365},{.103,.69,.103},darkWood);
        g.box({x*w*.415,.199,0},{.112,.093,depth*.873},wood);
    }
}
void castingRig(const Group& g) {
    // The hoist attaches to the existing tilted handle, which ends at
    // (-.688, 2.122, 0) in bench space. The front stays clear of the stream.
    Group rig("hoist","Casting jib",{-.726,.82,-.172},{},g.id);
    rig.drum({0,.047,0},.289,.094,iron);
    rig.drum({0,.109,0},.229,.028,brass);
    rig.drum({0,.695,0},.118,1.336,steel);
    for(double y : {.204,.542,1.187}) rig.drum({0,y,0},.161,.066,brass);
    rig.beam({0,1.287,0},{.065,1.287,.193},.115,iron);
    rig.drum({.065,1.287,.176},.192,.108,brass,flat);
    rig.drum({.065,1.287,.237},.085,.024,iron,flat);
    rig.beam({0,.594,0},{.501,.707,0},.098,steel);
    rig.beam({0,.201,0},{.466,.69,0},.062,iron);
    rig.drum({.501,.707,.084},.093,.217,brass,flat);
    rig.ring({0,.521,.183},.231,brass,{},.7);
    rig.drum({0,.521,.078},.057,.241,iron,flat);
    for(int i=0;i<3;i++)
        rig.box({0,.521,.185},{.204,.022,.021},brass,{0,0,i*pi/3});
    rig.drum({.086,.521,.241},.043,.125,darkWood,flat);
}

void chart(const Group& g, bool fine) {
    Group compass("compass","Compass rose",{-.12,.839,.012},{},g.id);
    compass.drum({0,-.003,0},.224,.004,"#47312e");
    compass.ring({0,.001,0},.187,gold,flat,.135);
    compass.drum({0,.018,0},.042,.009,gold);
    for(int i=0;i<8;i++) {
        const double a=i*pi/4;
        compass.box({.064*std::sin(a),.002,.064*std::cos(a)},
                    {.012,.005,i%2?.052:.089},gold,{0,a,0});
    }
    Group stones("gems","Uncut jewels",{.072,.833,.051},{},g.id);
    const Finish hues[] = {jade, {"#65aafb",.2,.16,.37}, {"#ce4449",.31,.2,.29}};
    for(int i=0;i<3;i++) {
        const Vec p={.059*i,.046+.016*(i%2),i%2?-.106:.035};
        stones.drum({p.x,.007,p.z},.112,.014,brass);
        stones.add("rock",p,{.108,.088+.044*(i%2),.089},hues[i],{.36,i*.338,.18});
    }
    // Etched landscape and a marked route on the exposed half of the parchment.
    Group ink("chart","Chart markings",{0,.835,0},{0,.14,0},g.id);
    for(int i=0;i<5;i++) {
        const double x=.05+i*.055, z=-.188+(i%2)*.026;
        ink.beam({x,0,z},{x+.039,0,z-.045},.006,darkWood);
        ink.beam({x+.039,0,z-.045},{x+.076,0,z},.006,darkWood);
    }
    if(fine) {
        for(int i=0;i<8;i++) {
            double x=.056+i*.037;
            ink.box({x,0,.172+.044*std::sin(i*.578)},
                    {.023,.004,.006},"#9c4735",{0,-.54*std::cos(i*.578),0});
        }
        for(int side : {-1,1}) {
            g.box({0,.82,side*.366},{1.802,.005,.01},brass);
            ink.box({0,0,side*.269},{.729,.004,.006},darkWood);
            for(int k : {-1,1}) {
                g.box({side*.862,.821,k*.344},{.061,.005,.061},brass,{0,pi/4,0});
                g.drum({side*.416+.035*k,.857,.248*k-side*.059},
                       .085,.017,brass,{pi/2,.14,0});
            }
        }
    }
}

void jewelSetting(const Group& ring, const Group& base, bool fine) {
    // Small faceted bezels on the outer circumference with diagonal engraving
    // along the front and back edges. Everything follows the band's rotation.
    for(int i=0;i<12;i++) {
        const double a=pi*i/6, x=std::cos(a), y=std::sin(a);
        ring.box({.17*x,.17*y,0},{.005,.014,.028},brass,{0,0,a});
        ring.add("rock",{.174*x,.174*y,0},{.013,.018,.019},
                 i%2?glass:jade,{0,0,a});
    }
    if(fine) {
        for(int i=0;i<24;i++) {
            const double a=(i+.5)*pi/12;
            for(int side : {-1,1})
                ring.box({.15*std::cos(a),.15*std::sin(a),side*.042},
                         {.021,.004,.003},i%2?whiteHot:brass,{0,0,a+.394});
        }
    }
    base.drum({0,.916,0},.492,.014,darkWood);
    base.ring({0,.922,0},.488,gold,flat,.177);
    base.ring({0,.923,0},.353,brass,flat,.18);
    for(int i=0;i<8;i++) {
        const double a=i*pi/4, x=std::sin(a), z=std::cos(a);
        base.box({.209*x,.46,.209*z},{.045,.64,.029},brass,{0,a,0});
        base.add("rock",{.28*x,.834,.28*z},{.043,.043,.039},jade,{0,a,0});
    }
}
#include "relics.hpp"

void hero(const string& prop, int count) {
    if (prop == "jewels") return relics();
    if (prop == "none") return;
    if (prop == "crucible") {
        Group g("prop","Casting bench",{0,0,.85});
        table(g,1.8,1.06);
        g.box({0,.91,0},{.91,.182,.71},stone);
        g.drum({0,1.004,0},.49,.025,iron);
        g.ring({0,1.024,0},.393,fire);
        g.ring({0,1.031,0},.36,whiteHot,flat,.21);
        Group pot("pot","Crucible",{-.225,1.526,0},{0,0,-.911},g.id);
        pot.drum({},.371,.296,iron);
        pot.ring({0,.144,0},.413,steel);
        pot.drum({0,.151,0},.341,.021,fire);
        pot.drum({0,.165,0},.298,.009,whiteHot);
        pot.box({-.442,0,0},{.625,.066,.059},darkWood);
        pot.ring({0,-.098,0},.404,brass);
        Group pour("stream","Gold stream",{0,1.241,0},{},g.id);
        pour.drum({},.034,.461,fire);
        pour.drum({.003,0,.012},.021,.46,whiteHot);
        castingRig(g);
        return;
    }
    if (prop == "table") {
        Group g("prop","Cartographer's table",{0,0,.85});
        table(g,1.89,.81);
        g.box({0,.826,0},{.85,.013,.59},"#dfc99e",{0,.14,0});
        for(int side : {-1,1}) g.drum({side*.416,.857,-side*.059},.079,.61,"#d1af7b",{pi/2,.14,0});
        g.ring({-.12,.839,.012},.271,brass,flat,.14);
        g.box({-.12,.847,.012},{.017,.014,.242},iron,{0,-.68,0});
        g.drum({.678,.916,0},.142,.19,iron);
        g.ring({.678,1.01,0},.148,brass);
        chart(g,count<6);
        return;
    }
    if (prop == "anvil") {
        Group g("prop","Smith's anvil",{0,0,.85});
        g.drum({0,.26,0},.641,.52,wood);
        for(double y : {.072,.432}) g.drum({0,y,0},.655,.061,iron);
        g.box({0,.568,0},{.58,.096,.441},iron);
        g.box({0,.736,0},{.327,.25,.307},steel);
        g.box({0,.935,0},{.801,.181,.371},iron);
        g.add("cone",{-.545,.93,0},{.215,.31,.215},steel,{0,0,pi/2});
        g.box({0,1.034,0},{.738,.027,.29},steel);
        g.box({.028,1.065,0},{.554,.029,.083},fire,{0,.167,0});
        return;
    }
    Group base("support","Inlaid pedestal",{0,0,.85});
    base.drum({0,.409,0},.41,.818,stone);
    for (double y : {.082,.84}) {
        base.drum({0,y,0},.558,.139,iron);
        base.drum({0,y+.061,0},.565,.021,brass);
    }
    if (prop=="ring") {
        Group g("prop","Engraved band",{0,1.16,.85},{.43,-.29,-.19});
        g.ring({},.342,gold,{},2.25);
        for(int side : {-1,1}) g.ring({0,0,side*.034},.33,brass,{},.34);
        g.add("rock",{0,.175,0},{.077,.056,.069},jade);
        jewelSetting(g,base,count<5);
    } else if (prop=="sword") {
        Group g("prop","Ceremonial sword",{0,1.19,.85},{0,.38,-.16});
        g.box({0,.147,0},{.091,.869,.027},steel);
        g.box({0,.14,.015},{.009,.8,.006},glass);
        g.box({0,.59,0},{.376,.043,.071},gold);
        g.drum({0,.73,0},.039,.264,darkWood);
        g.add("rock",{0,.891,0},{.083,.095,.082},brass);
    } else {
        Group g("prop","Faceted crystal",{0,1.182,.85});
        g.add("rock",{},{.301,.535,.301},jade,{.09,.34,.089});
        g.ring({},.557,brass,{.51,0,.54},.23);
        g.ring({},.612,gold,{1.14,0,-.61},.21);
    }
}

void ground(bool timber=false) {
    Group floor("platform","Foundation");
    floor.box({0,-.313,-.7},{14,.45,10.8},timber?darkWood:iron);
    const Color slate[]={"#464655","#534e55","#595560","#4c4952"};
    const Color oak[]={"#986141","#ad7148","#955834","#996244"};
    for (int i=0; i<10; i++) {
        const double cut=randf(-3,3);
        for(int side : {-1,1})
            floor.box({(7*side+cut)/2,-.05,-5.56+i*1.08},
                      {6.999-side*cut,.1,1.065},(timber?oak:slate)[rng()%4]);
    }
    for (int side : {-1,1})
        floor.box({side*5.2,.001,-.73},{.072,.009,10.3},brass);
}

void arch(const Group& g, double x, double z, double h, double r,
          double width, Finish material) {
    for(int side : {-1,1})
        g.box({x+side*r,h/2,z},{width,h,width},material);
    for(int i=0;i<11;i++) {
        const double a=(i+.5)*pi/11;
        g.box({x+r*std::cos(a),h+r*std::sin(a),z},
              {width,(r+width*.48)*.286,width},material,{0,0,a});
    }
}
void column(const Group& g, double x, double z, double h, Finish material) {
    g.drum({x,h/2,z},.59,h,material);
    for(double y : {.28,h-.28}) {
        g.box({x,y,z},{.91,.54,.91},material);
        g.drum({x,y+(y<1?.29:-.29),z},.844,.131,brass);
    }
}
void lamp(const Group& g, Vec p, double cable) {
    g.drum({p.x,p.y+.244+cable*.5,p.z},.031,cable,iron);
    g.drum(p,.258,.481,whiteHot);
    g.add("cone",{p.x,p.y+.323,p.z},{.448,.23,.448},brass);
    g.drum({p.x,p.y-.26,p.z},.361,.087,iron);
    for(int side : {-1,1})
        g.box({p.x+side*.126,p.y,p.z},{.036,.49,.047},brass);
}
void forge() {
    ground();
    Group kiln("furnace","Blast furnace",{0,0,-5});
    kiln.box({0,3,-.6},{5.101,6,1.08},"#372f34");
    kiln.box({0,1.034,.009},{2.54,2.068,.17},"#ce3310");
    kiln.drum({0,2.05,.011},2.521,.16,"#ae230f",flat);
    arch(kiln,0,.145,2.049,1.4,.375,iron);
    for(int i=0;i<11;i++) {
        const double x=(i-5)*.216;
        kiln.add("cone",{x,1.1,.145},{.51,randf(1.54,3.55),.29},fire,
                 {0,0,randf(-.19,.19)});
        kiln.add("rock",{x,.72,.26},{.572,randf(.67,1.47),.429},whiteHot);
        kiln.drum({x,.731,.487},.056,1.37,iron);
    }
    kiln.box({0,.41,.42},{3.47,.743,.74},stone);
    kiln.box({0,1.18,.484},{2.749,.082,.133},iron);
    kiln.drum({0,4.418,.06},1.214,.309,iron,flat);
    kiln.ring({0,4.418,.234},1.135,brass,{},.6);
    kiln.box({0,4.418,.259},{.414,.414,.055},fire,{0,0,pi/4});
    for(int side : {-1,1}) {
        column(kiln,side*2.236,.091,6,stone);
        const string suffix=side<0?"-west":"-east";
        Group pit("crucible"+suffix,"Smelting pit",{side*3.7,0,-3.6});
        pit.drum({0,.458,0},1.865,.916,iron);
        pit.drum({0,.927,0},1.683,.08,fire);
        pit.ring({0,.917,0},1.907,steel);
        pit.ring({0,.18,0},1.958,brass);
        for(int i=0;i<9;i++) {
            double x=randf(-.645,.645);
            pit.add("rock",{x,randf(1.07,2.2),randf(-.42,.42)},{.027,.1,.036},whiteHot);
        }
        Group wall("basalt"+suffix,"Basalt gallery");
        for(int i=0;i<21;i++) {
            const double h=randf(3.5,8);
            wall.add("rock",{side*randf(2.84,7.357),h*.29,randf(-8.1,-6.7)},
                     {2.1,h,2.398},rng()%2?"#463943":"#302f39",
                     {randf(-.2,.2),randf(-1,1),randf(-.4,.4)});
        }
        for (double z : {-4.,-.8,2.4}) {
            column(wall,side*6.32,z,6,iron);
            wall.beam({side*6.32,3.26,z},{side*4.77,6,z},.29,steel);
            lamp(wall,{side*5.671,2.559,z},3.7);
        }
        Group pipes("ducts"+suffix,"Cooling pipes");
        for(int i=0;i<3;i++) {
            const double x=side*(4.018+.431*i);
            pipes.drum({x,3.15,-5.089},.346,6.3,i==1?iron:brass);
            for(double y : {.96,2.625,4.31}) pipes.drum({x,y,-5.089},.41,.138,steel);
        }
        for(int i=0;i<12;i++)
            pipes.ring({side*2.899,5.901-.19*i,-2.899},.31,iron,{0,i%2*pi/2,0});
    }
    Group grate("hearth","Inlaid iron grate");
    for(double r : {2.89,3.31})
        grate.ring({0,.007,0},r,brass,flat,.027);
    for (int side : {-1,1}) {
        grate.box({side*3.72,.005,-1.96},{.611,.015,3.04},fire);
        for(int i=0;i<9;i++)
            grate.box({side*3.72,.019,-3.26+.325*i},{.777,.049,.161},iron);
    }
    for (int i=0;i<16;i++) {
        const double a=i*pi/8;
        grate.box({std::sin(a)*1.381,.024,std::cos(a)*1.381},
                  {.065,.028,.115},iron,{0,a,0});
        grate.box({std::sin(a)*1.734,.012,std::cos(a)*1.734},
                  {.062,.019,.172},brass,{0,a,0});
    }
    for (int side : {-1,1}) {
        for(int i=0;i<6;i++) {
            double x=side*(1.025+.536*i);
            grate.box({x,.008,-1.574},{.042,.016,2.526},iron,{0,side*.72,0});
        }
        Group billet(side<0?"ore-west":"ore-east","Iron billets",{side*2.347,0,-1.898},{0,side*.346,0});
        for(int j=0;j<3;j++)
            for(int i=0;i<=2-j;i++)
                billet.box({.035*j,j*.182+.091,.217*i+.097*j},{1.092,.179,.197},
                           j==2?steel:iron);
    }
}

void bookshelf(int side) {
    const string suffix=side<0?"-west":"-east";
    Group g("archive"+suffix,"Archive",{side*3.5,0,-4.23},{0,-side*.22,0});
    g.box({0,1.355,-.156},{2.712,2.71,.262},darkWood);
    const Color bindings[]={"#2c5358","#a95b37","#722e29","#b59261","#4f4441"};
    for(int j=0;j<4;j++) {
        const double h=.26+j*.621;
        g.box({0,h,.159},{2.631,.091,.545},wood);
        for (int i=0;i<9;i++) {
            double bh=randf(.279,.523);
            g.box({(i-4.1)*.243,h+.046+bh/2,.165},{.227,bh,.31},
                  bindings[rng()%5],{0,0,i==8?-.191:0});
        }
    }
    for(int s : {-1,1}) g.box({s*1.29,1.355,.159},{.134,2.71,.543},wood);
    g.box({0,2.675,.168},{2.91,.122,.623},brass);
}

void palace(const string& set) {
    const bool hall=set=="hall", study=set=="interior";
    ground(!hall);
    Group g("gallery","Sun gallery");
    const Finish stonework(hall?"#c5b299":"#a4866d");
    g.box({0,3.55,-5.862},{14,7.13,1.036},study?darkWood:stonework);
    for(int side : {-1,1}) {
        for(double z : {-4.7,-1.31,2.141}) {
            column(g,side*5.892,z,6.8,stonework);
            g.beam({side*5.892,4.239,z},{side*4.421,6.65,z},.329,wood);
            lamp(g,{side*5.28,3.334,z},3.47);
        }
        g.box({side*6.77,3.295,-1.46},{.58,6.59,8.84},study?darkWood:stonework);
        column(g,side*1.971,-4.878,6.8,stonework);
    }
    for(int j=-1;j<=1;j++) {
        const double x=j*3.82;
        Group window("window-"+std::to_string(j+1),"Rosette window",{x,0,-5.18});
        const Finish light(study?glass:Finish("#ffdf9c",0,.43,.85));
        window.box({0,2.482,0},{2.224,3.514,.101},light);
        window.drum({0,4.238,0},2.219,.101,light,flat);
        arch(window,0,.112,4.238,1.229,.234,study?wood:stone);
        for(int i=-1;i<=1;i++)
            window.box({i*.541,2.485,.089},{.053,3.521,.071},brass);
        window.box({0,4.238,.09},{2.276,.091,.091},brass);
        for(int side : {-1,1})
            window.ring({side*.54,4.298,.122},1.123,brass,{},.54);
        window.ring({0,4.849,.13},.842,brass,{},.48);
    }
    if (hall) {
        Group throne("throne","Ceremonial dais",{0,0,-3.651});
        for(int i=0;i<3;i++) throne.box({0,.119+i*.23,0},{4.39-.56*i,.23,2.91-.473*i},stonework);
        throne.box({0,1.636,-.44},{1.21,2.234,.29},brass);
        throne.box({0,1.84,-.283},{.931,1.544,.073},"#7a2441");
        throne.box({0,.932,0},{1.24,.473,.842},darkWood);
        for(int side : {-1,1}) {
            throne.box({side*.551,1.213,0},{.144,.566,1.046},brass);
            g.box({side*3.62,3.838,-4.714},{1.416,3.857,.057},"#7a2441");
            g.box({side*3.62,3.838,-4.664},{.75,.75,.029},brass,{0,0,pi/4});
        }
        g.box({0,.011,.842},{2.723,.022,6.922},"#7a2441");
        for(int side : {-1,1})g.box({side*1.263,.024,.842},{.044,.009,6.922},gold);
        return;
    }
    Group rug("carpet","Woven rug",{0,.021,.771});
    rug.box({},{4.151,.029,3.152},study?"#285963":"#853e39");
    for(int side : {-1,1}) {
        for(double margin : {.09,.223}) {
            rug.box({side*(2.075-margin),.018,0},{.023,.008,3.152-2*margin},"#d4ad74");
            rug.box({0,.018,side*(1.576-margin)},{4.151-2*margin,.008,.023},"#d4ad74");
        }
        for(int i=-7;i<=7;i++)
            rug.box({.245*i,.018,side*1.418},{.062,.008,.062},"#d4ad74",{0,pi/4,0});
    }
    Group bench("bench","Instrument bench",{0,0,-2.954});
    table(bench,3.137,.955);
    bench.drum({0,.987,0},.209,.331,brass);
    bench.orb({0,1.656,0},{.382,.382,.382},glass);
    for(int i=0;i<5;i++)
        bench.ring({0,1.656,0},1.163+i*.052,brass,{.56*i,.38*i,.07},.25);
    for(int side : {-1,1}) {
        bookshelf(side);
        for(int i=0;i<3;i++)
            bench.drum({side*(.941+i*.169),.894,-.069},.141,.665,"#d1af7b",{pi/2,side*.114,0});
        lamp(bench,{side*1.444,3.11,0},3.055);
    }
}

void pine(const Group& g, double x, double z, double h, bool snow) {
    g.drum({x,h*.25,z},h*.087,h*.52,"#433337");
    for(int i=0;i<3;i++) {
        const double w=(.515-.098*i)*h;
        g.add("cone",{x,h*(.453+i*.171),z},{w,h*.446,w},
              i==2 && snow?"#b6d2d3":i==0?"#15383a":i==1?"#22524f":"#356254");
    }
}
void wilderness(const string& set) {
    const bool snowy=set=="mountains",coast=set=="coast";
    Group ground("terrain","Headland");
    ground.drum({0,-.441,1.87},14.39,.882,coast?"#c5a178":snowy?"#afc6c9":"#49664e");
    if(!coast)
        ground.box({0,-.911,-5.56},{34,1.71,22.228},snowy?"#c9dada":"#435848");
    Group ridge("range","Distant peaks");
    for(int i=0;i<18;i++) {
        double h=randf(4.3,coast?8.:16.9);
        double x=(i-8.5)*2.68,z=randf(-25,-15);
        ridge.add("rock",{x,h*.17,z},{11,h*1.41,8},"#45566a",{0,randf(-1,1),.093});
        if(snowy) ridge.add("cone",{x,h*.673,z},{6.263,h*.562,5.531},"#dbe6e7",{0,0,.115});
    }
    for(int side : {-1,1}) {
        Group rocks(side<0?"slope-west":"slope-east","Foothills");
        for(int i=0;i<17;i++) {
            double x=side*randf(4.94,8),z=randf(-5.4,2.1);
            rocks.add("rock",{x,0,z},{randf(.4,2),randf(.39,1.733),1.456},
                      snowy?"#809aa6":"#58565a",{.38,randf(-1,1),.53});
        }
        if(!coast) {
            Group grove(side<0?"grove-west":"grove-east","Pines");
            for(int i=0;i<15;i++) pine(grove,side*randf(.56,12),randf(-13,-3.3),randf(2.4,7.199),snowy);
            for(int i=0;i<3;i++) pine(grove,side*randf(5.3,7.984),randf(-3.2,2.675),randf(2.,5.),snowy);
        }
    }
    if (coast) {
        Group water("sea","Tidal strait");
        water.box({0,-1.229,-8},{66,1.293,62},"#286982");
        for(int i=0;i<46;i++)
            water.box({randf(-11,11),-.575,randf(-16,-4.4)},{randf(.3,2.8),.025,.115},"#74b9bd");
        Group beacon("beacon","Harbour light",{-4.119,-.55,-8});
        beacon.add("rock",{0,.1,0},{5.623,1.584,4.118},stone);
        beacon.drum({0,2.552,0},1.295,4.388,"#cfbda5");
        beacon.drum({0,3.126,0},1.315,.621,"#912d32");
        beacon.drum({0,4.781,0},1.795,.155,iron);
        beacon.drum({0,5.149,0},.956,.733,whiteHot);
        beacon.add("cone",{0,5.911,0},{1.686,.852,1.686},"#91382a");
        for(int i=0;i<2;i++) {
            Group boat("ship-"+std::to_string(i),"Cutter",{3.+i*5.7,-.41,-10.-4*i},{0,-.339,0});
            boat.orb({0,0,0},{4.1,.992,1.428},darkWood);
            boat.drum({0,2,0},.123,4.26,wood);
            for(int j=0;j<2;j++) {
                boat.box({0,1.464+j*1.673,0},{2.511-j*.712,1.438,.101},"#eddfc5");
                boat.box({0,2.221+j*1.673,0},{2.826-j*.608,.075,.102},wood);
            }
        }
        return;
    }
    Group path("trail","Pilgrim path");
    for(int i=0;i<22;i++) {
        double z=4.2-i*.589;
        path.add("rock",{std::sin(z*.72)*.66,-.021,z},{1.742,.142,.671},
                 snowy?"#8ca2ac":"#817864",{0,randf(-.22,.22),0});
    }
    if(snowy) {
        Group gate("pass","Mountain gate",{0,0,-4});
        arch(gate,0,0,2.1,2.24,.748,stone);
        for(int side : {-1,1}) {
            column(gate,side*2.228,.329,2.428,stone);
            gate.add("rock",{side*2.228,2.822,.331},{.432,.828,.432},jade);
        }
    } else {
        Group undergrowth("meadow","Flowering herbs");
        for(int i=0;i<44;i++) {
            double x=randf(-5,5),z=randf(-3.2,1.35);
            if(std::abs(x)<1.7 && z>-.5) z-=1.856;
            undergrowth.orb({x,.124,z},{.169,.264,.17},i%3?"#8fb05a":"#f0c967",{0,0,randf(-.45,.45)});
        }
    }
}

void city() {
    ground();
    Group promenade("square","Market square");
    promenade.box({0,-.198,-8},{32,.363,16},"#978984");
    for(int i=-5;i<=5;i++) {
        promenade.box({i*1.334,.003,0},{.042,.009,9.112},"#847370");
        promenade.box({i*.576,.009,-1.641},{.236,.012,.236},"#978984",{0,pi/4,0});
    }
    for(int side : {-1,1}) {
        promenade.box({0,.009,-1.641+side*.37},{12.724,.012,.07},"#978984");
        Group light(side<0?"lantern-west":"lantern-east","Street lantern",{side*2.817,0,-4});
        light.drum({0,1.362,0},.123,2.724,iron);
        light.drum({0,.206,0},.328,.412,iron);
        light.box({0,2.714,0},{1.236,.072,.07},brass);
        for(int d : {-1,1}) lamp(light,{d*.512,2.145,0},.312);
    }
    const Color colors[]={"#cc9a73","#b56f55","#d1b798","#c99868","#e7c499"};
    for(int i=0;i<7;i++) {
        Group house("house-"+std::to_string(i),"Townhouse",{(i-3)*3.63,0,randf(-9.8,-7.)});
        const int floors=i==3?4:2;
        double h=2.21*floors;
        house.box({0,h/2,0},{3.595,h,3.41},colors[rng()%5]);
        house.box({0,h,0},{3.817,.276,3.685},wood);
        house.add("cone",{0,h+1.251,0},{5.124,2.584,5.024},i%2?"#843e39":"#355363");
        for(int j=0;j<floors;j++) {
            for(int side : {-1,1}) {
                double y=j*2.21+1.083;
                house.box({side*.744,y,1.733},{.842,1.391,.109},darkWood);
                house.box({side*.744,y,1.803},{.682,1.217,.055},j%2?glass:Finish("#cf9758",0,.45,.32));
                house.box({side*.744,y,1.843},{.078,1.303,.048},wood);
            }
        }
        if(i==3) {
            house.drum({0,h-1,1.998},2.152,.312,iron,flat);
            house.ring({0,h-1,2.16},2.071,brass,{},.252);
            house.beam({0,h-1,2.209},{-.455,h-.545,2.209},.079,gold);
            house.beam({0,h-1,2.209},{.314,h-1.216,2.209},.111,gold);
        }
    }
    for(int side : {-1,1}) {
        Group stall(side<0?"stall-west":"stall-east","Merchant stall",{side*4.34,0,-2.628},{0,-side*.41,0});
        table(stall,2.52,1.21);
        for(int i : {-1,1}) stall.drum({i*1.198,1.34,0},.107,2.68,darkWood);
        for(int j=-4;j<=4;j++) {
            const Finish color(j%2?"#f6dfac":side>0?"#32746c":"#b44b44");
            stall.box({j*.33,2.534,0},{.331,.094,2.224},color,{.21,0,0});
            stall.box({j*.33,2.172,1.083},{.331,.329,.096},color);
        }
        for(int j=0;j<24;j++)
            stall.orb({randf(-1.06,1.06),.912,randf(-.471,.471)},{.196,.195,.196},
                      j%2?"#e99d45":"#921f28");
    }
}
#include "legend_sets.hpp"
#include "voyage.hpp"

template<class T> bool parse(std::string_view input,T& value) {
    auto result=std::from_chars(input.data(),input.data()+input.size(),value);
    return result.ec==std::errc{} && result.ptr==input.data()+input.size();
}
bool known(std::string_view name, std::initializer_list<std::string_view> names) {
    return std::find(names.begin(),names.end(),name)!=names.end();
}
} // namespace

int main(int argc, char** argv) {
    int count=0;
    int64_t seed=0;
    if(argc!=5 || !known(argv[1],{"forge","workshop","hall","forest","city","coast","mountains","interior","observatory","grove","citadel","voyage"}) ||
       !parse(argv[2],count) || count<0 || count>6 ||
       !known(argv[3],{"crucible","ring","anvil","table","sword","crystal","none","jewels"}) || !parse(argv[4],seed)) {
        std::cerr << "Expected set, cast count 0-6, hero prop, integer seed\n";
        return 2;
    }
    rng.seed(static_cast<uint32_t>(seed));
    std::cout << "{\"objects\":[";
    const string set=argv[1];
    if(set=="forge") forge();
    else if(set=="hall" || set=="workshop" || set=="interior") palace(set);
    else if(set=="city") city();
    else if(set=="observatory") observatory();
    else if(set=="citadel") citadel();
    else if(set=="grove") grove();
    else if(set=="voyage") voyage();
    else wilderness(set);
    for(int i=0;i<count;i++) performer(i,count);
    hero(argv[3],count);
    if (count && string(argv[3])=="anvil") {
        Group hammer("hammer","Forge hammer",{0,-.332,0},{0,0,.08},"actor-0-rightForearm");
        hammer.drum({0,-.112,0},.051,.419,wood);
        hammer.drum({0,-.205,0},.064,.027,brass);
        hammer.box({0,-.297,0},{.125,.135,.319},steel);
        hammer.box({0,-.297,0},{.147,.151,.093},iron);
        hammer.box({0,-.297,.14},{.126,.139,.032},brass);
    }
    std::cout << "]}\n";
}
