type ObjectBranch = { properties: Record<string, unknown>; required: string[]; additionalProperties?: unknown };
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));

function objectBranches(value: unknown): ObjectBranch[] | undefined {
  if (!object(value)) return;
  if (Array.isArray(value.anyOf)) {
    const branches: ObjectBranch[] = [];
    for (const item of value.anyOf) {
      const nested = objectBranches(item); if (!nested) return;
      branches.push(...nested);
    }
    return branches.length ? branches : undefined;
  }
  if (value.type !== 'object' || !object(value.properties)) return;
  if (value.required !== undefined && (!Array.isArray(value.required) || value.required.some(name => typeof name !== 'string'))) return;
  return [{ properties: value.properties, required: (value.required ?? []) as string[], additionalProperties: value.additionalProperties }];
}

function collectStringLiterals(value: unknown): string[] | undefined {
  if (!object(value)) return;
  if (typeof value.const === 'string') return [value.const];
  if (Array.isArray(value.enum) && value.enum.length > 0 && value.enum.every(item => typeof item === 'string')) return [...(value.enum as string[])];
  if (Array.isArray(value.anyOf) && value.anyOf.length > 0) {
    const out: string[] = [];
    for (const branch of value.anyOf) {
      const literals = collectStringLiterals(branch);
      if (!literals) return;
      out.push(...literals);
    }
    return out;
  }
  return;
}

function projectUnionObject(parameters: unknown, flattenEnums: boolean): { properties: Record<string, unknown>; required: string[]; additionalPropertiesFalse: boolean } | undefined {
  if (!object(parameters) || !Array.isArray(parameters.anyOf)) return;
  const branches = objectBranches(parameters); if (!branches) return;
  const names = [...new Set(branches.flatMap(branch => Object.keys(branch.properties)))];
  const properties = Object.fromEntries(names.map(name => {
    const variants = [...new Map(branches.filter(branch => name in branch.properties).map(branch => [JSON.stringify(branch.properties[name]), branch.properties[name]])).values()];
    if (variants.length === 1) return [name, variants[0]];
    if (flattenEnums) {
      const literals = collectStringLiterals({ anyOf: variants });
      if (literals && literals.length > 0) return [name, { type: 'string', enum: [...new Set(literals)] }];
    }
    return [name, { anyOf: variants }];
  }));
  const required = branches[0]!.required.filter(name => branches.every(branch => branch.required.includes(name)));
  const additionalPropertiesFalse = branches.every(branch => branch.additionalProperties === false);
  return { properties, required, additionalPropertiesFalse };
}

/** Provider serialization metadata only; registered TypeBox parameters stay original. */
export function semanticContextAnthropicPayload(payload: unknown, parameters: unknown): unknown | undefined {
  if (!object(payload) || !Array.isArray(payload.tools)) return;
  const tool = payload.tools.find(item => object(item) && item.name === 'read_semantic_context');
  if (!object(tool) || !object(tool.input_schema) || tool.strict === true) return;
  const projected = projectUnionObject(parameters, false); if (!projected) return;
  // The SDK payload hook shares references with earlier handlers. Return fresh
  // wire-only objects, including nested schema metadata; never edit parameters.
  const input_schema = JSON.parse(JSON.stringify({ ...tool.input_schema, type: 'object', properties: projected.properties, required: projected.required })) as unknown;
  return { ...payload, tools: payload.tools.map(item => item === tool ? { ...tool, input_schema } : item) };
}

function projectOpenAIParameters(existing: Record<string, unknown>, parameters: unknown): Record<string, unknown> | undefined {
  const projected = projectUnionObject(parameters, true); if (!projected) return;
  if (!object(parameters) || !Array.isArray(parameters.anyOf)) return;
  const { anyOf: _existingAnyOf, ...rest } = existing;
  return JSON.parse(JSON.stringify({
    ...rest,
    type: 'object',
    properties: projected.properties,
    required: projected.required,
    ...(projected.additionalPropertiesFalse ? { additionalProperties: false } : {}),
    anyOf: parameters.anyOf,
  })) as Record<string, unknown>;
}

/**
 * Provider-aware wire projection for `read_semantic_context` only.
 * Registered TypeBox parameters remain untouched so Pi's `validateToolArguments`
 * continues enforcing exact per-branch contracts and rejecting empty/mixed args.
 */
export function semanticContextProviderPayload(api: string | undefined, payload: unknown, parameters: unknown): unknown | undefined {
  if (api === 'anthropic-messages') return semanticContextAnthropicPayload(payload, parameters);
  if (!object(payload) || !Array.isArray(payload.tools)) return;
  if (api === 'openai-completions') {
    const tool = payload.tools.find(item => object(item) && item.type === 'function' && object(item.function) && item.function.name === 'read_semantic_context');
    if (!object(tool) || !object(tool.function) || tool.function.strict === true || !object(tool.function.parameters)) return;
    const fn = tool.function;
    const nextParams = projectOpenAIParameters(fn.parameters as Record<string, unknown>, parameters); if (!nextParams) return;
    return { ...payload, tools: payload.tools.map(item => item === tool ? { ...tool, function: { ...fn, parameters: nextParams } } : item) };
  }
  if (api === 'openai-responses' || api === 'openai-codex-responses' || api === 'azure-openai-responses') {
    const tool = payload.tools.find(item => object(item) && item.type === 'function' && item.name === 'read_semantic_context');
    if (!object(tool) || tool.strict === true || !object(tool.parameters)) return;
    const nextParams = projectOpenAIParameters(tool.parameters, parameters); if (!nextParams) return;
    return { ...payload, tools: payload.tools.map(item => item === tool ? { ...tool, parameters: nextParams } : item) };
  }
  return;
}
