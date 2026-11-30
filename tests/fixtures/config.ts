export const testConfig: IDefaultSettingConfig = {
    schemaVersion: 1,
    theme: {
        lang: 'en',
        appearance: 'auto',
        navigationAppearance: 'default',
        zoomFactor: '100'
    },
    output: {
        outputPath: 'C:\\Users\\test\\AppData\\Local\\QM-Transform\\output',
        parallelTasks: 2,
        codecType: 'CPU',
        codecMethod: 'amf',
        fileNameSpase: 'origin',
        customNameRule: ''
    },
    player: {
        playerType: 'wmp',
        playerPath: 'C:\\Program Files (x86)\\Windows Media Player\\wmplayer.exe'
    },
    other: {
        logLevel: 'info'
    }
};
