export const HONEYPOT = 'hp_extra';

export const HONEYPOT_INPUT_PROPS = {
  name: HONEYPOT,
  type: 'text',
  tabIndex: -1,
  autoComplete: 'off',
  'data-1p-ignore': true,
  'data-lpignore': 'true',
  'data-bwignore': 'true',
  'data-form-type': 'other',
} as const;

export function isBotSubmit(raw: Record<string, unknown>): boolean {
  const trap = typeof raw[HONEYPOT] === 'string' ? raw[HONEYPOT].trim().toLowerCase() : '';
  if (!trap) return false;
  const own = Object.entries(raw)
    .filter(([k, v]) => k !== HONEYPOT && typeof v === 'string')
    .map(([, v]) => (v as string).trim().toLowerCase());
  return !own.includes(trap);
}
