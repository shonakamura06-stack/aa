/**
 * Reglas de contraseña del lado del cliente.
 *
 * Supabase hoy acepta 6 caracteres (el mínimo del panel sigue en 6), así que la
 * app exige 8 aquí y además rechaza las contraseñas que todo el mundo usa. No
 * se envía nada a terceros: la lista vive en este archivo, sin llamadas de red.
 *
 * Para que el servidor también lo exija: Supabase → Authentication → Sign In /
 * Providers → Email → "Minimum password length" = 8 y "Leaked password
 * protection" ON.
 */
const WEAK_PASSWORDS = new Set([
  '12345678', '123456789', '1234567890', '12345678910', '0123456789', '87654321',
  'password', 'password1', 'password12', 'password123', 'contrasena', 'contraseña',
  'qwertyui', 'qwerty123', 'qwerty12', 'asdfghjk', 'zxcvbnm1', '1q2w3e4r', '1q2w3e4r5t',
  'iloveyou', 'princess', 'sunshine', 'football', 'baseball', 'superman', 'batman123',
  'welcome1', 'welcome123', 'admin123', 'administrador', 'letmein1', 'master123',
  'abc12345', 'abcd1234', 'a1b2c3d4', 'passw0rd', 'p@ssw0rd', 'p@ssword1',
  'fechaya1', 'fechaya123', 'junte123', 'juntes123', 'fechaya2026', 'juntada1',
  'asado123', 'cumple123', 'amigos123', 'familia1', 'bolivia1', 'santacruz',
  'teamo123', 'amor1234', 'hola1234', 'monito123', 'perrito1', 'gatito12',
]);

function onlyOneCharacterRepeated(value: string): boolean {
  return /^(.)\1+$/.test(value);
}

function isSequential(value: string): boolean {
  const lower = value.toLowerCase();
  const sequences = ['0123456789', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl'];
  return sequences.some((seq) => seq.includes(lower) || [...seq].reverse().join('').includes(lower));
}

export interface PasswordContext {
  email?: string;
  displayName?: string;
}

/** Devuelve el mensaje de error, o `null` si la contraseña está bien. */
export function validatePassword(password: string, context: PasswordContext = {}): string | null {
  const value = password.trim();

  if (value.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (value.length > 72) return 'La contraseña no puede pasar de 72 caracteres.';

  const lower = value.toLowerCase();
  if (WEAK_PASSWORDS.has(lower)) {
    return 'Esa contraseña es de las más usadas del mundo. Elige otra distinta.';
  }
  if (onlyOneCharacterRepeated(lower) || isSequential(lower)) {
    return 'Evita contraseñas como “11111111” o “12345678”.';
  }

  const emailLocal = (context.email ?? '').split('@')[0]?.toLowerCase().trim();
  if (emailLocal && emailLocal.length >= 3 && lower.includes(emailLocal)) {
    return 'La contraseña no puede contener tu correo.';
  }

  const name = (context.displayName ?? '').toLowerCase().trim();
  if (name.length >= 3 && lower.includes(name)) {
    return 'La contraseña no puede contener tu nombre.';
  }

  return null;
}
