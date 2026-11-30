import path from "path";
import {existsSync, readFileSync} from "node:fs";
import Logger from "../lib/Logger";
import {appConfigDir, appOutputDir} from "../lib/Dir";
import {normalizeConfig} from "./DefaultConfig";

const configFileDir: string = path.resolve(appConfigDir, 'Conf.t.json');

/**
 * 配置文件的唯一读取入口：解析、字段校验、默认值补全和版本迁移都在这里完成。
 * 即使 JSON 损坏或字段类型错误，调用方也一定能拿到完整可用的配置。
 */
export const getLocalConfigAsMain = (locale: string = 'en'): IDefaultSettingConfig => {
    let raw: unknown = null;

    if (existsSync(configFileDir)) {
        try {
            raw = JSON.parse(readFileSync(configFileDir, 'utf8'));
        } catch (error) {
            Logger.error('Failed to parse config file:', error);
        }
    }

    return normalizeConfig(raw, {
        platform: process.platform,
        locale,
        outputDir: appOutputDir
    });
};
