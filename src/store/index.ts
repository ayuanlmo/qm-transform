import {configureStore} from '@reduxjs/toolkit';
import AppStore, {configPersistenceMiddleware} from "./AppStore";
import VTTStore from "./VTTStore";
import ATTStore from "./ATTStore";
import VideoConcatStore from "./VideoConcatStore";
import VideoCompressStore from "./VideoCompressStore";
import AudioExtractionStore from "./AudioExtractionStore";

const store = configureStore({
    reducer: {
        app: AppStore,
        vtt: VTTStore,
        att: ATTStore,
        videoConcat: VideoConcatStore,
        videoCompress: VideoCompressStore,
        audioExtraction: AudioExtractionStore
    },
    middleware: (getDefault) =>
        getDefault().prepend(configPersistenceMiddleware.middleware)
});

export default store;
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
