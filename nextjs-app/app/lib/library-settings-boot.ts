/** Shared with the client settings store; kept here so the server layout can import it. */
export const SETTINGS_KEY = 'library:settings';

/** Inline script for <head>: sets data-font before first paint so there's no font flash. */
export const SETTINGS_BOOT_SCRIPT = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_KEY,
)})||'{}');if(s.font==='sans'||s.font==='hybrid')document.documentElement.dataset.font=s.font}catch(e){}`;
