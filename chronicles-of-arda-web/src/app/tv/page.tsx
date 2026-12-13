import type { Metadata } from "next";
import { TvTheaterClient } from "@/components/TvTheaterClient";

export const metadata: Metadata = {
  title: "Living Room TV Theater & Cast Mode",
  description:
    "Watch The Silmarillion Illustrated (Parts I–IV), the 3-Hour Nocturne Marathon, and First Age Art Gallery in 10-foot full-screen TV Theater mode — ready for Chromecast, Apple AirPlay, and Smart TVs.",
  alternates: {
    canonical: "/tv",
  },
};

export default function TvTheaterPage() {
  return <TvTheaterClient />;
}
