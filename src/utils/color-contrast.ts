export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface ParsedColor {
  valid: boolean;
  hex: string;
  rgb: RgbColor;
  hsl: HslColor;
  rgbString: string;
  hslString: string;
}

export interface ContrastResult {
  valid: boolean;
  error?: string;
  ratio: number;
  ratioText: string;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
  aaaLarge: boolean;
  fg?: ParsedColor;
  bg?: ParsedColor;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function parseColor(input: string): ParsedColor | null {
  const trimmed = input.trim();
  let rgb: RgbColor | null = null;

  const hexMatch = trimmed.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (hexMatch) {
    const raw = hexMatch[1]!;
    const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
    rgb = {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
    };
  }

  if (!rgb) {
    const rgbMatch = trimmed.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
    if (rgbMatch) {
      const r = Number(rgbMatch[1]);
      const g = Number(rgbMatch[2]);
      const b = Number(rgbMatch[3]);
      if (r <= 255 && g <= 255 && b <= 255) {
        rgb = { r, g, b };
      }
    }
  }

  if (!rgb) {
    const hslMatch = trimmed.match(/^hsl\(\s*(\d{1,3})\s*,\s*(\d{1,3})%\s*,\s*(\d{1,3})%\s*\)$/i);
    if (hslMatch) {
      const h = (Number(hslMatch[1]) % 360) / 360;
      const s = clamp(Number(hslMatch[2]), 0, 100) / 100;
      const l = clamp(Number(hslMatch[3]), 0, 100) / 100;
      const hueToRgb = (p: number, q: number, t: number) => {
        let tn = t;
        if (tn < 0) tn += 1;
        if (tn > 1) tn -= 1;
        if (tn < 1 / 6) return p + (q - p) * 6 * tn;
        if (tn < 1 / 2) return q;
        if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
        return p;
      };
      if (s === 0) {
        const v = Math.round(l * 255);
        rgb = { r: v, g: v, b: v };
      } else {
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        rgb = {
          r: Math.round(hueToRgb(p, q, h + 1 / 3) * 255),
          g: Math.round(hueToRgb(p, q, h) * 255),
          b: Math.round(hueToRgb(p, q, h - 1 / 3) * 255),
        };
      }
    }
  }

  if (!rgb) return null;

  const hex = rgbToHex(rgb);
  const hsl = rgbToHsl(rgb);
  return {
    valid: true,
    hex,
    rgb,
    hsl,
    rgbString: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`,
    hslString: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
  };
}

export function relativeLuminance({ r, g, b }: RgbColor): number {
  const linearize = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function checkColorContrast(fgInput: string, bgInput: string): ContrastResult {
  const fg = parseColor(fgInput);
  const bg = parseColor(bgInput);
  if (!fg || !bg) {
    return {
      valid: false,
      error: !fg ? 'Enter a valid foreground color (HEX, rgb(), or hsl()).' : 'Enter a valid background color (HEX, rgb(), or hsl()).',
      ratio: 0,
      ratioText: '--',
      aaNormal: false,
      aaLarge: false,
      aaaNormal: false,
      aaaLarge: false,
    };
  }

  const l1 = relativeLuminance(fg.rgb);
  const l2 = relativeLuminance(bg.rgb);
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);

  return {
    valid: true,
    ratio,
    ratioText: `${ratio.toFixed(2)}:1`,
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3.0,
    aaaNormal: ratio >= 7.0,
    aaaLarge: ratio >= 4.5,
    fg,
    bg,
  };
}
