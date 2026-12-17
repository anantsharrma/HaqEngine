import fs from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const pdf = "public/kyc.pdf";
const source = "https://www.pmuy.gov.in/documents/Ujjwala-KYC_englishnew.pdf";
const expected =
  "e2ecac3614bacb5febbf6fe3ef190c41b4bbe0835c33dec61b7a8de95cd780ad";
if (fs.existsSync("public/practice-only.txt")) {
  const prev = fs.readFileSync("public/practice-only.txt", "utf8");
  if (
    fs.existsSync(pdf) &&
    createHash("sha256").update(fs.readFileSync(pdf)).digest("hex") === prev
  )
    fs.unlinkSync(pdf);
  fs.unlinkSync("public/practice-only.txt");
}
try {
  const bytes = fs.existsSync(pdf)
    ? fs.readFileSync(pdf)
    : execFileSync(
        "curl",
        ["-fsSL", "--max-time", "25", "--retry", "2", source],
        { maxBuffer: 8 * 1024 * 1024 },
      );
  if (createHash("sha256").update(bytes).digest("hex") !== expected)
    throw Error("Unexpected form revision");
  fs.writeFileSync(pdf, bytes);
} catch {
  console.warn(
    "Verified KYC unavailable. Using a labeled practice sheet instead.",
  );
  const { PDFDocument, StandardFonts } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const [line, y] of [
    ["HaqEngine | Practice sheet", 780],
    ["Official KYC form unavailable. This is not an application.", 749],
    ["First name", 692],
    ["Last name", 662],
    ["Get the current form at www.pmuy.gov.in", 595],
  ])
    page.drawText(line, { x: 32, y, font, size: 11 });
  const file = await doc.save();
  // Never replace a manually supplied, unreviewed file.
  if (fs.existsSync(pdf))
    throw Error("Check the local KYC digest or move the file before retrying");
  fs.writeFileSync("public/kyc.pdf", file);
  fs.writeFileSync(
    "public/practice-only.txt",
    createHash("sha256").update(file).digest("hex"),
  );
}
fs.mkdirSync("public/ocr", { recursive: true });
for (const f of [
  "tesseract.js/dist/worker.min.js",
  ...["eng", "hin"].map(
    (l) =>
      "@tesseract.js-data/" + l + "/4.0.0_best_int/" + l + ".traineddata.gz",
  ),
  ...fs
    .readdirSync("node_modules/tesseract.js-core")
    .filter((n) => n.endsWith("lstm.wasm.js"))
    .map((n) => "tesseract.js-core/" + n),
])
  fs.copyFileSync("node_modules/" + f, "public/ocr/" + f.split("/").pop());
