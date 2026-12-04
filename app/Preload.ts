import {contextBridge, ipcRenderer, type IpcRendererEvent, webFrame, webUtils} from "electron";
import {
    type IpcListener,
    type IQMBridge,
    isMainEventChannel,
    isRendererInvokeChannel,
    isRendererSendChannel,
    parseRuntimeBootstrap
} from "../shared/preload";

const bootstrap = parseRuntimeBootstrap(process.argv);
const readCurrentConfig = (): IDefaultSettingConfig => {
    try {
        const config = ipcRenderer.sendSync('qm:config:get') as IDefaultSettingConfig | undefined;

        return config && typeof config === 'object' ? config : bootstrap.config;
    } catch {
        return bootstrap.config;
    }
};

let currentConfig: IDefaultSettingConfig = readCurrentConfig();

type ChannelSubscription = {
    listeners: Set<IpcListener>;
    handler: (event: IpcRendererEvent, ...args: unknown[]) => void;
};

const channelSubscriptions: Map<string, ChannelSubscription> = new Map();

const subscribeToChannel = (channel: string): ChannelSubscription => {
    const existing: ChannelSubscription | undefined = channelSubscriptions.get(channel);

    if (existing) return existing;

    const subscription: ChannelSubscription = {
        listeners: new Set<IpcListener>(),
        handler: (_event: IpcRendererEvent, ...args: unknown[]): void => {
            for (const listener of subscription.listeners)
                listener(...args);
        }
    };

    channelSubscriptions.set(channel, subscription);
    ipcRenderer.on(channel, subscription.handler);

    return subscription;
};

const dropListeners: Set<(paths: string[]) => void> = new Set();

window.addEventListener('dragover', (event: DragEvent): void => {
    event.preventDefault();
}, true);

window.addEventListener('drop', (event: DragEvent): void => {
    event.preventDefault();

    const files: File[] = Array.from(event.dataTransfer?.files ?? []);

    if (files.length === 0) return;

    const paths: string[] = files.map((file: File): string => {
        try {
            return webUtils.getPathForFile(file);
        } catch {
            return '';
        }
    }).filter((filePath: string): boolean => filePath.length > 0);

    if (paths.length > 0) {
        for (const listener of dropListeners)
            listener(paths);
    }
}, true);

const createUUID = (): string => {
    const bytes = new Uint8Array(16);

    crypto.getRandomValues(bytes);
    bytes[6] = bytes[6] & 0x0f | 0x40;
    bytes[8] = bytes[8] & 0x3f | 0x80;

    const hex = Array.from(bytes, (byte: number): string => byte.toString(16).padStart(2, '0'));

    return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10).join('')}`;
};

const bridge: IQMBridge = {
    system: bootstrap.system,
    paths: bootstrap.paths,
    versions: bootstrap.versions,
    config: {
        get: (): IDefaultSettingConfig => currentConfig,
        save: async (config): Promise<IDefaultSettingConfig> => {
            currentConfig = await ipcRenderer.invoke('qm:config:save', config) as IDefaultSettingConfig;
            return currentConfig;
        }
    },
    temp: {
        info: async (): Promise<{ size: number; total: number }> =>
            await ipcRenderer.invoke('qm:temp:info') as { size: number; total: number },
        clear: async (): Promise<void> => {
            await ipcRenderer.invoke('qm:temp:clear');
        }
    },
    frame: {
        setZoomFactor: (factor: number): void => {
            if (!Number.isFinite(factor) || factor <= 0) return;
            webFrame.setZoomFactor(factor);
        }
    },
    files: {
        onDrop: (listener: (paths: string[]) => void): (() => void) => {
            dropListeners.add(listener);

            return (): void => {
                dropListeners.delete(listener);
            };
        }
    },
    ipc: {
        send: (channel: string, ...args: unknown[]): void => {
            if (!isRendererSendChannel(channel))
                throw new Error(`IPC send channel is not allowed: ${channel}`);

            ipcRenderer.send(channel, ...args);
        },
        invoke: async <T>(channel: string, ...args: unknown[]): Promise<T> => {
            if (!isRendererInvokeChannel(channel))
                throw new Error(`IPC invoke channel is not allowed: ${channel}`);

            return await ipcRenderer.invoke(channel, ...args) as T;
        },
        on: (channel: string, listener: IpcListener): (() => void) => {
            if (!isMainEventChannel(channel))
                throw new Error(`IPC event channel is not allowed: ${channel}`);

            const subscription: ChannelSubscription = subscribeToChannel(channel);

            subscription.listeners.add(listener);

            return (): void => {
                subscription.listeners.delete(listener);

                if (subscription.listeners.size === 0) {
                    ipcRenderer.removeListener(channel, subscription.handler);
                    channelSubscriptions.delete(channel);
                }
            };
        }
    },
    uuid: {
        create: createUUID
    }
};

contextBridge.exposeInMainWorld('qm', bridge);
