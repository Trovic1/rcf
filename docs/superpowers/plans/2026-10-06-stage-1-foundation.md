# Stage 1 — Foundation (Accounts, Approval, App Shell, APK) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working RCF Media Hub app (web + Android APK) where members sign up with phone + password, executives approve them, and approved members see the tabbed app shell (Home · OBS · Power · Roster · Admin).

**Architecture:** React + TypeScript single-page app built with Vite, styled with Tailwind v4. Supabase provides Postgres, auth and row-level security. Phone numbers are normalized to `+234XXXXXXXXXX` and mapped to a synthetic auth email (`234XXXXXXXXXX@phone.rcfmedia.app`), so we get phone + password login without paying for SMS. Capacitor wraps the same build as an Android APK, built in GitHub Actions so the developer PC needs no Android SDK.

**Tech Stack:** Vite 7, React 19, TypeScript 5, react-router 7, Tailwind CSS 4, @supabase/supabase-js 2, Vitest 3 + Testing Library + jsdom, Capacitor 7 (Android), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-10-06-media-hub-design.md` (sections 2, 3, 4.5 members part, 5 `members` table, 8 pending/deactivated handling, 11).

## Global Constraints

- Roles: `organizer` | `executive`. Statuses: `pending` | `approved` | `deactivated`. Units: `sound` | `stage` | `multimedia` | `power`. Levels: 100, 200, 300, 400, 500.
- New sign-ups are `pending` organizers; they cannot read any data except their own member row until approved.
- Login is phone number + password. No SMS codes.
- Permissions are enforced in the database (RLS), not only in the UI.
- First executive: Aniekan Victory, promoted via SQL after signing up.
- Timezone for anything time-related: `Africa/Lagos`.
- Android app id `org.rcf.mediahub`, app name `RCF Media Hub`.
- Commits are authored as Aniekan Victory <trovic101@gmail.com>. **No `Co-Authored-By` trailers and no "Generated with" lines** in commits or PRs.
- Never commit `.env*` files (except `.env.example`), keystores or `google-services.json`.
- Two Supabase projects: `rcf-media-dev` (used by DB tests; must contain no real members) and `rcf-media` (production).

## Review Focus

1. **Phone typed in different formats** (`0803 123 4567`, `+2348031234567`, `2348031234567`) must reach the same account on sign-up and sign-in. Covered by the phone tests in Task 2 and the sign-in tests in Task 5.
2. **An executive demotes or deactivates the last executive (or themselves)** and locks everyone out of admin. Covered by the DB guard test in Task 3 and the "no self-actions" test in Task 7.
3. **A pending or deactivated user with a valid session reads member data** directly via the API. Covered by the RLS tests in Task 3.
4. **Signing up again with an already-registered phone** should show "This phone number already has an account", not a raw error. Covered by the `friendlyAuthError` test in Task 5.
5. **Server unreachable on app start** (no internet at church) should show a retry screen, not a blank page. Covered by the `gateFor` `error` test in Task 4 and the App status test in Task 6.

---

## File Structure

```
rcf/
├─ index.html
├─ package.json
├─ vite.config.ts            # Vite + Tailwind + Vitest config
├─ tsconfig.json
├─ vercel.json               # SPA rewrite for web deploy
├─ capacitor.config.ts
├─ .env.example
├─ PROGRESS.md
├─ .github/workflows/android.yml   # builds debug APK
├─ supabase/
│  ├─ migrations/20261006000001_members.sql
│  └─ scripts/promote-executive.sql
├─ tests/
│  ├─ setup.ts
│  └─ db/
│     ├─ helpers.ts
│     └─ members.rls.test.ts
└─ src/
   ├─ main.tsx
   ├─ App.tsx                # chooses auth / status / shell by gate
   ├─ App.test.tsx
   ├─ index.css              # Tailwind + theme tokens
   ├─ lib/
   │  ├─ types.ts            # Member, Unit, Level, labels
   │  ├─ phone.ts / phone.test.ts
   │  ├─ supabase.ts
   │  └─ auth/
   │     ├─ gate.ts / gate.test.ts
   │     └─ AuthProvider.tsx
   ├─ components/
   │  └─ FullScreenMessage.tsx
   └─ features/
      ├─ auth/
      │  ├─ api.ts / errors.ts / errors.test.ts
      │  ├─ validation.ts / validation.test.ts
      │  ├─ SignInPage.tsx / SignInPage.test.tsx
      │  ├─ SignUpPage.tsx
      │  └─ StatusScreen.tsx
      ├─ shell/
      │  ├─ AppShell.tsx
      │  └─ ShellRoutes.tsx
      ├─ home/HomePage.tsx
      ├─ obs/ObsPage.tsx
      ├─ power/PowerPage.tsx
      ├─ roster/RosterPage.tsx
      └─ admin/
         ├─ api.ts
         ├─ AdminPage.tsx / AdminPage.test.tsx
```

---

### Task 1: Project scaffold

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.env.example`, `vercel.json`, `src/main.tsx`, `src/App.tsx`, `src/index.css`, `tests/setup.ts`
- Test: `src/App.test.tsx`

**Interfaces:**
- Produces: `npm test` (Vitest, jsdom), `npm run build`, `npm run dev`; Tailwind theme colors `ink`, `panel`, `line`, `text`, `muted`, `accent`, `live`.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "rcf-media-hub",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite --host",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run:
```bash
npm install react@19 react-dom@19 react-router@7 @supabase/supabase-js@2
npm install -D vite@7 @vitejs/plugin-react typescript@5 @types/node @types/react@19 @types/react-dom@19 tailwindcss@4 @tailwindcss/vite@4 vitest@3 jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom
```
Expected: installs with no errors; `package.json` now has `dependencies` and `devDependencies`.

- [ ] **Step 3: Create `vite.config.ts`**

```ts
/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    env: loadEnv(mode, process.cwd(), ''),
    testTimeout: 20000,
  },
}))
```

- [ ] **Step 4: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "types": ["vite/client", "node", "vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src", "tests", "vite.config.ts", "capacitor.config.ts"]
}
```

- [ ] **Step 5: Create `index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#0b0d10" />
    <title>RCF Media Hub</title>
  </head>
  <body class="bg-ink text-text">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 6: Create `src/index.css`**

```css
@import "tailwindcss";

@theme {
  --color-ink: #0b0d10;
  --color-panel: #14181d;
  --color-line: #232a31;
  --color-text: #e8ecef;
  --color-muted: #8a96a3;
  --color-accent: #f5b301;
  --color-live: #ff3b30;
  --font-sans: "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}

html, body, #root { min-height: 100%; }
body { -webkit-tap-highlight-color: transparent; }
```

- [ ] **Step 7: Create `src/App.tsx`, `src/main.tsx`, `tests/setup.ts`, `.env.example`, `vercel.json`**

`src/App.tsx`:
```tsx
export default function App() {
  return <h1 className="p-6 text-2xl font-semibold">RCF Media Hub</h1>
}
```

`src/main.tsx`:
```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
```

`tests/setup.ts`:
```ts
import '@testing-library/jest-dom/vitest'
```

`.env.example`:
```
# Supabase project (Settings → API). Public values, bundled into the app.
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key

# DB tests only — put these in .env.test.local, pointing at the rcf-media-dev project.
# SUPABASE_URL=https://YOUR-DEV-PROJECT.supabase.co
# SUPABASE_ANON_KEY=dev-anon-key
# SUPABASE_SERVICE_ROLE_KEY=dev-service-role-key
```

`vercel.json`:
```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```

- [ ] **Step 8: Write the smoke test `src/App.test.tsx`**

```tsx
import { render, screen } from '@testing-library/react'
import App from './App'

test('renders the app name', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'RCF Media Hub' })).toBeInTheDocument()
})
```

- [ ] **Step 9: Run tests and build**

Run: `npm test` then `npm run build`
Expected: 1 test passes; build writes `dist/` with no TypeScript errors.

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json vite.config.ts tsconfig.json index.html .env.example vercel.json src tests
git commit -m "chore: scaffold Vite + React + Tailwind + Vitest app"
```

---

### Task 2: Phone number normalization and shared types

**Files:**
- Create: `src/lib/types.ts`, `src/lib/phone.ts`
- Test: `src/lib/phone.test.ts`

**Interfaces:**
- Produces:
  - `normalizeNigerianPhone(input: string): string | null`: returns `+234XXXXXXXXXX` or `null`
  - `phoneToAuthEmail(e164: string): string`: `+2348031234567` → `2348031234567@phone.rcfmedia.app`
  - `formatPhone(e164: string): string`: `+2348031234567` → `0803 123 4567`
  - types `Unit`, `Level`, `MemberRole`, `MemberStatus`, `Member`; constants `UNITS`, `LEVELS`, `UNIT_LABELS`

- [ ] **Step 1: Write the failing test `src/lib/phone.test.ts`**

```ts
import { formatPhone, normalizeNigerianPhone, phoneToAuthEmail } from './phone'

describe('normalizeNigerianPhone', () => {
  it.each([
    ['08031234567', '+2348031234567'],
    ['0803 123 4567', '+2348031234567'],
    ['0803-123-4567', '+2348031234567'],
    ['+2348031234567', '+2348031234567'],
    ['+234 803 123 4567', '+2348031234567'],
    ['2348031234567', '+2348031234567'],
    ['07061234567', '+2347061234567'],
    ['09121234567', '+2349121234567'],
  ])('normalizes %s', (input, expected) => {
    expect(normalizeNigerianPhone(input)).toBe(expected)
  })

  it.each(['', '0803123456', '080312345678', '01234567890', '+44 7911 123456', 'abc', '0803123456a'])(
    'rejects %s',
    (input) => {
      expect(normalizeNigerianPhone(input)).toBeNull()
    },
  )
})

test('phoneToAuthEmail drops the plus sign', () => {
  expect(phoneToAuthEmail('+2348031234567')).toBe('2348031234567@phone.rcfmedia.app')
})

test('formatPhone shows local format', () => {
  expect(formatPhone('+2348031234567')).toBe('0803 123 4567')
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/lib/phone.test.ts`
Expected: FAIL, "Failed to resolve import './phone'"

- [ ] **Step 3: Implement `src/lib/phone.ts` and `src/lib/types.ts`**

`src/lib/phone.ts`:
```ts
const AUTH_EMAIL_DOMAIN = 'phone.rcfmedia.app'

/** Returns +234XXXXXXXXXX for a valid Nigerian mobile number, otherwise null. */
export function normalizeNigerianPhone(input: string): string | null {
  const compact = input.replace(/[\s\-()]/g, '')
  let rest: string
  if (/^\+234\d{10}$/.test(compact)) rest = compact.slice(4)
  else if (/^234\d{10}$/.test(compact)) rest = compact.slice(3)
  else if (/^0\d{10}$/.test(compact)) rest = compact.slice(1)
  else return null
  // Nigerian mobile numbers start 70x, 80x, 81x, 90x, 91x
  if (!/^[789]/.test(rest)) return null
  return `+234${rest}`
}

/** Supabase auth needs an email; we derive one from the phone so login is phone + password. */
export function phoneToAuthEmail(e164: string): string {
  return `${e164.slice(1)}@${AUTH_EMAIL_DOMAIN}`
}

export function formatPhone(e164: string): string {
  const local = `0${e164.slice(4)}`
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`
}
```

`src/lib/types.ts`:
```ts
export const UNITS = ['sound', 'stage', 'multimedia', 'power'] as const
export type Unit = (typeof UNITS)[number]

export const LEVELS = [100, 200, 300, 400, 500] as const
export type Level = (typeof LEVELS)[number]

export type MemberRole = 'organizer' | 'executive'
export type MemberStatus = 'pending' | 'approved' | 'deactivated'

export interface Member {
  id: string
  full_name: string
  phone: string
  unit: Unit
  level: Level
  role: MemberRole
  status: MemberStatus
  created_at: string
}

export const UNIT_LABELS: Record<Unit, string> = {
  sound: 'Sound',
  stage: 'Stage',
  multimedia: 'Multimedia',
  power: 'Power',
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/lib/phone.test.ts`
Expected: PASS (all cases)

- [ ] **Step 5: Commit**

```bash
git add src/lib/phone.ts src/lib/phone.test.ts src/lib/types.ts
git commit -m "feat: Nigerian phone normalization and member types"
```

---

### Task 3: Supabase members schema, RLS and executive guard

**Files:**
- Create: `supabase/migrations/20261006000001_members.sql`, `supabase/scripts/promote-executive.sql`, `tests/db/helpers.ts`
- Test: `tests/db/members.rls.test.ts`

**Interfaces:**
- Consumes: `normalizeNigerianPhone`, `phoneToAuthEmail` (Task 2)
- Produces:
  - table `public.members` (columns match the `Member` type)
  - SQL functions `public.is_approved()`, `public.is_executive()` (later stages use these in their RLS policies)
  - auth sign-up metadata contract: `{ full_name, phone, unit, level }` → auto-creates the member row
  - DB error message `At least one approved executive is required`
  - DB error message `Phone number cannot be changed`

- [ ] **Step 1: Manual setup by Aniekan (one time)**

1. At supabase.com, create two projects: `rcf-media-dev` and `rcf-media` (region: closest to Nigeria, e.g. `eu-west`).
2. In **both** projects: Authentication → Sign In / Providers → Email: keep **enabled**, turn **"Confirm email" OFF**.
3. Create `.env.local` with the **prod** URL and anon key (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
4. Create `.env.test.local` with the **dev** project's `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
5. Run `npx supabase login`, then `npx supabase init` (answer **No** to the editor-settings prompts; it creates `supabase/config.toml`).

Claude does not type keys or passwords; Aniekan pastes them into the env files.

- [ ] **Step 2: Write `tests/db/helpers.ts`**

```ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { phoneToAuthEmail } from '../../src/lib/phone'

const url = process.env.SUPABASE_URL ?? ''
const anonKey = process.env.SUPABASE_ANON_KEY ?? ''
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

export const dbTestsEnabled = Boolean(url && anonKey && serviceKey)

export const admin = dbTestsEnabled
  ? createClient(url, serviceKey, { auth: { persistSession: false } })
  : (null as unknown as SupabaseClient)

const PASSWORD = 'test-password-123'

export function randomPhone(): string {
  const digits = Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)).join('')
  return `+23490${digits}`
}

export interface TestUser {
  id: string
  phone: string
  client: SupabaseClient
}

/** Creates an auth user through the same metadata contract the app uses, then signs in as them. */
export async function createTestUser(
  overrides: Partial<{ full_name: string; unit: string; level: number }> = {},
): Promise<TestUser> {
  const phone = randomPhone()
  const { data, error } = await admin.auth.admin.createUser({
    email: phoneToAuthEmail(phone),
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: 'Test Member', phone, unit: 'sound', level: 200, ...overrides },
  })
  if (error) throw error
  const client = createClient(url, anonKey, { auth: { persistSession: false } })
  const { error: signInError } = await client.auth.signInWithPassword({
    email: phoneToAuthEmail(phone),
    password: PASSWORD,
  })
  if (signInError) throw signInError
  return { id: data.user.id, phone, client }
}

export async function setMember(id: string, patch: { role?: string; status?: string }) {
  const { error } = await admin.from('members').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteTestUsers(users: TestUser[]) {
  for (const u of users) {
    // deleting the auth user cascades to members; the guard is BEFORE UPDATE only, so it never blocks this
    await admin.auth.admin.deleteUser(u.id)
  }
}
```

Note: the service-role client bypasses RLS but **not** triggers. Cleanup deletes users (cascading to `members`), which the `BEFORE UPDATE` guard does not see. The last-executive test assumes the dev project has **no other approved executives**, which is why DB tests use the separate `rcf-media-dev` project.

- [ ] **Step 3: Write the failing test `tests/db/members.rls.test.ts`**

```ts
import { admin, createTestUser, dbTestsEnabled, deleteTestUsers, setMember, type TestUser } from './helpers'

describe.skipIf(!dbTestsEnabled)('members table rules', () => {
  const users: TestUser[] = []
  let pending: TestUser
  let organizer: TestUser
  let exec: TestUser

  beforeAll(async () => {
    pending = await createTestUser({ full_name: 'Pending Person' })
    organizer = await createTestUser({ full_name: 'Approved Organizer' })
    exec = await createTestUser({ full_name: 'The Executive', level: 400 })
    users.push(pending, organizer, exec)
    await setMember(organizer.id, { status: 'approved' })
    await setMember(exec.id, { status: 'approved', role: 'executive' })
  })

  afterAll(async () => {
    await deleteTestUsers(users)
  })

  it('creates a pending organizer row on sign-up', async () => {
    const { data } = await admin.from('members').select('*').eq('id', pending.id).single()
    expect(data).toMatchObject({ full_name: 'Pending Person', role: 'organizer', status: 'pending', unit: 'sound', level: 200 })
  })

  it('lets a pending member read only their own row', async () => {
    const { data, error } = await pending.client.from('members').select('id')
    expect(error).toBeNull()
    expect(data?.map((r) => r.id)).toEqual([pending.id])
  })

  it('lets an approved organizer read all members', async () => {
    const { data } = await organizer.client.from('members').select('id')
    const ids = data?.map((r) => r.id) ?? []
    expect(ids).toEqual(expect.arrayContaining([pending.id, organizer.id, exec.id]))
  })

  it('blocks an organizer from approving someone or promoting themselves', async () => {
    await organizer.client.from('members').update({ status: 'approved' }).eq('id', pending.id)
    await organizer.client.from('members').update({ role: 'executive' }).eq('id', organizer.id)
    const { data } = await admin.from('members').select('id, role, status').in('id', [pending.id, organizer.id])
    expect(data?.find((r) => r.id === pending.id)?.status).toBe('pending')
    expect(data?.find((r) => r.id === organizer.id)?.role).toBe('organizer')
  })

  it('lets an executive approve a pending member', async () => {
    const { data, error } = await exec.client
      .from('members').update({ status: 'approved' }).eq('id', pending.id).select().single()
    expect(error).toBeNull()
    expect(data?.status).toBe('approved')
  })

  it('refuses to demote or deactivate the last approved executive', async () => {
    const demote = await exec.client.from('members').update({ role: 'organizer' }).eq('id', exec.id)
    expect(demote.error?.message).toContain('At least one approved executive is required')
    const deactivate = await exec.client.from('members').update({ status: 'deactivated' }).eq('id', exec.id)
    expect(deactivate.error?.message).toContain('At least one approved executive is required')
  })

  it('refuses to change a phone number', async () => {
    const { error } = await exec.client.from('members').update({ phone: '+2349000000000' }).eq('id', organizer.id)
    expect(error?.message).toContain('Phone number cannot be changed')
  })

  it('blocks a deactivated member from reading other members', async () => {
    await setMember(organizer.id, { status: 'deactivated' })
    const { data } = await organizer.client.from('members').select('id')
    expect(data?.map((r) => r.id)).toEqual([organizer.id])
  })
})
```

- [ ] **Step 4: Run the test to verify it fails**

Run: `npx vitest run tests/db`
Expected: FAIL. `createUser` errors (`relation "public.members" does not exist`, or the select returns null) because the migration has not been applied. If the tests show as **skipped**, `.env.test.local` is missing; fix that first.

- [ ] **Step 5: Write `supabase/migrations/20261006000001_members.sql`**

```sql
create type public.unit as enum ('sound', 'stage', 'multimedia', 'power');
create type public.member_role as enum ('organizer', 'executive');
create type public.member_status as enum ('pending', 'approved', 'deactivated');

create table public.members (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 80),
  phone text not null unique check (phone ~ '^\+234[0-9]{10}$'),
  unit public.unit not null,
  level smallint not null check (level in (100, 200, 300, 400, 500)),
  role public.member_role not null default 'organizer',
  status public.member_status not null default 'pending',
  created_at timestamptz not null default now()
);

alter table public.members enable row level security;

-- Helpers used by every later table's policies.
create function public.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = auth.uid() and status = 'approved');
$$;

create function public.is_executive() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members where id = auth.uid() and status = 'approved' and role = 'executive'
  );
$$;

-- Create the member row from sign-up metadata.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.members (id, full_name, phone, unit, level)
  values (
    new.id,
    trim(new.raw_user_meta_data ->> 'full_name'),
    new.raw_user_meta_data ->> 'phone',
    (new.raw_user_meta_data ->> 'unit')::public.unit,
    (new.raw_user_meta_data ->> 'level')::smallint
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Guard rules that apply even to executives.
create function public.guard_member_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.phone <> old.phone then
    raise exception 'Phone number cannot be changed';
  end if;
  if old.role = 'executive' and old.status = 'approved'
     and (new.role <> 'executive' or new.status <> 'approved')
     and not exists (
       select 1 from public.members
       where role = 'executive' and status = 'approved' and id <> old.id
     ) then
    raise exception 'At least one approved executive is required';
  end if;
  return new;
end;
$$;

create trigger guard_member_update
  before update on public.members
  for each row execute function public.guard_member_update();

-- Policies
create policy "members: read own row" on public.members
  for select to authenticated using (id = auth.uid());

create policy "members: approved members read all" on public.members
  for select to authenticated using (public.is_approved());

create policy "members: executives update" on public.members
  for update to authenticated using (public.is_executive()) with check (public.is_executive());
```

- [ ] **Step 6: Apply the migration to the dev project and run the tests**

Run:
```bash
npx supabase link --project-ref <dev-project-ref>
npx supabase db push
npx vitest run tests/db
```
Expected: migration applies; all 8 tests PASS.

- [ ] **Step 7: Write `supabase/scripts/promote-executive.sql`**

```sql
-- Run in the Supabase SQL editor of the PRODUCTION project after the person has signed up in the app.
-- Replace the phone with theirs in +234 format.
update public.members
set role = 'executive', status = 'approved'
where phone = '+234XXXXXXXXXX'
returning full_name, role, status;
```

- [ ] **Step 8: Commit**

```bash
git add supabase tests/db
git commit -m "feat(db): members table with approval RLS and last-executive guard"
```

---

### Task 4: Supabase client, auth provider and access gate

**Files:**
- Create: `src/lib/supabase.ts`, `src/lib/auth/gate.ts`, `src/lib/auth/AuthProvider.tsx`
- Test: `src/lib/auth/gate.test.ts`

**Interfaces:**
- Consumes: `Member` (Task 2)
- Produces:
  - `supabase` (configured `SupabaseClient`)
  - `type Gate = 'loading' | 'error' | 'signed-out' | 'no-profile' | 'pending' | 'deactivated' | 'approved'`
  - `gateFor(input: { loading: boolean; hasSession: boolean; error: boolean; member: Pick<Member, 'status'> | null }): Gate`
  - `<AuthProvider>` and `useAuth(): { session: Session | null; member: Member | null; loading: boolean; error: boolean; refreshMember(): Promise<void>; signOut(): Promise<void> }`

- [ ] **Step 1: Write the failing test `src/lib/auth/gate.test.ts`**

```ts
import { gateFor } from './gate'

const base = { loading: false, hasSession: true, error: false, member: { status: 'approved' as const } }

test('loading wins over everything', () => {
  expect(gateFor({ ...base, loading: true })).toBe('loading')
})
test('no session means signed out, even if a stale member is held', () => {
  expect(gateFor({ ...base, hasSession: false })).toBe('signed-out')
})
test('a failed profile fetch shows the error/retry gate', () => {
  expect(gateFor({ ...base, error: true, member: null })).toBe('error')
})
test('session with no member row', () => {
  expect(gateFor({ ...base, member: null })).toBe('no-profile')
})
test.each(['pending', 'deactivated', 'approved'] as const)('status %s maps to its gate', (status) => {
  expect(gateFor({ ...base, member: { status } })).toBe(status)
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/lib/auth/gate.test.ts`
Expected: FAIL, "Failed to resolve import './gate'"

- [ ] **Step 3: Implement `src/lib/auth/gate.ts`**

```ts
import type { Member } from '../types'

export type Gate = 'loading' | 'error' | 'signed-out' | 'no-profile' | 'pending' | 'deactivated' | 'approved'

export interface GateInput {
  loading: boolean
  hasSession: boolean
  error: boolean
  member: Pick<Member, 'status'> | null
}

export function gateFor({ loading, hasSession, error, member }: GateInput): Gate {
  if (loading) return 'loading'
  if (!hasSession) return 'signed-out'
  if (error) return 'error'
  if (!member) return 'no-profile'
  return member.status
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/lib/auth/gate.test.ts`
Expected: PASS (7 tests)

- [ ] **Step 5: Implement `src/lib/supabase.ts`**

```ts
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env.local.')
}

export const supabase = createClient(url, key)
```

- [ ] **Step 6: Implement `src/lib/auth/AuthProvider.tsx`**

```tsx
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import type { Member } from '../types'

interface AuthState {
  session: Session | null
  member: Member | null
  loading: boolean
  error: boolean
  refreshMember: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [member, setMember] = useState<Member | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const loadMember = useCallback(async (s: Session | null) => {
    if (!s) {
      setMember(null)
      setError(false)
      return
    }
    const { data, error: fetchError } = await supabase.from('members').select('*').eq('id', s.user.id).maybeSingle()
    setError(Boolean(fetchError))
    setMember((data as Member | null) ?? null)
  }, [])

  useEffect(() => {
    // Fires INITIAL_SESSION immediately, then SIGNED_IN / SIGNED_OUT / TOKEN_REFRESHED.
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return
      setLoading(true)
      // Supabase advises not awaiting other supabase calls inside this callback.
      setTimeout(async () => {
        await loadMember(s)
        setLoading(false)
      }, 0)
    })
    return () => data.subscription.unsubscribe()
  }, [loadMember])

  const refreshMember = useCallback(async () => {
    setLoading(true)
    await loadMember(session)
    setLoading(false)
  }, [loadMember, session])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  return (
    <AuthContext.Provider value={{ session, member, loading, error, refreshMember, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
```

- [ ] **Step 7: Run all tests and type-check**

Run: `npm test` then `npx tsc --noEmit`
Expected: all pass (DB tests pass or are skipped), no type errors.

- [ ] **Step 8: Commit**

```bash
git add src/lib/supabase.ts src/lib/auth
git commit -m "feat(auth): supabase client, auth provider and access gate"
```

---

### Task 5: Sign-up, sign-in and status screens

**Files:**
- Create: `src/features/auth/errors.ts`, `src/features/auth/validation.ts`, `src/features/auth/api.ts`, `src/features/auth/SignInPage.tsx`, `src/features/auth/SignUpPage.tsx`, `src/features/auth/StatusScreen.tsx`, `src/components/FullScreenMessage.tsx`
- Test: `src/features/auth/errors.test.ts`, `src/features/auth/validation.test.ts`, `src/features/auth/SignInPage.test.tsx`

**Interfaces:**
- Consumes: `normalizeNigerianPhone`, `phoneToAuthEmail`, `UNITS`, `LEVELS`, `UNIT_LABELS`, `Unit`, `Level` (Task 2); `supabase`, `useAuth`, `Gate` (Task 4)
- Produces:
  - `friendlyAuthError(message: string): string`
  - `validateSignUp(v: SignUpValues): { values: SignUpInput | null; errors: Partial<Record<keyof SignUpValues, string>> }`
  - `type SignUpValues = { fullName: string; phone: string; unit: string; level: string; password: string; confirm: string }`
  - `type SignUpInput = { fullName: string; phone: string; unit: Unit; level: Level; password: string }` (phone already normalized)
  - `signUp(input: SignUpInput): Promise<void>`, `signIn(phone: string, password: string): Promise<void>` (both throw `Error` with a friendly message)
  - `<SignInPage/>`, `<SignUpPage/>`, `<StatusScreen gate={Gate}/>`, `<FullScreenMessage title body? children?/>`

- [ ] **Step 1: Write failing tests for errors and validation**

`src/features/auth/errors.test.ts`:
```ts
import { friendlyAuthError } from './errors'

test.each([
  ['User already registered', 'This phone number already has an account. Sign in instead.'],
  ['Invalid login credentials', 'Wrong phone number or password.'],
  ['Failed to fetch', 'Could not reach the server. Check your internet and try again.'],
  ['Database error saving new user', 'Could not create your profile. Check your details and try again.'],
])('maps "%s"', (raw, friendly) => {
  expect(friendlyAuthError(raw)).toBe(friendly)
})

test('passes unknown messages through', () => {
  expect(friendlyAuthError('Something odd')).toBe('Something odd')
})
```

`src/features/auth/validation.test.ts`:
```ts
import { validateSignUp } from './validation'

const good = {
  fullName: '  Ada Obi ', phone: '0803 123 4567', unit: 'sound', level: '200',
  password: 'secret123', confirm: 'secret123',
}

test('valid input is normalized', () => {
  const { values, errors } = validateSignUp(good)
  expect(errors).toEqual({})
  expect(values).toEqual({ fullName: 'Ada Obi', phone: '+2348031234567', unit: 'sound', level: 200, password: 'secret123' })
})

test('reports every problem at once', () => {
  const { values, errors } = validateSignUp({ fullName: 'A', phone: '123', unit: '', level: '', password: 'short', confirm: 'other' })
  expect(values).toBeNull()
  expect(Object.keys(errors).sort()).toEqual(['confirm', 'fullName', 'level', 'password', 'phone', 'unit'])
})
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/features/auth`
Expected: FAIL, modules not found

- [ ] **Step 3: Implement `errors.ts` and `validation.ts`**

`src/features/auth/errors.ts`:
```ts
const MESSAGES: Array<[RegExp, string]> = [
  [/already registered/i, 'This phone number already has an account. Sign in instead.'],
  [/invalid login credentials/i, 'Wrong phone number or password.'],
  [/failed to fetch|network/i, 'Could not reach the server. Check your internet and try again.'],
  [/database error saving new user/i, 'Could not create your profile. Check your details and try again.'],
]

export function friendlyAuthError(message: string): string {
  return MESSAGES.find(([re]) => re.test(message))?.[1] ?? message
}
```

`src/features/auth/validation.ts`:
```ts
import { normalizeNigerianPhone } from '../../lib/phone'
import { LEVELS, UNITS, type Level, type Unit } from '../../lib/types'

export interface SignUpValues {
  fullName: string
  phone: string
  unit: string
  level: string
  password: string
  confirm: string
}

export interface SignUpInput {
  fullName: string
  phone: string
  unit: Unit
  level: Level
  password: string
}

export function validateSignUp(v: SignUpValues) {
  const errors: Partial<Record<keyof SignUpValues, string>> = {}
  const fullName = v.fullName.trim().replace(/\s+/g, ' ')
  const phone = normalizeNigerianPhone(v.phone)
  const level = Number(v.level)

  if (fullName.length < 2 || fullName.length > 80) errors.fullName = 'Enter your full name.'
  if (!phone) errors.phone = 'Enter a valid Nigerian phone number, e.g. 0803 123 4567.'
  if (!UNITS.includes(v.unit as Unit)) errors.unit = 'Choose your unit.'
  if (!LEVELS.includes(level as Level)) errors.level = 'Choose your level.'
  if (v.password.length < 8) errors.password = 'Password must be at least 8 characters.'
  if (v.confirm !== v.password) errors.confirm = 'Passwords do not match.'

  const values: SignUpInput | null =
    Object.keys(errors).length === 0
      ? { fullName, phone: phone!, unit: v.unit as Unit, level: level as Level, password: v.password }
      : null
  return { values, errors }
}
```

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run src/features/auth`
Expected: PASS

- [ ] **Step 5: Implement `api.ts`**

```ts
import { supabase } from '../../lib/supabase'
import { normalizeNigerianPhone, phoneToAuthEmail } from '../../lib/phone'
import { friendlyAuthError } from './errors'
import type { SignUpInput } from './validation'

export async function signUp(input: SignUpInput): Promise<void> {
  const { error } = await supabase.auth.signUp({
    email: phoneToAuthEmail(input.phone),
    password: input.password,
    options: { data: { full_name: input.fullName, phone: input.phone, unit: input.unit, level: input.level } },
  })
  if (error) throw new Error(friendlyAuthError(error.message))
}

export async function signIn(phone: string, password: string): Promise<void> {
  const normalized = normalizeNigerianPhone(phone)
  if (!normalized) throw new Error('Enter a valid Nigerian phone number, e.g. 0803 123 4567.')
  const { error } = await supabase.auth.signInWithPassword({ email: phoneToAuthEmail(normalized), password })
  if (error) throw new Error(friendlyAuthError(error.message))
}
```

- [ ] **Step 6: Write the failing test `SignInPage.test.tsx`**

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import SignInPage from './SignInPage'
import { signIn } from './api'

vi.mock('./api', () => ({ signIn: vi.fn() }))

function renderPage() {
  render(<MemoryRouter><SignInPage /></MemoryRouter>)
}

test('submits phone and password', async () => {
  vi.mocked(signIn).mockResolvedValue()
  renderPage()
  await userEvent.type(screen.getByLabelText('Phone number'), '0803 123 4567')
  await userEvent.type(screen.getByLabelText('Password'), 'secret123')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(signIn).toHaveBeenCalledWith('0803 123 4567', 'secret123')
})

test('shows the error message when sign-in fails', async () => {
  vi.mocked(signIn).mockRejectedValue(new Error('Wrong phone number or password.'))
  renderPage()
  await userEvent.type(screen.getByLabelText('Phone number'), '08031234567')
  await userEvent.type(screen.getByLabelText('Password'), 'nope')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Wrong phone number or password.')
})
```

- [ ] **Step 7: Run it to verify it fails**

Run: `npx vitest run src/features/auth/SignInPage.test.tsx`
Expected: FAIL, "Failed to resolve import './SignInPage'"

- [ ] **Step 8: Implement `FullScreenMessage.tsx`, `SignInPage.tsx`, `SignUpPage.tsx`, `StatusScreen.tsx`**

`src/components/FullScreenMessage.tsx`:
```tsx
import type { ReactNode } from 'react'

export default function FullScreenMessage({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-xl font-semibold">{title}</h1>
      {body && <p className="max-w-sm text-muted">{body}</p>}
      {children}
    </main>
  )
}
```

`src/features/auth/SignInPage.tsx`:
```tsx
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { signIn } from './api'

export const inputClass =
  'w-full rounded-xl border border-line bg-panel px-4 py-3 text-base outline-none focus:border-accent'
export const buttonClass =
  'w-full rounded-xl bg-accent px-4 py-3 font-semibold text-ink disabled:opacity-50'

export default function SignInPage() {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(phone, password)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <header>
        <p className="text-sm font-medium uppercase tracking-widest text-accent">RCF Media</p>
        <h1 className="text-3xl font-semibold">Sign in</h1>
      </header>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          Phone number
          <input className={inputClass} type="tel" inputMode="tel" autoComplete="tel"
            value={phone} onChange={(e) => setPhone(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Password
          <input className={inputClass} type="password" autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p role="alert" className="text-sm text-live">{error}</p>}
        <button className={buttonClass} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="text-center text-sm text-muted">
        New to the media team? <Link className="text-accent underline" to="/sign-up">Create your profile</Link>
      </p>
    </main>
  )
}
```

`src/features/auth/SignUpPage.tsx`:
```tsx
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { LEVELS, UNITS, UNIT_LABELS } from '../../lib/types'
import { signUp } from './api'
import { buttonClass, inputClass } from './SignInPage'
import { validateSignUp, type SignUpValues } from './validation'

const empty: SignUpValues = { fullName: '', phone: '', unit: '', level: '', password: '', confirm: '' }

export default function SignUpPage() {
  const [v, setV] = useState<SignUpValues>(empty)
  const [errors, setErrors] = useState<Partial<Record<keyof SignUpValues, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const set = (key: keyof SignUpValues) => (e: { target: { value: string } }) =>
    setV((prev) => ({ ...prev, [key]: e.target.value }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const result = validateSignUp(v)
    setErrors(result.errors)
    if (!result.values) return
    setBusy(true)
    setFormError(null)
    try {
      await signUp(result.values) // on success the auth listener moves the app to the "waiting for approval" screen
    } catch (err) {
      setFormError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const fieldError = (key: keyof SignUpValues) =>
    errors[key] && <span className="text-xs text-live">{errors[key]}</span>

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <header>
        <p className="text-sm font-medium uppercase tracking-widest text-accent">RCF Media</p>
        <h1 className="text-3xl font-semibold">Create your profile</h1>
        <p className="mt-1 text-sm text-muted">An executive will approve you before you can use the app.</p>
      </header>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          Full name
          <input className={inputClass} autoComplete="name" value={v.fullName} onChange={set('fullName')} />
          {fieldError('fullName')}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Phone number
          <input className={inputClass} type="tel" inputMode="tel" autoComplete="tel" value={v.phone} onChange={set('phone')} />
          {fieldError('phone')}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Unit
            <select className={inputClass} value={v.unit} onChange={set('unit')}>
              <option value="">Choose…</option>
              {UNITS.map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
            </select>
            {fieldError('unit')}
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Level
            <select className={inputClass} value={v.level} onChange={set('level')}>
              <option value="">Choose…</option>
              {LEVELS.map((l) => <option key={l} value={l}>{l}L</option>)}
            </select>
            {fieldError('level')}
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          Password
          <input className={inputClass} type="password" autoComplete="new-password" value={v.password} onChange={set('password')} />
          {fieldError('password')}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Confirm password
          <input className={inputClass} type="password" autoComplete="new-password" value={v.confirm} onChange={set('confirm')} />
          {fieldError('confirm')}
        </label>
        {formError && <p role="alert" className="text-sm text-live">{formError}</p>}
        <button className={buttonClass} disabled={busy}>{busy ? 'Creating…' : 'Create profile'}</button>
      </form>
      <p className="text-center text-sm text-muted">
        Already have an account? <Link className="text-accent underline" to="/">Sign in</Link>
      </p>
    </main>
  )
}
```

`src/features/auth/StatusScreen.tsx`:
```tsx
import FullScreenMessage from '../../components/FullScreenMessage'
import { useAuth } from '../../lib/auth/AuthProvider'
import type { Gate } from '../../lib/auth/gate'

const COPY: Partial<Record<Gate, { title: string; body: string }>> = {
  pending: { title: 'Waiting for approval', body: 'Your profile has been created. An executive needs to approve it before you can use the app.' },
  deactivated: { title: 'Account deactivated', body: 'Your account has been deactivated. Speak to a media executive if you think this is a mistake.' },
  'no-profile': { title: 'Profile not found', body: 'We could not find your media team profile. Speak to a media executive.' },
  error: { title: 'Could not connect', body: 'Check your internet connection and try again.' },
}

export default function StatusScreen({ gate }: { gate: Gate }) {
  const { refreshMember, signOut } = useAuth()
  const copy = COPY[gate] ?? COPY['no-profile']!
  return (
    <FullScreenMessage title={copy.title} body={copy.body}>
      <div className="flex gap-3">
        <button className="rounded-xl bg-accent px-4 py-2 font-semibold text-ink" onClick={() => void refreshMember()}>
          {gate === 'error' ? 'Try again' : 'Check again'}
        </button>
        <button className="rounded-xl border border-line px-4 py-2" onClick={() => void signOut()}>Sign out</button>
      </div>
    </FullScreenMessage>
  )
}
```

- [ ] **Step 9: Run tests to verify they pass**

Run: `npx vitest run src/features/auth`
Expected: PASS (errors, validation and SignInPage tests)

- [ ] **Step 10: Commit**

```bash
git add src/features/auth src/components
git commit -m "feat(auth): sign-up, sign-in and approval status screens"
```

---

### Task 6: App shell, routing and tabs

**Files:**
- Create: `src/features/shell/AppShell.tsx`, `src/features/shell/ShellRoutes.tsx`, `src/features/home/HomePage.tsx`, `src/features/obs/ObsPage.tsx`, `src/features/power/PowerPage.tsx`, `src/features/roster/RosterPage.tsx`, `src/features/admin/AdminPage.tsx` (temporary stub, replaced in Task 7)
- Modify: `src/App.tsx` (replace whole file), `src/main.tsx` (wrap in `AuthProvider`)
- Test: `src/App.test.tsx` (replace whole file)

**Interfaces:**
- Consumes: `useAuth`, `gateFor` (Task 4); `SignInPage`, `SignUpPage`, `StatusScreen`, `FullScreenMessage` (Task 5)
- Produces: routes `/`, `/obs`, `/power`, `/roster`, `/admin` (executives only; others are redirected to `/`); `<AppShell/>` with an `<Outlet/>` that later stages fill.

- [ ] **Step 1: Replace `src/App.test.tsx` with failing tests**

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import App from './App'
import { useAuth } from './lib/auth/AuthProvider'
import type { Member } from './lib/types'

vi.mock('./lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('./features/auth/api', () => ({ signIn: vi.fn(), signUp: vi.fn() }))

const member = (overrides: Partial<Member> = {}): Member => ({
  id: 'u1', full_name: 'Ada Obi', phone: '+2348031234567', unit: 'sound', level: 200,
  role: 'organizer', status: 'approved', created_at: '2026-10-06T00:00:00Z', ...overrides,
})

function renderWith(state: { session?: object | null; member?: Member | null; loading?: boolean; error?: boolean }, path = '/') {
  vi.mocked(useAuth).mockReturnValue({
    session: (state.session === undefined ? {} : state.session) as never,
    member: state.member ?? null, loading: state.loading ?? false, error: state.error ?? false,
    refreshMember: vi.fn(), signOut: vi.fn(),
  })
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
}

test('signed out shows sign in', () => {
  renderWith({ session: null })
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
})

test('pending member sees the waiting screen', () => {
  renderWith({ member: member({ status: 'pending' }) })
  expect(screen.getByRole('heading', { name: 'Waiting for approval' })).toBeInTheDocument()
})

test('server unreachable shows a retry screen', () => {
  renderWith({ error: true })
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
})

test('organizer sees four tabs and no Admin', () => {
  renderWith({ member: member() })
  for (const tab of ['Home', 'OBS', 'Power', 'Roster']) expect(screen.getByRole('link', { name: tab })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
})

test('organizer visiting /admin is sent home', () => {
  renderWith({ member: member() }, '/admin')
  expect(screen.getByRole('heading', { name: /Welcome, Ada/ })).toBeInTheDocument()
})

test('executive sees the Admin tab', () => {
  renderWith({ member: member({ role: 'executive' }) })
  expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument()
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/App.test.tsx`
Expected: FAIL (the old App renders only a heading)

- [ ] **Step 3: Implement the pages, shell, routes and App**

`src/features/home/HomePage.tsx`:
```tsx
import { useAuth } from '../../lib/auth/AuthProvider'

export default function HomePage() {
  const { member } = useAuth()
  const firstName = member?.full_name.split(' ')[0] ?? ''
  return (
    <section className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold">Welcome, {firstName}</h1>
      <p className="text-muted">Today's duties, generator status and announcements will appear here.</p>
    </section>
  )
}
```

`src/features/obs/ObsPage.tsx`:
```tsx
export default function ObsPage() {
  return (
    <section className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold">OBS</h1>
      <p className="text-muted">Scene switching and stream controls arrive in Stage 5.</p>
    </section>
  )
}
```

`src/features/power/PowerPage.tsx`:
```tsx
export default function PowerPage() {
  return (
    <section className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold">Power</h1>
      <p className="text-muted">Generator runs, fuel and maintenance arrive in Stage 2.</p>
    </section>
  )
}
```

`src/features/roster/RosterPage.tsx`:
```tsx
export default function RosterPage() {
  return (
    <section className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold">Roster</h1>
      <p className="text-muted">The semester roster arrives in Stage 3.</p>
    </section>
  )
}
```

`src/features/admin/AdminPage.tsx` (stub; Task 7 replaces it):
```tsx
export default function AdminPage() {
  return <h1 className="text-2xl font-semibold">Admin</h1>
}
```

`src/features/shell/AppShell.tsx`:
```tsx
import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'

const TABS = [
  { to: '/', label: 'Home', end: true },
  { to: '/obs', label: 'OBS' },
  { to: '/power', label: 'Power' },
  { to: '/roster', label: 'Roster' },
]

export default function AppShell() {
  const { member, signOut } = useAuth()
  const tabs = member?.role === 'executive' ? [...TABS, { to: '/admin', label: 'Admin' }] : TABS
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="flex items-center justify-between border-b border-line px-5 py-3">
        <span className="text-sm font-semibold uppercase tracking-widest text-accent">RCF Media</span>
        <button className="text-sm text-muted" onClick={() => void signOut()}>Sign out</button>
      </header>
      <main className="flex-1 p-5 pb-28">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto flex max-w-xl">
          {tabs.map((t) => (
            <li key={t.to} className="flex-1">
              <NavLink
                to={t.to}
                end={'end' in t ? t.end : false}
                className={({ isActive }) =>
                  `block py-4 text-center text-sm font-medium ${isActive ? 'text-accent' : 'text-muted'}`
                }
              >
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
```

`src/features/shell/ShellRoutes.tsx`:
```tsx
import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import AdminPage from '../admin/AdminPage'
import HomePage from '../home/HomePage'
import ObsPage from '../obs/ObsPage'
import PowerPage from '../power/PowerPage'
import RosterPage from '../roster/RosterPage'
import AppShell from './AppShell'

function RequireExecutive({ children }: { children: ReactNode }) {
  const { member } = useAuth()
  return member?.role === 'executive' ? children : <Navigate to="/" replace />
}

export default function ShellRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="obs" element={<ObsPage />} />
        <Route path="power" element={<PowerPage />} />
        <Route path="roster" element={<RosterPage />} />
        <Route path="admin" element={<RequireExecutive><AdminPage /></RequireExecutive>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
```

`src/App.tsx` (replace whole file):
```tsx
import { Route, Routes } from 'react-router'
import FullScreenMessage from './components/FullScreenMessage'
import SignInPage from './features/auth/SignInPage'
import SignUpPage from './features/auth/SignUpPage'
import StatusScreen from './features/auth/StatusScreen'
import ShellRoutes from './features/shell/ShellRoutes'
import { useAuth } from './lib/auth/AuthProvider'
import { gateFor } from './lib/auth/gate'

export default function App() {
  const { session, member, loading, error } = useAuth()
  const gate = gateFor({ loading, hasSession: Boolean(session), error, member })

  if (gate === 'loading') return <FullScreenMessage title="Loading…" />
  if (gate === 'approved') return <ShellRoutes />
  if (gate === 'signed-out') {
    return (
      <Routes>
        <Route path="/sign-up" element={<SignUpPage />} />
        <Route path="*" element={<SignInPage />} />
      </Routes>
    )
  }
  return <StatusScreen gate={gate} />
}
```

`src/main.tsx` (replace whole file):
```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import { AuthProvider } from './lib/auth/AuthProvider'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test`
Expected: all PASS

- [ ] **Step 5: Manual check in the browser**

Run: `npm run dev` and open `http://localhost:5173`.
Expected: the Sign in screen. Create a profile → the "Waiting for approval" screen appears. In the prod Supabase SQL editor, run `promote-executive.sql` with that phone → tap "Check again" → five tabs including Admin.

- [ ] **Step 6: Commit**

```bash
git add src
git commit -m "feat: app shell with gated routing and tab bar"
```

---

### Task 7: Admin — approvals and member management

**Files:**
- Create: `src/features/admin/api.ts`
- Modify: `src/features/admin/AdminPage.tsx` (replace the stub)
- Test: `src/features/admin/AdminPage.test.tsx`

**Interfaces:**
- Consumes: `supabase`, `useAuth` (Task 4); `Member`, `UNITS`, `LEVELS`, `UNIT_LABELS`, `formatPhone` (Task 2); DB error messages (Task 3)
- Produces:
  - `listMembers(): Promise<Member[]>`
  - `type MemberPatch = Partial<Pick<Member, 'role' | 'status' | 'unit' | 'level'>>`
  - `updateMember(id: string, patch: MemberPatch): Promise<Member>` (throws `Error` with the DB message)

- [ ] **Step 1: Write the failing test `AdminPage.test.tsx`**

```tsx
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AdminPage from './AdminPage'
import { listMembers, updateMember } from './api'
import { useAuth } from '../../lib/auth/AuthProvider'
import type { Member } from '../../lib/types'

vi.mock('./api', () => ({ listMembers: vi.fn(), updateMember: vi.fn() }))
vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))

const m = (o: Partial<Member>): Member => ({
  id: 'x', full_name: 'X', phone: '+2348031234567', unit: 'sound', level: 200,
  role: 'organizer', status: 'approved', created_at: '2026-10-06T00:00:00Z', ...o,
})

const me = m({ id: 'me', full_name: 'Aniekan Victory', role: 'executive', level: 400 })
const newbie = m({ id: 'p1', full_name: 'New Person', status: 'pending' })
const organizer = m({ id: 'o1', full_name: 'Ada Obi' })

beforeEach(() => {
  vi.mocked(useAuth).mockReturnValue({ member: me } as never)
  vi.mocked(listMembers).mockResolvedValue([me, newbie, organizer])
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

test('approving a pending sign-up moves them into the members list', async () => {
  vi.mocked(updateMember).mockResolvedValue({ ...newbie, status: 'approved' })
  render(<AdminPage />)
  const pending = await screen.findByRole('region', { name: 'Pending sign-ups' })
  await userEvent.click(within(pending).getByRole('button', { name: 'Approve New Person' }))
  expect(updateMember).toHaveBeenCalledWith('p1', { status: 'approved' })
  expect(await within(screen.getByRole('region', { name: 'Members' })).findByText('New Person')).toBeInTheDocument()
})

test('an executive cannot demote or deactivate themselves from the UI', async () => {
  render(<AdminPage />)
  const members = await screen.findByRole('region', { name: 'Members' })
  expect(within(members).queryByRole('button', { name: 'Deactivate Aniekan Victory' })).not.toBeInTheDocument()
  expect(within(members).queryByRole('button', { name: 'Make organizer Aniekan Victory' })).not.toBeInTheDocument()
  expect(within(members).getByRole('button', { name: 'Deactivate Ada Obi' })).toBeInTheDocument()
})

test('shows the server error when an update is refused', async () => {
  vi.mocked(updateMember).mockRejectedValue(new Error('At least one approved executive is required'))
  render(<AdminPage />)
  const members = await screen.findByRole('region', { name: 'Members' })
  await userEvent.click(within(members).getByRole('button', { name: 'Make executive Ada Obi' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('At least one approved executive is required')
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/features/admin`
Expected: FAIL, `./api` not found / stub has no regions

- [ ] **Step 3: Implement `src/features/admin/api.ts`**

```ts
import { supabase } from '../../lib/supabase'
import type { Member } from '../../lib/types'

export type MemberPatch = Partial<Pick<Member, 'role' | 'status' | 'unit' | 'level'>>

export async function listMembers(): Promise<Member[]> {
  const { data, error } = await supabase.from('members').select('*').order('full_name')
  if (error) throw new Error(error.message)
  return data as Member[]
}

export async function updateMember(id: string, patch: MemberPatch): Promise<Member> {
  const { data, error } = await supabase.from('members').update(patch).eq('id', id).select().single()
  if (error) throw new Error(error.message)
  return data as Member
}
```

- [ ] **Step 4: Implement `src/features/admin/AdminPage.tsx` (replace the stub)**

```tsx
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../lib/auth/AuthProvider'
import { formatPhone } from '../../lib/phone'
import { LEVELS, UNITS, UNIT_LABELS, type Level, type Member, type Unit } from '../../lib/types'
import { listMembers, updateMember, type MemberPatch } from './api'

const smallBtn = 'rounded-lg border border-line px-3 py-1.5 text-sm disabled:opacity-50'
const selectCls = 'rounded-lg border border-line bg-ink px-2 py-1.5 text-sm'

export default function AdminPage() {
  const { member: me } = useAuth()
  const [members, setMembers] = useState<Member[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setMembers(await listMembers())
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function change(target: Member, patch: MemberPatch, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return
    setBusyId(target.id)
    try {
      const updated = await updateMember(target.id, patch)
      setMembers((list) => list?.map((x) => (x.id === updated.id ? updated : x)) ?? null)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  if (!members) {
    return error ? <p role="alert" className="text-live">{error}</p> : <p className="text-muted">Loading members…</p>
  }

  const pending = members.filter((x) => x.status === 'pending')
  const others = members.filter((x) => x.status !== 'pending')

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold">Admin</h1>
      {error && <p role="alert" className="rounded-lg border border-live/40 bg-live/10 p-3 text-sm text-live">{error}</p>}

      <section aria-label="Pending sign-ups" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Pending sign-ups ({pending.length})</h2>
        {pending.length === 0 && <p className="text-sm text-muted">No one is waiting for approval.</p>}
        {pending.map((p) => (
          <article key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-panel p-4">
            <div>
              <p className="font-medium">{p.full_name}</p>
              <p className="text-sm text-muted">{UNIT_LABELS[p.unit]} · {p.level}L · {formatPhone(p.phone)}</p>
            </div>
            <div className="flex gap-2">
              <button aria-label={`Approve ${p.full_name}`} className={`${smallBtn} border-accent text-accent`}
                disabled={busyId === p.id} onClick={() => void change(p, { status: 'approved' })}>Approve</button>
              <button aria-label={`Reject ${p.full_name}`} className={smallBtn}
                disabled={busyId === p.id}
                onClick={() => void change(p, { status: 'deactivated' }, `Reject ${p.full_name}?`)}>Reject</button>
            </div>
          </article>
        ))}
      </section>

      <section aria-label="Members" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Members ({others.length})</h2>
        {others.map((x) => {
          const isMe = x.id === me?.id
          const busy = busyId === x.id
          return (
            <article key={x.id} className={`flex flex-col gap-3 rounded-xl border border-line bg-panel p-4 ${x.status === 'deactivated' ? 'opacity-60' : ''}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">{x.full_name}{isMe && <span className="ml-2 text-xs text-accent">You</span>}</p>
                  <p className="text-sm text-muted">
                    {formatPhone(x.phone)} · {x.role === 'executive' ? 'Executive' : 'Organizer'}
                    {x.status === 'deactivated' && ' · Deactivated'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select aria-label={`Unit for ${x.full_name}`} className={selectCls} value={x.unit} disabled={busy}
                  onChange={(e) => void change(x, { unit: e.target.value as Unit })}>
                  {UNITS.map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
                </select>
                <select aria-label={`Level for ${x.full_name}`} className={selectCls} value={x.level} disabled={busy}
                  onChange={(e) => void change(x, { level: Number(e.target.value) as Level })}>
                  {LEVELS.map((l) => <option key={l} value={l}>{l}L</option>)}
                </select>
                {!isMe && x.status === 'approved' && (
                  x.role === 'executive' ? (
                    <button aria-label={`Make organizer ${x.full_name}`} className={smallBtn} disabled={busy}
                      onClick={() => void change(x, { role: 'organizer' }, `Remove executive access from ${x.full_name}?`)}>Make organizer</button>
                  ) : (
                    <button aria-label={`Make executive ${x.full_name}`} className={smallBtn} disabled={busy}
                      onClick={() => void change(x, { role: 'executive' }, `Give ${x.full_name} executive access?`)}>Make executive</button>
                  )
                )}
                {!isMe && (
                  x.status === 'approved' ? (
                    <button aria-label={`Deactivate ${x.full_name}`} className={`${smallBtn} text-live`} disabled={busy}
                      onClick={() => void change(x, { status: 'deactivated' }, `Deactivate ${x.full_name}? They will lose access.`)}>Deactivate</button>
                  ) : (
                    <button aria-label={`Reactivate ${x.full_name}`} className={smallBtn} disabled={busy}
                      onClick={() => void change(x, { status: 'approved' })}>Reactivate</button>
                  )
                )}
              </div>
            </article>
          )
        })}
      </section>
    </div>
  )
}
```

- [ ] **Step 5: Keep `App.test.tsx` independent of Supabase**

`ShellRoutes` now imports `AdminPage` → `admin/api` → `lib/supabase`, which throws when env vars are missing (as in CI). In `src/App.test.tsx`, add this line directly below the existing `vi.mock('./features/auth/api', ...)` line:

```tsx
vi.mock('./features/admin/api', () => ({ listMembers: vi.fn().mockResolvedValue([]), updateMember: vi.fn() }))
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `npm test`
Expected: all PASS

- [ ] **Step 7: Commit**

```bash
git add src/features/admin src/App.test.tsx
git commit -m "feat(admin): approve sign-ups and manage members"
```

---

### Task 8: Android APK via Capacitor and GitHub Actions

**Files:**
- Create: `capacitor.config.ts`, `.github/workflows/android.yml`, `android/` (generated by Capacitor)

**Interfaces:**
- Consumes: `npm run build` output in `dist/` (Task 1)
- Produces: a downloadable `app-debug.apk` artifact on every push to `main`, plus a manual "Run workflow" button.

- [ ] **Step 1: Install Capacitor and create the config**

Run:
```bash
npm install @capacitor/core@7
npm install -D @capacitor/cli@7 @capacitor/android@7
```

`capacitor.config.ts`:
```ts
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'org.rcf.mediahub',
  appName: 'RCF Media Hub',
  webDir: 'dist',
  server: {
    // http://localhost lets the app open ws:// connections to OBS on the church LAN (Stage 5).
    // localhost still counts as a secure context, so crypto.randomUUID and similar APIs keep working.
    androidScheme: 'http',
    cleartext: true,
  },
}

export default config
```

- [ ] **Step 2: Generate the Android project**

Run:
```bash
npm run build
npx cap add android
npx cap sync android
git update-index --add --chmod=+x android/gradlew
```
Expected: an `android/` folder exists. No Android SDK is needed for this step.

- [ ] **Step 3: Create `.github/workflows/android.yml`**

```yaml
name: Android APK

on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 21

      - run: npm ci
      - run: npm test
      - run: npm run build
        env:
          VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
          VITE_SUPABASE_ANON_KEY: ${{ secrets.VITE_SUPABASE_ANON_KEY }}
      - run: npx cap sync android

      - name: Build debug APK
        working-directory: android
        run: ./gradlew assembleDebug

      - uses: actions/upload-artifact@v4
        with:
          name: rcf-media-hub-debug-apk
          path: android/app/build/outputs/apk/debug/app-debug.apk
```

DB tests are skipped in CI because the `SUPABASE_*` secrets are not provided there. That is intentional: they run locally against the dev project.

- [ ] **Step 4: Commit**

```bash
git add capacitor.config.ts .github android package.json package-lock.json
git commit -m "build: Capacitor Android project and APK workflow"
```

- [ ] **Step 5: Push and add secrets (needs Aniekan's go-ahead)**

Ask Aniekan before running. This creates a **private** GitHub repo:
```bash
gh repo create rcf --private --source . --push
```
Then Aniekan adds the repository secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (prod values) under GitHub → Settings → Secrets and variables → Actions, and re-runs the workflow from the Actions tab.
Expected: the workflow is green and the artifact `rcf-media-hub-debug-apk` can be downloaded.

---

### Task 9: First executive, phone install and progress map

**Files:**
- Create: `PROGRESS.md`

- [ ] **Step 1: Apply the migration to production**

Run:
```bash
npx supabase link --project-ref <prod-project-ref>
npx supabase db push
```
Expected: `members` table created in prod.

- [ ] **Step 2: Install the APK and verify on the Android phone**

1. Download the artifact zip from GitHub Actions on the phone, extract it and open `app-debug.apk`. Allow "install unknown apps" for the browser or file manager once.
2. Open **RCF Media Hub**, create a profile with Aniekan's details. Expected: the "Waiting for approval" screen.
3. In the prod SQL editor, run `supabase/scripts/promote-executive.sql` with Aniekan's phone.
4. Tap **Check again**. Expected: five tabs including Admin.
5. On a second device (or the web version via `npm run dev -- --host` on the same Wi-Fi), sign up a test organizer. Expected: they appear under **Pending sign-ups**; approve them; they get the four tabs.
6. Sign in using a different phone format (`+234…` vs `0…`). Expected: same account.
7. Turn on airplane mode and reopen the app. Expected: the "Could not connect" screen with **Try again**.

- [ ] **Step 3: Update `PROGRESS.md`**: tick Stage 1 and record anything learned during the build.

- [ ] **Step 4: Commit**

```bash
git add PROGRESS.md
git commit -m "docs: stage 1 complete"
```
