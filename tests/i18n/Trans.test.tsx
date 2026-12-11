// @vitest-environment jsdom
import * as React from 'react';
import {beforeAll, describe, expect, it, vi} from 'vitest';
import {render, screen} from '@testing-library/react';
import {I18nextProvider, Trans} from 'react-i18next';
import i18n from '../../src/i18n';

const getInitialConfig = vi.hoisted(() => vi.fn(() => ({
    theme: {lang: 'en'}
})));

vi.mock('../../src/conf/AppConfig', () => ({getInitialConfig}));

describe('i18n Trans integration', () => {
    beforeAll(async () => {
        await i18n.changeLanguage('zh-CN');
    });

    it('renders interpolation and custom elements', () => {
        render(
            <I18nextProvider i18n={i18n}>
                <Trans
                    i18nKey="about.appOpenSourceNotice"
                    values={{name: 'QM-Transform'}}
                    components={{
                        appName: <strong data-testid="app-name"/>,
                        github: <a href="https://github.com/ayuanlmo/qm-transform">GitHub</a>
                    }}
                />
            </I18nextProvider>
        );

        expect(screen.getByTestId('app-name')).toHaveTextContent('QM-Transform');
        expect(screen.getByRole('link', {name: 'Github'})).toHaveAttribute(
            'href',
            'https://github.com/ayuanlmo/qm-transform'
        );
    });
});
