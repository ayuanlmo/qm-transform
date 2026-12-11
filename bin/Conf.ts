import path from "path";
import {copyFileSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import Logger from "../lib/Logger";
import {appConfigDir, appOutputDir} from "../lib/Dir";
import {createDefaultConfig, recoverConfig} from "./DefaultConfig";

const configFileDir: string = path.resolve(appConfigDir, 'Conf.t.json');

const writeConfigFile = (config: IDefaultSettingConfig): void => {
    const temporaryFile: string = `${configFileDir}.${randomUUID()}.tmp`;

    try {
        writeFileSync(temporaryFile, JSON.stringify(config, null, 4), 'utf8');
        renameSync(temporaryFile, configFileDir);
    } catch (error) {
        rmSync(temporaryFile, {force: true});
        throw error;
    }
};

const backupInvalidConfig = (config: IDefaultSettingConfig, reason: unknown): void => {
    try {
        const timestamp: string = new Date().toISOString().replace(/[:.]/g, '-');

        copyFileSync(configFileDir, `${configFileDir}.invalid-${timestamp}`);
        writeConfigFile(config);
        Logger.error('[Conf] invalid config restored from defaults:', reason);
    } catch (error) {
        Logger.error('[Conf] failed to restore invalid config:', error);
    }
};

/**
 * 配置文件的唯一读取入口：解析、迁移、严格校验和恢复策略都在这里完成。
 * 旧版本配置先迁移；迁移后仍不合法时备份原文件并恢复默认值。
 */
export const getLocalConfigAsMain = (locale: string = 'en'): IDefaultSettingConfig => {
    const context = {
        platform: process.platform,
        locale,
        outputDir: appOutputDir
    };
    const hasFile: boolean = existsSync(configFileDir);
    let raw: unknown = null;

    if (hasFile) {
        try {
            raw = JSON.parse(readFileSync(configFileDir, 'utf8'));
        } catch (error) {
            const defaults: IDefaultSettingConfig = createDefaultConfig(context);

            backupInvalidConfig(defaults, error);
            return defaults;
        }
    }

    const recovery = recoverConfig(raw, context);

    if (hasFile && recovery.status !== 'ok') {
        if (recovery.status === 'recovered')
            backupInvalidConfig(recovery.config, recovery.error);
        else {
            try {
                writeConfigFile(recovery.config);
                Logger.info('[Conf] migrated config to schema version', recovery.config.schemaVersion);
            } catch (error) {
                Logger.error('[Conf] failed to persist migrated config:', error);
            }
        }
    }

    return recovery.config;
};
