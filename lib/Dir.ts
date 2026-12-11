import {mkdirSync} from "fs";
import {join, resolve} from "path";
import {homedir, platform, tmpdir} from "os";

export const isWin32 = platform() === 'win32';

/**
 * Windows 上用 %LOCALAPPDATA% 而不是拼 homedir()：MSIX 包内的已知文件夹由文件系统层重定向到
 * Packages\<PFN>\LocalCache，而重定向认的是这个已知文件夹本身，跟路径怎么拼出来的无关。
 * 环境变量是系统给出的权威值（用户挪过 AppData 时它跟着变），未打包时它仍等于
 * %USERPROFILE%\AppData\Local，所以老 exe 用户的目录一个字节都不用动。
 * 注意别改成 app.getPath：Electron 只暴露 Roaming 那一侧（appData/userData/sessionData），
 * 'localAppData' 会直接抛 "Failed to get 'localAppData' path"。
 * 主进程在启动时把这些路径通过 preload bootstrap 传给渲染进程，渲染进程不再自行计算。
 */
const windowsLocalAppData: string = process.env.LOCALAPPDATA ?? resolve(homedir(), 'AppData', 'Local');

export const appHomeDir: string = isWin32 ? join(windowsLocalAppData, 'QM-Transform') : resolve(homedir(), '.QM-Transform');
export const appConfigDir: string = resolve(appHomeDir, 'config');
export const appTempDir: string = resolve(tmpdir(), 'QM-Transform');
export const appOutputDir: string = resolve(appHomeDir, 'output');

// 本模块由 main.ts 第一个 import，此处的异常会在 app.whenReady() 之前终止进程，
// 且用户只会看到"应用双击没反应"。目录不可写时降级为告警，让应用仍能启动并定位问题。
(() => {
    'use strict';
    [appHomeDir, appConfigDir, appTempDir, appOutputDir].forEach((dir: string): void => {
        try {
            mkdirSync(dir, {recursive: true});
        } catch (e) {
            console.error(`[Dir] failed to create ${dir}:`, (e as Error).message);
        }
    });
})();
