import { describe, expect, it } from 'vitest';
import {
  LEGACY_TOUR_KEYS,
  TOUR_SEEN_KEY,
  hasSeenTour,
  markTourSeen,
  shouldAutoOpenTour,
  type TourStorage,
} from '../src/lib/tourPreference';

function fakeStorage(initial: Record<string, string> = {}): TourStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

describe('preferencia de la guía', () => {
  it('se abre sola cuando el navegador está limpio', () => {
    const storage = fakeStorage();
    expect(hasSeenTour(storage)).toBe(false);
    expect(shouldAutoOpenTour(storage)).toBe(true);
  });

  it('al marcar vista queda guardada y no vuelve a abrirse', () => {
    const storage = fakeStorage();
    expect(markTourSeen(storage)).toBe(true);
    expect(storage.data[TOUR_SEEN_KEY]).toBe('1');
    expect(hasSeenTour(storage)).toBe(true);
    expect(shouldAutoOpenTour(storage)).toBe(false);
  });

  it('respeta cada clave heredada (junte_* y fechaya_guided_tour_v1)', () => {
    for (const key of LEGACY_TOUR_KEYS) {
      const storage = fakeStorage({ [key]: '1' });
      expect(hasSeenTour(storage)).toBe(true);
      expect(shouldAutoOpenTour(storage)).toBe(false);
    }
  });

  it('sobrevive a la migración de claves junte_* → fechaya_*', () => {
    // migrateLegacyStorage() copia el valor a la clave nueva y borra la vieja.
    const storage = fakeStorage({ fechaya_guided_tour_v1_seen: '1' });
    expect(hasSeenTour(storage)).toBe(true);
  });

  it('no rompe si el navegador bloquea el almacenamiento', () => {
    const blocked: TourStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(hasSeenTour(blocked)).toBe(false);
    expect(shouldAutoOpenTour(blocked)).toBe(true);
    expect(markTourSeen(blocked)).toBe(false);
  });

  it('sin almacenamiento disponible se comporta como primera visita', () => {
    expect(hasSeenTour(null)).toBe(false);
    expect(shouldAutoOpenTour(undefined)).toBe(true);
    expect(markTourSeen(null)).toBe(false);
  });
});
