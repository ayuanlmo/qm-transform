import React, {useEffect} from "react";
import {Select, Text} from "@fluentui/react-components";
import {useTranslation} from "react-i18next";
import {useDispatch, useSelector} from "react-redux";
import {sendIpcMessage} from "../../bin/IPC";
import {useMainEventListener} from "../../bin/Hooks";
import {RootState} from "../../store";
import {
    audioExtractionBatchMarkRunning,
    audioExtractionBatchReset,
    audioExtractionBatchStart,
    audioExtractionBatchStop,
    audioExtractionBatchTaskFinished,
    IAudioExtractionBatchState,
    updateCurrentAudioExtractionTaskItem
} from "../../store/AudioExtractionStore";
import {getFormatChangePatch, resolveEffectiveCodec} from "../../const/mediaOptions";
import {AUDIO_CODEC_ALIAS, getEffectiveAudioCodec} from "../../../bin/MediaTypes";
import {audioCodecOptions, audioFormatType, IFormatType} from "../../const/formatType";
import BaseTaskListFooter from "./BaseTaskListFooter";
import TaskFormats from "./TaskFormats";

const sourceAudioCodec = (media: IMediaInfo): string =>
    media.mediaInfo?.streams?.find((stream): boolean => stream.codec_type === 'audio')?.codec_name ?? '';

const normalizeCodecName = (codec?: string): string => (codec ? AUDIO_CODEC_ALIAS[codec] ?? codec : '').toLowerCase();

const AudioExtractionTaskListFooter: React.FC = (): React.JSX.Element => {
    const {t} = useTranslation();
    const dispatch = useDispatch();
    const tasks: IMediaInfo[] = useSelector(
        (state: RootState): IMediaInfo[] => state.audioExtraction.currentAudioExtractionTask
    );
    const batch: IAudioExtractionBatchState = useSelector(
        (state: RootState): IAudioExtractionBatchState => state.audioExtraction.audioExtractionBatch
    );
    const parallelTasks: number = useSelector(
        (state: RootState): number => state.app.currentSettingConfig.output.parallelTasks || 1
    );
    const hasTask: boolean = tasks.length > 0;

    // 批量参数只作用于非无损任务：无损任务的目标容器/编码器由源编码决定
    const batchTargets: IMediaInfo[] = tasks.filter((task: IMediaInfo): boolean => task.lossless !== true);

    const unifiedFormat: string | undefined = React.useMemo((): string | undefined => {
        if (!hasTask) return undefined;

        const first: string = tasks[0].optFormat;
        const allSame: boolean = tasks.every((task: IMediaInfo): boolean => task.optFormat === first);

        return allSame ? first : undefined;
    }, [tasks, hasTask]);

    const codecOptions = React.useMemo((): typeof audioCodecOptions => {
        const currentFormat: IFormatType | undefined = audioFormatType.find(
            (item: IFormatType): boolean => item.name === unifiedFormat
        );
        const allowed: string[] | undefined = currentFormat?.supportedCodecs;

        return allowed
            ? audioCodecOptions.filter((opt): boolean => allowed.includes(opt.value))
            : audioCodecOptions;
    }, [unifiedFormat]);

    const unifiedCodec: string | undefined = React.useMemo((): string | undefined => {
        if (!hasTask) return undefined;

        const allowedValues: string[] = audioCodecOptions.map((opt): string => opt.value);
        const effectiveOf = (task: IMediaInfo): string | undefined =>
            resolveEffectiveCodec(task.optFormat, 'audio', task.audioParams?.codec, allowedValues);
        const first: string | undefined = effectiveOf(tasks[0]);
        const allSame: boolean = tasks.every((task: IMediaInfo): boolean => effectiveOf(task) === first);

        return allSame ? first : undefined;
    }, [tasks, hasTask]);

    // 全部任务都会流拷贝时提示"将无损输出"
    const allCopy: boolean = hasTask && tasks.every((task: IMediaInfo): boolean =>
        task.lossless === true ||
        normalizeCodecName(getEffectiveAudioCodec(task.optFormat, 'audio', task.audioParams?.codec)) ===
        normalizeCodecName(sourceAudioCodec(task))
    );

    const handleBatchFormatChange = (formatName: string): void => {
        batchTargets.forEach((task: IMediaInfo): void => {
            dispatch(updateCurrentAudioExtractionTaskItem({
                id: task.id,
                changes: getFormatChangePatch(formatName, 'audio', task)
            }));
        });
    };

    const handleBatchCodecChange = (codec: string): void => {
        batchTargets.forEach((task: IMediaInfo): void => {
            dispatch(updateCurrentAudioExtractionTaskItem({
                id: task.id,
                changes: {
                    audioParams: {
                        ...task.audioParams,
                        codec: getEffectiveAudioCodec(task.optFormat, 'audio', codec)
                    }
                }
            }));
        });
    };

    useMainEventListener<{ id: string }>('main:on:task-end', ({id}: { id: string }): void => {
        dispatch(audioExtractionBatchTaskFinished(id));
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

        if (tasksToStart.length < 1) {
            if (batch.running.length === 0 && batch.queue.length === 0)
                dispatch(audioExtractionBatchReset());
            return;
        }

        tasksToStart.forEach((task: IMediaInfo): void => {
            sendIpcMessage('main:on:task-create:audio-extract', {
                ...task,
                status: 'processing',
                progress: task.progress ?? 0
            });
            dispatch(updateCurrentAudioExtractionTaskItem({
                id: task.id,
                changes: {status: 'processing', progress: task.progress ?? 0}
            }));
        });
        dispatch(audioExtractionBatchMarkRunning(tasksToStart.map((task: IMediaInfo): string => task.id)));
    }, [batch, tasks, parallelTasks, dispatch]);

    return <BaseTaskListFooter
        batch={batch}
        surface={
            <div className={'app_flex_box'}>
                <div className={'task-list-footer-item'}>
                    <span>{t('mediaFile.outPutFormat')}：</span>
                    <TaskFormats
                        type={'audio'}
                        value={unifiedFormat}
                        disabled={!hasTask}
                        onChange={(format): void => {
                            handleBatchFormatChange(format.name);
                        }}
                    />
                </div>
                <div className={'task-list-footer-item'}>
                    <span>{t('mediaFile.audioCode')}：</span>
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
                    {
                        allCopy && <Text size={200}>{t('audioExtraction.losslessHint')}</Text>
                    }
                </div>
            </div>
        }
        startLabel={t('audioExtraction.startAll')}
        stopLabel={t('audioExtraction.stopAll')}
        onStartAll={(): void => {
            const queue: string[] = tasks
                .filter((task: IMediaInfo): boolean =>
                    task.status !== 'processing' && task.status !== 'paused')
                .map((task: IMediaInfo): string => task.id);

            if (queue.length > 0) dispatch(audioExtractionBatchStart(queue));
        }}
        onStopAll={(): void => {
            batch.running.forEach((id: string): void => sendIpcMessage('main:on:task-cancel', id));
            dispatch(audioExtractionBatchStop());
        }}
    />;
};

export default AudioExtractionTaskListFooter;
