import "./style.scss";
import * as React from "react";
import {useDispatch, useSelector} from "react-redux";
import AddMediaFiles from "../../components/AddMediaFiles";
import DropFiles from "../../components/DropFiles";
import VideoCompressTaskList from "../../components/Task/VideoCompressTaskList";
import VideoCompressTaskListFooter from "../../components/Task/VideoCompressTaskListFooter";
import YExtendTemplate from "../../components/YExtendTemplate";
import {useMainEventListener} from "../../bin/Hooks";
import {sendIpcMessage} from "../../bin/IPC";
import {generateMediaFileId} from "../../utils";
import {RootState} from "../../store";
import {appendCurrentVideoCompressTask, clearCurrentVideoCompressTask} from "../../store/VideoCompressStore";

const VideoCompress: React.FC = (): React.JSX.Element => {
    const dispatch = useDispatch();
    const tasks: IMediaInfo[] = useSelector(
        (state: RootState): IMediaInfo[] => state.videoCompress.currentVideoCompressTask
    );
    const batch = useSelector((state: RootState) => state.videoCompress.videoCompressBatch);
    const compressionRate: number = useSelector(
        (state: RootState): number => state.videoCompress.compressionRate
    );
    const compressionRateRef = React.useRef(compressionRate);

    compressionRateRef.current = compressionRate;

    useMainEventListener<string[]>('window:on:select-media-file', (data: string[]): void => {
        sendIpcMessage('main:on:get-media-info', generateMediaFileId(data));
    });

    useMainEventListener<IMediaInfo[]>('main:on:media-info', (data: IMediaInfo[]): void => {
        const videos: IMediaInfo[] = data.filter((item: IMediaInfo): boolean => item.isVideo);

        if (videos.length > 0) {
            dispatch(appendCurrentVideoCompressTask({
                tasks: videos,
                compressionRate: compressionRateRef.current
            }));
        }
    });

    return (
        <div className="router-view">
            <AddMediaFiles
                showClearAll={tasks.length > 0}
                clearDisabled={batch.status !== 'idle'}
                onClearAll={(): void => {
                    dispatch(clearCurrentVideoCompressTask());
                }}
            />
            <YExtendTemplate show={tasks.length < 1}>
                <DropFiles/>
            </YExtendTemplate>
            <YExtendTemplate show={tasks.length > 0}>
                <VideoCompressTaskList task={tasks}/>
            </YExtendTemplate>
            <YExtendTemplate show={tasks.length > 0}>
                <VideoCompressTaskListFooter/>
            </YExtendTemplate>
        </div>
    );
};

export default VideoCompress;
