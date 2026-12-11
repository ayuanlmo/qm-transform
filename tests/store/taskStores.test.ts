import path from 'node:path';
import {describe, expect, it} from 'vitest';
import videoCompressReducer, {
    appendCurrentVideoCompressTask,
    clearCurrentVideoCompressTask,
    removeCurrentVideoCompressTaskItem,
    setVideoCompressionRate,
    updateCurrentVideoCompressTaskItem,
    videoCompressBatchMarkRunning,
    videoCompressBatchReset,
    videoCompressBatchStart,
    videoCompressBatchStop,
    videoCompressBatchTaskFinished
} from '../../src/store/VideoCompressStore';
import vttReducer, {
    appendCurrentVTTask,
    clearCurrentVTTask,
    removeCurrentVTTaskItem,
    updateCurrentVTTaskItem,
    vtBatchMarkRunning,
    vtBatchReset,
    vtBatchStart,
    vtBatchStop,
    vtBatchTaskFinished
} from '../../src/store/VTTStore';
import attReducer, {
    appendCurrentATTask,
    atBatchMarkRunning,
    atBatchReset,
    atBatchStart,
    atBatchStop,
    atBatchTaskFinished,
    clearCurrentATTask,
    removeCurrentATTaskItem,
    updateCurrentATTaskItem
} from '../../src/store/ATTStore';
import videoConcatReducer, {
    appendCurrentVcTask,
    clearCurrentVcTask,
    removeCurrentVcTaskItem,
    reorderVcTask,
    setVcConcatProgress,
    updateVcOptions,
    updateVcTaskProgress,
    vcBatchMarkRunning,
    vcBatchPause,
    vcBatchReset,
    vcBatchResume,
    vcBatchStart,
    vcBatchStop,
    vcBatchTaskFinished
} from '../../src/store/VideoConcatStore';

type MediaOverrides = Omit<Partial<IMediaInfo>, 'videoParams' | 'audioParams'> & {
    videoParams?: Partial<VideoEncodingParams>;
    audioParams?: Partial<AudioEncodingParams>;
};

const makeMedia = (id: string, overrides: MediaOverrides = {}): IMediaInfo => {
    const base: IMediaInfo = {
        id,
        baseName: id,
        fullPath: path.resolve(`/input/${id}.mkv`),
        format: 'mkv',
        optFormat: 'mp4',
        status: 'ready',
        progress: 0,
        quality: 'original' as IMediaInfo['quality'],
        videoParams: {
            width: 1920,
            height: 1080,
            originWidth: 3840,
            originHeight: 2160,
            codec: 'h264',
            bitrate: '4M',
            preset: 'medium'
        },
        audioParams: {codec: 'aac', bitrate: '192k', channels: 2, sampleRate: 44_100},
        cover: '',
        mediaInfo: {streams: [], format: {}, chapters: []} as unknown as IMediaInfo['mediaInfo'],
        isH264: true,
        isH265: false,
        isAudio: false,
        isVideo: true
    };

    return {
        ...base,
        ...overrides,
        videoParams: {...base.videoParams, ...overrides.videoParams},
        audioParams: {...base.audioParams, ...overrides.audioParams}
    };
};

const expectDisjoint = (running: string[], queue: string[]): void => {
    expect(queue.some((id) => running.includes(id))).toBe(false);
};

describe('VideoCompressStore reducer', () => {
    it('deduplicates against existing tasks and normalizes source formats and defaults', () => {
        let state = videoCompressReducer(undefined, {type: '@@INIT'});

        state = videoCompressReducer(state, appendCurrentVideoCompressTask({
            compressionRate: 60.6,
            tasks: [
                makeMedia('a', {
                    fullPath: '/input/CLIP.MP4',
                    optFormat: '',
                    status: undefined,
                    progress: undefined,
                    noAudio: true
                }),
                makeMedia('b')
            ]
        }));
        state = videoCompressReducer(state, appendCurrentVideoCompressTask({
            compressionRate: 80,
            tasks: [makeMedia('a', {baseName: 'replacement'}), makeMedia('c')]
        }));

        expect(state.currentVideoCompressTask.map(({id}) => id)).toEqual(['a', 'b', 'c']);
        expect(state.currentVideoCompressTask[0]).toMatchObject({
            baseName: 'a',
            format: 'mp4',
            optFormat: 'mp4',
            compressionRate: 61,
            status: 'ready',
            progress: 0,
            noAudio: false
        });
        expect(state.currentVideoCompressTask[2].compressionRate).toBe(80);
    });

    it('applies the selected rate to every task so list items follow the slider', () => {
        let state = videoCompressReducer(undefined, appendCurrentVideoCompressTask({
            compressionRate: 25,
            tasks: [makeMedia('a')]
        }));

        state = videoCompressReducer(state, setVideoCompressionRate(90));

        expect(state.compressionRate).toBe(90);
        expect(state.currentVideoCompressTask.map(({compressionRate}) => compressionRate)).toEqual([90]);

        // 新任务仍按导入那一刻传入的档位落库，不影响已有任务
        state = videoCompressReducer(state, appendCurrentVideoCompressTask({
            compressionRate: 70,
            tasks: [makeMedia('b')]
        }));

        expect(state.currentVideoCompressTask.map(({compressionRate}) => compressionRate)).toEqual([90, 70]);
    });

    it('clamps and rounds the selected compression rate', () => {
        let state = videoCompressReducer(undefined, setVideoCompressionRate(-10));

        expect(state.compressionRate).toBe(0);
        state = videoCompressReducer(state, setVideoCompressionRate(110));
        expect(state.compressionRate).toBe(100);
        state = videoCompressReducer(state, setVideoCompressionRate(42.6));
        expect(state.compressionRate).toBe(43);
    });

    it('deep-merges video and audio changes without dropping nested fields', () => {
        let state = videoCompressReducer(undefined, appendCurrentVideoCompressTask({
            compressionRate: 50,
            tasks: [makeMedia('a', {status: 'paused'})]
        }));

        state = videoCompressReducer(state, updateCurrentVideoCompressTaskItem({
            id: 'a',
            changes: {
                progress: 45,
                videoParams: {width: 1280} as VideoEncodingParams,
                audioParams: {channels: 6}
            }
        }));

        expect(state.currentVideoCompressTask[0]).toMatchObject({
            status: 'paused',
            progress: 45,
            videoParams: {width: 1280, height: 1080, originWidth: 3840, codec: 'h264'},
            audioParams: {channels: 6, bitrate: '192k', sampleRate: 44_100}
        });
    });

    it('moves ready tasks to processing on progress but preserves paused and unknown tasks', () => {
        let state = videoCompressReducer(undefined, appendCurrentVideoCompressTask({
            compressionRate: 50,
            tasks: [makeMedia('ready'), makeMedia('paused', {status: 'paused'})]
        }));

        state = videoCompressReducer(state, updateCurrentVideoCompressTaskItem({id: 'ready', changes: {progress: 1}}));
        state = videoCompressReducer(state, updateCurrentVideoCompressTaskItem({id: 'paused', changes: {progress: 2}}));
        const beforeUnknown = state.currentVideoCompressTask;

        state = videoCompressReducer(state, updateCurrentVideoCompressTaskItem({
            id: 'missing',
            changes: {progress: 99}
        }));

        expect(state.currentVideoCompressTask.map(({status}) => status)).toEqual(['processing', 'paused']);
        expect(state.currentVideoCompressTask[1]).toBe(beforeUnknown[1]);
    });

    it('removes a task from both the list and pending queue', () => {
        let state = videoCompressReducer(undefined, appendCurrentVideoCompressTask({
            compressionRate: 50,
            tasks: [makeMedia('a'), makeMedia('b')]
        }));

        state = videoCompressReducer(state, videoCompressBatchStart(['a', 'b']));
        state = videoCompressReducer(state, removeCurrentVideoCompressTaskItem('a'));

        expect(state.currentVideoCompressTask.map(({id}) => id)).toEqual(['b']);
        expect(state.videoCompressBatch.queue).toEqual(['b']);
    });

    it('clears tasks and scheduling state while preserving the selected rate', () => {
        let state = videoCompressReducer(undefined, setVideoCompressionRate(73));

        state = videoCompressReducer(state, appendCurrentVideoCompressTask({
            compressionRate: 50,
            tasks: [makeMedia('a')]
        }));
        state = videoCompressReducer(state, videoCompressBatchStart(['a']));
        state = videoCompressReducer(state, clearCurrentVideoCompressTask());

        expect(state.currentVideoCompressTask).toEqual([]);
        expect(state.videoCompressBatch).toEqual({status: 'idle', queue: [], running: []});
        expect(state.compressionRate).toBe(73);
    });

    it('deduplicates already-running ids and maintains disjoint running and queue sets through completion', () => {
        let state = videoCompressReducer(undefined, videoCompressBatchStart(['a', 'b', 'c']));

        state = videoCompressReducer(state, videoCompressBatchMarkRunning(['a', 'b']));
        state = videoCompressReducer(state, videoCompressBatchMarkRunning(['a', 'c']));
        expect(state.videoCompressBatch).toEqual({status: 'running', queue: [], running: ['a', 'b', 'c']});
        expectDisjoint(state.videoCompressBatch.running, state.videoCompressBatch.queue);

        state = videoCompressReducer(state, videoCompressBatchTaskFinished('a'));
        expect(state.videoCompressBatch.status).toBe('running');
        state = videoCompressReducer(state, videoCompressBatchTaskFinished('b'));
        state = videoCompressReducer(state, videoCompressBatchTaskFinished('c'));
        expect(state.videoCompressBatch).toEqual({status: 'idle', queue: [], running: []});
    });

    it('stops by clearing the queue while allowing running tasks to finish', () => {
        let state = videoCompressReducer(undefined, videoCompressBatchStart(['a', 'b', 'c']));

        state = videoCompressReducer(state, videoCompressBatchMarkRunning(['a']));
        state = videoCompressReducer(state, videoCompressBatchStop());
        expect(state.videoCompressBatch).toEqual({status: 'stopping', queue: [], running: ['a']});

        state = videoCompressReducer(state, videoCompressBatchTaskFinished('a'));
        expect(state.videoCompressBatch).toEqual({status: 'idle', queue: [], running: []});
        state = videoCompressReducer(state, videoCompressBatchStop());
        expect(state.videoCompressBatch.status).toBe('idle');
    });

    it('resets all batch scheduling state', () => {
        let state = videoCompressReducer(undefined, videoCompressBatchStart(['a', 'b']));

        state = videoCompressReducer(state, videoCompressBatchMarkRunning(['a']));
        state = videoCompressReducer(state, videoCompressBatchReset());

        expect(state.videoCompressBatch).toEqual({status: 'idle', queue: [], running: []});
    });
});

describe('VTTStore reducer', () => {
    it('deduplicates tasks and fills status, progress and noAudio defaults', () => {
        let state = vttReducer(undefined, appendCurrentVTTask([
            makeMedia('a', {status: undefined, progress: undefined, noAudio: undefined}),
            makeMedia('b', {status: 'paused', progress: 20, noAudio: true})
        ]));

        state = vttReducer(state, appendCurrentVTTask([makeMedia('a', {baseName: 'replacement'}), makeMedia('c')]));

        expect(state.currentVTTask.map(({id}) => id)).toEqual(['a', 'b', 'c']);
        expect(state.currentVTTask[0]).toMatchObject({baseName: 'a', status: 'ready', progress: 0, noAudio: false});
        expect(state.currentVTTask[1]).toMatchObject({status: 'paused', progress: 20, noAudio: true});
    });

    it('deep-merges video and audio updates and ignores unknown ids', () => {
        let state = vttReducer(undefined, appendCurrentVTTask([makeMedia('a')]));

        state = vttReducer(state, updateCurrentVTTaskItem({
            id: 'a',
            changes: {videoParams: {height: 720} as VideoEncodingParams, audioParams: {bitrate: '256k'}}
        }));
        const updated = state.currentVTTask[0];

        state = vttReducer(state, updateCurrentVTTaskItem({id: 'missing', changes: {progress: 100}}));

        expect(updated.videoParams).toMatchObject({height: 720, width: 1920, codec: 'h264'});
        expect(updated.audioParams).toMatchObject({bitrate: '256k', channels: 2});
        expect(state.currentVTTask[0]).toBe(updated);
    });

    it('removes and clears tasks together with batch state', () => {
        let state = vttReducer(undefined, appendCurrentVTTask([makeMedia('a'), makeMedia('b')]));

        state = vttReducer(state, removeCurrentVTTaskItem('a'));
        expect(state.currentVTTask.map(({id}) => id)).toEqual(['b']);
        state = vttReducer(state, vtBatchStart(['b']));
        state = vttReducer(state, clearCurrentVTTask());
        expect(state.currentVTTask).toEqual([]);
        expect(state.vtBatch).toEqual({status: 'idle', queue: [], running: []});
    });

    it('maintains disjoint running and queue ids and becomes idle after the last completion', () => {
        let state = vttReducer(undefined, vtBatchStart(['a', 'b', 'c']));

        state = vttReducer(state, vtBatchMarkRunning(['a', 'b']));
        expect(state.vtBatch).toEqual({status: 'running', queue: ['c'], running: ['a', 'b']});
        expectDisjoint(state.vtBatch.running, state.vtBatch.queue);
        state = vttReducer(state, vtBatchTaskFinished('a'));
        expect(state.vtBatch.status).toBe('running');
        state = vttReducer(state, vtBatchTaskFinished('b'));
        state = vttReducer(state, vtBatchTaskFinished('c'));
        expect(state.vtBatch).toEqual({status: 'idle', queue: [], running: []});
    });

    it('supports stop and reset without inventing completion', () => {
        let state = vttReducer(undefined, vtBatchStart(['a', 'b']));

        state = vttReducer(state, vtBatchMarkRunning(['a']));
        state = vttReducer(state, vtBatchStop());
        expect(state.vtBatch).toEqual({status: 'stopping', queue: ['b'], running: ['a']});
        state = vttReducer(state, vtBatchReset());
        expect(state.vtBatch).toEqual({status: 'idle', queue: [], running: []});
        state = vttReducer(state, vtBatchStop());
        expect(state.vtBatch.status).toBe('idle');
    });
});

describe('ATTStore reducer', () => {
    it('deduplicates tasks and supplies scheduling defaults', () => {
        let state = attReducer(undefined, appendCurrentATTask([
            makeMedia('a', {status: undefined, progress: undefined}),
            makeMedia('b', {status: 'processing', progress: 30})
        ]));

        state = attReducer(state, appendCurrentATTask([makeMedia('a', {baseName: 'replacement'}), makeMedia('c')]));

        expect(state.currentATTask.map(({id}) => id)).toEqual(['a', 'b', 'c']);
        expect(state.currentATTask[0]).toMatchObject({baseName: 'a', status: 'ready', progress: 0});
        expect(state.currentATTask[1]).toMatchObject({status: 'processing', progress: 30});
    });

    it('merges nested audio parameters while retaining unspecified fields', () => {
        let state = attReducer(undefined, appendCurrentATTask([makeMedia('a')]));

        state = attReducer(state, updateCurrentATTaskItem({id: 'a', changes: {audioParams: {sampleRate: 48_000}}}));
        const updated = state.currentATTask[0];

        state = attReducer(state, updateCurrentATTaskItem({id: 'missing', changes: {progress: 100}}));

        expect(updated.audioParams).toEqual({codec: 'aac', bitrate: '192k', channels: 2, sampleRate: 48_000});
        expect(state.currentATTask[0]).toBe(updated);
    });

    it('removes and clears tasks together with batch state', () => {
        let state = attReducer(undefined, appendCurrentATTask([makeMedia('a'), makeMedia('b')]));

        state = attReducer(state, removeCurrentATTaskItem('a'));
        expect(state.currentATTask.map(({id}) => id)).toEqual(['b']);
        state = attReducer(state, atBatchStart(['b']));
        state = attReducer(state, clearCurrentATTask());
        expect(state.currentATTask).toEqual([]);
        expect(state.atBatch).toEqual({status: 'idle', queue: [], running: []});
    });

    it('tracks disjoint queues through start, running, finish, stop and reset', () => {
        let state = attReducer(undefined, atBatchStart(['a', 'b', 'c']));

        state = attReducer(state, atBatchMarkRunning(['a', 'b']));
        expect(state.atBatch).toEqual({status: 'running', queue: ['c'], running: ['a', 'b']});
        expectDisjoint(state.atBatch.running, state.atBatch.queue);
        state = attReducer(state, atBatchTaskFinished('a'));
        state = attReducer(state, atBatchTaskFinished('b'));
        expect(state.atBatch.status).toBe('running');
        state = attReducer(state, atBatchStop());
        expect(state.atBatch).toEqual({status: 'stopping', queue: ['c'], running: []});
        state = attReducer(state, atBatchReset());
        expect(state.atBatch).toEqual({status: 'idle', queue: [], running: []});
    });
});

describe('VideoConcatStore reducer', () => {
    it('deduplicates appended tasks and applies scheduling defaults', () => {
        let state = videoConcatReducer(undefined, appendCurrentVcTask([
            makeMedia('a', {status: undefined, progress: undefined}),
            makeMedia('b', {status: 'paused', progress: 25})
        ]));

        state = videoConcatReducer(state, appendCurrentVcTask([makeMedia('a', {baseName: 'replacement'}), makeMedia('c')]));

        expect(state.currentVcTask.map(({id}) => id)).toEqual(['a', 'b', 'c']);
        expect(state.currentVcTask[0]).toMatchObject({baseName: 'a', status: 'ready', progress: 0});
        expect(state.currentVcTask[1]).toMatchObject({status: 'paused', progress: 25});
    });

    it('reorders and removes concat inputs in user-selected order', () => {
        const a = makeMedia('a');
        const b = makeMedia('b');
        const c = makeMedia('c');
        let state = videoConcatReducer(undefined, appendCurrentVcTask([a, b, c]));

        state = videoConcatReducer(state, reorderVcTask([c, a, b]));
        expect(state.currentVcTask.map(({id}) => id)).toEqual(['c', 'a', 'b']);
        state = videoConcatReducer(state, removeCurrentVcTaskItem('a'));
        expect(state.currentVcTask.map(({id}) => id)).toEqual(['c', 'b']);
        state = videoConcatReducer(state, vcBatchStart(['c', 'b']));
        state = videoConcatReducer(state, clearCurrentVcTask());
        expect(state.currentVcTask).toEqual([]);
        expect(state.vcBatch).toEqual({status: 'idle', queue: [], running: []});
    });

    it('merges concat options and updates only matching task progress', () => {
        let state = videoConcatReducer(undefined, appendCurrentVcTask([makeMedia('a')]));

        state = videoConcatReducer(state, updateVcOptions({codec: 'hevc'}));
        state = videoConcatReducer(state, updateVcTaskProgress({id: 'a', progress: 65, status: 'processing'}));
        state = videoConcatReducer(state, updateVcTaskProgress({id: 'missing', progress: 100}));
        state = videoConcatReducer(state, setVcConcatProgress(65));

        expect(state.vcOptions).toEqual({optFormat: 'mp4', codec: 'hevc', resolution: 'original'});
        expect(state.currentVcTask[0]).toMatchObject({progress: 65, status: 'processing'});
        expect(state.vcConcatProgress).toBe(65);
    });

    it('maintains disjoint running and queue ids through completion', () => {
        let state = videoConcatReducer(undefined, vcBatchStart(['a', 'b', 'c']));

        state = videoConcatReducer(state, vcBatchMarkRunning(['a', 'b']));
        expect(state.vcBatch).toEqual({status: 'running', queue: ['c'], running: ['a', 'b']});
        expectDisjoint(state.vcBatch.running, state.vcBatch.queue);
        state = videoConcatReducer(state, vcBatchTaskFinished('a'));
        state = videoConcatReducer(state, vcBatchTaskFinished('b'));
        expect(state.vcBatch.status).toBe('running');
        state = videoConcatReducer(state, vcBatchTaskFinished('c'));
        expect(state.vcBatch).toEqual({status: 'idle', queue: [], running: []});
    });

    it('supports pause, resume, stop and reset as distinct scheduling states', () => {
        let state = videoConcatReducer(undefined, vcBatchStart(['a', 'b']));

        state = videoConcatReducer(state, vcBatchMarkRunning(['a']));
        state = videoConcatReducer(state, vcBatchPause());
        expect(state.vcBatch.status).toBe('paused');
        state = videoConcatReducer(state, vcBatchResume());
        expect(state.vcBatch.status).toBe('running');
        state = videoConcatReducer(state, vcBatchStop());
        expect(state.vcBatch).toEqual({status: 'stopping', queue: ['b'], running: ['a']});
        state = videoConcatReducer(state, vcBatchReset());
        expect(state.vcBatch).toEqual({status: 'idle', queue: [], running: []});
        state = videoConcatReducer(state, vcBatchStop());
        expect(state.vcBatch.status).toBe('idle');
    });
});
