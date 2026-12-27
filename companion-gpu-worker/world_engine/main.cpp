#include "engine.hpp"
#include "people.hpp"
#include "stage.hpp"
void reframe(double,double);
int main(int argc,char** argv){
    if(argc!=9)return 2;
    int n=atoi(argv[1]),w=atoi(argv[2]),start=atoi(argv[3]),end=atoi(argv[4]);
    int frames=n==16?108:n==17?84:96;
    double from=atof(argv[5]),to=atof(argv[6]),lens=atof(argv[7]),speed=atof(argv[8]);
    if(n<16||n>20||w<320||w>3840||w%32||start<0||start>=end||end>frames||
       !(fabs(from)<=30 && fabs(to)<=30 && lens>=.7 && lens<=2 && speed>=.5 && speed<=1.5))return 2;
    for(int i=start;i<end;i++){
        double u=i/double(frames-1),t=i/24.;
        clearFrame();
        drama::shot(n,t*speed,std::min(1.,u*speed));
        reframe(from+(to-from)*smooth(0,1,u),lens);
        if(std::getenv("FORGE_RIG")){writeRig(i);continue;}
        renderFrame(w,w*9/16,n,t,i);
    }
}
