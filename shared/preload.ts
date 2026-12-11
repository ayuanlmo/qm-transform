export interface IRuntimeVersions {
    node: string;
    electron: string;
    chrome: string;
    v8: string;
}

export interface ISystemInfo {
    platform: string;
    arch: string;
    osType: string;
    osRelease: string;
    username: string;
    homedir: string;
    tmpdir: string;
}

export interface IRuntimePaths {
    appHomeDir: string;
    configFile: string;
    tempDir: string;
    outputDir: string;
}

export interface IRuntimeBootstrap {
    appName: string;
    system: ISystemInfo;
    paths: IRuntimePaths;
    versions: IRuntimeVersions;
    config: IDefaultSettingConfig;
}

export interface ITempFileInfo {
    size: number;
    total: number;
}

export type IpcListener = (...args: any[]) => void;

export interface IQMBridge {
    system: ISystemInfo;
    paths: IRuntimePaths;
    versions: IRuntimeVersions;
    config: {
        get: () => IDefaultSettingConfig;
        save: (config: IDefaultSettingConfig) => Promise<IDefaultSettingConfig>;
    };
    temp: {
        info: () => Promise<ITempFileInfo>;
        clear: () => Promise<void>;
    };
    frame: {
        setZoomFactor: (factor: number) => void;
    };
    files: {
        onDrop: (listener: (paths: string[]) => void) => () => void;
    };
    ipc: {
        send: (channel: string, ...args: unknown[]) => void;
        invoke: <T = unknown>(channel: string, ...args: unknown[]) => Promise<T>;
        on: (channel: string, listener: IpcListener) => () => void;
    };
    uuid: {
        create: () => string;
    };
}

export const RENDERER_SEND_CHANNELS = [
    'main:on:get-app-version',
    'main:on:get-media-info',
    'main:on:get-update-mode',
    'main:on:check-for-updates',
    'main:on:download-update',
    'main:on:quit-and-install',
    'main:on:player',
    'main:on:task-create:audio-media-transform',
    'main:on:task-create:video-media-transform',
    'main:on:task-create:video-compress',
    'main:on:task-create:audio-extract',
    'main:on:task-create:video-concat',
    'main:on:task-pause',
    'main:on:task-resume',
    'main:on:task-cancel',
    'window:on:close',
    'window:on:mini-size',
    'window:on:max-size',
    'window:on:un-max-size',
    'window:on:open-pas',
    'window:on:pas-is-open',
    'window:on:set-log-level',
    'window:on:open-app-logs-directory',
    'window:on:open-directory',
    'window:on:open-external-url',
    'window:on:select-media-file',
    'window:on:select-media-player-path',
    'window:on:select-output-path',
    'window:on:get-gpu-name',
    'window:on:test-media-name'
] as const;

export const RENDERER_INVOKE_CHANNELS = [
    'window:get-media-types',
    'window:get-local-app-path',
    'qm:config:save',
    'qm:temp:info',
    'qm:temp:clear'
] as const;

export const MAIN_EVENT_CHANNELS = [
    'main:on:get-app-version',
    'main:on:update-mode',
    'main:on:media-info',
    'main:on:media-info:pending',
    'main:on:media-info:complete',
    'main:on:media-transform-progress',
    'main:on:video-concat-progress',
    'main:on:task-end',
    'main:on:task-paused',
    'main:on:task-resumed',
    'main:on:task-cancelled',
    'main:on:error',
    'main:on:update-checking',
    'main:on:update-available',
    'main:on:update-not-available',
    'main:on:update-download-progress',
    'main:on:update-downloaded',
    'main:on:update-error',
    'main:on:pas-is-open',
    'main:on:pas-on',
    'main:on:pas-off',
    'main:on:player-not-exists',
    'main:on:player-file-not-exists',
    'os:theme-change',
    'window:open-about',
    'window:open-setting',
    'window:on:max-size',
    'window:on:un-max-size',
    'window:on:select-media-file',
    'window:on:select-media-player-path',
    'window:on:select-output-path',
    'window:on:get-gpu-name',
    'window:on:test-media-name'
] as const;

const allowedSendChannels: ReadonlySet<string> = new Set(RENDERER_SEND_CHANNELS);
const allowedInvokeChannels: ReadonlySet<string> = new Set(RENDERER_INVOKE_CHANNELS);
const allowedEventChannels: ReadonlySet<string> = new Set(MAIN_EVENT_CHANNELS);

export const isRendererSendChannel = (channel: string): boolean => allowedSendChannels.has(channel);
export const isRendererInvokeChannel = (channel: string): boolean => allowedInvokeChannels.has(channel);
export const isMainEventChannel = (channel: string): boolean => allowedEventChannels.has(channel);

export const RUNTIME_BOOTSTRAP_PREFIX = '--qm-runtime=';

export const parseRuntimeBootstrap = (argv: readonly string[]): IRuntimeBootstrap => {
    const argument: string | undefined = argv.find((item: string): boolean => item.startsWith(RUNTIME_BOOTSTRAP_PREFIX));

    if (!argument)
        throw new Error('Runtime bootstrap argument is missing.');

    try {
        const value: unknown = JSON.parse(decodeURIComponent(argument.slice(RUNTIME_BOOTSTRAP_PREFIX.length)));

        if (!value || typeof value !== 'object')
            throw new Error('Runtime bootstrap must be an object.');

        const bootstrap: IRuntimeBootstrap = value as IRuntimeBootstrap;
        const validStrings = (record: unknown, keys: readonly string[]): boolean =>
            !!record && typeof record === 'object' && keys.every((key: string) =>
                typeof (record as Record<string, unknown>)[key] === 'string'
            );

        if (typeof bootstrap.appName !== 'string')
            throw new Error('Runtime app name is invalid.');

        if (!validStrings(bootstrap.system, ['platform', 'arch', 'osType', 'osRelease', 'username', 'homedir', 'tmpdir']))
            throw new Error('Runtime system info is invalid.');

        if (!validStrings(bootstrap.paths, ['appHomeDir', 'configFile', 'tempDir', 'outputDir']))
            throw new Error('Runtime paths are invalid.');

        if (!validStrings(bootstrap.versions, ['node', 'electron', 'chrome', 'v8']))
            throw new Error('Runtime versions are invalid.');

        if (!bootstrap.config || typeof bootstrap.config !== 'object' || Array.isArray(bootstrap.config))
            throw new Error('Runtime config is invalid.');

        return bootstrap;
    } catch (error) {
        throw new Error(`Failed to parse runtime bootstrap: ${error instanceof Error ? error.message : String(error)}`);
    }
};
