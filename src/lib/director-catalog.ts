import { z } from "zod";

// Match the read-only projection in studio-cloud/src/director_catalog.ts.
// Zod objects strip unrecognized fields at every level, including raw metadata.
const label = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[\p{L}\p{N} ()+.,&'·–×_\/-]+$/u);
const id = z
  .string()
  .max(80)
  .regex(/^[\w.-]+$/);
const model = z
  .string()
  .max(160)
  .regex(/^[a-z0-9][\w.-]*(?:\/[a-z0-9][\w.-]*){0,6}$/i);
const lora = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._ -]{0,119}\.safetensors$/);
const reasons = new Set([
  "",
  "Select an image-to-video model in Companion.",
  "Complete model installation and dependency checks in Companion.",
  "Install the local ltx-2-mlx engine.",
  "Install sd-cli on the Companion host before rendering.",
  "A CUDA or Metal device is required.",
  "Companion is paused.",
  "Companion is busy.",
  "Companion is offline.",
]);
const capability = z.object({
  model: model.or(z.literal("")),
  engine: z.enum(["diffusers", "mlx", "sd-cli"]),
  imageToVideo: z.boolean(),
  ready: z.boolean(),
  reason: z
    .string()
    .transform((value) =>
      reasons.has(value) ? value : "Check the selected model in Companion.",
    ),
  loras: z.array(lora).max(64),
});
const catalog = z.object({
  workers: z
    .array(
      z.object({
        id,
        name: label,
        online: z.boolean(),
        directorVideo: capability.optional(),
        models: z
          .array(
            z.object({
              id: model,
              name: label,
              kind: z.string().regex(/^[a-z_]{1,24}$/),
              downloaded: z.boolean(),
            }),
          )
          .max(120),
      }),
    )
    .max(64),
  providers: z
    .array(
      z.object({
        id,
        name: label,
        model: model.or(z.literal("")),
        enabled: z.boolean(),
      }),
    )
    .max(100),
});

export type DirectorCatalog =
  | ({ ready: true } & z.infer<typeof catalog>)
  | { ready: false; reason: string };

export async function readCloudCatalog(): Promise<DirectorCatalog> {
  const token = process.env.DIRECTOR_CATALOG_TOKEN?.trim();
  if (!token)
    return {
      ready: false,
      reason: "Configure DIRECTOR_CATALOG_TOKEN on the Studio host.",
    };
  try {
    const response = await fetch(
      "https://studio.chroniclesofarda.com/api/director/catalog",
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: "Bearer " + token,
        },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (response.status === 401 || response.status === 403)
      return {
        ready: false,
        reason:
          "The cloud catalog denied access. Check DIRECTOR_CATALOG_TOKEN.",
      };
    if (response.status === 404 || response.status === 405)
      return {
        ready: false,
        reason:
          "Deploy the cloud catalog route to view remote workers and providers.",
      };
    if (!response.ok)
      return { ready: false, reason: "The cloud catalog is unavailable." };
    const parsed = catalog.safeParse(await response.json());
    if (!parsed.success)
      return {
        ready: false,
        reason: "The cloud catalog returned incompatible data.",
      };
    // Reject reflected credentials and suspicious tokens even within known fields.
    const visible = JSON.stringify(parsed.data);
    if (
      visible.includes(token) ||
      /(?:^|["\s/])(?:sk-|hf_|ghp_|Bearer\s|AIza)|[A-Za-z0-9_-]{48,}|\.\./i.test(
        visible,
      )
    )
      return {
        ready: false,
        reason: "The cloud catalog returned unsafe metadata.",
      };
    return { ready: true, ...parsed.data };
  } catch {
    return {
      ready: false,
      reason: "Could not reach the cloud catalog or read its response.",
    };
  }
}
