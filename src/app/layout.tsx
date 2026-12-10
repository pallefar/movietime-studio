import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MovieTime Studio — Book to Movie Series",
  description:
    "Adapt any book into a consistent multi-episode movie series with MCP, Gemini/Veo, Continuity Bible, and a multi-track NLE timeline.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F6F5F1] text-[#161614] antialiased selection:bg-[#C84B31]/15 selection:text-[#161614]">
        {children}
      </body>
    </html>
  );
}
