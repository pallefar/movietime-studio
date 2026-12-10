import JSZip from "jszip";
import { v4 as uuidv4 } from "uuid";
import type { Chapter } from "./types";

export interface ParsedBook {
  title: string;
  author: string;
  chapters: Array<{
    title: string;
    content: string;
    wordCount: number;
  }>;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(h[1-6]|p|div|br|li|blockquote)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function splitTextIntoChapters(rawText: string, fallbackTitle: string): ParsedBook["chapters"] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  // Match Markdown headings (# Chapter 1...) or standard Chapter/Part/Prologue headings
  const headingRegex =
    /^(?:#{1,3}\s+(.+)|((?:PROLOGUE|EPILOGUE|CHAPTER|PART|ACT|BOOK)\s+(?:[IVXLCDM]+|\d+|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN)[^\n]*))$/gim;

  const matches: Array<{ index: number; title: string; fullMatchLen: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = headingRegex.exec(normalized)) !== null) {
    const title = (match[1] || match[2] || "").trim();
    if (title.length > 0 && title.length < 140) {
      matches.push({ index: match.index, title, fullMatchLen: match[0].length });
    }
  }

  if (matches.length >= 2) {
    const chapters: ParsedBook["chapters"] = [];
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].index + matches[i].fullMatchLen;
      const end = i + 1 < matches.length ? matches[i + 1].index : normalized.length;
      const content = normalized.slice(start, end).trim();
      if (content.length > 20) {
        chapters.push({
          title: matches[i].title,
          content,
          wordCount: countWords(content),
        });
      }
    }
    if (chapters.length > 0) return chapters;
  }

  // Fallback: chunk unformatted text into ~2000-word chapters along paragraph boundaries
  const paragraphs = normalized.split(/\n{2,}/).filter((p) => p.trim().length > 0);
  const totalWords = countWords(normalized);
  if (totalWords <= 2500) {
    return [
      {
        title: `Chapter 1: ${fallbackTitle}`,
        content: normalized,
        wordCount: totalWords,
      },
    ];
  }

  const targetWordsPerChapter = 2000;
  const chapters: ParsedBook["chapters"] = [];
  let current: string[] = [];
  let currentWords = 0;
  for (const para of paragraphs) {
    const w = countWords(para);
    if (currentWords + w > targetWordsPerChapter && current.length > 0) {
      const content = current.join("\n\n");
      chapters.push({
        title: `Chapter ${chapters.length + 1}`,
        content,
        wordCount: currentWords,
      });
      current = [para];
      currentWords = w;
    } else {
      current.push(para);
      currentWords += w;
    }
  }
  if (current.length > 0) {
    const content = current.join("\n\n");
    chapters.push({
      title: `Chapter ${chapters.length + 1}`,
      content,
      wordCount: currentWords,
    });
  }
  return chapters;
}

async function parseEpub(buffer: Buffer, fileName: string): Promise<ParsedBook> {
  const zip = await JSZip.loadAsync(buffer);
  let title = fileName.replace(/\.[^.]+$/, "");
  let author = "";

  // Locate OPF via META-INF/container.xml
  const containerFile = zip.file("META-INF/container.xml");
  let opfPath = "";
  if (containerFile) {
    const xml = await containerFile.async("string");
    const m = xml.match(/full-path="([^"]+)"/i);
    if (m) opfPath = m[1];
  }

  const orderedHtmlPaths: string[] = [];
  if (opfPath && zip.file(opfPath)) {
    const opfXml = await zip.file(opfPath)!.async("string");
    const titleMatch = opfXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
    if (titleMatch) title = stripHtml(titleMatch[1]) || title;
    const creatorMatch = opfXml.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i);
    if (creatorMatch) author = stripHtml(creatorMatch[1]);

    const baseDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";
    const manifest = new Map<string, string>();
    const itemRegex = /<item\b[^>]*>/gi;
    let im: RegExpExecArray | null;
    while ((im = itemRegex.exec(opfXml)) !== null) {
      const tag = im[0];
      const idM = tag.match(/id="([^"]+)"/i);
      const hrefM = tag.match(/href="([^"]+)"/i);
      if (idM && hrefM) {
        manifest.set(idM[1], baseDir + decodeURIComponent(hrefM[1]));
      }
    }
    const itemrefRegex = /<itemref\b[^>]*idref="([^"]+)"/gi;
    let rm: RegExpExecArray | null;
    while ((rm = itemrefRegex.exec(opfXml)) !== null) {
      const href = manifest.get(rm[1]);
      if (href) orderedHtmlPaths.push(href);
    }
  }

  // Fallback: collect all xhtml/html files
  if (orderedHtmlPaths.length === 0) {
    zip.forEach((relPath) => {
      if (/\.(xhtml|html|htm)$/i.test(relPath) && !relPath.includes("nav")) {
        orderedHtmlPaths.push(relPath);
      }
    });
    orderedHtmlPaths.sort();
  }

  const chapters: ParsedBook["chapters"] = [];
  for (const p of orderedHtmlPaths) {
    const file = zip.file(p);
    if (!file) continue;
    const html = await file.async("string");
    const headingMatch = html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
    const chTitle = headingMatch
      ? stripHtml(headingMatch[1]).slice(0, 120)
      : `Chapter ${chapters.length + 1}`;
    const text = stripHtml(html);
    const wc = countWords(text);
    if (wc >= 30) {
      chapters.push({ title: chTitle || `Chapter ${chapters.length + 1}`, content: text, wordCount: wc });
    }
  }

  if (chapters.length === 0) {
    return { title, author, chapters: splitTextIntoChapters("", title) };
  }
  return { title, author, chapters };
}

async function parseDocx(buffer: Buffer, fileName: string): Promise<ParsedBook> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file("word/document.xml");
  const title = fileName.replace(/\.[^.]+$/, "");
  if (!docFile) {
    throw new Error("Invalid DOCX file: missing word/document.xml");
  }
  const xml = await docFile.async("string");
  const paragraphs = xml
    .split(/<\/w:p>/i)
    .map((chunk) =>
      chunk
        .replace(/<w:tab\/>/gi, "\t")
        .replace(/<w:br\/>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .trim()
    )
    .filter(Boolean);
  const fullText = paragraphs.join("\n\n");
  return {
    title,
    author: "",
    chapters: splitTextIntoChapters(fullText, title),
  };
}

async function parsePdf(buffer: Buffer, fileName: string): Promise<ParsedBook> {
  // Import internal pdf-parse implementation to avoid test-fixture bug in index.js
  const pdfParseModule = await import("pdf-parse/lib/pdf-parse.js");
  const pdfParse = (pdfParseModule.default || pdfParseModule) as (
    buf: Buffer
  ) => Promise<{ text: string; info?: { Title?: string; Author?: string } }>;
  const data = await pdfParse(buffer);
  const title = data.info?.Title?.trim() || fileName.replace(/\.[^.]+$/, "");
  const author = data.info?.Author?.trim() || "";
  return {
    title,
    author,
    chapters: splitTextIntoChapters(data.text || "", title),
  };
}

export async function parseBookBuffer(
  buffer: Buffer,
  fileName: string
): Promise<ParsedBook> {
  const ext = fileName.toLowerCase().split(".").pop() || "txt";
  if (ext === "epub") return parseEpub(buffer, fileName);
  if (ext === "docx") return parseDocx(buffer, fileName);
  if (ext === "pdf") return parsePdf(buffer, fileName);
  // TXT, MD, or fallback plain text
  const text = buffer.toString("utf8");
  const title = fileName.replace(/\.[^.]+$/, "");
  return {
    title,
    author: "",
    chapters: splitTextIntoChapters(text, title),
  };
}

export function buildChapterRecords(
  projectId: string,
  parsedChapters: ParsedBook["chapters"]
): Chapter[] {
  return parsedChapters.map((ch, idx) => {
    // Quick heuristic entity extraction (capitalized multi-occurrence names)
    const nameCounts = new Map<string, number>();
    const stopWords = new Set([
      "The",
      "And",
      "But",
      "Chapter",
      "Part",
      "When",
      "Then",
      "They",
      "There",
      "This",
      "That",
      "With",
      "From",
      "Into",
      "Over",
      "Under",
      "After",
      "Before",
      "She",
      "His",
      "Her",
      "You",
      "One",
      "Two",
      "What",
      "Where",
      "Why",
      "How",
    ]);
    const regex = /\b([A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?)\b/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(ch.content)) !== null) {
      const candidate = m[1];
      if (!stopWords.has(candidate.split(" ")[0])) {
        nameCounts.set(candidate, (nameCounts.get(candidate) || 0) + 1);
      }
    }
    const keyEntities = [...nameCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name]) => name);

    const firstSentences = ch.content
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?])\s+/)
      .slice(0, 2)
      .join(" ")
      .slice(0, 280);

    return {
      id: uuidv4(),
      projectId,
      chapterIndex: idx + 1,
      title: ch.title,
      content: ch.content,
      wordCount: ch.wordCount,
      summary: firstSentences,
      keyEntities,
    };
  });
}
