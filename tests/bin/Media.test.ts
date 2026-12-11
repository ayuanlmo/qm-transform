import path from 'node:path';
import type {FfprobeData, FfprobeStream} from 'fluent-ffmpeg';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import Media from '../../bin/Media';

const mocks = vi.hoisted(() => ({
    existsSync: vi.fn(),
    getLocalConfigAsMain: vi.fn(),
    v4: vi.fn()
}));

vi.mock('node:fs', () => ({existsSync: mocks.existsSync}));
vi.mock('../../bin/Conf', () => ({getLocalConfigAsMain: mocks.getLocalConfigAsMain}));
vi.mock('uuid', () => ({v4: mocks.v4}));

const probe = (streams: Partial<FfprobeStream>[], format: Partial<FfprobeData['format']> = {}): FfprobeData =>
    ({streams, format} as FfprobeData);

beforeEach(() => {
    mocks.existsSync.mockReset().mockReturnValue(false);
    mocks.getLocalConfigAsMain.mockReset().mockReturnValue(null);
    mocks.v4.mockReset().mockReturnValue('fixed-id');
});

afterEach(() => {
    vi.useRealTimers();
});

describe('Media.targetIs', () => {
    it('rejects empty probes and streams without media types', () => {
        expect(Media.targetIs(probe([]), 'video')).toBe(false);
        expect(Media.targetIs(probe([]), 'audio')).toBe(false);
        expect(Media.targetIs(probe([{codec_type: 'data'}]), 'video')).toBe(false);
        expect(Media.targetIs(probe([{codec_type: 'data'}]), 'audio')).toBe(false);
    });

    it('recognizes audio-only and video-only media', () => {
        const audio = probe([{codec_type: 'audio', codec_name: 'aac'}]);
        const video = probe([{codec_type: 'video', codec_name: 'h264'}]);

        expect(Media.targetIs(audio, 'audio')).toBe(true);
        expect(Media.targetIs(audio, 'video')).toBe(false);
        expect(Media.targetIs(video, 'video')).toBe(true);
        expect(Media.targetIs(video, 'audio')).toBe(false);
    });

    it('does not treat a real video track as an audio file even when audio exists', () => {
        const target = probe([
            {codec_type: 'video', codec_name: 'h264'},
            {codec_type: 'audio', codec_name: 'aac'}
        ]);

        expect(Media.targetIs(target, 'video')).toBe(true);
        expect(Media.targetIs(target, 'audio')).toBe(false);
    });

    it('treats attached MJPEG and PNG covers as image tracks', () => {
        for (const codec of ['mjpeg', 'png']) {
            const target = probe([
                {codec_type: 'video', codec_name: codec},
                {codec_type: 'audio', codec_name: 'aac'}
            ]);

            expect(Media.targetIs(target, 'video')).toBe(false);
            expect(Media.targetIs(target, 'audio')).toBe(true);
        }
    });
});

describe('Media codec detection', () => {
    it('detects H.264 and HEVC only from real video streams', () => {
        const h264 = probe([{codec_type: 'video', codec_name: 'h264'}]);
        const h265 = probe([{codec_type: 'video', codec_name: 'hevc'}]);
        const coverOnly = probe([{codec_type: 'video', codec_name: 'h264'}, {
            codec_type: 'video',
            codec_name: 'mjpeg'
        }]);

        expect(Media.isH264(h264)).toBe(true);
        expect(Media.isH264(h265)).toBe(false);
        expect(Media.isH265(h265)).toBe(true);
        expect(Media.isH265(h264)).toBe(false);
        expect(Media.isH264(coverOnly)).toBe(true);
        expect(Media.isH265(probe([{codec_type: 'audio', codec_name: 'hevc'}]))).toBe(false);
    });
});

describe('Media.mediaFormat', () => {
    it('prefers the first supported container token from ffprobe', () => {
        expect(Media.mediaFormat(probe(
            [{codec_type: 'video', codec_name: 'h264'}],
            {format_name: 'MOV,MP4,M4A,3GP,3G2,MJ2'}
        ))).toBe('mov');
        expect(Media.mediaFormat(probe([], {format_name: 'matroska,webm'}))).toBe('mkv');
        expect(Media.mediaFormat(probe([], {format_name: 'mpegts'}))).toBe('ts');
        expect(Media.mediaFormat(probe([
            {codec_type: 'video', codec_name: 'theora', codec_long_name: 'Theora'}
        ], {format_name: 'ogg'}))).toBe('ogv');
    });

    it('falls back to recognized video and audio codec names', () => {
        expect(Media.mediaFormat(probe([
            {codec_type: 'video', codec_name: 'vp9', codec_long_name: 'On2 VP9'}
        ]))).toBe('webm');
        expect(Media.mediaFormat(probe([
            {codec_type: 'audio', codec_name: 'mp3', codec_long_name: 'MP3 (MPEG audio layer 3)'}
        ]))).toBe('mp3');
    });

    it('prefers stable codec_name values and accepts current codec_long_name text', () => {
        expect(Media.mediaFormat(probe([
            {codec_type: 'video', codec_name: 'hevc', codec_long_name: 'H.265 / HEVC (High Efficiency Video Coding)'}
        ]))).toBe('mp4');
        expect(Media.mediaFormat(probe([
            {codec_type: 'video', codec_name: 'vp8', codec_long_name: 'On2 VP8'}
        ]))).toBe('webm');
        expect(Media.mediaFormat(probe([
            {codec_type: 'audio', codec_name: 'alac', codec_long_name: 'Apple Lossless Audio Codec'}
        ]))).toBe('m4a');
    });

    it('continues to the filename fallback when a codec has no reliable container mapping', () => {
        expect(Media.mediaFormat(probe([
            {codec_type: 'video', codec_name: 'rawvideo', codec_long_name: 'raw video'}
        ], {filename: '/out/capture.AVI'}))).toBe('avi');
    });

    it('uses a known filename extension when container and codec are unavailable', () => {
        expect(Media.mediaFormat(probe([], {filename: '/out/SONG.FLAC'}))).toBe('flac');
    });

    it('returns unknown when no supported format can be inferred', () => {
        expect(Media.mediaFormat(probe([]))).toBe('unknown');
        expect(Media.mediaFormat(probe([], {filename: '/out/file.bin'}))).toBe('unknown');
    });
});

describe('Media.getCustomMediaFileName', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-11-26T12:00:00Z'));
    });

    it('expands name, time, extension and random placeholders in their documented positions', () => {
        const output = Media.getCustomMediaFileName('/input/holiday.mkv', '{name}-{time}-{random}', 'mp4');

        expect(output).toMatch(/^holiday-\d{8}-fixed\.mp4$/);
    });

    it('expands repeated placeholders and accepts an extension placeholder', () => {
        expect(Media.getCustomMediaFileName('/input/holiday.mkv', '{name}_{name}{ext}', 'webm'))
            .toBe('holiday_holiday.webm');
    });

    it('uses the source extension in the extension placeholder when no target is supplied', () => {
        expect(Media.getCustomMediaFileName('/input/holiday.mkv', '{name}-converted{ext}')).toBe('holiday-converted.mkv');
    });
});

describe('Media.buildOutputPath', () => {
    const outputDir = path.resolve('/virtual/output');

    it('does not duplicate an existing target extension', () => {
        expect(Media.buildOutputPath(outputDir, 'movie.mp4', 'MP4')).toBe(path.join(outputDir, 'movie.mp4'));
    });

    it('replaces a different extension in the base name', () => {
        expect(Media.buildOutputPath(outputDir, 'movie.mkv', 'mp4')).toBe(path.join(outputDir, 'movie.mp4'));
    });

    it('appends a missing extension and replaces an existing dotted suffix', () => {
        expect(Media.buildOutputPath(outputDir, 'movie', 'mp4')).toBe(path.join(outputDir, 'movie.mp4'));
        expect(Media.buildOutputPath(outputDir, 'movie.final', 'mkv')).toBe(path.join(outputDir, 'movie.mkv'));
    });
});

describe('Media.buildCompressionOutputPath', () => {
    const outputDir = path.resolve('/virtual/output');
    const source = path.resolve('/input/movie.mp4');
    const candidate = path.join(outputDir, 'movie.mp4');
    const compressed = path.join(outputDir, 'movie-compressed.mp4');

    beforeEach(() => {
        mocks.existsSync.mockReturnValue(false);
    });

    it('uses the ordinary output path when it is available', () => {
        expect(Media.buildCompressionOutputPath(source, outputDir, 'movie', 'mp4')).toBe(candidate);
    });

    it('never overwrites the source file', () => {
        expect(Media.buildCompressionOutputPath(candidate, outputDir, 'movie', 'mp4')).toBe(compressed);
    });

    it('skips an output file that already exists', () => {
        mocks.existsSync.mockImplementation((file: string) => path.resolve(file) === candidate);

        expect(Media.buildCompressionOutputPath(source, outputDir, 'movie', 'mp4')).toBe(compressed);
    });

    it('skips paths reserved by other registered tasks', () => {
        const reserved = new Set([candidate]);

        expect(Media.buildCompressionOutputPath(source, outputDir, 'movie', 'mp4', reserved)).toBe(compressed);
    });

    it('increments the suffix until source, existing and reserved collisions are avoided', () => {
        const reserved = new Set([candidate, compressed, path.join(outputDir, 'movie-compressed-1.mp4')]);

        mocks.existsSync.mockImplementation((file: string) =>
            path.resolve(file) === candidate || path.resolve(file) === compressed
        );

        expect(Media.buildCompressionOutputPath(source, outputDir, 'movie', 'mp4', reserved))
            .toBe(path.join(outputDir, 'movie-compressed-2.mp4'));
    });

    it('derives the collision suffix after normalizing a mismatched base extension', () => {
        mocks.existsSync.mockImplementation((file: string) => path.resolve(file) === candidate);

        expect(Media.buildCompressionOutputPath(source, outputDir, 'movie.mkv', 'mp4'))
            .toBe(compressed);
    });
});
