import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MovieTime Studio — Story, 3D and editing",
  description:
    "Plan a story, stage each shot in 3D, review generated takes and edit the finished sequence.",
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
