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

async function getAdminContext(req: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return { error: jsonError('Server Supabase configuration is incomplete.', 500) };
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
          getAll() { return req.cookies.getAll(); },
          setAll() {},
        },
      });
  const { data: { user }, error: authError } = await authClient.auth.getUser();
  if (authError || !user) return { error: jsonError('Unauthorized', 401) };

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { admin, user };
}

export async function GET(req: NextRequest) {
  try {
    const context = await getAdminContext(req);
    if ('error' in context) return context.error;
    const profileId = req.nextUrl.searchParams.get('profileId');
    if (!profileId) return jsonError('Profile not specified.', 400);

    const { data: profile, error: profileError } = await context.admin
      .from('profiles').select('id').eq('id', profileId).eq('owner_id', context.user.id).maybeSingle();
    if (profileError) return jsonError(profileError.message, 400, profileError.code);
    if (!profile) return jsonError('Profile not found for this account.', 404);

    const { data, error } = await context.admin
      .from('profile_photos')
      .select('id, profile_id, storage_path, url, is_primary')
      .eq('profile_id', profileId)
      .eq('owner_id', context.user.id)
      .order('is_primary', { ascending: false })
      .order('created_at', { ascending: true });
    if (error) return jsonError(error.message, 400, error.code);
    return NextResponse.json(data ?? []);
  } catch (err) {
    console.error('[api/profile/photo] list error:', err);
    return jsonError(err instanceof Error ? err.message : 'Failed to load photos.', 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const context = await getAdminContext(req);
    if ('error' in context) return context.error;
    const body = await req.json();
    const profileId = body.profileId;
    const photoId = body.photoId;
    if (typeof profileId !== 'string' || typeof photoId !== 'string') {
      return jsonError('Profile and photo are required.', 400);
    }

    const { data: profile } = await context.admin.from('profiles')
      .select('id').eq('id', profileId).eq('owner_id', context.user.id).maybeSingle();
    if (!profile) return jsonError('Profile not found for this account.', 404);
    const { data: photo } = await context.admin.from('profile_photos')
      .select('id, url').eq('id', photoId).eq('profile_id', profileId)
      .eq('owner_id', context.user.id).maybeSingle();
    if (!photo) return jsonError('Photo not found for this profile.', 404);

    const { error: clearError } = await context.admin.from('profile_photos')
      .update({ is_primary: false }).eq('profile_id', profileId).eq('owner_id', context.user.id);
    if (clearError) return jsonError(clearError.message, 400, clearError.code);
    const { error: primaryError } = await context.admin.from('profile_photos')
      .update({ is_primary: true }).eq('id', photoId).eq('owner_id', context.user.id);
    if (primaryError) return jsonError(primaryError.message, 400, primaryError.code);
    const { error: profileUpdateError } = await context.admin.from('profiles')
      .update({ photo_url: photo.url }).eq('id', profileId).eq('owner_id', context.user.id);
    if (profileUpdateError) return jsonError(profileUpdateError.message, 400, profileUpdateError.code);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[api/profile/photo] primary update error:', err);
    return jsonError(err instanceof Error ? err.message : 'Failed to set primary photo.', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const context = await getAdminContext(req);
    if ('error' in context) return context.error;
    const body = await req.json();
    const photoId = body.photoId;
    if (typeof photoId !== 'string') return jsonError('Photo is required.', 400);
    const { data: photo, error: photoError } = await context.admin.from('profile_photos')
      .select('id, profile_id, owner_id, storage_path, is_primary')
      .eq('id', photoId).eq('owner_id', context.user.id).maybeSingle();
    if (photoError) return jsonError(photoError.message, 400, photoError.code);
    if (!photo) return jsonError('Photo not found.', 404);

    const { error: removeError } = await context.admin.storage.from(BUCKET).remove([photo.storage_path]);
    if (removeError) return jsonError(removeError.message, 400, removeError.name);
    const { error: deleteError } = await context.admin.from('profile_photos')
      .delete().eq('id', photoId).eq('owner_id', context.user.id);
    if (deleteError) return jsonError(deleteError.message, 400, deleteError.code);

    const { data: remaining, error: listError } = await context.admin.from('profile_photos')
      .select('id, url, is_primary').eq('profile_id', photo.profile_id)
      .eq('owner_id', context.user.id).order('created_at', { ascending: true });
    if (listError) return jsonError(listError.message, 400, listError.code);
    let primary = remaining?.find((item) => item.is_primary);
    if (!primary && remaining?.[0]) {
      primary = remaining[0];
      const { error: primaryError } = await context.admin.from('profile_photos')
        .update({ is_primary: true }).eq('id', primary.id);
      if (primaryError) return jsonError(primaryError.message, 400, primaryError.code);
    }
    const { error: profileError } = await context.admin.from('profiles')
      .update({ photo_url: primary?.url ?? null }).eq('id', photo.profile_id).eq('owner_id', context.user.id);
    if (profileError) return jsonError(profileError.message, 400, profileError.code);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[api/profile/photo] delete error:', err);
    return jsonError(err instanceof Error ? err.message : 'Failed to delete photo.', 500);
  }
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
    const requestedPrimary = formData.get('isPrimary') === 'true';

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

    const { data: existingPhotos, error: photosError } = await admin
      .from('profile_photos')
      .select('id, is_primary')
      .eq('profile_id', profileId);
    if (photosError) {
      return jsonError(photosError.message, 400, photosError.code);
    }
    if ((existingPhotos?.length ?? 0) >= 5) {
      return jsonError('A profile can have up to 5 photos.', 400);
    }
    const isPrimary = requestedPrimary && !existingPhotos?.some((photo) => photo.is_primary);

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
