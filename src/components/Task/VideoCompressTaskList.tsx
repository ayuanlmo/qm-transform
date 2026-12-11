import * as React from "react";
import {List} from "@fluentui/react-components";
import VideoCompressTaskItem from "./VideoCompressTaskItem";
import TaskOptions from "./TaskOptions";

export interface VideoCompressTaskListProps {
    task: IMediaInfo[];
}

const VideoCompressTaskList: React.FC<VideoCompressTaskListProps> = ({task}: VideoCompressTaskListProps): React.JSX.Element =>
    <div style={{width: '100%'}}>
        <div className="video-compress-task-list">
            <div className="task-list">
                {
                    task.map((item: IMediaInfo): React.JSX.Element =>
                        <List key={item.id}>
                            <VideoCompressTaskItem data={item}/>
                        </List>
                    )
                }
            </div>
        </div>
        <TaskOptions/>
    </div>

;

export default VideoCompressTaskList;
