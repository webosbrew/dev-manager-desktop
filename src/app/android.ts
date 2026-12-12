import {type} from '@tauri-apps/plugin-os';

export function isAndroid(): boolean {
    return '__TAURI_OS_PLUGIN_INTERNALS__' in window && type() === 'android';
}

export function failureMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// Only use this for reads. Never retry a write whose result is unknown.
export async function androidRead<T>(request: Promise<T>, ms = 30000): Promise<T> {
    if (!isAndroid()) return request;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([request, new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('TV timed out. Check Wi-Fi and local network access, then retry.')), ms);
        })]);
    } finally {
        clearTimeout(timer);
    }
}
