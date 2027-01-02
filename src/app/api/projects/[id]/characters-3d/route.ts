import { NextResponse } from "next/server";
import { CharacterRequestError, addCharacter3d, deleteCharacter3d, listCharacters3d, moveCharacter3d, retryCharacter3d, rigCharacter3d, saveClip, useAsReference } from "@/lib/characters-3d";
import { getProject, listCharacters } from "@/lib/db";
import { isCrossSite } from "@/lib/local-tools";
import { tripoKey } from "@/lib/tripo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 200 * 1024 * 1024;
type Context = { params: Promise<{ id: string }> };

const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(_req: Request, context: Context) {
  const { id } = await context.params;
  const cast = (await listCharacters(id)).map((c) => ({
    id: c.id,
    name: c.name,
    picture: [c.referenceImages.fullBody, c.referenceImages.front, c.referenceImages.threeQuarter].find((p) => p && /\.(png|jpe?g|webp)$/i.test(p)) ?? null,
  }));
  return NextResponse.json({ characters: listCharacters3d(id), cast, key: Boolean(await tripoKey()) });
}

export async function POST(req: Request, context: Context) {
  if (isCrossSite(req)) return refuse("Not allowed", 403);
  if (Number(req.headers.get("content-length") || 0) > MAX_BYTES) return refuse("That is over 200 MB", 413);
  const { id } = await context.params;
  const form = await req.formData().catch(() => null);
  if (!form) return refuse("Nothing was sent");
  const text = (name: string, max = 200) => {
    const v = form.get(name);
    return typeof v === "string" ? v.trim().slice(0, max) : "";
  };
  const bytes = async (v: FormDataEntryValue | null) => (v instanceof File && v.size > 0 ? Buffer.from(await v.arrayBuffer()) : null);
  const character = text("character", 60);
  try {
    if (!(await getProject(id))) return refuse("Project not found", 404);
    switch (text("action", 20)) {
      case "add": {
        const castId = text("cast", 80);
        const person = castId ? (await listCharacters(id)).find((c) => c.id === castId) : null;
        const r = person?.referenceImages;
        const own = r && [r.fullBody, r.front, r.threeQuarter].find((p) => p && /\.(png|jpe?g|webp)$/i.test(p));
        if (castId && !own) throw new CharacterRequestError("That cast member has no picture yet");
        return NextResponse.json({
          character: await addCharacter3d(id, { name: text("name", 120), prompt: text("prompt", 1024), quality: text("quality", 20), picture: own || (await bytes(form.get("picture"))) }),
        });
      }
      case "retry":
        await retryCharacter3d(id, character);
        break;
      case "rig":
        await rigCharacter3d(id, character);
        break;
      case "move":
        await moveCharacter3d(id, character, text("move", 40));
        break;
      case "delete":
        deleteCharacter3d(id, character);
        break;
      case "reference": {
        const pictures: Record<string, Buffer> = {};
        for (const view of ["fullBody", "threeQuarter", "profile"]) {
          const data = await bytes(form.get(view));
          if (data) pictures[view] = data;
        }
        await useAsReference(id, character, text("cast", 80), pictures);
        break;
      }
      case "clip":
        await saveClip(id, character, text("name", 80), (await Promise.all(form.getAll("frame").map(bytes))).flatMap((b) => b ?? []));
        break;
      default:
        return refuse("Unsupported action");
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return refuse(err instanceof Error ? err.message : "Something went wrong", err instanceof CharacterRequestError ? 409 : 400);
  }
}
