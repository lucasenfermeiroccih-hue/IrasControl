import { toast } from "sonner";

export interface PdfPronto { bytes: Uint8Array; nome: string; titulo: string }
export const imprimirPronto = async (p: PdfPronto) => { if (await imprimirPdf(p.bytes, p.nome) === "baixado") toast.info("O PDF foi baixado: abra-o para imprimir"); };

/** No computador abre a janela de impressão; no celular, o menu do aparelho, que tem Imprimir. */
export async function imprimirPdf(bytes: Uint8Array, nome: string): Promise<"impressao" | "menu" | "baixado"> {
  const arquivo = new File([bytes as BlobPart], nome, { type: "application/pdf" });
  const url = URL.createObjectURL(arquivo);
  const soltar = () => setTimeout(() => URL.revokeObjectURL(url), 10 * 60_000);
  if (!window.matchMedia("(pointer: coarse)").matches && (navigator as { pdfViewerEnabled?: boolean }).pdfViewerEnabled !== false) {
    document.getElementById("nvh-impressao")?.remove();
    const q = document.createElement("iframe");
    q.id = "nvh-impressao"; q.title = "Impressão"; q.setAttribute("aria-hidden", "true");
    q.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
    await new Promise<void>((ok) => { q.onload = () => ok(); q.src = url; document.body.appendChild(q); });
    soltar();
    q.contentWindow!.focus(); q.contentWindow!.print();
    return "impressao";
  }
  if (navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo], title: nome }); soltar(); return "menu"; }
    catch (e) { if ((e as Error).name === "AbortError") { soltar(); return "menu"; } }
  }
  const a = document.createElement("a"); a.href = url; a.download = nome; a.click(); soltar();
  return "baixado";
}
