import { consultationLink, siteName, siteUrl } from '@/constants';
import { EVENTS, MISSIONS, ROLES, SOURCES, type RoleKey, type SourceIndex } from '@/content/scale-challenge';
import { archetype, calc, fmtPrice, fmtUsd, insight, rank, score } from './engine';
import { applyEvents, type EventChoices } from './events';
import { fullyEmbeddedCost, resultCta } from './result-cta';

export interface Play {
  mi: number;
  team: Partial<Record<RoleKey, SourceIndex>>;
  events: EventChoices;
}

export function parsePlay(json: string): Play | null {
  let v: unknown;
  try {
    v = JSON.parse(json);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object') return null;
  const { mi, team, events } = v as Record<string, unknown>;
  if (typeof mi !== 'number' || !Number.isInteger(mi) || !MISSIONS[mi]) return null;
  if (!team || typeof team !== 'object' || Array.isArray(team)) return null;
  const roles = MISSIONS[mi].roles as string[];
  const picks: Partial<Record<RoleKey, SourceIndex>> = {};
  for (const [k, si] of Object.entries(team)) {
    if (!roles.includes(k) || (si !== 0 && si !== 1 && si !== 2)) return null;
    picks[k as RoleKey] = si;
  }
  if (Object.keys(picks).length === 0) return null;
  if (!Array.isArray(events) || events.length !== EVENTS.length) return null;
  const choices: EventChoices = [];
  for (let i = 0; i < EVENTS.length; i++) {
    const c = events[i];
    if (c === null) choices.push(null);
    else if (typeof c === 'number' && Number.isInteger(c) && EVENTS[i].choices[c]) choices.push(c);
    else return null;
  }
  return { mi, team: picks, events: choices };
}

export function buildBlueprint(play: Play) {
  const { mods, notes } = applyEvents(play.mi, play.team, play.events);
  const c = calc({ mi: play.mi, team: play.team, mods });
  const sc = score(c, mods);
  const [title, description] = archetype(c);
  const embAll = fullyEmbeddedCost(c);
  const saved = c.localAll - c.spent;
  const saving =
    saved >= 50
      ? { label: 'Saved vs hiring in-house', value: saved, note: `over the ${c.m.days}-day mission` }
      : { label: 'Zare would save you', value: Math.max(0, c.spent - embAll), note: 'with the same team on Zare' };
  return {
    mission: c.m.name,
    over: c.spent > c.m.budget,
    title,
    description,
    score: sc,
    rank: rank(sc),
    mix: [
      { count: c.nLocal, label: `${c.nLocal} in-house hire${c.nLocal > 1 ? 's' : ''}`, color: SOURCES[0].color },
      { count: c.nOut, label: `${c.nOut} agency package${c.nOut > 1 ? 's' : ''}`, color: SOURCES[1].color },
      { count: c.nEmb, label: `${c.nEmb} Zare embedded`, color: SOURCES[2].color },
    ].filter((x) => x.count > 0),
    saving,
    spent: c.spent,
    budget: c.m.budget,
    team: c.m.roles.map((k, i) => {
      const p = c.picked[i];
      return {
        role: ROLES[k],
        source: p ? SOURCES[p.si].label : null,
        color: p ? SOURCES[p.si].color : null,
        name: p?.name ?? null,
        monthly: p?.monthly ?? 0,
        deploy: p?.deploy ?? 0,
      };
    }),
    bars: [
      { label: 'All in-house', value: c.localAll, color: SOURCES[0].color, strong: false },
      { label: 'All agency', value: c.outAll, color: SOURCES[1].color, strong: false },
      { label: 'All Zare embedded', value: embAll, color: SOURCES[2].color, strong: false },
      { label: 'Your mix', value: c.spent, color: '#ffffff', strong: true },
    ],
    events: EVENTS.map((ev, i) => ({ title: ev.title, note: notes[i] })),
    insight: insight(c),
    cta: resultCta(c).text,
  };
}

export type Blueprint = ReturnType<typeof buildBlueprint>;

const BOOKING_URL = `${consultationLink}?utm_source=scale-challenge&utm_medium=email&utm_campaign=blueprint`;

const INK = '#020f18';
const HIGHLIGHT = '#0d2f38';
const HIGHLIGHT_RULE = '#1c5a62';
const RULE = '#10363f';
const STRONG = '#ffffff';
const BODY = '#bcc9ce';
const MUTED = '#7e9aa1';
const ACCENT = '#40c1c7';
const ACCENT_CONTRAST = '#03141d';
const OK = '#34d399';
const WARN = '#f5b458';
const BAD = '#f47272';

const SANS = "Manrope,'Segoe UI',Helvetica,Arial,sans-serif";
const DISPLAY = "Sora,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "'IBM Plex Mono',Menlo,Consolas,monospace";

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const deployColor = (days: number) => (days <= 14 ? OK : days <= 21 ? WARN : BAD);

const label = (text: string, color = MUTED) =>
  `<p style="margin:0;font-family:${MONO};font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${color};">${esc(text)}</p>`;

function stat(
  title: string,
  value: string,
  note: string,
  opts: { highlight?: boolean; valueColor?: string; noteHtml?: string; full?: boolean } = {},
) {
  const box = opts.highlight
    ? `background:${HIGHLIGHT};background-image:linear-gradient(135deg,rgba(64,193,199,.18),rgba(79,172,254,.06));border:1px solid ${HIGHLIGHT_RULE};`
    : `border:1px solid ${RULE};`;
  return `<td class="stack" width="${opts.full ? 100 : 50}%" valign="top" style="${box}padding:20px;">
        ${label(title)}
        <p style="margin:10px 0 0;font-family:${MONO};font-size:28px;line-height:1;color:${opts.valueColor ?? STRONG};">${value}</p>
        ${opts.noteHtml ?? `<p style="margin:8px 0 0;font-size:13px;color:${MUTED};">${esc(note)}</p>`}
      </td>`;
}

const GAP = `<td class="gap" width="12" style="width:12px;font-size:0;line-height:0;">&nbsp;</td>`;

export function blueprintEmailHtml(name: string, b: Blueprint): string {
  const scale = Math.max(...b.bars.map((x) => x.value), 1);
  const budgetNote = b.over
    ? `${fmtUsd(b.spent - b.budget)} over the ${fmtUsd(b.budget)} budget`
    : `${fmtUsd(b.budget - b.spent)} under the ${fmtUsd(b.budget)} budget`;
  const preheader = `${b.title} · ${b.score}/1000 · ${fmtUsd(b.saving.value)} ${b.saving.label.toLowerCase()}.`;

  const teamRows = b.team
    .map((t, i) => {
      const last = i === b.team.length - 1;
      const line = last ? '' : `border-bottom:1px solid ${RULE};`;
      const who = t.source
        ? `<p style="margin:4px 0 0;font-family:${MONO};font-size:11px;letter-spacing:.08em;color:${t.color};">${esc(t.source)} · ${esc(t.name ?? '')}</p>`
        : `<p style="margin:4px 0 0;font-family:${MONO};font-size:11px;letter-spacing:.08em;color:${MUTED};">NOT FILLED</p>`;
      const cost = t.source
        ? `<p style="margin:0;font-family:${MONO};font-size:14px;color:${STRONG};">${fmtPrice(t.monthly)}/mo</p>
          <p style="margin:4px 0 0;font-size:12px;color:${deployColor(t.deploy)};">starts in ${t.deploy} days</p>`
        : '';
      return `<tr>
        <td style="padding:14px 18px;${line}">
          <p style="margin:0;font-size:15px;font-weight:600;color:${STRONG};">${esc(t.role)}</p>
          ${who}
        </td>
        <td align="right" valign="top" style="padding:14px 18px;${line}white-space:nowrap;">${cost}</td>
      </tr>`;
    })
    .join('');

  const bars = b.bars
    .map((x, i) => {
      const pct = Math.max(1, Math.round((x.value / scale) * 100));
      const rest = pct < 100 ? `<td height="10" style="height:10px;background:${RULE};font-size:0;line-height:0;">&nbsp;</td>` : '';
      const text = x.strong ? `font-weight:600;color:${STRONG};` : `color:${MUTED};`;
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td style="font-size:13px;${text}">${esc(x.label)}</td>
          <td align="right" style="font-family:${MONO};font-size:13px;color:${x.strong ? STRONG : MUTED};">${fmtUsd(x.value)}</td>
        </tr></table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 ${i === b.bars.length - 1 ? 0 : 16}px;"><tr>
          <td width="${pct}%" height="10" style="height:10px;background:${x.color};font-size:0;line-height:0;">&nbsp;</td>${rest}
        </tr></table>`;
    })
    .join('');

  const events = b.events.some((e) => e.note)
    ? `<p style="margin:24px 0 8px;padding-top:20px;border-top:1px solid ${RULE};font-family:${MONO};font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${MUTED};">What the events did</p>
        ${b.events
          .map(
            (e) =>
              `<p style="margin:0 0 6px;font-size:13px;line-height:1.55;color:${MUTED};"><span style="color:${BODY};">${esc(e.title)}:</span> ${esc(e.note ?? 'not answered')}</p>`,
          )
          .join('')}`
    : '';

  const rules = [
    { word: 'HIRE', color: SOURCES[0].color, text: 'when the role belongs permanently inside the organization.' },
    { word: 'OUTSOURCE', color: SOURCES[1].color, text: 'when someone else should own a defined outcome.' },
    { word: 'EMBED', color: SOURCES[2].color, text: 'when you need more people working inside your existing operation.' },
  ]
    .map(
      (r) =>
        `<td class="stack" width="33%" valign="top" style="padding:20px;font-size:13px;line-height:1.55;color:${MUTED};"><span style="font-weight:700;color:${r.color};">${r.word}</span> ${r.text}</td>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>Your Scale Challenge team blueprint</title>
<link href="https://fonts.googleapis.com/css2?family=Sora:wght@600;700&family=Manrope:wght@400;600&family=IBM+Plex+Mono:wght@500&display=swap" rel="stylesheet">
<style>
  body { margin: 0; padding: 0; background: ${INK}; }
  a { color: ${ACCENT}; }
  @media (max-width: 620px) {
    .wrap { padding: 24px 16px !important; }
    .stack { display: block !important; width: 100% !important; box-sizing: border-box; }
    .gap { height: 12px !important; display: block !important; width: 100% !important; }
    .h1 { font-size: 30px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${INK};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${INK};">
<tr><td align="center" class="wrap" style="padding:40px 20px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;font-family:${SANS};color:${BODY};">

  <tr><td style="padding-bottom:28px;border-bottom:1px solid ${RULE};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td valign="middle"><a href="${siteUrl}" style="text-decoration:none;"><img src="${siteUrl}/email/zare-logo.png" width="131" height="48" alt="Zare Innovations" style="display:block;border:0;width:131px;height:48px;font-family:${DISPLAY};font-size:18px;font-weight:700;line-height:48px;color:${ACCENT};"></a></td>
      <td valign="middle" align="right" style="font-family:${MONO};font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:${MUTED};">Scale Challenge<br>Team blueprint</td>
    </tr></table>
  </td></tr>

  <tr><td style="padding-top:32px;">
    <p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:${BODY};">Hi ${esc(name)}, here is the team blueprint from the mission you just played.</p>
    <p style="margin:0;font-family:${MONO};font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:${ACCENT};">${b.over ? 'Mission complete, over budget' : 'Mission accomplished'} · ${esc(b.mission)}</p>
    <h1 class="h1" style="margin:14px 0 0;font-family:${DISPLAY};font-size:36px;line-height:1.15;font-weight:700;color:${STRONG};">${esc(b.title)}</h1>
    <p style="margin:12px 0 0;font-size:16px;line-height:1.6;color:${MUTED};">${esc(b.description)}</p>
    <p style="margin:16px 0 0;font-family:${MONO};font-size:13px;">${b.mix
      .map((x) => `<span style="color:${x.color};">&#9679;&nbsp;${esc(x.label)}</span>`)
      .join('&nbsp;&nbsp;&nbsp;&nbsp;')}</p>
  </td></tr>

  <tr><td style="padding-top:28px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      ${stat(b.saving.label, fmtUsd(b.saving.value), b.saving.note, { highlight: true, valueColor: b.saving.label.startsWith('Saved') ? OK : ACCENT })}
      ${GAP}
      ${stat('Your team cost', fmtUsd(b.spent), budgetNote, { valueColor: b.over ? BAD : STRONG })}
    </tr></table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;"><tr>
      ${stat('Scale score', `${b.score}<span style="font-size:15px;color:${MUTED};"> / 1000</span>`, '', {
        noteHtml: `<p style="margin:8px 0 0;font-family:${MONO};font-size:12px;letter-spacing:.08em;color:${ACCENT};">RANK · ${esc(b.rank.toUpperCase())}</p>`,
        full: true,
      })}
    </tr></table>
  </td></tr>

  <tr><td style="padding-top:36px;">
    <p style="margin:0 0 12px;font-family:${MONO};font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:${MUTED};">Your team</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${RULE};">${teamRows}</table>
  </td></tr>

  <tr><td style="padding-top:36px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${RULE};">
      <tr><td style="padding:24px;">
        <p style="margin:0 0 20px;font-family:${MONO};font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:${MUTED};">The same mission, four ways</p>
        ${bars}
        ${events}
        <p style="margin:24px 0 0;padding-top:20px;border-top:1px solid ${RULE};font-size:14px;line-height:1.65;color:${BODY};">${esc(b.insight)}</p>
      </td></tr>
    </table>
  </td></tr>

  <tr><td style="padding-top:16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${RULE};">
      <tr><td align="center" style="padding:32px 24px;">
        <p style="margin:0 auto;max-width:440px;font-family:${DISPLAY};font-size:20px;line-height:1.4;font-weight:600;color:${STRONG};">${esc(b.cta)}</p>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px auto 0;"><tr>
          <td style="border-radius:6px;background:${ACCENT};">
            <a href="${esc(BOOKING_URL)}" style="display:inline-block;padding:14px 28px;font-family:${SANS};font-size:15px;font-weight:700;color:${ACCENT_CONTRAST};text-decoration:none;border-radius:6px;">Book a 30-minute call</a>
          </td>
        </tr></table>
        <p style="margin:16px 0 0;font-size:13px;color:${MUTED};">Or reply to this email. A strategist will follow up with real numbers for your roles and market within one business day.</p>
      </td></tr>
    </table>
  </td></tr>

  <tr><td style="padding-top:16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${RULE};"><tr>${rules}</tr></table>
  </td></tr>

  <tr><td style="padding-top:32px;">
    <p style="margin:0;font-family:${MONO};font-size:11px;line-height:1.7;color:${MUTED};">Figures are illustrative. In-house is the full US cost of an employee; agency rates are an average across India, the Philippines, Ukraine and Europe; Zare rates are ${esc(siteName)}&rsquo; published monthly rates.</p>
    <p style="margin:20px 0 0;padding-top:20px;border-top:1px solid ${RULE};font-size:13px;color:${MUTED};">
      <a href="${siteUrl}/scale-challenge" style="color:${ACCENT};text-decoration:none;">Play the Scale Challenge again</a>
      &nbsp;·&nbsp;
      <a href="${siteUrl}" style="color:${ACCENT};text-decoration:none;">zareinnovations.com</a>
    </p>
    <p style="margin:12px 0 0;font-size:12px;color:${MUTED};">You received this because you asked for your blueprint at zareinnovations.com.</p>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}

export function blueprintSummary(b: Blueprint): string {
  return [
    `Mission: ${b.mission}`,
    `Result: ${b.title} · Score ${b.score}/1000 · ${b.rank}`,
    `Mix: ${b.mix.map((x) => x.label).join(', ')}`,
    '',
    'Team:',
    ...b.team.map((t) =>
      t.source ? `- ${t.role}: ${t.source} (${t.name}), ${fmtPrice(t.monthly)}/mo, starts in ${t.deploy} days` : `- ${t.role}: not filled`,
    ),
    '',
    `Team cost: ${fmtUsd(b.spent)} (budget ${fmtUsd(b.budget)})`,
    `${b.saving.label}: ${fmtUsd(b.saving.value)}`,
    '',
    'The same mission, four ways:',
    ...b.bars.map((x) => `- ${x.label}: ${fmtUsd(x.value)}`),
    ...(b.events.some((e) => e.note) ? ['', 'What the events did:', ...b.events.map((e) => `- ${e.title}: ${e.note ?? 'not answered'}`)] : []),
    '',
    b.insight,
  ].join('\n');
}

export function blueprintEmailText(name: string, b: Blueprint): string {
  return [
    `Hi ${name},`,
    '',
    'Here is the team blueprint from the mission you just played.',
    '',
    blueprintSummary(b),
    '',
    b.cta,
    `Book a call: ${BOOKING_URL}`,
    '',
    'Figures are illustrative. A strategist will follow up with the real numbers for your roles and market within one business day. Reply to this email if you would like to talk sooner.',
    '',
    siteName,
  ].join('\n');
}
