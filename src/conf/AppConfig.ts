import {qm} from "../utils/Global";
import {DefaultSettingConfig} from "./DefaultSettingConfig";
import {getDetectedLanguage} from "../utils/languageDetect";

const AppConfig = {
    appName: 'QM-Transform',
    platform: qm.system.platform,
    tmpdir: qm.paths.tempDir,
    arch: qm.system.arch,
    homedir: qm.system.homedir,
    appHomedir: qm.paths.appHomeDir,
    appRepository: 'https://github.com/ayuanlmo/qm-transform',
    authorGitHubHome: 'https://github.com/ayuanlmo/'
} as const;

export const getLocalConfig = (): IDefaultSettingConfig => {
    const localConf: IDefaultSettingConfig = qm.config.initial ?? {
        ...DefaultSettingConfig,
        theme: {
            ...DefaultSettingConfig.theme,
            lang: getDetectedLanguage()
        }
    };

    return mergeConfig(DefaultSettingConfig, localConf);
};

export const mergeConfig = (target: any, source: any): any => {
    const output = {...target};

    for (const key in source) {
        if (source[key] !== null && typeof source[key] === 'object' && !Array.isArray(source[key])) {
            output[key] = mergeConfig(output[key] || {}, source[key]);
        } else {
            output[key] = source[key];
        }
    }

    return output;
};

export const saveConfig = (config: IDefaultSettingConfig): Promise<void> => {
    return qm.config.save(config);
};

export default AppConfig;
