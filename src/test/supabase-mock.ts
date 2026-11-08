import { vi } from "vitest";

export interface MockResult {
  data?: unknown;
  error?: unknown;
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

  const resolveWith = (next: MockResult): void => {
    result = { data: null, error: null, ...next };
  };

  const client = {
    from: vi.fn((table: string) => {
      const builder: Record<string, unknown> = {
        // Thenable so `await query` resolves to the configured result, like the real client.
        then: (
          onFulfilled: (value: MockResult) => unknown,
          onRejected?: (reason: unknown) => unknown,
        ) => Promise.resolve(result).then(onFulfilled, onRejected),
      };
      for (const op of BUILDER_OPS) {
        builder[op] = vi.fn((...args: unknown[]) => {
          calls.push({ table, op, args });
          return builder;
        });
      }
      return builder;
    }),
  };

  return { client, resolveWith, calls };
}
