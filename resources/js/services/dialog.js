// App-designed alert/confirm for the web app. <DialogHost /> renders the queue.
let listeners = new Set();
let queue = [];
let nextId = 1;

const emit = () => listeners.forEach((l) => l(queue[0] || null));

export function subscribeDialogs(fn) {
    listeners.add(fn);
    fn(queue[0] || null);
    return () => listeners.delete(fn);
}

export function resolveDialog(result) {
    const [current, ...rest] = queue;
    queue = rest;
    emit();
    current?.resolve(result);
}

function push(d) {
    return new Promise((resolve) => {
        queue = [...queue, { ...d, id: nextId++, resolve }];
        emit();
    });
}

function guessTone(text) {
    const t = String(text || '').toLowerCase();
    if (/(fail|could not|cannot|error|invalid|imeshindikana|haikuweza|denied)/.test(t)) return 'error';
    if (/(success|saved|submitted|recorded|imehifadhiwa|completed|sent)/.test(t)) return 'success';
    return 'info';
}

/** Non-blocking designed alert. */
export function alertDialog(message, { title, tone } = {}) {
    const text = message == null ? '' : String(message);
    const t = tone || guessTone(`${title || ''} ${text}`);
    return push({
        kind: 'alert',
        tone: t,
        title: title || (t === 'error' ? 'Something went wrong' : t === 'success' ? 'Done' : 'Notice'),
        message: text,
        confirmText: 'OK',
    });
}

/** Designed confirm; resolves true/false. */
export function confirmDialog(message, { title, confirmText = 'Confirm', cancelText = 'Cancel', danger, details } = {}) {
    const text = String(message || '');
    const isDanger = danger ?? /(delete|remove|cancel|close period|futa)/i.test(text);
    return push({
        kind: 'confirm',
        tone: isDanger ? 'danger' : 'confirm',
        title: title || (isDanger ? 'Are you sure?' : 'Please confirm'),
        message: text,
        confirmText: isDanger && confirmText === 'Confirm' ? 'Yes, continue' : confirmText,
        cancelText,
        details,
    });
}

/** Route legacy window.alert calls through the designed dialog. */
export function installAlertOverride() {
    if (typeof window === 'undefined' || window.__mtaiAlertInstalled) return;
    window.__mtaiAlertInstalled = true;
    window.alert = (msg) => { alertDialog(msg); };
}
