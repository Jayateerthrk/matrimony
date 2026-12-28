import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { formatMembershipPlan } from '@/lib/membership/plan';

function getBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization');
  if (!header) return null;
  const [scheme, token] = header.split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim();
}

export async function POST(req: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'Server Supabase configuration is incomplete.' },
        { status: 500 }
      );
    }

    const token = getBearerToken(req);
    if (!token) {
      return NextResponse.json(
        { error: 'Missing Authorization Bearer token.' },
        { status: 401 }
      );
    }

    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized session token.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as { profileId?: string };
    const profileId = body.profileId?.trim();

    if (!profileId) {
      return NextResponse.json(
        { error: 'Missing profileId.' },
        { status: 400 }
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let { data: requesterProfile } = await adminClient.from('profiles')
      .select('moderation_status').eq('owner_id', user.id).maybeSingle();
    if (!requesterProfile) {
      const byId = await adminClient.from('profiles')
        .select('moderation_status').eq('id', user.id).maybeSingle();
      requesterProfile = byId.data;
    }
    if (requesterProfile?.moderation_status === 'suspended') {
      return NextResponse.json(
        { error: 'Your profile is inactive. Request activation before unlocking contacts.' },
        { status: 403 }
      );
    }

    // 1. Verify active paid membership
    const { data: paidRows, error: paymentError } = await adminClient
      .from('membership_payments')
      .select('id')
      .eq('user_id', user.id)
      .in('status', ['paid', 'captured', 'completed'])
      .gt('expires_at', new Date().toISOString())
      .limit(1);

    if (paymentError) {
      return NextResponse.json(
        { error: `Membership lookup failed: ${paymentError.message}` },
        { status: 500 }
      );
    }

    if (!paidRows || paidRows.length === 0) {
      return NextResponse.json(
        { code: 'PAYMENT_REQUIRED', error: `${formatMembershipPlan()} membership required.` },
        { status: 403 }
      );
    }

    // 2. Fetch target profile by id (fallback to owner_id)
    let profileRow: Record<string, unknown> | null = null;

    const byId = await adminClient
      .from('profiles')
      .select('*')
      .eq('id', profileId)
      .neq('moderation_status', 'suspended')
      .maybeSingle();

    if (byId.error) {
      return NextResponse.json(
        { error: `Profile lookup failed: ${byId.error.message}` },
        { status: 500 }
      );
    }

    profileRow = byId.data as Record<string, unknown> | null;

    if (!profileRow) {
      const byOwner = await adminClient
        .from('profiles')
        .select('*')
        .eq('owner_id', profileId)
        .neq('moderation_status', 'suspended')
        .maybeSingle();

      if (byOwner.error && byOwner.error.code !== '42703') {
        return NextResponse.json(
          { error: `Profile lookup failed: ${byOwner.error.message}` },
          { status: 500 }
        );
      }

      profileRow = byOwner.data as Record<string, unknown> | null;
    }

    if (!profileRow) {
      return NextResponse.json(
        { error: `Profile not found for id: ${profileId}` },
        { status: 404 }
      );
    }

    // 3. Persist the unlock so it stays unlocked across reloads/navigation
    const targetId =
      typeof profileRow.id === 'string' ? profileRow.id : profileId;

    await adminClient.from('unlocked_contacts').upsert(
      {
        viewer_user_id: user.id,
        target_profile_id: targetId,
      },
      { onConflict: 'viewer_user_id,target_profile_id' }
    );

    // 4. Extract contact details safely
    const email =
      (typeof profileRow.email === 'string' && profileRow.email) ||
      (typeof profileRow.contact_email === 'string' && profileRow.contact_email) ||
      null;

    const phone =
      (typeof profileRow.phone === 'string' && profileRow.phone) ||
      (typeof profileRow.contact_phone === 'string' && profileRow.contact_phone) ||
      (typeof profileRow.mobile === 'string' && profileRow.mobile) ||
      null;

    let resolvedEmail = email;
    if (!resolvedEmail && typeof profileRow.owner_id === 'string') {
      const authUserRes = await adminClient.auth.admin.getUserById(
        profileRow.owner_id
      );
      resolvedEmail = authUserRes.data.user?.email ?? null;
    }

    if (!resolvedEmail && !phone) {
      return NextResponse.json(
        {
          error:
            'Profile exists, but no email or phone column is populated on this record.',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      profileId: targetId,
      email: resolvedEmail ?? 'Not provided',
      phone: phone ?? undefined,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Failed to unlock contact details.',
      },
      { status: 500 }
    );
  }
}
