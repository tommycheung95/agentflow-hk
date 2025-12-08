"use client";

import { useEffect, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { Auth } from '@supabase/auth-ui-react';
import { ThemeSupa } from '@supabase/auth-ui-shared';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [isClient, setIsClient] = useState(false);

  // 1. 初始化 Supabase Client (使用新的 SSR 套件寫法)
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  // 2. 檢查登入狀態 & 解決 Hydration 問題
  useEffect(() => {
    setIsClient(true);
    
    // 檢查是否已登入，是的話踢回首頁
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        router.push('/'); 
      }
    };
    checkSession();

    // 監聽登入事件
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN') {
        router.push('/'); 
      }
    });

    return () => subscription.unsubscribe();
  }, [router, supabase]);

  if (!isClient) return null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      
      {/* 標題區域 */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
          AgentFlow
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          地產代理的 AI 智能副手
        </p>
      </div>

      {/* 登入框區域 */}
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow-xl shadow-slate-200 sm:rounded-xl sm:px-10 border border-slate-100">
          
          <Auth
            supabaseClient={supabase}
            appearance={{
              theme: ThemeSupa,
              variables: {
                default: {
                  colors: {
                    brand: '#2563eb',
                    brandAccent: '#1d4ed8',
                  },
                },
              },
              className: {
                button: 'rounded-lg',
                input: 'rounded-lg',
              }
            }}
            providers={['google']} 
            redirectTo={`${typeof window !== 'undefined' ? window.location.origin : ''}/auth/callback`}
            onlyThirdPartyProviders={false}
            view="sign_in"
            localization={{
              variables: {
                sign_in: {
                  email_label: '電郵地址',
                  password_label: '密碼',
                  button_label: '登入',
                  loading_button_label: '登入中...',
                  link_text: '已有帳號？登入',
                },
                sign_up: {
                  link_text: '沒有帳號？註冊',
                  button_label: '註冊新帳號',
                }
              },
            }}
          />
        </div>
        
        <p className="mt-6 text-center text-xs text-slate-400">
          登入即代表同意 AgentFlow 服務條款
        </p>
      </div>
    </div>
  );
}