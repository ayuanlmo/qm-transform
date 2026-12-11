import {describe, expect, it} from 'vitest';
import {
    AUDIO_CODEC_ALIAS,
    audioTrackVideoTypes,
    CHECKPOINT_CONTAINERS,
    commonMediaFormats,
    containerAcceptsAudioCodec,
    getConcatOutputContainer,
    getEffectiveAudioCodec,
    getMediaTypeCatalog,
    getOutputContainer,
    getSupportedAudioCodecs,
    getSupportedVideoCodecs,
    mediaFormatDefinitions,
    mediaFormatsMap,
    normalizeAudioOutputParams,
    qualitySettings,
    qualityToAmfMap,
    qualityToCrfMap,
    qualityToQValueMap,
    resolveAudioEncoding,
    resolveCodecFormat,
    resolveProbeContainer
} from '../../bin/MediaTypes';

describe('media format registry', () => {
    it('keeps input extensions unique while allowing one suffix in multiple media kinds', () => {
        expect(commonMediaFormats).toContain('m4a');
        expect(commonMediaFormats.filter((format): boolean => format === 'ogx')).toHaveLength(1);
        expect(new Set(commonMediaFormats).size).toBe(commonMediaFormats.length);
    });

    it('maps every probe alias and codec fallback to a known input extension', () => {
        expect(resolveProbeContainer('MOV,MP4,M4A,3GP,3G2,MJ2')).toBe('mov');
        expect(resolveProbeContainer('matroska,webm')).toBe('mkv');
        expect(resolveProbeContainer('mpegts')).toBe('ts');
        expect(resolveProbeContainer('ogg', 'video')).toBeUndefined();
        expect(resolveProbeContainer('ogg', 'audio')).toBe('ogg');
        expect(resolveProbeContainer('mov,mp4,m4a,3gp,3g2,mj2', 'audio')).toBe('m4a');
        expect(resolveProbeContainer('unsupported,webm')).toBe('webm');
        expect(resolveProbeContainer('unsupported')).toBeUndefined();

        for (const map of Object.values(mediaFormatsMap)) {
            for (const format of map.values())
                expect(commonMediaFormats).toContain(format);
        }
    });

    it('covers current FFprobe codec names without storing container labels in the codec fallback map', () => {
        const videoCases: [string, string][] = [
            ['h264', 'mp4'],
            ['h.264 / avc / mpeg-4 avc / mpeg-4 part 10', 'mp4'],
            ['hevc', 'mp4'],
            ['h.265 / hevc (high efficiency video coding)', 'mp4'],
            ['vp8', 'webm'],
            ['on2 vp8', 'webm'],
            ['vp9', 'webm'],
            ['google vp9', 'webm'],
            ['av1', 'mkv'],
            ['alliance for open media av1', 'mkv'],
            ['mpeg1video', 'mpg'],
            ['mpeg-1 video', 'mpg'],
            ['mpeg2video', 'mpg'],
            ['mpeg-2 video', 'mpg'],
            ['mpeg4', 'mp4'],
            ['mpeg-4 part 2', 'mp4'],
            ['vc1', 'wmv'],
            ['smpte vc-1', 'wmv'],
            ['wmv1', 'wmv'],
            ['wmv2', 'wmv'],
            ['wmv3', 'wmv'],
            ['windows media video 7', 'wmv'],
            ['windows media video 8', 'wmv'],
            ['windows media video 9', 'wmv'],
            ['vp6', 'flv'],
            ['on2 vp6', 'flv'],
            ['ffv1', 'mkv'],
            ['ffmpeg video codec #1', 'mkv'],
            ['theora', 'ogv'],
            ['prores', 'mov'],
            ['apple prores (icodec pro)', 'mov'],
            ['qtrle', 'mov'],
            ['quicktime animation (rle)', 'mov']
        ];
        const audioCases: [string, string][] = [
            ['aac', 'aac'],
            ['aac (advanced audio coding)', 'aac'],
            ['mp3', 'mp3'],
            ['mp3 (mpeg audio layer 3)', 'mp3'],
            ['flac', 'flac'],
            ['flac (free lossless audio codec)', 'flac'],
            ['vorbis', 'ogg'],
            ['opus', 'opus'],
            ['opus (opus interactive audio codec)', 'opus'],
            ['wmav1', 'wma'],
            ['wmav2', 'wma'],
            ['windows media audio 2', 'wma'],
            ['wmavoice', 'wma'],
            ['windows media audio voice', 'wma'],
            ['wmapro', 'wma'],
            ['windows media audio 9 professional', 'wma'],
            ['alac', 'm4a'],
            ['apple lossless audio codec', 'm4a'],
            ['pcm_s16le', 'wav'],
            ['pcm signed 16-bit little-endian', 'wav'],
            ['pcm signed 24-bit little-endian', 'wav'],
            ['pcm signed 32-bit little-endian', 'wav'],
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
            ['pcm floating point 32-bit little-endian', 'wav'],
            ['pcm_f32be', 'wav'],
            ['pcm floating point 32-bit big-endian', 'wav'],
            ['pcm_f64le', 'wav'],
            ['pcm floating point 64-bit little-endian', 'wav'],
            ['pcm_f64be', 'wav'],
            ['pcm floating point 64-bit big-endian', 'wav']
        ];

        for (const [key, expected] of videoCases)
            expect(resolveCodecFormat('video', key), key).toBe(expected);
        for (const [key, expected] of audioCases)
            expect(resolveCodecFormat('audio', key), key).toBe(expected);

        expect(mediaFormatsMap.video.has('mpeg program stream')).toBe(false);
        expect(mediaFormatsMap.video.has('quicktime / mov')).toBe(false);
        expect(mediaFormatsMap.video.has('dvd compatible mpeg')).toBe(false);
    });

    it('keeps registry capabilities internally consistent', () => {
        const identities = mediaFormatDefinitions.map((definition): string => `${definition.kind}:${definition.name}`);
        const catalog = getMediaTypeCatalog();

        expect(new Set(identities).size).toBe(identities.length);
        for (const definition of mediaFormatDefinitions) {
            if (!definition.output) continue;

            expect(definition.outputOrder, definition.name).toBeTypeOf('number');
            expect(definition.audioEncoding, definition.name).toBeDefined();
            expect(definition.audioEncoding?.defaultCodec, definition.name).not.toBe('');
        }
        for (const [formats, codecs] of [
            [catalog.videoFormats, catalog.videoCodecs],
            [catalog.audioFormats, catalog.audioCodecs]
        ] as const) {
            for (const format of formats) {
                for (const codec of format.supportedCodecs ?? [])
                    expect(codecs.some((option): boolean => option.value === codec), `${format.name}:${codec}`).toBe(true);
            }
        }
    });

    it('resolves output names and aliases without treating input-only containers as outputs', () => {
        expect(getOutputContainer('MP4', 'video')).toBe('mp4');
        expect(getOutputContainer('matroska', 'video')).toBe('mkv');
        expect(getOutputContainer('mpeg', 'video')).toBe('mpg');
        expect(getOutputContainer('libmp3lame', 'audio')).toBe('mp3');
        expect(getOutputContainer('vorbis', 'audio')).toBe('ogg');
        expect(getOutputContainer('m4v', 'video')).toBeUndefined();
        expect(getConcatOutputContainer('mpg')).toBe('mp4');
        expect(getConcatOutputContainer('webm')).toBe('webm');
    });

    it('uses the same codec capabilities for the backend and frontend', () => {
        expect(getSupportedVideoCodecs('webm')).toEqual(['vp9']);
        expect(getSupportedVideoCodecs('mp4')).toEqual(['h264', 'hevc']);
        expect(getSupportedVideoCodecs('mpeg')).toEqual(['h264']);
        expect(getSupportedVideoCodecs('unknown')).toEqual(['h264', 'hevc', 'vp9']);

        const catalog = getMediaTypeCatalog();

        expect(catalog.videoFormats.find((format): boolean => format.name === 'webm')?.supportedCodecs)
            .toEqual(getSupportedVideoCodecs('webm'));
    });

    it('preserves the established output menu order independently of input declaration order', () => {
        const catalog = getMediaTypeCatalog();

        expect(catalog.videoFormats.map((format): string => format.name)).toEqual([
            'mp4', 'mkv', 'mov', 'webm', 'ts', 'm3u8', 'avi', 'flv', 'wmv', 'mpg', '3gp'
        ]);
        expect(catalog.audioFormats.map((format): string => format.name)).toEqual([
            'mp3', 'aac', 'm4a', 'wav', 'flac', 'ogg', 'opus'
        ]);
    });

    it('derives checkpoint and attached-image capabilities from the registry', () => {
        expect([...CHECKPOINT_CONTAINERS].sort()).toEqual([
            '3g2', '3gp', 'aac', 'flac', 'm4a', 'm4v', 'mkv', 'mov', 'mp3', 'mp4',
            'ogg', 'opus', 'ts', 'wav', 'webm'
        ].sort());
        expect([...audioTrackVideoTypes]).toEqual(['mjpeg', 'png']);
    });
});

describe('audio encoding policies', () => {
    it('normalizes user codec names to FFmpeg encoder names', () => {
        expect(AUDIO_CODEC_ALIAS).toEqual({
            mp3: 'libmp3lame',
            opus: 'libopus',
            vorbis: 'libvorbis',
            wma: 'wmav2'
        });
        expect(resolveAudioEncoding('mp3', 'flac', undefined, 'audio')).toEqual({
            codec: 'libmp3lame',
            bitrate: '192k'
        });
        expect(resolveAudioEncoding('ogg', 'opus', undefined, 'audio')).toEqual({
            codec: 'libopus',
            bitrate: '160k'
        });
        expect(resolveAudioEncoding('ogg', 'vorbis', undefined, 'audio')).toEqual({
            codec: 'libvorbis',
            bitrate: '160k'
        });
    });

    it('converts raw ffprobe bps bitrates to kbps before they reach fluent-ffmpeg', () => {
        // ffprobe 的 bit_rate 是裸 bps，fluent-ffmpeg 会给纯数字补 'k'，透传会变成 -b:a 128000k
        expect(resolveAudioEncoding('mp3', 'mp3', '128000', 'audio').bitrate).toBe('128k');
        expect(resolveAudioEncoding('mp4', 'aac', '2500000', 'video').bitrate).toBe('2500k');
        // 已带单位的界面值原样保留
        expect(resolveAudioEncoding('mp3', 'mp3', '192k', 'audio').bitrate).toBe('192k');
    });

    it('snaps sample rates to the discrete set the target encoder accepts', () => {
        // libopus 只支持 8/12/16/24/48kHz，44.1kHz 会让编码器直接打不开
        expect(normalizeAudioOutputParams('libopus', '128k', 44100, 2).sampleRate).toBe(48000);
        expect(normalizeAudioOutputParams('libopus', '128k', 22050, 2).sampleRate).toBe(24000);
        expect(normalizeAudioOutputParams('libopus', '128k', 32000, 2).sampleRate).toBe(48000);
        // libvorbis 不支持 >50kHz
        expect(normalizeAudioOutputParams('libvorbis', '128k', 96000, 2).sampleRate).toBe(48000);
        // libmp3lame 只接受离散采样率，向上取最近档避免丢带宽
        expect(normalizeAudioOutputParams('libmp3lame', '128k', 33333, 2).sampleRate).toBe(44100);
        expect(normalizeAudioOutputParams('libmp3lame', '128k', 96000, 2).sampleRate).toBe(48000);
        expect(normalizeAudioOutputParams('wmav2', '128k', 96000, 2).sampleRate).toBe(48000);
        // aac 对高采样率宽容，原样保留
        expect(normalizeAudioOutputParams('aac', '128k', 96000, 2).sampleRate).toBe(96000);
    });

    it('clamps bitrates to the encoder ceilings', () => {
        // libopus 上限 510k，FLAC“原始”1411k 直接透传会失败
        expect(normalizeAudioOutputParams('libopus', '1411k', 48000, 2).bitrate).toBe('510k');
        // libvorbis 管理码率天花板随采样率/声道数变化（实测 22050Hz 双声道 ~176k、44.1k 起 ~500k）
        expect(normalizeAudioOutputParams('libvorbis', '320k', 22050, 2).bitrate).toBe('176k');
        expect(normalizeAudioOutputParams('libvorbis', '320k', 44100, 2).bitrate).toBe('320k');
        expect(normalizeAudioOutputParams('libvorbis', '1411k', 48000, 2).bitrate).toBe('500k');
        expect(normalizeAudioOutputParams('libvorbis', '96k', 22050, 2).bitrate).toBe('96k');
        // 无上限约束的编码器不动
        expect(normalizeAudioOutputParams('flac', '1411k', 96000, 2)).toEqual({bitrate: '1411k', sampleRate: 96000});
    });

    it('resolves the codec the backend actually uses, not the first UI option', () => {
        // ogg 不接受 aac 时后端回落 defaultCodec 'libvorbis'，界面不能显示第一个选项 opus
        expect(getEffectiveAudioCodec('ogg', 'audio', 'aac')).toBe('vorbis');
        expect(getEffectiveAudioCodec('ogg', 'audio', 'opus')).toBe('opus');
        expect(getEffectiveAudioCodec('ogg', 'audio', undefined)).toBe('vorbis');
        // forceCodec 容器无视用户选择
        expect(getEffectiveAudioCodec('mp3', 'audio', 'aac')).toBe('mp3');
        expect(getEffectiveAudioCodec('wmv', 'video', 'aac')).toBe('wma');
        // 容器接受的值原样保留
        expect(getEffectiveAudioCodec('mp4', 'video', 'mp3')).toBe('mp3');
        expect(getEffectiveAudioCodec('mkv', 'video', 'flac')).toBe('flac');
    });

    it('does not advertise audio codecs that the backend silently overrides', () => {
        const catalog = getMediaTypeCatalog();
        const wav = catalog.audioFormats.find((format): boolean => format.name === 'wav');
        const ogg = catalog.audioFormats.find((format): boolean => format.name === 'ogg');

        expect(wav?.supportedCodecs).toEqual(['pcm_s16le']);
        expect(ogg?.supportedCodecs).toEqual(['opus', 'vorbis']);
        for (const format of catalog.audioFormats) {
            for (const codec of format.supportedCodecs ?? [])
                expect(catalog.audioCodecs.some((option): boolean => option.value === codec)).toBe(true);
        }
    });

    it('exposes only video-container audio codecs accepted by the encoding policy', () => {
        const catalog = getMediaTypeCatalog();

        expect(getSupportedAudioCodecs('webm')).toEqual(['opus', 'vorbis']);
        expect(getSupportedAudioCodecs('wmv')).toEqual(['wma']);
        expect(getSupportedAudioCodecs('mpg')).toEqual(['mp3']);
        expect(getSupportedAudioCodecs('3gp')).toEqual(['aac']);
        expect(getSupportedAudioCodecs('mp4')).toEqual(['aac', 'mp3']);
        expect(getSupportedAudioCodecs('mkv')).toEqual(['aac', 'mp3', 'flac', 'opus', 'vorbis', 'pcm_s16le']);
        expect(resolveAudioEncoding('mp4', 'flac', undefined, 'video').codec).toBe('aac');

        for (const format of catalog.videoFormats) {
            expect(format.supportedAudioCodecs?.length).toBeGreaterThan(0);

            for (const codec of format.supportedAudioCodecs ?? []) {
                expect(catalog.audioCodecs.some((option): boolean => option.value === codec)).toBe(true);
                expect(resolveAudioEncoding(format.name, codec, undefined, 'video').codec)
                    .toBe(AUDIO_CODEC_ALIAS[codec] ?? codec);
            }
        }
    });

    it('keeps video-container audio defaults separate from audio-only output defaults', () => {
        expect(resolveAudioEncoding('webm', 'aac', undefined, 'video')).toEqual({
            codec: 'libopus',
            bitrate: '160k'
        });
        expect(resolveAudioEncoding('flv', 'mp3', undefined, 'video')).toEqual({
            codec: 'libmp3lame',
            bitrate: '128k'
        });
        expect(resolveAudioEncoding('wmv', undefined, undefined, 'video')).toEqual({
            codec: 'wmav2',
            bitrate: '160k'
        });
    });
});

describe('quality registry', () => {
    it('provides complete mappings including original-quality hardware defaults', () => {
        const qualities = Object.keys(qualitySettings);

        expect(qualities.sort()).toEqual(['very_low', 'low', 'medium', 'high', 'very_high', 'original'].sort());
        expect(Object.keys(qualityToCrfMap).sort()).toEqual(qualities.sort());
        expect(Object.keys(qualityToQValueMap).sort()).toEqual(qualities.sort());
        expect(Object.keys(qualityToAmfMap).sort()).toEqual(qualities.sort());
        expect(qualityToCrfMap.original).toBe('18');
        expect(qualityToQValueMap.original).toBe('15');
        expect(qualityToAmfMap.original).toBe('balanced');
    });
});

describe('renderer metadata DTO', () => {
    it('contains only serializable format and codec metadata', () => {
        const catalog = getMediaTypeCatalog();
        const roundTrip = JSON.parse(JSON.stringify(catalog));

        expect(roundTrip).toEqual(catalog);
        expect(catalog.videoFormats.length).toBeGreaterThan(0);
        expect(catalog.audioFormats.length).toBeGreaterThan(0);
        expect(catalog.videoCodecs.length).toBeGreaterThan(0);
        expect(catalog.audioCodecs.length).toBeGreaterThan(0);
    });
});

describe('containerAcceptsAudioCodec', () => {
    it('accepts the audio codecs the container declares, in UI or ffmpeg names', () => {
        expect(containerAcceptsAudioCodec('mp4', 'aac', 'video')).toBe(true);
        expect(containerAcceptsAudioCodec('mp4', 'mp3', 'video')).toBe(true);
        expect(containerAcceptsAudioCodec('webm', 'opus', 'video')).toBe(true);
        expect(containerAcceptsAudioCodec('webm', 'libopus', 'video')).toBe(true);
        // 音频容器按 forceCodec 判定
        expect(containerAcceptsAudioCodec('mp3', 'mp3', 'audio')).toBe(true);
        expect(containerAcceptsAudioCodec('mp3', 'libmp3lame', 'audio')).toBe(true);
    });

    it('rejects codecs the container cannot mux', () => {
        expect(containerAcceptsAudioCodec('mp4', 'opus', 'video')).toBe(false);
        expect(containerAcceptsAudioCodec('webm', 'aac', 'video')).toBe(false);
        expect(containerAcceptsAudioCodec('mp3', 'aac', 'audio')).toBe(false);
        expect(containerAcceptsAudioCodec('unknown', 'aac', 'video')).toBe(false);
    });
});
