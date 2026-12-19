export interface TimestampConversion {
  valid: boolean;
  error?: string;
  unit?: 'seconds' | 'milliseconds' | 'date-string';
  unixSeconds?: number;
  unixMs?: number;
  isoUtc?: string;
  rfc2822?: string;
  localFormatted?: string;
  relative?: string;
}

export function formatRelativeTime(targetMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.round((targetMs - nowMs) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 5) return 'just now';

  const units: Array<{ label: string; seconds: number }> = [
    { label: 'year', seconds: 31536000 },
    { label: 'month', seconds: 2592000 },
    { label: 'day', seconds: 86400 },
    { label: 'hour', seconds: 3600 },
    { label: 'minute', seconds: 60 },
    { label: 'second', seconds: 1 },
  ];

  for (const unit of units) {
    if (absSec >= unit.seconds) {
      const value = Math.floor(absSec / unit.seconds);
      const plural = value === 1 ? unit.label : `${unit.label}s`;
      return diffSec > 0 ? `in ${value} ${plural}` : `${value} ${plural} ago`;
    }
  }
  return 'just now';
}

export function formatInTimezone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'America/Chicago',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

export function convertTimestampInput(
  input: string,
  timeZone = 'UTC',
  nowMs: number = Date.now(),
): TimestampConversion {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter a Unix timestamp or date string.' };
  }

  let date: Date;
  let unit: 'seconds' | 'milliseconds' | 'date-string';

  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric)) {
      return { valid: false, error: 'Timestamp is out of valid range.' };
    }
    // 11+ digits (absolute) or decimal seconds treated appropriately
    if (Math.abs(numeric) >= 1e11) {
      unit = 'milliseconds';
      date = new Date(numeric);
    } else {
      unit = 'seconds';
      date = new Date(numeric * 1000);
    }
  } else {
    unit = 'date-string';
    date = new Date(trimmed);
  }

  if (Number.isNaN(date.getTime())) {
    return { valid: false, error: 'Could not parse input as a Unix timestamp or ISO/date string.' };
  }

  const unixMs = date.getTime();
  return {
    valid: true,
    unit,
    unixSeconds: Math.floor(unixMs / 1000),
    unixMs,
    isoUtc: date.toISOString(),
    rfc2822: date.toUTCString(),
    localFormatted: formatInTimezone(date, timeZone),
    relative: formatRelativeTime(unixMs, nowMs),
  };
}
