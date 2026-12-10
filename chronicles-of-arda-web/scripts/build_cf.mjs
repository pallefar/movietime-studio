import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = process.cwd();
const apiDir = path.join(root, "src", "app", "api");
const hiddenApiDir = path.join(root, ".api_backup_for_export");

if (fs.existsSync(hiddenApiDir)) {
  fs.rmSync(hiddenApiDir, { recursive: true, force: true });
}

try {
  if (fs.existsSync(apiDir)) {
    fs.renameSync(apiDir, hiddenApiDir);
  }
  execSync("NEXT_EXPORT=1 npx next build", {
    stdio: "inherit",
    cwd: root,
    env: { ...process.env, NEXT_EXPORT: "1" },
  });
} finally {
  if (fs.existsSync(hiddenApiDir)) {
    fs.renameSync(hiddenApiDir, apiDir);
  }
}
