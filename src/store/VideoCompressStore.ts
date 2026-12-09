import {createSlice, PayloadAction} from '@reduxjs/toolkit';
import {normalizeCompressionRate} from '../../shared/videoCompress';

export interface IVideoCompressBatchState {
    status: 'idle' | 'running' | 'paused' | 'stopping';
    queue: string[];
    running: string[];
}

export interface IVideoCompressStore {
    currentVideoCompressTask: IMediaInfo[];
    videoCompressBatch: IVideoCompressBatchState;
    compressionRate: number;
}

const initialState: IVideoCompressStore = {
    currentVideoCompressTask: [],
    videoCompressBatch: {
        status: 'idle',
        queue: [],
        running: []
    },
    compressionRate: 50
};

const VideoCompressStore = createSlice({
    name: 'videoCompress',
    initialState,
    reducers: {
        setVideoCompressionRate: (state, {payload}: PayloadAction<number>): void => {
            const rate: number = Math.min(100, Math.max(0, Math.round(payload)));

            state.compressionRate = rate;
            // 底部滑杆是所有任务的目标压缩率：写回每个任务，列表项显示才跟得上滑杆
            state.currentVideoCompressTask = state.currentVideoCompressTask.map((item: IMediaInfo): IMediaInfo => ({
                ...item,
                compressionRate: rate
            }));
        },
        appendCurrentVideoCompressTask: (state, {payload}: PayloadAction<{
            tasks: IMediaInfo[];
            compressionRate: number;
        }>): void => {
            const existedIds: Set<string> = new Set(state.currentVideoCompressTask.map(item => item.id));
            const compressionRate: number = normalizeCompressionRate(payload.compressionRate);
            const normalized: IMediaInfo[] = payload.tasks.map((item: IMediaInfo): IMediaInfo => {
                const sourceFormat: string | undefined = /\.([^.\\/]+)$/.exec(item.fullPath)?.[1]?.toLowerCase();
                const format: string = sourceFormat || item.format;

                return {
                    ...item,
                    format,
                    optFormat: item.optFormat || format,
                    compressionRate,
                    status: item.status ?? 'ready',
                    progress: item.progress ?? 0,
                    noAudio: false
                };
            });

            state.currentVideoCompressTask = [
                ...state.currentVideoCompressTask,
                ...normalized.filter(({id}: IMediaInfo): boolean => !existedIds.has(id))
            ];
        },
        updateCurrentVideoCompressTaskItem: (state, {payload}: PayloadAction<{
            id: string;
            changes: Partial<IMediaInfo>;
        }>): void => {
            const targetIndex: number = state.currentVideoCompressTask.findIndex(
                (item: IMediaInfo): boolean => item.id === payload.id
            );

            if (targetIndex === -1) return;

            const target: IMediaInfo = state.currentVideoCompressTask[targetIndex];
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

            if (payload.changes.progress !== undefined && payload.changes.status === undefined)
                next.status = target.status === 'paused' ? 'paused' : 'processing';

            state.currentVideoCompressTask[targetIndex] = next;
        },
        removeCurrentVideoCompressTaskItem: (state, {payload}: PayloadAction<string>): void => {
            state.currentVideoCompressTask = state.currentVideoCompressTask.filter(
                ({id}: IMediaInfo): boolean => id !== payload
            );
            state.videoCompressBatch.queue = state.videoCompressBatch.queue.filter(
                (id: string): boolean => id !== payload
            );
        },
        clearCurrentVideoCompressTask: (state): IVideoCompressStore => ({
            ...state,
            currentVideoCompressTask: [],
            videoCompressBatch: {
                status: 'idle',
                queue: [],
                running: []
            }
        }),
        videoCompressBatchStart: (state, {payload}: PayloadAction<string[]>): void => {
            state.videoCompressBatch.status = payload.length > 0 ? 'running' : 'idle';
            state.videoCompressBatch.queue = [...payload];
            state.videoCompressBatch.running = [];
        },
        videoCompressBatchMarkRunning: (state, {payload}: PayloadAction<string[]>): void => {
            const ids: string[] = payload.filter(
                (id: string): boolean => !state.videoCompressBatch.running.includes(id)
            );

            state.videoCompressBatch.running.push(...ids);
            state.videoCompressBatch.queue = state.videoCompressBatch.queue.filter(
                (id: string): boolean => !ids.includes(id)
            );
        },
        videoCompressBatchTaskFinished: (state, {payload}: PayloadAction<string>): void => {
            state.videoCompressBatch.running = state.videoCompressBatch.running.filter(
                (id: string): boolean => id !== payload
            );
            state.videoCompressBatch.queue = state.videoCompressBatch.queue.filter(
                (id: string): boolean => id !== payload
            );

            if (state.videoCompressBatch.running.length === 0 && state.videoCompressBatch.queue.length === 0)
                state.videoCompressBatch.status = 'idle';
        },
        videoCompressBatchStop: (state): void => {
            if (state.videoCompressBatch.running.length === 0) {
                state.videoCompressBatch.status = 'idle';
                state.videoCompressBatch.queue = [];
                return;
            }

            state.videoCompressBatch.status = 'stopping';
            state.videoCompressBatch.queue = [];
        },
        videoCompressBatchReset: (state): void => {
            state.videoCompressBatch = {
                status: 'idle',
                queue: [],
                running: []
            };
        }
    }
});

export const {
    setVideoCompressionRate,
    appendCurrentVideoCompressTask,
    updateCurrentVideoCompressTaskItem,
    removeCurrentVideoCompressTaskItem,
    clearCurrentVideoCompressTask,
    videoCompressBatchStart,
    videoCompressBatchMarkRunning,
    videoCompressBatchTaskFinished,
    videoCompressBatchStop,
    videoCompressBatchReset
} = VideoCompressStore.actions;

export default VideoCompressStore.reducer;
