import { attachmentDisposition } from "./csv";

type PdfMargin = { top: string; right: string; bottom: string; left: string };

/** report-renderer Worker で HTML を PDF にして、ダウンロードとして返す */
export async function renderPdfResponse(
  renderer: Fetcher,
  params: { title: string; html: string; filename: string; margin: PdfMargin },
): Promise<Response> {
  let response: Response;
  try {
    response = await renderer.fetch("https://report-renderer/render/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        title: params.title,
        html: params.html,
        pdfOptions: { format: "A4", printBackground: true, margin: params.margin },
      }),
    });
  } catch (error) {
    console.error("PDF generation request failed", error);
    return new Response("PDF generation failed", { status: 502 });
  }

  if (!response.ok) {
    console.error("PDF renderer returned", response.status, await response.text().catch(() => ""));
    return new Response("PDF generation failed", { status: 502 });
  }
  return new Response(response.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": attachmentDisposition(params.filename),
      "Cache-Control": "no-store",
    },
  });
}

/** Prawn の margin (pt) を Puppeteer の長さにする。Puppeteer は pt を受け付けないので mm に換算する */
export function ptMargin(top: number, right: number, bottom: number, left: number): PdfMargin {
  const mm = (pt: number) => `${(pt * 25.4 / 72).toFixed(2)}mm`;
  return { top: mm(top), right: mm(right), bottom: mm(bottom), left: mm(left) };
}
