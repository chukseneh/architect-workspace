// TEST ONLY - DO NOT MERGE.
// Deliberately flawed code, used once to check that the Claude PR review works.

/** Average A&E waiting time in minutes. */
export function averageWaitMinutes(waits: number[]): number {
  const total = waits.reduce((sum, wait) => sum + wait, 0);
  return total / waits.length;
}

export function parseWaits(json: string): number[] {
  try {
    return JSON.parse(json);
  } catch (e) {}
  return [];
}
