export async function extract(file: File) {
  if (file.size > 8 * 1024 * 1024) throw Error("8 MB");
  let input: File | HTMLCanvasElement = file;
  if (file.type === "application/pdf") {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = (
      await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
    ).default;
    const task = pdf.getDocument({
      data: await file.arrayBuffer(),
      isEvalSupported: false,
    } as any);
    const d = await task.promise;
    try {
      if (d.numPages > 5) throw Error("5 pages");
      const pages: string[] = [];
      for (let number = 1; number <= d.numPages; number++) {
        const p = await d.getPage(number);
        const text = (await p.getTextContent()).items
          .map((i) => ("str" in i ? i.str : ""))
          .join(" ");
        if (text.trim().length > 16) {
          pages.push(text);
          continue;
        }
        input = document.createElement("canvas");
        const viewport = p.getViewport({ scale: 1.6 });
        if (viewport.width * viewport.height > 8000000) throw Error();
        input.width = viewport.width;
        input.height = viewport.height;
        await p.render({ canvas: input, viewport }).promise;
        pages.push(await recognize(input));
        input.width = input.height = 0;
      }
      return pages.join("\f");
    } finally {
      await task.destroy();
    }
  } else {
    if (!["image/png", "image/jpeg"].includes(file.type)) throw Error();
    const bmp = await createImageBitmap(file);
    const pixels = bmp.width * bmp.height;
    bmp.close();
    if (pixels > 16000000) throw Error();
  }
  return recognize(input);
}
async function recognize(input: File | HTMLCanvasElement) {
  const { createWorker } = await import("tesseract.js");
  const root = location.origin + "/ocr";
  const worker = await createWorker(["eng", "hin"], 1, {
    workerPath: root + "/worker.min.js",
    corePath: root,
    langPath: root,
    cacheMethod: "none",
    workerBlobURL: false,
  });
  try {
    return (await worker.recognize(input)).data.text;
  } finally {
    await worker.terminate();
  }
}
export async function form(first: string, last: string) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const bytes = await (await fetch("/kyc.pdf")).arrayBuffer();
  const doc = await PDFDocument.load(bytes);
  const p = doc.getPage(0);
  for (const [name, y] of [
    [first, 150],
    [last, 180],
  ] as const) {
    if (!/^[A-Z ]{1,19}$/.test(name)) throw Error();
    Array.from(name).forEach((c, i) =>
      p.drawText(c, { size: 8, x: 116 + i * 11.25, y: p.getHeight() - y }),
    );
  }
  for (const page of doc.getPages())
    page.drawText("FICTIONAL DEMO - INCOMPLETE - DO NOT SUBMIT", {
      x: 95,
      y: 18,
      size: 13,
      color: rgb(0.75, 0, 0),
    });
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "Ujjwala-draft.pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
