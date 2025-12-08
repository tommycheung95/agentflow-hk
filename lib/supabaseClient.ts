import { createBrowserClient } from '@supabase/ssr';

// ✨ 使用 createBrowserClient (支援 Cookie)，而不是舊的 createClient
export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);