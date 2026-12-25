import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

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

    // Check verified payment in DB
    const { data: paid } = await supabaseAdmin
      .from('membership_payments')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'paid')
      .limit(1)
      .maybeSingle();

    if (!paid) {
      return NextResponse.json(
        { error: 'Payment required', code: 'PAYMENT_REQUIRED' },
        { status: 403 }
      );
    }

    const { profileId } = await request.json();
    const { data: target, error } = await supabaseAdmin
      .from('profiles')
      .select('email, phone')
      .eq('id', profileId)
      .single();

    if (error || !target) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    return NextResponse.json({ email: target.email, phone: target.phone });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load contact.' },
      { status: 500 }
    );
  }
}