import {EventEmitter} from 'node:events';
import type {ChildProcess} from 'node:child_process';
import type {IpcMainEvent} from 'electron';
import path from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
    existsSync: vi.fn(),
    discardFile: vi.fn(),
    mergeSegment: vi.fn(),
    parseTimemark: vi.fn(),
    partPathFor: vi.fn(),
    probeDurationSeconds: vi.fn(),
    supportsCheckpointResume: vi.fn(),
    logger: {warn: vi.fn(), info: vi.fn(), error: vi.fn()}
}));

vi.mock('node:fs', () => ({existsSync: mocks.existsSync}));
vi.mock('electron', () => ({}));
vi.mock('../../lib/Logger', () => ({default: mocks.logger}));
vi.mock('../../bin/TaskSegments', () => ({
    discardFile: mocks.discardFile,
    mergeSegment: mocks.mergeSegment,
    parseTimemark: mocks.parseTimemark,
    partPathFor: mocks.partPathFor,
    probeDurationSeconds: mocks.probeDurationSeconds,
    supportsCheckpointResume: mocks.supportsCheckpointResume
}));

type TaskManagerInstance = typeof import('../../bin/TaskManager').default;

const managerRef: { current?: TaskManagerInstance } = {};

const getManager = (): TaskManagerInstance => {
    if (!managerRef.current) throw new Error('TaskManager was not initialized by beforeEach');

    return managerRef.current;
};

class FakeChildProcess extends EventEmitter {
    public readonly stdin = Object.assign(new EventEmitter(), {write: vi.fn()});
    public readonly kill = vi.fn(() => true);
    public exitCode: number | null = null;

    public asChildProcess(): ChildProcess {
        return this as unknown as ChildProcess;
    }
}

const makeContext = (): IpcMainEvent => ({reply: vi.fn()} as unknown as IpcMainEvent);
const makeMedia = (): IMediaInfo => ({baseName: 'movie'} as IMediaInfo);
const outputPath = path.resolve('/virtual/output/movie.mp4');

const registerRunning = (taskId = 'task-1', totalSeconds = 100, restart = vi.fn()) => {
    const proc = new FakeChildProcess();
    const ctx = makeContext();

    getManager().registerTask(taskId, makeMedia(), '/input/movie.mkv', outputPath, ctx, {totalSeconds, restart});
    getManager().attachPid(taskId, 1234, proc.asChildProcess());

    return {proc, ctx, restart};
};

const pauseAt = async (taskId: string, proc: FakeChildProcess, seconds = 30): Promise<void> => {
    mocks.probeDurationSeconds.mockResolvedValueOnce(seconds);
    const pausing = getManager().pauseTask(taskId);

    proc.emit('close', 0);
    await pausing;
};

beforeEach(async () => {
    vi.resetModules();
    mocks.existsSync.mockReset().mockReturnValue(true);
    mocks.discardFile.mockReset();
    mocks.mergeSegment.mockReset().mockResolvedValue(undefined);
    mocks.parseTimemark.mockReset().mockImplementation((timemark?: string) => {
        if (timemark === '00:00:10') return 10;
        if (timemark === '00:00:05') return 5;
        if (timemark === '00:02:00') return 120;

        return undefined;
    });
    mocks.partPathFor.mockReset().mockImplementation((file: string, seq: number) => {
        const extension = path.extname(file);

        return `${file.slice(0, -extension.length)}.qmpart${String(seq).padStart(2, '0')}${extension}`;
    });
    mocks.probeDurationSeconds.mockReset().mockResolvedValue(30);
    mocks.supportsCheckpointResume.mockReset().mockReturnValue(true);
    vi.clearAllMocks();
    managerRef.current = (await import('../../bin/TaskManager')).default;
});

afterEach(() => {
    vi.useRealTimers();
});

describe('TaskManager registration and progress', () => {
    it('starts from a clean module-level singleton for each test', async () => {
        expect(getManager().getRegisteredOutputPaths()).toEqual(new Set());
        expect(getManager().progressOf('missing', undefined, 37)).toBe(37);
        await expect(getManager().pauseTask('missing')).resolves.toBe(false);
        await expect(getManager().resumeTask('missing')).resolves.toBe(false);
        await expect(getManager().cancelTask('missing')).resolves.toBe(false);
    });

    it('uses the fluent-ffmpeg percentage before a checkpoint exists', () => {
        registerRunning();

        expect(getManager().progressOf('task-1', '00:00:10', 12)).toBe(12);
    });

    it('folds segment timemarks into global progress after resuming', async () => {
        const {proc, restart} = registerRunning();

        await pauseAt('task-1', proc, 30);
        await getManager().resumeTask('task-1');

        expect(restart).toHaveBeenCalledWith(30, path.resolve('/virtual/output/movie.qmpart01.mp4'));
        expect(getManager().progressOf('task-1', '00:00:10', 10)).toBe(40);
    });

    it('keeps progress monotonic when timemarks are missing or move backwards', async () => {
        const {proc} = registerRunning();

        await pauseAt('task-1', proc, 30);
        await getManager().resumeTask('task-1');

        expect(getManager().progressOf('task-1', '00:00:10', 10)).toBe(40);
        expect(getManager().progressOf('task-1', '00:00:05', 5)).toBe(40);
        expect(getManager().progressOf('task-1', undefined, 0)).toBe(40);
    });

    it('caps resumed progress below 100 until finalization', async () => {
        const {proc} = registerRunning();

        await pauseAt('task-1', proc, 30);
        await getManager().resumeTask('task-1');

        expect(getManager().progressOf('task-1', '00:02:00', 120)).toBe(99);
        expect(getManager().progressOf('task-1', '00:02:00', 120)).toBe(99);
    });
});

describe('TaskManager pause and resume', () => {
    it('handles rapid duplicate pause calls without a second graceful shutdown', async () => {
        const {proc} = registerRunning();

        const first = getManager().pauseTask('task-1');
        const second = getManager().pauseTask('task-1');

        expect(proc.stdin.write).toHaveBeenCalledTimes(1);
        expect(proc.stdin.write).toHaveBeenCalledWith('q\n');
        proc.emit('close', 0);

        await expect(first).resolves.toBe(true);
        await expect(second).resolves.toBe(false);
        await expect(getManager().pauseTask('task-1')).resolves.toBe(false);
        expect(mocks.probeDurationSeconds).toHaveBeenCalledTimes(1);
        expect(getManager().isPaused('task-1')).toBe(true);
    });

    it('refuses pause for unsupported tasks and reports the reason', async () => {
        mocks.supportsCheckpointResume.mockReturnValue(false);
        const {proc, ctx} = registerRunning('task-1', 0);

        await expect(getManager().pauseTask('task-1')).resolves.toBe(false);
        expect(proc.stdin.write).not.toHaveBeenCalled();
        expect(ctx.reply).toHaveBeenCalledWith('main:on:error', expect.objectContaining({
            type: 'task-pause-unsupported',
            mediaFile: '/input/movie.mkv'
        }));
        expect(getManager().isPaused('task-1')).toBe(false);
    });

    it('discards an empty first segment and resumes from zero', async () => {
        const {proc, restart} = registerRunning();

        await pauseAt('task-1', proc, 0);
        expect(mocks.discardFile).toHaveBeenCalledWith(outputPath);
        await expect(getManager().resumeTask('task-1')).resolves.toBe(true);
        expect(restart).toHaveBeenCalledWith(0, outputPath);
    });

    it('resumes into a new part path without truncating the checkpoint', async () => {
        const {proc, restart} = registerRunning();

        await pauseAt('task-1', proc, 30);
        await expect(getManager().resumeTask('task-1')).resolves.toBe(true);

        expect(restart).toHaveBeenCalledWith(30, path.resolve('/virtual/output/movie.qmpart01.mp4'));
        expect(getManager().isPaused('task-1')).toBe(false);
        expect(mocks.discardFile).not.toHaveBeenCalledWith(outputPath);
    });

    it('restores the paused state when the restart hook fails', async () => {
        const {proc, restart} = registerRunning();

        restart.mockRejectedValueOnce(new Error('encoder unavailable'));
        await pauseAt('task-1', proc, 30);

        await expect(getManager().resumeTask('task-1')).resolves.toBe(false);
        expect(getManager().isPaused('task-1')).toBe(true);
        expect(mocks.logger.error).toHaveBeenCalledWith(expect.stringContaining('encoder unavailable'));
        await getManager().finalize('task-1');
        expect(mocks.mergeSegment).not.toHaveBeenCalled();
    });

    it('refuses resume while the task is still running', async () => {
        registerRunning();

        await expect(getManager().resumeTask('task-1')).resolves.toBe(false);
    });
});

describe('TaskManager cancel', () => {
    it('stops the child, discards outputs and emits a stopped task result', async () => {
        const {proc, ctx, restart} = registerRunning();
        const cancelling = getManager().cancelTask('task-1');

        expect(proc.stdin.write).toHaveBeenCalledWith('q\n');
        proc.emit('close', 0);
        await expect(cancelling).resolves.toBe(true);

        expect(mocks.discardFile).toHaveBeenCalledWith(outputPath);
        expect(getManager().isPaused('task-1')).toBe(true);
        expect(ctx.reply).toHaveBeenCalledWith('main:on:task-end', {
            id: 'task-1',
            progress: 100,
            path: null,
            baseName: 'movie',
            error: true,
            errorMessage: 'The task was stopped.'
        });
        await expect(getManager().resumeTask('task-1')).resolves.toBe(false);
        expect(restart).not.toHaveBeenCalled();
        expect(getManager().getRegisteredOutputPaths()).toEqual(new Set([outputPath]));

        getManager().cleanup('task-1');
        expect(getManager().getRegisteredOutputPaths()).toEqual(new Set());
    });
});

describe('TaskManager finalize', () => {
    it('is a no-op for unknown tasks and tasks that never resumed', async () => {
        await getManager().finalize('missing');
        registerRunning();
        await getManager().finalize('task-1');

        expect(mocks.mergeSegment).not.toHaveBeenCalled();
    });

    it('merges the final resumed part into the checkpoint exactly once', async () => {
        const {proc} = registerRunning();
        const partPath = path.resolve('/virtual/output/movie.qmpart01.mp4');

        await pauseAt('task-1', proc, 30);
        await getManager().resumeTask('task-1');
        await getManager().finalize('task-1');

        expect(mocks.mergeSegment).toHaveBeenCalledWith(outputPath, partPath, outputPath);
        await getManager().finalize('task-1');
        expect(mocks.mergeSegment).toHaveBeenCalledTimes(1);
    });

    it('propagates merge failure so callers cannot report a successful conversion', async () => {
        const {proc} = registerRunning();

        mocks.mergeSegment.mockRejectedValueOnce(new Error('concat failed'));
        await pauseAt('task-1', proc, 30);
        await getManager().resumeTask('task-1');

        await expect(getManager().finalize('task-1')).rejects.toThrow('concat failed');
        await expect(getManager().finalize('task-1')).resolves.toBeUndefined();
    });
});
