# polallel

Lightweight TypeScript/JavaScript library to execute asynchronous operations in parallel with bounded concurrency, batching, retries, and optional RxJS streaming.

## Installation

```sh
npm install polallel
```

## Quick Start

```ts
import { parallel } from 'polallel';

async function asyncOperation(element: number, prefix: string, multiplier: number): Promise<string> {
    return `${prefix}:${element * multiplier}`;
}

async function example(): Promise<void> {
    try {
        const items = [...Array(20).keys()];
        const results = await parallel(items, asyncOperation, 5, 2, ['item', 4]);
        console.log('results', results);
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
    }
}

example();
```

## Subpath Imports (Zero-RxJS Core)

`polallel` ships dual **ESM + CommonJS** builds with `sideEffects: false` and dedicated subpath exports so you can import the zero-dependency native core without loading `rxjs`:

```ts
// Zero-dependency native Promise utilities (recommended)
import { parallel, parallelAll, parallelAllRequired, parallelBatches } from 'polallel/native';
import { retryFunction, retryPromise } from 'polallel/retry';

// RxJS Observable utilities
import { rxParallel, rxParallelAll } from 'polallel/reactive';

// Legacy v1.x paths remain supported for backward compatibility
import { parallel as legacyParallel } from 'polallel/lib/native';
import { rxParallel as legacyRxParallel } from 'polallel/lib/reactive';
```

## API

### Native Promise Functions (`polallel/native`)

#### `parallel`

Executes `asyncOperation` across `elements` using a worker pool bounded by `concurrencyLimit` (default: `10`), retrying each failed element up to `retryLimit` times (default: `0`). Failed elements are omitted and successful results are returned in input order.

```ts
import { parallel } from 'polallel/native';

const results = await parallel(items, asyncOperation, 5, 2, ['arg1', 4]);
```

```ts
function parallel<T, K, P extends unknown[] = any[]>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    concurrencyLimit?: number,
    retryLimit?: number,
    parameters?: P
): Promise<K[]>;
```

#### `parallelAll`

Executes `asyncOperation` in parallel for every element, retrying failures up to `retryLimit` times. Failed elements are omitted and successful results are returned in input order.

```ts
import { parallelAll } from 'polallel/native';

const results = await parallelAll(items, asyncOperation, 2, ['arg1', 4]);
```

```ts
function parallelAll<T, K, P extends unknown[] = any[]>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    retryLimit?: number,
    parameters?: P
): Promise<K[]>;
```

#### `parallelAllRequired`

Executes `asyncOperation` in parallel for every element, retrying failures up to `retryLimit` times. Rejects with the original error if any element fails after exhausting retries.

```ts
import { parallelAllRequired } from 'polallel/native';

const results = await parallelAllRequired(items, asyncOperation, 2, ['arg1', 4]);
```

```ts
function parallelAllRequired<T, K, P extends unknown[] = any[]>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    retryLimit?: number,
    parameters?: P
): Promise<K[]>;
```

#### `parallelBatches`

Splits `elements` into sequential batches of size `batchesLimit` (default: `10`) and executes each batch in parallel. Failed elements are omitted without aborting subsequent batches.

```ts
import { parallelBatches } from 'polallel/native';

const results = await parallelBatches(items, asyncOperation, 5, 2, ['arg1', 4]);
```

```ts
function parallelBatches<T, K, P extends unknown[] = any[]>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    batchesLimit?: number,
    retryLimit?: number,
    parameters?: P
): Promise<K[]>;
```

---

### Retry Helpers (`polallel/retry`)

#### `retryPromise`

Executes an asynchronous function and retries it up to `retries` times (default: `0`), preserving the original error if all attempts fail.

```ts
import { retryPromise } from 'polallel/retry';

const value = await retryPromise(asyncOperation, [element, 'arg1', 4], 3);
```

#### `retryFunction`

Executes a synchronous function and retries it according to `{ retryCount, continueOnError }` without mutating the options object.

```ts
import { retryFunction } from 'polallel/retry';

const value = retryFunction(syncOperation, [arg1, arg2], {
    retryCount: 3,
    continueOnError: false
});
```

---

### Reactive Functions (`polallel/reactive`)

#### `rxParallel`

Returns a cold `Observable<K>` executing `asyncOperation` with bounded concurrency (`concurrencyLimit`, default: `10`) and per-element retries (`retryLimit`, default: `0`).

```ts
import { rxParallel } from 'polallel/reactive';

const subscription = rxParallel(items, asyncOperation, 5, 3, ['arg1', 4]).subscribe({
    next: (result) => console.log(result),
    complete: () => console.log('done')
});
```

#### `rxParallelAll`

Returns a cold `Observable<K>` executing `asyncOperation` for all elements concurrently with per-element retries (`retryLimit`, default: `0`).

```ts
import { rxParallelAll } from 'polallel/reactive';

rxParallelAll(items, asyncOperation, 2, ['arg1', 4]).subscribe(console.log);
```

#### `rxAsyncParallel` & `rxAsyncParallelAll` (Deprecated)

Promise wrappers around `rxParallel` and `rxParallelAll` kept for `v1.x` backward compatibility. For new code returning a `Promise<K[]>`, prefer `parallel` and `parallelAll` from `polallel/native`.

## Development

```sh
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run build
```

## License

MIT
