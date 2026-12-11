// @vitest-environment jsdom
import * as React from 'react';
import {configureStore} from '@reduxjs/toolkit';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {I18nextProvider} from 'react-i18next';
import {Provider} from 'react-redux';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import i18n from '../../src/i18n';
import AppStore from '../../src/store/AppStore';
import videoCompressReducer, {
    appendCurrentVideoCompressTask,
    setVideoCompressionRate
} from '../../src/store/VideoCompressStore';
import VideoCompressTaskListFooter from '../../src/components/Task/VideoCompressTaskListFooter';

const mocks = vi.hoisted(() => ({
    sendIpcMessage: vi.fn(),
    saveConfig: vi.fn()
}));

vi.mock('../../src/bin/IPC', () => ({sendIpcMessage: mocks.sendIpcMessage}));
vi.mock('../../src/bin/Hooks', () => ({useMainEventListener: vi.fn()}));
vi.mock('../../src/conf/AppConfig', () => {
    const config = {
        schemaVersion: 1,
        theme: {lang: 'en', appearance: 'auto', navigationAppearance: 'default', zoomFactor: '100'},
        output: {parallelTasks: 1, outputPath: '/output'},
        player: {},
        other: {}
    };

    return {getInitialConfig: () => config, saveConfig: mocks.saveConfig};
});

// 格式目录由 IPC 初始化，这里直接 mock 一份与 bin/MediaTypes 注册表一致的容器能力
vi.mock('../../src/const/formatType', () => ({
    videoFormatType: [
        {
            name: 'mp4',
            type: 'video',
            label: 'MP4',
            supportedCodecs: ['h264', 'hevc'],
            supportedAudioCodecs: ['aac', 'mp3']
        },
        {name: 'webm', type: 'video', label: 'WebM', supportedCodecs: ['vp9'], supportedAudioCodecs: ['opus', 'vorbis']}
    ],
    videoCodecOptions: [
        {value: 'h264', label: 'H.264 (x264)'},
        {value: 'hevc', label: 'H.265 (x265)'},
        {value: 'vp9', label: 'VP9 (libvpx-vp9)'}
    ],
    audioFormatType: [],
    audioCodecOptions: [],
    initializeMediaFormats: vi.fn()
}));

const makeTask = (id: string, status: IMediaInfo['status'] = 'ready', ext = 'mp4'): IMediaInfo => ({
    id,
    baseName: id,
    fullPath: `/input/${id}.${ext}`,
    format: ext,
    optFormat: ext,
    status,
    progress: 0,
    compressionRate: 50,
    isH264: ext === 'mp4',
    isH265: false,
    videoParams: {
        width: 1920,
        height: 1080,
        originWidth: 1920,
        originHeight: 1080,
        codec: ext === 'mp4' ? 'h264' : 'vp9'
    },
    mediaInfo: {
        streams: [{codec_type: 'video', codec_name: ext === 'mp4' ? 'h264' : 'vp9', width: 1920, height: 1080}],
        format: {}
    }
} as unknown as IMediaInfo);

const renderFooter = (tasks: IMediaInfo[] = []) => {
    const store = configureStore({
        reducer: {
            app: AppStore,
            videoCompress: videoCompressReducer
        }
    });

    // 先入 store 再渲染：后渲染会让事件闭包拿到空任务列表
    if (tasks.length > 0) {
        store.dispatch(appendCurrentVideoCompressTask({tasks, compressionRate: 50}));
    }

    render(
        <Provider store={store}>
            <I18nextProvider i18n={i18n}>
                <VideoCompressTaskListFooter/>
            </I18nextProvider>
        </Provider>
    );

    return store;
};

describe('VideoCompressTaskListFooter', () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        await i18n.changeLanguage('en');
    });

    it('updates the global rate and displays the matching CRF', () => {
        const store = renderFooter();

        fireEvent.change(screen.getByRole('slider', {name: 'Compression rate'}), {target: {value: '100'}});

        expect(store.getState().videoCompress.compressionRate).toBe(100);
        expect(screen.getByText('100% · CRF 18')).toBeInTheDocument();
    });

    it('propagates the selected rate to every task item', () => {
        const store = renderFooter([makeTask('a'), makeTask('b')]);

        fireEvent.change(screen.getByRole('slider', {name: 'Compression rate'}), {target: {value: '80'}});

        const rates = store.getState().videoCompress.currentVideoCompressTask.map(
            ({compressionRate}: IMediaInfo): number | undefined => compressionRate
        );

        expect(rates).toEqual([80, 80]);
    });

    it('keeps the batch codec options within the shared container', () => {
        // 全部为 mp4 时容器不收 vp9，不允许选择
        renderFooter([makeTask('a'), makeTask('b')]);
        const codecs = within(screen.getByRole('combobox', {name: 'Codec'}))
            .getAllByRole('option')
            .map((option): string => (option as HTMLOptionElement).value);

        expect(codecs).toEqual(['h264', 'hevc']);
    });

    it('normalizes the selected codec per task container when formats differ', () => {
        const store = renderFooter([makeTask('a', 'ready', 'mp4'), makeTask('b', 'ready', 'webm')]);

        fireEvent.change(screen.getByRole('combobox', {name: 'Codec'}), {target: {value: 'h264'}});

        const tasks = store.getState().videoCompress.currentVideoCompressTask;

        expect(tasks[0].videoParams?.codec).toBe('h264');
        // webm 不收 h264：回落到容器支持的 vp9
        expect(tasks[1].videoParams?.codec).toBe('vp9');
    });

    it('applies the selected resolution to every task', () => {
        const store = renderFooter([makeTask('a'), makeTask('b')]);

        fireEvent.change(screen.getByRole('combobox', {name: 'Resolution'}), {target: {value: '1280x720'}});

        for (const task of store.getState().videoCompress.currentVideoCompressTask) {
            expect(task.videoParams).toMatchObject({width: 1280, height: 720});
        }
    });

    it('carries the target parameters into the start payload', async () => {
        renderFooter([makeTask('a')]);

        fireEvent.change(screen.getByRole('combobox', {name: 'Resolution'}), {target: {value: '1280x720'}});
        fireEvent.change(screen.getByRole('combobox', {name: 'Codec'}), {target: {value: 'hevc'}});
        fireEvent.click(screen.getByRole('button', {name: 'Compress All'}));

        await waitFor(() => expect(mocks.sendIpcMessage).toHaveBeenCalledTimes(1));
        expect(mocks.sendIpcMessage).toHaveBeenCalledWith(
            'main:on:task-create:video-compress',
            expect.objectContaining({
                videoParams: expect.objectContaining({width: 1280, height: 720, codec: 'hevc'})
            })
        );
    });

    it('starts only ready tasks and snapshots the selected rate into each payload', async () => {
        const store = renderFooter([makeTask('ready'), makeTask('paused', 'paused')]);

        act(() => {
            store.dispatch(setVideoCompressionRate(80));
        });
        fireEvent.click(screen.getByRole('button', {name: 'Compress All'}));

        await waitFor(() => expect(mocks.sendIpcMessage).toHaveBeenCalledTimes(1));
        expect(mocks.sendIpcMessage).toHaveBeenCalledWith(
            'main:on:task-create:video-compress',
            expect.objectContaining({id: 'ready', compressionRate: 80, status: 'processing'})
        );
        expect(store.getState().videoCompress.videoCompressBatch.running).toEqual(['ready']);
        expect(screen.getByRole('button', {name: 'Stop All'})).toBeInTheDocument();
    });

    it('cancels running tasks and stops scheduling queued work', async () => {
        const store = renderFooter([makeTask('first'), makeTask('second')]);

        fireEvent.click(screen.getByRole('button', {name: 'Compress All'}));
        await waitFor(() => expect(store.getState().videoCompress.videoCompressBatch.running.length).toBeGreaterThan(0));

        fireEvent.click(screen.getByRole('button', {name: 'Stop All'}));

        expect(mocks.sendIpcMessage).toHaveBeenCalledWith('main:on:task-cancel', 'first');
        expect(store.getState().videoCompress.videoCompressBatch).toMatchObject({
            status: 'stopping',
            queue: []
        });
    });
});
