import {
  buildFields,
  buildFileSlots,
  checkAnswers,
  FieldType,
  missingFiles,
  RequirementField,
} from './form';
import { DOCUMENT_TYPE_GROUPS } from './document-types';

const field = (
  type: FieldType,
  over: Partial<RequirementField> = {},
): RequirementField => ({
  id: 'f',
  type,
  label: 'Question',
  hint: null,
  required: true,
  options: ['One', 'Two', 'Three'],
  ...over,
});

const check = (type: FieldType, value: unknown, over = {}) => {
  const { answers, problems } = checkAnswers([field(type, over)], { f: value });
  return problems.f ?? answers.f ?? null;
};

describe('checkAnswers', () => {
  it.each<[FieldType, unknown, unknown]>([
    ['text', '  hi  ', 'hi'],
    ['text', '   ', 'required'],
    ['text', undefined, 'required'],
    ['text', 5, 'invalid'],
    ['text', 'a'.repeat(501), 'too_long'],
    ['long_text', 'a'.repeat(501), 'a'.repeat(501)],
    ['number', '7,5', '7.5'],
    ['number', 6.5, '6.5'],
    ['number', '00860012345678901234567', '00860012345678901234567'],
    ['number', '0x10', 'invalid'],
    ['number', '1e5', 'invalid'],
    ['number', true, 'invalid'],
    ['date', '2027-02-28', '2027-02-28'],
    ['date', '2027-02-30', 'invalid'],
    ['date', '28.02.2027', 'invalid'],
    ['email', 'a@b.uz', 'a@b.uz'],
    ['email', 'a@b', 'invalid'],
    ['phone', '+998 (90) 123-45-67', '+998 (90) 123-45-67'],
    ['phone', '12', 'invalid'],
    ['link', 'example.com/x', 'https://example.com/x'],
    ['link', 'javascript:alert(1)', 'invalid'],
    ['link', 'nonsense', 'invalid'],
    ['choice', 'Two', 'Two'],
    ['choice', 'Four', 'invalid'],
    ['choices', ['Three', 'One', 'One'], ['One', 'Three']],
    ['choices', [], 'required'],
    ['choices', ['Four'], 'invalid'],
    ['choices', 'One', 'invalid'],
    ['yes_no', false, false],
    ['yes_no', 'false', 'invalid'],
  ])('%s %j', (type, value, expected) => {
    expect(check(type, value)).toEqual(expected);
  });

  it('lets an optional question go unanswered, but not badly answered', () => {
    expect(check('date', '', { required: false })).toBeNull();
    expect(check('date', 'soon', { required: false })).toBe('invalid');
  });

  it('ignores answers to questions that are not asked', () => {
    const { answers } = checkAnswers([], { __proto__x: 'a', other: 'b' });
    expect(answers).toEqual({});
  });
});

describe('buildFields', () => {
  it('keeps the ids it gave and no others', () => {
    const [first] = buildFields([{ type: 'text', label: 'A' }]);
    const [kept, copy, foreign] = buildFields(
      [
        { id: first.id, type: 'text', label: 'A2' },
        { id: first.id, type: 'text', label: 'Copy' },
        { id: 'mine', type: 'text', label: 'B' },
      ],
      [first],
    );
    expect(kept.id).toBe(first.id);
    expect(copy.id).not.toBe(first.id);
    expect(foreign.id).not.toBe('mine');
  });

  it('cleans options and needs two of them', () => {
    const [f] = buildFields([
      { type: 'choice', label: 'A', options: [' x ', 'x', '', 'y'] },
    ]);
    expect(f.options).toEqual(['x', 'y']);
    expect(() =>
      buildFields([{ type: 'choice', label: 'A', options: ['x', 'x'] }]),
    ).toThrow('at least two options');
    expect(() => buildFields([{ type: 'text', label: ' ' }])).toThrow();
  });
});

describe('buildFileSlots', () => {
  it('takes a listed type or a typed name', () => {
    const [listed, typed] = buildFileSlots([
      { type: 'IELTS', name: 'ignored' },
      { name: ' Letter ' },
    ]);
    expect(listed).toMatchObject({ type: 'IELTS', name: null, required: true });
    expect(typed).toMatchObject({ type: null, name: 'Letter' });
    expect(() => buildFileSlots([{ type: 'NOPE' }])).toThrow('Unknown');
    expect(() => buildFileSlots([{ name: '' }])).toThrow('needs a name');
  });

  it('finds the required files nobody sent', () => {
    const slots = buildFileSlots([
      { type: 'IELTS' },
      { type: 'CV', required: false },
      { name: 'Letter' },
    ]);
    expect(missingFiles(slots, [{ slotId: slots[2].id }])).toEqual({
      [slots[0].id]: 'required',
    });
  });
});

it('names every document type once, in three languages', () => {
  const types = DOCUMENT_TYPE_GROUPS.flatMap((g) => g.types);
  expect(new Set(types.map((t) => t.code)).size).toBe(types.length);
  for (const t of types) {
    expect(t.label.en && t.label.ru && t.label.uz).toBeTruthy();
  }
});
