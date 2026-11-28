import {qm} from "../utils/Global";

export const windowsMediaPlayerDefaultPath: string = 'C:\\Program Files (x86)\\Windows Media Player\\wmplayer.exe';
export const appleQuickTimePlayerDefaultPath: string = '/Applications/QuickTime Player.app';

let playerType: string = '';
let playerPath: string = '';

if (qm.system.platform === 'win32') {
    playerType = 'wmp';
    playerPath = windowsMediaPlayerDefaultPath;
} else if (qm.system.platform === 'darwin') {
    playerType = 'qtp';
    playerPath = appleQuickTimePlayerDefaultPath;
}

export const DefaultSettingConfig: IDefaultSettingConfig = {
    theme: {
        lang: 'en',
        appearance: 'auto',
        navigationAppearance: 'default',
        zoomFactor: '100'
    },
    output: {
        outputPath: qm.paths.outputDir,
        parallelTasks: 2,
        codecType: 'CPU',
        codecMethod: 'amf',
        fileNameSpase: 'origin',
        customNameRule: ''
    },
    player: {
        playerType,
        playerPath
    },
    other: {
        logLevel: 'info'
    }
};
