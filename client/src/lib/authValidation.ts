export const MIN_PASSWORD_LENGTH = 6;

/** Validates minimum password length shared across sign-up and reset-password forms. */
export function validateNewPassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

/** Validates login and sign-up form fields consistently. */
export function validateAuthForm(
  mode: 'login' | 'register',
  name: string,
  email: string,
  password: string
): string | null {
  if (mode === 'register' && !name.trim()) {
    return 'Name is required.';
  }
  if (!email.trim()) {
    return 'Email is required.';
  }
  if (mode === 'register') {
    return validateNewPassword(password);
  }
  if (!password) {
    return 'Password is required.';
  }
  return null;
}
