// @vitest-environment jsdom
import * as React from 'react';
import {configureStore} from '@reduxjs/toolkit';
import {fireEvent, render, screen} from '@testing-library/react';
import {I18nextProvider} from 'react-i18next';
import {Provider} from 'react-redux';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import i18n from '../../src/i18n';
import AppStore from '../../src/store/AppStore';
import vttReducer, {appendCurrentVTTask} from '../../src/store/VTTStore';
import VTTaskListFooter from '../../src/components/Task/VTTaskListFooter';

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

// TaskFormats 依赖 IPC 初始化的格式目录，这里直接 mock 成两个容器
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
            <option value="mp4">MP4</option>
            <option value="webm">WebM</option>
        </select>

}));

const makeTask = (id: string): IMediaInfo => ({
    id,
    baseName: id,
    fullPath: `/input/${id}.mp4`,
    format: 'mp4',
    optFormat: 'mp4',
    status: 'ready',
    progress: 0,
    isH265: false,
    videoParams: {codec: 'h264'},
    audioParams: {codec: 'aac', bitrate: '128000', sampleRate: 44100, channels: 2}
} as IMediaInfo);

const renderFooter = (tasks: IMediaInfo[]) => {
    const store = configureStore({
        reducer: {
            app: AppStore,
            vtt: vttReducer
        }
    });

    store.dispatch(appendCurrentVTTask(tasks));

    render(
        <Provider store={store}>
            <I18nextProvider i18n={i18n}>
                <VTTaskListFooter/>
            </I18nextProvider>
        </Provider>
    );

    return store;
};

describe('VTTaskListFooter batch format change', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('normalizes video and audio codecs and writes them back to every task', () => {
        const store = renderFooter([makeTask('a'), makeTask('b')]);

        fireEvent.change(screen.getByRole('combobox', {name: 'Output format'}), {
            target: {value: 'webm'}
        });

        // webm 只收 vp9 + opus/vorbis：h264/aac 必须一并归一化写回存储
        const tasks = store.getState().vtt.currentVTTask;

        expect(tasks).toHaveLength(2);

        for (const task of tasks) {
            expect(task.optFormat).toBe('webm');
            expect(task.videoParams.codec).toBe('vp9');
            expect(task.audioParams.codec).toBe('opus');
        }
    });
});
