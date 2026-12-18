// Render a public client-side directory in a disposable, sandboxed browser.
// Do not propagate Actions credentials to the browser subprocess.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
export async function renderedDirectory(url) {
  if (url !== "https://www.myscheme.gov.in/search") return;
  const home = await mkdtemp(join(tmpdir(), "public-directory-"));
  try {
    const { stdout } = await promisify(execFile)(
      "google-chrome",
      [
        "--headless",
        "--disable-gpu",
        "--disable-extensions",
        "--disable-sync",
        "--no-first-run",
        "--disable-background-networking",
        "--disable-dev-shm-usage",
        "--user-data-dir=" + home,
        "--virtual-time-budget=18000",
        "--dump-dom",
        url,
      ],
      {
        env: { HOME: home, PATH: "/usr/local/bin:/usr/bin:/bin" },
        maxBuffer: 6000000,
        timeout: 40000,
      },
    );
    if (
      /href=["'](?:https:\/\/www\.myscheme\.gov\.in)?\/schemes\/[a-z0-9_-]+["']/i.test(
        stdout,
      )
    )
      return Buffer.from(stdout);
  } catch {
    console.log("Public directory rendering unavailable");
  } finally {
    await rm(home, { recursive: true, force: true }).catch(() => {});
  }
}
