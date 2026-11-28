import {createSlice} from '@reduxjs/toolkit';
import {getLocalConfig, saveConfig} from '../conf/AppConfig';

export interface IAppStore {
    currentSettingConfig: IDefaultSettingConfig;
    readonly appVersion: string;
}

const initialState: IAppStore = {
    currentSettingConfig: getLocalConfig(),
    appVersion: ''
};

const AppStore = createSlice({
    name: 'app',
    initialState,
    reducers: {
        setCurrentSettingConfig: (state, {payload}) => {
            void saveConfig(payload).catch((error: unknown): void => {
                console.error('Failed to save application config:', error);
            });
            return {
                ...state,
                currentSettingConfig: payload
            };
        },
        setAppVersion: (state, {payload}) => {
            state.appVersion = payload;
        }
    }
});

export const {
    setCurrentSettingConfig,
    setAppVersion
} = AppStore.actions;

export default AppStore.reducer;
