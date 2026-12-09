// @vitest-environment jsdom
import * as React from 'react';
import {configureStore} from '@reduxjs/toolkit';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {I18nextProvider} from 'react-i18next';
import {Provider} from 'react-redux';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import i18n from '../../src/i18n';
import AppStore from '../../src/store/AppStore';
import audioExtractionReducer, {
    appendCurrentAudioExtractionTask,
    setAudioExtractionLossless
} from '../../src/store/AudioExtractionStore';
import AudioExtractionTaskListFooter from '../../src/components/Task/AudioExtractionTaskListFooter';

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

// 格式目录由 IPC 初始化，这里直接 mock 一份与 bin/MediaTypes 注册表一致的容器能力
vi.mock('../../src/const/formatType', () => ({
    audioFormatType: [
        {name: 'mp3', type: 'audio', label: 'MP3', supportedCodecs: ['mp3'], supportedAudioCodecs: undefined},
        {name: 'flac', type: 'audio', label: 'FLAC', supportedCodecs: ['flac'], supportedAudioCodecs: undefined},
        {name: 'ogg', type: 'audio', label: 'OGG', supportedCodecs: ['opus', 'vorbis'], supportedAudioCodecs: undefined}
    ],
    audioCodecOptions: [
        {value: 'mp3', label: 'MP3'},
        {value: 'flac', label: 'FLAC'},
        {value: 'opus', label: 'OPUS'},
        {value: 'vorbis', label: 'Vorbis'}
    ],
    videoFormatType: [],
    videoCodecOptions: [],
    initializeMediaFormats: vi.fn()
}));

// TaskFormats 依赖 IPC 初始化的格式目录，这里直接 mock
vi.mock('../../src/components/Task/TaskFormats', () => ({
    default: ({value, onChange}: {
        value?: string;
        onChange: (format: { name: string }) => void;
    }) =>
        <select
            aria-label="Output format"
            value={value ?? ''}
            onChange={(event): void => onChange({name: event.target.value})}
        >
            <option value="mp3">MP3</option>
            <option value="flac">FLAC</option>
            <option value="ogg">OGG</option>
        </select>
}));

const makeTask = (id: string): IMediaInfo => ({
    id,
    baseName: id,
    fullPath: `/input/${id}.mp4`,
    format: 'mp4',
    optFormat: '',
    status: 'ready',
    progress: 0,
    isH264: true,
    isH265: false,
    isVideo: true,
    videoParams: {width: 1920, height: 1080, originWidth: 1920, originHeight: 1080, codec: 'h264'},
    audioParams: {codec: 'aac', bitrate: '128000', sampleRate: 44100, channels: 2},
    mediaInfo: {
        streams: [
            {codec_type: 'video', codec_name: 'h264'},
            {codec_type: 'audio', codec_name: 'aac', bit_rate: '128000', sample_rate: 44100, channels: 2}
        ],
        format: {}
    }
} as unknown as IMediaInfo);

const renderFooter = (tasks: IMediaInfo[]) => {
    const store = configureStore({
        reducer: {
            app: AppStore,
            audioExtraction: audioExtractionReducer
        }
    });

    // 先入 store 再渲染：后渲染会让事件闭包拿到空任务列表
    store.dispatch(appendCurrentAudioExtractionTask(tasks));

    render(
        <Provider store={store}>
            <I18nextProvider i18n={i18n}>
                <AudioExtractionTaskListFooter/>
            </I18nextProvider>
        </Provider>
    );

    return store;
};

const codecOptionValues = (): string[] =>
    within(screen.getByRole('combobox', {name: 'Codec'}))
        .getAllByRole('option')
        .map((option): string => (option as HTMLOptionElement).value);

describe('AudioExtractionTaskListFooter', () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        await i18n.changeLanguage('en');
    });

    it('limits the codec options to what the target format supports', () => {
        renderFooter([makeTask('a')]);

        // 默认目标 mp3：容器只收 mp3
        expect(codecOptionValues()).toEqual(['mp3']);
    });

    it('writes the batch format change back to every task with normalized codecs', () => {
        const store = renderFooter([makeTask('a'), makeTask('b')]);

        fireEvent.change(screen.getByRole('combobox', {name: 'Output format'}), {target: {value: 'ogg'}});
        expect(codecOptionValues()).toEqual(['opus', 'vorbis']);

        for (const task of store.getState().audioExtraction.currentAudioExtractionTask) {
            expect(task.optFormat).toBe('ogg');
            // ogg 不收 aac：回落注册表默认 libvorbis（UI 名 vorbis）
            expect(task.audioParams?.codec).toBe('vorbis');
        }

        fireEvent.change(screen.getByRole('combobox', {name: 'Codec'}), {target: {value: 'opus'}});

        for (const task of store.getState().audioExtraction.currentAudioExtractionTask) {
            expect(task.audioParams?.codec).toBe('opus');
        }
    });

    it('skips lossless tasks when applying batch parameters', () => {
        const store = renderFooter([makeTask('a'), makeTask('b')]);

        act(() => {
            store.dispatch(setAudioExtractionLossless({id: 'b', lossless: true}));
        });
        fireEvent.change(screen.getByRole('combobox', {name: 'Output format'}), {target: {value: 'flac'}});

        const tasks = store.getState().audioExtraction.currentAudioExtractionTask;

        expect(tasks[0]).toMatchObject({optFormat: 'flac'});
        expect(tasks[1]).toMatchObject({lossless: true, optFormat: 'aac'});
        expect(tasks[1].audioParams?.codec).toBe('aac');
    });

    it('starts extraction with the per-task settings in the payload', async () => {
        renderFooter([makeTask('a')]);

        fireEvent.click(screen.getByRole('button', {name: 'Extract All'}));

        await waitFor(() => expect(mocks.sendIpcMessage).toHaveBeenCalledTimes(1));
        expect(mocks.sendIpcMessage).toHaveBeenCalledWith(
            'main:on:task-create:audio-extract',
            expect.objectContaining({
                id: 'a',
                optFormat: 'mp3',
                audioParams: expect.objectContaining({codec: 'mp3'})
            })
        );
    });
});
