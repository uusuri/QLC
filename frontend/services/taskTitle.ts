export function getTaskTitle(task: { statementMd?: string | null }, index: number): string {
  const heading = task.statementMd?.split("\n")
    .map(line => line.trim()).find(line => /^#{1,3}\s+/.test(line));
  return heading?.replace(/^#{1,3}\s+/, "").replace(/[*`]/g, "").trim() || `Задача ${index + 1}`;
}
