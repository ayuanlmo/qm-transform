import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {FfprobeStream} from 'fluent-ffmpeg';
import ExtractAudio, {IExtractPlan, resolveExtractPlan} from '../../bin/ExtractAudio';

const mocks = vi.hoisted(() => ({
    logger: {info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn()},
    command: null as Record<string, ReturnType<typeof vi.fn>> | null
}));

vi.mock('electron', () => ({app: {isPackaged: false}}));
vi.mock('../../lib/Logger', () => ({default: mocks.logger}));
vi.mock('../../bin/Conf', () => ({getLocalConfigAsMain: vi.fn(() => null)}));
vi.mock('../../bin/TaskManager', () => ({
    default: {
        registerTask: vi.fn(),
        attachPid: vi.fn(),
        cleanup: vi.fn(),
        isPaused: vi.fn(() => false),
        progressOf: vi.fn((_id: string, _timemark: string, percent: number): number => percent)
    }
}));
vi.mock('../../bin/Media', () => ({
    default: {
        getOutputMediaFileName: vi.fn((): string => 'out'),
        buildOutputPath: vi.fn((dir: string, base: string, ext: string): string => `${dir}/${base}.${ext}`)
    }
}));
vi.mock('fluent-ffmpeg', () => {
    // bin/Ffmpeg 在模块加载时设置静态二进制路径
    const factory = Object.assign(vi.fn(() => mocks.command), {
        setFfmpegPath: vi.fn(),
        setFfprobePath: vi.fn()
    });

    return {default: factory};
});

const makeCommand = (): Record<string, ReturnType<typeof vi.fn>> => {
    const cmd: Record<string, ReturnType<typeof vi.fn>> = {};
    const methods = [
        'on', 'output', 'outputOptions', 'addOutputOptions', 'inputOption',
        'audioCodec', 'audioBitrate', 'audioFrequency', 'audioChannels', 'run'
    ];

    for (const name of methods) {
        cmd[name] = vi.fn((): Record<string, unknown> => cmd);
    }

    return cmd;
};

const makeMedia = (overrides: Partial<IMediaInfo> = {}): IMediaInfo => ({
    id: 'x',
    baseName: 'x',
    fullPath: 'C:/media/video.mp4',
    format: 'mp4',
    optFormat: 'mp3',
    status: 'ready',
    progress: 0,
    mediaInfo: {
        streams: [
            {codec_type: 'video', codec_name: 'h264'},
            {codec_type: 'audio', codec_name: 'aac', bit_rate: '128000', sample_rate: 44100, channels: 2}
        ] as Partial<FfprobeStream>[],
        format: {duration: 10}
    },
    videoParams: {width: 1920, height: 1080, originWidth: 1920, originHeight: 1080, codec: 'h264'},
    audioParams: {codec: 'mp3', bitrate: '192000', sampleRate: 44100, channels: 2},
    isVideo: true,
    isAudio: false,
    ...overrides
} as unknown as IMediaInfo);

describe('resolveExtractPlan', () => {
    it('copies the stream in lossless mode using the natural container', () => {
        const plan: IExtractPlan = resolveExtractPlan(makeMedia({
            lossless: true,
            optFormat: 'aac',
            audioParams: {codec: 'aac', bitrate: '128000', sampleRate: 44100, channels: 2}
        }));

        expect(plan).toMatchObject({mode: 'copy', outputExt: 'aac'});
    });

    it('auto-copies when the resolved target codec equals the source codec', () => {
        const media = makeMedia({
            mediaInfo: {
                streams: [
                    {codec_type: 'video', codec_name: 'h264'},
                    {codec_type: 'audio', codec_name: 'mp3'}
                ],
                format: {duration: 10}
            },
            optFormat: 'mp3',
            audioParams: {codec: 'mp3', bitrate: '192000', sampleRate: 44100, channels: 2}
        } as unknown as Partial<IMediaInfo>);

        expect(resolveExtractPlan(media)).toMatchObject({mode: 'copy', outputExt: 'mp3'});
    });

    it('transcodes with normalized parameters when the codecs differ', () => {
        const plan: IExtractPlan = resolveExtractPlan(makeMedia());

        expect(plan.mode).toBe('transcode');
        expect(plan.outputExt).toBe('mp3');
        expect(plan.codec).toBe('libmp3lame');
        // ffprobe 裸 bps 在到达 fluent-ffmpeg 前必须换算成 kbps
        expect(plan.bitrate).toBe('192k');
    });

    it('falls back to transcoding when lossless cannot be muxed into the target container', () => {
        const plan: IExtractPlan = resolveExtractPlan(makeMedia({lossless: true}));

        expect(plan.mode).toBe('transcode');
    });
});

describe('ExtractAudio command construction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.command = makeCommand();
    });

    it('always maps the first audio track and drops the video stream', () => {
        ExtractAudio.extractAudioMedia(makeMedia(), {reply: vi.fn()} as never);

        expect(mocks.command?.outputOptions).toHaveBeenCalledWith(['-map', '0:a:0', '-vn']);
        expect(mocks.command?.run).toHaveBeenCalled();
    });

    it('applies copy or transcode parameters per the plan', () => {
        const copyPlan: IExtractPlan = {mode: 'copy', outputExt: 'aac', codec: 'copy', channels: 0};
        const transcodePlan: IExtractPlan = {
            mode: 'transcode',
            outputExt: 'mp3',
            codec: 'libmp3lame',
            bitrate: '192k',
            sampleRate: 44100,
            channels: 2
        };

        ExtractAudio.applyExtractPlan(mocks.command as never, copyPlan);
        expect(mocks.command?.audioCodec).toHaveBeenCalledWith('copy');
        expect(mocks.command?.audioBitrate).not.toHaveBeenCalled();

        vi.clearAllMocks();
        ExtractAudio.applyExtractPlan(mocks.command as never, transcodePlan);
        expect(mocks.command?.audioCodec).toHaveBeenCalledWith('libmp3lame');
        expect(mocks.command?.audioBitrate).toHaveBeenCalledWith('192k');
        expect(mocks.command?.audioFrequency).toHaveBeenCalledWith(44100);
        expect(mocks.command?.audioChannels).toHaveBeenCalledWith(2);
    });
});
