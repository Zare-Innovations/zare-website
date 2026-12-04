'use server';

import { headers } from 'next/headers';
import { Resend } from 'resend';

import { inquirySchema, LABELS } from '@/lib/inquiry-schema';
import { HONEYPOT, isBotSubmit } from '@/lib/honeypot';
import { createRateLimiter } from '@/lib/rate-limit';
import { CONTACT_FROM, RESEND_KEY } from '@/lib/resend-config';
import { careersEmail, email as contactEmail } from '@/constants';

const DELIVER_TO = careersEmail;

export interface InquiryState {
  status: 'idle' | 'success' | 'error';
  message?: string;
  errors?: Record<string, string>;
  values?: Record<string, string>;
}

const rateLimited = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 5 });

function renderBody(data: Record<string, unknown>): string {
  const label = (v: unknown) =>
    typeof v === 'string' && LABELS[v] ? LABELS[v] : String(v);

  return Object.entries(data)
    .map(([k, v]) => `${k}: ${label(v)}`)
    .join('\n');
}

export async function submitInquiry(
  _prev: InquiryState,
  formData: FormData,
): Promise<InquiryState> {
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

  const ip =
    h.get('x-forwarded-for')?.split(',')[0].trim() ??
    h.get('x-real-ip') ??
    'unknown';

  if (rateLimited(ip)) {
    return {
      status: 'error',
      message: `Too many submissions. Please email ${contactEmail} directly.`,
      values,
    };
  }

  if (isBotSubmit(raw)) {
    return { status: 'success' };
  }

  const parsed = inquirySchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      if (key && !errors[key]) errors[key] = issue.message;
    }
    return {
      status: 'error',
      message: 'Please check the highlighted fields.',
      errors,
      values,
    };
  }

  if (!RESEND_KEY) {
    console.error('No Resend key available. Inquiry dropped.');
    return {
      status: 'error',
      message: `Our form is temporarily unavailable. Please email ${contactEmail} and we will reply within one business day.`,
      values,
    };
  }

  const data = parsed.data;
  const subjectKind =
    data.pathway === 'project' ? 'Project inquiry' : 'Embedded team inquiry';

  try {
    const resend = new Resend(RESEND_KEY);
    const { error } = await resend.emails.send({
      from: CONTACT_FROM,
      to: [DELIVER_TO],
      replyTo: data.email,
      subject: `${subjectKind} — ${data.company}`,
      text: renderBody(data),
    });

    if (error) {
      console.error('Inquiry send error:', error);
      return {
        status: 'error',
        message: `We could not send that. Please email ${contactEmail} directly.`,
        values,
      };
    }

    return { status: 'success' };
  } catch (err) {
    console.error('submitInquiry failed:', err);
    return {
      status: 'error',
      message: `Something went wrong. Please email ${contactEmail} directly.`,
      values,
    };
  }
}
