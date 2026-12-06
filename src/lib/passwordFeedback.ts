/**
 * Mensaje en vivo debajo del campo de contraseña.
 *
 * Existe para que la persona sepa qué falta **mientras escribe** y no solo al
 * enviar el formulario: antes no había ninguna señal hasta el submit, así que
 * una contraseña corta o débil parecía aceptada.
 *
 * Reglas:
 *  - campo vacío: nada hasta salir del campo; después, "escribe una contraseña";
 *  - menos de 8: mientras escribe, cuenta cuántos faltan (tono neutro); al salir
 *    del campo, error;
 *  - 8 o más: en "entrar" no se juzga la calidad (la cuenta ya existe); en
 *    "crear cuenta" se aplica `validatePassword` y se marca en verde si pasa.
 */
import { validatePassword, type PasswordContext } from './passwordPolicy';

export const MIN_PASSWORD_LENGTH = 8;

export type PasswordTone = 'hint' | 'error' | 'ok';

export interface PasswordFeedback {
  tone: PasswordTone;
  message: string;
}

interface PasswordFeedbackInput {
  value: string;
  touched: boolean;
  mode: 'login' | 'signup' | string;
  context?: PasswordContext;
}

export function passwordFeedback({
  value,
  touched,
  mode,
  context = {},
}: PasswordFeedbackInput): PasswordFeedback | null {
  const password = value ?? '';

  if (password.length === 0) {
    return touched ? { tone: 'error', message: 'Escribe una contraseña.' } : null;
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    const missing = MIN_PASSWORD_LENGTH - password.length;
    const message = `Faltan ${missing} ${missing === 1 ? 'carácter' : 'caracteres'} para el mínimo de ${MIN_PASSWORD_LENGTH}.`;
    return { tone: touched ? 'error' : 'hint', message };
  }

  // Al entrar no se juzga la calidad: la contraseña ya existe en Supabase.
  if (mode !== 'signup') {
    return null;
  }

  const problem = validatePassword(password, context);
  if (problem) return { tone: 'error', message: problem };

  return { tone: 'ok', message: 'Contraseña válida.' };
}
