import {FfprobeData, FfprobeStream} from "fluent-ffmpeg";
import path from "path";
import {existsSync} from "node:fs";
import {v4} from "uuid";
import {getLocalConfigAsMain} from "./Conf";

export const audioTrackVideoTypes = ['mjpeg', 'png'];
export const commonFormats = [
    'mp4', 'mkv', 'avi', 'wmv', 'flv', 'mov', 'mpg', 'mpeg', 'rm', 'rmvb',
    'vob', 'webm', 'm4v', '3gp', '3g2', 'ts', 'mts', 'm2ts', 'm4s', 'm4p',
    'm4b', 'm4r', 'mp3', 'wav', 'wma', 'aac', 'flac', 'ogg', 'oga', 'ogv',
    'ogx', 'opus'
];
export const mediaFormatsMap: { video: Map<string, string>; audio: Map<string, string>; } = {
    video: new Map<string, string>([
        ['h.264 / avc / mpeg-4 avc / mpeg-4 part 10', 'mp4'],
        ['hevc / h.265', 'mp4'],
        ['on2 vp9', 'webm'],
        ['quicktime / mov', 'mov'],
        ['windows media video v8', 'wmv'],
        ['mpeg program stream', 'mpg'],
        ['raw mpeg', 'mpeg'],
        ['dvd compatible mpeg', 'vob'],
        ['mpeg transport stream', 'ts'],
        ['panasonic p2 mxfs', 'mts'],
        ['blu-ray m2ts', 'm2ts'],
        ['fragmented mp4', 'm4s'],
        ['m4v apple ios video', 'm4v'],
        ['3gpp', '3gp'],
        ['3gpp2', '3g2']
    ]),
    audio: new Map<string, string>([
        ['aac (advanced audio coding)', 'aac'],
        ['mp3 (mpeg audio layer 3)', 'mp3'],
        ['pcm signed 16-bit little-endian', 'wav'],
        ['windows media audio v9', 'wma'],
        ['flac, free lossless audio codec', 'flac'],
        ['ogg vorbis', 'ogg'],
        ['opus', 'opus']
    ])
};

/**
 * @class Media
 * @static
 * @author ayuanlmo
 * @description 媒体信息相关方法
 * **/
class Media {
    /**
     * @method targetIs
     * @param {FfprobeData} target
     * @param {string} type - 媒体类型
     * @return {boolean}
     * @author ayuanlmo
     * @description 判断媒体类型
     * **/
    public static targetIs(target: FfprobeData, type: 'audio' | 'video'): boolean {
        const {streams} = target;

        if (streams.length === 0) return false;

        if (type === 'video')
            return streams.some((i: FfprobeStream) => i.codec_type === 'video' && !audioTrackVideoTypes.includes(i.codec_name ?? ''));

        if (type === 'audio') {
            // 是否存在至少一个音频流
            const hasAudioTrack = streams.some((i: FfprobeStream) => i.codec_type === 'audio');

            // 没有视频轨道，除非它是简单的图像轨道（如 MJPEG 或 PNG）
            const hasNonImageVideoTrack = streams.some((i: FfprobeStream) => i.codec_type === 'video' && !audioTrackVideoTypes.includes(i.codec_name ?? ''));

            return hasAudioTrack && !hasNonImageVideoTrack;
        }

        return false;
    }

    /**
     * @method isH264
     * @param {FfprobeData} target
     * @return {boolean}
     * @author ayuanlmo
     * @description 媒体文件是否h264编码
     * **/
    public static isH264(target: FfprobeData): boolean {
        if (!Media.targetIs(target, 'video')) return false;

        return target.streams.some((stream: FfprobeStream) => stream.codec_type === 'video' && stream.codec_name === 'h264');
    }

    /**
     * @method isH265
     * @param {FfprobeData} target
     * @return {boolean}
     * @author ayuanlmo
     * @description 媒体文件是否h265编码
     * **/
    public static isH265(target: FfprobeData): boolean {
        if (!Media.targetIs(target, 'video')) return false;

        return target.streams.some((stream: FfprobeStream) => stream.codec_type === 'video' && stream.codec_name === 'hevc');
    }

    /**
     * @method mediaFormat
     * @param {FfprobeData} target
     * @return {string} - 媒体文件格式。如：mp3
     * @author ayuanlmo
     * @description 媒体文件格式
     * **/
    public static mediaFormat(target: FfprobeData): string {
        // 优先使用 ffprobe 的容器格式（format_name）
        const formatNameRaw: string = (target.format?.format_name ?? '').toLowerCase();

        if (formatNameRaw) {
            const formatTokens: string[] = formatNameRaw.split(',');
            const formatNameMap: Record<string, string> = {
                mpegts: 'ts',
                mov: 'mov',
                mp4: 'mp4',
                m4v: 'm4v',
                m4a: 'm4a',
                m4b: 'm4b',
                m4r: 'm4r',
                '3gp': '3gp',
                '3g2': '3g2',
                matroska: 'mkv',
                webm: 'webm',
                avi: 'avi',
                flv: 'flv',
                asf: 'wmv',
                mpeg: 'mpg',
                ogg: 'ogg',
                ogv: 'ogv',
                ogx: 'ogx',
                mp3: 'mp3',
                flac: 'flac',
                wav: 'wav',
                wma: 'wma',
                aac: 'aac',
                opus: 'opus'
            };

            for (const token of formatTokens) {
                const mapped: string | undefined = formatNameMap[token];

                if (mapped && commonFormats.includes(mapped))
                    return mapped;
            }
        }

        // 识别不到再根据流信息 + codec_long_name 映射（老逻辑）
        if (Media.targetIs(target, 'video'))
            for (const stream of target.streams) {
                if (stream.codec_type === 'video' && !audioTrackVideoTypes.includes(stream.codec_name ?? '')) {
                    const codecName = (stream.codec_long_name ?? '').toLowerCase();

                    return mediaFormatsMap.video.get(codecName) ?? 'unknown';
                }
            }
        else if (Media.targetIs(target, 'audio'))
            for (const stream of target.streams) {
                if (stream.codec_type === 'audio') {
                    const codecName = (stream.codec_long_name ?? '').toLowerCase();

                    return mediaFormatsMap.audio.get(codecName) ?? 'unknown';
                }
            }

        // 还识别不到？走文件后缀（当然，文件不一定有后缀名。但是，都走到这里了，这到底是什么？？）
        const filename: string = target.format?.filename ?? '';

        if (filename) {
            const ext: string = path.extname(filename).replace('.', '').toLowerCase();

            if (ext && commonFormats.includes(ext))
                return ext;
        }

        return 'unknown';
    }

    /**
     * @method getCustomMediaFileName
     * @param {string} originPath - Original media file path
     * @param {string} rule - Custom naming rule with {name}, {time}, {ext}, {random}
     * @param targetExt
     * @return {string} - Resolved filename, may include extension when rule uses {ext}
     * @author ayuanlmo
     * @description Custom media file name, e.g. myVideo.mp4 -> myVideo-2025520-xxx.mp4
     * **/
    public static getCustomMediaFileName(originPath: string, rule: string, targetExt?: string): string {
        const date: Date = new Date();
        const ext: string = targetExt ? `.${targetExt.replace(/^\./, '')}` : (path.extname(originPath) || '.mov');
        const time: string = `${new Date().getUTCFullYear()}${date.getMonth() + 1}${date.getUTCDate()}`;
        const baseName: string = path.basename(originPath, path.extname(originPath));
        const random: string = v4().split('-')[0];

        let res: string = rule
            .replace(/{name}/g, time)
            .replace(/{time}/g, baseName)
            .replace(/{ext}/g, ext)
            .replace(/{random}/g, random);

        res = res.replace(/\.{2,}/g, '.');

        if (path.extname(res) === '')
            return res + (targetExt ? `.${targetExt.replace(/^\./, '')}` : '.mov');

        return res;
    }

    /**
     * Get output file name for concat task based on user config.
     * Origin: combine all source base names with hyphen.
     * Custom: use customNameRule with first file, targetExt for output format.
     */
    public static getConcatOutputMediaFileName(fullPaths: string[], targetExt: string): string {
        const appConf: IDefaultSettingConfig | null = getLocalConfigAsMain();
        const rule = (appConf?.output?.customNameRule ?? '').trim();

        if (appConf?.output?.fileNameSpase === 'custom' && fullPaths.length > 0 && rule)
            return Media.getCustomMediaFileName(fullPaths[0], rule, targetExt);

        const baseNames: string[] = fullPaths.map((p): string => {
            const ext = path.extname(p);

            return path.basename(p, ext);
        });
        const combined = baseNames.join('-');

        return combined || `concat_${Date.now()}`;
    }

    /**
     * @method getOutputMediaFileName
     * @param {string} fullPath - Original media file path
     * @return {string} - Output base name, may include extension when custom rule uses {ext}
     * @author ayuanlmo
     * @description Get output media file name from user config rule.
     * **/
    public static getOutputMediaFileName = (fullPath: string): string => {
        const appConf: IDefaultSettingConfig | null = getLocalConfigAsMain();

        if (appConf?.output.fileNameSpase === 'custom')
            return Media.getCustomMediaFileName(fullPath, <string>appConf?.output.customNameRule);

        const extName: string = path.extname(fullPath);

        return path.basename(fullPath, extName).replace(extName, '');
    };

    /**
     * Build full output path, avoiding duplicate extension when base name already contains one.
     * @param outputDir - Output directory
     * @param outputBaseName - Base name from getOutputMediaFileName (may already include ext)
     * @param outputExt - Target extension (without leading dot)
     * @return Full resolved output path
     */
    public static buildOutputPath(outputDir: string, outputBaseName: string, outputExt: string): string {
        const baseExt = path.extname(outputBaseName).toLowerCase().replace(/^\./, '');

        if (baseExt && baseExt === outputExt.toLowerCase()) {
            return path.resolve(outputDir, outputBaseName);
        }

        if (baseExt) {
            const baseWithoutExt: string = path.basename(outputBaseName, path.extname(outputBaseName));

            return path.resolve(outputDir, `${baseWithoutExt}.${outputExt}`);
        }

        return path.resolve(outputDir, `${outputBaseName}.${outputExt}`);
    }

    public static buildCompressionOutputPath(
        sourcePath: string,
        outputDir: string,
        outputBaseName: string,
        outputExt: string,
        reservedPaths: ReadonlySet<string> = new Set()
    ): string {
        const candidate: string = Media.buildOutputPath(outputDir, outputBaseName, outputExt);
        const normalize: (value: string) => string = process.platform === 'win32'
            ? (value: string): string => value.toLowerCase()
            : (value: string): string => value;
        const reserved: Set<string> = new Set(Array.from(reservedPaths, normalize));
        const source: string = normalize(path.resolve(sourcePath));
        const isAvailable = (value: string): boolean => {
            const normalized: string = normalize(value);

            return normalized !== source && !reserved.has(normalized) && !existsSync(value);
        };

        if (isAvailable(candidate)) return candidate;

        const extension: string = `.${outputExt.replace(/^\./, '')}`;
        const stem: string = candidate.toLowerCase().endsWith(extension.toLowerCase())
            ? candidate.slice(0, -extension.length)
            : candidate;
        let index: number = 0;

        for (; ;) {
            const suffix: string = index === 0 ? '-compressed' : `-compressed-${index}`;
            const next: string = path.resolve(outputDir, `${stem}${suffix}${extension}`);

            if (isAvailable(next)) return next;
            index += 1;
        }
    }
}

export default Media;
