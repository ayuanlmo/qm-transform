import * as React from "react";
import {Toaster, useId, useToastController} from "@fluentui/react-components";
import {useTranslation} from "react-i18next";
import {useDispatch, useSelector} from "react-redux";
import AddMediaFiles from "../../components/AddMediaFiles";
import DropFiles from "../../components/DropFiles";
import AudioExtractionTaskList from "../../components/Task/AudioExtractionTaskList";
import AudioExtractionTaskListFooter from "../../components/Task/AudioExtractionTaskListFooter";
import YExtendTemplate from "../../components/YExtendTemplate";
import Toast from "../../components/FluentTemplates/Toast";
import {useMainEventListener} from "../../bin/Hooks";
import {sendIpcMessage} from "../../bin/IPC";
import {generateMediaFileId} from "../../utils";
import {RootState} from "../../store";
import {appendCurrentAudioExtractionTask, clearCurrentAudioExtractionTask} from "../../store/AudioExtractionStore";

const AudioExtraction: React.FC = (): React.JSX.Element => {
    const {t} = useTranslation();
    const dispatch = useDispatch();
    const tasks: IMediaInfo[] = useSelector(
        (state: RootState): IMediaInfo[] => state.audioExtraction.currentAudioExtractionTask
    );
    const batch = useSelector((state: RootState) => state.audioExtraction.audioExtractionBatch);
    const toasterId: string = useId('audio-extraction-toaster');
    const {dispatchToast} = useToastController(toasterId);

    const notify = (title: string, surface: string = ''): void => {
        dispatchToast(
            <Toast title={title} surface={surface}/>,
            {toastId: `audio-extraction-${title}`, intent: 'warning'}
        );
    };

    useMainEventListener<string[]>('window:on:select-media-file', (data: string[]): void => {
        // 封面一律用音频波形（音频提取页关注的是音轨）
        sendIpcMessage('main:on:get-media-info', generateMediaFileId(data, 'waveform'));
    });

    useMainEventListener<IMediaInfo[]>('main:on:media-info', (data: IMediaInfo[]): void => {
        const accepted: IMediaInfo[] = [];
        let hasNonVideo: boolean = false;

        data.forEach((item: IMediaInfo): void => {
            if (!item.isVideo) {
                hasNonVideo = true;
                return;
            }

            const hasAudio: boolean = (item.mediaInfo?.streams ?? []).some(
                (stream): boolean => stream.codec_type === 'audio'
            );

            if (hasAudio) {
                accepted.push(item);
                return;
            }

            // 无音频轨的视频不进任务列表，逐个提示
            notify(t('audioExtraction.noAudioTrack', {name: item.baseName}), item.fullPath);
        });

        if (hasNonVideo) notify(t('audioExtraction.notVideo'));

        if (accepted.length > 0)
            dispatch(appendCurrentAudioExtractionTask(accepted));
    });

    return (
        <div className="router-view">
            <Toaster toasterId={toasterId} position="top-end"/>
            <AddMediaFiles
                showClearAll={tasks.length > 0}
                clearDisabled={batch.status !== 'idle'}
                onClearAll={(): void => {
                    dispatch(clearCurrentAudioExtractionTask());
                }}
            />
            <YExtendTemplate show={tasks.length < 1}>
                <DropFiles/>
            </YExtendTemplate>
            <YExtendTemplate show={tasks.length > 0}>
                <AudioExtractionTaskList task={tasks}/>
            </YExtendTemplate>
            <YExtendTemplate show={tasks.length > 0}>
                <AudioExtractionTaskListFooter/>
            </YExtendTemplate>
        </div>
    );
};

export default AudioExtraction;
