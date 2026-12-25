import { NextResponse } from 'next/server';
import Razorpay from 'razorpay';
import { createClient } from '@supabase/supabase-js';

const razorpay = new Razorpay({
  key_id: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const MEMBERSHIP_AMOUNT_PAISE = 10000; // ₹100

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const order = await razorpay.orders.create({
      amount: MEMBERSHIP_AMOUNT_PAISE,
      currency: 'INR',
      receipt: `bm_${Date.now()}`,
      notes: { userId: user.id, purpose: 'contact_unlock_membership' },
    });

    const { error } = await supabaseAdmin.from('membership_payments').insert({
      user_id: user.id,
      razorpay_order_id: order.id,
      amount_paise: MEMBERSHIP_AMOUNT_PAISE,
      currency: 'INR',
      status: 'created',
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create order.' },
      { status: 500 }
    );
  }
}