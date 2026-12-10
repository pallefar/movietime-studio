import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const STORE = path.join(DATA_DIR, "members.json");

interface MemberRecord {
  email: string;
  name: string;
  tier: "lorekeeper" | "chronicler" | "valar-patron";
  joinedAt: string;
  votes?: string[];
}

function readMembers(): MemberRecord[] {
  try {
    if (!fs.existsSync(STORE)) return [];
    return JSON.parse(fs.readFileSync(STORE, "utf-8"));
  } catch {
    return [];
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: "join" | "login" | "vote";
      email?: string;
      name?: string;
      tier?: MemberRecord["tier"];
      topic?: string;
    };
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    fs.mkdirSync(path.dirname(STORE), { recursive: true });
    const members = readMembers();
    let member = members.find((m) => m.email === email);

    if (body.action === "login") {
      if (!member) {
        return NextResponse.json({ error: "No active membership found for that email. Join a tier below!" }, { status: 404 });
      }
      return NextResponse.json({ ok: true, member });
    }

    if (body.action === "vote" && member && body.topic) {
      member.votes = Array.from(new Set([...(member.votes || []), body.topic]));
      fs.writeFileSync(STORE, JSON.stringify(members, null, 2), "utf-8");
      return NextResponse.json({ ok: true, member });
    }

    // Default: join / upgrade tier
    const tier = body.tier || "chronicler";
    if (member) {
      member.tier = tier;
      if (body.name) member.name = body.name.trim();
    } else {
      member = {
        email,
        name: String(body.name || email.split("@")[0]).trim(),
        tier,
        joinedAt: new Date().toISOString(),
        votes: [],
      };
      members.push(member);
    }
    fs.writeFileSync(STORE, JSON.stringify(members, null, 2), "utf-8");
    return NextResponse.json({ ok: true, member });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
