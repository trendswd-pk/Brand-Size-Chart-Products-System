/** Demo Mode: Supabase is disabled. */
export function getSupabase(): never {
  throw new Error('Demo Mode: Supabase disabled')
}

export const supabase = new Proxy(
  {},
  {
    get() {
      throw new Error('Demo Mode: Supabase disabled')
    },
  }
) as never
