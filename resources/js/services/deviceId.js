// Stable random id for this browser, so the server remembers devices that already passed a login code.
const KEY = 'mtai_device_id';

export function getDeviceId() {
    try {
        let id = localStorage.getItem(KEY);
        if (!id) {
            const bytes = new Uint8Array(16);
            window.crypto.getRandomValues(bytes);
            id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
            localStorage.setItem(KEY, id);
        }
        return id;
    } catch {
        return undefined;
    }
}
