export interface JsonFormatOptions {
  indent?: number | 'tab';
  sortKeys?: boolean;
  minify?: boolean;
}

export interface JsonFormatResult {
  valid: boolean;
  output: string;
  error?: string;
  line?: number;
  column?: number;
  stats?: {
    keys: number;
    depth: number;
    bytes: number;
    type: string;
  };
}

function sortJsonKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortJsonKeys);
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortJsonKeys((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

function computeStats(value: unknown): { keys: number; depth: number } {
  if (value === null || typeof value !== 'object') {
    return { keys: 0, depth: 0 };
  }
  if (Array.isArray(value)) {
    let totalKeys = 0;
    let maxDepth = 0;
    for (const item of value) {
      const child = computeStats(item);
      totalKeys += child.keys;
      if (child.depth > maxDepth) maxDepth = child.depth;
    }
    return { keys: totalKeys, depth: maxDepth + 1 };
  }
  const entries = Object.values(value as Record<string, unknown>);
  let totalKeys = entries.length;
  let maxDepth = 0;
  for (const childVal of entries) {
    const child = computeStats(childVal);
    totalKeys += child.keys;
    if (child.depth > maxDepth) maxDepth = child.depth;
  }
  return { keys: totalKeys, depth: maxDepth + 1 };
}

function extractErrorPosition(input: string, message: string): { line?: number; column?: number } {
  const lineColMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  if (lineColMatch) {
    return { line: Number(lineColMatch[1]), column: Number(lineColMatch[2]) };
  }
  const posMatch = message.match(/position\s+(\d+)/i);
  if (posMatch) {
    const offset = Number(posMatch[1]);
    const prefix = input.slice(0, offset);
    const lines = prefix.split('\n');
    return { line: lines.length, column: lines[lines.length - 1]!.length + 1 };
  }
  return {};
}

export function formatJson(input: string, options: JsonFormatOptions = {}): JsonFormatResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, output: '', error: 'Paste or type JSON input to format and validate.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax.';
    const pos = extractErrorPosition(trimmed, message);
    return {
      valid: false,
      output: '',
      error: message,
      line: pos.line,
      column: pos.column,
    };
  }

  const normalized = options.sortKeys ? sortJsonKeys(parsed) : parsed;
  const space = options.minify ? undefined : options.indent === 'tab' ? '\t' : (options.indent ?? 2);
  const output = JSON.stringify(normalized, null, space);
  const { keys, depth } = computeStats(parsed);
  const bytes = new TextEncoder().encode(output).byteLength;
  const type = Array.isArray(parsed) ? 'array' : parsed === null ? 'null' : typeof parsed;

  return {
    valid: true,
    output,
    stats: { keys, depth, bytes, type },
  };
}

export interface JsonDiffEntry {
  path: string;
  kind: 'added' | 'removed' | 'changed';
  left?: string;
  right?: string;
}

export interface JsonDiffResult {
  valid: boolean;
  error?: string;
  entries: JsonDiffEntry[];
}

function walkDiff(left: unknown, right: unknown, path: string, out: JsonDiffEntry[]): void {
  if (Object.is(left, right)) return;

  const leftIsObj = left !== null && typeof left === 'object';
  const rightIsObj = right !== null && typeof right === 'object';

  if (leftIsObj && rightIsObj && Array.isArray(left) === Array.isArray(right)) {
    if (Array.isArray(left) && Array.isArray(right)) {
      const len = Math.max(left.length, right.length);
      for (let i = 0; i < len; i++) {
        const nextPath = `${path}[${i}]`;
        if (i >= left.length) {
          out.push({ path: nextPath, kind: 'added', right: JSON.stringify(right[i]) });
        } else if (i >= right.length) {
          out.push({ path: nextPath, kind: 'removed', left: JSON.stringify(left[i]) });
        } else {
          walkDiff(left[i], right[i], nextPath, out);
        }
      }
      return;
    }

    const leftRec = left as Record<string, unknown>;
    const rightRec = right as Record<string, unknown>;
    const keys = Array.from(new Set([...Object.keys(leftRec), ...Object.keys(rightRec)])).sort();
    for (const key of keys) {
      const nextPath = path ? `${path}.${key}` : key;
      const inLeft = Object.prototype.hasOwnProperty.call(leftRec, key);
      const inRight = Object.prototype.hasOwnProperty.call(rightRec, key);
      if (!inLeft && inRight) {
        out.push({ path: nextPath, kind: 'added', right: JSON.stringify(rightRec[key]) });
      } else if (inLeft && !inRight) {
        out.push({ path: nextPath, kind: 'removed', left: JSON.stringify(leftRec[key]) });
      } else {
        walkDiff(leftRec[key], rightRec[key], nextPath, out);
      }
    }
    return;
  }

  out.push({
    path: path || '$',
    kind: 'changed',
    left: JSON.stringify(left),
    right: JSON.stringify(right),
  });
}

export function diffJson(leftInput: string, rightInput: string): JsonDiffResult {
  let leftParsed: unknown;
  let rightParsed: unknown;
  try {
    leftParsed = JSON.parse(leftInput);
  } catch (err) {
    return { valid: false, error: `Left JSON: ${err instanceof Error ? err.message : 'Invalid JSON'}`, entries: [] };
  }
  try {
    rightParsed = JSON.parse(rightInput);
  } catch (err) {
    return { valid: false, error: `Right JSON: ${err instanceof Error ? err.message : 'Invalid JSON'}`, entries: [] };
  }

  const entries: JsonDiffEntry[] = [];
  walkDiff(leftParsed, rightParsed, '', entries);
  return { valid: true, entries };
}
