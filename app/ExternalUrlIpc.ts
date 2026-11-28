import {ipcMain, shell} from "electron";
import Logger from "../lib/Logger";

const allowedOrigins: ReadonlySet<string> = new Set([
    'https://github.com',
    'https://www.zcool.com.cn'
]);

/**
 * @class ExternalUrlIpc
 * @constructor
 * @author ayuanlmo
 * @description 应用程序外部链接Ipc
 * **/
class ExternalUrlIpc {
    constructor() {
        this.initHandles();
    }

    private initHandles(): void {
        ipcMain.on('window:on:open-external-url', async (_event, payload: unknown) => {
            try {
                if (!payload || typeof payload !== 'object' || !('url' in payload) || typeof payload.url !== 'string')
                    throw new Error('Invalid URL payload');

                const url = new URL(payload.url);

                if (url.protocol !== 'https:' || url.username || url.password || !allowedOrigins.has(url.origin))
                    throw new Error('Invalid URL');

                await shell.openExternal(url.href);
            } catch (e) {
                Logger.error(e);
            }
        });
    }
}

export default ExternalUrlIpc;
