import { spawn } from "node:child_process";

export type CommandResult = Readonly<{
  stdout: string;
  stderr: string;
}>;

export type CommandOptions = Readonly<{
  cwd: string;
  env?: Readonly<Record<string, string>>;
  echo?: boolean;
}>;

export type CommandRunner = (
  program: string,
  args: readonly string[],
  options: CommandOptions
) => Promise<CommandResult>;

export const runCommand: CommandRunner = async (program, args, options) => new Promise((resolve, reject) => {
  const child = spawn(program, [...args], {
    cwd: options.cwd,
    env: { ...process.env, ...options.env },
    shell: false,
    stdio: ["ignore", "pipe", "pipe"]
  });

  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    stdout += chunk;
    if (options.echo) process.stdout.write(chunk);
  });
  child.stderr.on("data", (chunk: string) => {
    stderr += chunk;
    if (options.echo) process.stderr.write(chunk);
  });
  child.once("error", reject);
  child.once("close", (code, signal) => {
    if (code === 0) {
      resolve({ stdout, stderr });
      return;
    }
    const reason = signal ? `signal ${signal}` : `exit code ${String(code)}`;
    const detail = stderr.trim() || stdout.trim();
    reject(new Error(`${program} ${args.join(" ")} завершилась с ${reason}${detail ? `: ${detail}` : ""}`));
  });
});
