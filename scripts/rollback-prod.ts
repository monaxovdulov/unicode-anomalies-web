import { PRODUCTION_CONFIG } from "./deploy/config.js";
import { rollbackApplication } from "./deploy/rollback-workflow.js";

const HELP = `Откат U+FFFD на сохранённый production-артефакт

Использование:
  pnpm rollback:prod -- <build-id>

Пример:
  pnpm rollback:prod -- b20260716213000e4ac85c`;

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(HELP);
    return;
  }
  if (args.length !== 1) throw new Error(`Нужно указать ровно один build id.\n\n${HELP}`);
  const buildId = args[0];
  if (!buildId) throw new Error(HELP);
  await rollbackApplication(PRODUCTION_CONFIG, buildId);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
