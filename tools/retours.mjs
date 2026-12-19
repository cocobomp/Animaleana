// 📈 Les retours des joueurs du site, calculés sur les visites anonymes (src/cloud/audience.js).
//   node tools/retours.mjs        (il faut gcloud, connecté au compte propriétaire du projet)
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

import { FIREBASE_CONFIG } from '../src/cloud/firebase.js';

const DAY_MS = 86400000;
const WEEK = 7;

/**
 * visits : [{ at (ms), since, days }]. Un nouveau joueur = une visite since 0. Un retour au jour N ne compte que les
 * joueurs arrivés il y a plus de N jours (les autres n'ont pas encore eu le temps de revenir).
 */
export function summarize(visits, now = Date.now()) {
  const arrival = (v) => Math.floor(v.at / DAY_MS) - v.since;
  const today = Math.floor(now / DAY_MS);
  const rate = (minAge, isReturn) => {
    const old = visits.filter((v) => today - arrival(v) > minAge);
    const players = old.filter((v) => v.since === 0).length;
    const returned = old.filter(isReturn).length;
    return { players, returned, percent: players ? Math.round((returned / players) * 1000) / 10 : null };
  };
  return {
    newPlayers: visits.filter((v) => v.since === 0).length,
    visits: visits.length,
    nextDay: rate(1, (v) => v.since === 1),
    day7: rate(WEEK, (v) => v.since === WEEK),
    // (la 2e journée jouée n'arrive qu'une fois par joueur)
    withinWeek: rate(WEEK, (v) => v.days === 2 && v.since <= WEEK),
  };
}

async function readVisits() {
  const token = execFileSync('gcloud', ['auth', 'print-access-token'], { encoding: 'utf8' }).trim();
  const base = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/visits`;
  const visits = [];
  let pageToken = '';
  do {
    const res = await fetch(`${base}?pageSize=300&pageToken=${encodeURIComponent(pageToken)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`Lecture des visites refusée par Firestore (${res.status})`);
    const page = await res.json();
    for (const { createTime, fields } of page.documents ?? []) {
      visits.push({ at: Date.parse(createTime), since: Number(fields.since.integerValue), days: Number(fields.days.integerValue) });
    }
    pageToken = page.nextPageToken ?? '';
  } while (pageToken);
  return visits;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const s = summarize(await readVisits());
  const line = (label, r) => console.log(`${label} : ${r.percent === null ? 'pas encore mesurable' : `${r.percent} % (${r.returned} sur ${r.players})`}`);
  console.log(`Nouveaux joueurs : ${s.newPlayers} · journées jouées : ${s.visits}`);
  line('Reviennent le lendemain', s.nextDay);
  line('Reviennent le 7e jour', s.day7);
  line('Reviennent au moins une fois dans la semaine', s.withinWeek);
}
