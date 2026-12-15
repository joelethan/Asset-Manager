/**
 * Opens a PDF from the server in a new tab once it has arrived. If the browser blocks the tab
 * (it can, because making the PDF takes a few seconds after the click), the PDF is downloaded
 * instead, so the click never does nothing.
 */
export function openPdf(blob: Blob, fileName = "report-card.pdf") {
  const url = URL.createObjectURL(blob);
  const tab = window.open(url, "_blank");
  if (!tab) {
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  // Kept a while so the tab can load (and be downloaded from)
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
