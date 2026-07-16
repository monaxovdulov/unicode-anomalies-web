const BUILD_ID_PATTERN = /^b[a-z0-9]{8,32}$/;
const GIT_SHA_PATTERN = /^[a-f0-9]{7,40}$/i;

export function createBuildId(date: Date, gitSha: string): string {
  if (Number.isNaN(date.getTime())) {
    throw new Error("Нельзя создать build id: получена неверная дата.");
  }
  if (!GIT_SHA_PATTERN.test(gitSha)) {
    throw new Error("Нельзя создать build id: Git SHA имеет неверный формат.");
  }

  const utcTimestamp = date.toISOString().replace(/\D/g, "").slice(0, 14);
  const value = `b${utcTimestamp}${gitSha.slice(0, 7).toLowerCase()}`;
  if (!isBuildId(value)) {
    throw new Error(`Созданный build id не поддерживается router: ${value}`);
  }
  return value;
}

export function isBuildId(value: string): boolean {
  return BUILD_ID_PATTERN.test(value);
}
