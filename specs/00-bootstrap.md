# Spec 00: Workspace & Next.js Bootstrap

Initialize the project inside the current directory:
1. Scaffold Next.js 15 with TypeScript, Tailwind CSS, ESLint, App Router (`src/` directory), and import alias `@/*`.
2. Install dependencies: `@supabase/supabase-js`, `@supabase/ssr`, `lucide-react`, `astronomia`.
3. Install dev dependencies: `vitest`, `@types/node`.
4. Add `"typecheck": "tsc --noEmit"` and `"test": "vitest run"` to `package.json` scripts.
5. Create `.env.example` with:
   - `NEXT_PUBLIC_SUPABASE_URL=`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY=`
   - `SUPABASE_SERVICE_ROLE_KEY=`
6. Copy `.env.example` to `.env.local` and add `.env.local` to `.gitignore`.
7. Run `npm run typecheck` to confirm clean setup.