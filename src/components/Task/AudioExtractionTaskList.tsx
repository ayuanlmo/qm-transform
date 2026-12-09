import * as React from "react";
import {List} from "@fluentui/react-components";
import AudioExtractionTaskItem from "./AudioExtractionTaskItem";

export interface ITaskListProps {
    task: IMediaInfo[];
}

const AudioExtractionTaskList: React.FC<ITaskListProps> = ({task}: ITaskListProps): React.JSX.Element => {
    return (
        <div style={{width: '100%'}}>
            <div className="task-list">
                {
                    task.map((item: IMediaInfo): React.JSX.Element =>
                        <List key={item.id}>
                            <AudioExtractionTaskItem data={item}/>
                        </List>
                    )
                }
            </div>
        </div>
    );
};

export default AudioExtractionTaskList;
