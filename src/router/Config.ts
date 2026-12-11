import type {ComponentType, LazyExoticComponent} from "react";
import {lazy} from "react";

export interface IRouterItem {
    name: string;
    path: string;
    icon: string;
    template: LazyExoticComponent<ComponentType>;
}

export default [
    {
        name: 'menu.videoTransform',
        path: '/',
        icon: '/react-app-static/ico/video-transform.svg',
        template: lazy(async () => ({default: (await import("../views/VideoTransform")).default}))
    },
    {
        name: 'menu.audioTransform',
        path: '/audio-transform',
        icon: '/react-app-static/ico/audio-transform.svg',
        template: lazy(async () => ({default: (await import("../views/AudioTransform")).default}))
    },
    {
        name: 'menu.audioExtraction',
        path: '/audio-extraction',
        icon: '/react-app-static/ico/audio-extraction.svg',
        template: lazy(async () => ({default: (await import("../views/AudioExtraction")).default}))
    },
    {
        name: 'menu.videoConcat',
        path: '/video-concat',
        icon: '/react-app-static/ico/vide-concat.svg',
        template: lazy(async () => ({default: (await import("../views/VideoConcat")).default}))
    },
    {
        name: 'menu.videoCompress',
        path: '/video-compress',
        icon: '/react-app-static/ico/video-compress.svg',
        template: lazy(async () => ({default: (await import("../views/VideoCompress")).default}))
    }
] satisfies IRouterItem[];
