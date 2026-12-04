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

describe('ATOptions mono confirmation', () => {
    beforeAll(async () => {
        await i18n.changeLanguage('en');
    });

    it('keeps the options dialog open after confirming mono and changing another option', () => {
        const onUpdate = vi.fn();
        const ref = React.createRef<IATOptionsRef>();

        render(
            <I18nextProvider i18n={i18n}>
                <ATOptions ref={ref} mediaInfo={mediaInfo} onUpdate={onUpdate}/>
            </I18nextProvider>
        );

        act(() => ref.current?.open());
        expect(screen.getByText('Options')).toBeInTheDocument();

        const selects = screen.getAllByRole('combobox');

        fireEvent.change(selects.at(-1)!, {target: {value: '1'}});
        expect(screen.getByText('Switch to Mono?')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', {name: 'Confirm'}));
        expect(onUpdate).toHaveBeenCalledWith({audioParams: expect.objectContaining({channels: 1})});
        expect(screen.getByText('Options')).toBeInTheDocument();

        fireEvent.click(selects[2]);
        fireEvent.change(selects[2], {target: {value: '128k'}});

        expect(screen.getByText('Options')).toBeInTheDocument();
        expect(onUpdate).toHaveBeenCalledWith({audioParams: expect.objectContaining({bitrate: '128k'})});
    });
});
