/**
 * The page opens like a scene: the designs settle in one after another from the top, then
 * the welcome line, then the signature. In ms from the page loading. The form is there from
 * the start, so none of it is waited for. A shared collection has a button in place of the
 * form, and that comes last, as the signature's underline finishes.
 */
export const OPENING = { firstDesign: 100, between: 60, welcome: 950, signature: 850, button: 2150 };
