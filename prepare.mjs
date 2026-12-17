import fs from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const pdf = "public/kyc.pdf";
if (!fs.existsSync(pdf))
  execFileSync("curl", [
    "-fsSL",
    "--retry",
    "3",
    "https://www.pmuy.gov.in/documents/Ujjwala-KYC_englishnew.pdf",
    "-o",
    pdf,
  ]);
if (
  createHash("sha256").update(fs.readFileSync(pdf)).digest("hex") !==
  "e2ecac3614bacb5febbf6fe3ef190c41b4bbe0835c33dec61b7a8de95cd780ad"
)
  throw Error("KYC changed. Review form before updating mapping");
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
