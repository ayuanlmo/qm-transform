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

describe('ATOptions encoder-constrained options', () => {
    beforeAll(async () => {
        await i18n.changeLanguage('en');
    });

    it('does not render audio bitrates above the vorbis ceiling for a 22050Hz source', () => {
        const ref = React.createRef<IATOptionsRef>();
        const lowRateMedia = {
            id: 'audio-2',
            optFormat: 'ogg',
            audioParams: {codec: 'vorbis', bitrate: '320k', sampleRate: 22050, channels: 2},
            mediaInfo: {
                streams: [{codec_type: 'audio', bit_rate: '320000', sample_rate: 22050, channels: 2}]
            }
        } as unknown as IMediaInfo;

        render(
            <I18nextProvider i18n={i18n}>
                <ATOptions ref={ref} mediaInfo={lowRateMedia} onUpdate={vi.fn()}/>
            </I18nextProvider>
        );

        act(() => ref.current?.open());

        const optionValues = screen.getAllByRole('option').map((option): string | null => option.getAttribute('value'));

        // vorbis@22050Hz 双声道实测 ~176k 封顶，192k/320k 会被后端钳制，界面不渲染
        expect(optionValues).toContain('96k');
        expect(optionValues).toContain('128k');
        expect(optionValues).not.toContain('192k');
        expect(optionValues).not.toContain('320k');
    });
});
