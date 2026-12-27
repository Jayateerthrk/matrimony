import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function getBearerToken(req: NextRequest) {
  const header = req.headers.get('authorization');
  const match = header?.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

async function getContext(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !anonKey || !serviceRoleKey) {
    return { error: NextResponse.json({ error: 'Server configuration is incomplete.' }, { status: 500 }) };
  }
  const token = getBearerToken(req);
  if (!token) return { error: NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 }) };
  const authClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error } = await authClient.auth.getUser(token);
  if (error || !user) return { error: NextResponse.json({ error: 'Your session is invalid. Please sign in again.' }, { status: 401 }) };
  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { admin, user };
}

async function findOwnedProfile(admin: SupabaseClient, userId: string) {
  const byOwner = await admin.from('profiles')
    .select('id, owner_id, moderation_status').eq('owner_id', userId).maybeSingle();
  if (byOwner.error) throw byOwner.error;
  if (byOwner.data) return byOwner.data;
  const byId = await admin.from('profiles')
    .select('id, owner_id, moderation_status').eq('id', userId).maybeSingle();
  if (byId.error) throw byId.error;
  return byId.data;
}

export async function GET(req: NextRequest) {
  try {
    const context = await getContext(req);
    if ('error' in context) return context.error;
    const profile = await findOwnedProfile(context.admin, context.user.id);
    if (!profile) return NextResponse.json({ error: 'Profile not found.' }, { status: 404 });
    const { data, error } = await context.admin.from('profile_activation_requests')
      .select('id, status, request_message, created_at, reviewed_at')
      .eq('profile_id', profile.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ profileStatus: profile.moderation_status ?? 'active', request: data ?? null });
  } catch (error) {
    console.error('[api/profile/reactivation] request lookup failed:', error);
    return NextResponse.json({ error: 'Could not load activation request status.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const context = await getContext(req);
    if ('error' in context) return context.error;
    const profile = await findOwnedProfile(context.admin, context.user.id);
    if (!profile) return NextResponse.json({ error: 'Profile not found.' }, { status: 404 });
    if (profile.moderation_status !== 'suspended') {
      return NextResponse.json({ error: 'This profile is already active.' }, { status: 409 });
    }

    const { data: existing, error: existingError } = await context.admin.from('profile_activation_requests')
      .select('id, status, request_message, created_at')
      .eq('profile_id', profile.id).eq('status', 'pending').maybeSingle();
    if (existingError) return NextResponse.json({ error: existingError.message }, { status: 500 });
    if (existing) return NextResponse.json({ request: existing });

    let requestMessage = '';
    try {
      const body = await req.json();
      requestMessage = typeof body.message === 'string' ? body.message.trim().slice(0, 1000) : '';
    } catch {
      // A request message is optional.
    }

    const { data, error } = await context.admin.from('profile_activation_requests')
      .insert({
        profile_id: profile.id,
        user_id: context.user.id,
        request_message: requestMessage || null,
      })
      .select('id, status, request_message, created_at')
      .single();
    if (error) {
      if (error.code === '23505') {
        const { data: pending } = await context.admin.from('profile_activation_requests')
          .select('id, status, request_message, created_at')
          .eq('profile_id', profile.id).eq('status', 'pending').maybeSingle();
        if (pending) return NextResponse.json({ request: pending });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ request: data }, { status: 201 });
  } catch (error) {
    console.error('[api/profile/reactivation] request create failed:', error);
    return NextResponse.json({ error: 'Could not submit activation request.' }, { status: 500 });
  }
}
