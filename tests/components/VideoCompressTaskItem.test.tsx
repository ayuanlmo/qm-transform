// @vitest-environment jsdom
import * as React from 'react';
import {configureStore} from '@reduxjs/toolkit';
import {fireEvent, render, screen} from '@testing-library/react';
import {I18nextProvider} from 'react-i18next';
import {Provider} from 'react-redux';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import i18n from '../../src/i18n';
import videoCompressReducer, {appendCurrentVideoCompressTask} from '../../src/store/VideoCompressStore';
import VideoCompressTaskItem from '../../src/components/Task/VideoCompressTaskItem';

const mocks = vi.hoisted(() => ({
    sendIpcMessage: vi.fn()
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

    return {getInitialConfig: () => config, saveConfig: vi.fn()};
});

const makeTask = (): IMediaInfo => ({
    id: 'a',
    baseName: 'a',
    fullPath: '/input/a.mp4',
    format: 'mp4',
    optFormat: 'mp4',
    status: 'ready',
    progress: 0,
    compressionRate: 50,
    isH264: true,
    isH265: false,
    isVideo: true,
    videoParams: {
        width: 1920,
        height: 1200,
        originWidth: 1920,
        originHeight: 1200,
        codec: 'h264'
    },
    audioParams: {codec: 'aac', bitrate: '128000', sampleRate: 44100, channels: 2},
    mediaInfo: {
        streams: [{codec_type: 'video', codec_name: 'h264', width: 1920, height: 1200}],
        format: {}
    }
} as unknown as IMediaInfo);

const renderItem = () => {
    const store = configureStore({
        reducer: {
            videoCompress: videoCompressReducer
        }
    });
    const task = makeTask();

    // 先入 store 再渲染：后渲染会让事件闭包拿到空任务列表
    store.dispatch(appendCurrentVideoCompressTask({tasks: [task], compressionRate: 50}));

    render(
        <Provider store={store}>
            <I18nextProvider i18n={i18n}>
                <VideoCompressTaskItem data={task}/>
            </I18nextProvider>
        </Provider>
    );

    return store;
};

const storedTask = (store: ReturnType<typeof renderItem>): IMediaInfo =>
    store.getState().videoCompress.currentVideoCompressTask[0];

describe('VideoCompressTaskItem per-task selectors', () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        await i18n.changeLanguage('en');
    });

    it('writes the selected resolution back to the task', () => {
        const store = renderItem();

        fireEvent.change(screen.getByRole('combobox', {name: 'Resolution'}), {target: {value: '1280x720'}});

        expect(storedTask(store).videoParams).toMatchObject({width: 1280, height: 720});
    });

    // 压缩只负责变小：输出格式/音轨属于格式转换的范畴，编码器统一在底部工具栏设置
    it('renders no format, codec or no-audio controls', () => {
        renderItem();

        expect(screen.getByRole('combobox', {name: 'Resolution'})).toBeInTheDocument();
        expect(screen.queryByRole('combobox', {name: 'Output format'})).toBeNull();
        expect(screen.queryByRole('combobox', {name: 'Codec'})).toBeNull();
        expect(screen.queryByRole('checkbox', {name: 'No Audio'})).toBeNull();
    });
});
