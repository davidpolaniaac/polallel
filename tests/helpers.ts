declare function setTimeout(callback: () => void, ms?: number): unknown;

export function delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}
