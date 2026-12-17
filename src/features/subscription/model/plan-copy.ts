import type { Plan } from '@entities/subscription';

// The words that describe each plan. The features and limits come from the server; only this text is written in the app.
export const PLAN_COPY: Record<Plan, { tagline: string; summary: string; audience: string }> = {
  free: {
    tagline: 'The basics, free',
    summary: 'Keep your health profile, health log, vitals, medical QR, Move and family health. Upload lab reports, scan your fridge and scan your meals and use the calorie tracker with its dietary chart, up to the limit.',
    audience: 'For getting started',
  },
  plus: {
    tagline: 'Higher limits, plus the briefings',
    summary: 'Everything in Free, with more lab report uploads, other report types, fridge and meal scans, plus the social features and the environmental briefing.',
    audience: 'For regular check-ins',
  },
  pro: {
    tagline: 'The full set',
    summary: 'Everything in Plus, with the most uploads and scans, plus Fit me.',
    audience: 'For the full picture',
  },
};
