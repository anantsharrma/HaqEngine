import fs from "node:fs";
import { randomBytes } from "node:crypto";
const key = () => randomBytes(32).toString("base64url");
if (!fs.existsSync(".env"))
  fs.writeFileSync(
    ".env",
    "PROFILE_KEY=" +
      key() +
      "\nADMIN_TOKEN=" +
      key() +
      "\nGEMINI_API_KEY=\nVAPID_CONTACT=\n",
    { flag: "wx", mode: 0o600 },
  );
else if (!/^PROFILE_KEY=.+/m.test(fs.readFileSync(".env", "utf8")))
  fs.appendFileSync(".env", "\nPROFILE_KEY=" + key() + "\n");
console.log(
  "Private .env ready. Add GEMINI_API_KEY and VAPID_CONTACT locally if desired.",
);
