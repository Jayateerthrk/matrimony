import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { MEMBERSHIP_PLAN } from '@/lib/membership/plan';

function addCalendarMonths(value: Date, months: number) {
  const result = new Date(value);
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(originalDay, lastDay));
  return result;
}

function getBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization');
  if (!header) return null;
  const [scheme, token] = header.split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim();
}

function getJwtRole(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8')
    ) as { role?: string };
    return payload.role ?? null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !razorpayKeySecret) {
      return NextResponse.json(
        { verified: false, error: 'Server environment variables are incomplete.' },
        { status: 500 }
      );
    }

    if (serviceRoleKey === supabaseAnonKey) {
      return NextResponse.json(
        {
          verified: false,
          error: 'SUPABASE_SERVICE_ROLE_KEY is set to the anon key.',
        },
        { status: 500 }
      );
    }

    const keyRole = getJwtRole(serviceRoleKey);
    if (keyRole && keyRole !== 'service_role') {
      return NextResponse.json(
        {
          verified: false,
          error: `SUPABASE_SERVICE_ROLE_KEY has role "${keyRole}", expected "service_role".`,
        },
        { status: 500 }
      );
    }

    const token = getBearerToken(req);
    if (!token) {
      return NextResponse.json(
        { verified: false, error: 'Missing Authorization Bearer token.' },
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
        { verified: false, error: authError?.message || 'Unauthorized session token.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    };

    const orderId = body.razorpay_order_id?.trim();
    const paymentId = body.razorpay_payment_id?.trim();
    const signature = body.razorpay_signature?.trim();

    if (!orderId || !paymentId || !signature) {
      return NextResponse.json(
        { verified: false, error: 'Missing Razorpay verification fields.' },
        { status: 400 }
      );
    }

    const expectedSignature = crypto
      .createHmac('sha256', razorpayKeySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const actualBuf = Buffer.from(signature, 'utf8');

    const isValid =
      expectedBuf.length === actualBuf.length &&
      crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!isValid) {
      return NextResponse.json(
        { verified: false, error: 'Invalid Razorpay payment signature.' },
        { status: 400 }
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const paidAt = new Date().toISOString();
    const { data: existingOrder, error: orderLookupError } = await adminClient
      .from('membership_payments')
      .select('user_id, status, amount, currency, duration_months, expires_at')
      .eq('razorpay_order_id', orderId)
      .maybeSingle();
    if (orderLookupError) {
      return NextResponse.json({ verified: false, error: orderLookupError.message }, { status: 500 });
    }
    if (existingOrder && existingOrder.user_id !== user.id) {
      return NextResponse.json({ verified: false, error: 'Payment order does not belong to this account.' }, { status: 403 });
    }
    if (existingOrder?.status === 'paid' && existingOrder.expires_at) {
      return NextResponse.json({ verified: true, orderId, paymentId, expiresAt: existingOrder.expires_at });
    }

    const durationMonths = Number.isInteger(existingOrder?.duration_months) && (existingOrder?.duration_months ?? 0) > 0
      ? existingOrder!.duration_months
      : MEMBERSHIP_PLAN.durationMonths;
    const { data: currentMemberships, error: membershipLookupError } = await adminClient
      .from('membership_payments')
      .select('expires_at')
      .eq('user_id', user.id)
      .in('status', ['paid', 'captured', 'completed'])
      .gt('expires_at', paidAt)
      .order('expires_at', { ascending: false })
      .limit(1);
    if (membershipLookupError) {
      return NextResponse.json({ verified: false, error: membershipLookupError.message }, { status: 500 });
    }
    const currentExpiry = currentMemberships?.[0]?.expires_at;
    const renewalBase = currentExpiry && new Date(currentExpiry).getTime() > Date.now()
      ? new Date(currentExpiry)
      : new Date(paidAt);
    const expiresAt = addCalendarMonths(renewalBase, durationMonths).toISOString();

    const { error: upsertError } = await adminClient
      .from('membership_payments')
      .upsert(
        {
          user_id: user.id,
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
          amount: existingOrder?.amount ?? MEMBERSHIP_PLAN.amountPaise,
          currency: existingOrder?.currency ?? MEMBERSHIP_PLAN.currency,
          status: 'paid',
          paid_at: paidAt,
          duration_months: durationMonths,
          expires_at: expiresAt,
        },
        { onConflict: 'razorpay_order_id' }
      );

    if (upsertError) {
      return NextResponse.json(
        {
          verified: false,
          error: `Supabase admin update failed: ${upsertError.message} (${upsertError.code ?? 'no-code'}) [keyRole=${keyRole ?? 'opaque'}]`,
        },
        { status: 500 }
      );
    }

    const { error: profileError } = await adminClient
      .from('profiles')
      .update({ has_active_membership: true })
      .eq('id', user.id);

    if (profileError && profileError.code !== '42703') {
      return NextResponse.json(
        {
          verified: false,
          error: `Profile membership update failed: ${profileError.message}`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ verified: true, orderId, paymentId, expiresAt });
  } catch (err) {
    return NextResponse.json(
      {
        verified: false,
        error: err instanceof Error ? err.message : 'Payment verification failed.',
      },
      { status: 500 }
    );
  }
}
