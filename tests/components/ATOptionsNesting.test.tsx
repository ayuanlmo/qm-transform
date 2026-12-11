// @vitest-environment jsdom
import * as React from 'react';
import {act, fireEvent, render, screen} from '@testing-library/react';
import {I18nextProvider} from 'react-i18next';
import {beforeAll, describe, expect, it, vi} from 'vitest';
import i18n from '../../src/i18n';
import ATOptions, {IATOptionsRef} from '../../src/components/AT/ATOptions';

vi.mock('../../src/components/Task/TaskFormats', () => ({
    default: (): React.JSX.Element => <select aria-label="Format"/>
}));
vi.mock('../../src/components/FluentTemplates/Dialog', () => ({
    default: ({open, title, surface, footer}: {
        open: boolean;
        title: string;
        surface: React.ReactNode;
        footer?: React.ReactNode;
    }): React.JSX.Element | null => open
        ? <div data-testid={`dialog-${title}`}>{surface}{footer}</div>
        : null
}));

const mediaInfo = {
    id: 'audio-1',
    optFormat: 'mp3',
    audioParams: {
        codec: 'mp3',
        bitrate: '192k',
        sampleRate: 44100,
        channels: 2
    }
} as unknown as IMediaInfo;

describe('ATOptions nested confirmation dialog', () => {
    beforeAll(async () => {
        await i18n.changeLanguage('en');
    });

    it('renders the mono confirmation inside the options dialog', () => {
        const ref = React.createRef<IATOptionsRef>();

        render(
            <I18nextProvider i18n={i18n}>
                <ATOptions ref={ref} mediaInfo={mediaInfo}/>
            </I18nextProvider>
        );

        act(() => ref.current?.open());
        const optionsDialog = screen.getByTestId('dialog-Options');
        const channelSelect = screen.getAllByRole('combobox').at(-1)!;

        fireEvent.change(channelSelect, {target: {value: '1'}});

        expect(optionsDialog.contains(screen.getByTestId('dialog-Switch to Mono?'))).toBe(true);
    });
});
