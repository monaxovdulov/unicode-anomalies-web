import { PRODUCTION_CONFIG } from "./deploy/config.js";
import { deployApplication } from "./deploy/deploy-workflow.js";

const HELP = `Публикация U+FFFD в production

Использование:
  pnpm deploy:prod
  pnpm deploy:prod:dry-run

Dry run выполняет проверки и сборку, но не создаёт артефакт и не переключает сайт.`;

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(HELP);
    return;
  }
  const unknown = args.filter((argument) => argument !== "--dry-run");
  if (unknown.length > 0 || args.filter((argument) => argument === "--dry-run").length > 1) {
    throw new Error(`Неизвестные аргументы: ${unknown.join(" ") || args.join(" ")}\n\n${HELP}`);
  }

  const result = await deployApplication(PRODUCTION_CONFIG, { dryRun: args.includes("--dry-run") });
  console.log(`Готово. Build id: ${result.buildId}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
