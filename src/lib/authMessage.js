// What a person reads when logging in, signing up or changing a password does not work.

export const NO_CONNECTION = "Could not reach NIRMAAN. Your password is not the problem. Check your internet, switch off any ad blocker for this site, and try again.";

/** True when no answer came at all: no internet, or something on the device blocked the request. @param {any} error */
export const noAnswer = (error) => !!error && !error.code && (!error.status || error.name === "TypeError" || /failed to fetch|load failed|networkerror/i.test(String(error.message)));

/** @param {any} error from supabase.auth @returns {string} */
export function authMessage(error) {
  if (noAnswer(error)) return NO_CONNECTION;
  switch (error?.code) {
    case "invalid_credentials": return "Wrong email or password.";
    case "email_not_confirmed": return "Please confirm your email address first: open the link we sent you. Look in the spam folder too.";
    case "user_already_exists":
    case "email_exists": return "There is already an account with this email. Log in instead.";
    case "email_address_invalid": return "Please check your email address.";
    case "same_password": return "Choose a password you have not used before.";
  }
  if (error?.status === 429) return "Too many tries. Please wait a few minutes, then try again.";
  if (error?.status >= 500) return "NIRMAAN is not answering right now. Please try again in a minute.";
  return error?.message || "That did not work. Please try again.";
}
