import {execFile} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readdirSync, rmSync} from 'node:fs';
import path from 'node:path';
import {promisify} from 'node:util';
import {afterAll, beforeAll, describe, expect, it, vi} from 'vitest';
import bundledFfmpegPath from 'ffmpeg-static';
import {mergeSegment, probeDurationSeconds} from '../../bin/TaskSegments';

const paths = vi.hoisted(() => ({
    root: `${process.env.TEMP || process.env.TMPDIR || (process.platform === 'win32' ? 'C:\\Windows\\Temp' : '/tmp')}/qm-transform-integration-${process.pid}-${Date.now()}`
}));

vi.mock('../../lib/Dir', () => ({appTempDir: paths.root}));
vi.mock('../../bin/Ffmpeg', async () => ({
    ffmpegPath: (await import('ffmpeg-static')).default,
    ffprobePath: (await import('ffprobe-static')).path
}));
vi.mock('../../lib/Logger', () => ({
    default: {warn: vi.fn(), info: vi.fn(), error: vi.fn()}
}));

const run = promisify(execFile);

if (!bundledFfmpegPath)
    throw new Error('ffmpeg-static binary is unavailable');

const ffmpegPath: string = bundledFfmpegPath;
const first = path.join(paths.root, 'first.mp4');
const second = path.join(paths.root, 'second.mp4');
const merged = path.join(paths.root, 'merged.mp4');

const createSample = async (output: string, color: string, frequency: number): Promise<void> => {
    await run(ffmpegPath, [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'lavfi', '-i', `color=c=${color}:s=160x90:r=10:d=1`,
        '-f', 'lavfi', '-i', `sine=frequency=${frequency}:sample_rate=44100:duration=1`,
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-shortest', output
    ]);
};

describe('TaskSegments real media integration', () => {
    beforeAll(async () => {
        expect(ffmpegPath).toBeTruthy();
        mkdirSync(paths.root, {recursive: true});
        await createSample(first, 'red', 440);
        await createSample(second, 'blue', 880);
    });

    afterAll(() => {
        rmSync(paths.root, {recursive: true, force: true});
    });

    it('probes durations from files produced by the bundled ffprobe', async () => {
        const firstDuration = await probeDurationSeconds(first);
        const secondDuration = await probeDurationSeconds(second);

        expect(firstDuration).toBeGreaterThan(0.8);
        expect(firstDuration).toBeLessThan(1.3);
        expect(secondDuration).toBeGreaterThan(0.8);
        expect(secondDuration).toBeLessThan(1.3);
    });

    it('merges two real segments and removes the consumed part', async () => {
        await mergeSegment(first, second, merged);

        expect(existsSync(merged)).toBe(true);
        expect(existsSync(second)).toBe(false);
        const mergedDuration = await probeDurationSeconds(merged);

        expect(mergedDuration).toBeGreaterThan(1.8);
        expect(mergedDuration).toBeLessThan(2.3);
        expect(readdirSync(paths.root).filter((file) => file.endsWith('.concat.txt'))).toEqual([]);
    });

    it('preserves the completed prefix when a later segment is invalid', async () => {
        const output = path.join(paths.root, 'preserved.mp4');
        const invalidPart = path.join(paths.root, 'invalid.mp4');

        copyFileSync(first, output);

        await expect(mergeSegment(output, invalidPart, output)).rejects.toThrow();
        expect(existsSync(output)).toBe(true);
        expect(await probeDurationSeconds(output)).toBeGreaterThan(0.8);
    });
});
