// @vitest-environment jsdom
import * as React from 'react';
import {configureStore} from '@reduxjs/toolkit';
import {fireEvent, render, screen} from '@testing-library/react';
import {I18nextProvider} from 'react-i18next';
import {Provider} from 'react-redux';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import i18n from '../../src/i18n';
import AppStore from '../../src/store/AppStore';
import attReducer, {appendCurrentATTask} from '../../src/store/ATTStore';
import ATTaskListFooter from '../../src/components/Task/ATTaskListFooter';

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
            <option value="mp3">MP3</option>
            <option value="ogg">OGG</option>
        </select>

}));

const makeTask = (id: string): IMediaInfo => ({
    id,
    baseName: id,
    fullPath: `/input/${id}.mp3`,
    format: 'mp3',
    optFormat: 'mp3',
    status: 'ready',
    progress: 0,
    audioParams: {codec: 'mp3', bitrate: '192000', sampleRate: 44100, channels: 2}
} as unknown as IMediaInfo);

const renderFooter = (tasks: IMediaInfo[]) => {
    const store = configureStore({
        reducer: {
            app: AppStore,
            att: attReducer
        }
    });

    store.dispatch(appendCurrentATTask(tasks));

    render(
        <Provider store={store}>
            <I18nextProvider i18n={i18n}>
                <ATTaskListFooter/>
            </I18nextProvider>
        </Provider>
    );

    return store;
};

describe('ATTaskListFooter batch format change', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('normalizes the audio codec and writes it back to every task', () => {
        const store = renderFooter([makeTask('a'), makeTask('b')]);

        fireEvent.change(screen.getByRole('combobox', {name: 'Output format'}), {
            target: {value: 'ogg'}
        });

        const tasks = store.getState().att.currentATTask;

        expect(tasks).toHaveLength(2);

        for (const task of tasks) {
            expect(task.optFormat).toBe('ogg');
            // ogg 不收 mp3：回落后端默认 libvorbis（不是列表首项 opus）
            expect(task.audioParams.codec).toBe('vorbis');
        }
    });
});
