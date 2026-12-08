/** Shared with the client theme store; kept here so the server layout can import it. */
export const THEME_KEY = 'library:theme';

/** Inline script for <head>: sets the .dark class before first paint so there's no flash. */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(
  THEME_KEY,
)});if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;
