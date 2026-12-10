declare module "ffprobe-static" {
  const ffprobe: { path: string };
  export default ffprobe;
}

declare module "pdf-parse/lib/pdf-parse.js" {
  function pdfParse(
    dataBuffer: Buffer
  ): Promise<{ text: string; info?: { Title?: string; Author?: string } }>;
  export default pdfParse;
}
