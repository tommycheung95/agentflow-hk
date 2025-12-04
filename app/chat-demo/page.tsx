"use client";

import React, { useState, useRef, useEffect } from 'react';
import { Send, User, Bot, Sparkles, MessageCircle, ShieldCheck } from 'lucide-react';
// 👇 1. 引入 supabase client (確保路徑正確)
import { supabase } from '@/lib/supabaseClient'; 

export default function CustomerChat() {
  const [hasStarted, setHasStarted] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [leadId, setLeadId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // 👇✨ 2. 新增：Realtime 監聽 (關鍵！)
  useEffect(() => {
    if (!leadId) return; // 如果還沒開始聊天，就不監聽

    console.log("開始監聽聊天室:", leadId);

    // 建立監聽頻道
    const channel = supabase
      .channel('chat-room')
      .on(
        'postgres_changes',
        {
          event: 'INSERT', // 監聽「新增」事件
          schema: 'public',
          table: 'messages',
          filter: `lead_id=eq.${leadId}` // 只聽這個客人的對話
        },
        (payload) => {
          const newMsg = payload.new;
          console.log("收到新訊息:", newMsg);

          // ⚠️ 我們只關心 'agent' (經紀人) 發出的訊息
          // 因為 'user' 和 'bot' 的訊息，我們在 handleSend 裡已經手動加過了 (避免重複)
          if (newMsg.role === 'agent') {
             setMessages((prev) => [...prev, newMsg]);
          }
        }
      )
      .subscribe();

    // 清理函數：離開頁面時取消監聽
    return () => {
      supabase.removeChannel(channel);
    };
  }, [leadId]);


  const handleStartChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName || !guestPhone) {
      alert("請輸入稱呼及電話方便聯絡");
      return;
    }
    setHasStarted(true);
    // 第一句歡迎語
    setMessages([{
      id: 'welcome',
      role: 'bot',
      content: `你好 ${guestName}！我是 AgentFlow 智能助理。請問你想搵邊區嘅樓盤？`
    }]);
  };

  const handleSend = async () => {
    if (!input.trim() || loading) return;

    const userText = input;
    setInput("");
    setLoading(true);

    // 樂觀更新 (自己先顯示)
    const tempUserMsg = { role: 'user', content: userText, id: Date.now() };
    setMessages(prev => [...prev, tempUserMsg]);

    try {
      const res = await fetch('/api/chat/user-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadId: leadId,
          content: userText,
          name: guestName,
          phone: guestPhone 
        })
      });

      const data = await res.json();
      if (data.error) throw new Error(data.error);

      if (data.leadId && !leadId) setLeadId(data.leadId); // 記住 ID

      // 顯示 Bot 回覆
      const botMsg = { role: 'bot', content: data.reply, id: Date.now() + 1 };
      setMessages(prev => [...prev, botMsg]);

    } catch (err) {
      console.error(err);
      alert("連線失敗");
    } finally {
      setLoading(false);
    }
  };

  // ---------------- UI (保持不變，只加了一點 Agent 頭像邏輯) ----------------

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 h-[650px] flex flex-col relative">
        
        {/* Header */}
        <div className="bg-blue-600 p-4 text-white flex items-center gap-3 shadow-md z-10">
          <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
            <Bot size={24} />
          </div>
          <div>
            <h1 className="font-bold text-lg">AgentFlow 搵樓助手</h1>
            <p className="text-xs text-blue-100 flex items-center gap-1">
              <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span> 
              24/7 在線回覆
            </p>
          </div>
        </div>

        {!hasStarted && (
          <div className="flex-1 flex flex-col items-center justify-center p-8 bg-slate-50">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 w-full">
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-3">
                  <MessageCircle size={32} />
                </div>
                <h2 className="text-xl font-bold text-slate-800">開始諮詢</h2>
                <p className="text-sm text-slate-500 mt-1">留低資料，AI 即時為你配對筍盤</p>
              </div>

              <form onSubmit={handleStartChat} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">點稱呼你？</label>
                  <input 
                    type="text" 
                    required
                    className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition"
                    placeholder="陳先生 / Miss Lee"
                    value={guestName}
                    onChange={e => setGuestName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">WhatsApp / 電話</label>
                  <input 
                    type="tel" 
                    required
                    className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition"
                    placeholder="6123 4567"
                    value={guestPhone}
                    onChange={e => setGuestPhone(e.target.value)}
                  />
                </div>
                <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-bold shadow-lg shadow-blue-200 transition active:scale-95">
                  開始對話
                </button>
              </form>
            </div>
          </div>
        )}

        {hasStarted && (
          <>
            <div className="flex-1 bg-slate-50 p-4 overflow-y-auto space-y-4">
              {messages.map((msg) => (
                <div key={msg.id} className={`flex gap-2 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  
                  {/* 頭像邏輯：User, Bot, Agent */}
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    msg.role === 'user' ? 'bg-blue-600 text-white' : 
                    msg.role === 'agent' ? 'bg-purple-600 text-white' : // Agent 是紫色
                    'bg-white border border-slate-200 text-blue-600'
                  }`}>
                    {msg.role === 'user' ? <User size={14} /> : 
                     msg.role === 'agent' ? <ShieldCheck size={14} /> : // Agent 用盾牌圖標
                     <Sparkles size={14} />}
                  </div>

                  {/* 氣泡樣式 */}
                  <div className={`p-3 rounded-2xl text-sm max-w-[80%] shadow-sm leading-relaxed ${
                    msg.role === 'user' 
                      ? 'bg-blue-600 text-white rounded-tr-none' 
                      : msg.role === 'agent'
                        ? 'bg-purple-100 text-purple-900 border border-purple-200 rounded-tl-none' // Agent 氣泡
                        : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none'
                  }`}>
                    {msg.role === 'agent' && <div className="text-[10px] font-bold text-purple-600 mb-1">Agent Alex</div>}
                    {msg.content}
                  </div>
                </div>
              ))}
              
              {loading && (
                <div className="flex gap-2">
                   <div className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center"><Sparkles size={14} className="text-blue-600 animate-pulse"/></div>
                   <div className="bg-white p-3 rounded-2xl text-slate-400 text-sm border border-slate-200 shadow-sm">正在搜尋樓盤...</div>
                </div>
              )}
              <div ref={scrollRef}></div>
            </div>

            <div className="p-4 bg-white border-t border-slate-100">
              <div className="flex gap-2 items-center">
                <input 
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder="輸入訊息..."
                  className="flex-1 bg-slate-100 border-0 rounded-full px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:outline-none transition"
                />
                <button 
                  onClick={handleSend}
                  disabled={loading}
                  className="bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-full transition disabled:opacity-50 shadow-md"
                >
                  <Send size={18} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}