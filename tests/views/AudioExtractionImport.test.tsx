// @vitest-environment jsdom
import * as React from 'react';
import {configureStore} from '@reduxjs/toolkit';
import {act, render, screen, waitFor} from '@testing-library/react';
import {I18nextProvider} from 'react-i18next';
import {Provider} from 'react-redux';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import i18n from '../../src/i18n';
import audioExtractionReducer from '../../src/store/AudioExtractionStore';
import AudioExtraction from '../../src/views/AudioExtraction';

const mocks = vi.hoisted(() => ({
    sendIpcMessage: vi.fn(),
    handlers: {} as Record<string, (payload: never) => void>
}));

vi.mock('../../src/bin/IPC', () => ({sendIpcMessage: mocks.sendIpcMessage}));
// 捕获 useMainEventListener 注册的回调，便于在测试里直接触发主进程事件
vi.mock('../../src/bin/Hooks', () => ({
    useMainEventListener: (channel: string, cb: (payload: never) => void): void => {
        mocks.handlers[channel] = cb;
    }
}));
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
// 列表与底部不是本用例的关注点
vi.mock('../../src/components/Task/AudioExtractionTaskList', () => ({default: () => <div/>}));
vi.mock('../../src/components/Task/AudioExtractionTaskListFooter', () => ({default: () => <div/>}));

const makeVideo = (id: string, audioCodec?: string): IMediaInfo => ({
    id,
    baseName: `${id}.mp4`,
    fullPath: `/input/${id}.mp4`,
    format: 'mp4',
    isVideo: true,
    isAudio: false,
    mediaInfo: {
        streams: [
            {codec_type: 'video', codec_name: 'h264'},
            ...audioCodec ? [{codec_type: 'audio', codec_name: audioCodec}] : []
        ],
        format: {}
    }
} as unknown as IMediaInfo);

const renderView = () => {
    const store = configureStore({
        reducer: {
            audioExtraction: audioExtractionReducer
        }
    });

    render(
        <Provider store={store}>
            <I18nextProvider i18n={i18n}>
                <AudioExtraction/>
            </I18nextProvider>
        </Provider>
    );

    return store;
};

describe('AudioExtraction import flow', () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        mocks.handlers['window:on:select-media-file'] = undefined as never;
        await i18n.changeLanguage('en');
    });

    it('requests media info with waveform covers', () => {
        renderView();

        act(() => {
            mocks.handlers['window:on:select-media-file'](['C:/input/a.mp4'] as never);
        });

        expect(mocks.sendIpcMessage).toHaveBeenCalledWith(
            'main:on:get-media-info',
            [expect.objectContaining({path: 'C:/input/a.mp4', coverType: 'waveform'})]
        );
    });

    it('accepts videos with audio and toasts for the rest', async () => {
        const store = renderView();

        act(() => {
            mocks.handlers['main:on:media-info']([
                makeVideo('with-audio', 'aac'),
                makeVideo('no-audio'),
                {
                    id: 'song',
                    baseName: 'song.mp3',
                    fullPath: '/input/song.mp3',
                    isVideo: false,
                    isAudio: true,
                    mediaInfo: {streams: [{codec_type: 'audio', codec_name: 'mp3'}], format: {}}
                } as unknown as IMediaInfo
            ] as never);
        });

        const tasks = store.getState().audioExtraction.currentAudioExtractionTask;

        expect(tasks.map(({id}) => id)).toEqual(['with-audio']);
        await waitFor((): void => {
            expect(screen.getByText('no-audio.mp4 has no audio track')).toBeInTheDocument();
        });
        await waitFor((): void => {
            expect(screen.getByText('Please import video files')).toBeInTheDocument();
        });
    });
});
