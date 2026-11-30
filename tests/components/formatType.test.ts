import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {IMediaTypeCatalog} from '../../shared/mediaTypes';

const mocks = vi.hoisted(() => ({
    invoke: vi.fn()
}));

vi.mock('../../src/bin/IPC', () => ({
    invokeIpcMessage: mocks.invoke
}));

const catalog: IMediaTypeCatalog = {
    videoFormats: [{
        name: 'mp4',
        type: 'video/mp4',
        label: 'MP4',
        supportedCodecs: ['h264', 'hevc'],
        supportedAudioCodecs: ['aac', 'mp3']
    }],
    audioFormats: [{name: 'ogg', type: 'audio/ogg', label: 'OGG', supportedCodecs: ['opus', 'vorbis']}],
    videoCodecs: [
        {value: 'h264', label: 'H.264 (x264)'},
        {value: 'hevc', label: 'H.265 (x265)'},
        {value: 'vp9', label: 'VP9 (libvpx-vp9)'}
    ],
    audioCodecs: [
        {value: 'opus', label: 'OPUS'},
        {value: 'vorbis', label: 'Vorbis'}
    ]
};

beforeEach(() => {
    vi.resetModules();
    mocks.invoke.mockReset();
});

describe('renderer media metadata initialization', () => {
    it('does not keep a hardcoded fallback catalog in the renderer', async () => {
        const formats = await import('../../src/const/formatType');

        expect(formats.videoFormatType).toEqual([]);
        expect(formats.audioFormatType).toEqual([]);
        expect(formats.audioCodecOptions).toEqual([]);
        expect(formats.videoCodecOptions).toEqual([]);
    });

    it('loads the serializable catalog from the main process before use', async () => {
        mocks.invoke.mockResolvedValue(catalog);
        const formats = await import('../../src/const/formatType');

        await formats.initializeMediaFormats();

        expect(mocks.invoke).toHaveBeenCalledWith('window:get-media-types');
        expect(formats.videoFormatType).toEqual(catalog.videoFormats);
        expect(formats.audioFormatType).toEqual(catalog.audioFormats);
        expect(formats.audioCodecOptions).toEqual(catalog.audioCodecs);
        expect(formats.videoCodecOptions).toEqual(catalog.videoCodecs);
    });
});
