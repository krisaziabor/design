/** The visitor's cookies, set by a test with `visitor.cookies`. */
export const visitor = { cookies: {} };
export const cookies = async () => ({
  get: (name) => (name in visitor.cookies ? { name, value: visitor.cookies[name] } : undefined),
  set() {},
  delete() {},
});
export const headers = async () => new Headers();
export const draftMode = async () => ({ isEnabled: false, enable() {}, disable() {} });
