import {existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterAll, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import type {BrowserWindow} from 'electron';
import RuntimeIpc, {createRuntimeBootstrap} from '../../app/RuntimeIpc';
import {testConfig} from '../fixtures/config';

const mocks = vi.hoisted(() => ({
    handlers: new Map<string, (...args: any[]) => any>(),
    listeners: new Map<string, (...args: any[]) => any>(),
    paths: {root: '', appHomeDir: '', appConfigDir: '', appTempDir: ''}
}));

vi.mock('electron', () => ({
    ipcMain: {
        handle: (channel: string, handler: (...args: any[]) => any): void => {
            mocks.handlers.set(channel, handler);
        },
        on: (channel: string, handler: (...args: any[]) => any): void => {
            mocks.listeners.set(channel, handler);
        }
    }
}));

vi.mock('../../lib/Dir', async () => {
    const {mkdtempSync} = await import('node:fs');
    const {tmpdir} = await import('node:os');
    const {join} = await import('node:path');
    const root = mkdtempSync(join(tmpdir(), 'qm-runtime-ipc-'));

    mocks.paths = {
        root,
        appHomeDir: join(root, 'home'),
        appConfigDir: join(root, 'home', 'config'),
        appTempDir: join(root, 'temp')
    };

    return {
        appHomeDir: mocks.paths.appHomeDir,
        appConfigDir: mocks.paths.appConfigDir,
        appTempDir: mocks.paths.appTempDir,
        appOutputDir: join(mocks.paths.appHomeDir, 'output')
    };
});

vi.mock('../../bin/Conf', async () => {
    const {testConfig} = await import('../fixtures/config');

    return {getLocalConfigAsMain: () => testConfig};
});

const mainFrame = {};
const trustedWindow = {
    webContents: {sender: {mainFrame}, mainFrame}
} as unknown as BrowserWindow;
const trustedEvent = {sender: trustedWindow.webContents, senderFrame: mainFrame};

beforeAll(() => {
    mkdirSync(mocks.paths.appConfigDir, {recursive: true});
    mkdirSync(mocks.paths.appTempDir, {recursive: true});
    new RuntimeIpc(trustedWindow);
});

beforeEach(() => {
    rmSync(mocks.paths.appTempDir, {recursive: true, force: true});
    rmSync(mocks.paths.appConfigDir, {recursive: true, force: true});
    mkdirSync(mocks.paths.appTempDir, {recursive: true});
    mkdirSync(mocks.paths.appConfigDir, {recursive: true});
});

afterAll(() => {
    rmSync(mocks.paths.root, {recursive: true, force: true});
});

describe('runtime IPC', () => {
    it('creates the default output directory and exposes main-process paths', () => {
        const bootstrap = createRuntimeBootstrap();

        expect(existsSync(join(mocks.paths.appHomeDir, 'output'))).toBe(true);
        expect(bootstrap.paths).toMatchObject({
            appHomeDir: mocks.paths.appHomeDir,
            configFile: join(mocks.paths.appConfigDir, 'Conf.t.json'),
            tempDir: mocks.paths.appTempDir,
            outputDir: join(mocks.paths.appHomeDir, 'output')
        });
        expect(bootstrap.system.platform).toBe(process.platform);
        expect(bootstrap.config).toEqual(testConfig);
    });

    it('rejects other windows and child frames before touching the filesystem', async () => {
        const save = mocks.handlers.get('qm:config:save');

        expect(() => save?.({sender: {}, senderFrame: mainFrame}, {theme: {lang: 'en'}}))
            .toThrow('Untrusted IPC sender');
        expect(() => save?.({sender: trustedWindow.webContents, senderFrame: {}}, {theme: {lang: 'en'}}))
            .toThrow('Untrusted IPC sender');
        expect(readdirSync(mocks.paths.appConfigDir)).toEqual([]);
    });

    it('serves current config and rejects invalid saves', () => {
        const readEvent = {...trustedEvent, returnValue: undefined};

        mocks.listeners.get('qm:config:get')?.(readEvent);
        expect(readEvent.returnValue).toEqual(testConfig);

        const invalid = {theme: {lang: 'zh-CN'}} as IDefaultSettingConfig;

        expect(() => mocks.handlers.get('qm:config:save')?.(trustedEvent, invalid)).toThrow('Invalid application config.');
        expect(readdirSync(mocks.paths.appConfigDir)).toEqual([]);
    });

    it('saves config atomically through the trusted renderer', () => {
        const config = {
            ...testConfig,
            theme: {...testConfig.theme, lang: 'zh-CN'}
        } as IDefaultSettingConfig;

        expect(mocks.handlers.get('qm:config:save')?.(trustedEvent, config)).toEqual(config);
        expect(JSON.parse(readFileSync(join(mocks.paths.appConfigDir, 'Conf.t.json'), 'utf8'))).toEqual(config);
        expect(readdirSync(mocks.paths.appConfigDir)).toEqual(['Conf.t.json']);
    });

    it('reports and clears only the application temp directory', async () => {
        writeFileSync(join(mocks.paths.appTempDir, 'first.tmp'), Buffer.alloc(1024));
        mkdirSync(join(mocks.paths.appTempDir, 'nested'));
        writeFileSync(join(mocks.paths.appTempDir, 'nested', 'second.tmp'), Buffer.alloc(1024));
        const outsideFile = join(mocks.paths.root, 'outside.tmp');

        writeFileSync(outsideFile, 'keep');
        expect(mocks.handlers.get('qm:temp:info')?.(trustedEvent)).toEqual({size: 1, total: 2});

        mocks.handlers.get('qm:temp:clear')?.(trustedEvent);

        expect(readdirSync(mocks.paths.appTempDir)).toEqual([]);
        expect(readFileSync(outsideFile, 'utf8')).toBe('keep');
    });
});
