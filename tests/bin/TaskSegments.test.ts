import {EventEmitter} from 'node:events';
import type {ChildProcess} from 'node:child_process';
import path from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
    discardFile,
    mergeSegment,
    parseTimemark,
    partPathFor,
    probeDurationSeconds,
    supportsCheckpointResume,
    toSeconds
} from '../../bin/TaskSegments';

const mocks = vi.hoisted(() => ({
    spawn: vi.fn(),
    existsSync: vi.fn(),
    renameSync: vi.fn(),
    unlinkSync: vi.fn(),
    writeFileSync: vi.fn(),
    v4: vi.fn(),
    logger: {warn: vi.fn(), info: vi.fn(), error: vi.fn()}
}));

vi.mock('node:child_process', () => ({spawn: mocks.spawn}));
vi.mock('node:fs', () => ({
    existsSync: mocks.existsSync,
    renameSync: mocks.renameSync,
    unlinkSync: mocks.unlinkSync,
    writeFileSync: mocks.writeFileSync
}));
vi.mock('uuid', () => ({v4: mocks.v4}));
vi.mock('../../lib/Dir', () => ({appTempDir: '/virtual/qm-temp'}));
vi.mock('../../bin/Ffmpeg', () => ({
    ffmpegPath: '/virtual/ffmpeg',
    ffprobePath: '/virtual/ffprobe'
}));
vi.mock('../../lib/Logger', () => ({default: mocks.logger}));

class FakeChildProcess extends EventEmitter {
    public readonly stdout = new EventEmitter();
    public readonly stderr = new EventEmitter();
    public readonly kill = vi.fn(() => true);

    public asChildProcess(): ChildProcess {
        return this as unknown as ChildProcess;
    }
}

beforeEach(() => {
    mocks.spawn.mockReset();
    mocks.existsSync.mockReset().mockReturnValue(false);
    mocks.renameSync.mockReset();
    mocks.unlinkSync.mockReset();
    mocks.writeFileSync.mockReset();
    mocks.v4.mockReset().mockReturnValue('fixed-id');
    vi.clearAllMocks();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('TaskSegments checkpoint helpers', () => {
    it('accepts stitchable audio and video containers case-insensitively', () => {
        for (const extension of ['mp4', 'MKV', '.mov', 'webm', 'ts', 'm4a', 'mp3', 'wav', 'flac', 'opus']) {
            expect(supportsCheckpointResume(`/out/movie${extension.startsWith('.') ? extension : `.${extension}`}`, 10)).toBe(true);
        }
    });

    it('rejects unknown or non-positive durations', () => {
        for (const duration of [0, -1, Number.NaN]) {
            expect(supportsCheckpointResume('/out/movie.mp4', duration)).toBe(false);
        }
    });

    it('rejects containers that cannot be safely concatenated', () => {
        for (const extension of ['m3u8', 'avi', 'flv', 'wmv', 'txt', '']) {
            expect(supportsCheckpointResume(`/out/movie.${extension}`, 10)).toBe(false);
        }
    });

    it('creates padded part paths without changing the output extension', () => {
        expect(partPathFor('/out/movie.mp4', 1)).toBe('/out/movie.qmpart01.mp4');
        expect(partPathFor('/out/movie.MKV', 12)).toBe('/out/movie.qmpart12.MKV');
        expect(partPathFor('/out/movie', 3)).toBe('/out/movie.qmpart03');
    });

    it('keeps dots in the output stem when deriving a part path', () => {
        expect(partPathFor('/out/movie.final.mp4', 2)).toBe('/out/movie.final.qmpart02.mp4');
    });
});

describe('TaskSegments value parsing', () => {
    it('normalizes ffprobe durations from numbers and strings', () => {
        expect(toSeconds(12.75)).toBe(12.75);
        expect(toSeconds(' 42.5\n')).toBe(42.5);
        expect(toSeconds('12.75seconds')).toBe(12.75);
    });

    it('normalizes invalid and non-positive durations to zero', () => {
        for (const value of [undefined, null, '', 'N/A', '0', -2, Number.NaN, Number.POSITIVE_INFINITY, {}]) {
            expect(toSeconds(value)).toBe(0);
        }
    });

    it('parses hour, minute, second and fractional timemarks', () => {
        expect(parseTimemark('01:02:03.45')).toBe(3723.45);
        expect(parseTimemark(' 0:2:3,5 ')).toBe(123.5);
        expect(parseTimemark('00:00:00')).toBe(0);
    });

    it('rejects missing and malformed timemarks', () => {
        for (const value of [undefined, '', 'N/A', '1:2', '-01:00:00', '01:00:00.1234']) {
            expect(parseTimemark(value)).toBeUndefined();
        }
    });
});

describe('TaskSegments child-process boundaries', () => {
    it('does not probe a missing part file', async () => {
        await expect(probeDurationSeconds('/missing.mp4')).resolves.toBe(0);
        expect(mocks.spawn).not.toHaveBeenCalled();
    });

    it('probes duration through the bundled ffprobe path', async () => {
        const child = new FakeChildProcess();

        mocks.existsSync.mockReturnValue(true);
        mocks.spawn.mockReturnValue(child.asChildProcess());
        const result = probeDurationSeconds('/out/movie.qmpart01.mp4');

        child.stdout.emit('data', Buffer.from(' 12.75\n'));
        child.emit('close', 0);

        await expect(result).resolves.toBe(12.75);
        expect(mocks.spawn).toHaveBeenCalledWith('/virtual/ffprobe', [
            '-v', 'error',
            '-show_entries', 'format=duration',
            '-of', 'default=noprint_wrappers=1:nokey=1',
            '/out/movie.qmpart01.mp4'
        ], {windowsHide: true});
    });

    it('returns zero for unsuccessful or malformed probes', async () => {
        mocks.existsSync.mockReturnValue(true);
        const failed = new FakeChildProcess();
        const malformed = new FakeChildProcess();

        mocks.spawn.mockReturnValueOnce(failed.asChildProcess()).mockReturnValueOnce(malformed.asChildProcess());
        const failedResult = probeDurationSeconds('/out/failed.mp4');
        const malformedResult = probeDurationSeconds('/out/malformed.mp4');

        failed.emit('close', 1);
        malformed.stdout.emit('data', Buffer.from('N/A'));
        malformed.emit('close', 0);

        await expect(failedResult).resolves.toBe(0);
        await expect(malformedResult).resolves.toBe(0);
    });

    it('settles a probe when the child emits an error', async () => {
        const child = new FakeChildProcess();

        mocks.existsSync.mockReturnValue(true);
        mocks.spawn.mockReturnValue(child.asChildProcess());
        const result = probeDurationSeconds('/out/movie.mp4');

        child.emit('error', new Error('spawn failed'));

        await expect(result).resolves.toBe(0);
        expect(mocks.logger.warn).toHaveBeenCalledWith(expect.stringContaining('spawn failed'));
    });

    it('kills a timed-out probe and treats its duration as unusable', async () => {
        vi.useFakeTimers();
        const child = new FakeChildProcess();

        mocks.existsSync.mockReturnValue(true);
        mocks.spawn.mockReturnValue(child.asChildProcess());
        const result = probeDurationSeconds('/out/hung.mp4');

        await vi.advanceTimersByTimeAsync(30_000);

        await expect(result).resolves.toBe(0);
        expect(child.kill).toHaveBeenCalledWith('SIGKILL');
        expect(mocks.logger.warn).toHaveBeenCalledWith(expect.stringContaining('timed out'));
    });

    it('merges through a quoted concat list and atomically renames the temporary output', async () => {
        const child = new FakeChildProcess();
        const prefix = "C:\\media\\it's.mp4";
        const part = "C:\\media\\it's.qmpart01.mp4";
        const output = "C:\\media\\it's.mp4";
        const listPath = path.resolve('/virtual/qm-temp', 'fixed-id.concat.txt');
        const temporary = "C:\\media\\it's.qmmerge.mp4";

        mocks.spawn.mockReturnValue(child.asChildProcess());
        mocks.existsSync.mockReturnValue(true);
        const result = mergeSegment(prefix, part, output);

        child.emit('close', 0);
        await result;

        expect(mocks.writeFileSync).toHaveBeenCalledWith(
            listPath,
            "file 'C:/media/it'\\''s.mp4'\nfile 'C:/media/it'\\''s.qmpart01.mp4'"
        );
        expect(mocks.spawn).toHaveBeenCalledWith('/virtual/ffmpeg', [
            '-hide_banner', '-y',
            '-f', 'concat', '-safe', '0', '-i', listPath,
            '-c', 'copy', temporary
        ], {windowsHide: true});
        expect(mocks.renameSync).toHaveBeenCalledWith(temporary, output);
        expect(mocks.unlinkSync).toHaveBeenCalledWith(part);
        expect(mocks.unlinkSync).toHaveBeenCalledWith(listPath);
    });

    it('rejects missing input segments before spawning ffmpeg', async () => {
        mocks.existsSync.mockReturnValue(false);

        await expect(mergeSegment('/missing/prefix.mp4', '/missing/part.mp4', '/out/movie.mp4'))
            .rejects.toThrow('missing');
        expect(mocks.writeFileSync).not.toHaveBeenCalled();
        expect(mocks.spawn).not.toHaveBeenCalled();
    });

    it('rejects a failed merge without replacing the previous output', async () => {
        const child = new FakeChildProcess();

        mocks.spawn.mockReturnValue(child.asChildProcess());
        mocks.existsSync.mockReturnValue(true);
        const result = mergeSegment('/out/movie.mp4', '/out/part.mp4', '/out/movie.mp4');

        child.stderr.emit('data', Buffer.from('first diagnostic\nInvalid data found when processing input'));
        child.emit('close', 1);

        await expect(result).rejects.toThrow('Invalid data found when processing input');
        expect(mocks.renameSync).not.toHaveBeenCalled();
    });

    it('rejects when ffmpeg succeeds but produces no merge output', async () => {
        const child = new FakeChildProcess();

        mocks.spawn.mockReturnValue(child.asChildProcess());
        mocks.existsSync.mockImplementation((file: string) => !file.endsWith('.qmmerge.mp4'));
        const result = mergeSegment('/out/movie.mp4', '/out/part.mp4', '/out/movie.mp4');

        child.emit('close', 0);

        await expect(result).rejects.toThrow();
        expect(mocks.renameSync).not.toHaveBeenCalled();
    });

    it('cleans the concat list when spawning throws', async () => {
        mocks.spawn.mockImplementation(() => {
            throw new Error('binary unavailable');
        });
        mocks.existsSync.mockReturnValue(true);

        await expect(mergeSegment('/out/movie.mp4', '/out/part.mp4', '/out/movie.mp4'))
            .rejects.toThrow('binary unavailable');
        expect(mocks.unlinkSync).toHaveBeenCalledWith(path.resolve('/virtual/qm-temp', 'fixed-id.concat.txt'));
        expect(mocks.renameSync).not.toHaveBeenCalled();
    });
});

describe('TaskSegments discardFile', () => {
    it('ignores empty paths and files that do not exist', () => {
        discardFile(undefined);
        discardFile('/missing.mp4');

        expect(mocks.unlinkSync).not.toHaveBeenCalled();
    });

    it('deletes existing files and logs deletion failures without throwing', () => {
        mocks.existsSync.mockReturnValue(true);
        mocks.unlinkSync.mockImplementation(() => {
            throw new Error('file locked');
        });

        expect(() => discardFile('/out/locked.mp4')).not.toThrow();
        expect(mocks.unlinkSync).toHaveBeenCalledWith('/out/locked.mp4');
        expect(mocks.logger.warn).toHaveBeenCalledWith(expect.stringContaining('file locked'));
    });
});
