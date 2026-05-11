const SAVE_TRIGGERS = [
  /^ricorda che (.+)/i,
  /^salva che (.+)/i,
  /^tieni a mente che (.+)/i,
  /^non dimenticare che (.+)/i,
  /^remember that (.+)/i,
];

const FORGET_TRIGGERS = [
  /^dimentica tutto/i,
  /^cancella la memoria/i,
  /^resetta la memoria/i,
  /^forget everything/i,
];

export function extractMemoryToSave(message: string): string | null {
  for (const pattern of SAVE_TRIGGERS) {
    const match = message.match(pattern);
    if (match) return match[1].trim();
  }
  return null;
}

export function isClearMemoryRequest(message: string): boolean {
  return FORGET_TRIGGERS.some((p) => p.test(message.trim()));
}
