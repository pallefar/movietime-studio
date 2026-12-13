import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const STORE = path.join(DATA_DIR, "leads.json");

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; name?: string; source?: string };
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    fs.mkdirSync(path.dirname(STORE), { recursive: true });
    const list: Array<Record<string, string>> = fs.existsSync(STORE)
      ? JSON.parse(fs.readFileSync(STORE, "utf-8"))
      : [];
    if (!list.some((x) => x.email === email)) {
      list.push({
        email,
        name: String(body.name || "").trim(),
        source: String(body.source || "free-guide"),
        createdAt: new Date().toISOString(),
      });
      fs.writeFileSync(STORE, JSON.stringify(list, null, 2), "utf-8");
    }
    // Optional webhook forward (Beehiiv / ConvertKit / Zapier / Shopify Email)
    const webhook = process.env.EMAIL_FUNNEL_WEBHOOK_URL;
    if (webhook) {
      fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name: body.name || "", source: body.source || "free-guide" }),
      }).catch(() => null);
    }
    return NextResponse.json({
      ok: true,
      pdfUrl: "/downloads/Chronicles_of_Arda_First_Age_Art_Book_Collector_Edition.pdf",
      wallpapersUrl: "/downloads/Chronicles_of_Arda_Wallpapers_Pack.zip",
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
