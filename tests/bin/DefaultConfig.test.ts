import {describe, expect, it} from 'vitest';
import {createDefaultConfig, normalizeConfig} from '../../bin/DefaultConfig';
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

    it('fills missing keys and repairs invalid field types', () => {
        const normalized = normalizeConfig({
            schemaVersion: 0,
            theme: {lang: 'ja-JP', appearance: 'black', zoomFactor: '200'},
            output: {parallelTasks: '3', codecType: 'GPU', codecMethod: 'nvenc'},
            other: null,
            removedInFuture: true
        }, context);

        expect(normalized).toEqual({
            schemaVersion: CONFIG_SCHEMA_VERSION,
            theme: {lang: 'jp', appearance: 'auto', navigationAppearance: 'default', zoomFactor: '100'},
            output: {
                outputPath: '/output',
                parallelTasks: 3,
                codecType: 'GPU',
                codecMethod: 'nvenc',
                fileNameSpase: 'origin',
                customNameRule: ''
            },
            player: {playerType: '', playerPath: ''},
            other: {logLevel: 'info'}
        });
    });

    it('preserves valid user values and clamps parallel task counts', () => {
        const normalized = normalizeConfig({
            theme: {lang: 'zh-TW', appearance: 'dark', navigationAppearance: 'collapse', zoomFactor: '125'},
            output: {
                outputPath: '/media/out',
                parallelTasks: 9,
                codecType: 'GPU',
                codecMethod: 'qsv',
                fileNameSpase: 'custom',
                customNameRule: '{name}'
            },
            player: {playerType: 'vlc', playerPath: '/usr/bin/vlc'},
            other: {logLevel: 'debug'}
        }, context);

        expect(normalized).toMatchObject({
            theme: {lang: 'zh-TW', appearance: 'dark', navigationAppearance: 'collapse', zoomFactor: '125'},
            output: {
                outputPath: '/media/out',
                parallelTasks: 5,
                codecType: 'GPU',
                codecMethod: 'qsv',
                fileNameSpase: 'custom',
                customNameRule: '{name}'
            },
            player: {playerType: 'vlc', playerPath: '/usr/bin/vlc'},
            other: {logLevel: 'debug'}
        });
    });

    it('falls back to defaults for malformed top-level config values', () => {
        for (const raw of [null, undefined, 'broken', [], {theme: null, output: 42}]) {
            expect(normalizeConfig(raw, context)).toEqual(createDefaultConfig(context));
        }
    });
});
