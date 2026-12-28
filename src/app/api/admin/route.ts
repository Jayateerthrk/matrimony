import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_MATCH_RULES } from '@/lib/kundali/default-rules';
import { evaluateMatch } from '@/lib/kundali/rules';
import { NAKSHATRA_ORDER, RASHI_ORDER } from '@/lib/kundali/tables';
import type { ManglikStatus, Nakshatra, ProfileAstroData, Rashi } from '@/lib/kundali/types';

function toAstroProfile(profile: Record<string, unknown>): ProfileAstroData | null {
  const gender = String(profile.gender ?? '').trim().toUpperCase();
  const gotra = typeof profile.gotra === 'string' ? profile.gotra.trim() : '';
  const rashi = String(profile.rashi ?? '').trim().toUpperCase() as Rashi;
  const nakshatra = String(profile.nakshatra ?? '').trim().toUpperCase() as Nakshatra;
  const pada = Number(profile.pada);
  const manglikValue = String(profile.manglik_status ?? 'NONE').trim().toUpperCase();
  const manglikStatus: ManglikStatus = ['NONE', 'LOW', 'HIGH', 'CANCELLED'].includes(manglikValue)
    ? manglikValue as ManglikStatus
    : 'NONE';

  if (
    (gender !== 'MALE' && gender !== 'FEMALE') ||
    !gotra ||
    !RASHI_ORDER.includes(rashi) ||
    !NAKSHATRA_ORDER.includes(nakshatra) ||
    !Number.isInteger(pada) || pada < 1 || pada > 4
  ) return null;

  return {
    profileId: String(profile.id),
    gender,
    subSect: String(profile.sub_sect ?? ''),
    gotra,
    rashi,
    nakshatra,
    pada: pada as 1 | 2 | 3 | 4,
    manglikStatus,
    moonLongitudeDeg: typeof profile.moon_longitude_deg === 'number' ? profile.moon_longitude_deg : undefined,
  };
}

function getMatchStats(profiles: Record<string, unknown>[]) {
  const active = profiles.filter((profile) => profile.moderation_status !== 'suspended');
  const eligible = active.map(toAstroProfile).filter((profile): profile is ProfileAstroData => profile !== null);
  const males = eligible.filter((profile) => profile.gender === 'MALE');
  const females = eligible.filter((profile) => profile.gender === 'FEMALE');
  const matchingProfileIds = new Set<string>();
  let compatiblePairs = 0;

  for (const male of males) {
    for (const female of females) {
      if (evaluateMatch(male, female, DEFAULT_MATCH_RULES).passedHardRules) {
        matchingProfileIds.add(male.profileId);
        matchingProfileIds.add(female.profileId);
        compatiblePairs += 1;
      }
    }
  }

  return {
    matchingProfiles: matchingProfileIds.size,
    evaluatedProfiles: eligible.length,
    compatiblePairs,
  };
}

function getBearerToken(req: NextRequest) {
  const header = req.headers.get('authorization');
  const match = header?.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

async function getAdminContext(req: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const allowedEmails = (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return { error: NextResponse.json({ error: 'Admin server configuration is incomplete.' }, { status: 500 }) };
  }
  if (allowedEmails.length === 0) {
    return { error: NextResponse.json({ error: 'Admin access has not been configured. Set ADMIN_EMAILS on the server.' }, { status: 503 }) };
  }

  const token = getBearerToken(req);
  if (!token) return { error: NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 }) };

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await authClient.auth.getUser(token);
  if (authError || !user) {
    return { error: NextResponse.json({ error: 'Your session is invalid. Please sign in again.' }, { status: 401 }) };
  }
  if (!user.email || !allowedEmails.includes(user.email.trim().toLowerCase())) {
    return { error: NextResponse.json({ error: 'This account does not have admin access.' }, { status: 403 }) };
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { admin, user };
}

export async function HEAD(req: NextRequest) {
  const context = await getAdminContext(req);
  if ('error' in context) return new NextResponse(null, { status: context.error?.status ?? 403 });
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: NextRequest) {
  try {
    const context = await getAdminContext(req);
    if ('error' in context) return context.error;

    const [profilesResult, paymentsResult, usersResult, requestsResult] = await Promise.all([
      context.admin.from('profiles').select('*').order('created_at', { ascending: false }).limit(500),
      context.admin.from('membership_payments')
        .select('id, user_id, razorpay_order_id, razorpay_payment_id, amount, currency, status, paid_at, duration_months, expires_at, created_at')
        .order('created_at', { ascending: false }).limit(500),
      context.admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      context.admin.from('profile_activation_requests')
        .select('id, profile_id, user_id, status, request_message, created_at')
        .order('created_at', { ascending: false }).limit(200),
    ]);

    if (profilesResult.error) return NextResponse.json({ error: profilesResult.error.message }, { status: 500 });
    if (paymentsResult.error) return NextResponse.json({ error: paymentsResult.error.message }, { status: 500 });
    if (usersResult.error) return NextResponse.json({ error: usersResult.error.message }, { status: 500 });
    if (requestsResult.error) return NextResponse.json({ error: requestsResult.error.message }, { status: 500 });

    const authUsers = [...usersResult.data.users];
    for (let page = 2; usersResult.data.users.length === 1000; page += 1) {
      const { data, error } = await context.admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      authUsers.push(...data.users);
      if (data.users.length < 1000) break;
    }
    const usersById = new Map(authUsers.map((item) => [item.id, item]));
    const emailsById = new Map(authUsers.map((item) => [item.id, item.email ?? null]));
    const profiles = (profilesResult.data ?? []).map((profile) => ({
      ...profile,
      email: profile.email ?? emailsById.get(profile.owner_id ?? profile.id) ?? null,
      last_login_at: usersById.get(profile.owner_id ?? profile.id)?.last_sign_in_at ?? null,
      moderation_status: profile.moderation_status ?? 'active',
    }));
    const payments = (paymentsResult.data ?? []).map((payment) => ({
      ...payment,
      email: emailsById.get(payment.user_id) ?? profiles.find((profile) => profile.owner_id === payment.user_id)?.email ?? null,
    }));
    const membershipVerifiedStatuses = new Set(['paid', 'captured', 'completed']);
    const now = Date.now();
    const profilesWithMembership = profiles.map((profile) => {
      const accountIds = new Set([profile.owner_id, profile.id].filter(Boolean));
      const linkedPayments = payments.filter((payment) => accountIds.has(payment.user_id));
      const verifiedPayments = linkedPayments.filter((payment) => membershipVerifiedStatuses.has(String(payment.status).toLowerCase()));
      const activePayment = verifiedPayments.find((payment) => payment.expires_at && new Date(payment.expires_at).getTime() > now);
      const latestVerifiedPayment = verifiedPayments[0];
      const latestPendingPayment = linkedPayments.find((payment) => String(payment.status).toLowerCase() === 'created');
      const pendingIsNewer = latestPendingPayment && (!latestVerifiedPayment ||
        new Date(latestPendingPayment.created_at ?? 0).getTime() > new Date(latestVerifiedPayment.paid_at ?? latestVerifiedPayment.created_at ?? 0).getTime());

      if (activePayment) {
        return {
          ...profile,
          membership_status: 'paid',
          membership_amount: activePayment.amount,
          membership_expires_at: activePayment.expires_at,
        };
      }
      if (pendingIsNewer) {
        return { ...profile, membership_status: 'pending', membership_amount: null, membership_expires_at: null };
      }
      if (latestVerifiedPayment) {
        return {
          ...profile,
          membership_status: 'expired',
          membership_amount: latestVerifiedPayment.amount,
          membership_expires_at: latestVerifiedPayment.expires_at,
        };
      }
      return { ...profile, membership_status: 'unpaid', membership_amount: null, membership_expires_at: null };
    });
    const requests = (requestsResult.data ?? []).map((request) => {
      const profile = profilesWithMembership.find((item) => item.id === request.profile_id);
      return {
        ...request,
        email: emailsById.get(request.user_id) ?? profile?.email ?? null,
        profile_name: profile?.name ?? 'Profile',
      };
    });

    return NextResponse.json({ profiles: profilesWithMembership, payments, requests, matchStats: getMatchStats(profilesWithMembership) });
  } catch (error) {
    console.error('[api/admin] load failed:', error);
    return NextResponse.json({ error: 'Could not load admin data.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const context = await getAdminContext(req);
    if ('error' in context) return context.error;
    const body = await req.json();
    const requestId = typeof body.requestId === 'string' ? body.requestId : '';
    const decision = body.decision;
    if (requestId) {
      if (decision !== 'approve' && decision !== 'reject') {
        return NextResponse.json({ error: 'Choose approve or reject.' }, { status: 400 });
      }
      const { data: activationRequest, error: requestError } = await context.admin
        .from('profile_activation_requests')
        .select('id, profile_id, user_id, status')
        .eq('id', requestId).maybeSingle();
      if (requestError) return NextResponse.json({ error: requestError.message }, { status: 500 });
      if (!activationRequest) return NextResponse.json({ error: 'Activation request not found.' }, { status: 404 });
      if (activationRequest.status !== 'pending') {
        return NextResponse.json({ error: 'This activation request has already been reviewed.' }, { status: 409 });
      }

      const reviewedAt = new Date().toISOString();
      if (decision === 'approve') {
        const { error: profileError } = await context.admin.from('profiles').update({
          moderation_status: 'active',
          moderated_at: reviewedAt,
          moderated_by: context.user.id,
        }).eq('id', activationRequest.profile_id);
        if (profileError) return NextResponse.json({ error: profileError.message }, { status: 500 });
      }
      const requestStatus = decision === 'approve' ? 'approved' : 'rejected';
      const { error: updateRequestError } = await context.admin.from('profile_activation_requests').update({
        status: requestStatus,
        reviewed_at: reviewedAt,
        reviewed_by: context.user.id,
      }).eq('id', requestId).eq('status', 'pending');
      if (updateRequestError) return NextResponse.json({ error: updateRequestError.message }, { status: 500 });

      const { error: auditError } = await context.admin.from('admin_audit_log').insert({
        admin_user_id: context.user.id,
        action: decision === 'approve' ? 'profile.reactivation_approved' : 'profile.reactivation_rejected',
        target_type: 'profile',
        target_id: activationRequest.profile_id,
        details: { request_id: requestId },
      });
      if (auditError) return NextResponse.json({ error: 'Request reviewed, but audit logging failed.' }, { status: 500 });
      return NextResponse.json({ ok: true, requestId, status: requestStatus });
    }

    const profileId = typeof body.profileId === 'string' ? body.profileId : '';
    const status = body.status;
    if (!profileId || (status !== 'active' && status !== 'suspended')) {
      return NextResponse.json({ error: 'Choose a profile and valid status.' }, { status: 400 });
    }

    const { data: current, error: loadError } = await context.admin.from('profiles')
      .select('id, moderation_status').eq('id', profileId).maybeSingle();
    if (loadError) return NextResponse.json({ error: loadError.message }, { status: 500 });
    if (!current) return NextResponse.json({ error: 'Profile not found.' }, { status: 404 });

    const changedAt = new Date().toISOString();
    const { error: updateError } = await context.admin.from('profiles').update({
      moderation_status: status,
      moderated_at: changedAt,
      moderated_by: context.user.id,
    }).eq('id', profileId);
    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });

    const { error: auditError } = await context.admin.from('admin_audit_log').insert({
      admin_user_id: context.user.id,
      action: status === 'suspended' ? 'profile.deactivate' : 'profile.activate',
      target_type: 'profile',
      target_id: profileId,
      details: { from: current.moderation_status ?? 'active', to: status },
    });
    if (auditError) {
      console.error('[api/admin] audit write failed:', auditError);
      return NextResponse.json({ error: 'Profile updated, but audit logging failed.' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, profileId, status });
  } catch (error) {
    console.error('[api/admin] profile update failed:', error);
    return NextResponse.json({ error: 'Could not update profile status.' }, { status: 500 });
  }
}
