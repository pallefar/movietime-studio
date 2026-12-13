import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const STORE = path.join(DATA_DIR, "giveaway_entries.json");

interface EntryRecord {
  email: string;
  youtubeHandle: string;
  prizeChoice: string;
  bonusActions: string[];
  entries: number;
  createdAt: string;
}

function readEntries(): EntryRecord[] {
  try {
    if (!fs.existsSync(STORE)) return [];
    return JSON.parse(fs.readFileSync(STORE, "utf-8"));
  } catch {
    return [];
  }
}

export async function GET() {
  const list = readEntries();
  return NextResponse.json({
    ok: true,
    entrants: list.length,
    tickets: list.reduce((a, b) => a + (b.entries || 1), 0),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      email?: string;
      youtubeHandle?: string;
      prizeChoice?: string;
      bonusActions?: string[];
    };
    const email = String(body.email || "").trim().toLowerCase();
    const handle = String(body.youtubeHandle || "").trim();
    const prizeChoice = String(body.prizeChoice || "hoodie").trim();
    const bonusActions = Array.isArray(body.bonusActions) ? body.bonusActions.map(String) : [];

    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (!handle || handle.length < 2) {
      return NextResponse.json({ error: "Please enter your YouTube @handle." }, { status: 400 });
    }

    const weights: Record<string, number> = { subscribe: 3, share: 2, languages: 2, games: 2 };
    const uniqueBonuses = Array.from(new Set(bonusActions.filter((b) => b in weights)));
    const totalEntries = 1 + uniqueBonuses.reduce((acc, b) => acc + weights[b], 0);

    fs.mkdirSync(path.dirname(STORE), { recursive: true });
    const list = readEntries().filter((x) => x.email !== email);
    list.push({
      email,
      youtubeHandle: handle,
      prizeChoice,
      bonusActions: uniqueBonuses,
      entries: totalEntries,
      createdAt: new Date().toISOString(),
    });
    fs.writeFileSync(STORE, JSON.stringify(list, null, 2), "utf-8");

    return NextResponse.json({
      ok: true,
      entries: totalEntries,
      bonusActions: uniqueBonuses,
      pdfUrl: "/downloads/Chronicles_of_Arda_First_Age_Art_Book_Collector_Edition.pdf",
      wallpapersUrl: "/downloads/Chronicles_of_Arda_Wallpapers_Pack.zip",
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
