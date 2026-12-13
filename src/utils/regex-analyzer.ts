export interface RegexMatchItem {
  index: number;
  end: number;
  match: string;
  groups: string[];
  namedGroups: Record<string, string>;
}

export interface RedosFinding {
  severity: 'high' | 'medium';
  rule: string;
  snippet: string;
  explanation: string;
}

export interface RedosAnalysis {
  risk: 'low' | 'medium' | 'high';
  findings: RedosFinding[];
}

export interface RegexExecutionResult {
  valid: boolean;
  error: string | null;
  matches: RegexMatchItem[];
  redos: RedosAnalysis;
}

const ALLOWED_FLAGS = new Set(['g', 'i', 'm', 's', 'u']);

export function normalizeRegexFlags(flags: string): string {
  const unique = new Set<string>();
  for (const ch of flags) {
    if (ALLOWED_FLAGS.has(ch)) unique.add(ch);
  }
  return Array.from(unique).join('');
}

interface GroupSpan {
  start: number;
  end: number;
  body: string;
  outerQuantified: boolean;
}

function readQuantifierLength(pattern: string, pos: number): number {
  if (pos >= pattern.length) return 0;
  const ch = pattern[pos]!;
  if (ch === '+' || ch === '*' || ch === '?') {
    const next = pattern[pos + 1];
    return next === '?' || next === '+' ? 2 : 1;
  }
  if (ch === '{') {
    const rest = pattern.slice(pos);
    const braceMatch = /^\{\d+(?:,\d*)?\}[?+]?/.exec(rest);
    if (braceMatch) return braceMatch[0].length;
  }
  return 0;
}

function isUnboundedQuantifier(quant: string): boolean {
  if (!quant) return false;
  if (quant.startsWith('+') || quant.startsWith('*')) return true;
  // {n,} or {n,m} with large upper bound
  if (quant.startsWith('{')) {
    if (quant.includes(',}')) return true;
    const m = /^\{(\d+),(\d+)\}/.exec(quant);
    if (m && Number(m[2]) - Number(m[1]) >= 4) return true;
  }
  return false;
}

function extractParenthesizedGroups(pattern: string): GroupSpan[] {
  const groups: GroupSpan[] = [];
  const stack: number[] = [];
  let inCharClass = false;

  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i]!;
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '[' && !inCharClass) {
      inCharClass = true;
      continue;
    }
    if (ch === ']' && inCharClass) {
      inCharClass = false;
      continue;
    }
    if (inCharClass) continue;

    if (ch === '(') {
      stack.push(i);
    } else if (ch === ')' && stack.length > 0) {
      const start = stack.pop()!;
      const qLen = readQuantifierLength(pattern, i + 1);
      const quant = pattern.slice(i + 1, i + 1 + qLen);
      groups.push({
        start,
        end: i + 1 + qLen,
        body: pattern.slice(start + 1, i),
        outerQuantified: isUnboundedQuantifier(quant),
      });
    }
  }
  return groups;
}

function hasUnescapedInnerUnboundedQuantifier(body: string): boolean {
  let inCharClass = false;
  // Skip group prefix like ?: or ?= or ?<name>
  let idx = 0;
  if (body.startsWith('?:') || body.startsWith('?=') || body.startsWith('?!')) {
    idx = 2;
  } else if (body.startsWith('?<=') || body.startsWith('?<!')) {
    idx = 3;
  } else if (body.startsWith('?<')) {
    const endName = body.indexOf('>');
    if (endName > 0) idx = endName + 1;
  }

  for (let i = idx; i < body.length; i++) {
    const ch = body[i]!;
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '[' && !inCharClass) {
      inCharClass = true;
      continue;
    }
    if (ch === ']' && inCharClass) {
      inCharClass = false;
      continue;
    }
    if (inCharClass) continue;

    const qLen = readQuantifierLength(body, i);
    if (qLen > 0) {
      const quant = body.slice(i, i + qLen);
      if (isUnboundedQuantifier(quant)) return true;
      i += qLen - 1;
    }
  }
  return false;
}

function splitTopLevelAlternations(body: string): string[] {
  const branches: string[] = [];
  let depth = 0;
  let inCharClass = false;
  let start = 0;
  let i = 0;

  if (body.startsWith('?:')) {
    i = 2;
    start = 2;
  }

  for (; i < body.length; i++) {
    const ch = body[i]!;
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '[' && !inCharClass) {
      inCharClass = true;
      continue;
    }
    if (ch === ']' && inCharClass) {
      inCharClass = false;
      continue;
    }
    if (inCharClass) continue;

    if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;
    else if (ch === '|' && depth === 0) {
      branches.push(body.slice(start, i));
      start = i + 1;
    }
  }
  branches.push(body.slice(start));
  return branches;
}

function isSafeDelimitedRepetition(body: string): boolean {
  let clean = body;
  if (clean.startsWith('?:')) {
    clean = clean.slice(2);
  }
  // Safe delimited repetition: mandatory literal delimiter followed by a single
  // character-class quantifier that cannot match the delimiter (e.g. "-[a-z0-9]+", "\.[A-Za-z0-9-]+")
  const match = /^(\\\.|[-./:,_@])(\[[^\]]+\]|\\[dDwWsS])[+*]$/.exec(clean);
  if (!match) return false;
  const delim = match[1]!.replace(/^\\/, '');
  const charClass = match[2]!;
  try {
    return !new RegExp(`^${charClass}$`).test(delim);
  } catch {
    return false;
  }
}

export function analyzeRegexRedos(pattern: string): RedosAnalysis {
  const findings: RedosFinding[] = [];
  const groups = extractParenthesizedGroups(pattern);

  for (const g of groups) {
    if (!g.outerQuantified) continue;
    if (isSafeDelimitedRepetition(g.body)) continue;
    const snippet = pattern.slice(g.start, g.end);

    if (hasUnescapedInnerUnboundedQuantifier(g.body)) {
      findings.push({
        severity: 'high',
        rule: 'nested-quantifier',
        snippet,
        explanation:
          'An unbounded quantifier wraps an inner unbounded quantifier, creating exponential O(2^n) backtracking on non-matching suffixes.',
      });
      continue;
    }

    const branches = splitTopLevelAlternations(g.body);
    if (branches.length > 1) {
      // Check for duplicate or prefix-overlapping literal/wildcard branches
      const normalized = branches.map((b) => b.trim()).filter(Boolean);
      const hasDuplicate = new Set(normalized).size < normalized.length;
      const hasWildcardBranch = normalized.some((b) => b.includes('.*') || b.includes('.+') || b === '.');
      const hasPrefixOverlap = normalized.some((a, idxA) =>
        normalized.some((b, idxB) => idxA !== idxB && (a.startsWith(b) || b.startsWith(a))),
      );

      if (hasDuplicate || hasWildcardBranch || hasPrefixOverlap) {
        findings.push({
          severity: 'high',
          rule: 'overlapping-alternation',
          snippet,
          explanation:
            'A quantified group contains overlapping or ambiguous alternation branches that can cause catastrophic backtracking.',
        });
      }
    }
  }

  // Detect adjacent greedy wildcards like .*.* or \s+\s+
  const adjacentWildcards = /(\.\*|\.\+|\\s\+|\\s\*|\\w\+|\\d\+)\s*\1/;
  const adjMatch = adjacentWildcards.exec(pattern);
  if (adjMatch) {
    findings.push({
      severity: 'medium',
      rule: 'adjacent-unbounded-tokens',
      snippet: adjMatch[0],
      explanation:
        'Adjacent identical unbounded tokens compete for the same characters, causing polynomial O(n^2) backtracking on mismatches.',
    });
  }

  const hasHigh = findings.some((f) => f.severity === 'high');
  const hasMed = findings.some((f) => f.severity === 'medium');

  return {
    risk: hasHigh ? 'high' : hasMed ? 'medium' : 'low',
    findings,
  };
}

export function executeRegexTest(
  pattern: string,
  flags: string,
  inputText: string,
  maxMatches = 500,
): RegexExecutionResult {
  const redos = analyzeRegexRedos(pattern);
  if (!pattern) {
    return { valid: true, error: null, matches: [], redos };
  }

  const normalizedFlags = normalizeRegexFlags(flags);
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, normalizedFlags);
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid regular expression.',
      matches: [],
      redos,
    };
  }

  const matches: RegexMatchItem[] = [];
  if (normalizedFlags.includes('g')) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(inputText)) !== null && matches.length < maxMatches) {
      matches.push({
        index: m.index,
        end: m.index + m[0].length,
        match: m[0],
        groups: m.slice(1).map((g) => g ?? ''),
        namedGroups: m.groups ? { ...m.groups } : {},
      });
      if (m[0].length === 0) {
        regex.lastIndex += 1;
      }
    }
  } else {
    const m = regex.exec(inputText);
    if (m) {
      matches.push({
        index: m.index,
        end: m.index + m[0].length,
        match: m[0],
        groups: m.slice(1).map((g) => g ?? ''),
        namedGroups: m.groups ? { ...m.groups } : {},
      });
    }
  }

  return {
    valid: true,
    error: null,
    matches,
    redos,
  };
}
