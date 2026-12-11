import { createClient as createSupabaseClient } from '@supabase/supabase-js'

// Cliente con la clave de servicio: solo para código de servidor de confianza
// (Server Actions y Route Handlers), nunca para Client Components ni para
// nada que se envíe al navegador.
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}
