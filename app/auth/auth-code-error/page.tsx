"use client";

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react'; // 👈 1. 引入 Suspense

// 👈 2. 把原本讀取 searchParams 的內容拆出來，變成一個獨立組件
function ErrorContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');

  return (
    <div className="bg-white p-8 rounded-xl shadow-lg max-w-md w-full text-center border border-red-100">
      <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
        <span className="text-2xl">⚠️</span>
      </div>
      <h1 className="text-xl font-bold text-slate-900 mb-2">登入發生問題</h1>
      <p className="text-slate-600 mb-6">
        抱歉，驗證您的身份時發生錯誤。
        {error && <span className="block mt-2 text-xs text-red-500 font-mono bg-red-50 p-2 rounded">Error: {error}</span>}
      </p>
      <Link 
        href="/login" 
        className="block w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg transition"
      >
        返回登入頁
      </Link>
    </div>
  );
}

// 👈 3. 主頁面只負責顯示背景和 Suspense 邊界
export default function AuthErrorPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-4">
      {/* 這裡加 Suspense，fallback 是載入參數時顯示的暫位符 */}
      <Suspense fallback={<div>載入錯誤訊息中...</div>}>
        <ErrorContent />
      </Suspense>
    </div>
  );
}