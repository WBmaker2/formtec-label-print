export type UpdateLogBlock =
  | { type: 'subheading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[] };

export interface UpdateLogEntry {
  date: string;
  blocks: UpdateLogBlock[];
}

/**
 * docs/UPDATELOG.md를 앱에서 표시하기 위한 작은 마크다운 파서.
 * `## 날짜`, `### 소제목`, `- 목록`, 일반 문단만 다룬다.
 */
export function parseUpdateLog(markdown: string): UpdateLogEntry[] {
  const entries: UpdateLogEntry[] = [];
  let current: UpdateLogEntry | null = null;
  for (const rawLine of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('# ')) continue;
    if (line.startsWith('## ')) {
      current = { date: line.slice(3).trim(), blocks: [] };
      entries.push(current);
      continue;
    }
    if (!current) continue;
    const last = current.blocks[current.blocks.length - 1];
    if (line.startsWith('### ')) {
      current.blocks.push({ type: 'subheading', text: line.slice(4).trim() });
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      const item = line.slice(2).trim();
      if (last && last.type === 'list') {
        last.items.push(item);
      } else {
        current.blocks.push({ type: 'list', items: [item] });
      }
    } else if (last && last.type === 'paragraph') {
      last.text = `${last.text} ${line}`;
    } else {
      current.blocks.push({ type: 'paragraph', text: line });
    }
  }
  return entries;
}
