import path from 'node:path';
import {describe, expect, it} from 'vitest';
import audioExtractionReducer, {
    appendCurrentAudioExtractionTask,
    audioExtractionBatchMarkRunning,
    audioExtractionBatchReset,
    audioExtractionBatchStart,
    audioExtractionBatchStop,
    audioExtractionBatchTaskFinished,
    clearCurrentAudioExtractionTask,
    removeCurrentAudioExtractionTaskItem,
    setAudioExtractionLossless,
    updateCurrentAudioExtractionTaskItem
} from '../../src/store/AudioExtractionStore';

type MediaOverrides = Omit<Partial<IMediaInfo>, 'videoParams' | 'audioParams'> & {
    videoParams?: Partial<VideoEncodingParams>;
    audioParams?: Partial<AudioEncodingParams>;
};

const makeMedia = (id: string, overrides: MediaOverrides = {}): IMediaInfo => {
    const base: IMediaInfo = {
        id,
        baseName: id,
        fullPath: path.resolve(`/input/${id}.mp4`),
        format: 'mp4',
        optFormat: '',
        status: 'ready',
        progress: 0,
        quality: 'original' as IMediaInfo['quality'],
        videoParams: {
            width: 1920,
            height: 1080,
            originWidth: 1920,
            originHeight: 1080,
            codec: 'h264'
        },
        audioParams: {codec: 'aac', bitrate: '128000', sampleRate: 44_100, channels: 2},
        cover: '',
        mediaInfo: {
            streams: [
                {codec_type: 'video', codec_name: 'h264'},
                {codec_type: 'audio', codec_name: 'aac'}
            ],
            format: {},
            chapters: []
        } as unknown as IMediaInfo['mediaInfo'],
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

describe('AudioExtractionStore reducer', () => {
    it('deduplicates appended tasks and defaults the target format to mp3', () => {
        let state = audioExtractionReducer(undefined, {type: '@@INIT'});

        state = audioExtractionReducer(state, appendCurrentAudioExtractionTask([
            makeMedia('a', {status: undefined, progress: undefined}),
            makeMedia('b')
        ]));
        state = audioExtractionReducer(state, appendCurrentAudioExtractionTask([
            makeMedia('a', {baseName: 'replacement'}),
            makeMedia('c')
        ]));

        expect(state.currentAudioExtractionTask.map(({id}) => id)).toEqual(['a', 'b', 'c']);
        expect(state.currentAudioExtractionTask[0]).toMatchObject({
            baseName: 'a',
            optFormat: 'mp3',
            status: 'ready',
            progress: 0
        });
        // 默认 mp3 容器的编码器归一化为 mp3（不是残留的源编码 aac）
        expect(state.currentAudioExtractionTask[0].audioParams?.codec).toBe('mp3');
    });

    it('deep-merges audio parameter updates without dropping nested fields', () => {
        let state = audioExtractionReducer(undefined, appendCurrentAudioExtractionTask([makeMedia('a')]));

        state = audioExtractionReducer(state, updateCurrentAudioExtractionTaskItem({
            id: 'a',
            changes: {audioParams: {sampleRate: 48_000} as AudioEncodingParams}
        }));

        expect(state.currentAudioExtractionTask[0].audioParams).toMatchObject({
            codec: 'mp3',
            sampleRate: 48_000,
            channels: 2
        });
    });

    it('switches a task to its natural container when lossless is enabled', () => {
        let state = audioExtractionReducer(undefined, appendCurrentAudioExtractionTask([makeMedia('a')]));

        state = audioExtractionReducer(state, setAudioExtractionLossless({id: 'a', lossless: true}));

        expect(state.currentAudioExtractionTask[0]).toMatchObject({
            lossless: true,
            optFormat: 'aac'
        });
        expect(state.currentAudioExtractionTask[0].audioParams?.codec).toBe('aac');

        state = audioExtractionReducer(state, setAudioExtractionLossless({id: 'a', lossless: false}));
        expect(state.currentAudioExtractionTask[0].lossless).toBe(false);
    });

    it('keeps the task untouched when the source codec has no natural container', () => {
        const exotic = makeMedia('a', {
            mediaInfo: {
                streams: [
                    {codec_type: 'video', codec_name: 'h264'},
                    {codec_type: 'audio', codec_name: 'dts'}
                ],
                format: {},
                chapters: []
            } as unknown as IMediaInfo['mediaInfo']
        });
        let state = audioExtractionReducer(undefined, appendCurrentAudioExtractionTask([exotic]));

        state = audioExtractionReducer(state, setAudioExtractionLossless({id: 'a', lossless: true}));

        expect(state.currentAudioExtractionTask[0].lossless).toBeFalsy();
        expect(state.currentAudioExtractionTask[0].optFormat).toBe('mp3');
    });

    it('tracks disjoint batch queues through start, running, finish, stop and reset', () => {
        let state = audioExtractionReducer(undefined, audioExtractionBatchStart(['a', 'b', 'c']));

        state = audioExtractionReducer(state, audioExtractionBatchMarkRunning(['a', 'b']));
        expect(state.audioExtractionBatch).toEqual({status: 'running', queue: ['c'], running: ['a', 'b']});

        state = audioExtractionReducer(state, audioExtractionBatchTaskFinished('a'));
        expect(state.audioExtractionBatch.status).toBe('running');
        state = audioExtractionReducer(state, audioExtractionBatchTaskFinished('b'));
        state = audioExtractionReducer(state, audioExtractionBatchTaskFinished('c'));
        expect(state.audioExtractionBatch).toEqual({status: 'idle', queue: [], running: []});

        state = audioExtractionReducer(state, audioExtractionBatchStart(['d']));
        state = audioExtractionReducer(state, audioExtractionBatchMarkRunning(['d']));
        state = audioExtractionReducer(state, audioExtractionBatchStop());
        expect(state.audioExtractionBatch).toEqual({status: 'stopping', queue: [], running: ['d']});
        state = audioExtractionReducer(state, audioExtractionBatchReset());
        expect(state.audioExtractionBatch).toEqual({status: 'idle', queue: [], running: []});
    });

    it('removes a task from both the list and the pending queue and clears all', () => {
        let state = audioExtractionReducer(undefined, appendCurrentAudioExtractionTask([makeMedia('a'), makeMedia('b')]));

        state = audioExtractionReducer(state, audioExtractionBatchStart(['a', 'b']));
        state = audioExtractionReducer(state, removeCurrentAudioExtractionTaskItem('a'));

        expect(state.currentAudioExtractionTask.map(({id}) => id)).toEqual(['b']);
        expect(state.audioExtractionBatch.queue).toEqual(['b']);

        state = audioExtractionReducer(state, clearCurrentAudioExtractionTask());
        expect(state.currentAudioExtractionTask).toEqual([]);
        expect(state.audioExtractionBatch).toEqual({status: 'idle', queue: [], running: []});
    });
});
