// Le relais « D'après une photo » (Cloudflare Worker). Le jeu lui envoie une petite photo recadrée ; un modèle de
// vision de Workers AI dit quel animal c'est ; le relais répond par des identifiants du jeu.
//
// Pas de clé : Workers AI est branché au relais (wrangler.toml, [ai]), et le jeu, qui est public, n'en contient aucune.
// Rien n'est gardé : la photo n'est ni écrite, ni journalisée (pas de console.log, observability coupé), et Workers AI
// ne conserve pas les images qu'il lit. Voir README.md.

import { DAILY_LIMITS, isAllowedOrigin, isJpeg, MAX_PHOTO_BYTES } from './rules.js';
import { finding, isKnownSpecies, readAnswer, whichBreed, WHO } from './questions.js';

export { DayCounter } from './day-counter.js';

/** Le modèle, puis celui qui le remplace s'il ne répond pas. */
const MODELS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/mistralai/mistral-small-3.1-24b-instruct'];
const MAX_ANSWER_TOKENS = 200;
const PREFLIGHT_SECONDS = 86_400;
const BASE64_CHUNK = 0x8000;

const corsHeaders = (origin) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': String(PREFLIGHT_SECONDS),
  Vary: 'Origin',
});

const reply = (origin, status, body) => Response.json(body, {
  status, headers: { ...corsHeaders(origin), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

/** La photo reçue (octets), ou null si ce n'est pas une petite image JPEG. */
async function readPhoto(request) {
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_PHOTO_BYTES) return null;
  const bytes = new Uint8Array(await request.arrayBuffer());
  return bytes.length <= MAX_PHOTO_BYTES && isJpeg(bytes) ? bytes : null;
}

function toDataUrl(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + BASE64_CHUNK));
  return `data:image/jpeg;base64,${btoa(binary)}`;
}

/** Pose une question sur la photo ; le deuxième modèle prend le relais si le premier échoue. null : aucun n'a répondu. */
async function ask(ai, photo, question) {
  for (const model of MODELS) {
    try {
      const answer = readAnswer(await ai.run(model, {
        messages: [{ role: 'user', content: [{ type: 'text', text: question.prompt }, { type: 'image_url', image_url: { url: photo } }] }],
        max_tokens: MAX_ANSWER_TOKENS,
        temperature: 0,
        response_format: { type: 'json_schema', json_schema: question.schema },
        chat_template_kwargs: { enable_thinking: false },
      }));
      if (answer) return answer;
    } catch {
      // (modèle surchargé ou part gratuite du jour épuisée : on essaie le suivant, puis on répond « busy »)
    }
  }
  return null;
}

/** { found } : l'animal reconnu, null s'il n'y en a pas ; { reason: 'busy' } si aucun modèle n'a répondu. */
async function recognise(ai, photo) {
  const who = await ask(ai, photo, WHO);
  if (!who) return { reason: 'busy' };
  if (!isKnownSpecies(who.species)) return { found: null };
  return { found: finding(who, await ask(ai, photo, whichBreed(who))) };
}

const limitsOf = (env) => ({
  person: Number(env.PERSON_LIMIT) || DAILY_LIMITS.person,
  everyone: Number(env.EVERYONE_LIMIT) || DAILY_LIMITS.everyone,
});

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!isAllowedOrigin(origin)) return new Response(null, { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (request.method !== 'POST') return reply(origin, 405, { reason: 'method' });
    const photo = await readPhoto(request);
    if (!photo) return reply(origin, 400, { reason: 'photo' });
    const counter = env.COUNTER.getByName('all');
    const { reason, left } = await counter.take(request.headers.get('CF-Connecting-IP') ?? 'local', limitsOf(env));
    if (reason) return reply(origin, 429, { reason, left });
    const result = await recognise(env.AI, toDataUrl(photo));
    return reply(origin, result.reason ? 503 : 200, { ...result, left });
  },
};
