import { describe, expect, it, vi } from 'vitest';
import { parallel, parallelAll, parallelAllRequired, parallelBatches } from '../src/native';
import { delay } from './helpers';

describe('parallelAllRequired', () => {
    it('executes all operations in parallel, preserves order, and forwards parameters', async () => {
        const op = vi.fn(async (n: number, prefix: string, factor: number) => {
            await delay((4 - n) * 5);
            return `${prefix}-${n * factor}`;
        });

        const results = await parallelAllRequired([1, 2, 3], op, 0, ['item', 10]);

        expect(results).toEqual(['item-10', 'item-20', 'item-30']);
        expect(op).toHaveBeenCalledTimes(3);
    });

    it('retries failing items and succeeds when retries recover', async () => {
        const attempts = new Map<number, number>();
        const results = await parallelAllRequired(
            [1, 2, 3],
            async (n) => {
                const count = (attempts.get(n) ?? 0) + 1;
                attempts.set(n, count);
                if (n === 2 && count <= 2) {
                    throw new Error('temporary failure');
                }
                return n * 2;
            },
            2
        );

        expect(results).toEqual([2, 4, 6]);
        expect(attempts.get(2)).toBe(3);
    });

    it('rejects with the original Error object if any element fails after retries', async () => {
        const boom = new Error('element 2 failed');

        await expect(
            parallelAllRequired(
                [1, 2, 3],
                async (n) => {
                    if (n === 2) {
                        throw boom;
                    }
                    return n;
                },
                1
            )
        ).rejects.toBe(boom);
    });

    it('returns an empty array for empty input and validates retryLimit', async () => {
        const op = vi.fn(async (n: number) => n);

        expect(await parallelAllRequired([], op)).toEqual([]);
        expect(op).not.toHaveBeenCalled();
        await expect(parallelAllRequired([], op, -1)).rejects.toThrow(RangeError);
    });
});

describe('parallelAll', () => {
    it('omits failed items while preserving input order of fulfilled results', async () => {
        const results = await parallelAll([1, 2, 3, 4], async (n) => {
            await delay((5 - n) * 5);
            if (n % 2 === 0) {
                throw new Error(`failed ${n}`);
            }
            return n * 10;
        });

        expect(results).toEqual([10, 30]);
    });

    it('does not trigger UnhandledPromiseRejection when a later promise rejects before an earlier one resolves', async () => {
        const results = await parallelAll([1, 2, 3], async (n) => {
            if (n === 1) {
                await delay(40);
                return 'slow-ok';
            }
            if (n === 2) {
                await delay(5);
                throw new Error('fast-fail');
            }
            await delay(10);
            return 'fast-ok';
        });

        expect(results).toEqual(['slow-ok', 'fast-ok']);
    });

    it('preserves undefined and falsy fulfilled results', async () => {
        const values = [undefined, null, 0, false, ''] as const;
        const results = await parallelAll(values, async (v) => v);

        expect(results).toEqual([undefined, null, 0, false, '']);
    });

    it('retries failing operations and forwards extra parameters', async () => {
        let failures = 0;
        const results = await parallelAll(
            [1, 2],
            async (n, mult: number) => {
                if (n === 1 && failures === 0) {
                    failures++;
                    throw new Error('retry me');
                }
                return n * mult;
            },
            1,
            [5]
        );

        expect(results).toEqual([5, 10]);
    });

    it('returns an empty array for empty input and validates retryLimit', async () => {
        expect(await parallelAll([], async (x: number) => x)).toEqual([]);
        await expect(parallelAll([1], async (x) => x, Number.NaN)).rejects.toThrow(RangeError);
    });
});

describe('parallelBatches', () => {
    it('processes elements strictly batch by batch without overlap across batches', async () => {
        const events: string[] = [];

        const results = await parallelBatches(
            [1, 2, 3, 4, 5],
            async (n) => {
                events.push(`start:${n}`);
                await delay(15);
                events.push(`end:${n}`);
                return n * 2;
            },
            2
        );

        expect(results).toEqual([2, 4, 6, 8, 10]);
        // Batch 1 (1, 2) must fully end before Batch 2 (3, 4) starts
        const batch1LastEnd = Math.max(events.indexOf('end:1'), events.indexOf('end:2'));
        const batch2FirstStart = Math.min(events.indexOf('start:3'), events.indexOf('start:4'));
        const batch2LastEnd = Math.max(events.indexOf('end:3'), events.indexOf('end:4'));
        const batch3Start = events.indexOf('start:5');

        expect(batch1LastEnd).toBeLessThan(batch2FirstStart);
        expect(batch2LastEnd).toBeLessThan(batch3Start);
    });

    it('omits failures within a batch without aborting subsequent batches', async () => {
        const results = await parallelBatches(
            [1, 2, 3, 4],
            async (n, suffix: string) => {
                if (n === 2) {
                    throw new Error('bad item');
                }
                return `${n}${suffix}`;
            },
            2,
            0,
            ['!']
        );

        expect(results).toEqual(['1!', '3!', '4!']);
    });

    it('returns an empty array for empty input and validates limits to prevent infinite loops', async () => {
        const op = vi.fn(async (n: number) => n);

        expect(await parallelBatches([], op, 3)).toEqual([]);
        await expect(parallelBatches([1, 2], op, 0)).rejects.toThrow(RangeError);
        await expect(parallelBatches([1, 2], op, -2)).rejects.toThrow(RangeError);
        await expect(parallelBatches([1, 2], op, 1.5)).rejects.toThrow(RangeError);
        await expect(parallelBatches([1, 2], op, Number.NaN)).rejects.toThrow(RangeError);
        await expect(parallelBatches([1, 2], op, Number.POSITIVE_INFINITY)).rejects.toThrow(RangeError);
        await expect(parallelBatches([1, 2], op, 2, -1)).rejects.toThrow(RangeError);
        expect(op).not.toHaveBeenCalled();
    });
});

describe('parallel', () => {
    it('enforces concurrencyLimit across the worker pool', async () => {
        let active = 0;
        let maxActive = 0;

        const results = await parallel(
            [1, 2, 3, 4, 5, 6, 7, 8],
            async (n) => {
                active++;
                maxActive = Math.max(maxActive, active);
                await delay(15);
                active--;
                return n * 3;
            },
            3
        );

        expect(maxActive).toBe(3);
        expect(active).toBe(0);
        expect(results).toEqual([3, 6, 9, 12, 15, 18, 21, 24]);
    });

    it('avoids head-of-line blocking when one worker holds a slow item', async () => {
        const completionOrder: number[] = [];

        // Concurrency 2: item 1 is slow (90ms), item 2 is fast (10ms), item 3 is fast (10ms).
        // Worker 2 must pick up item 3 immediately after item 2 finishes, completing item 3 BEFORE item 1.
        const results = await parallel(
            [1, 2, 3],
            async (n) => {
                await delay(n === 1 ? 90 : 10);
                completionOrder.push(n);
                return n;
            },
            2
        );

        expect(completionOrder).toEqual([2, 3, 1]);
        expect(results).toEqual([1, 2, 3]);
    });

    it('preserves input order, preserves undefined values, omits failed items, and supports retries', async () => {
        let retried = 0;

        const results = await parallel(
            [0, 1, 2, 3],
            async (n, tag: string): Promise<string | undefined> => {
                await delay((4 - n) * 5);
                if (n === 0) {
                    return undefined;
                }
                if (n === 1) {
                    throw new Error('permanent');
                }
                if (n === 2 && retried === 0) {
                    retried++;
                    throw new Error('transient');
                }
                return `${tag}:${n}`;
            },
            2,
            1,
            ['ok']
        );

        expect(results).toEqual([undefined, 'ok:2', 'ok:3']);
    });

    it('handles large arrays without stack overflow and caps workers when concurrencyLimit exceeds length', async () => {
        const items = Array.from({ length: 1000 }, (_, i) => i);
        const results = await parallel(items, async (n) => n + 1, 10);

        expect(results).toHaveLength(1000);
        expect(results[0]).toBe(1);
        expect(results[999]).toBe(1000);

        const smallResults = await parallel([42], async (n) => n * 2, 500);
        expect(smallResults).toEqual([84]);
    });

    it('preserves v1.x explicit 2-generic TypeScript call compatibility', async () => {
        const results = await parallel<number, string>([1, 2], async (n, label: string) => `${label}${n}`, 2, 0, ['#']);
        expect(results).toEqual(['#1', '#2']);
    });

    it('returns an empty array for empty input and validates concurrencyLimit and retryLimit', async () => {
        const op = vi.fn(async (n: number) => n);

        expect(await parallel([], op, 5)).toEqual([]);
        await expect(parallel([1], op, 0)).rejects.toThrow(RangeError);
        await expect(parallel([1], op, -1)).rejects.toThrow(RangeError);
        await expect(parallel([1], op, 2.5)).rejects.toThrow(RangeError);
        await expect(parallel([1], op, Number.NaN)).rejects.toThrow(RangeError);
        await expect(parallel([1], op, Number.POSITIVE_INFINITY)).rejects.toThrow(RangeError);
        await expect(parallel([1], op, 2, -1)).rejects.toThrow(RangeError);
        expect(op).not.toHaveBeenCalled();
    });
});
