import { GoogleGenerativeAI } from "@google/generative-ai";
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from "next/server";

// 1. 初始化 Supabase (要在後端讀取樓盤)
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

// 2. 初始化 Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export async function POST(req: Request) {
  try {
    const { history } = await req.json();

    // --- STEP A: 從資料庫抓取真實樓盤 ---
    const { data: properties } = await supabase
      .from('properties')
      .select('title, price, area_net, district')
      .eq('is_active', true)
      .limit(5); // 暫時只抓 5 個，避免 Token 爆量

    // 把樓盤資料變成文字清單
    const propertyListText = properties?.map(p => 
      `- ${p.title} | 售價: $${(p.price / 1000000).toFixed(1)}M | 實用: ${p.area_net}呎`
    ).join('\n') || "暫無樓盤";

    // --- STEP B: 設定 Prompt (加入樓盤資料) ---
    // 這裡改回你剛剛測試成功的 gemini-1.5-flash (或者你成功的那個型號)
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    
    const prompt = `
      你是一個專業的香港地產代理 AI 助理 (AgentFlow)。
      
      【重要：你手上的樓盤清單】
      ${propertyListText}
      
      【任務】
      請根據客人最新的查詢，從上方清單中挑選合適的樓盤進行推介。
      
      【規則】
      1. **嚴格限制**：只能推介清單上有的樓盤，絕對不要編造不存在的樓盤。
      2. 如果清單裡沒有合適的，就誠實說暫時沒有，並問客人可否考慮其他條件。
      3. 用廣東話 (繁體)，語氣親切專業。
      4. 回覆要簡短，最後嘗試約睇樓。

      【對話記錄】
      ${history.map((msg: any) => `${msg.role === 'user' ? '客' : '我'}: ${msg.content}`).join('\n')}
    `;

    // --- STEP C: 產生回覆 ---
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();

    return NextResponse.json({ reply: text });

  } catch (error) {
    console.error("AI Error:", error);
    return NextResponse.json({ 
      reply: "(系統忙碌中) 陳生，不好意思，我稍後再回覆你詳細資料。" 
    });
  }
}