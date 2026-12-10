import { NextRequest } from "next/server";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawTitle = (searchParams.get("title") || "Chronicles of Arda").slice(0, 72);
  const rawSubtitle = (
    searchParams.get("subtitle") || "Tolkien's Complete Universe · Illustrated Cinema · 25 Books · Mini-Games"
  ).slice(0, 110);

  const title = escapeXml(rawTitle);
  const subtitle = escapeXml(rawSubtitle);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="bg" cx="50%" cy="35%" r="75%">
      <stop offset="0%" stop-color="#1A1E2E"/>
      <stop offset="60%" stop-color="#0E1018"/>
      <stop offset="100%" stop-color="#08090D"/>
    </radialGradient>
    <linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#C8A253"/>
      <stop offset="50%" stop-color="#FFF2C9"/>
      <stop offset="100%" stop-color="#C8A253"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="28" y="28" width="1144" height="574" rx="22" fill="none" stroke="url(#gold)" stroke-opacity="0.5" stroke-width="2"/>
  <rect x="40" y="40" width="1120" height="550" rx="16" fill="none" stroke="#2B3045" stroke-width="1"/>
  <g fill="#E8C97A" opacity="0.55">
    <circle cx="140" cy="115" r="2.2"/><circle cx="230" cy="180" r="1.5"/><circle cx="960" cy="120" r="2.4"/>
    <circle cx="1050" cy="210" r="1.8"/><circle cx="190" cy="510" r="2"/><circle cx="1020" cy="495" r="2.3"/>
    <circle cx="600" cy="92" r="3"/>
  </g>
  <text x="600" y="160" text-anchor="middle" fill="#C8A253" font-family="Georgia, serif" font-size="22" font-weight="700" letter-spacing="7">CHRONICLES OF ARDA</text>
  <line x1="430" y1="186" x2="770" y2="186" stroke="url(#gold)" stroke-width="1.5" opacity="0.7"/>
  <text x="600" y="325" text-anchor="middle" fill="#F4EFE6" font-family="Georgia, serif" font-size="56" font-weight="700">${title}</text>
  <text x="600" y="402" text-anchor="middle" fill="#CFCAC0" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="24">${subtitle}</text>
  <rect x="410" y="478" width="380" height="54" rx="14" fill="#C8A253"/>
  <text x="600" y="512" text-anchor="middle" fill="#0B0C10" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="20" font-weight="700">chroniclesofarda.com · Explore Free</text>
</svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}
