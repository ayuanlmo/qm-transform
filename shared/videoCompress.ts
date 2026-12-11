export const isValidCompressionRate = (value: unknown): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;

export const normalizeCompressionRate = (value: number): number => {
    if (!isValidCompressionRate(value))
        throw new Error('Compression rate must be a finite number between 0 and 100.');

    return Math.round(value);
};

export const compressionRateToCrf = (value: number): number => {
    const rate: number = normalizeCompressionRate(value);

    return Math.min(32, Math.max(18, Math.round(32 - 0.14 * rate)));
};
