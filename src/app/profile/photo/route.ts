import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';

const BUCKET = 'profile-photos';
const MAX_BYTES = 5 * 1024 * 1024;
const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function jsonError(message: string, status: number, details?: string) {
  return NextResponse.json(
    details ? { error: message, details } : { error: message },
    { status }
  );
}

export async function POST(req: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonError('Server Supabase configuration is incomplete.', 500);
    }

    const authHeader = req.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : null;

    const authClient = bearerToken
      ? createClient(supabaseUrl, anonKey, {
          global: { headers: { Authorization: `Bearer ${bearerToken}` } },
        })
      : createServerClient(supabaseUrl, anonKey, {
          cookies: {
            getAll() {
              return req.cookies.getAll();
            },
            setAll() {},
          },
        });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return jsonError('Unauthorized', 401);
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const profileId = formData.get('profileId');
    const isPrimary = formData.get('isPrimary') === 'true';

    if (!(file instanceof File)) {
      return jsonError('No file provided.', 400);
    }
    if (typeof profileId !== 'string' || !profileId.trim()) {
      return jsonError('Profile not specified.', 400);
    }

    const ext = MIME_TO_EXT[file.type];
    if (!ext) {
      return jsonError('Only JPEG, PNG, or WebP images are allowed.', 400);
    }

    if (file.size > MAX_BYTES) {
      return jsonError('Image must be 5 MB or smaller.', 400);
    }

    const uniqueId = crypto.randomUUID().slice(0, 8);
    const filePath = `${user.id}/primary-${Date.now()}-${uniqueId}.${ext}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('id')
      .eq('id', profileId)
      .eq('owner_id', user.id)
      .maybeSingle();

    if (profileError) {
      return jsonError(profileError.message, 400, profileError.code);
    }
    if (!profile) {
      return jsonError('Profile not found for this account.', 404);
    }

    const { error: uploadError } = await admin.storage
      .from(BUCKET)
      .upload(filePath, bytes, {
        contentType: file.type,
        cacheControl: '3600',
        upsert: true,
      });

    if (uploadError) {
      console.error('[api/profile/photo] upload error:', uploadError);
      return jsonError(uploadError.message, 400, uploadError.name);
    }

    const { data: publicData } = admin.storage
      .from(BUCKET)
      .getPublicUrl(filePath);
    const photoUrl = publicData.publicUrl;

    if (isPrimary) {
      const { error: updateError } = await admin
        .from('profiles')
        .update({ photo_url: photoUrl })
        .eq('id', profileId)
        .eq('owner_id', user.id);

      if (updateError) {
        await admin.storage.from(BUCKET).remove([filePath]);
        console.error('[api/profile/photo] profile update error:', updateError);
        return jsonError(updateError.message, 400, updateError.code);
      }
    }

    const { data: photo, error: insertError } = await admin
      .from('profile_photos')
      .insert({
        profile_id: profileId,
        owner_id: user.id,
        storage_path: filePath,
        url: photoUrl,
        is_primary: isPrimary,
      })
      .select('id, profile_id, storage_path, url, is_primary')
      .single();

    if (insertError) {
      console.error('[api/profile/photo] photo record error:', insertError);
      if (isPrimary) {
        return NextResponse.json({
          id: null,
          profile_id: profileId,
          storage_path: filePath,
          url: photoUrl,
          is_primary: true,
        });
      }
      await admin.storage.from(BUCKET).remove([filePath]);
      return jsonError(insertError.message, 400, insertError.code);
    }

    return NextResponse.json(photo);
  } catch (err) {
    console.error('[api/profile/photo] unexpected error:', err);
    return jsonError(
      err instanceof Error ? err.message : 'Upload failed.',
      500
    );
  }
}
