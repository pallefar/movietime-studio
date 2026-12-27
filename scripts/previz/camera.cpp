// One row per shot: duration, framing, movement, number of performers.
// Emit inclusive frame ranges and two camera poses (position + look-at).
#include <algorithm>
#include <cmath>
#include <iostream>
#include <string>

int main() {
    double seconds, elapsed = 0;
    int cast, last = 0;
    std::string framing, move;
    while (std::cin >> seconds >> framing >> move >> cast) {
        if (!std::isfinite(seconds) || seconds <= 0 || seconds > 7200 || cast < 0) return 1;
        elapsed += seconds;
        // Round the cumulative duration to avoid drift across long episodes.
        int end = std::max(last + 1, int(std::round(elapsed * 12)));
        bool close = framing == "Close-Up" || framing == "Extreme_Close-Up";
        bool high = framing == "Aerial";
        bool shoulder = framing == "Over-the-Shoulder";
        double distance = high ? 8 : framing == "Wide" ? 7 :
            framing == "Extreme_Close-Up" ? .85 : close ? 1.65 :
            std::max(3.2, std::min(cast, 6) * 1.4);
        double focus = close ? -(std::min(cast, 6) - 1) * .65 : 0;
        std::cout << last + 1 << ' ' << end;
        for (int sign : {-1, 1}) {
            double x = focus + (shoulder ? -1.1 : 0), y = distance;
            double z = high ? 6 : 1.58, target = focus;
            if (move == "Push_In") y *= 1 - sign * .16;
            if (move == "Pull_Out") y *= 1 + sign * .16;
            if (move == "Slow_Pan") target += sign * distance * .13;
            if (move == "Dolly_Track" || framing == "Tracking") x += sign * distance * .31;
            if (move == "Crane") z += (sign + 1) * distance * .23;
            if (move == "Handheld") x += sign * .09;
            std::cout << ' ' << x << ' ' << -y << ' ' << z << ' ' << target
                      << " 0 " << (close ? 1.65 : high ? 0.6 : 1.15);
        }
        std::cout << '\n';
        last = end;
    }
    return last && std::cin.eof() ? 0 : 1;
}
