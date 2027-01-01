import { assertNonNegativeInteger } from './utils/validation';

export interface RetryFunctionOptions {
    continueOnError?: boolean;
    retryCount?: number;
}

/**
 * Executes an asynchronous function and retries it on failure up to `retries` times.
 * Preserves the original thrown/rejected error if all attempts fail.
 *
 * @param fn Asynchronous function to execute.
 * @param args Arguments to forward to `fn`.
 * @param retries Maximum number of retries after the initial attempt (default: `0`).
 * @returns Promise resolving with the result of `fn`.
 */
export async function retryPromise<TArgs extends unknown[], TResult>(
    fn: (...args: TArgs) => Promise<TResult> | TResult,
    args: TArgs,
    retries: number = 0
): Promise<TResult> {
    const maxRetries = assertNonNegativeInteger(retries, 'retries');
    let lastError: unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fn(...args);
        } catch (err: unknown) {
            lastError = err;
        }
    }

    throw lastError;
}

/**
 * Executes a synchronous function and retries it on failure according to `retryOptions`.
 * Does not mutate the provided `retryOptions` object.
 *
 * @param func Synchronous function to execute.
 * @param args Arguments to forward to `func`.
 * @param retryOptions Retry configuration (`continueOnError` defaults to `false`, `retryCount` defaults to `0`).
 * @returns The return value of `func`, or `undefined` if all attempts fail and `continueOnError` is `true`.
 */
export function retryFunction<TArgs extends unknown[], TResult>(
    func: (...args: TArgs) => TResult,
    args: TArgs,
    retryOptions?: { continueOnError?: false; retryCount?: number }
): TResult;
export function retryFunction<TArgs extends unknown[], TResult>(
    func: (...args: TArgs) => TResult,
    args: TArgs,
    retryOptions: { continueOnError: true; retryCount?: number }
): TResult | undefined;
export function retryFunction<TArgs extends unknown[], TResult>(
    func: (...args: TArgs) => TResult,
    args: TArgs,
    retryOptions?: RetryFunctionOptions
): TResult | undefined;
export function retryFunction<TArgs extends unknown[], TResult>(
    func: (...args: TArgs) => TResult,
    args: TArgs,
    retryOptions?: RetryFunctionOptions
): TResult | undefined {
    const { continueOnError = false, retryCount = 0 } = retryOptions ?? {};
    const maxRetries = assertNonNegativeInteger(retryCount, 'retryCount');
    let lastError: unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return func(...args);
        } catch (err: unknown) {
            lastError = err;
        }
    }

    if (continueOnError) {
        return undefined;
    }

    throw lastError;
}
