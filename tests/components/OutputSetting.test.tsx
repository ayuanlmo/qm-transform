// @vitest-environment jsdom
import * as React from 'react';
import {configureStore} from '@reduxjs/toolkit';
import {fireEvent, render, screen} from '@testing-library/react';
import {I18nextProvider} from 'react-i18next';
import {Provider} from 'react-redux';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import i18n from '../../src/i18n';
import AppStore from '../../src/store/AppStore';
import OutputSetting from '../../src/components/SystemSetting/OutputSetting';

vi.mock('../../src/bin/IPC', () => ({sendIpcMessage: vi.fn()}));
vi.mock('../../src/bin/Hooks', () => ({useMainEventListener: vi.fn()}));

describe('OutputSetting parallel tasks', () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        await i18n.changeLanguage('en');
    });

    it('stores parallelTasks as a number', () => {
        const store = configureStore({reducer: {app: AppStore}});

        render(
            <Provider store={store}>
                <I18nextProvider i18n={i18n}>
                    <OutputSetting/>
                </I18nextProvider>
            </Provider>
        );

        fireEvent.change(screen.getByRole('spinbutton'), {target: {value: '3'}});

        const parallelTasks = store.getState().app.currentSettingConfig.output.parallelTasks;

        expect(parallelTasks).toBe(3);
        expect(typeof parallelTasks).toBe('number');
    });
});
