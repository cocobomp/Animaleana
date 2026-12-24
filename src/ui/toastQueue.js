// 💬 La file des messages courts (src/ui/UI.js toast) : un seul à l'écran, les autres attendent leur tour. Le plus
// important passe d'abord (alerte, puis nouvelle, puis conseil), et un message périmé ne revient pas. La réponse à un
// toucher n'attend pas. Sans DOM (tests/toastQueue.test.js). Une attente : [message, durée (ms), opts, depuis quand (ms)].

const RANK = { tip: 0, news: 1, alert: 2 };
/** Après cette attente, il ne dit plus rien de vrai : le tronc est passé, on est descendu de cheval. */
const FRESH_MS = { tip: 6000, news: 30000, alert: 90000 }; // (une carte du guide reste 25 s)
const WAIT_MAX = 4;
/** Un message qui a attendu ne reste pas plus longtemps : la file avance. */
const LATE_SHOW_MS = 5000;
/** Dit dans ce délai après un toucher, un message y répond (« Le jeu est en pause », « Il n'a plus faim »). */
const REPLY_MS = 700;
/** Affiché moins longtemps, un message n'a pas été lu. */
const READ_MS = 1500;

/** Un conseil qui ne vaut qu'en selle (opts de UI.toast) : il s'en va quand elle descend. */
export const RIDE_TIP = { rank: 'tip', isRiding: true };

/** 'tip' un conseil, 'news' une nouvelle (par défaut), 'alert' ce qu'il ne faut pas manquer (opts.rank). */
export const rankName = (opts) => (Object.hasOwn(RANK, opts?.rank ?? '') ? opts.rank : 'news');
const rank = ([, , opts]) => RANK[rankName(opts)];
const isStale = ([, , opts, since], now) => now - since > FRESH_MS[rankName(opts)];

/** La place du premier message le moins important (sign 1) ou le plus important (sign -1). */
function firstBy(list, sign) {
  let at = 0;
  list.forEach((x, i) => { if (sign * (rank(x) - rank(list[at])) < 0) at = i; });
  return at;
}

/** Un message dit maintenant répond-il au dernier toucher (tap : src/ui/lastTap.js) ? */
export const isReply = (tap, now) => !!tap && now - tap.at < REPLY_MS;

/**
 * La réponse prend-elle la place du message affiché (shownAt : depuis quand, ms) ? 'no' : il vient du même toucher, elle
 * attend ; 'yes' ; 'later' : à peine affiché, il reviendra après elle.
 */
export function replyOver(shownAt, tap, now) {
  if (!isReply(tap, now) || shownAt >= tap.from) return 'no';
  return now - shownAt < READ_MS ? 'later' : 'yes';
}

/** Met un message en attente : quatre au plus (le moins important, puis le plus ancien, laisse sa place), jamais deux fois le même. */
export function queueToast(list, [msg, ms, opts = null], since) {
  const twin = list.findIndex((x) => x[0] === msg);
  if (twin >= 0) list.splice(twin, 1);
  list.push([msg, Math.min(ms, LATE_SHOW_MS), opts, since]);
  if (list.length > WAIT_MAX) list.splice(firstBy(list, 1), 1);
}

/** Le prochain message à montrer (ôté de la file), ou null ; les périmés sont jetés. */
export function takeToast(list, now) {
  dropToasts(list, (x) => isStale(x, now));
  return list.length ? list.splice(firstBy(list, -1), 1)[0] : null;
}

/** Ôte de la file les messages pour lesquels isGone(attente) est vrai. */
export function dropToasts(list, isGone) {
  for (let i = list.length - 1; i >= 0; i--) if (isGone(list[i])) list.splice(i, 1);
}
