import type { Observable } from 'rxjs';
import { catchError, defer, EMPTY, firstValueFrom, from, mergeMap, retry, toArray } from 'rxjs';
import { assertNonNegativeInteger, assertPositiveInteger } from './utils/validation';

// biome-ignore lint/suspicious/noExplicitAny: preserves v1.x compatibility for explicit 2-generic calls
type DefaultParameters = any[];

/**
 * Runs `asyncOperation` for all elements using RxJS and collects successful results into a Promise.
 *
 * @deprecated Prefer `parallelAll` from `polallel` or `polallel/native` for zero-dependency Promise execution.
 * @param elements Input array of elements to process.
 * @param asyncOperation Asynchronous operation invoked for each element.
 * @param retryLimit Maximum number of retries per element (default: `0`).
 * @param parameters Extra parameters forwarded to `asyncOperation` after the element.
 * @returns Promise resolving to successful results.
 */
export async function rxAsyncParallelAll<T, K, P extends unknown[] = DefaultParameters>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    retryLimit: number = 0,
    parameters: P = [] as unknown as P
): Promise<K[]> {
    const source$: Observable<K[]> = rxParallelAll(elements, asyncOperation, retryLimit, parameters).pipe(toArray());
    return firstValueFrom(source$);
}

/**
 * Returns a cold `Observable<K>` that executes `asyncOperation` for all elements in parallel,
 * retrying failed elements up to `retryLimit` times and omitting elements that still fail.
 *
 * @param elements Input array of elements to process.
 * @param asyncOperation Asynchronous operation invoked for each element.
 * @param retryLimit Maximum number of retries per element (default: `0`).
 * @param parameters Extra parameters forwarded to `asyncOperation` after the element.
 * @returns Cold `Observable<K>` emitting each successful result as it completes.
 */
export function rxParallelAll<T, K, P extends unknown[] = DefaultParameters>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    retryLimit: number = 0,
    parameters: P = [] as unknown as P
): Observable<K> {
    assertNonNegativeInteger(retryLimit, 'retryLimit');

    return from(elements).pipe(
        mergeMap((element) =>
            defer(() => asyncOperation(element, ...parameters)).pipe(
                retry(retryLimit),
                catchError(() => EMPTY)
            )
        )
    );
}

/**
 * Runs `asyncOperation` across `elements` with bounded concurrency using RxJS and collects
 * successful results into a Promise.
 *
 * @deprecated Prefer `parallel` from `polallel` or `polallel/native` for zero-dependency Promise execution.
 * @param elements Input array of elements to process.
 * @param asyncOperation Asynchronous operation invoked for each element.
 * @param concurrencyLimit Maximum number of concurrent executions (default: `10`).
 * @param retryLimit Maximum number of retries per element (default: `0`).
 * @param parameters Extra parameters forwarded to `asyncOperation` after the element.
 * @returns Promise resolving to successful results.
 */
export async function rxAsyncParallel<T, K, P extends unknown[] = DefaultParameters>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    concurrencyLimit: number = 10,
    retryLimit: number = 0,
    parameters: P = [] as unknown as P
): Promise<K[]> {
    const source$: Observable<K[]> = rxParallel(
        elements,
        asyncOperation,
        concurrencyLimit,
        retryLimit,
        parameters
    ).pipe(toArray());
    return firstValueFrom(source$);
}

/**
 * Returns a cold `Observable<K>` that executes `asyncOperation` across `elements` with
 * bounded concurrency, retrying failed elements up to `retryLimit` times and omitting failures.
 *
 * @param elements Input array of elements to process.
 * @param asyncOperation Asynchronous operation invoked for each element.
 * @param concurrencyLimit Maximum number of concurrent executions (default: `10`).
 * @param retryLimit Maximum number of retries per element (default: `0`).
 * @param parameters Extra parameters forwarded to `asyncOperation` after the element.
 * @returns Cold `Observable<K>` emitting each successful result as it completes.
 */
export function rxParallel<T, K, P extends unknown[] = DefaultParameters>(
    elements: readonly T[],
    asyncOperation: (element: T, ...parameters: P) => Promise<K>,
    concurrencyLimit: number = 10,
    retryLimit: number = 0,
    parameters: P = [] as unknown as P
): Observable<K> {
    assertPositiveInteger(concurrencyLimit, 'concurrencyLimit');
    assertNonNegativeInteger(retryLimit, 'retryLimit');

    return from(elements).pipe(
        mergeMap(
            (element) =>
                defer(() => asyncOperation(element, ...parameters)).pipe(
                    retry(retryLimit),
                    catchError(() => EMPTY)
                ),
            concurrencyLimit
        )
    );
}
