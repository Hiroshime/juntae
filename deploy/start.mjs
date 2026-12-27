import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const migration = spawnSync(
  process.execPath,
  ["node_modules/prisma/build/index.js", "migrate", "deploy"],
  {
    stdio: "inherit",
  },
);
if (migration.error) throw migration.error;
if (migration.status !== 0) process.exit(migration.status ?? 1);

// Keep Next in the foreground so it receives the container's shutdown signals.
process.argv = [
  process.execPath,
  fileURLToPath(import.meta.resolve("next/dist/bin/next")),
  "start",
];
await import("next/dist/bin/next");
