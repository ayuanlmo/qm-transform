import {describe, expect, it} from 'vitest';
import {
    extractSourceMediaParams,
    getAvailableAudioBitrateOptions,
    getAvailableChannelOptions,
    getAvailableFpsOptions,
    getAvailableSampleRateOptions,
    getAvailableVideoBitrateOptions,
    getFormatChangePatch,
    ORIGINAL_OPTION_VALUE,
    parseFrameRate,
    resolveEffectiveCodec,
    resolveOptionValue
} from '../../src/const/mediaOptions';

const values = (options: { value: string }[]): string[] => options.map((opt): string => opt.value);

describe('media option constraints', () => {
    it('parses fractional ffprobe frame rates', () => {
        expect(parseFrameRate('30000/1001')).toBeCloseTo(29.97, 2);
        expect(parseFrameRate('25/1')).toBe(25);
        expect(parseFrameRate(undefined)).toBe(0);
    });

    it('hides fps options above the source rate and offers original', () => {
        expect(values(getAvailableFpsOptions(30))).toEqual([ORIGINAL_OPTION_VALUE, '24', '25', '30']);
        expect(values(getAvailableFpsOptions(23.976))).toEqual([ORIGINAL_OPTION_VALUE, '24']);
        expect(values(getAvailableFpsOptions(60))).toEqual([ORIGINAL_OPTION_VALUE, '24', '25', '30', '60']);
    });

    it('keeps fps options unlimited when the source rate is unknown', () => {
        const options = getAvailableFpsOptions(0);

        expect(values(options)).toEqual(['24', '25', '30', '60']);
    });

    it('limits bitrates by the source rate', () => {
        expect(values(getAvailableVideoBitrateOptions('2500000'))).toEqual([ORIGINAL_OPTION_VALUE, '500k', '1000k', '2000k']);
        expect(values(getAvailableVideoBitrateOptions('48000000'))).toEqual([ORIGINAL_OPTION_VALUE, '500k', '1000k', '2000k', '5000k', '8000k']);
        expect(values(getAvailableAudioBitrateOptions('128000'))).toEqual([ORIGINAL_OPTION_VALUE, '96k', '128k']);
    });

    it('keeps every sample-rate and channel target available with an original fallback', () => {
        // 重采样/上混是合法转换，不按源值裁剪；非标值由“原始”档承接
        expect(values(getAvailableSampleRateOptions(22050))).toEqual([ORIGINAL_OPTION_VALUE, '44100', '48000']);
        expect(values(getAvailableSampleRateOptions(48000))).toEqual([ORIGINAL_OPTION_VALUE, '44100', '48000']);
        expect(values(getAvailableChannelOptions(1))).toEqual([ORIGINAL_OPTION_VALUE, '2', '1']);
        expect(values(getAvailableChannelOptions(6))).toEqual([ORIGINAL_OPTION_VALUE, '2', '1']);
        // 源值缺失时不出“原始”档
        expect(values(getAvailableSampleRateOptions(undefined))).toEqual(['44100', '48000']);
        expect(values(getAvailableChannelOptions(undefined))).toEqual(['2', '1']);
    });

    it('hides audio bitrates the target encoder would clamp', () => {
        // vorbis + 22050Hz 双声道实测 ~176k 封顶，192k/320k 会被后端静默钳制，直接不渲染
        expect(values(getAvailableAudioBitrateOptions('320000', {codec: 'vorbis', sampleRate: 22050, channels: 2})))
            .toEqual([ORIGINAL_OPTION_VALUE, '96k', '128k']);
        // 44.1kHz 起 vorbis 上限 500k，界面档位全放行
        expect(values(getAvailableAudioBitrateOptions('320000', {codec: 'vorbis', sampleRate: 44100, channels: 2})))
            .toEqual([ORIGINAL_OPTION_VALUE, '96k', '128k', '192k', '320k']);
    });

    it('hides sample rates the target encoder would snap', () => {
        // libopus 不支持 44.1kHz，选了会被后端掰成 48k，直接不渲染
        expect(values(getAvailableSampleRateOptions(22050, 'opus'))).toEqual([ORIGINAL_OPTION_VALUE, '48000']);
        expect(values(getAvailableSampleRateOptions(22050, 'vorbis'))).toEqual([ORIGINAL_OPTION_VALUE, '44100', '48000']);
    });

    it('shows the codec the backend resolves when the stored one is not accepted', () => {
        // ogg 不接受 aac 时后端回落 defaultCodec 'libvorbis'，界面不能显示第一个选项 'opus'
        expect(resolveEffectiveCodec('ogg', 'audio', 'aac', ['opus', 'vorbis'])).toBe('vorbis');
        expect(resolveEffectiveCodec('ogg', 'audio', 'opus', ['opus', 'vorbis'])).toBe('opus');
        expect(resolveEffectiveCodec('ogg', 'audio', undefined, ['opus', 'vorbis'])).toBe('vorbis');
        // forceCodec 容器无视用户选择
        expect(resolveEffectiveCodec('mp3', 'audio', 'aac', ['mp3'])).toBe('mp3');
        // 容器接受的值原样保留
        expect(resolveEffectiveCodec('mp4', 'video', 'mp3', ['aac', 'mp3'])).toBe('mp3');
    });

    it('normalizes codecs and writes them back when the output format changes', () => {
        // mp4(h264/aac) 批量切 webm：webm 只收 vp9 + opus/vorbis，旧 codec 必须一并归一化
        const patch = getFormatChangePatch('webm', 'video', {
            videoParams: {codec: 'h264'},
            audioParams: {codec: 'aac'},
            isH265: false
        } as unknown as IMediaInfo);

        expect(patch).toEqual({
            optFormat: 'webm',
            videoParams: {codec: 'vp9'},
            audioParams: {codec: 'opus'}
        });

        // 容器接受存储值时原样保留
        expect(getFormatChangePatch('mkv', 'video', {
            videoParams: {codec: 'hevc'},
            audioParams: {codec: 'flac'},
            isH265: true
        } as unknown as IMediaInfo)).toEqual({
            optFormat: 'mkv',
            videoParams: {codec: 'hevc'},
            audioParams: {codec: 'flac'}
        });

        // 音频任务：forceCodec 容器无视用户选择（ogg 不收 aac 时回落后端默认 vorbis，不是列表首项 opus）
        const audioPatch = getFormatChangePatch('ogg', 'audio', {
            audioParams: {codec: 'aac'}
        } as unknown as IMediaInfo);

        expect(audioPatch.audioParams?.codec).toBe('vorbis');
    });

    it('maps the untouched value onto the original option', () => {
        const fpsOptions = getAvailableFpsOptions(30);

        expect(resolveOptionValue(fpsOptions, 30, 30)).toBe(ORIGINAL_OPTION_VALUE);
        expect(resolveOptionValue(fpsOptions, 24, 30)).toBe('24');
        // 界面上限之外的残留值也回落到“原始”，保证受控 select 不显示空白
        expect(resolveOptionValue(fpsOptions, 60, 30)).toBe(ORIGINAL_OPTION_VALUE);

        const bitrateOptions = getAvailableAudioBitrateOptions('128000');

        expect(resolveOptionValue(bitrateOptions, '128000', '128000')).toBe(ORIGINAL_OPTION_VALUE);
        expect(resolveOptionValue(bitrateOptions, '96k', '128000')).toBe('96k');
    });

    it('extracts original params from ffprobe streams', () => {
        const params = extractSourceMediaParams({
            mediaInfo: {
                streams: [
                    {codec_type: 'video', r_frame_rate: '30000/1001', bit_rate: '2500000'},
                    {codec_type: 'audio', bit_rate: '128000', sample_rate: 44100, channels: 2}
                ]
            } as unknown as IMediaInfo['mediaInfo']
        } as IMediaInfo);

        expect(params.fps).toBeCloseTo(29.97, 2);
        expect(params.videoBitrate).toBe('2500000');
        expect(params.audioBitrate).toBe('128000');
        expect(params.sampleRate).toBe(44100);
        expect(params.channels).toBe(2);
    });
});
