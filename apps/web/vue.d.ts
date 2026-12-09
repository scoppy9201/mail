declare module '*.vue' {
    import type { Component } from 'vue';

    const component: Component;
    export default component;
}

declare module '*.png' {
    const url: string;
    export default url;
}

declare module '*.md' {
    const text: string;
    export default text;
}
