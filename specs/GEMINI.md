# Project Rules & Engineering Guardrails

## Stack
- Next.js 15 (App Router, TypeScript strict mode)
- Tailwind CSS + Lucide Icons
- Supabase (PostgreSQL + Auth + Row-Level Security)
- Vitest for unit testing

## Non-Negotiable Rules
1. **Deterministic Astrology Only:** Never use LLMs or paid external APIs to calculate Rashi, Nakshatra, Ashtakoota Gunas, or Doshas. All astrological logic must be deterministic TypeScript tested with Vitest.
2. **Privacy First:** Never expose `birth_time`, `phone`, or `email` in public queries. Enforce Supabase RLS.
3. **Verification Gate:** Run `npm run typecheck` and `npm test` after every feature slice and fix all errors before finishing.