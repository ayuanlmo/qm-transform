/**
 * 媒体参数选项的集中定义：帧率/码率这类升档无意义或会报错的档位受源文件约束——
 * 大于源值的档位直接隐藏（30fps 的源选不出 60fps）；采样率/声道允许升档，不裁剪。
 * 各组始终提供“原始”档，把探测值原样带回编码参数。
 *
 * 音频码率/采样率还叠加编码器能力约束：目标编码器会钳制/改写的档位直接不渲染
 * （vorbis@22050Hz 双声道 ~176k 封顶，320k 选了也会被后端掰掉），与 bin/MediaTypes.ts
 * 的 normalizeAudioOutputParams 共用同一套规则，前后端不会出现"能选但偷偷变值"。
 */

import {getEffectiveAudioCodec, getEffectiveVideoCodec, normalizeAudioOutputParams} from '../../bin/MediaTypes';
import type {MediaKind} from '../../shared/mediaTypes';

export const ORIGINAL_OPTION_VALUE = 'original';

export interface IMediaOption {
    value: string;
    label: string; // i18n key 或语言无关文案（数字/单位），渲染端统一过 t()
}

export interface ISourceMediaParams {
    fps?: number;
    videoBitrate?: string; // ffprobe 裸 bps 字符串
    audioBitrate?: string;
    sampleRate?: number;
    channels?: number;
}

const originalOption: IMediaOption = {value: ORIGINAL_OPTION_VALUE, label: 'mediaFile.originalOption'};

const FPS_OPTIONS: IMediaOption[] = [
    {value: '24', label: '24 fps'},
    {value: '25', label: '25 fps'},
    {value: '30', label: '30 fps'},
    {value: '60', label: '60 fps'}
];

export const videoBitrateOptions: IMediaOption[] = [
    {value: '500k', label: 'mediaFile.videoBitrate.veryLow'},
    {value: '1000k', label: 'mediaFile.videoBitrate.low'},
    {value: '2000k', label: 'mediaFile.videoBitrate.medium'},
    {value: '5000k', label: 'mediaFile.videoBitrate.high'},
    {value: '8000k', label: 'mediaFile.videoBitrate.veryHigh'}
];

const AUDIO_BITRATE_OPTIONS: IMediaOption[] = [
    {value: '96k', label: '96 kbps'},
    {value: '128k', label: '128 kbps'},
    {value: '192k', label: '192 kbps (Recommended)'},
    {value: '320k', label: '320 kbps'}
];

const SAMPLE_RATE_OPTIONS: IMediaOption[] = [
    {value: '44100', label: '44.1 kHz'},
    {value: '48000', label: '48 kHz'}
];

const CHANNEL_OPTIONS: IMediaOption[] = [
    {value: '2', label: 'mediaFile.channelsStereo'},
    {value: '1', label: 'mediaFile.channelsMono'}
];

/** 影响编码器能力约束的当前参数（UI 编码器名 + 当前采样率/声道）。 */
export interface IAudioEncoderLimits {
    codec?: string;
    sampleRate?: number;
    channels?: number;
}

/**
 * 改输出格式时的完整变更：除容器本身外，把视频/音频编码器一并归一化并写回存储。
 * 不写回的话存储里会留下新容器不接受的旧 codec（如批量从 mp4 切到 webm 后残留 h264/aac），
 * 界面显示、码率/采样率约束和后端解析就各说各话了。
 */
export const getFormatChangePatch = (
    container: string,
    kind: MediaKind,
    task: Pick<IMediaInfo, 'videoParams' | 'audioParams' | 'isH265'>
): Partial<IMediaInfo> => {
    const patch: Partial<IMediaInfo> = {optFormat: container};

    if (kind === 'video') {
        patch.videoParams = {
            ...task.videoParams,
            codec: getEffectiveVideoCodec(container, task.videoParams?.codec, task.isH265)
        };
    }

    patch.audioParams = {
        ...task.audioParams,
        codec: getEffectiveAudioCodec(container, kind, task.audioParams?.codec)
    };

    return patch;
};

/**
 * 界面显示与码率/采样率约束使用的实际编码器。
 * 存储的 codec 不被容器接受时（如批量改格式留下的旧值），后端 resolveAudioEncoding
 * 会回落到容器默认编码器，界面必须显示同一个结果，否则会出现“显示 OPUS、实际转 Vorbis”。
 */
export const resolveEffectiveCodec = (
    container: string | undefined,
    kind: MediaKind,
    storedCodec: string | undefined,
    allowedValues: string[]
): string | undefined => {
    if (storedCodec && allowedValues.includes(storedCodec)) return storedCodec;
    if (!container) return allowedValues[0] ?? storedCodec;

    const effective: string = getEffectiveAudioCodec(container, kind, storedCodec);

    return allowedValues.includes(effective) ? effective : allowedValues[0] ?? storedCodec;
};

/** 视频侧同 resolveEffectiveCodec：显示值与 getEffectiveVideoCodec / 后端选择逻辑同源。 */
export const resolveEffectiveVideoCodec = (
    container: string | undefined,
    storedCodec: string | undefined,
    isH265: boolean | undefined,
    allowedValues: string[]
): string | undefined => {
    if (storedCodec && allowedValues.includes(storedCodec)) return storedCodec;
    if (!container) return allowedValues[0] ?? storedCodec;

    const effective: string = getEffectiveVideoCodec(container, storedCodec, !!isH265);

    return allowedValues.includes(effective) ? effective : allowedValues[0] ?? storedCodec;
};

/** 该档位是否会被目标编码器钳制/改写；会变值的档位不渲染。 */
const survivesEncoder = (value: string, limits?: IAudioEncoderLimits): boolean => {
    if (!limits?.codec) return true;

    return normalizeAudioOutputParams(limits.codec, value, limits.sampleRate, limits.channels).bitrate === value;
};

const survivesEncoderRate = (value: string, codec?: string): boolean => {
    if (!codec) return true;

    const rate: number = Number(value);

    return normalizeAudioOutputParams(codec, undefined, rate, undefined).sampleRate === rate;
};

/** ffprobe 的 "30000/1001" 形式帧率转小数；与 bin/Ffmpeg.ts 的 calculateFrameRate 同算法。 */
export const parseFrameRate = (rate?: string): number => {
    if (!rate) return 0;

    const [numerator, denominator]: number[] = rate.split('/').map(Number);

    return denominator ? numerator / denominator : 0;
};

/** 码率转 kbps：纯数字按 bps（ffprobe 风格），带 k/m 后缀按 k/M bps。 */
const toKbps = (raw?: string | number): number | undefined => {
    if (raw === undefined || raw === null) return undefined;

    const match = String(raw).trim().toLowerCase().match(/^(\d+(?:\.\d+)?)([km]?)$/);

    if (!match) return undefined;

    const value: number = Number(match[1]);

    if (!Number.isFinite(value) || value <= 0) return undefined;

    return match[2] === 'm' ? value * 1000 : match[2] === 'k' ? value : value / 1000;
};

/** 从 ffprobe 流里取原始参数；缺流（测试夹具/异常数据）时全部为 undefined，界面不限制。 */
export const extractSourceMediaParams = (mediaInfo: IMediaInfo): ISourceMediaParams => {
    const streams = mediaInfo?.mediaInfo?.streams ?? [];
    const videoStream = streams.find((stream): boolean => stream.codec_type === 'video');
    const audioStream = streams.find((stream): boolean => stream.codec_type === 'audio');

    return {
        fps: parseFrameRate(videoStream?.r_frame_rate || videoStream?.avg_frame_rate),
        videoBitrate: videoStream?.bit_rate?.toString(),
        audioBitrate: audioStream?.bit_rate?.toString(),
        sampleRate: audioStream?.sample_rate,
        channels: audioStream?.channels
    };
};

const withOriginal = (options: IMediaOption[], sourceKnown: boolean): IMediaOption[] =>
    sourceKnown ? [originalOption, ...options] : options;

export const getAvailableFpsOptions = (sourceFps?: number): IMediaOption[] => {
    const known: boolean = !!sourceFps && sourceFps > 0;

    // 23.976 这类 NTSC 帧率按四舍五入放行最近的整数档
    const cap: number = Math.round(sourceFps ?? 0);

    return withOriginal(
        known ? FPS_OPTIONS.filter((opt): boolean => Number(opt.value) <= cap) : [...FPS_OPTIONS],
        known
    );
};

export const getAvailableVideoBitrateOptions = (sourceBps?: string | number): IMediaOption[] => {
    const sourceKbps: number | undefined = toKbps(sourceBps);

    return withOriginal(
        sourceKbps === undefined
            ? [...videoBitrateOptions]
            : videoBitrateOptions.filter((opt): boolean => (toKbps(opt.value) ?? 0) <= sourceKbps),
        sourceKbps !== undefined
    );
};

export const getAvailableAudioBitrateOptions = (sourceBps?: string | number, limits?: IAudioEncoderLimits): IMediaOption[] => {
    const sourceKbps: number | undefined = toKbps(sourceBps);

    return withOriginal(
        (sourceKbps === undefined
                ? [...AUDIO_BITRATE_OPTIONS]
                : AUDIO_BITRATE_OPTIONS.filter((opt): boolean => (toKbps(opt.value) ?? 0) <= sourceKbps)
        ).filter((opt): boolean => survivesEncoder(opt.value, limits)),
        sourceKbps !== undefined
    );
};

// 重采样（22050→48k）与上混（单声道→立体声）是 ffmpeg 的合法转换，不按源值裁剪；
// 22050、单声道这类非标源值由“原始”档承接回填。编码器不支持的档位仍会隐藏。
export const getAvailableSampleRateOptions = (sourceHz?: number, codec?: string): IMediaOption[] =>
    withOriginal(
        SAMPLE_RATE_OPTIONS.filter((opt): boolean => survivesEncoderRate(opt.value, codec)),
        !!sourceHz && sourceHz > 0
    );

export const getAvailableChannelOptions = (sourceChannels?: number): IMediaOption[] =>
    withOriginal([...CHANNEL_OPTIONS], !!sourceChannels && sourceChannels > 0);

/**
 * 当前参数值映射到选项 value：与原始值相等（或任何选项都不匹配）时落到“原始”，
 * 与分辨率下拉“等于原始就显示原始”的既有逻辑一致。
 */
export const resolveOptionValue = (
    options: IMediaOption[],
    current?: string | number,
    originalValue?: string | number
): string => {
    const hasOriginal: boolean = options.some((opt): boolean => opt.value === ORIGINAL_OPTION_VALUE);
    const text: string = current === undefined || current === null ? '' : String(current);

    if (hasOriginal && originalValue !== undefined && text === String(originalValue))
        return ORIGINAL_OPTION_VALUE;

    const matched: IMediaOption | undefined = options.find((opt): boolean => opt.value === text);

    if (matched) return matched.value;

    return hasOriginal ? ORIGINAL_OPTION_VALUE : options[0]?.value ?? '';
};
