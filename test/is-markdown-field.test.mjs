/**
 * Which fields a reader draws as Markdown (src/card-fields.ts, 4.261.0): the rule of the first reader that drew them,
 * run on the built package. Equal to that reader's own function on every field of the 22 types and on custom names
 * (732 inputs, 0 differ, when it was taken); these cases hold the rule's edges.
 */
import { describe, expect, it } from './expect.mjs';
import { FIELD_SCHEMA, isMarkdownField } from '../dist/index.js';

const ONE_LINE = ['name', 'supertype', 'subtype', 'image_url'];
const READ_BY_PROGRAMS = [['map', 'background_color'], ['pin', 'element_type'], ['zone', 'shape']];

describe('isMarkdownField', () => {
  it('draws the prose fields, a story among them', () => {
    expect(isMarkdownField('character', 'description')).toBe(true);
    expect(isMarkdownField('character', 'background')).toBe(true);
    expect(isMarkdownField('narrative', 'story')).toBe(true);
    expect(isMarkdownField('law', 'declaration')).toBe(true);
    expect(isMarkdownField('zone', 'description')).toBe(true);
  });

  it('keeps the four one-line fields as text on every type', () => {
    for (const type of Object.keys(FIELD_SCHEMA)) {
      for (const field of ONE_LINE) {
        expect(FIELD_SCHEMA[type][field]?.type).toBe('text');
        expect(isMarkdownField(type, field)).toBe(false);
      }
    }
  });

  it('keeps the three fields a program reads as text, and only on their own type', () => {
    for (const [type, field] of READ_BY_PROGRAMS) {
      expect(FIELD_SCHEMA[type][field]?.type).toBe('text');
      expect(isMarkdownField(type, field)).toBe(false);
    }
  });

  it('answers true exactly for the schema text fields left after those seven', () => {
    let drawn = 0;
    for (const [type, fields] of Object.entries(FIELD_SCHEMA)) {
      for (const [field, def] of Object.entries(fields)) {
        const kept = ONE_LINE.includes(field) || READ_BY_PROGRAMS.some(([t, f]) => t === type && f === field);
        expect(isMarkdownField(type, field)).toBe(def.type === 'text' && !kept);
        if (isMarkdownField(type, field)) drawn++;
      }
    }
    expect(drawn > 0).toBe(true);
  });

  it('never draws a link or a number', () => {
    expect(isMarkdownField('character', 'birthplace')).toBe(false);
    expect(isMarkdownField('character', 'birth_date')).toBe(false);
    expect(isMarkdownField('pin', 'element_id')).toBe(false);
    expect(isMarkdownField('pin', 'x')).toBe(false);
  });

  it('answers false for a field the schema does not name, and for a type that is not one of the 22 keys', () => {
    for (const field of ['x_notes', 'atlas_aliases', 'custom', 'id', 'type', 'world', 'created_at', '', 'constructor', '__proto__', 'toString']) {
      expect(isMarkdownField('character', field)).toBe(false);
    }
    for (const type of ['Character', 'CHARACTER', 'world', 'unknown', '', 'constructor', '__proto__']) {
      expect(isMarkdownField(type, 'description')).toBe(false);
    }
  });

  it('reads own keys only: a name on the object prototype answers false as the type, the field or both', () => {
    for (const name of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
      expect(isMarkdownField(name, 'description')).toBe(false);
      expect(isMarkdownField('character', name)).toBe(false);
      expect(isMarkdownField(name, name)).toBe(false);
    }
  });
});
