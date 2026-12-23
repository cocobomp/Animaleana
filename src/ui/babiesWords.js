// 🍼 Les mots propres à une espèce (« Attend un poulain ») : la clé suivie de l'espèce quand elle existe (babiesTexts.js),
// sinon la phrase générale (« Attend des petits »).

import { t } from '../i18n.js';

export function ofKind(key, species, params = {}) {
  const own = `${key}_${species}`;
  const text = t(own, params);
  return text === own ? t(key, params) : text;
}
