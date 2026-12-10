import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  buildChapterRecords,
  parseBookBuffer,
  splitTextIntoChapters,
} from "@/lib/book-parser";
import {
  getProject,
  getProjectBundle,
  replaceChapters,
  upsertProject,
} from "@/lib/db";
import { getProjectSubdir } from "@/lib/paths";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    let title = project.title;
    let author = project.author;
    let parsedChapters: Array<{ title: string; content: string; wordCount: number }> =
      [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Missing uploaded book file." },
          { status: 400 }
        );
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const booksDir = getProjectSubdir(id, "books");
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      fs.writeFileSync(path.join(booksDir, safeName), buffer);

      const parsed = await parseBookBuffer(buffer, file.name);
      if (project.title === "Untitled Book Series" && parsed.title) {
        title = parsed.title;
      }
      if (!author && parsed.author) author = parsed.author;
      parsedChapters = parsed.chapters;
    } else {
      const body = (await req.json()) as {
        text?: string;
        title?: string;
        author?: string;
      };
      if (!body.text?.trim()) {
        return NextResponse.json({ error: "Book text is empty." }, { status: 400 });
      }
      if (body.title?.trim()) title = body.title.trim();
      if (body.author?.trim()) author = body.author.trim();
      parsedChapters = splitTextIntoChapters(body.text, title);
    }

    if (parsedChapters.length === 0) {
      return NextResponse.json(
        { error: "Could not extract any readable text/chapters from this book." },
        { status: 400 }
      );
    }

    const chapterRecords = buildChapterRecords(id, parsedChapters);
    await replaceChapters(id, chapterRecords);
    await upsertProject({
      ...project,
      title,
      author,
      updatedAt: new Date().toISOString(),
    });

    return NextResponse.json(await getProjectBundle(id));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to ingest book" },
      { status: 500 }
    );
  }
}
