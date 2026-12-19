// Les règles de firestore.rules, testées dans l'émulateur Firestore (vrai moteur de règles) : rev + 1
// obligatoire, rev 1 à la création, gen (identité du document) fixé à la création, pierre tombale « gone », un
// compte ne touche jamais aux parties d'un autre, champs et tailles contrôlés. 💌 Les avis des joueurs (feedback) :
// écrits sans compte, exactement le message du jeu (src/cloud/feedback.js), jamais relus, changés ni effacés.
// Sans émulateur, ces tests sont sautés. Pour les lancer (voir docs/HEBERGEMENT.md) :
//   npx firebase-tools emulators:start --only firestore   (avec firebase.json → firestore.rules)
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npx vitest run tests/firestoreRules.test.js
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const PROJECT = 'lafermeamadichelle';

describe.skipIf(!HOST)('firestore.rules (émulateur)', () => {
  let fs;
  let lea;
  let tom;
  let anon;
  let avisMsg; // (un avis tel que le jeu le construit : src/cloud/feedback.js)
  const apps = [];
  const base = () => `http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;
  const save = (rev, extra = {}) => ({ data: JSON.stringify({ id: 'p1', name: 'Léa' }), updatedAt: 1760000000000, rev, gen: 'g1', name: 'Léa', saveVersion: 1, appVersion: '0.4.0', ...extra });
  const ok = async (p) => { await p; return true; };
  const denied = async (p) => {
    try {
      await p;
      return false;
    } catch (err) {
      return err?.code === 'permission-denied';
    }
  };

  beforeAll(async () => {
    const { initializeApp, deleteApp } = await import('firebase/app');
    fs = await import('firebase/firestore');
    const { buildMessage } = await import('../src/cloud/feedback.js');
    avisMsg = buildMessage({ mood: 'love', kind: 'idea', text: 'Plus de chevaux !' }, {
      lang: 'fr', version: '0.5.0+abc1234', device: 'phone', orientation: 'portrait', mode: 'manage', level: 4, day: 12,
      place: 'maison/stable', screen: 'panel:animal ride',
    });
    const [host, port] = HOST.split(':');
    const db = (name, sub) => {
      const app = initializeApp({ projectId: PROJECT, apiKey: 'x' }, name);
      apps.push([app, deleteApp]);
      const d = fs.getFirestore(app);
      fs.connectFirestoreEmulator(d, host, Number(port), sub ? { mockUserToken: { sub, user_id: sub } } : {});
      return d;
    };
    lea = db('lea', 'lea');
    tom = db('tom', 'tom');
    anon = db('anon', null);
    await fetch(base(), { method: 'DELETE', headers: { Authorization: 'Bearer owner' } }).catch(() => {});
    await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  });
  afterAll(async () => {
    for (const [app, del] of apps) await del(app).catch(() => {});
  });

  const ref = (db, uid, id) => fs.doc(db, 'users', uid, 'saves', id);

  it('création : seulement avec rev 1', async () => {
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'a'), save(2)))).toBe(true);
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'a'), save(0)))).toBe(true);
    const { rev, ...noRev } = save(1);
    expect(rev).toBe(1);
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'a'), noRev))).toBe(true);
    const { gen, ...noGen } = save(1);
    expect(gen).toBe('g1');
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'a'), noGen))).toBe(true); // identité obligatoire
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'a'), save(1, { gen: '' })))).toBe(true);
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'a'), save(1, { gen: 'x'.repeat(41) })))).toBe(true);
    expect(await ok(fs.setDoc(ref(lea, 'lea', 'a'), save(1)))).toBe(true);
  });

  it('mise à jour : seulement la rev suivante (une écriture faite sur une version dépassée est refusée)', async () => {
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'a'), save(1)))).toBe(true); // même rev
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'a'), save(3)))).toBe(true); // saute une rev
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'a'), save(2, { gen: 'g2' })))).toBe(true); // gen ne change jamais
    expect(await ok(fs.setDoc(ref(lea, 'lea', 'a'), save(2)))).toBe(true);
    // Pierre tombale : « gone ». « deleted » (le champ que la v1 lisait comme « effacée ») est refusé.
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'a'), { data: '', updatedAt: 5, rev: 3, gen: 'g1', deleted: true }))).toBe(true);
    expect(await ok(fs.setDoc(ref(lea, 'lea', 'a'), { data: '', updatedAt: 5, rev: 3, gen: 'g1', gone: true }))).toBe(true);
  });

  it('transaction (comme le jeu) : relit puis écrit rev + 1', async () => {
    const rev = await fs.runTransaction(lea, async (tx) => {
      const snap = await tx.get(ref(lea, 'lea', 'a'));
      const next = snap.data().rev + 1;
      tx.set(ref(lea, 'lea', 'a'), save(next));
      return next;
    });
    expect(rev).toBe(4);
  });

  it('un autre compte ne lit, n\'écrit ni n\'efface rien chez Léa ; sans compte, rien', async () => {
    expect(await denied(fs.getDoc(ref(tom, 'lea', 'a')))).toBe(true);
    expect(await denied(fs.getDocs(fs.collection(tom, 'users', 'lea', 'saves')))).toBe(true);
    expect(await denied(fs.setDoc(ref(tom, 'lea', 'a'), save(5)))).toBe(true);
    expect(await denied(fs.setDoc(ref(tom, 'lea', 'z'), save(1)))).toBe(true);
    expect(await denied(fs.deleteDoc(ref(tom, 'lea', 'a')))).toBe(true);
    expect(await denied(fs.getDoc(ref(anon, 'lea', 'a')))).toBe(true);
    expect(await denied(fs.setDoc(ref(anon, 'lea', 'y'), save(1)))).toBe(true);
    expect(await ok(fs.getDoc(ref(lea, 'lea', 'a')))).toBe(true);
  });

  it('champs et tailles contrôlés ; identifiant de partie limité', async () => {
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'b'), { ...save(1), admin: true }))).toBe(true);
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'b'), { ...save(1), updatedAt: 'hier' }))).toBe(true);
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'b'), { ...save(1), rev: 1.5 }))).toBe(true);
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'b'), { ...save(1), data: 'x'.repeat(900001) }))).toBe(true);
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'b'), { ...save(1), name: 'x'.repeat(61) }))).toBe(true);
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'é'), save(1)))).toBe(true);
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'x'.repeat(65)), save(1)))).toBe(true);
    expect(await ok(fs.setDoc(ref(lea, 'lea', 'Ab_9-z'), save(1)))).toBe(true);
    expect(await denied(fs.setDoc(fs.doc(lea, 'users', 'lea'), { a: 1 }))).toBe(true);
    expect(await denied(fs.setDoc(fs.doc(lea, 'public', 'x'), { a: 1 }))).toBe(true);
  });

  it('document de la première version (sans rev) : compté comme rev 0 → mis à jour en rev 1', async () => {
    // Écrit « par l'administrateur » (sans règles), comme les documents d'avant les rev.
    const r = await fetch(`${base()}/users/lea/saves/old`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { data: { stringValue: '{}' }, updatedAt: { integerValue: '1' } } }),
    });
    expect(r.ok).toBe(true);
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'old'), save(2)))).toBe(true);
    // Une écriture de la v1 (ni rev ni gen) est refusée ; la v2 lui donne rev 1 et son identité.
    expect(await denied(fs.setDoc(ref(lea, 'lea', 'old'), { data: '{}', updatedAt: 2, name: 'Léa' }))).toBe(true);
    expect(await ok(fs.setDoc(ref(lea, 'lea', 'old'), save(1, { gen: 'neuf' })))).toBe(true);
  });

  it('effacée puis recréée : rev 1 de nouveau, mais l\'identité (gen) est nouvelle', async () => {
    expect(await ok(fs.setDoc(ref(lea, 'lea', 'r'), save(1, { gen: 'premier' })))).toBe(true);
    expect(await ok(fs.deleteDoc(ref(lea, 'lea', 'r')))).toBe(true);
    expect(await ok(fs.setDoc(ref(lea, 'lea', 'r'), save(1, { gen: 'second' })))).toBe(true);
    expect((await fs.getDoc(ref(lea, 'lea', 'r'))).data()).toMatchObject({ rev: 1, gen: 'second' });
  });

  // 💌 Les avis des joueurs.
  const avis = (extra = {}) => ({ ...avisMsg, createdAt: fs.serverTimestamp(), ...extra });

  it('💌 avis : sans compte (comme le jeu) ou avec, le message construit par le jeu ; createdAt = heure du serveur', async () => {
    expect(await ok(fs.addDoc(fs.collection(anon, 'feedback'), avis()))).toBe(true);
    expect(await ok(fs.addDoc(fs.collection(lea, 'feedback'), avis()))).toBe(true);
    expect(await ok(fs.addDoc(fs.collection(anon, 'feedback'), avis({ text: '', mood: 'love' })))).toBe(true); // (un smiley seul)
    expect(await ok(fs.addDoc(fs.collection(anon, 'feedback'), avis({ text: 'x'.repeat(500) })))).toBe(true);
    // 500 comme les compte la zone de texte (UTF-16) : accents et emojis compris
    expect(await ok(fs.addDoc(fs.collection(anon, 'feedback'), avis({ text: `${'é😍'.repeat(166)}ab` })))).toBe(true);
  });

  it('💌 avis : exactement les champs prévus ; listes, types, tailles et heure contrôlés', async () => {
    const col = fs.collection(anon, 'feedback');
    const bad = [
      { name: 'Léa' }, { uid: 'u1' }, { email: 'a@b.ch' }, { text: 'x'.repeat(501) }, { text: 3 }, { mood: 'angry' },
      { kind: 'spam' }, { text: '', mood: 'none' }, { lang: 'de' }, { version: '' }, { version: 'v'.repeat(41) },
      { device: 'fridge' }, { orientation: 'up' }, { mode: 'admin' }, { level: 1.5 }, { level: -1 }, { level: 1001 },
      { day: '3' }, { day: 1000001 }, { place: 'p'.repeat(31) }, { screen: 's'.repeat(41) },
      { createdAt: fs.Timestamp.fromMillis(Date.now()) }, { createdAt: 5 },
    ];
    for (const b of bad) expect(await denied(fs.addDoc(col, avis(b))), JSON.stringify(b)).toBe(true);
    for (const k of ['text', 'mood', 'kind', 'version', 'screen', 'createdAt']) {
      const { [k]: gone, ...rest } = avis();
      expect(gone, k).not.toBeUndefined();
      expect(await denied(fs.addDoc(col, rest)), `sans ${k}`).toBe(true);
    }
  });

  it('💌 avis : personne ne les relit, ne les change ni ne les efface depuis le jeu', async () => {
    const ref = await fs.addDoc(fs.collection(anon, 'feedback'), avis());
    for (const db of [anon, lea]) {
      const mine = fs.doc(db, 'feedback', ref.id);
      expect(await denied(fs.getDoc(mine))).toBe(true);
      expect(await denied(fs.getDocs(fs.collection(db, 'feedback')))).toBe(true);
      expect(await denied(fs.updateDoc(mine, { text: 'changé' }))).toBe(true);
      expect(await denied(fs.setDoc(mine, avis()))).toBe(true);
      expect(await denied(fs.deleteDoc(mine))).toBe(true);
    }
  });

  it('📈 visites : anonymes, exactement les champs prévus, jamais relues ni changées', async () => {
    const col = fs.collection(anon, 'visits');
    const visit = { since: 7, days: 2, device: 'phone', lang: 'fr', version: '1.0.0+abc1234' };
    const made = await fs.addDoc(col, visit);
    const bad = [{ uid: 'u1' }, { since: -1 }, { since: 61 }, { since: 1.5 }, { days: 0 }, { days: 31 }, { device: 'fridge' }, { lang: 'de' }, { version: '' }];
    for (const b of bad) expect(await denied(fs.addDoc(col, { ...visit, ...b })), JSON.stringify(b)).toBe(true);
    expect(await denied(fs.getDocs(col))).toBe(true);
    expect(await denied(fs.setDoc(fs.doc(anon, 'visits', made.id), visit))).toBe(true);
    expect(await denied(fs.deleteDoc(fs.doc(anon, 'visits', made.id)))).toBe(true);
  });

  it('le propriétaire peut tout effacer (« effacer mes parties en ligne »)', async () => {
    expect(await ok(fs.deleteDoc(ref(lea, 'lea', 'a')))).toBe(true);
    expect(await ok(fs.deleteDoc(ref(lea, 'lea', 'old')))).toBe(true);
  });
});
