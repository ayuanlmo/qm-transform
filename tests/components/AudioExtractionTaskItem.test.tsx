// @vitest-environment jsdom
import * as React from 'react';
import {configureStore} from '@reduxjs/toolkit';
import {act, fireEvent, render, screen} from '@testing-library/react';
import {I18nextProvider} from 'react-i18next';
import {Provider} from 'react-redux';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import i18n from '../../src/i18n';
import audioExtractionReducer, {
    appendCurrentAudioExtractionTask,
    setAudioExtractionLossless
} from '../../src/store/AudioExtractionStore';
import AudioExtractionTaskItem from '../../src/components/Task/AudioExtractionTaskItem';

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

// TaskFormats 依赖 IPC 初始化的格式目录，这里直接 mock 成三个音频容器
vi.mock('../../src/components/Task/TaskFormats', () => ({
    default: ({value, disabled, onChange}: {
        value?: string;
        disabled?: boolean;
        onChange: (format: { name: string }) => void;
    }) =>
        <select
            aria-label="Output format"
            value={value ?? ''}
            disabled={disabled}
            onChange={(event): void => onChange({name: event.target.value})}
        >
            <option value="mp3">MP3</option>
            <option value="flac">FLAC</option>
            <option value="aac">AAC</option>
        </select>
}));

const makeTask = (): IMediaInfo => ({
    id: 'a',
    baseName: 'a',
    fullPath: '/input/a.mp4',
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

const renderItem = () => {
    const store = configureStore({
        reducer: {
            audioExtraction: audioExtractionReducer
        }
    });
    const task = makeTask();

    // 先入 store 再渲染：后渲染会让事件闭包拿到空任务列表
    store.dispatch(appendCurrentAudioExtractionTask([task]));

    render(
        <Provider store={store}>
            <I18nextProvider i18n={i18n}>
                <AudioExtractionTaskItem data={task}/>
            </I18nextProvider>
        </Provider>
    );

    return store;
};

const storedTask = (store: ReturnType<typeof renderItem>): IMediaInfo =>
    store.getState().audioExtraction.currentAudioExtractionTask[0];

describe('AudioExtractionTaskItem', () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        await i18n.changeLanguage('en');
    });

    it('normalizes the audio codec when the target format changes', () => {
        const store = renderItem();

        fireEvent.change(screen.getByRole('combobox', {name: 'Output format'}), {target: {value: 'flac'}});

        expect(storedTask(store).optFormat).toBe('flac');
        expect(storedTask(store).audioParams?.codec).toBe('flac');
    });

    it('switches to the natural container and locks the format select in lossless mode', () => {
        const store = renderItem();

        fireEvent.click(screen.getByRole('checkbox', {name: 'Lossless extraction'}));

        // 源编码 aac 的自然容器是 aac(ADTS)
        expect(storedTask(store)).toMatchObject({lossless: true, optFormat: 'aac'});
        expect(storedTask(store).audioParams?.codec).toBe('aac');
        expect(screen.getByRole('combobox', {name: 'Output format'})).toBeDisabled();

        fireEvent.click(screen.getByRole('checkbox', {name: 'Lossless extraction'}));
        expect(storedTask(store).lossless).toBe(false);
        expect(screen.getByRole('combobox', {name: 'Output format'})).not.toBeDisabled();
    });

    it('keeps the lossless flag consistent with the store state', () => {
        const store = renderItem();

        act(() => {
            store.dispatch(setAudioExtractionLossless({id: 'a', lossless: true}));
        });

        expect(screen.getByRole('checkbox', {name: 'Lossless extraction'})).toBeChecked();
    });
});
