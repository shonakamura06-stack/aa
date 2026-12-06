import { useEffect, useState } from 'react';
import pagesData from '../content/pages.json';
import { fetchAuthProviders } from '../lib/authProviders';

const HOME_FAQ = (pagesData as { home: { faq: { q: string; a: string }[] } }).home.faq;
const GUIDES = (pagesData as { landing: { path: string; h1: string }[] }).landing;

interface LandingFaqProps {
  onNavigate: (path: string) => void;
}

/**
 * Bloque de preguntas frecuentes + enlaces a las guías.
 *
 * Vive en el HTML de la portada (pre-renderizado por `scripts/prerender.mjs`)
 * y coincide con el JSON-LD `FAQPage`, como pide Google: el dato estructurado
 * debe describir contenido visible en la misma página.
 */
export function LandingFaq({ onNavigate }: LandingFaqProps) {
  const [guestAccess, setGuestAccess] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchAuthProviders().then((result) => {
      if (alive && result.anonymous) setGuestAccess(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const faq = HOME_FAQ.map((item) => {
    if (!guestAccess || !/invitados/i.test(item.q)) return item;
    return {
      ...item,
      a: 'No para votar: quien organiza crea la cuenta y comparte el enlace. Cada invitado entra con la opción “Invitado” y su nombre, sin correo ni contraseña, y vota en menos de un minuto. Si prefiere, también puede entrar con su correo y un enlace mágico.',
    };
  });

  const go = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onNavigate(path);
  };

  return (
    <section className="landing-faq" aria-labelledby="landing-faq-title">
      <div className="landing-faq-inner">
        <h2 id="landing-faq-title">Preguntas frecuentes</h2>
        <dl className="landing-faq-list">
          {faq.map((item) => (
            <div key={item.q} className="landing-faq-item">
              <dt>{item.q}</dt>
              <dd>{item.a}</dd>
            </div>
          ))}
        </dl>

        <h2>Guías para organizar mejor</h2>
        <ul className="landing-faq-links">
          {GUIDES.map((guide) => (
            <li key={guide.path}>
              <a href={guide.path} className="text-link" onClick={(e) => go(e, guide.path)}>
                {guide.h1}
              </a>
            </li>
          ))}
        </ul>
        <p className="landing-faq-note">
          Fechaya es gratis, sin publicidad y sin planes de pago. Tus juntes son privados: solo entra
          quien tiene el enlace.
        </p>
      </div>
    </section>
  );
}
