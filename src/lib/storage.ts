/**
 * Migración de almacenamiento local `junte*` → `fechaya*`.
 *
 * Se ejecuta una sola vez al arrancar, antes de crear el cliente de Supabase,
 * para que la sesión guardada siga viva después del cambio de nombre. Es
 * idempotente: si ya está migrado no hace nada y no borra datos nuevos.
 */

const RENAME_PATTERN = /^junte(?=$|[-_.:])/i;

function getLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    // Modo privado o almacenamiento bloqueado: no hay nada que migrar.
    return null;
  }
}

/**
 * Renombra las claves heredadas conservando sus valores.
 * Devuelve la lista de claves migradas (útil para logs y tests).
 */
export function migrateLegacyStorage(storage: Storage | null = getLocalStorage()): string[] {
  if (!storage) return [];

  const legacyKeys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key && RENAME_PATTERN.test(key)) legacyKeys.push(key);
  }

  const migrated: string[] = [];
  for (const key of legacyKeys) {
    const nextKey = key.replace(RENAME_PATTERN, 'fechaya');
    if (nextKey === key) continue;
    const value = storage.getItem(key);
    if (value === null) continue;
    // Nunca pisamos un valor nuevo ya escrito por la versión actual.
    if (storage.getItem(nextKey) === null) storage.setItem(nextKey, value);
    storage.removeItem(key);
    migrated.push(key);
  }

  return migrated;
}

/** Texto listo para mostrar en la consola de desarrollo. */
export function describeStorageMigration(migrated: string[]): string | null {
  if (migrated.length === 0) return null;
  return `[Fechaya] almacenamiento migrado: ${migrated.join(', ')}`;
}
