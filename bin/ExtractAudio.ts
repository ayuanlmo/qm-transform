import ffmpeg, {FfmpegCommand, FfprobeStream} from 'fluent-ffmpeg';
import path from 'path';
import {IpcMainEvent} from 'electron';
import type {ChildProcess} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import Media from './Media';
import {getLocalConfigAsMain} from './Conf';
import taskManager from './TaskManager';
import {toSeconds} from './TaskSegments';
import {
    AUDIO_CODEC_ALIAS,
    containerAcceptsAudioCodec,
    getOutputContainer,
    normalizeAudioOutputParams,
    resolveAudioEncoding
} from './MediaTypes';
import Logger from '../lib/Logger';

export interface IExtractPlan {
    mode: 'copy' | 'transcode';
    outputExt: string;
    codec: string; // copy 模式恒为 'copy'，转码模式为 FFmpeg 编码器名
    bitrate?: string;
    sampleRate?: number;
    channels: number;
}

const sourceAudioCodec = (media: IMediaInfo): string =>
    media.mediaInfo?.streams?.find((stream: FfprobeStream): boolean => stream.codec_type === 'audio')?.codec_name ?? '';

/** UI 名与 FFmpeg 编码器名归一后比较（mp3/libmp3lame 这类别名视为同一编码）。 */
const normalizeCodecName = (codec: string): string => (AUDIO_CODEC_ALIAS[codec] ?? codec).toLowerCase();

/**
 * 拷贝/转码的唯一判定入口：无损勾选或目标编码等价于源编码时流拷贝，
 * 容器不收源编码时回退转码；输出后缀由前端写好的 optFormat 归一化而来。
 */
export const resolveExtractPlan = (media: IMediaInfo): IExtractPlan => {
    const container: string = (getOutputContainer(media.optFormat, 'audio') ?? media.optFormat ?? '').toLowerCase();
    const sourceCodec: string = sourceAudioCodec(media);
    const encoding: { codec: string; bitrate?: string } = resolveAudioEncoding(
        container,
        media.audioParams?.codec,
        media.audioParams?.bitrate,
        'audio'
    );
    const containerAccepts: boolean = containerAcceptsAudioCodec(container, sourceCodec, 'audio');
    const codecMatches: boolean = !!sourceCodec &&
        normalizeCodecName(sourceCodec) === normalizeCodecName(encoding.codec);

    if (containerAccepts && (media.lossless === true || codecMatches))
        return {mode: 'copy', outputExt: container, codec: 'copy', channels: 0};

    const channels: number = media.audioParams?.channels || 2;
    const params: { bitrate?: string; sampleRate?: number } = normalizeAudioOutputParams(
        encoding.codec,
        encoding.bitrate,
        media.audioParams?.sampleRate,
        channels
    );

    return {
        mode: 'transcode',
        outputExt: container,
        codec: encoding.codec,
        bitrate: params.bitrate,
        sampleRate: params.sampleRate,
        channels
    };
};

class ExtractAudio {
    /** 按计划写入编码参数；copy 模式只写 -c:a copy。 */
    public static applyExtractPlan(ffmpegCommand: FfmpegCommand, plan: IExtractPlan): void {
        if (plan.mode === 'copy') {
            ffmpegCommand.audioCodec('copy');
            return;
        }

        ffmpegCommand.audioCodec(plan.codec);
        if (plan.bitrate)
            ffmpegCommand.audioBitrate(plan.bitrate);
        if (plan.sampleRate)
            ffmpegCommand.audioFrequency(plan.sampleRate);
        if (plan.channels)
            ffmpegCommand.audioChannels(plan.channels);
    }

    public static extractAudioMedia(media: IMediaInfo, ctx: IpcMainEvent): void {
        const appConf: IDefaultSettingConfig | null = getLocalConfigAsMain();
        const plan: IExtractPlan = resolveExtractPlan(media);
        const outputBaseName: string = Media.getOutputMediaFileName(media.fullPath);
        const confOutputPath: string | undefined = appConf?.output?.outputPath?.trim();
        const outputDir: string = confOutputPath && path.isAbsolute(confOutputPath)
            ? confOutputPath
            : path.dirname(media.fullPath);

        mkdirSync(outputDir, {recursive: true});

        const outputPath: string = Media.buildOutputPath(outputDir, outputBaseName, plan.outputExt);
        const totalSeconds: number = toSeconds(media.mediaInfo?.format?.duration);

        taskManager.registerTask(media.id, media, media.fullPath, outputPath, ctx, {totalSeconds});

        const ffmpegCommand: FfmpegCommand = ffmpeg(media.fullPath)
            .on('start', (commandLine: string): void => {
                Logger.info(`Task ${media.id} ffmpeg start: ${commandLine}`);
                const ffmpegProc = (ffmpegCommand as unknown as { ffmpegProc?: ChildProcess }).ffmpegProc;

                if (ffmpegProc?.pid)
                    taskManager.attachPid(media.id, ffmpegProc.pid, ffmpegProc);
            })
            .on('end', (): void => {
                if (taskManager.isPaused(media.id)) {
                    Logger.info(`Task ${media.id} ended due to pause, not marking as complete`);
                    return;
                }

                taskManager.cleanup(media.id);
                // 补发一次 100% 进度，避免 Windows 下进度未满时前端卡住
                ctx.reply('main:on:media-transform-progress', {
                    id: media.id,
                    progress: 100,
                    optPath: outputPath
                });
                ctx.reply('main:on:task-end', {
                    id: media.id,
                    progress: 100,
                    path: outputPath,
                    baseName: media.baseName
                });
            })
            .on('progress', (progress): void => {
                if (taskManager.isPaused(media.id)) return;

                const progressPercent: number = taskManager.progressOf(
                    media.id,
                    progress.timemark,
                    Math.round(progress.percent || 0)
                );

                ctx.reply('main:on:media-transform-progress', {
                    id: media.id,
                    progress: progressPercent,
                    optPath: outputPath
                });
            })
            .on('error', (err): void => {
                if (taskManager.isPaused(media.id)) return;

                taskManager.cleanup(media.id);
                Logger.error(`Task ${media.id} extract failed: ${err.message}`);
                ctx.reply('main:on:media-transform-progress', {
                    id: media.id,
                    mediaFile: media.fullPath,
                    error: true,
                    errorMessage: err.message
                });
                // 确保任务在出错时也能结束，避免前端批量调度卡死
                ctx.reply('main:on:task-end', {
                    id: media.id,
                    progress: 100,
                    path: null,
                    baseName: media.baseName,
                    error: true,
                    errorMessage: err.message
                });
            });

        ffmpegCommand.output(outputPath);
        // 只取第一条音频轨并丢弃视频流；多音轨视频不暴露选择
        ffmpegCommand.outputOptions(['-map', '0:a:0', '-vn']);
        this.applyExtractPlan(ffmpegCommand, plan);
        ffmpegCommand.run();
    }
}

export default ExtractAudio;
