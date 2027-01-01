import { firstValueFrom, toArray } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { rxAsyncParallel, rxAsyncParallelAll, rxParallel, rxParallelAll } from '../src/reactive';
import { delay } from './helpers';

describe('rxParallelAll', () => {
    it('is cold and does not execute asyncOperation until subscribed', async () => {
        const op = vi.fn(async (n: number) => n * 2);

        const source$ = rxParallelAll([1, 2, 3], op);
        expect(op).not.toHaveBeenCalled();

        const results = await firstValueFrom(source$.pipe(toArray()));
        expect(results.sort((a, b) => a - b)).toEqual([2, 4, 6]);
        expect(op).toHaveBeenCalledTimes(3);
    });

    it('actually re-invokes asyncOperation on retries (defer regression test)', async () => {
        const attempts = new Map<number, number>();

        const results = await firstValueFrom(
            rxParallelAll(
                [1, 2, 3],
                async (n) => {
                    const count = (attempts.get(n) ?? 0) + 1;
                    attempts.set(n, count);
                    if (n === 2 && count <= 2) {
                        throw new Error(`attempt ${count} failed`);
                    }
                    if (n === 3) {
                        throw new Error('always fails');
                    }
                    return n * 10;
                },
                2
            ).pipe(toArray())
        );

        expect(results.sort((a, b) => a - b)).toEqual([10, 20]);
        expect(attempts.get(1)).toBe(1);
        expect(attempts.get(2)).toBe(3);
        expect(attempts.get(3)).toBe(3);
    });

    it('retries synchronous throws inside asyncOperation and forwards parameters', async () => {
        let calls = 0;
        const op = (n: number, suffix: string): Promise<string> => {
            calls++;
            if (calls === 1) {
                throw new Error('sync throw');
            }
            return Promise.resolve(`${n}${suffix}`);
        };

        const results = await firstValueFrom(rxParallelAll([7], op, 1, ['!']).pipe(toArray()));
        expect(results).toEqual(['7!']);
        expect(calls).toBe(2);
    });

    it('validates retryLimit synchronously', () => {
        expect(() => rxParallelAll([1], async (n) => n, -1)).toThrow(RangeError);
        expect(() => rxParallelAll([1], async (n) => n, Number.NaN)).toThrow(RangeError);
    });
});

describe('rxParallel', () => {
    it('enforces concurrencyLimit and retries failed elements', async () => {
        let active = 0;
        let maxActive = 0;
        const attempts = new Map<number, number>();

        const results = await firstValueFrom(
            rxParallel(
                [1, 2, 3, 4, 5, 6],
                async (n, mult: number) => {
                    active++;
                    maxActive = Math.max(maxActive, active);
                    await delay(15);
                    active--;

                    const count = (attempts.get(n) ?? 0) + 1;
                    attempts.set(n, count);
                    if (n === 4 && count === 1) {
                        throw new Error('retry once');
                    }
                    if (n === 5) {
                        throw new Error('permanent failure');
                    }
                    return n * mult;
                },
                2,
                1,
                [10]
            ).pipe(toArray())
        );

        expect(maxActive).toBe(2);
        expect(results.sort((a, b) => a - b)).toEqual([10, 20, 30, 40, 60]);
        expect(attempts.get(4)).toBe(2);
        expect(attempts.get(5)).toBe(2);
    });

    it('stops starting queued elements when unsubscribed', async () => {
        const started: number[] = [];

        const subscription = rxParallel(
            [1, 2, 3, 4, 5],
            async (n) => {
                started.push(n);
                await delay(30);
                return n;
            },
            2
        ).subscribe();

        await delay(5);
        subscription.unsubscribe();
        await delay(50);

        expect(started).toEqual([1, 2]);
    });

    it('validates concurrencyLimit and retryLimit synchronously', () => {
        expect(() => rxParallel([1], async (n) => n, 0)).toThrow(RangeError);
        expect(() => rxParallel([1], async (n) => n, -2)).toThrow(RangeError);
        expect(() => rxParallel([1], async (n) => n, 1.5)).toThrow(RangeError);
        expect(() => rxParallel([1], async (n) => n, 2, -1)).toThrow(RangeError);
    });
});

describe('rxAsyncParallelAll and rxAsyncParallel', () => {
    it('rxAsyncParallelAll collects successful results into a Promise and handles empty arrays', async () => {
        const results = await rxAsyncParallelAll(
            [1, 2, 3],
            async (n, add: number) => {
                if (n === 2) {
                    throw new Error('skip');
                }
                return n + add;
            },
            0,
            [100]
        );

        expect(results.sort((a, b) => a - b)).toEqual([101, 103]);
        expect(await rxAsyncParallelAll([], async (n: number) => n)).toEqual([]);
    });

    it('rxAsyncParallel respects concurrencyLimit, retries, and handles empty arrays', async () => {
        let active = 0;
        let maxActive = 0;

        const results = await rxAsyncParallel(
            [1, 2, 3, 4],
            async (n) => {
                active++;
                maxActive = Math.max(maxActive, active);
                await delay(10);
                active--;
                return n * 2;
            },
            2,
            0
        );

        expect(maxActive).toBe(2);
        expect(results.sort((a, b) => a - b)).toEqual([2, 4, 6, 8]);
        expect(await rxAsyncParallel([], async (n: number) => n, 2)).toEqual([]);
        await expect(rxAsyncParallel([1], async (n) => n, 0)).rejects.toThrow(RangeError);
    });
});
