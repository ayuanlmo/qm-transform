import {configureStore} from '@reduxjs/toolkit';
import {describe, expect, it, vi} from 'vitest';
import AppStore, {configPersistenceMiddleware, setCurrentSettingConfig} from '../../src/store/AppStore';

const mocks = vi.hoisted(() => ({
    getInitialConfig: vi.fn(),
    saveConfig: vi.fn()
}));

vi.mock('../../src/conf/AppConfig', () => ({
    getInitialConfig: mocks.getInitialConfig,
    saveConfig: mocks.saveConfig
}));

const config = {
    theme: {lang: 'en', appearance: 'auto', navigationAppearance: 'default', zoomFactor: '100'},
    output: {parallelTasks: 2, outputPath: '/output'},
    player: {},
    other: {}
} as unknown as IDefaultSettingConfig;

describe('AppStore config persistence', () => {
    it('keeps the reducer pure when updating the config', () => {
        mocks.getInitialConfig.mockReturnValue(config);
        let state = AppStore(undefined, {type: '@@INIT'});

        state = AppStore(state, setCurrentSettingConfig(config));

        expect(state.currentSettingConfig).toEqual(config);
        expect(mocks.saveConfig).not.toHaveBeenCalled();
    });

    it('persists config updates through the listener middleware', async () => {
        mocks.getInitialConfig.mockReturnValue(config);
        mocks.saveConfig.mockResolvedValue(undefined);
        const store = configureStore({
            reducer: {app: AppStore},
            middleware: (getDefault) =>
                getDefault().prepend(configPersistenceMiddleware.middleware)
        });

        store.dispatch(setCurrentSettingConfig(config));

        await vi.waitFor(() => expect(mocks.saveConfig).toHaveBeenCalledWith(config));
        expect(mocks.saveConfig).toHaveBeenCalledTimes(1);
    });
});
