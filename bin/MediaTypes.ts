import type {ICodecOption, IFormatType, IMediaTypeCatalog, MediaKind} from "../shared/mediaTypes";

/** 媒体注册表中的一条格式定义；输入能力和输出能力相互独立。 */
export interface IMediaFormatDefinition {
    /** 视频或音频，用于隔离同名后缀及生成前端菜单。 */
    kind: MediaKind;
    /** 规范后缀，不带点号。 */
    name: string;
    /** 标准 MIME 类型。 */
    type: string;
    /** 前端展示名称。 */
    label: string;
    /** 是否允许作为输入文件后缀。 */
    input: boolean;
    /** 是否允许作为转码输出容器。 */
    output: boolean;
    /** 该容器可声明的目标编码器 UI 名称。 */
    supportedCodecs?: readonly string[];
    /** ffprobe format_name 中可出现的别名；最终匹配顺序由探测结果的 token 顺序决定。 */
    probeNames?: readonly string[];
    /** 输出格式解析别名，可包含 ffmpeg muxer 名。 */
    outputAliases?: readonly string[];
    /** 输出菜单顺序；未声明时排在已声明格式之后。 */
    outputOrder?: number;
    /** 该容器的音频编码策略；输出容器必须声明。 */
    audioEncoding?: IAudioEncodingRule;
    /** 是否支持按分段合并实现暂停/续转。 */
    checkpointResume?: boolean;
    /** 是否支持 concat demuxer 直接拼接。 */
    concat?: boolean;
}

/** 音频编码策略；forceCodec 优先于用户选择，acceptedCodecs 用于拒绝不兼容组合。 */
export interface IAudioEncodingRule {
    /** 固定编码器，用于 WAV/FLAC 等容器与编码强绑定的场景。 */
    forceCodec?: string;
    /** 允许的 UI 编码名及 FFmpeg 编码名。 */
    acceptedCodecs?: readonly string[];
    /** 用户未选择或选择无效时使用的 FFmpeg 编码器。 */
    defaultCodec: string;
    /** 用户未指定码率时使用的默认值。 */
    defaultBitrate?: string;
}

/** 软件编码质量档位对应的通用参数。 */
export interface IQualitySettings {
    /** 目标平均码率。 */
    bitrate?: string;
    /** 恒定质量因子，数值越大压缩率越高。 */
    crf?: number;
    /** 输出像素格式。 */
    pixFmt?: string;
}

// 复用频率较高的音频策略。列表同时接受前端 UI 名称和 FFmpeg 编码器名称，
// 避免界面显示一套名称、转码参数再维护另一套映射。
/** MP4、3GP 等只声明 AAC 编码的容器。 */
const AAC_AUDIO_ENCODING: IAudioEncodingRule = {
    acceptedCodecs: ['aac', 'libfdk_aac'],
    defaultCodec: 'aac',
    defaultBitrate: '192k'
};
/** MP4/MOV/AVI 等同时接受 AAC 与 MP3，但默认保持 AAC。 */
const AAC_MP3_AUDIO_ENCODING: IAudioEncodingRule = {
    acceptedCodecs: ['aac', 'libfdk_aac', 'mp3', 'libmp3lame'],
    defaultCodec: 'aac',
    defaultBitrate: '192k'
};
/** Matroska 可容纳的音频类型最广，但仍只暴露注册表中已有选项。 */
const MATROSKA_AUDIO_ENCODING: IAudioEncodingRule = {
    acceptedCodecs: ['aac', 'libfdk_aac', 'mp3', 'libmp3lame', 'flac', 'opus', 'libopus', 'vorbis', 'libvorbis', 'pcm_s16le'],
    defaultCodec: 'aac',
    defaultBitrate: '192k'
};
/** WebM 规范只允许 Opus/Vorbis，默认 Opus。 */
const WEBM_AUDIO_ENCODING: IAudioEncodingRule = {
    acceptedCodecs: ['opus', 'libopus', 'vorbis', 'libvorbis'],
    defaultCodec: 'libopus',
    defaultBitrate: '160k'
};
/** FLV 音频轨只接受 AAC/MP3。 */
const FLV_AUDIO_ENCODING: IAudioEncodingRule = {
    acceptedCodecs: ['aac', 'mp3'],
    defaultCodec: 'aac',
    defaultBitrate: '128k'
};
/** WMV 使用 ASF 容器，音频默认 Windows Media Audio 2。 */
const WMV_AUDIO_ENCODING: IAudioEncodingRule = {
    acceptedCodecs: ['wma', 'wmav2'],
    defaultCodec: 'wmav2',
    defaultBitrate: '160k'
};
/** MPEG 节目流的传统音频组合是 MPEG Layer II/III，这里沿用现有 MP3 输出策略。 */
const MPEG_AUDIO_ENCODING: IAudioEncodingRule = {
    acceptedCodecs: ['mp3', 'libmp3lame'],
    defaultCodec: 'libmp3lame',
    defaultBitrate: '192k'
};

/**
 * 媒体格式的唯一注册表。输入后缀、输出容器、探测别名和编码能力都从这里派生，
 * 新增格式时只需补一条定义，不需要再同步修改转码模块或前端常量。
 */
export const mediaFormatDefinitions: readonly IMediaFormatDefinition[] = [
    // 视频容器。outputOrder 保留既有菜单顺序，probeNames/outputAliases 只声明真实存在的别名。
    {
        kind: 'video',
        name: 'mp4',
        type: 'video/mp4',
        label: 'MP4',
        input: true,
        output: true,
        supportedCodecs: ['h264', 'hevc'],
        outputOrder: 10,
        audioEncoding: AAC_MP3_AUDIO_ENCODING,
        checkpointResume: true,
        concat: true
    },
    {
        kind: 'video',
        name: 'mkv',
        type: 'video/x-matroska',
        label: 'MKV',
        input: true,
        output: true,
        supportedCodecs: ['h264', 'hevc', 'vp9'],
        probeNames: ['matroska'],
        outputAliases: ['matroska'],
        outputOrder: 20,
        audioEncoding: MATROSKA_AUDIO_ENCODING,
        checkpointResume: true,
        concat: true
    },
    {
        kind: 'video',
        name: 'avi',
        type: 'video/x-msvideo',
        label: 'AVI',
        input: true,
        output: true,
        supportedCodecs: ['h264'],
        outputOrder: 70,
        audioEncoding: AAC_MP3_AUDIO_ENCODING,
        concat: true
    },
    {
        kind: 'video',
        name: 'wmv',
        type: 'video/x-ms-wmv',
        label: 'WMV',
        input: true,
        output: true,
        supportedCodecs: ['h264'],
        probeNames: ['asf'],
        outputAliases: ['asf'],
        outputOrder: 90,
        audioEncoding: WMV_AUDIO_ENCODING,
        concat: true
    },
    {
        kind: 'video',
        name: 'flv',
        type: 'video/x-flv',
        label: 'FLV',
        input: true,
        output: true,
        supportedCodecs: ['h264'],
        outputOrder: 80,
        audioEncoding: FLV_AUDIO_ENCODING,
        concat: true
    },
    {
        kind: 'video',
        name: 'mov',
        type: 'video/quicktime',
        label: 'MOV',
        input: true,
        output: true,
        supportedCodecs: ['h264', 'hevc'],
        outputOrder: 30,
        audioEncoding: AAC_MP3_AUDIO_ENCODING,
        checkpointResume: true,
        concat: true
    },
    {
        kind: 'video',
        name: 'mpg',
        type: 'video/mpeg',
        label: 'MPG',
        input: true,
        output: true,
        supportedCodecs: ['h264'],
        outputAliases: ['mpeg'],
        outputOrder: 100,
        audioEncoding: MPEG_AUDIO_ENCODING
    },
    // 旧式或封装变体通常只作为输入；是否可输出仍以 output 字段为准。
    {kind: 'video', name: 'mpeg', type: 'video/mpeg', label: 'MPEG', input: true, output: false},
    {kind: 'video', name: 'rm', type: 'application/vnd.rn-realmedia', label: 'RM', input: true, output: false},
    {kind: 'video', name: 'rmvb', type: 'application/vnd.rn-realmedia-vbr', label: 'RMVB', input: true, output: false},
    {kind: 'video', name: 'vob', type: 'video/dvd', label: 'VOB', input: true, output: false},
    {
        kind: 'video',
        name: 'webm',
        type: 'video/webm',
        label: 'WebM',
        input: true,
        output: true,
        supportedCodecs: ['vp9'],
        outputOrder: 40,
        audioEncoding: WEBM_AUDIO_ENCODING,
        checkpointResume: true,
        concat: true
    },
    {kind: 'video', name: 'm4v', type: 'video/mp4', label: 'M4V', input: true, output: false, checkpointResume: true},
    {
        kind: 'video',
        name: '3gp',
        type: 'video/3gpp',
        label: '3GP',
        input: true,
        output: true,
        supportedCodecs: ['h264'],
        outputOrder: 110,
        audioEncoding: AAC_AUDIO_ENCODING,
        checkpointResume: true
    },
    {kind: 'video', name: '3g2', type: 'video/3gpp2', label: '3G2', input: true, output: false, checkpointResume: true},
    {
        kind: 'video',
        name: 'ts',
        type: 'video/mp2t',
        label: 'TS',
        input: true,
        output: true,
        supportedCodecs: ['h264', 'hevc'],
        probeNames: ['mpegts'],
        outputAliases: ['mpegts'],
        outputOrder: 50,
        audioEncoding: AAC_MP3_AUDIO_ENCODING,
        checkpointResume: true,
        concat: true
    },
    {kind: 'video', name: 'mts', type: 'video/mp2t', label: 'MTS', input: true, output: false},
    {kind: 'video', name: 'm2ts', type: 'video/mp2t', label: 'M2TS', input: true, output: false},
    {kind: 'video', name: 'ogv', type: 'video/ogg', label: 'OGV', input: true, output: false},
    {kind: 'video', name: 'm4s', type: 'video/mp4', label: 'M4S', input: true, output: false},
    {kind: 'video', name: 'm4p', type: 'video/mp4', label: 'M4P', input: true, output: false},
    {kind: 'video', name: 'ogx', type: 'application/ogg', label: 'OGX', input: true, output: false},
    // HLS 是输出播放列表，不接受单个 .m3u8 作为普通输入文件。
    {
        kind: 'video',
        name: 'm3u8',
        type: 'application/vnd.apple.mpegurl',
        label: 'M3U8',
        input: false,
        output: true,
        supportedCodecs: ['h264', 'hevc'],
        outputOrder: 60,
        audioEncoding: AAC_MP3_AUDIO_ENCODING
    },
    // 音频容器。WAV/FLAC/OPUS 等使用 forceCodec，避免界面声明后端实际会覆盖的编码。
    {
        kind: 'audio',
        name: 'mp3',
        type: 'audio/mpeg',
        label: 'MP3',
        input: true,
        output: true,
        supportedCodecs: ['mp3'],
        outputAliases: ['libmp3lame'],
        outputOrder: 10,
        audioEncoding: {forceCodec: 'libmp3lame', defaultCodec: 'libmp3lame', defaultBitrate: '192k'},
        checkpointResume: true
    },
    {
        kind: 'audio',
        name: 'wav',
        type: 'audio/wav',
        label: 'WAV',
        input: true,
        output: true,
        supportedCodecs: ['pcm_s16le'],
        outputOrder: 40,
        audioEncoding: {forceCodec: 'pcm_s16le', defaultCodec: 'pcm_s16le'},
        checkpointResume: true
    },
    {kind: 'audio', name: 'wma', type: 'audio/x-ms-wma', label: 'WMA', input: true, output: false},
    {
        kind: 'audio',
        name: 'aac',
        type: 'audio/aac',
        label: 'AAC',
        input: true,
        output: true,
        supportedCodecs: ['aac'],
        outputAliases: ['libfdk_aac'],
        outputOrder: 20,
        audioEncoding: AAC_AUDIO_ENCODING,
        checkpointResume: true
    },
    {
        kind: 'audio',
        name: 'flac',
        type: 'audio/flac',
        label: 'FLAC',
        input: true,
        output: true,
        supportedCodecs: ['flac'],
        outputOrder: 50,
        audioEncoding: {forceCodec: 'flac', defaultCodec: 'flac'},
        checkpointResume: true
    },
    {
        kind: 'audio',
        name: 'ogg',
        type: 'audio/ogg',
        label: 'OGG',
        input: true,
        output: true,
        supportedCodecs: ['opus', 'vorbis'],
        outputAliases: ['vorbis', 'libvorbis'],
        outputOrder: 60,
        audioEncoding: {
            acceptedCodecs: ['opus', 'libopus', 'vorbis', 'libvorbis'],
            defaultCodec: 'libvorbis',
            defaultBitrate: '160k'
        },
        checkpointResume: true
    },
    {kind: 'audio', name: 'oga', type: 'audio/ogg', label: 'OGA', input: true, output: false},
    {
        kind: 'audio',
        name: 'opus',
        type: 'audio/ogg',
        label: 'OPUS',
        input: true,
        output: true,
        supportedCodecs: ['opus'],
        outputAliases: ['libopus'],
        outputOrder: 70,
        audioEncoding: {forceCodec: 'libopus', defaultCodec: 'libopus', defaultBitrate: '128k'},
        checkpointResume: true
    },
    {
        kind: 'audio',
        name: 'm4a',
        type: 'audio/mp4',
        label: 'M4A',
        input: true,
        output: true,
        supportedCodecs: ['aac'],
        outputOrder: 30,
        audioEncoding: AAC_AUDIO_ENCODING,
        checkpointResume: true
    },
    {kind: 'audio', name: 'm4b', type: 'audio/mp4', label: 'M4B', input: true, output: false},
    {kind: 'audio', name: 'm4r', type: 'audio/mp4', label: 'M4R', input: true, output: false},
    {kind: 'audio', name: 'ogx', type: 'application/ogg', label: 'OGX', input: true, output: false}
];

/** 按媒体种类筛选注册表定义。 */
const definitionsFor = (kind: MediaKind, capability: 'input' | 'output'): IMediaFormatDefinition[] =>
    mediaFormatDefinitions.filter((definition): boolean => definition.kind === kind && definition[capability]);

/** 对同一种媒体定义中的重复后缀去重，保持注册表声明顺序。 */
const uniqueExtensions = (kind: MediaKind): string[] =>
    [...new Set(definitionsFor(kind, 'input').map((definition): string => definition.name))];

/** 文件选择器和输入后缀初筛使用的视频扩展名。 */
export const videoFormats: string[] = uniqueExtensions('video');
/** 文件选择器和输入后缀初筛使用的音频扩展名。 */
export const audioFormats: string[] = uniqueExtensions('audio');
/** 跨视频/音频去重后的全部输入后缀。 */
export const commonMediaFormats: string[] = [...new Set([...videoFormats, ...audioFormats])];
/** 视频轨中的封面/附加图编码；检测真实视频流时需要排除。 */
export const audioTrackVideoTypes: readonly string[] = ['mjpeg', 'png'];

/**
 * ffprobe 无法给出已知 format_name 时的编码兜底表。
 * 键同时接受稳定的 codec_name 与面向用户的 codec_long_name；这里不放 format_name/format_long_name，
 * 容器识别由 resolveProbeContainer 负责。编码本身不能唯一确定容器，因此只收录常见默认映射，
 * 无法可靠判断的编码返回 undefined，让调用方继续尝试文件后缀。
 */
export const mediaFormatsMap: Readonly<Record<MediaKind, ReadonlyMap<string, string>>> = {
    video: new Map<string, string>([
        // H.264/HEVC 默认按最常见的 MP4 处理。
        ['h264', 'mp4'],
        ['h.264 / avc / mpeg-4 avc / mpeg-4 part 10', 'mp4'],
        ['hevc', 'mp4'],
        ['h.265 / hevc (high efficiency video coding)', 'mp4'],
        ['hevc / h.265', 'mp4'],
        // WebM 与视频编码具有稳定对应关系。
        ['vp8', 'webm'],
        ['on2 vp8', 'webm'],
        ['vp9', 'webm'],
        ['google vp9', 'webm'],
        ['on2 vp9', 'webm'],
        ['theora', 'ogv'],
        // AV1/MPEG 可装在多种容器中，这里沿用注册表里的常见默认输出。
        ['av1', 'mkv'],
        ['alliance for open media av1', 'mkv'],
        ['mpeg1video', 'mpg'],
        ['mpeg-1 video', 'mpg'],
        ['mpeg2video', 'mpg'],
        ['mpeg-2 video', 'mpg'],
        ['mpeg4', 'mp4'],
        ['mpeg-4 part 2', 'mp4'],
        ['ffv1', 'mkv'],
        ['ffmpeg video codec #1', 'mkv'],
        ['vp6', 'flv'],
        ['on2 vp6', 'flv'],
        // 与 Windows Media、QuickTime 容器强绑定的编码。
        ['vc1', 'wmv'],
        ['smpte vc-1', 'wmv'],
        ['wmv1', 'wmv'],
        ['windows media video 7', 'wmv'],
        ['wmv2', 'wmv'],
        ['windows media video 8', 'wmv'],
        ['wmv3', 'wmv'],
        ['windows media video 9', 'wmv'],
        ['windows media video v8', 'wmv'],
        ['prores', 'mov'],
        ['apple prores (icodec pro)', 'mov'],
        ['qtrle', 'mov'],
        ['quicktime animation (rle)', 'mov']
    ]),
    audio: new Map<string, string>([
        // 常见有损/无损音频编码。
        ['aac', 'aac'],
        ['aac (advanced audio coding)', 'aac'],
        ['mp3', 'mp3'],
        ['mp3 (mpeg audio layer 3)', 'mp3'],
        ['flac', 'flac'],
        ['flac (free lossless audio codec)', 'flac'],
        ['flac, free lossless audio codec', 'flac'],
        ['vorbis', 'ogg'],
        ['ogg vorbis', 'ogg'],
        ['opus', 'opus'],
        ['opus (opus interactive audio codec)', 'opus'],
        // Windows Media 与 Apple Lossless 的常见承载容器。
        ['wmav1', 'wma'],
        ['windows media audio', 'wma'],
        ['wmav2', 'wma'],
        ['windows media audio 2', 'wma'],
        ['wmavoice', 'wma'],
        ['windows media audio voice', 'wma'],
        ['wmapro', 'wma'],
        ['windows media audio 9 professional', 'wma'],
        ['windows media audio v9', 'wma'],
        ['alac', 'm4a'],
        ['apple lossless audio codec', 'm4a'],
        // WAV 可封装多种 PCM；按现有 WAV 输入后缀统一兜底。
        ['pcm_u8', 'wav'],
        ['pcm unsigned 8-bit', 'wav'],
        ['pcm_s8', 'wav'],
        ['pcm signed 8-bit', 'wav'],
        ['pcm_alaw', 'wav'],
        ['pcm a-law', 'wav'],
        ['pcm_mulaw', 'wav'],
        ['pcm mu-law', 'wav'],
        ['adpcm_ima_wav', 'wav'],
        ['adpcm ima wav', 'wav'],
        ['adpcm_ms', 'wav'],
        ['adpcm microsoft', 'wav'],
        ['pcm_s16le', 'wav'],
        ['pcm signed 16-bit little-endian', 'wav'],
        ['pcm_s16be', 'wav'],
        ['pcm signed 16-bit big-endian', 'wav'],
        ['pcm_s24le', 'wav'],
        ['pcm signed 24-bit little-endian', 'wav'],
        ['pcm_s24be', 'wav'],
        ['pcm signed 24-bit big-endian', 'wav'],
        ['pcm_s32le', 'wav'],
        ['pcm signed 32-bit little-endian', 'wav'],
        ['pcm_s32be', 'wav'],
        ['pcm signed 32-bit big-endian', 'wav'],
        ['pcm_f32le', 'wav'],
        ['pcm floating point 32-bit little-endian', 'wav'],
        ['pcm_f32be', 'wav'],
        ['pcm floating point 32-bit big-endian', 'wav'],
        ['pcm_f64le', 'wav'],
        ['pcm floating point 64-bit little-endian', 'wav'],
        ['pcm_f64be', 'wav'],
        ['pcm floating point 64-bit big-endian', 'wav']
    ])
};

/**
 * 按 codec_name、codec_long_name 的顺序解析兜底格式。
 * codec_name 更稳定，优先于可能随 FFmpeg 版本变化的描述文本。
 */
export const resolveCodecFormat = (
    kind: MediaKind,
    codecName?: string,
    codecLongName?: string
): string | undefined => {
    const candidates: readonly (string | undefined)[] = [codecName, codecLongName];
    const supportedFormats: string[] = kind === 'video' ? videoFormats : audioFormats;

    for (const candidate of candidates) {
        const normalized: string | undefined = candidate?.trim().toLowerCase();
        const mapped: string | undefined = normalized ? mediaFormatsMap[kind].get(normalized) : undefined;

        if (mapped && supportedFormats.includes(mapped))
            return mapped;
    }

    return undefined;
};

/** 由注册表自动构建 ffprobe format_name 别名表，避免各模块重复维护。 */
const probeFormatAliases: Record<string, string> = {};
const probeFormatAliasesByKind: Record<MediaKind, Record<string, string>> = {
    video: {},
    audio: {}
};

for (const definition of mediaFormatDefinitions) {
    probeFormatAliases[definition.name] = definition.name;
    probeFormatAliasesByKind[definition.kind][definition.name] = definition.name;

    for (const alias of definition.probeNames ?? []) {
        probeFormatAliases[alias] = definition.name;
        probeFormatAliasesByKind[definition.kind][alias] = definition.name;
    }
}

/**
 * 按 ffprobe format_name 中的逗号顺序解析容器。
 * 例如 MOV 文件常返回 mov,mp4,m4a,...，必须保留探测结果顺序而不是重新排序。
 * 传入 kind 时可避免把 Ogg 视频容器的 ogg token 误判为音频 OGG。
 */
export const resolveProbeContainer = (formatName: string, kind?: MediaKind): string | undefined => {
    const aliases: Record<string, string> = kind ? probeFormatAliasesByKind[kind] : probeFormatAliases;
    const supportedFormats: string[] = kind
        ? kind === 'video' ? videoFormats : audioFormats
        : commonMediaFormats;

    for (const token of formatName.toLowerCase().split(',')) {
        const mapped: string | undefined = aliases[token.trim()];

        if (mapped && supportedFormats.includes(mapped))
            return mapped;
    }

    return undefined;
};

/** 输出定义按菜单顺序排列；没有 outputOrder 的新格式会追加到末尾。 */
const outputDefinitions = (kind: MediaKind): IMediaFormatDefinition[] => definitionsFor(kind, 'output')
    .slice()
    .sort((a, b): number => (a.outputOrder ?? Number.MAX_SAFE_INTEGER) - (b.outputOrder ?? Number.MAX_SAFE_INTEGER));

/** 输出解析同时接受后缀、MIME 和 ffmpeg muxer 别名。 */
const outputAliases = (definition: IMediaFormatDefinition): string[] => {
    const configuredAliases: readonly string[] = definition.outputAliases ?? [];

    return [definition.name, definition.type, ...configuredAliases];
};

/**
 * 将用户配置中的输出格式归一化为注册表容器名。
 * 先精确匹配，再按别名长度降序做兼容子串匹配，避免较短别名抢先命中更长别名。
 */
export const getOutputContainer = (value: string, kind: MediaKind): string | undefined => {
    const normalized: string = value.trim().toLowerCase().replace(/^\./, '');
    const definitions: IMediaFormatDefinition[] = outputDefinitions(kind);
    const exact: IMediaFormatDefinition | undefined = definitions.find((definition): boolean =>
        outputAliases(definition).some((alias): boolean => alias.toLowerCase() === normalized)
    );

    if (exact) return exact.name;

    const aliases: { alias: string; name: string }[] = definitions.flatMap((definition): {
            alias: string;
            name: string
        }[] =>
            outputAliases(definition).map((alias): { alias: string; name: string } => ({
                alias: alias.toLowerCase(),
                name: definition.name
            }))
    );

    aliases.sort((a, b): number => b.alias.length - a.alias.length);

    return aliases.find(({alias}: { alias: string; name: string }): boolean => normalized.includes(alias))?.name;
};

/** 拼接仅允许注册表标记 concat 的容器，未知或不安全格式回退 MP4。 */
export const getConcatOutputContainer = (value: string): string => {
    const container: string | undefined = getOutputContainer(value, 'video');
    const supported: IMediaFormatDefinition | undefined = mediaFormatDefinitions.find(
        (definition): boolean => definition.kind === 'video' && definition.name === container && definition.concat === true
    );

    return supported?.name ?? 'mp4';
};

/** 渲染进程可展示的全部视频编码选项；具体容器会再次按能力过滤。 */
export const VIDEO_CODEC_OPTIONS: readonly ICodecOption[] = [
    {value: 'h264', label: 'H.264 (x264)'},
    {value: 'hevc', label: 'H.265 (x265)'},
    {value: 'vp9', label: 'VP9 (libvpx-vp9)'}
];

/** 未知容器沿用全部已登记视频编码；已知容器必须从注册表读取能力。 */
const DEFAULT_VIDEO_CODECS: readonly string[] = VIDEO_CODEC_OPTIONS.map((option): string => option.value);

/** 返回视频容器支持的目标编码 UI 名称，供后端校验与前端菜单共用。 */
export const getSupportedVideoCodecs = (container: string): string[] => {
    const normalized: string = getOutputContainer(container, 'video') ?? container.toLowerCase().replace(/^\./, '');
    const definition: IMediaFormatDefinition | undefined = mediaFormatDefinitions.find(
        (item): boolean => item.kind === 'video' && item.name === normalized
    );

    const supportedCodecs: readonly string[] = definition?.supportedCodecs ?? DEFAULT_VIDEO_CODECS;

    return [...supportedCodecs];
};

/**
 * 从音频编码策略派生前端可选的编码名称。
 * 只返回 AUDIO_CODEC_OPTIONS 中存在的选项，保证界面、IPC DTO 与后端接受列表一致。
 */
export const getSupportedAudioCodecs = (container: string, kind: MediaKind = 'video'): string[] => {
    const normalized: string = getOutputContainer(container, kind) ?? container.toLowerCase().replace(/^\./, '');
    const definition: IMediaFormatDefinition | undefined = mediaFormatDefinitions.find(
        (item): boolean => item.kind === kind && item.name === normalized
    );
    const rule: IAudioEncodingRule | undefined = definition?.audioEncoding;

    if (!rule) return [];

    return AUDIO_CODEC_OPTIONS
        .filter((option): boolean => rule.forceCodec
            ? option.value === rule.forceCodec || AUDIO_CODEC_ALIAS[option.value] === rule.forceCodec
            : (rule.acceptedCodecs ?? []).some((codec): boolean =>
                codec === option.value || codec === AUDIO_CODEC_ALIAS[option.value]
            ))
        .map((option): string => option.value);
};

/** 支持分段合并续转的容器集合，由 checkpointResume 字段自动派生。 */
export const CHECKPOINT_CONTAINERS: ReadonlySet<string> = new Set(
    mediaFormatDefinitions.filter((definition): boolean => definition.checkpointResume === true)
        .map((definition): string => definition.name)
);

/** 目标容器是否接受该音频编码（UI 名或 FFmpeg 编码器名均可）；用于决定压缩跨容器时流拷贝还是转码。 */
export const containerAcceptsAudioCodec = (container: string, codec: string, kind: MediaKind = 'video'): boolean => {
    const normalized: string = getOutputContainer(container, kind) ?? container.toLowerCase().replace(/^\./, '');
    const definition: IMediaFormatDefinition | undefined = mediaFormatDefinitions.find(
        (item): boolean => item.kind === kind && item.name === normalized
    );
    const rule: IAudioEncodingRule | undefined = definition?.audioEncoding;

    if (!rule) return false;

    const alias: string | undefined = AUDIO_CODEC_ALIAS[codec];

    if (rule.forceCodec) return codec === rule.forceCodec || alias === rule.forceCodec;

    return (rule.acceptedCodecs ?? []).some(
        (accepted): boolean => accepted === codec || accepted === alias
    );
};

/** 前端编码名称到 FFmpeg 编码器名称的映射；未列出的名称按原名透传。 */
export const AUDIO_CODEC_ALIAS: Readonly<Record<string, string>> = {
    mp3: 'libmp3lame',
    opus: 'libopus',
    vorbis: 'libvorbis',
    wma: 'wmav2'
};

/** 渲染进程可展示的全部音频编码选项；具体容器会再次按能力过滤。 */
export const AUDIO_CODEC_OPTIONS: readonly ICodecOption[] = [
    {value: 'aac', label: 'AAC'},
    {value: 'mp3', label: 'MP3'},
    {value: 'flac', label: 'FLAC'},
    {value: 'opus', label: 'OPUS'},
    {value: 'vorbis', label: 'Vorbis'},
    {value: 'pcm_s16le', label: 'PCM'},
    {value: 'wma', label: 'WMA'}
];

/** 未登记容器的兼容默认值；新输出容器应直接在定义中声明 audioEncoding。 */
const DEFAULT_AUDIO_ENCODING: IAudioEncodingRule = {
    defaultCodec: 'aac',
    defaultBitrate: '192k'
};

/** 从输出容器定义生成编码策略索引，避免注册表之外再维护一份容器规则。 */
const audioEncodingRules = (kind: MediaKind): Readonly<Record<string, IAudioEncodingRule>> =>
    Object.fromEntries(outputDefinitions(kind)
        .filter((definition): definition is IMediaFormatDefinition & { audioEncoding: IAudioEncodingRule } =>
            definition.audioEncoding !== undefined
        )
        .map((definition): [string, IAudioEncodingRule] => [definition.name, definition.audioEncoding]));

/** 纯音频输出容器的编码策略索引。 */
export const audioOnlyEncodingRules: Readonly<Record<string, IAudioEncodingRule>> = audioEncodingRules('audio');
/** 视频容器内音频轨的编码策略索引。 */
export const videoAudioEncodingRules: Readonly<Record<string, IAudioEncodingRule>> = audioEncodingRules('video');

/**
 * ffprobe 的 bit_rate 是不带单位的 bps（如 "128000"），而 fluent-ffmpeg 会给纯数字补 'k'，
 * 透传会变成 -b:a 128000k。这里把 ≥1000 的纯数字视为 bps 换算成 kbps，其余原样保留。
 */
const normalizeAudioBitrateUnit = (bitrate: string): string => {
    if (!/^\d+$/.test(bitrate)) return bitrate;

    const bps: number = Number(bitrate);

    return bps >= 1000 ? `${Math.round(bps / 1000)}k` : bitrate;
};

// lib opus 仅支持这些采样率；界面/源文件给 44.1kHz 时不开编码器
const OPUS_SAMPLE_RATES: readonly number[] = [8000, 12000, 16000, 24000, 48000] as const;
// lib mp3lame 只接受离散采样率
const MP3_SAMPLE_RATES: readonly number[] = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000] as const;

// 向上取最近的可选档（不丢带宽），没有更大的档就取最大档。
const snapSampleRateUp = (rates: readonly number[], rate: number): number =>
    rates.find((candidate: number): boolean => candidate >= rate) ?? rates[rates.length - 1];

// lib vorbis 管理码率模式的天花板随采样率分档且不按比例缩放
// 这里取各档实测安全值，按声道数线性放大。
const VORBIS_MAX_KBPS_PER_CHANNEL: readonly (readonly [number, number])[] = [
    [12000, 32],
    [22050, 64],
    [32000, 88],
    [44100, 160],
    [Infinity, 250]
] as const;

const vorbisMaxKbps = (rate: number, channels: number): number => {
    const perChannel: number = VORBIS_MAX_KBPS_PER_CHANNEL.find(([ceiling]): boolean => rate < ceiling)?.[1] ?? 250;

    // lib vorbis 总码率天花板 500k（实测 44.1k 双声道 500k 可过、600k 失败）
    return Math.min(500, perChannel * channels);
};

const parseKbps = (bitrate?: string): number | undefined => {
    const match: RegExpMatchArray | null = bitrate?.trim().toLowerCase().match(/^(\d+(?:\.\d+)?)([km]?)$/) ?? null;

    if (!match) return undefined;

    const value: number = Number(match[1]);

    return match[2] === 'm' ? value * 1000 : value;
};

/**
 * 归一化采样率和码率到目标编码器可接受的范围。
 * 编码器对参数有硬约束（lib opus 只认 8/12/16/24/48kHz、lib vorbis 码率天花板随采样率分档等），
 * 界面选的或源文件带的越界参数会让 FFmpeg 直接打不开编码器。
 */
export const normalizeAudioOutputParams = (
    codec: string | undefined,
    bitrate: string | undefined,
    sampleRate: number | undefined,
    channels: number | undefined
): { bitrate?: string; sampleRate?: number } => {
    const name: string = codec ? (AUDIO_CODEC_ALIAS[codec.toLowerCase()] ?? codec).toLowerCase() : '';
    const channelCount: number = channels && channels > 0 ? channels : 2;

    let normalizedRate: number | undefined = sampleRate;
    let normalizedBitrate: string | undefined = bitrate;

    if (sampleRate && sampleRate > 0) {
        if (name === 'libopus')
            normalizedRate = snapSampleRateUp(OPUS_SAMPLE_RATES, sampleRate);
        else if (name === 'libmp3lame')
            normalizedRate = snapSampleRateUp(MP3_SAMPLE_RATES, sampleRate);
        else if (name === 'libvorbis' && sampleRate > 50000)
            normalizedRate = 48000;
        else if (name === 'wmav2' && sampleRate > 48000)
            normalizedRate = 48000;
    }

    const kbps: number | undefined = parseKbps(bitrate);

    if (kbps !== undefined && kbps > 0) {
        const cap: number | undefined = name === 'libopus'
            ? 510
            : name === 'libvorbis'
                ? vorbisMaxKbps(sampleRate ?? 48000, channelCount)
                : undefined;

        if (cap !== undefined && kbps > cap)
            normalizedBitrate = `${cap}k`;
    }

    return {bitrate: normalizedBitrate, sampleRate: normalizedRate};
};

/**
 * 归一化最终写入 FFmpeg 的音频编码器和码率。
 * 固定编码器优先；否则只接受容器白名单中的 UI 名称或 FFmpeg 名称。
 */
export const resolveAudioEncoding = (
    containerValue: string,
    selectedCodec?: string,
    bitrate?: string,
    kind: MediaKind = 'audio'
): { codec: string; bitrate?: string } => {
    const container: string = getOutputContainer(containerValue, kind)
        ?? containerValue.toLowerCase().replace(/^\./, '');
    const rules: Readonly<Record<string, IAudioEncodingRule>> = kind === 'video'
        ? videoAudioEncodingRules
        : audioOnlyEncodingRules;
    const rule: IAudioEncodingRule = rules[container] ?? DEFAULT_AUDIO_ENCODING;
    const normalizedCodec: string | undefined = selectedCodec?.toLowerCase();
    let codec: string = rule.forceCodec ?? rule.defaultCodec;

    if (!rule.forceCodec && normalizedCodec) {
        const accepted: boolean = !rule.acceptedCodecs || rule.acceptedCodecs.includes(normalizedCodec);

        codec = accepted ? AUDIO_CODEC_ALIAS[normalizedCodec] ?? normalizedCodec : rule.defaultCodec;
    }

    return {codec, bitrate: bitrate ? normalizeAudioBitrateUnit(bitrate) : rule.defaultBitrate};
};

/**
 * 后端实际会采用的 UI 编码器名。容器的 forceCodec/defaultCodec 优先于用户选择的无效值，
 * 界面显示与码率/采样率约束必须用这个结果，否则会出现“界面显示 OPUS、后端实际用 Vorbis”。
 */
export const getEffectiveAudioCodec = (
    containerValue: string,
    kind: MediaKind,
    selectedCodec?: string
): string => {
    const encoder: string = resolveAudioEncoding(containerValue, selectedCodec, undefined, kind).codec;
    const uiName: string | undefined = Object.keys(AUDIO_CODEC_ALIAS).find(
        (name): boolean => AUDIO_CODEC_ALIAS[name] === encoder
    );

    return uiName ?? encoder;
};

/**
 * 后端实际会采用的视频编码器（UI 名）。与 TransformVideo 的选择逻辑同源：
 * 存储值受支持就用存储值；为空时按源是否 H265 选 hevc/h264；容器不支持则回退到容器的第一个编码器。
 */
export const getEffectiveVideoCodec = (
    containerValue: string,
    selectedCodec?: string,
    isH265: boolean = false
): string => {
    const supported: string[] = getSupportedVideoCodecs(containerValue);
    const preferred: string = (selectedCodec || (isH265 ? 'hevc' : 'h264')).toLowerCase();

    return supported.includes(preferred) ? preferred : supported[0] ?? 'h264';
};

/** CPU 软件编码质量档位；original 不追加质量参数，保留源设置。 */
export const qualitySettings: Readonly<Record<MediaQuality, IQualitySettings>> = {
    very_low: {bitrate: '500k', crf: 30, pixFmt: 'yuv420p'},
    low: {bitrate: '1000k', crf: 28, pixFmt: 'yuv420p'},
    medium: {bitrate: '2000k', crf: 23, pixFmt: 'yuv420p'},
    high: {bitrate: '5000k', crf: 19, pixFmt: 'yuv420p'},
    very_high: {bitrate: '8000k', crf: 16, pixFmt: 'yuv444p'},
    original: {}
};

/** NVENC/QSV/AMF 使用的 CRF/QP 数值；original 沿用既有 18 的默认质量。 */
export const qualityToCrfMap: Readonly<Record<MediaQuality, string>> = {
    very_high: '16',
    high: '19',
    medium: '23',
    low: '28',
    very_low: '30',
    original: '18'
};

/** Apple VideoToolbox 的 q:v；数值越大质量越低，original 使用 15。 */
export const qualityToQValueMap: Readonly<Record<MediaQuality, string>> = {
    very_high: '10',
    high: '20',
    medium: '30',
    low: '50',
    very_low: '60',
    original: '15'
};

/** AMD AMF 的 speed/balanced/quality 枚举，不能直接传 CRF 数值。 */
export const qualityToAmfMap: Readonly<Record<MediaQuality, string>> = {
    very_low: 'speed',
    low: 'speed',
    medium: 'balanced',
    high: 'quality',
    very_high: 'quality',
    original: 'balanced'
};

/** 将内部定义投影为前端 DTO；数组复制，避免渲染进程意外修改注册表数据。 */
const toRendererFormat = (definition: IMediaFormatDefinition): IFormatType => ({
    name: definition.name,
    type: definition.type,
    label: definition.label,
    supportedCodecs: definition.supportedCodecs ? [...definition.supportedCodecs] : undefined,
    supportedAudioCodecs: definition.audioEncoding ? getSupportedAudioCodecs(definition.name, definition.kind) : undefined
});

/** 只投影可序列化数据；Map、Set 和编码策略函数不会跨 IPC 边界。 */
export const getMediaTypeCatalog = (): IMediaTypeCatalog => ({
    videoFormats: outputDefinitions('video').map(toRendererFormat),
    audioFormats: outputDefinitions('audio').map(toRendererFormat),
    videoCodecs: VIDEO_CODEC_OPTIONS.map((option): ICodecOption => ({...option})),
    audioCodecs: AUDIO_CODEC_OPTIONS.map((option): ICodecOption => ({...option}))
});
