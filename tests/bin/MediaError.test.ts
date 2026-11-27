import {accessSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import type * as Fs from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {classifyProbeStderr, distillStderr, MediaProbeError, validateMediaFile} from '../../bin/MediaError';

vi.mock('node:fs', async (importOriginal) => {
    const actual = await importOriginal<typeof Fs>();

    return {...actual, accessSync: vi.fn(actual.accessSync)};
});

let tempDir: string = '';
let realAccessSync: typeof accessSync | null = null;

beforeEach(async () => {
    const realFs = await vi.importActual<typeof Fs>('node:fs');

    realAccessSync = realFs.accessSync;
    tempDir = mkdtempSync(path.join(tmpdir(), 'qm-transform-media-error-'));
    vi.mocked(accessSync).mockReset().mockImplementation(realAccessSync);
});

afterEach(() => {
    rmSync(tempDir, {recursive: true, force: true});
    vi.mocked(accessSync).mockReset();
});

describe('distillStderr', () => {
    it('removes banners, context labels and absolute path prefixes', () => {
        const raw = [
            'ffprobe version 7.1 Copyright (c) 2000-2024',
            'built with gcc 14.2.0',
            '[mov,mp4 @ 0x7ff8] moov atom not found',
            'C:\\media\\broken.mp4: Invalid data found when processing input',
            '/media/broken.mp4: Permission denied',
            ''
        ].join('\r\n');

        expect(distillStderr(raw)).toBe('Invalid data found when processing input | Permission denied');
    });

    it('keeps only the final two diagnostic lines', () => {
        expect(distillStderr('first\nsecond\nthird\nfourth')).toBe('third | fourth');
    });

    it('returns a stable fallback for empty or banner-only output', () => {
        expect(distillStderr('')).toBe('Unknown error');
        expect(distillStderr('ffmpeg version 7.1\nconfiguration: --enable-gpl')).toBe('Unknown error');
    });
});

describe('classifyProbeStderr', () => {
    it.each([
        ['/missing.mp4: No such file or directory', 'media-file-not-found'],
        ['Permission denied', 'media-file-unreadable'],
        ['Unable to open input file', 'media-file-unreadable'],
        ['moov atom not found', 'media-probe-invalid'],
        ['Invalid data found when processing input', 'media-probe-invalid'],
        ['Invalid argument', 'media-probe-invalid'],
        ['Output does not contain any stream', 'media-probe-invalid'],
        ['Decoder failed', 'media-info-error']
    ])('classifies %s as %s', (stderr, expected) => {
        expect(classifyProbeStderr(stderr)).toBe(expected);
    });

    it('matches diagnostic phrases case-insensitively', () => {
        expect(classifyProbeStderr('MOOV ATOM NOT FOUND')).toBe('media-probe-invalid');
    });
});

describe('validateMediaFile', () => {
    it('reports empty paths and missing files', () => {
        expect(validateMediaFile('')).toBe('media-file-not-found');
        expect(validateMediaFile(path.join(tempDir, 'missing.mp4'))).toBe('media-file-not-found');
    });

    it('rejects directories as missing media files', () => {
        expect(validateMediaFile(tempDir)).toBe('media-file-not-found');
    });

    it('distinguishes an empty file from a readable media file', () => {
        const empty = path.join(tempDir, 'empty.mp4');
        const readable = path.join(tempDir, 'readable.mp4');

        writeFileSync(empty, '');
        writeFileSync(readable, 'media-data');

        expect(validateMediaFile(empty)).toBe('media-file-empty');
        expect(validateMediaFile(readable)).toBeNull();
    });

    it('reports a readable-metadata file as unreadable when access is denied', () => {
        const locked = path.join(tempDir, 'locked.mp4');

        writeFileSync(locked, 'media-data');
        vi.mocked(accessSync).mockImplementationOnce(() => {
            throw new Error('EACCES');
        });

        expect(validateMediaFile(locked)).toBe('media-file-unreadable');
    });
});

describe('MediaProbeError', () => {
    it('retains the public code, file and log-only detail', () => {
        const error = new MediaProbeError('media-probe-invalid', '/out/broken.mp4', 'Invalid media.', 'full stderr');

        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe('MediaProbeError');
        expect(error.code).toBe('media-probe-invalid');
        expect(error.mediaFile).toBe('/out/broken.mp4');
        expect(error.message).toBe('Invalid media.');
        expect(error.detail).toBe('full stderr');
    });
});
