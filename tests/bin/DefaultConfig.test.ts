import {describe, expect, it} from 'vitest';
import {
    ConfigValidationError,
    createDefaultConfig,
    recoverConfig,
    validateConfig
} from '../../bin/DefaultConfig';
import {CONFIG_SCHEMA_VERSION} from '../../shared/config';

const context = {
    outputDir: '/output',
    platform: 'linux' as NodeJS.Platform,
    locale: 'en'
};

describe('DefaultConfig', () => {
    it('creates a complete platform-aware default config', () => {
        const linux = createDefaultConfig(context);
        const windows = createDefaultConfig({...context, platform: 'win32', locale: 'zh-CN'});
        const macos = createDefaultConfig({...context, platform: 'darwin', locale: 'ja-JP'});

        expect(linux).toMatchObject({
            schemaVersion: CONFIG_SCHEMA_VERSION,
            theme: {lang: 'en', appearance: 'auto', navigationAppearance: 'default', zoomFactor: '100'},
            output: {outputPath: '/output', parallelTasks: 2, codecType: 'CPU'},
            player: {playerType: '', playerPath: ''},
            other: {logLevel: 'info'}
        });
        expect(windows.theme.lang).toBe('zh-CN');
        expect(windows.player).toEqual({
            playerType: 'wmp',
            playerPath: 'C:\\Program Files (x86)\\Windows Media Player\\wmplayer.exe'
        });
        expect(macos.theme.lang).toBe('jp');
        expect(macos.player).toEqual({
            playerType: 'qtp',
            playerPath: '/Applications/QuickTime Player.app'
        });
    });

    it('strictly rejects invalid configs before save', () => {
        expect(() => validateConfig({theme: {lang: 'en'}})).toThrow(ConfigValidationError);
        expect(() => validateConfig({
            ...createDefaultConfig(context),
            output: {...createDefaultConfig(context).output, parallelTasks: 65}
        })).toThrow(ConfigValidationError);
    });

    it('migrates legacy configs before validating them', () => {
        const legacy = {
            theme: {lang: 'zh-TW', appearance: 'dark', navigationAppearance: 'collapse', zoomFactor: '125'},
            output: {
                outputPath: '/media/out',
                parallelTasks: '3',
                codecType: 'GPU',
                codecMethod: 'qsv',
                fileNameSpase: 'custom',
                customNameRule: '{name}'
            },
            player: {playerType: 'vlc', playerPath: '/usr/bin/vlc'},
            other: {logLevel: 'debug'}
        };
        const recovery = recoverConfig(legacy, context);

        expect(recovery.status).toBe('migrated');
        expect(recovery.config).toMatchObject({
            schemaVersion: CONFIG_SCHEMA_VERSION,
            output: {parallelTasks: 3}
        });
    });

    it('falls back to defaults when migration cannot produce a valid config', () => {
        for (const raw of [null, 'broken', [], {theme: null, output: 42}, {
            ...createDefaultConfig(context),
            output: {...createDefaultConfig(context).output, parallelTasks: 'many'}
        }]) {
            const recovery = recoverConfig(raw, context);

            expect(recovery.status).toBe('recovered');
            expect(recovery.config).toEqual(createDefaultConfig(context));
        }
    });
});
