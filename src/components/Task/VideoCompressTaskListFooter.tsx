import React, {useEffect} from "react";
import {Label, Slider, Text} from "@fluentui/react-components";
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
