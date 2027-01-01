/**
 * Validates that a numeric parameter is a positive integer (>= 1).
 */
export function assertPositiveInteger(value: number, name: string): number {
    if (!Number.isInteger(value) || value < 1) {
        throw new RangeError(`${name} must be a positive integer (>= 1), received ${value}`);
    }
    return value;
}

/**
 * Validates that a numeric parameter is a non-negative integer (>= 0).
 */
export function assertNonNegativeInteger(value: number, name: string): number {
    if (!Number.isInteger(value) || value < 0) {
        throw new RangeError(`${name} must be a non-negative integer (>= 0), received ${value}`);
    }
    return value;
}
