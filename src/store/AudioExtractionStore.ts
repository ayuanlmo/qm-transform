import {createSlice, PayloadAction} from '@reduxjs/toolkit';
import {getFormatChangePatch} from '../const/mediaOptions';
import {resolveCodecFormat} from '../../bin/MediaTypes';

export interface IAudioExtractionBatchState {
    status: 'idle' | 'running' | 'paused' | 'stopping';
    queue: string[];
    running: string[];
}

export interface IAudioExtractionStore {
    currentAudioExtractionTask: IMediaInfo[];
    audioExtractionBatch: IAudioExtractionBatchState;
}

const initialState: IAudioExtractionStore = {
    currentAudioExtractionTask: [],
    audioExtractionBatch: {
        status: 'idle',
        queue: [],
        running: []
    }
};

const sourceAudioCodec = (media: IMediaInfo): string =>
    media.mediaInfo?.streams?.find((stream): boolean => stream.codec_type === 'audio')?.codec_name ?? '';

const AudioExtractionStore = createSlice({
    name: 'audioExtraction',
    initialState,
    reducers: {
        // 添加任务：默认目标 mp3，编码器按容器归一化写回
        appendCurrentAudioExtractionTask: (state, {payload}: PayloadAction<IMediaInfo[]>): void => {
            const existedIds: Set<string> = new Set(state.currentAudioExtractionTask.map((item): string => item.id));
            const normalized: IMediaInfo[] = payload.map((item: IMediaInfo): IMediaInfo => {
                const patch: Partial<IMediaInfo> = getFormatChangePatch('mp3', 'audio', item);

                return {
                    ...item,
                    ...patch,
                    audioParams: {
                        ...item.audioParams,
                        ...patch.audioParams
                    },
                    status: item.status ?? 'ready',
                    progress: item.progress ?? 0,
                    noAudio: false
                };
            });

            state.currentAudioExtractionTask = [
                ...state.currentAudioExtractionTask,
                ...normalized.filter(({id}: IMediaInfo): boolean => !existedIds.has(id))
            ];
        },
        updateCurrentAudioExtractionTaskItem: (state, {payload}: PayloadAction<{
            id: string;
            changes: Partial<IMediaInfo>
        }>): void => {
            const targetIndex: number = state.currentAudioExtractionTask.findIndex(
                (item: IMediaInfo): boolean => item.id === payload.id
            );

            if (targetIndex === -1) return;

            const target: IMediaInfo = state.currentAudioExtractionTask[targetIndex];
            const next: IMediaInfo = {
                ...target,
                ...payload.changes
            };

            if (payload.changes.videoParams) {
                next.videoParams = {
                    ...target.videoParams,
                    ...payload.changes.videoParams
                };
            }

            if (payload.changes.audioParams) {
                next.audioParams = {
                    ...target.audioParams,
                    ...payload.changes.audioParams
                };
            }

            state.currentAudioExtractionTask[targetIndex] = next;
        },
        // 无损抽取：输出容器切换为源编码的自然容器，编码器固定为源编码（后端流拷贝）
        setAudioExtractionLossless: (state, {payload}: PayloadAction<{ id: string; lossless: boolean }>): void => {
            const target: IMediaInfo | undefined = state.currentAudioExtractionTask.find(
                (item: IMediaInfo): boolean => item.id === payload.id
            );

            if (!target) return;

            if (!payload.lossless) {
                target.lossless = false;
                return;
            }

            const sourceCodec: string = sourceAudioCodec(target);
            const natural: string | undefined = sourceCodec ? resolveCodecFormat('audio', sourceCodec) : undefined;

            // 冷门编码没有自然容器可承载，不允许进入无损
            if (!natural) return;

            target.lossless = true;
            target.optFormat = natural;
            target.audioParams = {
                ...target.audioParams,
                codec: sourceCodec
            };
        },
        removeCurrentAudioExtractionTaskItem: (state, {payload}: PayloadAction<string>): void => {
            state.currentAudioExtractionTask = state.currentAudioExtractionTask.filter(
                ({id}: IMediaInfo): boolean => id !== payload
            );
            state.audioExtractionBatch.queue = state.audioExtractionBatch.queue.filter(
                (id: string): boolean => id !== payload
            );
        },
        clearCurrentAudioExtractionTask: (state): IAudioExtractionStore => ({
            ...state,
            currentAudioExtractionTask: [],
            audioExtractionBatch: {
                status: 'idle',
                queue: [],
                running: []
            }
        }),
        audioExtractionBatchStart: (state, {payload}: PayloadAction<string[]>): void => {
            state.audioExtractionBatch.status = payload.length > 0 ? 'running' : 'idle';
            state.audioExtractionBatch.queue = [...payload];
            state.audioExtractionBatch.running = [];
        },
        audioExtractionBatchMarkRunning: (state, {payload}: PayloadAction<string[]>): void => {
            const ids: string[] = payload.filter(
                (id: string): boolean => !state.audioExtractionBatch.running.includes(id)
            );

            state.audioExtractionBatch.running.push(...ids);
            state.audioExtractionBatch.queue = state.audioExtractionBatch.queue.filter(
                (id: string): boolean => !ids.includes(id)
            );
        },
        audioExtractionBatchTaskFinished: (state, {payload}: PayloadAction<string>): void => {
            state.audioExtractionBatch.running = state.audioExtractionBatch.running.filter(
                (id: string): boolean => id !== payload
            );
            state.audioExtractionBatch.queue = state.audioExtractionBatch.queue.filter(
                (id: string): boolean => id !== payload
            );

            if (state.audioExtractionBatch.running.length === 0 && state.audioExtractionBatch.queue.length === 0)
                state.audioExtractionBatch.status = 'idle';
        },
        audioExtractionBatchStop: (state): void => {
            if (state.audioExtractionBatch.running.length === 0) {
                state.audioExtractionBatch.status = 'idle';
                state.audioExtractionBatch.queue = [];
                return;
            }

            state.audioExtractionBatch.status = 'stopping';
            state.audioExtractionBatch.queue = [];
        },
        audioExtractionBatchReset: (state): void => {
            state.audioExtractionBatch = {
                status: 'idle',
                queue: [],
                running: []
            };
        }
    }
});

export const {
    appendCurrentAudioExtractionTask,
    updateCurrentAudioExtractionTaskItem,
    setAudioExtractionLossless,
    removeCurrentAudioExtractionTaskItem,
    clearCurrentAudioExtractionTask,
    audioExtractionBatchStart,
    audioExtractionBatchMarkRunning,
    audioExtractionBatchTaskFinished,
    audioExtractionBatchStop,
    audioExtractionBatchReset
} = AudioExtractionStore.actions;

export default AudioExtractionStore.reducer;
