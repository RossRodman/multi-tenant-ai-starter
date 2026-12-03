import { z } from "zod";

export class ToolError {
  constructor(
    readonly code: string,
    readonly message?: string,
  ) {}
}

export interface ProposalField {
  label: string;
  value: string;
  from?: string;
}

export interface ToolRow {
  title: string;
  detail: string;
  href: string;
}

export type ParsedInput = { ok: true; input: unknown } | { ok: false; message: string };

export interface ReadResult {
  data: unknown;
  label: string;
  rows?: ToolRow[];
}

export interface Proposal {
  summary: string;
  fields: ProposalField[];
  confirmLabel: string;
}

export interface Applied {
  href?: string;
}

interface ToolBase {
  readonly name: string;
  readonly description: string;
  readonly schema: Record<string, unknown>;
  parse(raw: unknown): ParsedInput;
}

export interface ReadTool extends ToolBase {
  readonly kind: "read";
  run(input: unknown): Promise<ReadResult | ToolError>;
}

export interface WriteTool extends ToolBase {
  readonly kind: "write";
  propose(input: unknown): Promise<Proposal | ToolError>;
  apply(input: unknown): Promise<Applied | ToolError>;
}

export type Tool = ReadTool | WriteTool;

interface ToolSpec<S extends z.ZodType> {
  name: string;
  description: string;
  input: S;
}

interface ReadSpec<S extends z.ZodType> extends ToolSpec<S> {
  run: (input: z.output<S>) => Promise<ReadResult | ToolError>;
}

interface WriteSpec<S extends z.ZodType> extends ToolSpec<S> {
  propose: (input: z.output<S>) => Promise<Proposal | ToolError>;
  apply: (input: z.output<S>) => Promise<Applied | ToolError>;
}

const UNSUPPORTED_KEYWORDS = new Set([
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "minItems",
  "maxItems",
  "pattern",
  "format",
]);

const SCHEMA_MAPS = new Set(["properties", "$defs", "definitions", "patternProperties"]);
const LITERALS = new Set(["enum", "const", "default", "examples"]);

function schemaMap(value: unknown) {
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([name, schema]) => [name, toStrictSchema(schema)]),
  );
}

function toStrictSchema(value: unknown): unknown {
  if (Array.isArray(value)) return (value as unknown[]).map(toStrictSchema);
  if (typeof value !== "object" || value === null) return value;
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (UNSUPPORTED_KEYWORDS.has(key)) continue;
    if (LITERALS.has(key)) result[key] = child;
    else if (SCHEMA_MAPS.has(key)) result[key] = schemaMap(child);
    else result[key] = toStrictSchema(child);
  }
  return result;
}

function base<S extends z.ZodType>({ name, description, input }: ToolSpec<S>): ToolBase {
  const { $schema: _draft, ...schema } = z.toJSONSchema(input, { io: "output" });
  return {
    name,
    description,
    schema: toStrictSchema(schema) as Record<string, unknown>,
    parse(raw) {
      const parsed = input.safeParse(raw);
      return parsed.success
        ? { ok: true, input: parsed.data }
        : { ok: false, message: z.prettifyError(parsed.error) };
    },
  };
}

export function defineReadTool<S extends z.ZodType>(spec: ReadSpec<S>): ReadTool {
  return {
    ...base(spec),
    kind: "read",
    run: (input) => spec.run(input as z.output<S>),
  };
}

export function defineWriteTool<S extends z.ZodType>(spec: WriteSpec<S>): WriteTool {
  return {
    ...base(spec),
    kind: "write",
    propose: (input) => spec.propose(input as z.output<S>),
    apply: (input) => spec.apply(input as z.output<S>),
  };
}
