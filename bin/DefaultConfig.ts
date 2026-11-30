import {platform as getPlatform} from 'node:os';
import type {LogLevel} from 'electron-log';
import {
    appleQuickTimePlayerDefaultPath,
    CONFIG_SCHEMA_VERSION,
    normalizeLanguage,
    windowsMediaPlayerDefaultPath
} from '../shared/config';

export interface IDefaultConfigContext {
    outputDir: string;
    platform?: NodeJS.Platform;
    locale?: string;
}

type ConfigRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is ConfigRecord =>
    !!value && typeof value === 'object' && !Array.isArray(value);

const readString = (value: unknown, fallback: string): string =>
    typeof value === 'string' ? value : fallback;

const readNumber = (value: unknown, fallback: number, min: number, max: number): number => {
    const parsed: number = typeof value === 'number'
        ? value
        : typeof value === 'string' && value.trim() !== ''
            ? Number(value)
            : Number.NaN;

    return Number.isFinite(parsed) ? Math.min(max, Math.max(min, Math.round(parsed))) : fallback;
};

const readEnum = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
    typeof value === 'string' && (allowed as readonly string[]).includes(value) ? value as T : fallback;

const themeAppearances: readonly TThemeType[] = ['auto', 'light', 'dark'];
const navigationAppearances: readonly TNavigationAppearanceType[] = ['default', 'collapse'];
const zoomFactors: readonly ('75' | '100' | '125')[] = ['75', '100', '125'];
const codecTypes: readonly ('CPU' | 'GPU')[] = ['CPU', 'GPU'];
const fileNameSpaces: readonly ('custom' | 'origin')[] = ['custom', 'origin'];
const logLevels: readonly LogLevel[] = ['error', 'warn', 'info', 'verbose', 'debug', 'silly'];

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

/**
 * 旧版本配置的字段改名、结构调整在这里逐个版本迁移。
 * 新增字段不需要迁移：normalizeConfig 会自动补默认值。
 */
const migrateConfig = (source: ConfigRecord): ConfigRecord => source;

export const normalizeConfig = (raw: unknown, context: IDefaultConfigContext): IDefaultSettingConfig => {
    const defaults: IDefaultSettingConfig = createDefaultConfig(context);
    const source: ConfigRecord = isRecord(raw) ? migrateConfig(raw) : {};
    const theme: ConfigRecord = isRecord(source.theme) ? source.theme : {};
    const output: ConfigRecord = isRecord(source.output) ? source.output : {};
    const player: ConfigRecord = isRecord(source.player) ? source.player : {};
    const other: ConfigRecord = isRecord(source.other) ? source.other : {};

    return {
        schemaVersion: CONFIG_SCHEMA_VERSION,
        theme: {
            lang: normalizeLanguage(readString(theme.lang, defaults.theme.lang)),
            appearance: readEnum(theme.appearance, themeAppearances, defaults.theme.appearance),
            navigationAppearance: readEnum(
                theme.navigationAppearance,
                navigationAppearances,
                defaults.theme.navigationAppearance
            ),
            zoomFactor: readEnum(theme.zoomFactor, zoomFactors, defaults.theme.zoomFactor)
        },
        output: {
            outputPath: readString(output.outputPath, defaults.output.outputPath),
            parallelTasks: readNumber(output.parallelTasks, defaults.output.parallelTasks, 1, 5),
            codecType: readEnum(output.codecType, codecTypes, defaults.output.codecType),
            codecMethod: readString(output.codecMethod, defaults.output.codecMethod),
            fileNameSpase: readEnum(output.fileNameSpase, fileNameSpaces, defaults.output.fileNameSpase),
            customNameRule: readString(output.customNameRule, defaults.output.customNameRule)
        },
        player: {
            playerType: readString(player.playerType, defaults.player.playerType),
            playerPath: readString(player.playerPath, defaults.player.playerPath)
        },
        other: {
            logLevel: readEnum(other.logLevel, logLevels, defaults.other.logLevel)
        }
    };
};
