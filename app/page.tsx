"use client";

import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { 
  MessageSquare, Users, TrendingUp, Bell, Phone, Home, User, Bot, Send, Sparkles, Loader2
} from 'lucide-react';

export default function Dashboard() {
  const [leads, setLeads] = useState<any[]>([]);
  const [selectedLead, setSelectedLead] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [inputText, setInputText] = useState("");
  // ✨ 新增：AI 是否正在思考中
  const [isAiThinking, setIsAiThinking] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 1. 初始載入 (這部分不變)
  useEffect(() => {
    const fetchLeads = async () => {
      try {
        const { data, error } = await supabase
          .from('leads')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) throw error;
        if (data) {
          setLeads(data);
          if (data.length > 0) handleSelectLead(data[0]);
        }
      } catch (error) {
        console.error('Error fetching leads:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchLeads();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSelectLead = async (lead: any) => {
    setSelectedLead(lead);
    setMessages([]); 
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('lead_id', lead.id)
      .order('created_at', { ascending: true });

    if (!error) setMessages(data || []);
  };

  const sendMessage = async () => {
    if (!inputText.trim() || !selectedLead) return;

    const tempText = inputText;
    setInputText(""); 

    // 儲存到 Supabase
    const { data, error } = await supabase
      .from('messages')
      .insert({
        lead_id: selectedLead.id,
        role: 'agent', 
        content: tempText
      })
      .select();

    if (error) {
      console.error('發送失敗:', error);
      setInputText(tempText);
    } else {
      if (data) {
        setMessages((prev) => [...prev, data[0]]);
      }
    }
  };

  // ✨ 新增：呼叫 AI 產生建議回覆
const generateAiReply = async () => {
    if (!selectedLead || messages.length === 0) return;
    
    setIsAiThinking(true);
    try {
      // 1. 呼叫 Gemini API
      const response = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // 傳送最近 5 句對話給 AI 作為上下文
          history: messages.slice(-5) 
        })
      });

      const data = await response.json();
      
      if (data.reply) {
        // 2. 動作 A: 把 AI 的建議直接填入「輸入框」，方便 Agent 修改
        setInputText(data.reply); 

        // 3. 動作 B: 同時把這條建議存入 Supabase，標記為 'bot'
        // 這樣畫面就會立刻多出一個藍色的氣泡
        const { data: insertedMsg, error } = await supabase
          .from('messages')
          .insert({
            lead_id: selectedLead.id,
            role: 'bot', // ✨ 這裡我們用 'bot' 來區分這是 AI 的建議草稿
            content: data.reply
          })
          .select()
          .single(); // .single() 確保回傳單一物件

        if (!error && insertedMsg) {
          // 4. 更新前端畫面，讓氣泡立刻彈出來
          setMessages((prev) => [...prev, insertedMsg]);
        }
      }
    } catch (error) {
      console.error("AI 失敗:", error);
      alert("AI 暫時無法思考，請稍後再試");
    } finally {
      setIsAiThinking(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') sendMessage();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex text-slate-900 font-sans">
      
      {/* Sidebar (不變) */}
      <aside className="w-64 bg-white border-r border-slate-200 hidden md:flex flex-col">
        <div className="p-6 border-b border-slate-100">
          <h1 className="text-2xl font-bold text-blue-600 flex items-center gap-2">
            <Home className="w-6 h-6" /> AgentFlow
          </h1>
        </div>
        <nav className="flex-1 p-4 space-y-1">
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-blue-50 text-blue-600">
            <TrendingUp size={20} /> <span className="text-sm font-medium">數據概覽</span>
          </div>
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-600 hover:bg-slate-50">
            <Users size={20} /> <span className="text-sm">客戶列表</span>
          </div>
          <a href="/admin" className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-600 hover:bg-slate-50 transition">
    <Home size={20} /> <span className="text-sm">樓盤庫存</span>
  </a>

</nav>

      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0">
          <h2 className="text-lg font-semibold text-slate-800">
            {loading ? '載入中...' : `早晨，資料庫共有 ${leads.length} 個查詢`}
          </h2>
          <Bell size={20} className="text-slate-400"/>
        </header>

        <div className="flex-1 flex overflow-hidden p-6 gap-6">
          
          {/* 左邊：客戶列表 (不變) */}
          <div className="w-1/3 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-100 font-semibold bg-slate-50">客戶列表</div>
            <div className="flex-1 overflow-y-auto">
              {leads.map((lead) => (
                <div 
                  key={lead.id}
                  onClick={() => handleSelectLead(lead)}
                  className={`p-4 border-b border-slate-50 cursor-pointer hover:bg-slate-50 transition ${
                    selectedLead?.id === lead.id ? 'bg-blue-50 border-l-4 border-l-blue-500' : ''
                  }`}
                >
                  <div className="flex justify-between mb-1">
                    <span className="font-medium text-slate-900">{lead.name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-100 text-orange-700">🔥 High</span>
                  </div>
                  <div className="text-sm text-slate-500 mb-1">{lead.phone}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 右邊：對話視窗 */}
          <div className="w-2/3 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
            {selectedLead ? (
              <>
                <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-white shadow-sm z-10">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">{selectedLead.name}</h2>
                    <p className="text-xs text-slate-500">{selectedLead.phone}</p>
                  </div>
                  <button className="bg-green-600 text-white px-3 py-1.5 rounded text-sm flex gap-2">
                    <MessageSquare size={16}/> WhatsApp
                  </button>
                </div>

                {/* 對話區域 */}
               <div className="flex-1 p-6 bg-slate-50 overflow-y-auto space-y-4">
  {messages.map((msg) => {
    // 判斷是否靠右 (Agent 或 Bot 都靠右)
    const isMe = msg.role === 'agent' || msg.role === 'bot';
    
    return (
      <div key={msg.id} className={`flex gap-3 ${isMe ? 'flex-row-reverse' : ''}`}>
        
        {/* 1. 頭像 (Avatar) */}
        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
          msg.role === 'user' ? 'bg-green-100 text-green-700' : 
          msg.role === 'agent' ? 'bg-purple-100 text-purple-700' : 
          'bg-slate-200 text-slate-600' // Bot 用灰色頭像
        }`}>
          {msg.role === 'user' ? <User size={14}/> : 
           msg.role === 'agent' ? 'ME' : 
           <Sparkles size={14}/>} {/* Bot 用閃亮圖標 */}
        </div>

        {/* 2. 氣泡 (Bubble) - 你的代碼整合在這裡 */}
        <div className={`p-3 rounded-2xl shadow-sm max-w-[80%] text-sm leading-relaxed ${
          msg.role === 'user' 
            ? 'bg-green-50 text-green-900 border border-green-100 rounded-tl-none' // 客人：左上角尖
            : msg.role === 'agent' 
              ? 'bg-purple-100 text-purple-900 border border-purple-200 rounded-tr-none' // Agent：右上角尖
              : 'bg-white text-slate-600 border border-slate-300 rounded-tr-none border-dashed' // Bot：虛線框 + 右上角尖
        }`}>
          
          {/* Bot 專用標籤 */}
          {msg.role === 'bot' && (
            <span className="flex items-center gap-1 text-[10px] text-blue-500 font-bold mb-1">
              <Sparkles size={10} /> AI 建議:
            </span>
          )}
          
          {msg.content}
          
          <div className="text-[10px] opacity-50 mt-1 text-right">
            {new Date(msg.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
          </div>
        </div>
      </div>
    );
  })}
  <div ref={messagesEndRef} />
</div>

                {/* 輸入區域 */}
                <div className="p-4 bg-white border-t border-slate-100">
                   
                   {/* ✨ AI 建議按鈕 */}
                   <div className="mb-3 flex justify-end">
                      <button 
                        onClick={generateAiReply}
                        disabled={isAiThinking}
                        className="flex items-center gap-2 text-xs font-medium text-purple-600 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-full transition disabled:opacity-50"
                      >
                        {isAiThinking ? (
                          <><Loader2 size={14} className="animate-spin"/> AI 思考中...</>
                        ) : (
                          <><Sparkles size={14}/> AI 建議回覆</>
                        )}
                      </button>
                   </div>

                   <div className="relative">
                     <input 
                       type="text" 
                       value={inputText}
                       onChange={(e) => setInputText(e.target.value)}
                       onKeyDown={handleKeyDown}
                       placeholder="輸入回覆... (按 Enter 發送)" 
                       className="w-full pl-4 pr-12 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                     />
                     <button 
                        onClick={sendMessage}
                        className="absolute right-2 top-2 p-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                     >
                       <Send size={16} />
                     </button>
                   </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-400">請選擇一位客戶</div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}