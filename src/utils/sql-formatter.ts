export type SqlDialect = 'postgresql' | 'mysql' | 'sqlite' | 'standard';
export type SqlKeywordCase = 'upper' | 'lower' | 'preserve';
export type SqlCommaPosition = 'trailing' | 'leading';

export interface SqlFormatOptions {
  dialect?: SqlDialect;
  indent?: string;
  keywordCase?: SqlKeywordCase;
  commaPosition?: SqlCommaPosition;
  linesBetweenQueries?: number;
}

export interface SqlFormatStats {
  statements: number;
  keywords: number;
  lines: number;
  chars: number;
}

export interface SqlFormatResult {
  output: string;
  stats: SqlFormatStats;
}

type TokenType =
  | 'word'
  | 'string'
  | 'identifier'
  | 'comment'
  | 'number'
  | 'operator'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'semicolon'
  | 'dot'
  | 'placeholder';

interface SqlToken {
  type: TokenType;
  value: string;
  upper: string;
  hasNewlineBefore: boolean;
}

const SQL_KEYWORDS = new Set([
  'SELECT', 'DISTINCT', 'ALL', 'FROM', 'WHERE', 'AS', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL',
  'LIKE', 'ILIKE', 'SIMILAR', 'TO', 'BETWEEN', 'EXISTS', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'OUTER', 'CROSS', 'NATURAL', 'ON', 'USING',
  'GROUP', 'BY', 'HAVING', 'ORDER', 'ASC', 'DESC', 'NULLS', 'FIRST', 'LAST', 'LIMIT', 'OFFSET',
  'FETCH', 'NEXT', 'ROWS', 'ONLY', 'UNION', 'INTERSECT', 'EXCEPT', 'WITH', 'RECURSIVE',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'RETURNING', 'CONFLICT', 'DO', 'NOTHING',
  'CREATE', 'TABLE', 'VIEW', 'INDEX', 'UNIQUE', 'IF', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES',
  'DEFAULT', 'CHECK', 'CONSTRAINT', 'ALTER', 'ADD', 'DROP', 'COLUMN', 'TRUNCATE', 'EXPLAIN',
  'ANALYZE', 'BEGIN', 'COMMIT', 'ROLLBACK', 'TRANSACTION', 'CAST', 'COALESCE', 'TRUE', 'FALSE',
  'OVER', 'PARTITION', 'WINDOW', 'FILTER', 'LATERAL', 'QUALIFY',
]);

const MAJOR_CLAUSES = [
  ['SELECT', 'DISTINCT'],
  ['LEFT', 'OUTER', 'JOIN'],
  ['RIGHT', 'OUTER', 'JOIN'],
  ['FULL', 'OUTER', 'JOIN'],
  ['INSERT', 'INTO'],
  ['DELETE', 'FROM'],
  ['GROUP', 'BY'],
  ['ORDER', 'BY'],
  ['UNION', 'ALL'],
  ['ON', 'CONFLICT'],
  ['DO', 'UPDATE', 'SET'],
  ['DO', 'NOTHING'],
  ['INNER', 'JOIN'],
  ['LEFT', 'JOIN'],
  ['RIGHT', 'JOIN'],
  ['FULL', 'JOIN'],
  ['CROSS', 'JOIN'],
  ['NATURAL', 'JOIN'],
  ['WITH', 'RECURSIVE'],
  ['SELECT'],
  ['FROM'],
  ['JOIN'],
  ['WHERE'],
  ['HAVING'],
  ['LIMIT'],
  ['OFFSET'],
  ['VALUES'],
  ['SET'],
  ['UPDATE'],
  ['UNION'],
  ['INTERSECT'],
  ['EXCEPT'],
  ['WITH'],
  ['RETURNING'],
];

const INDENT_LIST_CLAUSES = new Set(['SELECT', 'SELECT DISTINCT', 'GROUP BY', 'ORDER BY', 'SET']);
const CONDITION_CLAUSES = new Set(['WHERE', 'HAVING', 'ON']);

function tokenizeSql(input: string, dialect: SqlDialect): SqlToken[] {
  const tokens: SqlToken[] = [];
  let i = 0;
  let newlinePending = false;

  while (i < input.length) {
    const ch = input[i]!;

    if (/\s/.test(ch)) {
      if (ch === '\n' || ch === '\r') newlinePending = true;
      i++;
      continue;
    }

    const push = (type: TokenType, value: string) => {
      tokens.push({
        type,
        value,
        upper: value.toUpperCase(),
        hasNewlineBefore: newlinePending,
      });
      newlinePending = false;
    };

    // Line comments: -- and MySQL #
    if ((ch === '-' && input[i + 1] === '-') || (dialect === 'mysql' && ch === '#')) {
      const start = i;
      while (i < input.length && input[i] !== '\n' && input[i] !== '\r') i++;
      push('comment', input.slice(start, i));
      continue;
    }

    // Block comments: /* ... */
    if (ch === '/' && input[i + 1] === '*') {
      const start = i;
      i += 2;
      while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) i++;
      if (i < input.length) i += 2;
      push('comment', input.slice(start, i));
      continue;
    }

    // PostgreSQL dollar-quoted string: $$...$$ or $tag$...$tag$
    if (dialect === 'postgresql' && ch === '$') {
      const tagMatch = input.slice(i).match(/^\$([a-zA-Z_][a-zA-Z0-9_]*)?\$/);
      if (tagMatch) {
        const tag = tagMatch[0];
        const end = input.indexOf(tag, i + tag.length);
        if (end !== -1) {
          push('string', input.slice(i, end + tag.length));
          i = end + tag.length;
          continue;
        }
      }
      const paramMatch = input.slice(i).match(/^\$\d+/);
      if (paramMatch) {
        push('placeholder', paramMatch[0]);
        i += paramMatch[0].length;
        continue;
      }
    }

    // Single-quoted string
    if (ch === "'") {
      const start = i;
      i++;
      while (i < input.length) {
        if (input[i] === '\\' && dialect === 'mysql') {
          i += 2;
          continue;
        }
        if (input[i] === "'") {
          if (input[i + 1] === "'") {
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      push('string', input.slice(start, i));
      continue;
    }

    // Double-quoted identifier
    if (ch === '"') {
      const start = i;
      i++;
      while (i < input.length) {
        if (input[i] === '"') {
          if (input[i + 1] === '"') {
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      push('identifier', input.slice(start, i));
      continue;
    }

    // Backtick identifier
    if (ch === '`') {
      const start = i;
      i++;
      while (i < input.length && input[i] !== '`') i++;
      if (i < input.length) i++;
      push('identifier', input.slice(start, i));
      continue;
    }

    // Bracket identifier
    if (ch === '[') {
      const start = i;
      while (i < input.length && input[i] !== ']') i++;
      if (i < input.length) i++;
      push('identifier', input.slice(start, i));
      continue;
    }

    if (ch === '(') {
      push('lparen', '(');
      i++;
      continue;
    }
    if (ch === ')') {
      push('rparen', ')');
      i++;
      continue;
    }
    if (ch === ',') {
      push('comma', ',');
      i++;
      continue;
    }
    if (ch === ';') {
      push('semicolon', ';');
      i++;
      continue;
    }
    if (ch === '.') {
      push('dot', '.');
      i++;
      continue;
    }

    // Named placeholder (:name) vs Postgres cast (::)
    if (ch === ':' && input[i + 1] === ':') {
      push('operator', '::');
      i += 2;
      continue;
    }
    if (ch === ':' && /[a-zA-Z_]/.test(input[i + 1] ?? '')) {
      const match = input.slice(i).match(/^:[a-zA-Z_][a-zA-Z0-9_]*/);
      if (match) {
        push('placeholder', match[0]);
        i += match[0].length;
        continue;
      }
    }
    if (ch === '?') {
      push('placeholder', '?');
      i++;
      continue;
    }

    // Numbers
    if (/\d/.test(ch)) {
      const match = input.slice(i).match(/^\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/);
      if (match) {
        push('number', match[0]);
        i += match[0].length;
        continue;
      }
    }

    // Multi-char operators
    const threeChar = input.slice(i, i + 3);
    if (['->>', '#>>'].includes(threeChar)) {
      push('operator', threeChar);
      i += 3;
      continue;
    }
    const twoChar = input.slice(i, i + 2);
    if (['<>', '!=', '<=', '>=', '||', '->', '#>', '@>', '<@', '~~', '!~'].includes(twoChar)) {
      push('operator', twoChar);
      i += 2;
      continue;
    }

    // Words / identifiers
    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < input.length && /[a-zA-Z0-9_$]/.test(input[i]!)) i++;
      push('word', input.slice(start, i));
      continue;
    }

    // Single-char operator
    push('operator', ch);
    i++;
  }

  return tokens;
}

function applyKeywordCase(token: SqlToken, keywordCase: SqlKeywordCase): string {
  if (token.type !== 'word' || !SQL_KEYWORDS.has(token.upper)) return token.value;
  if (keywordCase === 'upper') return token.upper;
  if (keywordCase === 'lower') return token.value.toLowerCase();
  return token.value;
}

function matchClause(tokens: SqlToken[], idx: number): { length: number; upper: string } | null {
  for (const words of MAJOR_CLAUSES) {
    if (idx + words.length > tokens.length) continue;
    let ok = true;
    for (let j = 0; j < words.length; j++) {
      const t = tokens[idx + j]!;
      if (t.type !== 'word' || t.upper !== words[j]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      return { length: words.length, upper: words.join(' ') };
    }
  }
  return null;
}

function isSubqueryStart(tokens: SqlToken[], lparenIdx: number): boolean {
  const next = tokens[lparenIdx + 1];
  return Boolean(next && next.type === 'word' && (next.upper === 'SELECT' || next.upper === 'WITH'));
}

function needsSpaceBetween(prev: SqlToken | null, curr: SqlToken): boolean {
  if (!prev) return false;
  if (curr.type === 'comma' || curr.type === 'semicolon' || curr.type === 'rparen' || curr.type === 'dot') {
    return false;
  }
  if (prev.type === 'lparen' || prev.type === 'dot') {
    return false;
  }
  if (curr.value === '::' || prev.value === '::') {
    return false;
  }
  if (curr.type === 'lparen' && prev.type === 'word' && !SQL_KEYWORDS.has(prev.upper)) {
    return false;
  }
  return true;
}

function splitStatements(tokens: SqlToken[]): SqlToken[][] {
  const stmts: SqlToken[][] = [];
  let current: SqlToken[] = [];
  for (const token of tokens) {
    current.push(token);
    if (token.type === 'semicolon') {
      stmts.push(current);
      current = [];
    }
  }
  if (current.length > 0) stmts.push(current);
  return stmts;
}

export function formatSql(input: string, options: SqlFormatOptions = {}): SqlFormatResult {
  const dialect = options.dialect ?? 'postgresql';
  const indentUnit = options.indent ?? '  ';
  const keywordCase = options.keywordCase ?? 'upper';
  const commaPosition = options.commaPosition ?? 'trailing';
  const linesBetweenQueries = Math.max(1, options.linesBetweenQueries ?? 2);

  if (!input.trim()) {
    return {
      output: '',
      stats: { statements: 0, keywords: 0, lines: 0, chars: 0 },
    };
  }

  const tokens = tokenizeSql(input, dialect);
  const keywordCount = tokens.filter((t) => t.type === 'word' && SQL_KEYWORDS.has(t.upper)).length;
  const statements = splitStatements(tokens);

  const formattedStatements = statements.map((stmt) => {
    const out: string[] = [];
    let line = '';
    let level = 0;
    let activeClause = '';
    let parenStack: Array<'subquery' | 'call'> = [];
    let prevToken: SqlToken | null = null;
    let caseDepth = 0;

    const flushLine = () => {
      const trimmed = line.replace(/\s+$/, '');
      if (trimmed.length > 0) out.push(trimmed);
      line = '';
    };

    const startNewLine = (indentLevel: number) => {
      flushLine();
      line = indentUnit.repeat(Math.max(0, indentLevel));
    };

    let i = 0;
    while (i < stmt.length) {
      const tok = stmt[i]!;

      if (tok.type === 'comment') {
        if (tok.value.startsWith('--') || tok.value.startsWith('#')) {
          if (line.trim().length > 0 && tok.hasNewlineBefore) {
            startNewLine(level + (INDENT_LIST_CLAUSES.has(activeClause) || CONDITION_CLAUSES.has(activeClause) ? 1 : 0));
          } else if (line.trim().length > 0) {
            line += ' ';
          }
          line += tok.value;
          startNewLine(level + (INDENT_LIST_CLAUSES.has(activeClause) || CONDITION_CLAUSES.has(activeClause) ? 1 : 0));
        } else {
          if (line.trim().length > 0) line += ' ';
          line += tok.value;
        }
        prevToken = tok;
        i++;
        continue;
      }

      if (tok.type === 'semicolon') {
        line += ';';
        flushLine();
        prevToken = tok;
        i++;
        continue;
      }

      if (tok.type === 'lparen') {
        const isSub = isSubqueryStart(stmt, i);
        if (needsSpaceBetween(prevToken, tok)) line += ' ';
        line += '(';
        parenStack.push(isSub ? 'subquery' : 'call');
        if (isSub) {
          level++;
          startNewLine(level);
        }
        prevToken = tok;
        i++;
        continue;
      }

      if (tok.type === 'rparen') {
        const kind = parenStack.pop() ?? 'call';
        if (kind === 'subquery') {
          level = Math.max(0, level - 1);
          activeClause = '';
          startNewLine(level);
        }
        line += ')';
        prevToken = tok;
        i++;
        continue;
      }

      // Clause match at top of current paren level (not inside simple function calls)
      const inCall = parenStack.length > 0 && parenStack[parenStack.length - 1] === 'call';
      if (!inCall && tok.type === 'word') {
        const clause = matchClause(stmt, i);
        if (clause && !(clause.upper === 'SET' && prevToken?.upper === 'UPDATE')) {
          const text = stmt
            .slice(i, i + clause.length)
            .map((t) => applyKeywordCase(t, keywordCase))
            .join(' ');

          const isSubClause = clause.upper === 'ON' || clause.upper === 'LIMIT' || clause.upper === 'OFFSET';
          if (out.length > 0 || line.trim().length > 0) {
            startNewLine(level);
          } else {
            line = indentUnit.repeat(level);
          }

          line += text;
          activeClause = clause.upper;

          if (INDENT_LIST_CLAUSES.has(clause.upper)) {
            startNewLine(level + 1);
          } else if (isSubClause) {
            line += ' ';
          } else if (clause.upper !== 'VALUES' && clause.upper !== 'WITH') {
            line += '';
          }

          prevToken = stmt[i + clause.length - 1]!;
          i += clause.length;
          continue;
        }
      }

      if (tok.type === 'comma') {
        if (!inCall && INDENT_LIST_CLAUSES.has(activeClause)) {
          if (commaPosition === 'leading') {
            startNewLine(level + 1);
            line += ', ';
          } else {
            line += ',';
            startNewLine(level + 1);
          }
          prevToken = tok;
          i++;
          continue;
        }
        line += ',';
        prevToken = tok;
        i++;
        continue;
      }

      if (!inCall && tok.type === 'word' && CONDITION_CLAUSES.has(activeClause) && (tok.upper === 'AND' || tok.upper === 'OR')) {
        startNewLine(level + 1);
        line += applyKeywordCase(tok, keywordCase);
        prevToken = tok;
        i++;
        continue;
      }

      if (tok.type === 'word' && tok.upper === 'CASE') {
        if (needsSpaceBetween(prevToken, tok)) line += ' ';
        line += applyKeywordCase(tok, keywordCase);
        caseDepth++;
        prevToken = tok;
        i++;
        continue;
      }

      if (tok.type === 'word' && caseDepth > 0 && (tok.upper === 'WHEN' || tok.upper === 'ELSE')) {
        startNewLine(level + 1 + caseDepth);
        line += applyKeywordCase(tok, keywordCase);
        prevToken = tok;
        i++;
        continue;
      }

      if (tok.type === 'word' && caseDepth > 0 && tok.upper === 'END') {
        caseDepth = Math.max(0, caseDepth - 1);
        startNewLine(level + 1 + caseDepth);
        line += applyKeywordCase(tok, keywordCase);
        prevToken = tok;
        i++;
        continue;
      }

      const rendered = applyKeywordCase(tok, keywordCase);
      if (line.endsWith(' ') || line.trim().length === 0) {
        line += rendered;
      } else if (needsSpaceBetween(prevToken, tok)) {
        line += ` ${rendered}`;
      } else {
        line += rendered;
      }

      prevToken = tok;
      i++;
    }

    flushLine();
    return out.join('\n');
  });

  const sep = '\n'.repeat(linesBetweenQueries);
  const output = formattedStatements.filter(Boolean).join(sep);

  return {
    output,
    stats: {
      statements: statements.filter((s) => s.some((t) => t.type !== 'comment')).length,
      keywords: keywordCount,
      lines: output ? output.split('\n').length : 0,
      chars: output.length,
    },
  };
}

export function minifySql(input: string, dialect: SqlDialect = 'postgresql'): SqlFormatResult {
  if (!input.trim()) {
    return {
      output: '',
      stats: { statements: 0, keywords: 0, lines: 0, chars: 0 },
    };
  }

  const tokens = tokenizeSql(input, dialect).filter((t) => t.type !== 'comment');
  const keywordCount = tokens.filter((t) => t.type === 'word' && SQL_KEYWORDS.has(t.upper)).length;
  const statements = splitStatements(tokens);

  let output = '';
  let prev: SqlToken | null = null;
  for (const tok of tokens) {
    if (needsSpaceBetween(prev, tok)) output += ' ';
    output += tok.value;
    prev = tok;
  }

  return {
    output: output.trim(),
    stats: {
      statements: statements.length,
      keywords: keywordCount,
      lines: output.trim() ? 1 : 0,
      chars: output.trim().length,
    },
  };
}
