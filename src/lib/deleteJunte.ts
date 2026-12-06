/**
 * Confirmación de «Eliminar junte».
 *
 * La autorización real NO vive aquí: el borrado se hace con
 * `delete from public.juntes where id = …` y la política RLS de la base
 * (`juntes_delete_owner`, `owner_id = auth.uid()`) solo deja pasar a quien
 * organiza. Esto es lógica de interfaz: qué hay que escribir y qué se avisa.
 */

export const DELETE_CONFIRM_WORD = "ELIMINAR";

/** El botón de borrar se habilita solo con la palabra exacta y sin otra operación en curso. */
export function canConfirmDelete(input: string, busy: boolean): boolean {
  if (busy) return false;
  return input.trim().toUpperCase() === DELETE_CONFIRM_WORD;
}

/**
 * Consecuencias verificadas contra la base: las trece tablas hijas de
 * `public.juntes` tienen `on delete cascade` y no existe papelera ni respaldo.
 */
export const DELETE_CONSEQUENCES = [
  "Los votos y motivos de todas las personas.",
  "Quiénes participan y el historial de actividad.",
  "Qué llevar, encuestas, vaquita y gastos, tareas y notas.",
  "La fecha confirmada y todos los datos del junte.",
] as const;

export const DELETE_IRREVERSIBLE_NOTE =
  "El enlace de invitación dejará de funcionar y nadie del grupo podrá volver a entrar. No hay papelera ni copia de seguridad: esta acción no se puede deshacer.";

/** PostgREST no falla cuando RLS filtra la fila: devuelve 0 filas. Eso no es un éxito. */
export function ensureJunteDeleted(rows: { id?: string }[] | null): void {
  if (!rows || rows.length === 0) {
    throw new Error(
      "FORBIDDEN:No se eliminó el junte. Puede que ya no exista o que no seas quien lo organiza.",
    );
  }
}
