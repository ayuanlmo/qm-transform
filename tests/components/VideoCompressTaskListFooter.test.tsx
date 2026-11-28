// @vitest-environment jsdom
import * as React from 'react';
import {configureStore} from '@reduxjs/toolkit';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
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
        theme: {lang: 'en', appearance: 'auto', navigationAppearance: 'default', zoomFactor: '100'},
        output: {parallelTasks: 1, outputPath: '/output'},
        player: {},
        other: {}
    };

    return {getLocalConfig: () => config, saveConfig: mocks.saveConfig};
});
vi.mock('../../src/conf/DefaultSettingConfig', () => {
    const config = {
        theme: {lang: 'en', appearance: 'auto', navigationAppearance: 'default', zoomFactor: '100'},
        output: {parallelTasks: 1, outputPath: '/output'},
        player: {},
        other: {}
    };

    return {DefaultSettingConfig: config, default: config};
});

const makeTask = (id: string, status: IMediaInfo['status'] = 'ready'): IMediaInfo => ({
    id,
    baseName: id,
    fullPath: `/input/${id}.mp4`,
    format: 'mp4',
    optFormat: 'mp4',
    status,
    progress: 0,
    compressionRate: 50
} as IMediaInfo);

const renderFooter = () => {
    const store = configureStore({
        reducer: {
            app: AppStore,
            videoCompress: videoCompressReducer
        }
    });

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

    it('starts only ready tasks and snapshots the selected rate into each payload', async () => {
        const store = renderFooter();

        act(() => {
            store.dispatch(setVideoCompressionRate(80));
            store.dispatch(appendCurrentVideoCompressTask({
                compressionRate: 80,
                tasks: [makeTask('ready'), makeTask('paused', 'paused')]
            }));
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
        const store = renderFooter();

        act(() => {
            store.dispatch(appendCurrentVideoCompressTask({
                compressionRate: 50,
                tasks: [makeTask('first'), makeTask('second')]
            }));
        });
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
