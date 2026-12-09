import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {FfprobeStream} from 'fluent-ffmpeg';
import TransformVideo, {resolveCompressionOutputExt} from '../../bin/TransformVideo';

const mocks = vi.hoisted(() => ({
    logger: {info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn()},
    getMediaInfo: vi.fn()
}));

vi.mock('electron', () => ({app: {isPackaged: false}}));
vi.mock('../../lib/Logger', () => ({default: mocks.logger}));
vi.mock('../../bin/Conf', () => ({getLocalConfigAsMain: vi.fn(() => null)}));
vi.mock('../../bin/TaskManager', () => ({default: {}}));
vi.mock('../../bin/Ffmpeg', () => ({default: {getMediaInfo: mocks.getMediaInfo, isEncoderAvailable: vi.fn()}}));

type AudioConfigurator = (command: unknown, media: IMediaInfo) => void;
type VideoConfigurator = (command: unknown, media: IMediaInfo, appConf: unknown, compressionCrf?: number) => Promise<unknown>;
type CompressionValidator = (outputPath: string, media: IMediaInfo, ctx: unknown) => Promise<string | null>;

const configureAudioEncoding: AudioConfigurator = (TransformVideo as unknown as Record<string, AudioConfigurator>)['configureAudioEncoding'];
// 类方法依赖 this，摘出来调用时显式绑定
const configureCompressionAudioEncoding: AudioConfigurator =
    (TransformVideo as unknown as Record<string, AudioConfigurator>)['configureCompressionAudioEncoding'].bind(TransformVideo);
const configureVideoEncoding: VideoConfigurator =
    (TransformVideo as unknown as Record<string, VideoConfigurator>)['configureVideoEncoding'].bind(TransformVideo);
const validateCompressionOutput: CompressionValidator =
    (TransformVideo as unknown as Record<string, CompressionValidator>)['validateCompressionOutput'].bind(TransformVideo);

const makeMedia = (streams: Partial<FfprobeStream>[], overrides: Partial<IMediaInfo> = {}): IMediaInfo => ({
    id: 'video-1',
    baseName: 'video',
    fullPath: 'C:/media/video.mp4',
    optFormat: 'mp4',
    format: 'mp4',
    quality: 'original',
    mediaInfo: {streams, format: {}},
    videoParams: {codec: 'h264'},
    audioParams: {codec: 'aac', bitrate: '128000', sampleRate: 44100, channels: 2},
    ...overrides
} as unknown as IMediaInfo);

const makeCommand = (): Record<string, ReturnType<typeof vi.fn>> => ({
    noAudio: vi.fn(),
    audioCodec: vi.fn(),
    audioBitrate: vi.fn(),
    audioFrequency: vi.fn(),
    audioChannels: vi.fn(),
    videoCodec: vi.fn(),
    addOutputOptions: vi.fn(),
    videoBitrate: vi.fn(),
    fps: vi.fn()
});

const withAudio = (codecName: string): Partial<FfprobeStream>[] => [
    {codec_type: 'video', codec_name: 'h264'},
    {codec_type: 'audio', codec_name: codecName}
];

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

        configureAudioEncoding(command, makeMedia(withAudio('aac')));

        expect(command.audioCodec).toHaveBeenCalled();
        expect(command.noAudio).not.toHaveBeenCalled();
    });
});

describe('TransformVideo compression output container', () => {
    it('honors the selected target format over the source container', () => {
        expect(resolveCompressionOutputExt(makeMedia([], {
            optFormat: 'webm',
            fullPath: 'C:/media/video.mkv'
        }))).toBe('webm');
    });

    it('keeps the source container when no target format is selected', () => {
        expect(resolveCompressionOutputExt(makeMedia([], {optFormat: ''}))).toBe('mp4');
    });
});

describe('TransformVideo.configureCompressionAudioEncoding', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('drops audio when the task has no audio or the source has no audio track', () => {
        const command = makeCommand();

        configureCompressionAudioEncoding(command, makeMedia(withAudio('aac'), {noAudio: true}));
        expect(command.noAudio).toHaveBeenCalled();

        const command2 = makeCommand();

        configureCompressionAudioEncoding(command2, makeMedia([{codec_type: 'video', codec_name: 'h264'}]));
        expect(command2.noAudio).toHaveBeenCalled();
        expect(command2.audioCodec).not.toHaveBeenCalled();
    });

    it('copies the audio stream when the target container still accepts it', () => {
        const command = makeCommand();

        configureCompressionAudioEncoding(command, makeMedia(withAudio('aac')));
        expect(command.audioCodec).toHaveBeenCalledWith('copy');

        // 同容器时保持流拷贝，即使源编码未登记在容器能力里
        const command2 = makeCommand();

        configureCompressionAudioEncoding(command2, makeMedia(withAudio('dts'), {
            optFormat: 'mkv',
            fullPath: 'C:/media/video.mkv'
        }));
        expect(command2.audioCodec).toHaveBeenCalledWith('copy');
    });

    it('transcodes audio when the target container rejects the source codec', () => {
        const command = makeCommand();

        configureCompressionAudioEncoding(command, makeMedia(withAudio('aac'), {
            optFormat: 'webm'
        }));

        // webm 不收 aac：回落到注册表默认的 libopus，而不是流拷贝
        expect(command.audioCodec).toHaveBeenCalledWith('libopus');
        expect(command.audioCodec).not.toHaveBeenCalledWith('copy');
    });
});

describe('TransformVideo.configureVideoEncoding (compression)', () => {
    const cpuConf = {output: {codecType: 'CPU', codecMethod: 'intel'}} as unknown as IDefaultSettingConfig;

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('honors the target resolution instead of forcing the source size', async () => {
        const command = makeCommand();
        const media = makeMedia([{codec_type: 'video', codec_name: 'h264'}], {
            videoParams: {
                width: 1280,
                height: 720,
                originWidth: 1920,
                originHeight: 1080,
                codec: 'h264',
                pixFmt: 'yuv420p'
            }
        });

        await configureVideoEncoding(command, media, cpuConf, 25);

        expect(command.addOutputOptions).toHaveBeenCalledWith('-vf scale=1280:720:flags=lanczos');
        expect(command.addOutputOptions).toHaveBeenCalledWith(['-crf', '25']);
    });

    it('uses true constant-quality mode for vp9 software compression', async () => {
        const command = makeCommand();
        const media = makeMedia([{codec_type: 'video', codec_name: 'vp9'}], {
            optFormat: 'webm',
            videoParams: {
                width: 1920,
                height: 1080,
                originWidth: 1920,
                originHeight: 1080,
                codec: 'vp9'
            }
        });

        await configureVideoEncoding(command, media, cpuConf, 25);

        expect(command.videoCodec).toHaveBeenCalledWith('libvpx-vp9');
        // libvpx-vp9 的 -crf 只有在 -b:v 0 时才是恒定质量模式
        expect(command.addOutputOptions).toHaveBeenCalledWith(['-b:v', '0']);
    });
});

describe('TransformVideo.validateCompressionOutput', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    const mediaWithTarget = (target: { width: number; height: number }): IMediaInfo =>
        makeMedia([
            {codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080},
            {codec_type: 'audio', codec_name: 'aac'}
        ], {
            mediaInfo: {
                streams: [
                    {codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080},
                    {codec_type: 'audio', codec_name: 'aac'}
                ],
                format: {duration: 10}
            },
            videoParams: {
                width: target.width,
                height: target.height,
                originWidth: 1920,
                originHeight: 1080,
                codec: 'h264'
            }
        } as unknown as Partial<IMediaInfo>);

    it('accepts an output matching the requested target resolution', async () => {
        mocks.getMediaInfo.mockResolvedValue({
            streams: [
                {codec_type: 'video', codec_name: 'h264', width: 1280, height: 720},
                {codec_type: 'audio', codec_name: 'aac'}
            ],
            format: {duration: 10}
        });

        await expect(validateCompressionOutput('C:/out/compressed.mp4', mediaWithTarget({
            width: 1280,
            height: 720
        }), {}))
            .resolves.toBeNull();
    });

    it('rejects an output that matches neither the target nor the source size', async () => {
        mocks.getMediaInfo.mockResolvedValue({
            streams: [{codec_type: 'video', codec_name: 'h264', width: 640, height: 360}],
            format: {duration: 10}
        });

        await expect(validateCompressionOutput('C:/out/compressed.mp4', mediaWithTarget({
            width: 1280,
            height: 720
        }), {}))
            .resolves.toMatch(/resolution/);
    });
});
