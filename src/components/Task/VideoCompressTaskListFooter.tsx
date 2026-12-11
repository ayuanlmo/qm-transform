import React, {useEffect} from "react";
import {Label, Select, Slider, Text} from "@fluentui/react-components";
import {useTranslation} from "react-i18next";
import {useDispatch, useSelector} from "react-redux";
import {sendIpcMessage} from "../../bin/IPC";
import {useMainEventListener} from "../../bin/Hooks";
import {RootState} from "../../store";
import {
    IVideoCompressBatchState,
    setVideoCompressionRate,
    updateCurrentVideoCompressTaskItem,
    videoCompressBatchMarkRunning,
    videoCompressBatchReset,
    videoCompressBatchStart,
    videoCompressBatchStop,
    videoCompressBatchTaskFinished
} from "../../store/VideoCompressStore";
import {compressionRateToCrf} from "../../../shared/videoCompress";
import {getEffectiveVideoCodec} from "../../../bin/MediaTypes";
import {resolveEffectiveVideoCodec} from "../../const/mediaOptions";
import {getAvailableResolutions, IResolutionOption, resolveResolutionValue} from "../VT/const";
import {IFormatType, videoCodecOptions, videoFormatType} from "../../const/formatType";
import BaseTaskListFooter from "./BaseTaskListFooter";

const VideoCompressTaskListFooter: React.FC = (): React.JSX.Element => {
    const {t} = useTranslation();
    const dispatch = useDispatch();
    const tasks: IMediaInfo[] = useSelector(
        (state: RootState): IMediaInfo[] => state.videoCompress.currentVideoCompressTask
    );
    const batch: IVideoCompressBatchState = useSelector(
        (state: RootState): IVideoCompressBatchState => state.videoCompress.videoCompressBatch
    );
    const parallelTasks: number = useSelector(
        (state: RootState): number => state.app.currentSettingConfig.output.parallelTasks || 1
    );
    const compressionRate: number = useSelector(
        (state: RootState): number => state.videoCompress.compressionRate
    );
    const crf: number = compressionRateToCrf(compressionRate);
    const hasTask: boolean = tasks.length > 0;

    // 底部参数设置所有任务的目标参数；全部任务容器一致时按容器能力限制编码器选项
    const unifiedFormat: string | undefined = React.useMemo((): string | undefined => {
        if (!hasTask) return undefined;

        const first: string = tasks[0].optFormat || tasks[0].format;
        const allSame: boolean = tasks.every((task: IMediaInfo): boolean => (task.optFormat || task.format) === first);

        return allSame ? first : undefined;
    }, [tasks, hasTask]);

    const codecOptions = React.useMemo((): typeof videoCodecOptions => {
        const currentFormat: IFormatType | undefined = videoFormatType.find(
            (item: IFormatType): boolean => item.name === unifiedFormat
        );
        const allowed: string[] | undefined = currentFormat?.supportedCodecs;

        return allowed
            ? videoCodecOptions.filter((opt): boolean => allowed.includes(opt.value))
            : videoCodecOptions;
    }, [unifiedFormat]);

    const unifiedCodec: string | undefined = React.useMemo((): string | undefined => {
        if (!hasTask) return undefined;

        const allowedValues: string[] = videoCodecOptions.map((opt): string => opt.value);
        const effectiveOf = (task: IMediaInfo): string | undefined => resolveEffectiveVideoCodec(
            task.optFormat || task.format,
            task.videoParams?.codec,
            task.isH265,
            allowedValues
        );
        const first: string | undefined = effectiveOf(tasks[0]);
        const allSame: boolean = tasks.every((task: IMediaInfo): boolean => effectiveOf(task) === first);

        return allSame ? first : undefined;
    }, [tasks, hasTask]);

    // 批量分辨率选项取所有任务中的最小原始分辨率作为上限
    const batchResolutionOptions: IResolutionOption[] = React.useMemo((): IResolutionOption[] => {
        if (!hasTask) return [];

        let minWidth: number = Infinity;
        let minHeight: number = Infinity;

        tasks.forEach((task: IMediaInfo): void => {
            const width: number = task.videoParams?.originWidth ?? 0;
            const height: number = task.videoParams?.originHeight ?? 0;

            if (width > 0 && height > 0) {
                minWidth = Math.min(minWidth, width);
                minHeight = Math.min(minHeight, height);
            }
        });

        if (minWidth === Infinity || minHeight === Infinity) return [];

        return getAvailableResolutions(minWidth, minHeight);
    }, [tasks, hasTask]);

    const unifiedResolution: string = React.useMemo((): string => {
        if (!hasTask) return '';

        const values: string[] = tasks.map((task: IMediaInfo): string => resolveResolutionValue(
            batchResolutionOptions,
            task.videoParams?.width,
            task.videoParams?.height,
            task.videoParams?.originWidth ?? 0,
            task.videoParams?.originHeight ?? 0
        ));
        const allSame: boolean = tasks.every((task: IMediaInfo, index: number): boolean => values[index] === values[0]);

        return allSame ? values[0] : '';
    }, [tasks, batchResolutionOptions, hasTask]);

    const handleBatchCodecChange = (codec: string): void => {
        // 每个任务按自己的容器归一化，容器不支持的编码器不会被写进去
        tasks.forEach((task: IMediaInfo): void => {
            dispatch(updateCurrentVideoCompressTaskItem({
                id: task.id,
                changes: {
                    videoParams: {
                        ...task.videoParams,
                        codec: getEffectiveVideoCodec(task.optFormat || task.format, codec, task.isH265)
                    }
                }
            }));
        });
    };

    const handleBatchResolutionChange = (resolutionValue: string): void => {
        const selectedResolution: IResolutionOption | undefined = batchResolutionOptions.find(
            (res: IResolutionOption): boolean => res.value === resolutionValue
        );

        if (!selectedResolution) return;

        tasks.forEach((task: IMediaInfo): void => {
            dispatch(updateCurrentVideoCompressTaskItem({
                id: task.id,
                changes: {
                    videoParams: {
                        ...task.videoParams,
                        width: selectedResolution.value === 'original'
                            ? task.videoParams?.originWidth ?? 0
                            : selectedResolution.width,
                        height: selectedResolution.value === 'original'
                            ? task.videoParams?.originHeight ?? 0
                            : selectedResolution.height
                    }
                }
            }));
        });
    };

    useMainEventListener<{ id: string }>('main:on:task-end', ({id}: { id: string }): void => {
        dispatch(videoCompressBatchTaskFinished(id));
    });

    useEffect((): void => {
        if (batch.status !== 'running') return;

        const canStart: number = Math.max(1, parallelTasks) - batch.running.length;

        if (canStart <= 0) return;

        const tasksToStart: IMediaInfo[] = batch.queue
            .slice(0, canStart)
            .map((id: string): IMediaInfo | undefined =>
                tasks.find((task: IMediaInfo): boolean => task.id === id))
            .filter((task: IMediaInfo | undefined): task is IMediaInfo => !!task);

        if (tasksToStart.length === 0) {
            if (batch.running.length === 0) dispatch(videoCompressBatchReset());
            return;
        }

        tasksToStart.forEach((task: IMediaInfo): void => {
            sendIpcMessage('main:on:task-create:video-compress', {
                ...task,
                status: 'processing',
                progress: task.progress ?? 0
            });
            dispatch(updateCurrentVideoCompressTaskItem({
                id: task.id,
                changes: {status: 'processing', progress: task.progress ?? 0}
            }));
        });
        dispatch(videoCompressBatchMarkRunning(tasksToStart.map((task: IMediaInfo): string => task.id)));
    }, [batch, tasks, parallelTasks, dispatch]);

    return <BaseTaskListFooter
        batch={batch}
        surface={
            <div className="app_flex_box">
                <div className="video-compress-slider" title={t('videoCompress.hint')}>
                    <Label htmlFor="video-compress-rate">{t('videoCompress.compressionRate')}</Label>
                    <Slider
                        id="video-compress-rate"
                        min={0}
                        max={100}
                        step={1}
                        value={compressionRate}
                        onChange={(_, data): void => {
                            dispatch(setVideoCompressionRate(data.value));
                        }}
                    />
                    <Text size={200}>{t('videoCompress.rateValue', {rate: compressionRate, crf})}</Text>
                </div>
                <div className={'task-list-footer-item'}>
                    <span>{t('mediaFile.codec')}：</span>
                    <Select
                        aria-label={t('mediaFile.codec')}
                        value={unifiedCodec ?? ''}
                        disabled={!hasTask}
                        onChange={(_, data): void => {
                            handleBatchCodecChange(data.value);
                        }}
                    >
                        {
                            codecOptions.map((opt): React.JSX.Element =>
                                <option key={opt.value} value={opt.value} label={t(opt.label)}/>
                            )
                        }
                    </Select>
                </div>
                <div className={'task-list-footer-item'}>
                    <span>{t('mediaFile.resolution')}：</span>
                    <Select
                        aria-label={t('mediaFile.resolution')}
                        value={unifiedResolution}
                        disabled={!hasTask || batchResolutionOptions.length === 0}
                        onChange={(_, data): void => {
                            handleBatchResolutionChange(data.value);
                        }}
                    >
                        {
                            batchResolutionOptions.map((res: IResolutionOption): React.JSX.Element =>
                                <option key={res.value} value={res.value} label={t(res.label)}/>
                            )
                        }
                    </Select>
                </div>
            </div>
        }
        startLabel={t('videoCompress.startAll')}
        stopLabel={t('videoCompress.stopAll')}
        onStartAll={(): void => {
            const queue: string[] = tasks
                .filter((task: IMediaInfo): boolean =>
                    task.status !== 'processing' && task.status !== 'paused')
                .map((task: IMediaInfo): string => task.id);

            if (queue.length > 0) dispatch(videoCompressBatchStart(queue));
        }}
        onStopAll={(): void => {
            batch.running.forEach((id: string): void => sendIpcMessage('main:on:task-cancel', id));
            dispatch(videoCompressBatchStop());
        }}
    />;
};

export default VideoCompressTaskListFooter;
