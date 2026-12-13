export type CronDialect = 'auto' | 'posix-5' | 'quartz-6-sec' | 'eventbridge-6-year';

export interface CronScheduleResult {
  valid: boolean;
  dialectUsed: 'posix-5' | 'quartz-6-sec' | 'eventbridge-6-year';
  summary: string;
  fields: Array<{ label: string; raw: string; explanation: string }>;
  nextRuns: Array<{ utcIso: string; utcReadable: string; localReadable: string }>;
  error: string | null;
}

const MONTH_NAMES: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};

const DOW_NAMES: Record<string, number> = {
  SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6,
};

interface ParsedField {
  values: Set<number>;
  isWildcard: boolean;
}

function replaceNamedTokens(token: string, map: Record<string, number>): string {
  return token.replace(/[A-Za-z]{3}/g, (m) => {
    const upper = m.toUpperCase();
    return map[upper] !== undefined ? String(map[upper]) : m;
  });
}

function parseField(
  raw: string,
  min: number,
  max: number,
  options: { nameMap?: Record<string, number>; allowQuestion?: boolean; normalizeSevenToZero?: boolean } = {},
): ParsedField {
  let expr = raw.trim();
  if (!expr) throw new Error('Empty cron field.');

  if (options.allowQuestion && expr === '?') {
    const values = new Set<number>();
    for (let i = min; i <= max; i++) values.add(i);
    return { values, isWildcard: true };
  }

  if (options.nameMap) {
    expr = replaceNamedTokens(expr, options.nameMap);
  }

  const values = new Set<number>();
  const isWildcard = expr === '*';
  const parts = expr.split(',');

  for (const part of parts) {
    if (!part) throw new Error(`Invalid comma list in "${raw}".`);
    const stepParts = part.split('/');
    if (stepParts.length > 2) throw new Error(`Invalid step syntax in "${part}".`);

    const rangeExpr = stepParts[0]!;
    const step = stepParts[1] !== undefined ? Number(stepParts[1]) : 1;
    if (!Number.isInteger(step) || step <= 0) {
      throw new Error(`Step must be a positive integer in "${part}".`);
    }

    let start: number;
    let end: number;

    if (rangeExpr === '*') {
      start = min;
      end = max;
    } else if (rangeExpr.includes('-')) {
      const [aStr, bStr] = rangeExpr.split('-');
      if (aStr === undefined || bStr === undefined || !/^\d+$/.test(aStr) || !/^\d+$/.test(bStr)) {
        throw new Error(`Invalid range "${rangeExpr}".`);
      }
      start = Number(aStr);
      end = Number(bStr);
      if (options.normalizeSevenToZero && end === 7 && start < 7) {
        // Handle MON-SUN (1-7) by expanding up to 7 and folding 7 -> 0
        for (let v = start; v <= 7; v += step) {
          values.add(v === 7 ? 0 : v);
        }
        continue;
      }
      if (start > end) {
        throw new Error(`Range start (${start}) cannot exceed end (${end}) in "${part}".`);
      }
    } else {
      if (!/^\d+$/.test(rangeExpr)) {
        throw new Error(`Invalid token "${rangeExpr}" in field "${raw}".`);
      }
      start = Number(rangeExpr);
      end = stepParts[1] !== undefined ? max : start;
    }

    if (options.normalizeSevenToZero) {
      if (start === 7) start = 0;
      if (end === 7) end = 0;
    }

    if (start < min || end > max) {
      throw new Error(`Value out of bounds [${min}-${max}] in "${part}".`);
    }

    for (let v = start; v <= end; v += step) {
      values.add(options.normalizeSevenToZero && v === 7 ? 0 : v);
    }
  }

  return { values, isWildcard };
}

function describeField(raw: string, unit: string, names?: string[]): string {
  if (raw === '*' || raw === '?') return `every ${unit}`;
  if (raw.startsWith('*/')) return `every ${raw.slice(2)} ${unit}s`;
  if (names && /^\d$/.test(raw)) {
    const idx = Number(raw);
    if (names[idx]) return names[idx]!;
  }
  return `${unit} ${raw}`;
}

const DOW_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_LABELS = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function detectSixFieldDialect(tokens: string[]): 'quartz-6-sec' | 'eventbridge-6-year' {
  const last = tokens[5]!;
  // If 6th field looks like a 4-digit year or year range (e.g. 2026, 2025-2030, 2026/2), treat as AWS EventBridge
  if (/\b(19|20)\d{2}\b/.test(last)) {
    return 'eventbridge-6-year';
  }
  // If 5th field is '?' or weekday names while 6th is '*' (e.g. "0 12 * * ? *"), treat as EventBridge
  if ((tokens[4] === '?' || /[A-Za-z]{3}/.test(tokens[4]!)) && (last === '*' || /^\d{4}/.test(last))) {
    return 'eventbridge-6-year';
  }
  return 'quartz-6-sec';
}

export function evaluateCronExpression(
  rawExpression: string,
  dialect: CronDialect = 'auto',
  fromDate: Date = new Date(),
): CronScheduleResult {
  const trimmed = rawExpression.trim();
  const baseFail = (error: string, d: CronScheduleResult['dialectUsed'] = 'posix-5'): CronScheduleResult => ({
    valid: false,
    dialectUsed: d,
    summary: '',
    fields: [],
    nextRuns: [],
    error,
  });

  if (!trimmed) {
    return baseFail('Enter a 5-field POSIX or 6-field Quartz/EventBridge cron expression.');
  }

  const tokens = trimmed.split(/\s+/);
  if (tokens.length !== 5 && tokens.length !== 6) {
    return baseFail(`Expected 5 or 6 whitespace-separated fields, got ${tokens.length}.`);
  }

  let resolvedDialect: CronScheduleResult['dialectUsed'];
  if (tokens.length === 5) {
    if (dialect !== 'auto' && dialect !== 'posix-5') {
      return baseFail(`Selected dialect "${dialect}" requires 6 fields, but received 5 fields.`, dialect);
    }
    resolvedDialect = 'posix-5';
  } else {
    if (dialect === 'posix-5') {
      return baseFail('5-field POSIX dialect selected, but expression has 6 fields.', 'posix-5');
    }
    resolvedDialect = dialect === 'auto' ? detectSixFieldDialect(tokens) : dialect;
  }

  try {
    let secRaw = '0';
    let minRaw: string;
    let hourRaw: string;
    let domRaw: string;
    let monRaw: string;
    let dowRaw: string;
    let yearRaw = '*';

    if (resolvedDialect === 'posix-5') {
      [minRaw, hourRaw, domRaw, monRaw, dowRaw] = tokens as [string, string, string, string, string];
    } else if (resolvedDialect === 'quartz-6-sec') {
      [secRaw, minRaw, hourRaw, domRaw, monRaw, dowRaw] = tokens as [string, string, string, string, string, string];
    } else {
      [minRaw, hourRaw, domRaw, monRaw, dowRaw, yearRaw] = tokens as [string, string, string, string, string, string];
    }

    const secField = parseField(secRaw, 0, 59);
    const minField = parseField(minRaw, 0, 59);
    const hourField = parseField(hourRaw, 0, 23);
    const domField = parseField(domRaw, 1, 31, { allowQuestion: resolvedDialect !== 'posix-5' });
    const monField = parseField(monRaw, 1, 12, { nameMap: MONTH_NAMES });
    const dowField = parseField(dowRaw, 0, 6, {
      nameMap: DOW_NAMES,
      allowQuestion: resolvedDialect !== 'posix-5',
      normalizeSevenToZero: true,
    });
    const yearField = parseField(yearRaw, 1970, 2199);

    const fields: CronScheduleResult['fields'] = [];
    if (resolvedDialect === 'quartz-6-sec') {
      fields.push({ label: 'Second', raw: secRaw, explanation: describeField(secRaw, 'second') });
    }
    fields.push(
      { label: 'Minute', raw: minRaw, explanation: describeField(minRaw, 'minute') },
      { label: 'Hour', raw: hourRaw, explanation: describeField(hourRaw, 'hour') },
      { label: 'Day of Month', raw: domRaw, explanation: describeField(domRaw, 'day of month') },
      { label: 'Month', raw: monRaw, explanation: describeField(monRaw, 'month', MONTH_LABELS) },
      { label: 'Day of Week', raw: dowRaw, explanation: describeField(dowRaw, 'weekday', DOW_LABELS) },
    );
    if (resolvedDialect === 'eventbridge-6-year') {
      fields.push({ label: 'Year', raw: yearRaw, explanation: describeField(yearRaw, 'year') });
    }

    // Build human-readable summary
    const timeSummary =
      resolvedDialect === 'quartz-6-sec'
        ? `${describeField(secRaw, 'second')}, ${describeField(minRaw, 'minute')}, ${describeField(hourRaw, 'hour')}`
        : /^\d+$/.test(minRaw) && /^\d+$/.test(hourRaw)
          ? `At ${hourRaw.padStart(2, '0')}:${minRaw.padStart(2, '0')} UTC`
          : `${describeField(minRaw, 'minute')}, ${describeField(hourRaw, 'hour')}`;

    const dayParts: string[] = [];
    if (!domField.isWildcard) dayParts.push(`on ${describeField(domRaw, 'day of month')}`);
    if (!monField.isWildcard) dayParts.push(`in ${describeField(monRaw, 'month', MONTH_LABELS)}`);
    if (!dowField.isWildcard) dayParts.push(`on ${describeField(dowRaw, 'weekday', DOW_LABELS)}`);
    if (resolvedDialect === 'eventbridge-6-year' && !yearField.isWildcard) {
      dayParts.push(`during ${describeField(yearRaw, 'year')}`);
    }

    const summary =
      dayParts.length > 0 ? `${timeSummary}, ${dayParts.join(', ')}` : `${timeSummary}, every day`;

    // Compute next 10 matching UTC timestamps efficiently
    const nextRuns: CronScheduleResult['nextRuns'] = [];
    const cursor = new Date(fromDate.getTime());
    cursor.setUTCMilliseconds(0);
    if (resolvedDialect === 'quartz-6-sec') {
      cursor.setUTCSeconds(cursor.getUTCSeconds() + 1);
    } else {
      cursor.setUTCSeconds(0);
      cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
    }

    const maxIterations = 250_000;
    const bothDomAndDowRestricted = !domField.isWildcard && !dowField.isWildcard;
    const sortedSecs = Array.from(secField.values).sort((a, b) => a - b);
    const sortedMins = Array.from(minField.values).sort((a, b) => a - b);
    const sortedHours = Array.from(hourField.values).sort((a, b) => a - b);

    for (let iter = 0; iter < maxIterations && nextRuns.length < 10; iter++) {
      const year = cursor.getUTCFullYear();
      if (year > 2199) break;
      if (!yearField.values.has(year)) {
        cursor.setUTCFullYear(year + 1, 0, 1);
        cursor.setUTCHours(0, 0, 0, 0);
        continue;
      }

      const month = cursor.getUTCMonth() + 1;
      if (!monField.values.has(month)) {
        cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
        cursor.setUTCHours(0, 0, 0, 0);
        continue;
      }

      const dom = cursor.getUTCDate();
      const dow = cursor.getUTCDay();
      const domMatches = domField.values.has(dom);
      const dowMatches = dowField.values.has(dow);
      const dayOk = bothDomAndDowRestricted ? domMatches || dowMatches : domMatches && dowMatches;

      if (!dayOk) {
        cursor.setUTCDate(dom + 1);
        cursor.setUTCHours(0, 0, 0, 0);
        continue;
      }

      const hour = cursor.getUTCHours();
      if (!hourField.values.has(hour)) {
        const nextHour = sortedHours.find((h) => h > hour);
        if (nextHour !== undefined) {
          cursor.setUTCHours(nextHour, sortedMins[0] ?? 0, sortedSecs[0] ?? 0, 0);
        } else {
          cursor.setUTCDate(dom + 1);
          cursor.setUTCHours(0, 0, 0, 0);
        }
        continue;
      }

      const minute = cursor.getUTCMinutes();
      if (!minField.values.has(minute)) {
        const nextMin = sortedMins.find((m) => m > minute);
        if (nextMin !== undefined) {
          cursor.setUTCMinutes(nextMin, sortedSecs[0] ?? 0, 0);
        } else {
          cursor.setUTCHours(hour + 1, 0, 0, 0);
        }
        continue;
      }

      const second = cursor.getUTCSeconds();
      if (!secField.values.has(second)) {
        const nextSec = sortedSecs.find((s) => s > second);
        if (nextSec !== undefined) {
          cursor.setUTCSeconds(nextSec, 0);
        } else {
          cursor.setUTCMinutes(minute + 1, 0, 0);
        }
        continue;
      }

      nextRuns.push({
        utcIso: cursor.toISOString(),
        utcReadable: cursor.toUTCString(),
        localReadable: cursor.toLocaleString(),
      });

      if (resolvedDialect === 'quartz-6-sec') {
        cursor.setUTCSeconds(cursor.getUTCSeconds() + 1);
      } else {
        cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
      }
    }

    return {
      valid: true,
      dialectUsed: resolvedDialect,
      summary,
      fields,
      nextRuns,
      error: nextRuns.length === 0 ? 'No matching execution timestamps found within search horizon.' : null,
    };
  } catch (err) {
    return baseFail(err instanceof Error ? err.message : 'Invalid cron expression.', resolvedDialect);
  }
}
