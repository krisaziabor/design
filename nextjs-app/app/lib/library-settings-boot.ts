/** Shared with the client settings store; kept here so the server layout can import it. */
export const SETTINGS_KEY = 'library:settings';

/**
 * Bumped when the default font changes, so a font saved under an older default is
 * ignored once and the new default applies. (2 = hybrid became the default.)
 */
export const FONT_VERSION = 2;
export const DEFAULT_FONT = 'hybrid';

/** Inline script for <head>: sets data-font before first paint so there's no font flash. */
export const SETTINGS_BOOT_SCRIPT = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_KEY,
)})||'{}');if(s.fontV===${FONT_VERSION}&&s.font)document.documentElement.dataset.font=s.font}catch(e){}`;
