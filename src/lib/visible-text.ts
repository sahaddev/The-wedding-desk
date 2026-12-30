// Anything other than spaces, control characters and characters that show nothing, such
// as a zero-width space. The blank Braille pattern also looks empty.
const VISIBLE = /[^\s\p{Z}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/u;

/**
 * `trim()` leaves invisible characters in, so it can't tell when text looks empty.
 * They aren't removed, because Indian scripts and emoji use some of them inside words.
 */
export const hasVisibleText = (value: string) => VISIBLE.test(value);
