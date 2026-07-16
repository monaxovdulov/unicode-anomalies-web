import { randomUUID } from "node:crypto";
import { open, readFile, unlink } from "node:fs/promises";

type LockRecord = Readonly<{
  pid: number;
  startedAt: string;
  token: string;
}>;

export type LockOptions = Readonly<{
  pid?: number;
  now?: () => Date;
  isProcessAlive?: (pid: number) => boolean;
}>;

export async function acquireDeploymentLock(
  lockPath: string,
  options: LockOptions = {}
): Promise<() => Promise<void>> {
  const pid = options.pid ?? process.pid;
  const now = options.now ?? (() => new Date());
  const isProcessAlive = options.isProcessAlive ?? defaultIsProcessAlive;
  const record: LockRecord = { pid, startedAt: now().toISOString(), token: randomUUID() };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const handle = await open(lockPath, "wx", 0o600);
      try {
        await handle.writeFile(`${JSON.stringify(record)}\n`, "utf8");
        await handle.close();
      } catch (error) {
        await handle.close().catch(() => undefined);
        await unlink(lockPath).catch(() => undefined);
        throw error;
      }
      return async () => releaseOwnedLock(lockPath, record.token);
    } catch (error) {
      if (!isNodeError(error) || error.code !== "EEXIST") throw error;
      const existing = await readLock(lockPath);
      if (isProcessAlive(existing.pid)) {
        throw new Error(
          `Деплой уже выполняется процессом ${existing.pid} с ${existing.startedAt}. Дождитесь его завершения.`
        );
      }
      if (attempt === 1) {
        throw new Error("Не удалось безопасно заменить устаревший deploy lock.");
      }
      await unlink(lockPath);
    }
  }
  throw new Error("Не удалось получить deploy lock.");
}

async function readLock(lockPath: string): Promise<LockRecord> {
  try {
    const parsed = JSON.parse(await readFile(lockPath, "utf8")) as Partial<LockRecord>;
    if (typeof parsed.pid !== "number" || typeof parsed.startedAt !== "string" || typeof parsed.token !== "string") {
      throw new Error("invalid lock record");
    }
    return { pid: parsed.pid, startedAt: parsed.startedAt, token: parsed.token };
  } catch (error) {
    throw new Error(`Deploy lock повреждён и не будет удалён автоматически: ${String(error)}`);
  }
}

async function releaseOwnedLock(lockPath: string, token: string): Promise<void> {
  try {
    const current = await readLock(lockPath);
    if (current.token !== token) return;
    await unlink(lockPath);
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return;
    if (error instanceof Error && error.message.includes("ENOENT")) return;
    throw error;
  }
}

function defaultIsProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return isNodeError(error) && error.code !== "ESRCH";
  }
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
