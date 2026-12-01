import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';

const localeDir = path.resolve('src/i18n/configs');

const flattenKeys = (value: unknown, prefix = ''): string[] => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [prefix];

    return Object.entries(value).flatMap(([key, child]): string[] =>
        flattenKeys(child, prefix ? `${prefix}.${key}` : key)
    );
};

describe('media detail translations', () => {
    it('keeps the mediaDetails key set complete in every locale', () => {
        const expected = flattenKeys(
            JSON.parse(fs.readFileSync(path.join(localeDir, 'en.json'), 'utf8')).mediaDetails
        ).sort();

        for (const file of fs.readdirSync(localeDir)) {
            const locale = JSON.parse(fs.readFileSync(path.join(localeDir, file), 'utf8'));

            expect(flattenKeys(locale.mediaDetails).sort(), file).toEqual(expected);
        }
    });
});
