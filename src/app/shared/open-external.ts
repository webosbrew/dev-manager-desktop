import {invoke} from '@tauri-apps/api/core';

/**
 * Opens a web link in the system browser.
 *
 * Uses the app's own `external-link` command, which works on Android too. The
 * shell plugin's JS `open()` spawns a desktop program and fails there.
 * Never rejects: if the link can't be opened, it falls back to the webview.
 */
export async function openExternal(url: string): Promise<void> {
    try {
        await invoke('plugin:external-link|open_url', {url});
    } catch (e) {
        console.warn('Failed to open external link', url, e);
        window.open(url, '_blank');
    }
}
