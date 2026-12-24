export interface DiffLine {
  kind: 'same' | 'added' | 'removed';
  text: string;
  leftLine: number | null;
  rightLine: number | null;
}

export interface DiffSummary {
  added: number;
  removed: number;
  unchanged: number;
  lines: DiffLine[];
}

export interface DiffOptions {
  ignoreWhitespace?: boolean;
  ignoreCase?: boolean;
}

function normalizeLine(line: string, options: DiffOptions): string {
  let out = line;
  if (options.ignoreWhitespace) {
    out = out.trim().replace(/\s+/g, ' ');
  }
  if (options.ignoreCase) {
    out = out.toLowerCase();
  }
  return out;
}

export function computeLineDiff(
  leftText: string,
  rightText: string,
  options: DiffOptions = {},
): DiffSummary {
  const leftRaw = leftText === '' ? [] : leftText.replace(/\r\n/g, '\n').split('\n');
  const rightRaw = rightText === '' ? [] : rightText.replace(/\r\n/g, '\n').split('\n');
  const leftNorm = leftRaw.map((l) => normalizeLine(l, options));
  const rightNorm = rightRaw.map((l) => normalizeLine(l, options));

  const m = leftNorm.length;
  const n = rightNorm.length;

  // Guard LCS table size on huge inputs by falling back to simple prefix/suffix match
  if (m * n > 250_000) {
    let prefix = 0;
    while (prefix < m && prefix < n && leftNorm[prefix] === rightNorm[prefix]) prefix++;
    let suffix = 0;
    while (
      suffix < m - prefix &&
      suffix < n - prefix &&
      leftNorm[m - 1 - suffix] === rightNorm[n - 1 - suffix]
    ) {
      suffix++;
    }
    const lines: DiffLine[] = [];
    for (let i = 0; i < prefix; i++) {
      lines.push({ kind: 'same', text: leftRaw[i]!, leftLine: i + 1, rightLine: i + 1 });
    }
    for (let i = prefix; i < m - suffix; i++) {
      lines.push({ kind: 'removed', text: leftRaw[i]!, leftLine: i + 1, rightLine: null });
    }
    for (let j = prefix; j < n - suffix; j++) {
      lines.push({ kind: 'added', text: rightRaw[j]!, leftLine: null, rightLine: j + 1 });
    }
    for (let s = suffix; s > 0; s--) {
      lines.push({
        kind: 'same',
        text: leftRaw[m - s]!,
        leftLine: m - s + 1,
        rightLine: n - s + 1,
      });
    }
    const added = lines.filter((l) => l.kind === 'added').length;
    const removed = lines.filter((l) => l.kind === 'removed').length;
    const unchanged = lines.length - added - removed;
    return { added, removed, unchanged, lines };
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (leftNorm[i] === rightNorm[j]) {
        dp[i]![j] = dp[i + 1]![j + 1]! + 1;
      } else {
        dp[i]![j] = Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  while (i < m && j < n) {
    if (leftNorm[i] === rightNorm[j]) {
      lines.push({ kind: 'same', text: leftRaw[i]!, leftLine: i + 1, rightLine: j + 1 });
      unchanged++;
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      lines.push({ kind: 'removed', text: leftRaw[i]!, leftLine: i + 1, rightLine: null });
      removed++;
      i++;
    } else {
      lines.push({ kind: 'added', text: rightRaw[j]!, leftLine: null, rightLine: j + 1 });
      added++;
      j++;
    }
  }

  while (i < m) {
    lines.push({ kind: 'removed', text: leftRaw[i]!, leftLine: i + 1, rightLine: null });
    removed++;
    i++;
  }
  while (j < n) {
    lines.push({ kind: 'added', text: rightRaw[j]!, leftLine: null, rightLine: j + 1 });
    added++;
    j++;
  }

  return { added, removed, unchanged, lines };
}
