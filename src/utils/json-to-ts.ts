export interface JsonToTsOptions {
  rootName?: string;
  declarationStyle?: 'interface' | 'type';
  makeOptionalNullable?: boolean;
}

export interface JsonToTsResult {
  typescript: string;
  zodSchema: string;
}

type InferredType =
  | { kind: 'primitive'; name: 'string' | 'number' | 'boolean' | 'null' | 'unknown' }
  | { kind: 'array'; element: InferredType }
  | { kind: 'union'; members: InferredType[] }
  | { kind: 'object'; name: string; fields: Map<string, { type: InferredType; optional: boolean }> };

function toPascalCase(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  if (!cleaned) return 'RootObject';
  return /^[0-9]/.test(cleaned) ? `N${cleaned}` : cleaned;
}

function singularize(name: string): string {
  if (name.endsWith('ies') && name.length > 3) return `${name.slice(0, -3)}y`;
  if (name.endsWith('ses') && name.length > 3) return name.slice(0, -2);
  if (name.endsWith('s') && !name.endsWith('ss') && name.length > 2) return name.slice(0, -1);
  return `${name}Item`;
}

function formatPropertyKey(key: string): string {
  return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
}

function typeSignature(t: InferredType): string {
  switch (t.kind) {
    case 'primitive':
      return t.name;
    case 'array':
      return `[${typeSignature(t.element)}]`;
    case 'union':
      return t.members.map(typeSignature).sort().join('|');
    case 'object': {
      const entries = Array.from(t.fields.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}${v.optional ? '?' : ''}:${typeSignature(v.type)}`);
      return `{${entries.join(',')}}`;
    }
  }
}

function mergeTypes(types: InferredType[], preferredName: string): InferredType {
  const flattened: InferredType[] = [];
  for (const t of types) {
    if (t.kind === 'union') {
      flattened.push(...t.members);
    } else {
      flattened.push(t);
    }
  }

  const objects = flattened.filter((t): t is Extract<InferredType, { kind: 'object' }> => t.kind === 'object');
  const arrays = flattened.filter((t): t is Extract<InferredType, { kind: 'array' }> => t.kind === 'array');
  const primitives = flattened.filter((t): t is Extract<InferredType, { kind: 'primitive' }> => t.kind === 'primitive');

  const mergedParts: InferredType[] = [];

  if (objects.length > 0) {
    const allKeys = new Set<string>();
    for (const obj of objects) {
      for (const key of obj.fields.keys()) allKeys.add(key);
    }
    const mergedFields = new Map<string, { type: InferredType; optional: boolean }>();
    for (const key of allKeys) {
      const fieldTypes: InferredType[] = [];
      let presentCount = 0;
      let anyOptional = false;
      for (const obj of objects) {
        const field = obj.fields.get(key);
        if (field) {
          presentCount += 1;
          if (field.optional) anyOptional = true;
          fieldTypes.push(field.type);
        }
      }
      const optional = anyOptional || presentCount < objects.length;
      mergedFields.set(key, {
        type: mergeTypes(fieldTypes, toPascalCase(key)),
        optional,
      });
    }
    mergedParts.push({ kind: 'object', name: preferredName, fields: mergedFields });
  }

  if (arrays.length > 0) {
    const mergedElement = mergeTypes(
      arrays.map((a) => a.element),
      singularize(preferredName),
    );
    mergedParts.push({ kind: 'array', element: mergedElement });
  }

  const seenPrim = new Set<string>();
  for (const prim of primitives) {
    if (!seenPrim.has(prim.name)) {
      seenPrim.add(prim.name);
      mergedParts.push(prim);
    }
  }

  if (mergedParts.length === 0) return { kind: 'primitive', name: 'unknown' };
  if (mergedParts.length === 1) return mergedParts[0]!;

  // Deduplicate identical members
  const unique: InferredType[] = [];
  const seen = new Set<string>();
  for (const m of mergedParts) {
    const sig = typeSignature(m);
    if (!seen.has(sig)) {
      seen.add(sig);
      unique.push(m);
    }
  }
  return unique.length === 1 ? unique[0]! : { kind: 'union', members: unique };
}

function inferValue(val: unknown, suggestedName: string): InferredType {
  if (val === null) return { kind: 'primitive', name: 'null' };
  if (typeof val === 'string') return { kind: 'primitive', name: 'string' };
  if (typeof val === 'number') return { kind: 'primitive', name: 'number' };
  if (typeof val === 'boolean') return { kind: 'primitive', name: 'boolean' };

  if (Array.isArray(val)) {
    if (val.length === 0) {
      return { kind: 'array', element: { kind: 'primitive', name: 'unknown' } };
    }
    const itemName = singularize(suggestedName);
    const inferredElements = val.map((item) => inferValue(item, itemName));
    return { kind: 'array', element: mergeTypes(inferredElements, itemName) };
  }

  if (typeof val === 'object') {
    const fields = new Map<string, { type: InferredType; optional: boolean }>();
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      fields.set(k, {
        type: inferValue(v, toPascalCase(k)),
        optional: false,
      });
    }
    return { kind: 'object', name: suggestedName, fields };
  }

  return { kind: 'primitive', name: 'unknown' };
}

export function convertJsonToTypeScriptAndZod(
  rawJson: string,
  options: JsonToTsOptions = {},
): JsonToTsResult {
  const rootName = toPascalCase(options.rootName?.trim() || 'RootPayload');
  const style = options.declarationStyle ?? 'interface';
  const makeOptionalNullable = options.makeOptionalNullable ?? false;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new Error(`Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}`);
  }

  const rootType = inferValue(parsed, rootName);

  // Collect named object declarations cleanly without name collisions
  const objectDecls: Array<{ name: string; node: Extract<InferredType, { kind: 'object' }> }> = [];
  const nameToSignature = new Map<string, string>();
  const signatureToName = new Map<string, string>();

  function allocateObjectName(node: Extract<InferredType, { kind: 'object' }>): string {
    const sig = typeSignature(node);
    const existingName = signatureToName.get(sig);
    if (existingName) return existingName;

    let candidate = node.name || 'GeneratedObject';
    let counter = 2;
    while (nameToSignature.has(candidate) && nameToSignature.get(candidate) !== sig) {
      candidate = `${node.name}${counter}`;
      counter += 1;
    }

    nameToSignature.set(candidate, sig);
    signatureToName.set(sig, candidate);

    // Traverse children first or after; collecting post-order puts dependencies clearly
    for (const field of node.fields.values()) {
      collectObjects(field.type);
    }

    objectDecls.push({ name: candidate, node });
    return candidate;
  }

  function collectObjects(t: InferredType): void {
    if (t.kind === 'object') {
      allocateObjectName(t);
    } else if (t.kind === 'array') {
      collectObjects(t.element);
    } else if (t.kind === 'union') {
      for (const m of t.members) collectObjects(m);
    }
  }

  collectObjects(rootType);

  function renderTsType(t: InferredType): string {
    switch (t.kind) {
      case 'primitive':
        return t.name;
      case 'array': {
        const inner = renderTsType(t.element);
        return t.element.kind === 'union' ? `(${inner})[]` : `${inner}[]`;
      }
      case 'union':
        return t.members.map(renderTsType).join(' | ');
      case 'object':
        return signatureToName.get(typeSignature(t)) ?? t.name;
    }
  }

  function renderZodType(t: InferredType): string {
    switch (t.kind) {
      case 'primitive':
        if (t.name === 'string') return 'z.string()';
        if (t.name === 'number') return 'z.number()';
        if (t.name === 'boolean') return 'z.boolean()';
        if (t.name === 'null') return 'z.null()';
        return 'z.unknown()';
      case 'array':
        return `z.array(${renderZodType(t.element)})`;
      case 'union': {
        const nonNull = t.members.filter((m) => !(m.kind === 'primitive' && m.name === 'null'));
        const hasNull = nonNull.length < t.members.length;
        if (nonNull.length === 1) {
          const base = renderZodType(nonNull[0]!);
          return hasNull ? `${base}.nullable()` : base;
        }
        const unionExpr = `z.union([${nonNull.map(renderZodType).join(', ')}])`;
        return hasNull ? `${unionExpr}.nullable()` : unionExpr;
      }
      case 'object': {
        const name = signatureToName.get(typeSignature(t)) ?? t.name;
        return `${name}Schema`;
      }
    }
  }

  const tsBlocks: string[] = [];
  const zodBlocks: string[] = ["import { z } from 'zod';", ''];

  for (const { name, node } of objectDecls) {
    const tsLines: string[] = [];
    const zodLines: string[] = [];

    if (style === 'interface') {
      tsLines.push(`export interface ${name} {`);
    } else {
      tsLines.push(`export type ${name} = {`);
    }
    zodLines.push(`export const ${name}Schema = z.object({`);

    for (const [key, field] of node.fields.entries()) {
      const propKey = formatPropertyKey(key);
      const isNullableUnion =
        field.type.kind === 'union' &&
        field.type.members.some((m) => m.kind === 'primitive' && m.name === 'null');
      const isOptional = field.optional || (makeOptionalNullable && isNullableUnion);
      const tsType = renderTsType(field.type);
      tsLines.push(`  ${propKey}${isOptional ? '?' : ''}: ${tsType};`);

      let zodExpr = renderZodType(field.type);
      if (isOptional) {
        zodExpr = `${zodExpr}.optional()`;
      }
      zodLines.push(`  ${propKey}: ${zodExpr},`);
    }

    tsLines.push(style === 'interface' ? '}' : '};');
    zodLines.push('});');

    tsBlocks.push(tsLines.join('\n'));
    zodBlocks.push(zodLines.join('\n'));
  }

  if (rootType.kind !== 'object') {
    tsBlocks.push(`export type ${rootName} = ${renderTsType(rootType)};`);
    zodBlocks.push(`export const ${rootName}Schema = ${renderZodType(rootType)};`);
  } else {
    zodBlocks.push(`export type ${rootName}Inferred = z.infer<typeof ${rootName}Schema>;`);
  }

  return {
    typescript: tsBlocks.join('\n\n'),
    zodSchema: zodBlocks.join('\n\n'),
  };
}
