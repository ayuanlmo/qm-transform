/**
 * Shared configuration contract and platform-neutral constants.
 * Default values, file parsing and migration live in the main process;
 * the renderer only consumes the normalized result.
 */
export const CONFIG_SCHEMA_VERSION = 1;

export const SUPPORTED_LANGUAGES = [
    'zh-CN', 'zh-SG', 'zh-TW', 'zh-HK', 'en', 'fi', 'fr', 'de', 'ru', 'ko', 'jp'
] as const;

export type SupportedLang = typeof SUPPORTED_LANGUAGES[number];

export const windowsMediaPlayerDefaultPath: string = 'C:\\Program Files (x86)\\Windows Media Player\\wmplayer.exe';
export const appleQuickTimePlayerDefaultPath: string = '/Applications/QuickTime Player.app';

export const normalizeLanguage = (locale: string): SupportedLang => {
    const normalized = (locale || 'en').replace('_', '-');
    const parts = normalized.split('-');
    const lang = parts[0]?.toLowerCase() ?? 'en';
    const region = parts[1]?.toUpperCase();

    if (lang === 'zh') {
        if (region === 'TW') return 'zh-TW';
        if (region === 'HK' || region === 'MO') return 'zh-HK';
        if (region === 'SG') return 'zh-SG';
        return 'zh-CN';
    }

    if (lang === 'ja') return 'jp';

    const candidate = region ? `${lang}-${region}` : lang;

    if ((SUPPORTED_LANGUAGES as readonly string[]).includes(candidate))
        return candidate as SupportedLang;

    return SUPPORTED_LANGUAGES.find((item): boolean => item.startsWith(lang)) ?? 'en';
};
