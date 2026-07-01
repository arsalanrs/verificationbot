import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSupabaseAuthEnv } from "@/lib/supabase/env";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const accessToken = searchParams.get("sso_at");
  const refreshToken = searchParams.get("sso_rt");
  const next = searchParams.get("next") || "/";

  let url: string;
  let key: string;
  try {
    ({ url, key } = getSupabaseAuthEnv());
  } catch (e) {
    console.error("[auth/callback] env error:", e);
    return new NextResponse("Auth is not configured on this server.", { status: 503 });
  }

  const redirectUrl = `${origin}${next}`;
  const response = NextResponse.redirect(redirectUrl);
  const cookieStore = await cookies();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options);
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  try {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        console.error("[auth/callback] exchangeCodeForSession:", error.message);
        return NextResponse.redirect(`${origin}/login?error=auth`);
      }
    } else if (accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) {
        console.error("[auth/callback] setSession:", error.message);
        return NextResponse.redirect(`${origin}/login?error=sso`);
      }
    }
  } catch (e) {
    console.error("[auth/callback] unexpected:", e);
    return new NextResponse("Unable to complete sign-in.", { status: 500 });
  }

  return response;
}
