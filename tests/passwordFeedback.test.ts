import { describe, expect, it } from 'vitest';
import { passwordFeedback } from '../src/lib/passwordFeedback';

describe('passwordFeedback', () => {
  it('no molesta con el campo vacío recién abierto', () => {
    expect(passwordFeedback({ value: '', touched: false, mode: 'signup' })).toBeNull();
  });

  it('avisa al salir del campo sin escribir nada', () => {
    expect(passwordFeedback({ value: '', touched: true, mode: 'signup' })?.tone).toBe('error');
  });

  it('cuenta en vivo los caracteres que faltan, en tono neutro', () => {
    const f = passwordFeedback({ value: '12345678'.slice(0, 5), touched: false, mode: 'signup' });
    expect(f).toEqual({ tone: 'hint', message: 'Faltan 3 caracteres para el mínimo de 8.' });
  });

  it('al salir del campo, lo corto pasa a error', () => {
    const f = passwordFeedback({ value: '123456', touched: true, mode: 'signup' });
    expect(f?.tone).toBe('error');
  });

  it('singular cuando falta uno solo', () => {
    const f = passwordFeedback({ value: '1234567', touched: false, mode: 'signup' });
    expect(f).toEqual({ tone: 'hint', message: 'Faltan 1 carácter para el mínimo de 8.' });
  });

  it('rechaza contraseñas de la lista negra al crear cuenta', () => {
    const f = passwordFeedback({ value: '12345678', touched: false, mode: 'signup' });
    expect(f?.tone).toBe('error');
    expect(f?.message).toMatch(/11111111|más usadas/);
  });

  it('rechaza secuencias y marcas el nombre/correo', () => {
    expect(passwordFeedback({ value: 'abcdefghij', touched: true, mode: 'signup' })?.tone).toBe('error');
    expect(
      passwordFeedback({
        value: 'soyana2026!',
        touched: true,
        mode: 'signup',
        context: { displayName: 'Ana' },
      })?.message,
    ).toMatch(/nombre/);
  });

  it('marca en verde una contraseña que sí cumple', () => {
    const f = passwordFeedback({ value: 'terracota-2026', touched: true, mode: 'signup' });
    expect(f).toEqual({ tone: 'ok', message: 'Contraseña válida.' });
  });

  it('al entrar no juzga la calidad, solo el largo', () => {
    expect(passwordFeedback({ value: '12345678', touched: true, mode: 'login' })).toBeNull();
    expect(passwordFeedback({ value: '123', touched: true, mode: 'login' })?.tone).toBe('error');
  });
});
