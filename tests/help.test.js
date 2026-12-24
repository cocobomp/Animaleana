import { describe, it, expect } from 'vitest';
import { searchHelp } from '../src/ui/help.js';

describe('aide', () => {
  it('chaque fiche a son propre nom', () => {
    const ids = searchHelp('').map((topic) => topic.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('trouve la bonne fiche quand on tape une question', () => {
    expect(searchHelp('comment acheter une laisse ?')[0].id).toBe('leash');
    expect(searchHelp('mon cheval est malade')[0].id).toBe('vet');
    expect(searchHelp('avoir des bébés')[0].id).toBe('babies');
    expect(searchHelp('comment agrandir le paddock')[0].id).toBe('grow');
    expect(searchHelp('make the stable bigger')[0].id).toBe('grow');
    expect(searchHelp('').length).toBeGreaterThan(10);
    // 🏘️ La petite ville
    expect(searchHelp('aller en ville')[0].id).toBe('town');
    expect(searchHelp('où est ma voiture')[0].id).toBe('town');
    expect(searchHelp('take the car to town')[0].id).toBe('town');
    // Dressage et concours à l'extérieur
    expect(searchHelp('faire une reprise de dressage')[0].id).toBe('dressage');
    expect(searchHelp('partir au concours en van')[0].id).toBe('shows');
    expect(searchHelp('enter a show elsewhere')[0].id).toBe('shows');
    expect(searchHelp('guide de randonnée')[0].id).toBe('trailGuide'); // 🧭 métier
    expect(searchHelp('trail guide visitors')[0].id).toBe('trailGuide');
    // Quêtes principales et secondaires : passer, enlever, rejoindre
    expect(searchHelp('je suis bloquée avec une quête')[0].id).toBe('quests');
    expect(searchHelp('enlever une quête')[0].id).toBe('quests');
    expect(searchHelp('passer un chapitre de l\'histoire')[0].id).toBe('quests');
    expect(searchHelp('how do I remove a quest')[0].id).toBe('quests');
    // 🤸 Voltige
    expect(searchHelp('faire de la voltige')[0].id).toBe('vaulting');
    expect(searchHelp('acheter un surfaix')[0].id).toBe('vaulting');
    expect(searchHelp('vaulting on the barrel')[0].id).toBe('vaulting');
    // 🤠 Western et cross
    expect(searchHelp('faire du western')[0].id).toBe('western');
    expect(searchHelp('attraper un veau au lasso')[0].id).toBe('western');
    expect(searchHelp('barrel racing')[0].id).toBe('western');
    expect(searchHelp('faire du cross')[0].id).toBe('crossCountry');
    expect(searchHelp('avoir un chien croisé')[0].id).toBe('cross'); // (🐾 les croisés, pas le parcours de troncs)
    // 🐔 Le poulailler
    expect(searchHelp('comment avoir des poules')[0].id).toBe('hens');
    expect(searchHelp('vendre des œufs')[0].id).toBe('hens');
    expect(searchHelp('collect eggs')[0].id).toBe('hens');
  });
});
