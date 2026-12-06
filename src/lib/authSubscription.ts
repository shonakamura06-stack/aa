import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

/**
 * Suscripción a los cambios de sesión de Supabase.
 *
 * Vive en su propio módulo para que `@supabase/supabase-js` se cargue solo
 * cuando hay una sesión que seguir (o después de iniciar sesión), y no en la
 * portada pública.
 */
export function subscribeAuthChanges(
  handler: (event: string, session: Session | null) => void,
): () => void {
  const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
    handler(event, nextSession);
  });
  return () => data.subscription.unsubscribe();
}
