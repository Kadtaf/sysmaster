import { DeductionEngine } from './deduction-engine';
import type { KnowledgeSnapshot } from './model';
import { extractSymptoms } from './symptom-extractor';
import { CauseTranslationContent, translateKnowledge } from './translation';

const kb: KnowledgeSnapshot = {
  symptoms: [{ code: 'hot', label: 'Le PC chauffe', platform: 'windows', synonyms: ['chauffe'] }],
  causes: [
    {
      code: 'overheating',
      label: 'Surchauffe',
      prior: 0.3,
      explanation: 'Trop chaud.',
      actionPlan: [{ step: 'Mesurer les températures', why: 'Confirmer', risk: 'none' }],
    },
  ],
  rules: [{ symptomCode: 'hot', causeCode: 'overheating', likelihood: 0.9, rationale: 'Signe direct.' }],
  evidencePatterns: [{ name: 'Arrêt thermique', pattern: 'thermal', causeCode: 'overheating', boost: 3 }],
};

const en: CauseTranslationContent = {
  label: 'Overheating',
  explanation: 'Too hot.',
  actionPlan: [{ step: 'Measure temperatures', why: 'Confirm' }],
  rules: { hot: 'Direct sign.' },
  evidence: { 'Arrêt thermique': 'Thermal shutdown' },
};

describe('translateKnowledge', () => {
  it('traduit les textes et garde codes, probabilités, risques et motifs', () => {
    const t = translateKnowledge(kb, new Map([['overheating', en]]), new Map([['hot', { label: 'The PC gets hot', synonyms: ['gets hot'] }]]));
    expect(t.causes[0]).toEqual({ ...kb.causes[0], label: 'Overheating', explanation: 'Too hot.', actionPlan: [{ step: 'Measure temperatures', why: 'Confirm', risk: 'none' }] });
    expect(t.rules[0]).toEqual({ ...kb.rules[0], rationale: 'Direct sign.' });
    expect(t.evidencePatterns[0]).toEqual({ ...kb.evidencePatterns[0], name: 'Thermal shutdown' });
    expect(t.symptoms[0]).toEqual({ code: 'hot', label: 'The PC gets hot', platform: 'windows', synonyms: ['gets hot', 'chauffe'] });
    // Les mots des deux langues reconnaissent le symptôme.
    expect(extractSymptoms('my PC gets hot', t.symptoms)).toEqual(['hot']);
    expect(extractSymptoms('mon PC chauffe', t.symptoms)).toEqual(['hot']);
  });

  it('garde le plan français si le plan traduit n’a pas le même nombre d’étapes', () => {
    const t = translateKnowledge(kb, new Map([['overheating', { ...en, actionPlan: [] }]]), new Map());
    expect(t.causes[0].actionPlan).toEqual(kb.causes[0].actionPlan);
    expect(t.causes[0].label).toBe('Overheating');
  });

  it('laisse intact ce qui n’est pas traduit', () => {
    expect(translateKnowledge(kb, new Map(), new Map())).toEqual(kb);
  });

  it('le moteur raisonne dans la langue demandée, avec les mêmes probabilités', () => {
    const t = translateKnowledge(kb, new Map([['overheating', en]]), new Map([['hot', { label: 'The PC gets hot', synonyms: [] }]]));
    const fr = new DeductionEngine(kb).rank(['hot'], 'thermal');
    const english = new DeductionEngine(t, 'en').rank(['hot'], 'thermal');
    expect(english.hypotheses.map((h) => h.probability)).toEqual(fr.hypotheses.map((h) => h.probability));
    expect(english.confidence).toBe(fr.confidence);
    expect(english.hypotheses[0].reasoning).toEqual([
      '“The PC gets hot” is common with this cause (90%): Direct sign.',
      'The log contains “Thermal shutdown”, a direct clue for this cause (weight ×3).',
    ]);
    expect(fr.hypotheses[0].reasoning[0]).toBe('« Le PC chauffe » est fréquent avec cette cause (90 %) : Signe direct.');
  });
});
