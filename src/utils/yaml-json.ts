export interface YamlConvertOptions {
  indent?: number;
  sortKeys?: boolean;
}

export interface JsonToYamlOptions {
  indent?: number;
  sortKeys?: boolean;
}

export interface YamlConvertStats {
  keys: number;
  lines: number;
  bytes: number;
}

export interface YamlConvertResult {
  valid: boolean;
  output: string;
  error?: string;
  line?: number;
  stats?: YamlConvertStats;
}

interface ParsedLine {
  lineNumber: number;
  indent: number;
  raw: string;
  content: string;
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function setSafeProp(obj: Record<string, unknown>, key: string, value: unknown): void {
  if (UNSAFE_KEYS.has(key)) {
    Object.defineProperty(obj, key, {
      value,
      enumerable: true,
      writable: true,
      configurable: true,
    });
    return;
  }
  obj[key] = value;
}

function stripInlineComment(line: string): string {
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\' && inDouble) {
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) {
      if (inSingle && line[i + 1] === "'") {
        i++;
        continue;
      }
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      continue;
    }
    if (ch === '#' && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(line[i - 1]!)) {
        return line.slice(0, i).trimEnd();
      }
    }
  }
  return line.trimEnd();
}

class YamlParseError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(`Line ${line}: ${message}`);
    this.line = line;
  }
}

function tokenizeLines(source: string): ParsedLine[] {
  const normalized = source.replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');
  const result: ParsedLine[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i]!;
    const lineNumber = i + 1;

    const leadingMatch = raw.match(/^[ \t]*/);
    const leading = leadingMatch ? leadingMatch[0] : '';
    if (leading.includes('\t') && raw.trim().length > 0) {
      throw new YamlParseError('Tabs are not allowed for YAML indentation. Use spaces instead.', lineNumber);
    }

    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    if (trimmed === '---' || trimmed === '...') {
      continue;
    }

    const stripped = stripInlineComment(raw);
    const content = stripped.trimStart();
    if (!content) continue;

    result.push({
      lineNumber,
      indent: leading.length,
      raw,
      content,
    });
  }

  return result;
}

function parseDoubleQuoted(text: string, lineNumber: number): string {
  try {
    return JSON.parse(text) as string;
  } catch {
    throw new YamlParseError(`Invalid double-quoted string: ${text}`, lineNumber);
  }
}

function parseSingleQuoted(text: string): string {
  return text.slice(1, -1).replace(/''/g, "'");
}

function findMatchingDelimiter(text: string, start: number, open: string, close: string, lineNumber: number): number {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && inDouble) {
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) {
      if (inSingle && text[i + 1] === "'") {
        i++;
        continue;
      }
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      continue;
    }
    if (inSingle || inDouble) continue;
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return i;
    }
  }
  throw new YamlParseError(`Unclosed "${open}" in flow collection.`, lineNumber);
}

function splitTopLevelCommas(text: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depthBrace = 0;
  let depthBracket = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && inDouble) {
      current += ch + (text[i + 1] ?? '');
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) {
      if (inSingle && text[i + 1] === "'") {
        current += "''";
        i++;
        continue;
      }
      inSingle = !inSingle;
      current += ch;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
      continue;
    }
    if (!inSingle && !inDouble) {
      if (ch === '{') depthBrace++;
      else if (ch === '}') depthBrace--;
      else if (ch === '[') depthBracket++;
      else if (ch === ']') depthBracket--;
      else if (ch === ',' && depthBrace === 0 && depthBracket === 0) {
        parts.push(current.trim());
        current = '';
        continue;
      }
    }
    current += ch;
  }
  if (current.trim().length > 0) {
    parts.push(current.trim());
  }
  return parts;
}

function splitKeyValue(text: string): { key: string; value: string } | null {
  let inSingle = false;
  let inDouble = false;
  let depthBrace = 0;
  let depthBracket = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && inDouble) {
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) {
      if (inSingle && text[i + 1] === "'") {
        i++;
        continue;
      }
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      continue;
    }
    if (inSingle || inDouble) continue;

    if (ch === '{') depthBrace++;
    else if (ch === '}') depthBrace--;
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket--;
    else if (ch === ':' && depthBrace === 0 && depthBracket === 0) {
      const next = text[i + 1];
      if (next === undefined || next === ' ' || next === '\t') {
        const rawKey = text.slice(0, i).trim();
        const rawVal = text.slice(i + 1).trim();
        if (!rawKey) return null;
        return { key: rawKey, value: rawVal };
      }
    }
  }
  return null;
}

function unquoteKey(rawKey: string, lineNumber: number): string {
  if (rawKey.startsWith('"') && rawKey.endsWith('"') && rawKey.length >= 2) {
    return parseDoubleQuoted(rawKey, lineNumber);
  }
  if (rawKey.startsWith("'") && rawKey.endsWith("'") && rawKey.length >= 2) {
    return parseSingleQuoted(rawKey);
  }
  return rawKey;
}

function parseScalar(raw: string, lineNumber: number): unknown {
  const val = raw.trim();
  if (val === '' || val === 'null' || val === 'Null' || val === 'NULL' || val === '~') {
    return null;
  }
  if (val === 'true' || val === 'True' || val === 'TRUE') {
    return true;
  }
  if (val === 'false' || val === 'False' || val === 'FALSE') {
    return false;
  }
  if (val.startsWith('"') && val.endsWith('"') && val.length >= 2) {
    return parseDoubleQuoted(val, lineNumber);
  }
  if (val.startsWith("'") && val.endsWith("'") && val.length >= 2) {
    return parseSingleQuoted(val);
  }
  if (val.startsWith('[')) {
    const close = findMatchingDelimiter(val, 0, '[', ']', lineNumber);
    if (close !== val.length - 1) {
      throw new YamlParseError(`Unexpected characters after closing "]" in "${val}".`, lineNumber);
    }
    const inner = val.slice(1, close).trim();
    if (!inner) return [];
    return splitTopLevelCommas(inner).map((item) => parseScalar(item, lineNumber));
  }
  if (val.startsWith('{')) {
    const close = findMatchingDelimiter(val, 0, '{', '}', lineNumber);
    if (close !== val.length - 1) {
      throw new YamlParseError(`Unexpected characters after closing "}" in "${val}".`, lineNumber);
    }
    const inner = val.slice(1, close).trim();
    if (!inner) return {};
    const obj: Record<string, unknown> = {};
    for (const part of splitTopLevelCommas(inner)) {
      const kv = splitKeyValue(part);
      if (!kv) {
        throw new YamlParseError(`Invalid flow mapping entry "${part}".`, lineNumber);
      }
      const key = unquoteKey(kv.key, lineNumber);
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        throw new YamlParseError(`Duplicate key "${key}".`, lineNumber);
      }
      setSafeProp(obj, key, parseScalar(kv.value, lineNumber));
    }
    return obj;
  }

  if (/^[-+]?0x[0-9a-fA-F]+$/.test(val)) {
    return Number.parseInt(val, 16);
  }
  if (/^0o[0-7]+$/.test(val)) {
    return Number.parseInt(val.slice(2), 8);
  }
  if (/^[-+]?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?$/.test(val)) {
    const num = Number(val);
    if (Number.isFinite(num)) return num;
  }
  if (val === '.inf' || val === '.Inf' || val === '.INF') return null;
  if (val === '-.inf' || val === '-.Inf' || val === '-.INF') return null;
  if (val === '.nan' || val === '.NaN' || val === '.NAN') return null;

  return val;
}

function parseBlockScalar(
  rawLines: string[],
  startLineNumber: number,
  parentIndent: number,
  header: string,
): { value: string; nextRawIndex: number } {
  const folded = header.startsWith('>');
  const chompChar = header.slice(1).match(/[-+]/)?.[0] ?? '';
  const explicitIndent = header.slice(1).match(/[1-9]/)?.[0];

  let idx = startLineNumber; // 0-based index into rawLines (lineNumber is 1-based, so lineNumber === next line's 0-based index)
  let blockIndent = explicitIndent ? parentIndent + Number(explicitIndent) : -1;
  const collected: string[] = [];

  while (idx < rawLines.length) {
    const raw = rawLines[idx]!;
    if (raw.trim().length === 0) {
      collected.push('');
      idx++;
      continue;
    }
    const leading = raw.match(/^ */)?.[0].length ?? 0;
    if (blockIndent === -1) {
      if (leading <= parentIndent) {
        break;
      }
      blockIndent = leading;
    } else if (leading < blockIndent) {
      break;
    }
    collected.push(raw.slice(blockIndent));
    idx++;
  }

  let trailingEmpty = 0;
  while (collected.length > 0 && collected[collected.length - 1] === '') {
    collected.pop();
    trailingEmpty++;
  }

  let text: string;
  if (folded) {
    const paragraphs: string[] = [];
    let buffer: string[] = [];
    for (const line of collected) {
      if (line === '') {
        if (buffer.length > 0) {
          paragraphs.push(buffer.join(' '));
          buffer = [];
        }
        paragraphs.push('');
      } else {
        buffer.push(line);
      }
    }
    if (buffer.length > 0) paragraphs.push(buffer.join(' '));
    text = paragraphs.join('\n');
  } else {
    text = collected.join('\n');
  }

  if (chompChar === '-') {
    // Strip all trailing newlines
  } else if (chompChar === '+') {
    text += '\n'.repeat(trailingEmpty + 1);
  } else if (collected.length > 0 || trailingEmpty > 0) {
    text += '\n';
  }

  return { value: text, nextRawIndex: idx };
}

function isBlockScalarHeader(val: string): boolean {
  return /^[|>][-+]?[1-9]?$/.test(val.trim());
}

function parseYamlDocument(source: string): unknown {
  const normalized = source.replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');
  const lines = tokenizeLines(source);

  if (lines.length === 0) {
    return null;
  }

  let cursor = 0;

  const advancePastRawIndex = (nextRawIndex: number) => {
    while (cursor < lines.length && lines[cursor]!.lineNumber <= nextRawIndex) {
      cursor++;
    }
  };

  function parseNode(minIndent: number): unknown {
    if (cursor >= lines.length) return null;
    const current = lines[cursor]!;
    if (current.indent < minIndent) return null;

    if (current.content === '-' || current.content.startsWith('- ')) {
      return parseSequence(current.indent);
    }

    const kv = splitKeyValue(current.content);
    if (kv) {
      return parseMapping(current.indent);
    }

    cursor++;
    return parseScalar(current.content, current.lineNumber);
  }

  function parseSequence(seqIndent: number): unknown[] {
    const arr: unknown[] = [];

    while (cursor < lines.length) {
      const line = lines[cursor]!;
      if (line.indent < seqIndent) break;
      if (line.indent > seqIndent) {
        throw new YamlParseError(`Unexpected indentation (${line.indent} spaces, expected ${seqIndent}).`, line.lineNumber);
      }
      if (!(line.content === '-' || line.content.startsWith('- '))) {
        break;
      }

      const rest = line.content === '-' ? '' : line.content.slice(2);
      const restTrimmed = rest.trim();

      if (restTrimmed === '') {
        cursor++;
        if (cursor < lines.length && lines[cursor]!.indent > seqIndent) {
          arr.push(parseNode(lines[cursor]!.indent));
        } else {
          arr.push(null);
        }
        continue;
      }

      if (isBlockScalarHeader(restTrimmed)) {
        const block = parseBlockScalar(rawLines, line.lineNumber, seqIndent, restTrimmed);
        arr.push(block.value);
        cursor++;
        advancePastRawIndex(block.nextRawIndex);
        continue;
      }

      const inlineKv = splitKeyValue(restTrimmed);
      if (inlineKv && !restTrimmed.startsWith('{') && !restTrimmed.startsWith('[')) {
        const itemIndent = line.indent + 2 + (rest.length - rest.trimStart().length);
        const obj: Record<string, unknown> = {};
        const key = unquoteKey(inlineKv.key, line.lineNumber);

        if (isBlockScalarHeader(inlineKv.value)) {
          const block = parseBlockScalar(rawLines, line.lineNumber, itemIndent, inlineKv.value);
          setSafeProp(obj, key, block.value);
          cursor++;
          advancePastRawIndex(block.nextRawIndex);
        } else if (inlineKv.value === '') {
          cursor++;
          if (cursor < lines.length && lines[cursor]!.indent > itemIndent) {
            setSafeProp(obj, key, parseNode(lines[cursor]!.indent));
          } else {
            setSafeProp(obj, key, null);
          }
        } else {
          cursor++;
          setSafeProp(obj, key, parseScalar(inlineKv.value, line.lineNumber));
        }

        if (cursor < lines.length && lines[cursor]!.indent >= itemIndent) {
          const extra = parseMapping(lines[cursor]!.indent);
          for (const [k, v] of Object.entries(extra)) {
            if (Object.prototype.hasOwnProperty.call(obj, k)) {
              throw new YamlParseError(`Duplicate key "${k}".`, lines[cursor - 1]!.lineNumber);
            }
            setSafeProp(obj, k, v);
          }
        }

        arr.push(obj);
        continue;
      }

      cursor++;
      arr.push(parseScalar(restTrimmed, line.lineNumber));
    }

    return arr;
  }

  function parseMapping(mapIndent: number): Record<string, unknown> {
    const obj: Record<string, unknown> = {};

    while (cursor < lines.length) {
      const line = lines[cursor]!;
      if (line.indent < mapIndent) break;
      if (line.indent > mapIndent) {
        throw new YamlParseError(`Unexpected indentation (${line.indent} spaces, expected ${mapIndent}).`, line.lineNumber);
      }
      if (line.content === '-' || line.content.startsWith('- ')) {
        break;
      }

      const kv = splitKeyValue(line.content);
      if (!kv) {
        throw new YamlParseError(`Expected "key: value" mapping entry, found "${line.content}".`, line.lineNumber);
      }

      const key = unquoteKey(kv.key, line.lineNumber);
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        throw new YamlParseError(`Duplicate key "${key}".`, line.lineNumber);
      }

      if (isBlockScalarHeader(kv.value)) {
        const block = parseBlockScalar(rawLines, line.lineNumber, mapIndent, kv.value);
        setSafeProp(obj, key, block.value);
        cursor++;
        advancePastRawIndex(block.nextRawIndex);
      } else if (kv.value === '') {
        cursor++;
        if (cursor < lines.length && lines[cursor]!.indent > mapIndent) {
          setSafeProp(obj, key, parseNode(lines[cursor]!.indent));
        } else if (cursor < lines.length && lines[cursor]!.indent === mapIndent && (lines[cursor]!.content === '-' || lines[cursor]!.content.startsWith('- '))) {
          setSafeProp(obj, key, parseSequence(mapIndent));
        } else {
          setSafeProp(obj, key, null);
        }
      } else {
        cursor++;
        setSafeProp(obj, key, parseScalar(kv.value, line.lineNumber));
      }
    }

    return obj;
  }

  const parsed = parseNode(lines[0]!.indent);
  if (cursor < lines.length) {
    throw new YamlParseError(`Unexpected content "${lines[cursor]!.content}".`, lines[cursor]!.lineNumber);
  }
  return parsed;
}

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortDeep);
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      setSafeProp(out, key, sortDeep((value as Record<string, unknown>)[key]));
    }
    return out;
  }
  return value;
}

function countKeys(value: unknown): number {
  if (Array.isArray(value)) {
    return value.reduce((sum, item) => sum + countKeys(item), 0);
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.length + entries.reduce((sum, [, v]) => sum + countKeys(v), 0);
  }
  return 0;
}

function computeStats(output: string, parsed: unknown): YamlConvertStats {
  return {
    keys: countKeys(parsed),
    lines: output ? output.split('\n').length : 0,
    bytes: new TextEncoder().encode(output).byteLength,
  };
}

export function yamlToJson(input: string, options: YamlConvertOptions = {}): YamlConvertResult {
  const indent = options.indent ?? 2;
  const sortKeys = options.sortKeys ?? false;

  if (!input.trim()) {
    return { valid: false, output: '', error: 'Paste YAML input to convert.' };
  }

  try {
    const parsed = parseYamlDocument(input);
    const normalized = sortKeys ? sortDeep(parsed) : parsed;
    const output = JSON.stringify(normalized, null, indent);
    return {
      valid: true,
      output,
      stats: computeStats(output, normalized),
    };
  } catch (err) {
    if (err instanceof YamlParseError) {
      return { valid: false, output: '', error: err.message, line: err.line };
    }
    return {
      valid: false,
      output: '',
      error: err instanceof Error ? err.message : 'Unable to parse YAML.',
    };
  }
}

const YAML_RESERVED_WORDS = new Set([
  'true', 'false', 'yes', 'no', 'on', 'off', 'null', 'y', 'n', '~',
]);

function needsYamlQuotes(str: string): boolean {
  if (str === '') return true;
  if (YAML_RESERVED_WORDS.has(str.toLowerCase())) return true;
  if (/^\s|\s$/.test(str)) return true;
  if (/^[-+]?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?$/.test(str)) return true;
  if (/^[-+]?0x[0-9a-fA-F]+$/.test(str) || /^0o[0-7]+$/.test(str)) return true;
  if (/^[!&*?[\]{}|>@`%#,]|:\s|:$|\s#/.test(str)) return true;
  if (/^[-?:]\s|^[-?:]$/.test(str)) return true;
  if (/["'\\]/.test(str)) return true;
  return false;
}

function formatYamlKey(key: string): string {
  if (/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(key) && !YAML_RESERVED_WORDS.has(key.toLowerCase())) {
    return key;
  }
  return JSON.stringify(key);
}

function serializeYaml(value: unknown, level: number, indentSize: number): string {
  const pad = ' '.repeat(level * indentSize);
  const step = ' '.repeat(indentSize);

  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'null';

  if (typeof value === 'string') {
    if (value.includes('\n')) {
      const chomp = value.endsWith('\n') ? '|' : '|-';
      const trimmed = value.endsWith('\n') ? value.slice(0, -1) : value;
      const indentedLines = trimmed.split('\n').map((line) => (line === '' ? '' : `${pad}${step}${line}`));
      return `${chomp}\n${indentedLines.join('\n')}`;
    }
    return needsYamlQuotes(value) ? JSON.stringify(value) : value;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        if (item !== null && typeof item === 'object') {
          if (Array.isArray(item) && item.length === 0) return `${pad}- []`;
          if (!Array.isArray(item) && Object.keys(item).length === 0) return `${pad}- {}`;
          const nested = serializeYaml(item, level + 1, indentSize);
          const nestedTrimmed = nested.slice((level + 1) * indentSize);
          return `${pad}- ${nestedTrimmed}`;
        }
        return `${pad}- ${serializeYaml(item, level + 1, indentSize)}`;
      })
      .join('\n');
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    return entries
      .map(([k, v]) => {
        const keyStr = formatYamlKey(k);
        if (v !== null && typeof v === 'object') {
          if (Array.isArray(v) && v.length === 0) return `${pad}${keyStr}: []`;
          if (!Array.isArray(v) && Object.keys(v).length === 0) return `${pad}${keyStr}: {}`;
          return `${pad}${keyStr}:\n${serializeYaml(v, level + 1, indentSize)}`;
        }
        if (typeof v === 'string' && v.includes('\n')) {
          return `${pad}${keyStr}: ${serializeYaml(v, level, indentSize)}`;
        }
        return `${pad}${keyStr}: ${serializeYaml(v, level + 1, indentSize)}`;
      })
      .join('\n');
  }

  return String(value);
}

export function jsonToYaml(input: string, options: JsonToYamlOptions = {}): YamlConvertResult {
  const indent = options.indent ?? 2;
  const sortKeys = options.sortKeys ?? false;

  if (!input.trim()) {
    return { valid: false, output: '', error: 'Paste JSON input to convert.' };
  }

  try {
    const parsed = JSON.parse(input) as unknown;
    const normalized = sortKeys ? sortDeep(parsed) : parsed;
    const output = serializeYaml(normalized, 0, indent);
    return {
      valid: true,
      output,
      stats: computeStats(output, normalized),
    };
  } catch (err) {
    return {
      valid: false,
      output: '',
      error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON input.',
    };
  }
}
