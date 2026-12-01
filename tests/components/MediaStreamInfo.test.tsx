// @vitest-environment jsdom
import * as React from 'react';
import {fireEvent, render, screen, within} from '@testing-library/react';
import {I18nextProvider} from 'react-i18next';
import {beforeAll, describe, expect, it} from 'vitest';
import i18n from '../../src/i18n';
import MediaStreamInfo from '../../src/components/Task/MediaDetails/MediaStreamInfo';

const mediaInfo = {
    streams: [
        {
            index: 0,
            codec_type: 'video',
            codec_name: 'h264',
            width: 1920,
            height: 1080,
            pix_fmt: 'yuv420p',
            r_frame_rate: '30000/1001'
        },
        {
            index: 1,
            codec_type: 'audio',
            codec_name: 'aac',
            sample_fmt: 'fltp',
            sample_rate: 48000,
            channels: 2,
            channel_layout: 'stereo',
            tags: {language: 'kor'}
        }
    ],
    format: {},
    chapters: []
} as never;

describe('MediaStreamInfo', () => {
    beforeAll(async () => {
        await i18n.changeLanguage('en');
    });

    it('uses readable stream names and only renders fields for the stream type', () => {
        render(
            <I18nextProvider i18n={i18n}>
                <MediaStreamInfo mediaInfo={mediaInfo}/>
            </I18nextProvider>
        );

        expect(screen.getByText('Video 1')).toBeInTheDocument();
        expect(screen.getByText('Audio 1 · Korean')).toBeInTheDocument();
        expect(screen.getByText('Stream #0 · h264 · 1920x1080')).toBeInTheDocument();
        expect(screen.getByText('Stream #1 · aac · 48,000 Hz · stereo')).toBeInTheDocument();

        fireEvent.click(screen.getByText('Video 1'));
        const videoStream = screen.getByTestId('media-stream-0');

        expect(within(videoStream).getByText('Pixel format')).toBeInTheDocument();
        expect(within(videoStream).queryByText('Sample format')).not.toBeInTheDocument();

        fireEvent.click(screen.getByText('Audio 1 · Korean'));
        const audioStream = screen.getByTestId('media-stream-1');

        expect(within(audioStream).getByText('Sample format')).toBeInTheDocument();
        expect(within(audioStream).getByText('48,000 Hz')).toBeInTheDocument();
        expect(within(audioStream).getByText('stereo')).toBeInTheDocument();
        expect(within(audioStream).queryByText('Pixel format')).not.toBeInTheDocument();
        expect(within(audioStream).queryByText('Resolution')).not.toBeInTheDocument();
    });
});
