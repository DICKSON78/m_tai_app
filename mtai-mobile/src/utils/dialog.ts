import { useDialogStore, type DialogDetail, type DialogTone } from '../store/dialogStore';
import type { MaterialIcons } from '@expo/vector-icons';

/**
 * App-designed dialogs on every platform (web and native) via <DialogHost />.
 * No browser window.alert/confirm and no native Alert.
 */
function guessTone(title: string): DialogTone {
  const t = title.toLowerCase();
  if (/(could not|failed|error|not accepted|invalid|denied|unable)/.test(t)) return 'error';
  if (/(saved|sent|done|completed|confirmed|verified|received|accepted|chosen|updated|recorded|success)/.test(t)) return 'success';
  if (/(required|warning|missing|choose|nothing)/.test(t)) return 'warning';
  return 'info';
}

export interface MessageOptions {
  tone?: DialogTone;
  icon?: keyof typeof MaterialIcons.glyphMap;
  details?: DialogDetail[];
  buttonText?: string;
}

export function showMessage(title: string, message?: string, onClose?: () => void, opts: MessageOptions = {}): void {
  useDialogStore.getState().push({
    title,
    message,
    tone: opts.tone ?? guessTone(title),
    icon: opts.icon,
    details: opts.details,
    confirmText: opts.buttonText ?? 'OK',
    onConfirm: onClose,
    onCancel: onClose,
  });
}

export interface ConfirmOptions {
  icon?: keyof typeof MaterialIcons.glyphMap;
  details?: DialogDetail[];
  cancelText?: string;
  onCancel?: () => void;
}

export function confirmAction(
  title: string,
  message: string,
  onConfirm: () => void,
  confirmText = 'Confirm',
  destructive = false,
  opts: ConfirmOptions = {},
): void {
  useDialogStore.getState().push({
    title,
    message,
    tone: destructive ? 'danger' : 'confirm',
    icon: opts.icon,
    details: opts.details,
    confirmText,
    cancelText: opts.cancelText ?? 'Cancel',
    onConfirm,
    onCancel: opts.onCancel,
  });
}

/** Promise form, handy inside async handlers. */
export function confirmAsync(title: string, message: string, confirmText = 'Confirm', destructive = false, opts: ConfirmOptions = {}): Promise<boolean> {
  return new Promise((resolve) =>
    confirmAction(title, message, () => resolve(true), confirmText, destructive, { ...opts, onCancel: () => resolve(false) }),
  );
}

type AlertButton = { text?: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };

/** Drop-in replacement for Alert.alert(title, message, buttons) using the app dialog. */
export function appAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  if (!buttons || buttons.length <= 1) {
    showMessage(title, message, buttons?.[0]?.onPress, buttons?.[0]?.text ? { buttonText: buttons[0].text } : {});
    return;
  }
  const cancel = buttons.find((b) => b.style === 'cancel') ?? buttons[0];
  const action = buttons.find((b) => b !== cancel) ?? buttons[buttons.length - 1];
  confirmAction(title, message ?? '', () => action.onPress?.(), action.text ?? 'OK', action.style === 'destructive', {
    cancelText: cancel.text ?? 'Cancel',
    onCancel: cancel.onPress,
  });
}
