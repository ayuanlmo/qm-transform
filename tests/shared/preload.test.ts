import {describe, expect, it} from 'vitest';
import {
    type IRuntimeBootstrap,
    isMainEventChannel,
    isRendererInvokeChannel,
    isRendererSendChannel,
    parseRuntimeBootstrap,
    RUNTIME_BOOTSTRAP_PREFIX
} from '../../shared/preload';
import {testConfig} from '../fixtures/config';

const bootstrap: IRuntimeBootstrap = {
    appName: 'QM-Transform',
    system: {
        platform: 'win32',
        arch: 'x64',
        osType: 'Windows_NT',
        osRelease: '10.0.26200',
        username: 'tester',
        homedir: 'C:\\Users\\tester',
        tmpdir: 'C:\\Temp'
    },
    paths: {
        appHomeDir: 'C:\\Users\\tester\\AppData\\Local\\QM-Transform',
        configFile: 'C:\\Users\\tester\\AppData\\Local\\QM-Transform\\config\\Conf.t.json',
        tempDir: 'C:\\Temp\\QM-Transform',
        outputDir: 'C:\\Users\\tester\\AppData\\Local\\QM-Transform\\output'
    },
    versions: {node: '22.13.0', electron: '35.0.3', chrome: '134.0.6998', v8: '13.4'},
    config: testConfig
};

const encode = (value: unknown): string[] => [
    `${RUNTIME_BOOTSTRAP_PREFIX}${encodeURIComponent(JSON.stringify(value))}`
];

describe('runtime bootstrap', () => {
    it('restores paths containing spaces, Unicode and backslashes', () => {
        const value = {
            ...bootstrap,
            paths: {...bootstrap.paths, outputDir: 'D:\\媒体 文件\\output'}
        };

        expect(parseRuntimeBootstrap(['electron', ...encode(value)])).toEqual(value);
    });

    it('rejects missing and malformed bootstrap arguments', () => {
        expect(() => parseRuntimeBootstrap(['electron'])).toThrow('missing');
        expect(() => parseRuntimeBootstrap([`${RUNTIME_BOOTSTRAP_PREFIX}%7B`])).toThrow('Failed to parse');
        expect(() => parseRuntimeBootstrap(encode(null))).toThrow('must be an object');
    });

    it('rejects incomplete or invalid runtime data', () => {
        expect(() => parseRuntimeBootstrap(encode({...bootstrap, system: {platform: 'win32'}})))
            .toThrow('system info is invalid');
        expect(() => parseRuntimeBootstrap(encode({...bootstrap, paths: {...bootstrap.paths, tempDir: 1}})))
            .toThrow('paths are invalid');
        expect(() => parseRuntimeBootstrap(encode({...bootstrap, versions: {...bootstrap.versions, node: null}})))
            .toThrow('versions are invalid');
        expect(() => parseRuntimeBootstrap(encode({...bootstrap, config: null})))
            .toThrow('config is invalid');
        expect(() => parseRuntimeBootstrap(encode({...bootstrap, config: 'invalid'})))
            .toThrow('config is invalid');
    });
});

describe('preload IPC allowlists', () => {
    it('accepts the privileged bridge channels and normal application channels', () => {
        expect(isRendererInvokeChannel('qm:config:save')).toBe(true);
        expect(isRendererInvokeChannel('qm:temp:info')).toBe(true);
        expect(isRendererInvokeChannel('window:get-media-types')).toBe(true);
        expect(isRendererSendChannel('main:on:get-media-info')).toBe(true);
        expect(isMainEventChannel('main:on:media-info')).toBe(true);
    });

    it('rejects arbitrary Node, Electron and unknown channels', () => {
        expect(isRendererInvokeChannel('child_process:exec')).toBe(false);
        expect(isRendererInvokeChannel('qm:config:read-raw-file')).toBe(false);
        expect(isRendererSendChannel('require')).toBe(false);
        expect(isMainEventChannel('internal:secret')).toBe(false);
    });
});
