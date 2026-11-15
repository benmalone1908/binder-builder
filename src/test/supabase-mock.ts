import { vi } from "vitest";

export interface MockResult {
  data?: unknown;
  error?: unknown;
  count?: number | null;
}

export interface MockCall {
  table: string;
  op: string;
  args: unknown[];
}

const BUILDER_OPS = [
  "select",
  "eq",
  "in",
  "is",
  "or",
  "insert",
  "upsert",
  "update",
  "delete",
  "order",
  "range",
  "single",
  "maybeSingle",
] as const;

export function createSupabaseMock() {
  const calls: MockCall[] = [];
  let result: MockResult = { data: null, error: null };
  const tableResults = new Map<string, MockResult>();

  const resolveWith = (next: MockResult): void => {
    result = { data: null, error: null, ...next };
  };

  // Per-table result; tables without one fall back to the global resolveWith result.
  const resolveFor = (table: string, next: MockResult): void => {
    tableResults.set(table, { data: null, error: null, ...next });
  };

  const client = {
    from: vi.fn((table: string) => {
      const builder: Record<string, unknown> = {
        // Thenable so `await query` resolves to the configured result, like the real client.
        then: (
          onFulfilled: (value: MockResult) => unknown,
          onRejected?: (reason: unknown) => unknown,
        ) => Promise.resolve(tableResults.get(table) ?? result).then(onFulfilled, onRejected),
      };
      for (const op of BUILDER_OPS) {
        builder[op] = vi.fn((...args: unknown[]) => {
          calls.push({ table, op, args });
          return builder;
        });
      }
      return builder;
    }),
    // Database functions resolve like a table query, keyed by the function name.
    rpc: vi.fn((name: string, args?: unknown) => {
      calls.push({ table: name, op: "rpc", args: [args] });
      return Promise.resolve(tableResults.get(name) ?? result);
    }),
  };

  return { client, resolveWith, resolveFor, calls };
}
