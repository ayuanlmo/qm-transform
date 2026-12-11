import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import i18n, {language} from '../../src/i18n';

const getInitialConfig = vi.hoisted(() => vi.fn(() => ({
    theme: {lang: 'en'}
})));

vi.mock('../../src/conf/AppConfig', () => ({getInitialConfig}));

describe('i18n configuration', () => {
    beforeAll(async () => {
        await i18n.changeLanguage('en');
    });

    beforeEach(async () => {
        await i18n.changeLanguage('en');
    });

    it('translates nested keys in Chinese and English', async () => {
        await i18n.changeLanguage('zh-CN');
        expect(i18n.t('cancel')).toBe('取消');
        expect(i18n.t('menu.videoCompress')).toBe('视频压缩');

        await i18n.changeLanguage('en');
        expect(i18n.t('cancel')).toBe('Cancel');
        expect(i18n.t('menu.videoCompress')).toBe('Compress Video');
    });

    it.each([
        ['zh-Cn', '取消'],
        ['zh-Tw', '關閉']
    ])('supports the legacy %s language alias', async (locale, expected) => {
        await i18n.changeLanguage(locale);
        expect(i18n.t(locale === 'zh-Cn' ? 'cancel' : 'close')).toBe(expected);
    });

    it('shares Japanese resources between jp and ja', async () => {
        await i18n.changeLanguage('jp');
        const japanese = i18n.t('cancel');

        await i18n.changeLanguage('ja');
        expect(i18n.t('cancel')).toBe(japanese);
        expect(japanese).not.toBe('Cancel');
    });

    it('falls back to English for missing keys', async () => {
        await i18n.changeLanguage('fr');
        expect(i18n.t('a.key.that.does.not.exist')).toBe('a.key.that.does.not.exist');
        expect(i18n.getResource('en', 'translation', 'cancel')).toBe('Cancel');
    });

    it('interpolates values in translated strings', async () => {
        await i18n.changeLanguage('zh-CN');
        expect(i18n.t('otherSetting.preventLowPowerModeDesc', {os: 'Windows'})).toContain('Windows');
    });

    it('supports dynamic keys', async () => {
        await i18n.changeLanguage('en');
        expect(i18n.t(`menu.${'videoCompress'}`)).toBe('Compress Video');
    });

    it('settles on the last language after rapid changes', async () => {
        await Promise.all([
            i18n.changeLanguage('zh-CN'),
            i18n.changeLanguage('en')
        ]);

        expect(i18n.language).toBe('en');
        expect(i18n.t('cancel')).toBe('Cancel');
    });

    it('exposes the supported language picker values', () => {
        expect(language.map(({value}) => value)).toEqual([
            'zh-CN',
            'zh-SG',
            'zh-TW',
            'zh-HK',
            'en',
            'fi',
            'fr',
            'de',
            'ru',
            'ko',
            'jp'
        ]);
    });
});
