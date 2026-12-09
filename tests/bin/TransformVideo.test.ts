import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {FfprobeStream} from 'fluent-ffmpeg';
import TransformVideo from '../../bin/TransformVideo';

const mocks = vi.hoisted(() => ({
    logger: {info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn()}
}));

vi.mock('electron', () => ({app: {isPackaged: false}}));
vi.mock('../../lib/Logger', () => ({default: mocks.logger}));
vi.mock('../../bin/Conf', () => ({getLocalConfigAsMain: vi.fn(() => null)}));
vi.mock('../../bin/TaskManager', () => ({default: {}}));

type AudioConfigurator = (command: unknown, media: IMediaInfo) => void;

const configureAudioEncoding: AudioConfigurator = (TransformVideo as unknown as Record<string, AudioConfigurator>)['configureAudioEncoding'];

const makeMedia = (streams: Partial<FfprobeStream>[]): IMediaInfo => ({
    id: 'video-1',
    baseName: 'video',
    fullPath: 'C:/media/video.mp4',
    optFormat: 'mp4',
    format: 'mp4',
    quality: 'original',
    mediaInfo: {streams, format: {}},
    videoParams: {codec: 'h264'},
    audioParams: {codec: 'aac', bitrate: '128000', sampleRate: 44100, channels: 2}
} as unknown as IMediaInfo);

const makeCommand = (): Record<string, ReturnType<typeof vi.fn>> => ({
    noAudio: vi.fn(),
    audioCodec: vi.fn(),
    audioBitrate: vi.fn(),
    audioFrequency: vi.fn(),
    audioChannels: vi.fn()
});

describe('TransformVideo.configureAudioEncoding', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('does not apply audio params when the source video has no audio track', () => {
        const command = makeCommand();

        configureAudioEncoding(command, makeMedia([{codec_type: 'video', codec_name: 'h264'}]));

        expect(command.noAudio).toHaveBeenCalled();
        expect(command.audioCodec).not.toHaveBeenCalled();
        expect(command.audioBitrate).not.toHaveBeenCalled();
        expect(command.audioFrequency).not.toHaveBeenCalled();
        expect(command.audioChannels).not.toHaveBeenCalled();
    });

    it('applies audio params when the source has an audio track', () => {
        const command = makeCommand();

        configureAudioEncoding(command, makeMedia([
            {codec_type: 'video', codec_name: 'h264'},
            {codec_type: 'audio', codec_name: 'aac'}
        ]));

        expect(command.audioCodec).toHaveBeenCalled();
        expect(command.noAudio).not.toHaveBeenCalled();
    });
});
