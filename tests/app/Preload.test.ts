// @vitest-environment jsdom
import {beforeAll, describe, expect, it, vi} from 'vitest';
import type {IQMBridge, IRuntimeBootstrap} from '../../shared/preload';
import {testConfig} from '../fixtures/config';

const mocks = vi.hoisted(() => ({
    bridge: undefined as IQMBridge | undefined,
    send: vi.fn(),
    invoke: vi.fn(),
    sendSync: vi.fn(),
    on: vi.fn(),
    removeListener: vi.fn(),
    setZoomFactor: vi.fn()
}));

vi.mock('electron', () => ({
    contextBridge: {
        exposeInMainWorld: (_name: string, bridge: IQMBridge): void => {
            mocks.bridge = bridge;
        }
    },
    ipcRenderer: {
        send: mocks.send,
        invoke: mocks.invoke,
        sendSync: mocks.sendSync,
        on: mocks.on,
        removeListener: mocks.removeListener
    },
    webFrame: {setZoomFactor: mocks.setZoomFactor},
    webUtils: {getPathForFile: vi.fn()}
}));

const bootstrap: IRuntimeBootstrap = {
    appName: 'QM-Transform',
    system: {
        platform: 'win32', arch: 'x64', osType: 'Windows_NT', osRelease: 'test',
        username: 'tester', homedir: 'C:\\Users\\tester', tmpdir: 'C:\\Temp'
    },
    paths: {
        appHomeDir: 'C:\\QM-Transform', configFile: 'C:\\QM-Transform\\config\\Conf.t.json',
        tempDir: 'C:\\Temp\\QM-Transform', outputDir: 'C:\\QM-Transform\\output'
    },
    versions: {node: '22', electron: '35', chrome: '134', v8: '13'},
    config: testConfig
};

const liveConfig: IDefaultSettingConfig = {
    ...testConfig,
    theme: {...testConfig.theme, lang: 'zh-CN'}
};

beforeAll(async () => {
    mocks.sendSync.mockReturnValue(liveConfig);
    mocks.invoke.mockResolvedValue(testConfig);
    const originalArgv = process.argv;

    process.argv = ['electron', `--qm-runtime=${encodeURIComponent(JSON.stringify(bootstrap))}`];
    try {
        await import('../../app/Preload');
    } finally {
        process.argv = originalArgv;
    }
});

describe('preload bridge', () => {
    it('exposes static bootstrap data and scoped convenience APIs', async () => {
        const bridge = mocks.bridge!;

        expect(bridge.system).toEqual(bootstrap.system);
        expect(bridge.paths).toEqual(bootstrap.paths);
        expect(bridge.versions).toEqual(bootstrap.versions);
        expect(bridge.config.get()).toEqual(liveConfig);
        expect(bridge.uuid.create()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        await expect(bridge.config.save(testConfig)).resolves.toEqual(testConfig);
        expect(mocks.invoke).toHaveBeenCalledWith('qm:config:save', testConfig);
        expect(bridge.config.get()).toEqual(testConfig);
        bridge.frame.setZoomFactor(1.25);
        expect(mocks.setZoomFactor).toHaveBeenCalledWith(1.25);
        bridge.frame.setZoomFactor(Number.NaN);
        expect(mocks.setZoomFactor).toHaveBeenCalledTimes(1);
    });

    it('does not expose raw IPC or accept unknown channels', async () => {
        const bridge = mocks.bridge!;

        expect(bridge).not.toHaveProperty('ipcRenderer');
        expect(() => bridge.ipc.send('child_process:exec')).toThrow('not allowed');
        await expect(bridge.ipc.invoke('require')).rejects.toThrow('not allowed');
        expect(() => bridge.ipc.on('internal:secret', vi.fn())).toThrow('not allowed');
        expect(mocks.send).not.toHaveBeenCalled();
    });

    it('forwards allowlisted traffic and removes native listeners after the last unsubscribe', () => {
        const bridge = mocks.bridge!;
        const first = vi.fn();
        const second = vi.fn();
        const unsubscribeFirst = bridge.ipc.on('main:on:media-info', first);
        const unsubscribeSecond = bridge.ipc.on('main:on:media-info', second);
        const nativeHandler = mocks.on.mock.calls.at(-1)?.[1];

        bridge.ipc.send('main:on:get-media-info', [{id: '1', path: '/video.mp4'}]);
        expect(mocks.send).toHaveBeenCalledWith('main:on:get-media-info', [{id: '1', path: '/video.mp4'}]);

        nativeHandler?.({sender: 'main'}, {id: '1'});
        expect(first).toHaveBeenCalledWith({id: '1'});
        expect(second).toHaveBeenCalledWith({id: '1'});

        unsubscribeFirst();
        expect(mocks.removeListener).not.toHaveBeenCalled();
        unsubscribeSecond();
        expect(mocks.removeListener).toHaveBeenCalledWith('main:on:media-info', nativeHandler);
    });
});
