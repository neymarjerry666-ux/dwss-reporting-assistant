export const DATA_LIMIT = 10 * 1024 * 1024;
export const SESSION_LIMIT = 64 * 1024 * 1024;

export async function readJsonFile(file, limit = DATA_LIMIT) {
  if (!file) return undefined;
  if (file.size > limit)
    throw new Error(
      "JSON file exceeds the " + limit / 1024 / 1024 + " MB import limit.",
    );
  return JSON.parse(await file.text());
}

// Apply the same bound before changing live state and when importing its backup.
export function sessionText(session) {
  const text = JSON.stringify(session);
  if (new Blob([text]).size > SESSION_LIMIT)
    throw new Error(
      "The session would exceed 64 MB. Download the current backup and start a new session.",
    );
  return text;
}
