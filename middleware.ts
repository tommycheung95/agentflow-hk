import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  // 1. 刷新用戶 Session (重要！確保登入狀態不過期)
  const { data: { user } } = await supabase.auth.getUser();

  // 2. 保護路由邏輯
  // 如果用戶沒登入 (user 為空)
  // 並且他"不是"在訪問登入頁、註冊頁、或 API
  if (
    !user &&
    !request.nextUrl.pathname.startsWith('/login') &&
    !request.nextUrl.pathname.startsWith('/auth') &&
    !request.nextUrl.pathname.startsWith('/chat-demo') // 允許客人免登入訪問 Demo
  ) {
    // 踢回登入頁
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return response;
}

export const config = {
  // 指定哪些路徑需要經過這個 Middleware
  matcher: [
    /*
     * 匹配所有路徑，除了:
     * - api (API routes)
     * - _next/static (靜態文件)
     * - _next/image (圖片優化)
     * - favicon.ico (圖標)
     */
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};