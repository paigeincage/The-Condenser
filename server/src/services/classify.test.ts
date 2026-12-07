import { describe, expect, it } from 'vitest';
import {
  classifyByKeyword,
  classifyBySection,
  detectPriority,
  normalizeClassificationText,
} from './classify';

describe('deterministic trade classification', () => {
  it('normalizes punctuation and whitespace without fuzzy word matching', () => {
    expect(normalizeClassificationText('  Garage-door / OPENER!  ')).toBe('garage door opener');
    expect(classifyByKeyword('Investigate the orange discoloration')).toBeNull();
    expect(classifyByKeyword('The proposed repair is proven')).toBeNull();
  });

  it('uses specific phrases and documented cross-trade rules', () => {
    expect(classifyByKeyword('Adjust the garage door track')?.trade).toBe('Garage Door');
    expect(classifyByKeyword('Re-caulk around the shower')?.trade).toBe('Trim / Baseboard / Caulk');
    expect(classifyByKeyword('Replace damaged kick-out flashing')?.trade).toBe('Roofing');
    expect(classifyByKeyword('Open the blocked masonry weep holes')?.trade).toBe('Masonry / Stone');
    expect(classifyByKeyword('Breaker trips whenever the oven runs')?.trade).toBe('Electrical');
    expect(classifyByKeyword('Repair cracked grout beside the cabinet')?.trade).toBe('Stairs / Flooring');
    expect(classifyByKeyword('Grounding is missing near the water heater')?.trade).toBe('Electrical');
    expect(classifyByKeyword('Cracked shower glass')?.trade).toBe('Mirrors / Shower Glass');
  });

  it('handles plural stems, expanded residential terms, and section fallbacks without AI', () => {
    expect(classifyByKeyword('Baseboards — Repair')?.trade).toBe('Trim / Baseboard / Caulk');
    expect(classifyByKeyword('Damage to Cabinets')?.trade).toBe('Cabinets / Countertops');
    expect(classifyByKeyword('Missing bulbs')?.trade).toBe('Electrical');
    expect(classifyByKeyword('Fire ants')?.trade).toBe('Pest Control');
    expect(classifyByKeyword('Heads spraying on fence')?.trade).toBe('Landscaping / Irrigation');
    expect(classifyBySection('Branch Circuits, Connected Devices, and Fixtures')).toBe('Electrical');
    expect(classifyBySection('Drains, Wastes, and Vents')).toBe('Plumbing');
    expect(classifyBySection('Landscape Irrigation (Sprinkler) Systems')).toBe('Landscaping / Irrigation');
  });

  it('leaves unknown or exactly ambiguous evidence unclassified', () => {
    expect(classifyByKeyword('Owner review required')).toBeNull();
    expect(classifyByKeyword('Paint and clean')).toBeNull();
  });
});

describe('deterministic priority detection', () => {
  it('matches complete words and phrases', () => {
    expect(detectPriority('Molding is loose')).toBe('normal');
    expect(detectPriority('Active leak below the kitchen sink')).toBe('elevated');
    expect(detectPriority('This wiring is not to code')).toBe('hot');
  });

  it('ignores negated and resolved hazards', () => {
    expect(detectPriority('This is not urgent')).toBe('normal');
    expect(detectPriority('No evidence of mold was observed')).toBe('normal');
    expect(detectPriority('The active leak has been repaired')).toBe('normal');
    expect(detectPriority('Mold was not detected')).toBe('normal');
  });

  it('keeps a separate active hazard even when another one is negated', () => {
    expect(detectPriority('No active leak; however, water damage is visible')).toBe('hot');
    expect(detectPriority('This is not only urgent, it is a safety concern')).toBe('hot');
  });
});
