// Test de charge : un visiteur parcourt le site comme un apprenant (k6, https://grafana.com/docs/k6/).
//
//   k6 run -e BASE_URL=https://staging.exemple.fr -e PROFIL=charge infra/load/visite.js
//
// PROFIL : fumee (1 visiteur, 30 s, pour vérifier le script), charge (montée à VISITEURS,
// 200 par défaut, palier de 10 min), pic (montée brutale à 2 × VISITEURS, puis retour).
// API_URL (facultatif) : si l'API n'est pas servie sous BASE_URL/api. PAGES=0 : l'API seule.
// TOKEN (facultatif) : jeton d'accès d'un compte de test ; ajoute la partie « connecté »
// (tableau de bord et lecture de leçons). Jamais un compte réel : le test écrit des lectures.
//
// Ne lancez jamais ce test sur la production sans prévenir : il en a l'effet d'un pic réel.
// La limite de débit par adresse (RATE_LIMIT_PER_MINUTE, 600) s'applique aussi au test, qui part
// d'une seule adresse : sur l'environnement de test, montez-la le temps de la mesure, sinon les
// réponses 429 sont comptées à part (taux « limite_debit ») et faussent la mesure.
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const API = (__ENV.API_URL || BASE).replace(/\/$/, '') + '/api/v1';
const PROFIL = __ENV.PROFIL || 'fumee';
const VISITEURS = Number(__ENV.VISITEURS || 200);
const TOKEN = __ENV.TOKEN || '';
// PAGES=0 : seulement l'API (utile en local quand le site Next n'est pas lancé).
const PAGES = __ENV.PAGES !== '0';

const profils = {
  fumee: { executor: 'constant-vus', vus: 1, duration: '30s' },
  charge: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '3m', target: VISITEURS },
      { duration: '10m', target: VISITEURS },
      { duration: '2m', target: 0 },
    ],
  },
  pic: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '1m', target: VISITEURS },
      { duration: '30s', target: VISITEURS * 2 },
      { duration: '3m', target: VISITEURS * 2 },
      { duration: '1m', target: VISITEURS },
      { duration: '1m', target: 0 },
    ],
  },
};
if (!profils[PROFIL]) throw new Error(`PROFIL inconnu : ${PROFIL} (fumee, charge ou pic)`);

const limiteDebit = new Rate('limite_debit');
const pages = new Trend('duree_pages', true);

// Objectifs (docs/09 §2) : 95 % des appels de l'API en moins de 500 ms, 99 % en moins de 1,5 s,
// moins de 1 % d'erreurs. Les pages du site (rendu serveur) ont un objectif plus large.
export const options = {
  scenarios: { visite: profils[PROFIL] },
  thresholds: {
    'http_req_failed{type:api}': ['rate<0.01'],
    'http_req_duration{type:api}': ['p(95)<500', 'p(99)<1500'],
    'http_req_duration{type:page}': ['p(95)<1500'],
    limite_debit: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
  // 429 n'est pas une panne : on le compte à part (limite_debit).
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

const recherches = ['disque plein', 'dns', 'service', 'réseau', 'permission', 'docker logs', 'mémoire', 'pare-feu'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const authHeaders = TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {};

function api(path, name, auth = false) {
  const res = http.get(`${API}${path}`, {
    headers: auth ? authHeaders : {},
    tags: { type: 'api', name },
    responseCallback: http.expectedStatuses(200, 429),
  });
  limiteDebit.add(res.status === 429);
  if (res.status !== 429) check(res, { [`${name} : 200`]: (r) => r.status === 200 });
  return res;
}

function page(path, name) {
  const res = http.get(`${BASE}${path}`, { tags: { type: 'page', name }, responseCallback: http.expectedStatuses(200, 429) });
  limiteDebit.add(res.status === 429);
  if (res.status !== 429) check(res, { [`${name} : 200`]: (r) => r.status === 200 });
  pages.add(res.timings.duration);
  return res;
}

const json = (res) => {
  try {
    return res.status === 200 ? res.json() : null;
  } catch {
    return null;
  }
};

export function setup() {
  const health = http.get(`${API}/health`);
  if (health.status !== 200) throw new Error(`L'API ne répond pas sur ${API}/health (${health.status}) : rien à mesurer.`);
  return { version: json(health)?.version ?? 'inconnue' };
}

export default function () {
  if (PAGES) {
    group('accueil', () => {
      page('/', 'accueil');
      sleep(1 + Math.random() * 2);
    });
  }

  group('fiches commandes', () => {
    const found = json(api(`/kb/commands?q=${encodeURIComponent(pick(recherches))}`, 'kb.recherche'));
    sleep(1 + Math.random() * 2);
    if (found && found.length) {
      api(`/kb/commands/${pick(found).slug}`, 'kb.fiche');
      sleep(2 + Math.random() * 4);
    }
  });

  group('parcours', () => {
    const paths = json(api('/learning/paths', 'parcours.liste'));
    sleep(1 + Math.random() * 2);
    if (paths && paths.length) {
      const detail = json(api(`/learning/paths/${pick(paths).slug}`, 'parcours.detail', true));
      sleep(1 + Math.random() * 2);
      const course = detail && detail.courses && detail.courses.length ? pick(detail.courses) : null;
      if (course) {
        const c = json(api(`/learning/courses/${course.slug}`, 'cours.detail', true));
        sleep(2 + Math.random() * 3);
        const lessons = c && c.modules ? c.modules.flatMap((m) => m.lessons || []) : [];
        if (TOKEN && lessons.length) {
          api(`/learning/courses/${course.slug}/lessons/${pick(lessons).slug}`, 'lecon.lecture', true);
          sleep(5 + Math.random() * 10);
        }
      }
    }
  });

  if (TOKEN) {
    group('tableau de bord', () => {
      api('/me/learning', 'moi.apprentissage', true);
      sleep(2 + Math.random() * 3);
    });
  }
}

export function teardown(data) {
  console.log(`Version mesurée : ${data.version} ; profil ${PROFIL}${TOKEN ? ', avec la partie connectée' : ''}.`);
}
