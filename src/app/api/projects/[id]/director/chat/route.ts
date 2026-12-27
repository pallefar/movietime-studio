import { chat, conversation, turn } from "@/lib/director-chat";

type Context = { params: Promise<{ id: string }> };
const reply = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function trusted(req: Request) {
  const host = req.headers.get("host");
  if (!host || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host))
    return false;
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = req.headers.get("origin");
  return (
    origin === null ||
    origin === "http://" + host ||
    origin === "https://" + host
  );
}

async function handle(req: Request, ctx: Context) {
  if (!trusted(req))
    return reply(
      { error: "Director chat requires a trusted local Studio host." },
      403,
    );
  const post = req.method === "POST";
  if (
    post &&
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return reply({ error: "Use application/json." }, 415);
  if (post && Number(req.headers.get("content-length")) > 100000)
    return reply({ error: "Reduce the scene context." }, 413);
  const input = post
    ? turn.safeParse(await req.json().catch(() => null))
    : undefined;
  if (input && !input.success)
    return reply({ error: "Invalid message or scene context." }, 400);
  const { id } = await ctx.params;
  const scope = conversation.safeParse({
    project: id,
    episode:
      input?.data?.episode ?? new URL(req.url).searchParams.get("episode"),
  });
  if (!scope.success)
    return reply({ error: "Invalid project or episode." }, 400);
  try {
    const { code, body } = await chat(scope.data, input?.data);
    return reply(body, code);
  } catch {
    return reply({ error: "Cannot access the director conversation." }, 500);
  }
}

export const GET = handle;
export const POST = handle;
