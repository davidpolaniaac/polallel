import { describe, expect, it, vi } from 'vitest';
import { type RetryFunctionOptions, retryFunction, retryPromise } from '../src/retry';

describe('retryPromise', () => {
    it('resolves on the first attempt and forwards all arguments', async () => {
        const fn = vi.fn(async (a: number, b: string) => `${b}:${a * 2}`);

        const result = await retryPromise(fn, [21, 'answer'], 2);

        expect(result).toBe('answer:42');
        expect(fn).toHaveBeenCalledTimes(1);
        expect(fn).toHaveBeenCalledWith(21, 'answer');
    });

    it('retries failing async operations until one succeeds', async () => {
        let attempts = 0;
        const fn = vi.fn(async (value: number) => {
            attempts++;
            if (attempts < 3) {
                throw new Error(`failed attempt ${attempts}`);
            }
            return value * 10;
        });

        const result = await retryPromise(fn, [5], 2);

        expect(result).toBe(50);
        expect(fn).toHaveBeenCalledTimes(3);
    });

    it('preserves the original Error instance and stack when retries are exhausted', async () => {
        const originalError = Object.assign(new Error('boom'), { code: 'E_CUSTOM' });
        const fn = vi.fn(async () => {
            throw originalError;
        });

        await expect(retryPromise(fn, [], 2)).rejects.toBe(originalError);
        expect(fn).toHaveBeenCalledTimes(3);
    });

    it('preserves non-Error rejections including null, undefined, and strings without TypeError', async () => {
        await expect(retryPromise(() => Promise.reject('plain string error'), [], 1)).rejects.toBe(
            'plain string error'
        );
        await expect(retryPromise(() => Promise.reject(null), [], 0)).rejects.toBeNull();
        await expect(retryPromise(() => Promise.reject(undefined), [], 0)).rejects.toBeUndefined();
    });

    it('retries synchronous throws made before returning a Promise', async () => {
        let calls = 0;
        const fn = (label: string): Promise<string> => {
            calls++;
            if (calls < 2) {
                throw new Error('sync boom');
            }
            return Promise.resolve(`ok:${label}`);
        };

        const result = await retryPromise(fn, ['sync'], 2);

        expect(result).toBe('ok:sync');
        expect(calls).toBe(2);
    });

    it('handles high retry counts iteratively without stack overflow', async () => {
        let calls = 0;
        const fn = async (): Promise<number> => {
            calls++;
            if (calls <= 200) {
                throw new Error('keep trying');
            }
            return calls;
        };

        const result = await retryPromise(fn, [], 200);

        expect(result).toBe(201);
        expect(calls).toBe(201);
    });

    it('throws RangeError for invalid retry counts', async () => {
        const fn = vi.fn(async () => 'ok');

        await expect(retryPromise(fn, [], -1)).rejects.toThrow(RangeError);
        await expect(retryPromise(fn, [], 1.5)).rejects.toThrow(RangeError);
        await expect(retryPromise(fn, [], Number.NaN)).rejects.toThrow(RangeError);
        await expect(retryPromise(fn, [], Number.POSITIVE_INFINITY)).rejects.toThrow(RangeError);
        expect(fn).not.toHaveBeenCalled();
    });
});

describe('retryFunction', () => {
    it('returns immediately on success and forwards arguments', () => {
        const fn = vi.fn((a: number, b: number) => a + b);

        const result = retryFunction(fn, [10, 15]);

        expect(result).toBe(25);
        expect(fn).toHaveBeenCalledTimes(1);
        expect(fn).toHaveBeenCalledWith(10, 15);
    });

    it('retries until success within retryCount', () => {
        let attempts = 0;
        const fn = vi.fn((x: string) => {
            attempts++;
            if (attempts < 3) {
                throw new Error('transient');
            }
            return x.toUpperCase();
        });

        const result = retryFunction(fn, ['polallel'], { retryCount: 2, continueOnError: false });

        expect(result).toBe('POLALLEL');
        expect(fn).toHaveBeenCalledTimes(3);
    });

    it('rethrows the original error when continueOnError is false or omitted', () => {
        const err = new Error('fatal');
        const fn = vi.fn(() => {
            throw err;
        });

        expect(() => retryFunction(fn, [], { retryCount: 2 })).toThrow(err);
        expect(fn).toHaveBeenCalledTimes(3);
    });

    it('returns undefined when continueOnError is true and all attempts fail', () => {
        const fn = vi.fn(() => {
            throw new Error('ignored');
        });

        const result = retryFunction(fn, [], { continueOnError: true, retryCount: 2 });

        expect(result).toBeUndefined();
        expect(fn).toHaveBeenCalledTimes(3);
    });

    it('does not mutate the caller retryOptions object across calls', () => {
        const sharedOptions: RetryFunctionOptions = { continueOnError: true, retryCount: 2 };
        const alwaysFails = vi.fn(() => {
            throw new Error('fail');
        });

        retryFunction(alwaysFails, [], sharedOptions);
        retryFunction(alwaysFails, [], sharedOptions);

        expect(sharedOptions).toEqual({ continueOnError: true, retryCount: 2 });
        expect(alwaysFails).toHaveBeenCalledTimes(6);
    });

    it('handles partial retryOptions objects safely', () => {
        const fn = vi.fn(() => {
            throw new Error('fail once');
        });

        expect(retryFunction(fn, [], { continueOnError: true })).toBeUndefined();
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it('throws RangeError for invalid retryCount values', () => {
        const fn = vi.fn(() => 1);

        expect(() => retryFunction(fn, [], { retryCount: -1 })).toThrow(RangeError);
        expect(() => retryFunction(fn, [], { retryCount: 0.5 })).toThrow(RangeError);
        expect(() => retryFunction(fn, [], { retryCount: Number.NaN })).toThrow(RangeError);
        expect(fn).not.toHaveBeenCalled();
    });
});
