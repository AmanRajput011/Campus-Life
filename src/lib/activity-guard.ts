import { getActiveMutationsCount } from './api.ts';

const customBusyReasons = new Set<string>();
let dirtyFormElement: HTMLElement | null = null;
let initialized = false;

function isPassiveControl(target: HTMLElement): boolean {
  if (target.closest('[data-ignore-auto-reload-guard="true"]')) {
    return true;
  }
  if (target instanceof HTMLInputElement) {
    const t = target.type;
    if (
      t === 'search' ||
      t === 'button' ||
      t === 'submit' ||
      t === 'reset' ||
      t === 'checkbox' ||
      t === 'radio' ||
      target.getAttribute('role') === 'searchbox'
    ) {
      return true;
    }
  }
  // Ignore standalone filter dropdowns/inputs outside an actual <form>
  if (!target.closest('form') && !(target instanceof HTMLInputElement && target.type === 'file')) {
    return true;
  }
  return false;
}

function handleUserFormInput(event: Event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  ) {
    if (isPassiveControl(target)) {
      return;
    }
    dirtyFormElement = target.closest('form') || target;
  }
}

function handleFormResetOrSubmit() {
  // Small delay allows any in-flight mutation counter to increment first
  window.setTimeout(() => {
    if (getActiveMutationsCount() === 0) {
      dirtyFormElement = null;
    }
  }, 800);
}

export function initActivityGuardListeners(): () => void {
  if (typeof document === 'undefined' || initialized) {
    return () => {};
  }
  initialized = true;
  document.addEventListener('input', handleUserFormInput, true);
  document.addEventListener('change', handleUserFormInput, true);
  document.addEventListener('submit', handleFormResetOrSubmit, true);
  document.addEventListener('reset', handleFormResetOrSubmit, true);

  return () => {
    document.removeEventListener('input', handleUserFormInput, true);
    document.removeEventListener('change', handleUserFormInput, true);
    document.removeEventListener('submit', handleFormResetOrSubmit, true);
    document.removeEventListener('reset', handleFormResetOrSubmit, true);
    dirtyFormElement = null;
    initialized = false;
  };
}

export function markAppBusy(reason: string): () => void {
  customBusyReasons.add(reason);
  return () => {
    customBusyReasons.delete(reason);
  };
}

export function getBusyReason(): string | null {
  if (getActiveMutationsCount() > 0) {
    return 'Saving your upload or changes';
  }
  if (customBusyReasons.size > 0) {
    return Array.from(customBusyReasons)[0] || 'Completing an active task';
  }
  if (typeof document === 'undefined') return null;

  // Block reload if a file input has files staged for upload
  const fileInputs = document.querySelectorAll<HTMLInputElement>('input[type="file"]');
  for (const input of fileInputs) {
    if (input.files && input.files.length > 0) {
      return 'File upload in progress';
    }
  }

  // Block reload if any modal/dialog explicitly opts out
  if (document.querySelector('[data-prevent-auto-reload="true"]')) {
    return 'Finishing an active dialog';
  }

  // Block reload if the user is actively typing in a form field
  const active = document.activeElement;
  if (
    active instanceof HTMLTextAreaElement ||
    (active instanceof HTMLInputElement &&
      active.type !== 'search' &&
      active.type !== 'button' &&
      active.type !== 'submit' &&
      active.type !== 'checkbox' &&
      active.type !== 'radio') ||
    (active instanceof HTMLElement && active.isContentEditable)
  ) {
    if (!active.closest('[data-ignore-auto-reload-guard="true"]')) {
      return 'Typing in a form field';
    }
  }

  // Automatically clear stale dirty state once the form modal/page unmounts
  if (dirtyFormElement && !dirtyFormElement.isConnected) {
    dirtyFormElement = null;
  }

  if (dirtyFormElement) {
    return 'Unsaved form changes detected';
  }

  return null;
}

export function isSafeToAutoReload(): boolean {
  return getBusyReason() === null;
}
