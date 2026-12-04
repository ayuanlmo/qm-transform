import {qm} from "../utils/Global";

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

export const getInitialConfig = (): IDefaultSettingConfig => qm.config.get();

export const saveConfig = (config: IDefaultSettingConfig): Promise<IDefaultSettingConfig> => {
    return qm.config.save(config);
};

export default AppConfig;
