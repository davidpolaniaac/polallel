import { retryPromise } from './retry';
import { assertNonNegativeInteger, assertPositiveInteger } from './utils/validation';

// biome-ignore lint/suspicious/noExplicitAny: preserves v1.x compatibility for explicit 2-generic calls (e.g. parallel<T, K>)
type DefaultParameters = any[];

/**
 * Runs `asyncOperation` in parallel for every element. Fails if any element fails after retries.
 *
 * @param elements Input array of elements to process.
 * @param asyncOperation Asynchronous operation invoked for each element.
 * @param retryLimit Maximum number of retries per element (default: `0`).
 * @param parameters Extra parameters forwarded to `asyncOperation` after the element.
 * @returns Promise resolving to an array with all results in input order.
 */
export async function parallelAllRequired<T, K, P extends unknown[] = DefaultParameters>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    retryLimit: number = 0,
    parameters: P = [] as unknown as P
): Promise<K[]> {
    assertNonNegativeInteger(retryLimit, 'retryLimit');
    if (elements.length === 0) {
        return [];
    }

    return Promise.all(elements.map((element) => retryPromise(asyncOperation, [element, ...parameters], retryLimit)));
}

/**
 * Runs `asyncOperation` in parallel for every element, omitting elements that fail after retries.
 *
 * @param elements Input array of elements to process.
 * @param asyncOperation Asynchronous operation invoked for each element.
 * @param retryLimit Maximum number of retries per element (default: `0`).
 * @param parameters Extra parameters forwarded to `asyncOperation` after the element.
 * @returns Promise resolving to successful results in input order.
 */
export async function parallelAll<T, K, P extends unknown[] = DefaultParameters>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    retryLimit: number = 0,
    parameters: P = [] as unknown as P
): Promise<K[]> {
    assertNonNegativeInteger(retryLimit, 'retryLimit');
    if (elements.length === 0) {
        return [];
    }

    const settled = await Promise.allSettled(
        elements.map((element) => retryPromise(asyncOperation, [element, ...parameters], retryLimit))
    );

    const results: K[] = [];
    for (const outcome of settled) {
        if (outcome.status === 'fulfilled') {
            results.push(outcome.value);
        }
    }

    return results;
}

/**
 * Splits `elements` into sequential batches of size `batchesLimit` and runs each batch in parallel.
 * Elements that fail after retries are omitted without aborting subsequent batches.
 *
 * @param elements Input array of elements to process.
 * @param asyncOperation Asynchronous operation invoked for each element.
 * @param batchesLimit Maximum number of elements per batch (default: `10`).
 * @param retryLimit Maximum number of retries per element (default: `0`).
 * @param parameters Extra parameters forwarded to `asyncOperation` after the element.
 * @returns Promise resolving to successful results in input order.
 */
export async function parallelBatches<T, K, P extends unknown[] = DefaultParameters>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    batchesLimit: number = 10,
    retryLimit: number = 0,
    parameters: P = [] as unknown as P
): Promise<K[]> {
    assertPositiveInteger(batchesLimit, 'batchesLimit');
    assertNonNegativeInteger(retryLimit, 'retryLimit');
    if (elements.length === 0) {
        return [];
    }

    const results: K[] = [];
    for (let start = 0; start < elements.length; start += batchesLimit) {
        const batch = elements.slice(start, start + batchesLimit);
        const batchResults = await parallelAll(batch, asyncOperation, retryLimit, parameters);
        for (const item of batchResults) {
            results.push(item);
        }
    }

    return results;
}

/**
 * Runs `asyncOperation` across `elements` using a worker pool bounded by `concurrencyLimit`.
 * Elements that fail after retries are omitted; successful results are returned in input order.
 *
 * @param elements Input array of elements to process.
 * @param asyncOperation Asynchronous operation invoked for each element.
 * @param concurrencyLimit Maximum number of concurrent executions (default: `10`).
 * @param retryLimit Maximum number of retries per element (default: `0`).
 * @param parameters Extra parameters forwarded to `asyncOperation` after the element.
 * @returns Promise resolving to successful results in input order.
 */
export async function parallel<T, K, P extends unknown[] = DefaultParameters>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    concurrencyLimit: number = 10,
    retryLimit: number = 0,
    parameters: P = [] as unknown as P
): Promise<K[]> {
    assertPositiveInteger(concurrencyLimit, 'concurrencyLimit');
    assertNonNegativeInteger(retryLimit, 'retryLimit');
    const total = elements.length;
    if (total === 0) {
        return [];
    }

    const slots = new Array<K>(total);
    const fulfilled = new Uint8Array(total);
    let nextIndex = 0;

    const worker = async (): Promise<void> => {
        while (nextIndex < total) {
            const currentIndex = nextIndex++;
            try {
                slots[currentIndex] = await retryPromise(
                    asyncOperation,
                    [elements[currentIndex] as T, ...parameters],
                    retryLimit
                );
                fulfilled[currentIndex] = 1;
            } catch {
                // Failed elements are omitted, matching v1.x parallelAll semantics.
            }
        }
    };

    const workerCount = Math.min(concurrencyLimit, total);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    const results: K[] = [];
    for (let i = 0; i < total; i++) {
        if (fulfilled[i] === 1) {
            results.push(slots[i] as K);
        }
    }

    return results;
}
