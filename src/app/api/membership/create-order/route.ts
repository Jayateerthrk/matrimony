import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Razorpay from 'razorpay';
import { MEMBERSHIP_PLAN } from '@/lib/membership/plan';

function getBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization');
  if (!header) return null;
  const [scheme, token] = header.split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim();
}

export async function POST(req: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const razorpayKeyId =
      process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'Supabase auth env vars are missing on server.' },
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
        {
          error: 'Unauthorized',
          detail: authError?.message || 'Token rejected by Supabase Auth.',
        },
        { status: 401 }
      );
    }

    if (!razorpayKeyId || !razorpayKeySecret) {
      return NextResponse.json(
        { error: 'Razorpay credentials are not configured on server.' },
        { status: 500 }
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    let { data: profile } = await adminClient.from('profiles')
      .select('moderation_status').eq('owner_id', user.id).maybeSingle();
    if (!profile) {
      const byId = await adminClient.from('profiles')
        .select('moderation_status').eq('id', user.id).maybeSingle();
      profile = byId.data;
    }
    if (profile?.moderation_status === 'suspended') {
      return NextResponse.json(
        { error: 'Your profile is inactive. Request activation before purchasing membership.' },
        { status: 403 }
      );
    }

    const razorpay = new Razorpay({
      key_id: razorpayKeyId,
      key_secret: razorpayKeySecret,
    });

    const amountPaise = MEMBERSHIP_PLAN.amountPaise;
    const currency = MEMBERSHIP_PLAN.currency;

    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency,
      receipt: `mem_${user.id.slice(0, 8)}_${Date.now()}`,
      notes: {
        user_id: user.id,
        plan: 'membership',
        duration_months: String(MEMBERSHIP_PLAN.durationMonths),
      },
    });

    const { error: paymentInsertError } = await adminClient.from('membership_payments').insert({
      user_id: user.id,
      razorpay_order_id: order.id,
      amount: amountPaise,
      currency,
      status: 'created',
      duration_months: MEMBERSHIP_PLAN.durationMonths,
    });
    if (paymentInsertError) {
      return NextResponse.json(
        { error: `Could not record the membership order: ${paymentInsertError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      keyId: razorpayKeyId,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      durationMonths: MEMBERSHIP_PLAN.durationMonths,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Failed to create Razorpay order.',
      },
      { status: 500 }
    );
  }
}
