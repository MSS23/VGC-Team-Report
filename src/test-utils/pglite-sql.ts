import type { PGlite } from "@electric-sql/pglite";

type Fragment = { __chunks: string[]; __params: unknown[] };

const isFragment = (value: unknown): value is Fragment =>
  typeof value === "object" && value !== null && "__chunks" in value;

/**
 * Tagged-template stand-in for `@neondatabase/serverless` on a real Postgres, for
 * tests. It flattens nested `sql` fragments, and a fragment is lazy, as in the
 * driver: it reaches the database only when awaited. `onQuery` sees each query first
 * and can throw.
 */
export function pgliteSql(db: PGlite, onQuery?: (query: string) => void) {
  const sql = (strings: TemplateStringsArray | readonly string[], ...values: unknown[]) => {
    const chunks: string[] = [""];
    const params: unknown[] = [];
    const absorb = (parts: readonly string[], bound: unknown[]) => {
      parts.forEach((part, i) => {
        chunks[chunks.length - 1] += part;
        if (i >= bound.length) return;
        const value = bound[i];
        if (isFragment(value)) absorb(value.__chunks, value.__params);
        else {
          params.push(value);
          chunks.push("");
        }
      });
    };
    absorb(strings, values);

    const text = chunks.reduce((acc, chunk, i) => acc + (i ? `$${i}` : "") + chunk, "");
    let running: Promise<unknown[]> | undefined;
    const run = () => (running ??= (async () => {
      onQuery?.(text);
      return (await db.query(text, params)).rows as unknown[];
    })());

    return {
      __chunks: chunks,
      __params: params,
      then: (onOk?: never, onErr?: never) => run().then(onOk, onErr),
      catch: (onErr?: never) => run().catch(onErr),
      finally: (onEnd?: never) => run().finally(onEnd),
    };
  };
  // Runs in order, without a real transaction: enough for a test with one caller.
  return Object.assign(sql, {
    transaction: async (queries: Array<PromiseLike<unknown>>) => {
      const results = [];
      for (const query of queries) results.push(await query);
      return results;
    },
  });
}
