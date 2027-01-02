export const EMAIL_HELP = "Enter a valid email address";

/**
 * Both the form and the server use this. It needs only plain letters, because Resend
 * refuses others, and a dot in the part after the @.
 */
export const isEmail = (value: string) =>
  value.length <= 254 &&
  /^[a-z0-9_'+-]+(\.[a-z0-9_'+-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(
    value,
  );
