import {describe, expect, it} from 'vitest';
import {compressionRateToCrf, isValidCompressionRate, normalizeCompressionRate} from '../../shared/videoCompress';

describe('videoCompress', () => {
    it('accepts only finite rates from 0 to 100', () => {
        expect(isValidCompressionRate(0)).toBe(true);
        expect(isValidCompressionRate(100)).toBe(true);
        expect(isValidCompressionRate(50.5)).toBe(true);

        for (const value of [-1, 101, Number.NaN, Number.POSITIVE_INFINITY, '50', null]) {
            expect(isValidCompressionRate(value)).toBe(false);
        }
    });

    it('normalizes valid rates by rounding', () => {
        expect(normalizeCompressionRate(12.4)).toBe(12);
        expect(normalizeCompressionRate(12.5)).toBe(13);
        expect(() => normalizeCompressionRate(Number.NaN)).toThrow();
    });

    it('maps rate endpoints to the expected CRF values', () => {
        expect(compressionRateToCrf(0)).toBe(32);
        expect(compressionRateToCrf(50)).toBe(25);
        expect(compressionRateToCrf(100)).toBe(18);
    });

    it('never increases CRF as the compression rate increases', () => {
        let previous = compressionRateToCrf(0);

        for (let rate = 1; rate <= 100; rate += 1) {
            const current = compressionRateToCrf(rate);

            expect(current).toBeLessThanOrEqual(previous);
            previous = current;
        }
    });
});
