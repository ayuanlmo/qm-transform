import {createListenerMiddleware, createSlice} from '@reduxjs/toolkit';
import {getInitialConfig, saveConfig} from '../conf/AppConfig';

export interface IAppStore {
    currentSettingConfig: IDefaultSettingConfig;
    readonly appVersion: string;
}

const initialState: IAppStore = {
    currentSettingConfig: getInitialConfig(),
    appVersion: ''
};

const AppStore = createSlice({
    name: 'app',
    initialState,
    reducers: {
        setCurrentSettingConfig: (state, {payload}) => {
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

/**
 * 配置持久化放在 reducer 外面：reducer 必须保持纯函数，而写盘属于副作用。
 * 保存链按派发顺序串行执行，避免快速连续修改配置时旧值覆盖新值。
 */
export const configPersistenceMiddleware = createListenerMiddleware();

let saveChain: Promise<void> = Promise.resolve();

configPersistenceMiddleware.startListening({
    actionCreator: setCurrentSettingConfig,
    effect: ({payload}): void => {
        saveChain = saveChain.then(async (): Promise<void> => {
            try {
                await saveConfig(payload);
            } catch (error) {
                console.error('Failed to save application config:', error);
            }
        });
    }
});

export default AppStore.reducer;
