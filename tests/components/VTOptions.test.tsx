// @vitest-environment jsdom
import * as React from 'react';
import {act, fireEvent, render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import VTOptions, {IVTOptionsRef} from '../../src/components/VT/VTOptions';

const mocks = vi.hoisted(() => ({
    onUpdate: vi.fn()
}));

vi.mock('react-i18next', () => ({
    useTranslation: () => ({t: (key: string): string => key})
}));
vi.mock('@fluentui/react-components', () => ({
    Divider: ({children}: { children: React.ReactNode }) => <div>{children}</div>,
    InfoLabel: ({children}: { children: React.ReactNode }) => <div>{children}</div>,
    Label: ({children}: { children: React.ReactNode }) => <label>{children}</label>,
    Select: ({children, value, disabled, onChange}: {
        children: React.ReactNode;
        value: string | number | undefined;
        disabled?: boolean;
        onChange: (event: React.ChangeEvent<HTMLSelectElement>, data: { value: string }) => void;
    }) => {
        return (
            <select
                value={value}
                disabled={disabled}
                onChange={(event): void => onChange(event, {value: event.target.value})}
            >
                {children}
            </select>
        );
    }
}));
vi.mock('../../src/components/FluentTemplates/Dialog', () => ({
    default: ({open, surface}: { open: boolean; surface: React.ReactNode }) => open ? surface : null
}));
vi.mock('../../src/components/Task/TaskFormats', () => ({
    default: ({value, onChange}: {
        value: string;
        onChange: (format: { name: string }) => void;
    }) => {
        return (
            <select aria-label="Format" value={value} onChange={(event): void => onChange({name: event.target.value})}>
                <option value="mp4">MP4</option>
                <option value="webm">WebM</option>
                <option value="wmv">WMV</option>
            </select>
        );
    }
}));
vi.mock('../../src/const/formatType', () => ({
    videoFormatType: [
        {
            name: 'mp4',
            type: 'video/mp4',
            label: 'MP4',
            supportedCodecs: ['h264', 'hevc'],
            supportedAudioCodecs: ['aac', 'mp3']
        },
        {
            name: 'webm',
            type: 'video/webm',
            label: 'WebM',
            supportedCodecs: ['vp9'],
            supportedAudioCodecs: ['opus', 'vorbis']
        },
        {name: 'wmv', type: 'video/x-ms-wmv', label: 'WMV', supportedCodecs: ['h264'], supportedAudioCodecs: ['wma']}
    ],
    videoCodecOptions: [
        {value: 'h264', label: 'H.264 (x264)'},
        {value: 'hevc', label: 'H.265 (x265)'},
        {value: 'vp9', label: 'VP9 (libvpx-vp9)'}
    ],
    audioCodecOptions: [
        {value: 'aac', label: 'AAC'},
        {value: 'mp3', label: 'MP3'},
        {value: 'flac', label: 'FLAC'},
        {value: 'opus', label: 'OPUS'},
        {value: 'vorbis', label: 'Vorbis'},
        {value: 'pcm_s16le', label: 'PCM'},
        {value: 'wma', label: 'WMA'}
    ]
}));

const makeMediaInfo = (optFormat: string): IMediaInfo => ({
    id: 'video',
    baseName: 'video',
    fullPath: '/input/video.mp4',
    format: 'mp4',
    optFormat,
    status: 'ready',
    progress: 0,
    quality: 'original',
    noAudio: false,
    videoParams: {codec: 'h264'},
    audioParams: {codec: 'aac', bitrate: '192k'}
} as IMediaInfo);

const renderOptions = (mediaInfo: IMediaInfo): React.RefObject<IVTOptionsRef | null> => {
    const ref = React.createRef<IVTOptionsRef>();

    render(<VTOptions ref={ref} mediaInfo={mediaInfo} onUpdate={mocks.onUpdate}/>);
    act((): void => ref.current?.open());

    return ref;
};

describe('VTOptions audio codec capabilities', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('filters audio codecs by the selected video container', () => {
        renderOptions(makeMediaInfo('mp4'));

        const optionValues = screen.getAllByRole('option').map((option): string | null => option.getAttribute('value'));

        expect(optionValues).toContain('h264');
        expect(optionValues).toContain('hevc');
        expect(optionValues).toContain('aac');
        expect(optionValues).toContain('mp3');
        expect(optionValues).not.toContain('vp9');
        expect(optionValues).not.toContain('opus');
        expect(optionValues).not.toContain('pcm_s16le');
    });

    it('keeps audio codecs available when the task has no optFormat yet', () => {
        renderOptions({...makeMediaInfo('mp4'), optFormat: undefined as unknown as string});

        const optionValues = screen.getAllByRole('option').map((option): string | null => option.getAttribute('value'));

        expect(optionValues).toContain('aac');
        expect(optionValues).toContain('mp3');
    });

    it('moves an incompatible audio codec when the output container changes', () => {
        renderOptions(makeMediaInfo('mp4'));

        fireEvent.change(screen.getByRole('combobox', {name: 'Format'}), {target: {value: 'webm'}});

        expect(mocks.onUpdate).toHaveBeenCalledWith(expect.objectContaining({
            optFormat: 'webm',
            audioParams: expect.objectContaining({codec: 'opus'})
        }));
    });

    it('uses WMA rather than an unsupported AAC default for WMV', () => {
        renderOptions(makeMediaInfo('wmv'));

        const optionValues = screen.getAllByRole('option').map((option): string | null => option.getAttribute('value'));

        expect(optionValues).toContain('wma');
        expect(optionValues).not.toContain('aac');
    });
});

describe('VTOptions source-constrained options', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    const makeSourceMediaInfo = (): IMediaInfo => ({
        ...makeMediaInfo('mp4'),
        mediaInfo: {
            streams: [
                {codec_type: 'video', r_frame_rate: '30/1', bit_rate: '2500000'},
                {codec_type: 'audio', bit_rate: '128000', sample_rate: 44100, channels: 2}
            ]
        } as unknown as IMediaInfo['mediaInfo'],
        videoParams: {codec: 'h264', fps: 30, bitrate: '2500000'},
        audioParams: {codec: 'aac', bitrate: '128000', sampleRate: 44100}
    } as IMediaInfo);

    it('hides fps and bitrate options above the source values', () => {
        renderOptions(makeSourceMediaInfo());

        const optionValues = screen.getAllByRole('option').map((option): string | null => option.getAttribute('value'));

        expect(optionValues).toContain('original');
        expect(optionValues).toContain('24');
        expect(optionValues).toContain('30');
        expect(optionValues).not.toContain('60');
        expect(optionValues).toContain('2000k');
        expect(optionValues).not.toContain('5000k');
        expect(optionValues).not.toContain('320k');
    });

    it('writes the source value back when original is selected', () => {
        renderOptions(makeSourceMediaInfo());

        fireEvent.change(screen.getAllByRole('combobox')[7], {target: {value: 'original'}});

        expect(mocks.onUpdate).toHaveBeenCalledWith(expect.objectContaining({
            videoParams: expect.objectContaining({fps: 30})
        }));
    });
});
