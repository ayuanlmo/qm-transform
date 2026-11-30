import {randomUUID} from 'node:crypto';
import {
    type Dirent,
    mkdirSync,
    readdirSync,
    renameSync,
    rmdirSync,
    rmSync,
    statSync,
    unlinkSync,
    writeFileSync
} from 'node:fs';
import {arch, homedir, platform, release, tmpdir, userInfo} from 'node:os';
import {join, resolve} from 'node:path';
import {app, type BrowserWindow, ipcMain, type IpcMainEvent, type IpcMainInvokeEvent} from 'electron';
import {getLocalConfigAsMain} from '../bin/Conf';
import {normalizeConfig} from '../bin/DefaultConfig';
import {appConfigDir, appHomeDir, appOutputDir, appTempDir} from '../lib/Dir';
import Logger from '../lib/Logger';
import type {IRuntimeBootstrap, ITempFileInfo} from '../shared/preload';

const configFile: string = resolve(appConfigDir, 'Conf.t.json');

const getAppLocale = (): string => {
    try {
        return app?.getLocale?.() ?? 'en';
    } catch {
        return 'en';
    }
};

const getUsername = (): string => {
    try {
        return userInfo().username;
    } catch {
        return '';
    }
};

export const createRuntimeBootstrap = (): IRuntimeBootstrap => {
    try {
        mkdirSync(appOutputDir, {recursive: true});
    } catch (error) {
        Logger.warn('Failed to create the default output directory:', error);
    }

    return {
        appName: 'QM-Transform',
        system: {
            platform: platform(),
            arch: arch(),
            osType: process.platform,
            osRelease: release(),
            username: getUsername(),
            homedir: homedir(),
            tmpdir: tmpdir()
        },
        paths: {
            appHomeDir,
            configFile,
            tempDir: appTempDir,
            outputDir: appOutputDir
        },
        versions: {
            node: process.versions.node,
            electron: process.versions.electron,
            chrome: process.versions.chrome,
            v8: process.versions.v8
        },
        config: getLocalConfigAsMain(getAppLocale())
    };
};

const assertTrustedSender = (event: IpcMainEvent | IpcMainInvokeEvent, window: BrowserWindow): void => {
    if (event.sender !== window.webContents || event.senderFrame !== event.sender.mainFrame)
        throw new Error('Untrusted IPC sender.');
};

const saveConfig = (config: IDefaultSettingConfig): void => {
    if (!config || typeof config !== 'object' || Array.isArray(config))
        throw new Error('Invalid application config.');

    // 保存前重新归一化，避免前端旧状态或错误类型直接落入配置文件。
    const normalized: IDefaultSettingConfig = normalizeConfig(config, {
        platform: platform(),
        locale: getAppLocale(),
        outputDir: appOutputDir
    });
    const temporaryFile: string = `${configFile}.${randomUUID()}.tmp`;

    try {
        writeFileSync(temporaryFile, JSON.stringify(normalized, null, 4), 'utf8');
        renameSync(temporaryFile, configFile);
    } catch (error) {
        rmSync(temporaryFile, {force: true});
        throw error;
    }
};

const getTempFileInfo = (): ITempFileInfo => {
    let size: number = 0;
    let entries: Dirent[] = [];

    try {
        entries = readdirSync(appTempDir, {withFileTypes: true});
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
            throw error;
    }

    for (const entry of entries) {
        if (entry.isDirectory() || entry.isSymbolicLink()) continue;

        const stats = statSync(join(appTempDir, entry.name));

        if (stats.isFile()) size += stats.size;
    }

    return {size: Math.ceil(size / 1024), total: entries.length};
};

const clearDirectory = (directory: string): void => {
    let entries: Dirent[] = [];

    try {
        entries = readdirSync(directory, {withFileTypes: true});
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
        throw error;
    }

    for (const entry of entries) {
        const target: string = join(directory, entry.name);

        if (entry.isDirectory()) {
            clearDirectory(target);
            rmdirSync(target);
        } else unlinkSync(target);
    }
};

class RuntimeIpc {
    constructor(private readonly window: BrowserWindow) {
        ipcMain.handle('qm:config:save', (event, config: IDefaultSettingConfig): void => {
            assertTrustedSender(event, this.window);
            saveConfig(config);
        });
        ipcMain.handle('qm:temp:info', (event): ITempFileInfo => {
            assertTrustedSender(event, this.window);

            return getTempFileInfo();
        });
        ipcMain.handle('qm:temp:clear', (event): void => {
            assertTrustedSender(event, this.window);
            clearDirectory(appTempDir);
        });
    }
}

export default RuntimeIpc;
