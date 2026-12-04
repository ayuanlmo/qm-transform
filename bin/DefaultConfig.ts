import {platform as getPlatform} from 'node:os';
import {
    appleQuickTimePlayerDefaultPath,
    CONFIG_SCHEMA_VERSION,
    normalizeLanguage,
    windowsMediaPlayerDefaultPath
} from '../shared/config';
import {DefaultSettingConfigSchema} from '../shared/configSchema';

export interface IDefaultConfigContext {
    outputDir: string;
    platform?: NodeJS.Platform;
    locale?: string;
}

export type TConfigRecoveryStatus = 'ok' | 'migrated' | 'recovered';

export interface IConfigRecovery {
    config: IDefaultSettingConfig;
    status: TConfigRecoveryStatus;
    error?: unknown;
}

type ConfigRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is ConfigRecord =>
    !!value && typeof value === 'object' && !Array.isArray(value);

export class ConfigValidationError extends Error {
    constructor(public readonly issues: unknown) {
        super('Invalid application config.');
        this.name = 'ConfigValidationError';
    }
}

export const createDefaultConfig = (context: IDefaultConfigContext): IDefaultSettingConfig => {
    const currentPlatform: NodeJS.Platform = context.platform ?? getPlatform();
    let playerType: string = '';
    let playerPath: string = '';

    if (currentPlatform === 'win32') {
        playerType = 'wmp';
        playerPath = windowsMediaPlayerDefaultPath;
    } else if (currentPlatform === 'darwin') {
        playerType = 'qtp';
        playerPath = appleQuickTimePlayerDefaultPath;
    }

    return {
        schemaVersion: CONFIG_SCHEMA_VERSION,
        theme: {
            lang: normalizeLanguage(context.locale ?? 'en'),
            appearance: 'auto',
            navigationAppearance: 'default',
            zoomFactor: '100'
        },
        output: {
            outputPath: context.outputDir,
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
};

const migrateConfig = (source: ConfigRecord): { value: ConfigRecord; migrated: boolean } => {
    const value: ConfigRecord = {...source};
    const previousVersion: unknown = value.schemaVersion;
    const migrated: boolean = previousVersion !== CONFIG_SCHEMA_VERSION;

    value.schemaVersion = CONFIG_SCHEMA_VERSION;

    if (isRecord(value.output) && typeof value.output.parallelTasks === 'string') {
        const parsed: number = Number(value.output.parallelTasks);

        if (Number.isFinite(parsed)) value.output = {...value.output, parallelTasks: parsed};
    }

    return {value, migrated};
};

export const validateConfig = (raw: unknown): IDefaultSettingConfig => {
    const result = DefaultSettingConfigSchema.safeParse(raw);

    if (!result.success)
        throw new ConfigValidationError(result.error.issues);

    return result.data;
};

export const recoverConfig = (raw: unknown, context: IDefaultConfigContext): IConfigRecovery => {
    const defaults: IDefaultSettingConfig = createDefaultConfig(context);

    if (!isRecord(raw))
        return {config: defaults, status: 'recovered', error: new Error('Config must be an object.')};

    const {value, migrated} = migrateConfig(raw);

    try {
        return {
            config: validateConfig(value),
            status: migrated ? 'migrated' : 'ok'
        };
    } catch (error) {
        return {config: defaults, status: 'recovered', error};
    }
};

export const normalizeConfig = (raw: unknown, context: IDefaultConfigContext): IDefaultSettingConfig =>
    recoverConfig(raw, context).config;
