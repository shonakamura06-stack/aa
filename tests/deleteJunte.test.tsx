import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DeleteJunteDialog } from '../src/components/DeleteJunteDialog';
import {
  DELETE_CONFIRM_WORD,
  DELETE_CONSEQUENCES,
  DELETE_IRREVERSIBLE_NOTE,
  canConfirmDelete,
  ensureJunteDeleted,
} from '../src/lib/deleteJunte';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const API = read('../src/lib/api.ts');
const PANEL = read('../src/components/OwnerSettingsPanel.tsx');
const WORKSPACE = read('../src/components/JunteWorkspaceView.tsx');
const DIALOG = read('../src/components/DeleteJunteDialog.tsx');
const POLICY = read('../supabase/migrations/013_juntes_delete_owner_policy.sql');
const MIGRATIONS = readdirSync(new URL('../supabase/migrations', import.meta.url))
  .map((name) => read(`../supabase/migrations/${name}`))
  .join('\n');

describe('confirmación de borrado: solo con la palabra exacta', () => {
  it('la palabra es ELIMINAR y se compara sin espacios ni mayúsculas', () => {
    expect(DELETE_CONFIRM_WORD).toBe('ELIMINAR');
    expect(canConfirmDelete('ELIMINAR', false)).toBe(true);
    expect(canConfirmDelete('  eliminar  ', false)).toBe(true);
    expect(canConfirmDelete('Eliminar', false)).toBe(true);
  });

  it('rechaza cualquier otra cosa, vacío y el doble envío', () => {
    expect(canConfirmDelete('', false)).toBe(false);
    expect(canConfirmDelete('   ', false)).toBe(false);
    expect(canConfirmDelete('ELIMINARLO', false)).toBe(false);
    expect(canConfirmDelete('BORRAR', false)).toBe(false);
    expect(canConfirmDelete('ELIMINAR', true)).toBe(false);
  });
});

describe('consecuencias: lo que de verdad se borra', () => {
  it('nombra los datos reales y no promete recuperación', () => {
    const text = DELETE_CONSEQUENCES.join(' ').toLowerCase();
    for (const word of ['votos', 'quiénes participan', 'qué llevar', 'encuestas', 'vaquita', 'tareas', 'notas', 'fecha confirmada']) {
      expect(text).toContain(word);
    }
    expect(DELETE_IRREVERSIBLE_NOTE.toLowerCase()).toContain('no se puede deshacer');
    expect(DELETE_IRREVERSIBLE_NOTE.toLowerCase()).toContain('no hay papelera');
    expect(DELETE_IRREVERSIBLE_NOTE.toLowerCase()).toContain('enlace de invitación');
    expect(text).not.toContain('recuperar');
  });

  it('las tablas hijas del repo tienen borrado en cascada', () => {
    // Lo que dice el aviso se apoya en el esquema, no en una suposición.
    for (const table of [
      'junte_members',
      'junte_votes',
      'junte_activity',
      'junte_bring_items',
      'junte_bring_checks',
      'junte_expense_settlements',
    ]) {
      const re = new RegExp(`REFERENCES public\\.juntes\\(id\\) ON DELETE CASCADE`);
      expect(MIGRATIONS).toMatch(re);
      expect(MIGRATIONS).toContain(table);
    }
  });
});

describe('el API no finge éxito', () => {
  it('pide la fila borrada y trata 0 filas como error', () => {
    expect(API).toContain(".delete().eq('id', junteId).select('id')");
    expect(API).toContain('ensureJunteDeleted(data)');
    expect(() => ensureJunteDeleted([])).toThrow(/No se eliminó el junte/);
    expect(() => ensureJunteDeleted(null)).toThrow(/No se eliminó el junte/);
    expect(() => ensureJunteDeleted([{ id: 'x' }])).not.toThrow();
    // El mensaje usa el prefijo que friendlyErrorMessage ya traduce.
    expect(() => ensureJunteDeleted([])).toThrow(/^FORBIDDEN:/);
  });

  it('no envía owner_id ni intenta autorizar en el cliente', () => {
    const start = API.indexOf('export async function deleteJunte(');
    const body = API.slice(start, start + 700);
    // Nada de filtros ni campos de propietario enviados desde el navegador.
    expect(body).not.toContain("eq('owner_id'");
    expect(body).not.toContain('owner_id:');
    expect(body).not.toContain('p_owner');
    expect(body).not.toContain('.rpc(');
    expect(body).toContain("select('id')");
  });
});

describe('el diálogo es accesible y seguro', () => {
  it('se anuncia como alertdialog, con nombre y descripción', () => {
    const html = renderToStaticMarkup(
      <DeleteJunteDialog
        open
        junteId="junte-1"
        junteTitle="Asado del sábado"
        onClose={vi.fn()}
        onDeleted={vi.fn()}
      />,
    );
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="delete-junte-title"');
    expect(html).toContain('aria-describedby="delete-junte-desc"');
    expect(html).toContain('Eliminar «Asado del sábado»');
    expect(html).toContain('id="delete-junte-desc"');
    expect(html).toContain('no se puede deshacer');
  });

  it('empieza bloqueado y pide escribir la palabra', () => {
    const html = renderToStaticMarkup(
      <DeleteJunteDialog
        open
        junteId="junte-1"
        junteTitle="Asado"
        onClose={vi.fn()}
        onDeleted={vi.fn()}
      />,
    );
    expect(html).toContain('Escribe <strong>ELIMINAR</strong> para confirmar');
    expect(html).toContain('aria-describedby="delete-junte-hint"');
    // Botón de confirmar deshabilitado en el primer render (texto vacío).
    const confirm = html.slice(html.indexOf('Eliminar junte para siempre') - 400, html.indexOf('Eliminar junte para siempre'));
    expect(confirm).toContain('disabled');
    // Cancelar disponible y sin deshabilitar.
    expect(html).toContain('>Cancelar</button>');
  });

  it('no se dibuja nada cuando está cerrado', () => {
    const html = renderToStaticMarkup(
      <DeleteJunteDialog
        open={false}
        junteId="junte-1"
        junteTitle="Asado"
        onClose={vi.fn()}
        onDeleted={vi.fn()}
      />,
    );
    expect(html).toBe('');
  });

  it('Escape y fondo solo cierran cuando no hay borrado en curso', () => {
    expect(DIALOG).toContain('allowEscape: !busy');
    expect(DIALOG).toContain('if (e.target === e.currentTarget && !busy) onClose();');
    expect(DIALOG).toContain('disabled={busy}');
    // Nunca llama a onDeleted desde el error: solo tras el await correcto.
    const errorBranch = DIALOG.slice(DIALOG.indexOf('} catch (err) {'), DIALOG.indexOf('setBusy(false);'));
    expect(errorBranch).toContain('setError(friendlyErrorMessage(err))');
    expect(errorBranch).not.toContain('onDeleted');
  });

  it('usa el hook de foco atrapado y restaura el foco al cerrar', () => {
    expect(DIALOG).toContain('useAccessibleModal');
    expect(DIALOG).toContain('ref={sheetRef}');
  });
});

describe('solo el propietario ve la zona de peligro', () => {
  it('la pestaña Ajustes sigue detrás de isOwner', () => {
    expect(WORKSPACE).toMatch(/\{activeTab === 'settings' && isOwner && \(/);
    // La barra móvil también condiciona Ajustes a isOwner.
    expect(WORKSPACE).toMatch(/\{isOwner && \(\s*<button[\s\S]{0,200}switchTab\('settings'\)/);
  });

  it('el panel ya no borra en línea: abre el diálogo', () => {
    expect(PANEL).toContain('<DeleteJunteDialog');
    expect(PANEL).toContain('setDeleteDialogOpen(true)');
    expect(PANEL).toContain('danger-zone');
    expect(PANEL).not.toContain('handleDelete');
    expect(PANEL).not.toContain('deleteJunte(');
  });

  it('la política del servidor exige ser propietario y no se relaja', () => {
    expect(POLICY).toContain('ALTER TABLE public.juntes ENABLE ROW LEVEL SECURITY');
    expect(POLICY).toContain('ALTER TABLE public.juntes FORCE ROW LEVEL SECURITY');
    expect(POLICY).toContain('FOR DELETE TO authenticated');
    expect(POLICY).toContain('USING (owner_id = auth.uid())');
    expect(POLICY).not.toContain('GRANT DELETE');
    expect(POLICY).not.toContain('GRANT ALL');
    expect(POLICY).not.toContain("'anon'");
    // Y el cliente no lleva una copia de la regla que pudiera desincronizarse.
    expect(DIALOG).not.toContain('owner_id');
  });
});
