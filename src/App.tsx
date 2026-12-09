import {FluentProvider} from "@fluentui/react-components";
import * as React from "react";
import {useEffect} from "react";
import {useMainEventListener, useTheme} from "./bin/Hooks";
import {useDispatch, useSelector} from "react-redux";
import {RootState} from "./store";
import MainApp from "./App.main";
import "./lib/Theme";
import {appDarkTheme, appLightTheme} from "./lib/Theme";
import {generateMediaFileId} from "./utils";
import {qm} from "./utils/Global";
import {sendIpcMessage} from "./bin/IPC";
import {setAppVersion} from "./store/AppStore";

/** Whether any task is in progress (processing or paused) */
const hasTaskInProgressSelector = (state: RootState): boolean => {
    const atProcessing: boolean = state.att.currentATTask.some(
        (t: IMediaInfo) => t.status === 'processing' || t.status === 'paused'
    );
    const vtProcessing: boolean = state.vtt.currentVTTask.some(
        (t: IMediaInfo) => t.status === 'processing' || t.status === 'paused'
    );
    const compressProcessing: boolean = state.videoCompress.currentVideoCompressTask.some(
        (t: IMediaInfo) => t.status === 'processing' || t.status === 'paused'
    );
    const extractionProcessing: boolean = state.audioExtraction.currentAudioExtractionTask.some(
        (t: IMediaInfo) => t.status === 'processing' || t.status === 'paused'
    );

    return atProcessing || vtProcessing || compressProcessing || extractionProcessing;
};

const App: React.FC = (): React.JSX.Element => {
    const {theme: {appearance}} = useSelector((state: RootState) => state.app.currentSettingConfig);
    const hasTaskInProgress = useSelector(hasTaskInProgressSelector);
    const theme = useTheme(appearance === 'auto', appearance);
    const dispatch = useDispatch();

    useMainEventListener<string>('main:on:get-app-version', (version: string): void => {
        dispatch(setAppVersion(version));
    });

    useEffect((): void => {
        sendIpcMessage('main:on:get-app-version');
    }, []);

    useEffect(() => qm.files.onDrop((paths: string[]): void => {
        if (paths.length > 0)
            sendIpcMessage('main:on:get-media-info', generateMediaFileId(paths));
    }), []);

    // Auto-enable prevent low power mode when any task is in progress, disable when all tasks complete
    useEffect((): void => {
        sendIpcMessage('window:on:open-pas', hasTaskInProgress);
    }, [hasTaskInProgress]);

    return (
        <FluentProvider theme={theme === 'dark' ? appDarkTheme : appLightTheme}>
            <MainApp/>
        </FluentProvider>
    );
};

export default App;
