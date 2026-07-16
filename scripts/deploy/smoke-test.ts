export type SmokeTestOptions = Readonly<{
  attempts?: number;
  delayMs?: number;
  timeoutMs?: number;
  fetchFn?: (input: string, init?: RequestInit) => Promise<Response>;
  sleep?: (delayMs: number) => Promise<void>;
  log?: (message: string) => void;
}>;

export async function checkPublishedHtml(url: string, options: SmokeTestOptions = {}): Promise<void> {
  const attempts = options.attempts ?? 10;
  const delayMs = options.delayMs ?? 3000;
  const timeoutMs = options.timeoutMs ?? 10000;
  const fetchFn = options.fetchFn ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const log = options.log ?? console.log;
  let lastError: unknown = new Error("Проверка не запускалась.");

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const target = new URL(url);
    target.searchParams.set("deploy-check", `${Date.now()}-${attempt}`);
    try {
      const response = await fetchFn(target.toString(), {
        headers: { accept: "text/html" },
        redirect: "follow",
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (response.status !== 200) {
        throw new Error(`HTTP ${response.status}`);
      }
      const html = await response.text();
      if (!/\bid=["']root["']/i.test(html)) {
        throw new Error('HTML не содержит элемент приложения с id="root"');
      }
      log(`HTTPS-проверка прошла: ${url}`);
      return;
    } catch (error) {
      lastError = error;
      log(`HTTPS-проверка ${attempt}/${attempts} не прошла: ${errorMessage(error)}`);
      if (attempt < attempts) await sleep(delayMs);
    }
  }

  throw new Error(`Сайт ${url} не прошёл HTTPS-проверку: ${errorMessage(lastError)}`);
}

function defaultSleep(delayMs: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, delayMs));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
