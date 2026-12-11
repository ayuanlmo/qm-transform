import {describe, expect, it} from 'vitest';
import {
    formatBitRate,
    formatDurationValue,
    formatFrameRate,
    formatLanguage,
    formatSampleRate,
    getStreamKind,
    getStreamOrdinals,
    getStreamSummary
} from '../../src/components/Task/MediaDetails/format';

describe('media detail formatting', () => {
    it('numbers stream names by type instead of using the global index', () => {
        const ordinals = getStreamOrdinals([
            {index: 0, codec_type: 'video'},
            {index: 1, codec_type: 'audio'},
            {index: 2, codec_type: 'audio'},
            {index: 3, codec_type: 'subtitle'}
        ] as never);

        expect(ordinals).toEqual([1, 1, 2, 1]);
        expect(getStreamKind({index: 0, codec_type: 'attachment'} as never)).toBe('attachment');
    });

    it('formats bit rates, frame rates, sample rates and durations', () => {
        expect(formatBitRate('128000')).toBe('128 kbps');
        expect(formatBitRate(4_500_000)).toBe('4.5 Mbps');
        expect(formatFrameRate('30000/1001')).toBe('29.97');
        expect(formatFrameRate('25/1')).toBe('25');
        expect(formatSampleRate(48000)).toBe('48,000 Hz');
        expect(formatDurationValue('3661.9')).toBe('01:01:01');
    });

    it('renders language tags as locale-aware names and keeps technical stream summaries', () => {
        expect(formatLanguage('und', 'en')).toBeNull();
        expect(formatLanguage('jpn', 'en')).toBe('Japanese');
        expect(getStreamSummary({
            index: 0,
            codec_type: 'audio',
            codec_name: 'aac',
            sample_rate: 48000,
            channel_layout: 'stereo'
        } as never)).toBe('aac · 48,000 Hz · stereo');
    });
});
