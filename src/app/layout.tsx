import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MovieTime Studio — Book to Movie Series",
  description:
    "Adapt any book into a consistent multi-episode movie series with MCP, Gemini/Veo, Continuity Bible, and a multi-track NLE timeline.",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('mt_theme')||'light';if(t!=='dark'&&t!=='light')t='light';if(/[?&]app=1(&|$)/.test(location.search))sessionStorage.setItem('mt_app','1');if(sessionStorage.getItem('mt_app')){t='dark';document.documentElement.setAttribute('data-app','1');}document.documentElement.setAttribute('data-theme',t);}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[#F6F5F1] text-[#161614] antialiased selection:bg-[#C84B31]/15 selection:text-[#161614]">
        {children}
      </body>
    </html>
  );
}
