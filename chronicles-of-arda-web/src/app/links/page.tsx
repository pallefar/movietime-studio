import type { Metadata } from "next";
import { LinksHubClient } from "@/components/LinksHubClient";

export const metadata: Metadata = {
  title: "Official Links — Free Art Book, Silmarillion Series, Elvish Academy & Merch",
  description:
    "Official Chronicles of Arda link hub: claim your free 17-page First Age Illustrated Art Book, watch The Silmarillion Animated Series, learn real Quenya & Sindarin Elvish free, and browse official apparel.",
};

export default function LinksPage() {
  return <LinksHubClient />;
}
