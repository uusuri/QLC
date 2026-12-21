// Shared plumbing for the ```qlc-* animation fences used by array and graph animations.
export type FenceBlockRange = { start: number; end: number; source: string };

export function text(value: unknown, max = 1000): string {
  if (typeof value !== "string" || value.length > max) throw new Error(`Текст должен быть не длиннее ${max} символов.`);
  return value;
}
export function list(value: unknown, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw new Error(`Ожидается список: не более ${max} элементов.`);
  return value;
}

// Escaping backticks keeps captions from closing the fence; validation runs on the exact emitted payload.
export function buildFence(animation: unknown, fence: string, validate: (source: string) => unknown): string {
  const json = JSON.stringify(animation, null, 2).replace(/`/g, "\\u0060");
  validate(json);
  return `\`\`\`${fence}\n${json}\n\`\`\``;
}

export function insertFence(markdown: string, start: number, end: number, block: string): string {
  const before = markdown.slice(0, start), after = markdown.slice(end);
  if (end > start) return before + block + after;
  const left = !before || /\r?\n\r?\n$/.test(before) ? "" : /\r?\n$/.test(before) ? "\n" : "\n\n";
  const right = !after || /^\r?\n\r?\n/.test(after) ? "" : /^\r?\n/.test(after) ? "\n" : "\n\n";
  return before + left + block + right + after;
}

export function findFenceBlocks(markdown: string, fence: string): FenceBlockRange[] {
  const result: FenceBlockRange[] = [];
  let open: { start: number; body: number; match: boolean } | null = null;
  for (const line of markdown.matchAll(/[^\n]*(?:\n|$)/g)) {
    if (!line[0] || !line[0].trim().startsWith("```")) continue;
    if (open) {
      if (open.match) result.push({ start: open.start, end: line.index + line[0].trimEnd().length,
        source: markdown.slice(open.body, line.index).trim() });
      open = null;
    } else {
      open = { start: line.index, body: line.index + line[0].length, match: line[0].trim() === `\`\`\`${fence}` };
    }
  }
  return result;
}
