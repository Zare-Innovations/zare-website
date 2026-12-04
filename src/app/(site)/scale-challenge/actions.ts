'use server';

import { headers } from 'next/headers';
import { Resend } from 'resend';
import { z } from 'zod';

import { HONEYPOT, isBotSubmit } from '@/lib/honeypot';
import { createRateLimiter } from '@/lib/rate-limit';
import { CONTACT_FROM, RESEND_KEY } from '@/lib/resend-config';
import {
  blueprintEmailHtml,
  blueprintEmailText,
  blueprintSummary,
  buildBlueprint,
  parsePlay,
} from '@/lib/scale-challenge/blueprint-email';
import { careersEmail, email as contactEmail } from '@/constants';

const DELIVER_TO = careersEmail;

export interface BlueprintState {
  status: 'idle' | 'success' | 'error';
  message?: string;
  errors?: Record<string, string>;
  values?: Record<string, string>;
}

const blueprintSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(80),
  email: z.string().trim().email('Please enter a valid email address').max(200),
  company: z.string().trim().max(120).optional().or(z.literal('')),
  play: z.string().min(2).max(2000),
});

const rateLimited = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 5 });

export async function submitBlueprint(
  _prev: BlueprintState,
  formData: FormData,
): Promise<BlueprintState> {
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const values = { ...raw };
  delete values[HONEYPOT];

  const h = await headers();
  const origin = h.get('origin');
  const host = h.get('x-forwarded-host') ?? h.get('host');
  if (origin && host && process.env.NODE_ENV === 'production') {
    try {
      if (new URL(origin).host !== host) {
        return { status: 'error', message: 'Request rejected.', values };
      }
    } catch {
      return { status: 'error', message: 'Request rejected.', values };
    }
  }

  const ip = h.get('x-forwarded-for')?.split(',')[0].trim() ?? h.get('x-real-ip') ?? 'unknown';
  if (rateLimited(ip)) {
    return { status: 'error', message: `Too many submissions. Please email ${contactEmail} directly.`, values };
  }

  if (isBotSubmit(raw)) {
    return { status: 'success' };
  }

  const parsed = blueprintSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      if (key && !errors[key]) errors[key] = issue.message;
    }
    return { status: 'error', message: 'Please check the highlighted fields.', errors, values };
  }

  if (!RESEND_KEY) {
    console.error('No Resend key available. Blueprint lead dropped.');
    return {
      status: 'error',
      message: `Our form is temporarily unavailable. Please email ${contactEmail} and we will reply within one business day.`,
      values,
    };
  }

  const d = parsed.data;
  const play = parsePlay(d.play);
  if (!play) {
    return { status: 'error', message: `We could not read your result. Please play again or email ${contactEmail}.`, values };
  }
  const blueprint = buildBlueprint(play);

  try {
    const resend = new Resend(RESEND_KEY);
    const [blueprintToVisitor, leadToTeam] = await Promise.all([
      resend.emails.send({
        from: CONTACT_FROM,
        to: [d.email],
        replyTo: DELIVER_TO,
        subject: 'Your Scale Challenge team blueprint',
        html: blueprintEmailHtml(d.name, blueprint),
        text: blueprintEmailText(d.name, blueprint),
      }),
      resend.emails.send({
        from: CONTACT_FROM,
        to: [DELIVER_TO],
        replyTo: d.email,
        subject: `Scale Challenge blueprint — ${d.company || d.name}`,
        text: `name: ${d.name}\nemail: ${d.email}\ncompany: ${d.company || '—'}\n\n${blueprintSummary(blueprint)}`,
      }),
    ]);

    if (blueprintToVisitor.error) {
      console.error('Blueprint send error:', blueprintToVisitor.error);
    }

    if (leadToTeam.error) {
      console.error('Blueprint lead send error:', leadToTeam.error);
      return { status: 'error', message: `We could not send that. Please email ${contactEmail} directly.`, values };
    }

    return { status: 'success' };
  } catch (err) {
    console.error('submitBlueprint failed:', err);
    return { status: 'error', message: `Something went wrong. Please email ${contactEmail} directly.`, values };
  }
}
