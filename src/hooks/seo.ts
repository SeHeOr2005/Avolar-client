import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import type { Hours, PublicSettings } from '../lib/types';

/**
 * SEO por página: descripción, enlace canónico, vista previa (Open Graph) y datos estructurados para Google.
 * NO toca el título de la pestaña (eso lo hace useDocumentTitle).
 *
 * En producción las URL apuntan siempre al dominio principal, aunque se abra desde vercel.app o sin "www".
 */
export const SITE_URL = import.meta.env.PROD ? 'https://www.avolarmzl.com' : window.location.origin;
const SITE_NAME = 'A volar Smoke Shop';
const DEFAULT_DESCRIPTION =
  'A volar Smoke Shop en Manizales: reserva consolas para jugar en la tienda y descubre nuestra ropa. Sin registro, reserva en minutos.';
const DEFAULT_IMAGE = '/og-image.png';

function setMeta(attr: 'name' | 'property', key: string, content: string | null) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (content === null) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.appendChild(el);
  }
  el.href = href;
}

const absolute = (url: string) => (/^https?:\/\//.test(url) ? url : SITE_URL + url);
/** Recorta a ~160 caracteres sin cortar palabras (lo que Google muestra). */
const clip = (s: string, n = 160) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n - 1)).replace(/[,.;:]$/, '') + '…';
};

export interface PageMeta {
  /** Nombre de la página para la vista previa (no cambia la pestaña). Sin él se usa el nombre de la tienda. */
  title?: string;
  description?: string | null;
  image?: string | null;
  /** Páginas privadas o de error: que Google no las muestre. */
  noindex?: boolean;
}

export function usePageMeta({ title, description, image, noindex }: PageMeta = {}) {
  const { pathname } = useLocation();
  useEffect(() => {
    const url = SITE_URL + pathname;
    const desc = clip(description || DEFAULT_DESCRIPTION);
    setMeta('name', 'description', desc);
    setMeta('name', 'robots', noindex ? 'noindex, nofollow' : null);
    setCanonical(url);
    setMeta('property', 'og:url', url);
    setMeta('property', 'og:title', title ? `${title} · ${SITE_NAME}` : `${SITE_NAME} · Manizales`);
    setMeta('property', 'og:description', desc);
    setMeta('property', 'og:image', absolute(image || DEFAULT_IMAGE));
  }, [pathname, title, description, image, noindex]);
}

/** Inserta datos estructurados (JSON-LD) mientras la página está montada. Google los usa para fichas enriquecidas. */
export function useJsonLd(id: string, data: object | null) {
  const json = data ? JSON.stringify(data) : null;
  useEffect(() => {
    if (!json) return;
    const el = document.createElement('script');
    el.type = 'application/ld+json';
    el.dataset.seo = id;
    el.textContent = json;
    document.head.appendChild(el);
    return () => el.remove();
  }, [id, json]);
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Ficha del negocio local (dirección, horario, redes) a partir de la configuración de la tienda. */
export function storeJsonLd(s: PublicSettings): object {
  const [locality, region] = (s.city ?? '').replace(/\.$/, '').split(',').map((x) => x.trim());
  const phone = s.phone || (s.whatsappNumber ? `+${s.whatsappNumber.replace(/^\+/, '')}` : undefined);
  const open = (s.hours ?? []).filter((h: Hours) => h.isOpen);
  return {
    '@context': 'https://schema.org',
    '@type': 'Store',
    '@id': `${SITE_URL}/#tienda`,
    name: `${s.businessName} Smoke Shop`,
    url: `${SITE_URL}/`,
    image: `${SITE_URL}${DEFAULT_IMAGE}`,
    logo: `${SITE_URL}/logo-avolar-512.png`,
    description: s.about || s.tagline || DEFAULT_DESCRIPTION,
    ...(phone ? { telephone: phone } : {}),
    ...(s.email ? { email: s.email } : {}),
    ...(s.address
      ? {
          address: {
            '@type': 'PostalAddress',
            streetAddress: s.address,
            ...(locality ? { addressLocality: locality } : {}),
            ...(region ? { addressRegion: region } : {}),
            addressCountry: 'CO',
          },
        }
      : {}),
    ...(s.mapsUrl ? { hasMap: s.mapsUrl } : {}),
    currenciesAccepted: s.currency,
    ...(open.length
      ? {
          openingHoursSpecification: open.map((h) => ({
            '@type': 'OpeningHoursSpecification',
            dayOfWeek: DAYS[h.weekday],
            opens: hm(h.openMinute),
            closes: hm(h.closeMinute),
          })),
        }
      : {}),
    sameAs: [s.instagramUrl, s.tiktokUrl, s.facebookUrl].filter(Boolean).map((u) => u!.split('?')[0]),
  };
}
