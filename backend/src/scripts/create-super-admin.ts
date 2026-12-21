import '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';

/**
 * Trusted server-side CLI to provision the initial platform Super Admin.
 * Never hardcode credentials in source code — supply them via environment variables:
 *   SUPER_ADMIN_EMAIL=... SUPER_ADMIN_PASSWORD=... SUPER_ADMIN_NAME="Platform Admin" npm run create-super-admin
 */
async function main(): Promise<void> {
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD;
  const fullName = process.env.SUPER_ADMIN_NAME?.trim() || 'FitFlow Super Admin';

  if (!email || !password) {
    console.error(
      'Missing required environment variables: SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD must be set.'
    );
    process.exit(1);
  }

  if (password.length < 10) {
    console.error('SUPER_ADMIN_PASSWORD must be at least 10 characters long.');
    process.exit(1);
  }

  // Check if user already exists in public.users
  const { data: existingProfile } = await supabaseAdmin
    .from('users')
    .select('id, role, email')
    .eq('email', email)
    .maybeSingle();

  if (existingProfile) {
    if (existingProfile.role === 'super_admin') {
      console.log(`Super Admin already provisioned for ${email} (${existingProfile.id}).`);
      return;
    }
    console.error(`Refusing to overwrite existing gym owner account (${email}) as super_admin.`);
    process.exit(1);
  }

  const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      role: 'super_admin',
    },
  });

  if (createErr || !created.user) {
    console.error(`Failed to create Supabase Auth user: ${createErr?.message || 'Unknown error'}`);
    process.exit(1);
  }

  const { error: insertErr } = await supabaseAdmin.from('users').insert({
    id: created.user.id,
    gym_id: null,
    full_name: fullName,
    email,
    role: 'super_admin',
  });

  if (insertErr) {
    await supabaseAdmin.auth.admin.deleteUser(created.user.id);
    console.error(`Failed to insert super_admin profile: ${insertErr.message}`);
    process.exit(1);
  }

  console.log(`Successfully provisioned Super Admin: ${email} (id: ${created.user.id})`);
}

main().catch((err) => {
  console.error('Unexpected error provisioning Super Admin:', err instanceof Error ? err.message : err);
  process.exit(1);
});
