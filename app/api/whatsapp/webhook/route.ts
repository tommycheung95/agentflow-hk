import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { GoogleGenerativeAI } from "@google/generative-ai";

// 初始化 Clients
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

// ⚠️ 暫時寫死你的 Agent ID (等你做完登入系統後，這裡要改成動態獲取)
const DEFAULT_AGENT_ID = 'cae61079-e68e-4f33-8e25-bd7250a67b6a'; 

// 1. GET: 讓 Meta 驗證你的 Webhook 網址是否有效
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  // 這裡的 token 要跟你在 .env 設定的一樣
  if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }

  return new NextResponse("Forbidden", { status: 403 });
}

// 2. POST: 接收 WhatsApp 訊息 -> 存入 Supabase -> AI 回覆
export async function POST(req: Request) {
  try {
    console.log("🔥 [DEBUG] POST請求到達！正在讀取 Body...");

    const body = await req.json();
    
    // 檢查是不是 WhatsApp 的測試用狀態更新 (Status Update)，如果是就忽略
    const entry = body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;
    const message = value?.messages?.[0];

    if (!message) {
      // 這是正常的，Meta 會一直發送 "已讀"、"已送達" 的通知，我們只需忽略
      return NextResponse.json({ status: "ignored_status_update" });
    }

    if (message.type !== 'text') {
      console.log(`⚠️ [DEBUG] 收到非文字訊息: ${message.type}`);
      return NextResponse.json({ status: "ignored_non_text" });
    }

    const from = message.from; // 客人電話
    const text = message.text.body; // 客人訊息
    const userName = value?.contacts?.[0]?.profile?.name || "WhatsApp 客人";

    console.log(`✅ [DEBUG] 收到訊息！來自: ${from}, 內容: ${text}`);

    // --- A. 處理 Lead (找舊客 or 開新客) ---
    let leadId: string | null = null;

    const { data: existingLeads } = await supabase
      .from("leads")
      .select("id")
      .eq("phone", from)
      .limit(1);

    if (existingLeads && existingLeads.length > 0) {
      leadId = existingLeads[0].id;
    } else {
      const { data: newLead, error } = await supabase
        .from("leads")
        .insert({
          agent_id: DEFAULT_AGENT_ID,
          name: userName,
          phone: from,
          status: 'new'
        })
        .select()
        .single();
      
      if (error) throw error;
      leadId = newLead.id;
    }

    // --- B. 存入 User 訊息 ---
    await supabase.from("messages").insert({
      lead_id: leadId,
      role: "user",
      content: text,
    });

    // --- C. RAG (抓樓盤 + 歷史) ---
    const { data: properties } = await supabase
      .from("properties")
      .select("title, price, area_net, district")
      .eq("is_active", true)
      .limit(5);
    
    const propertyList = properties?.map(p => 
      `- ${p.title} ($${(p.price/1000000).toFixed(1)}M)`
    ).join("\n") || "暫無";

    const { data: history } = await supabase
      .from("messages")
      .select("role, content")
      .eq("lead_id", leadId)
      .order("created_at", { ascending: true })
      .limit(10);
    
    const historyText = history?.map(m => `${m.role}: ${m.content}`).join("\n");

    // --- D. Gemini 思考 (✨ 修復重點：改用 stable 版本) ---
    // 如果 gemini-1.5-flash-latest 還是不行，請改用 "gemini-pro"
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-latest" });

    const prompt = `
      你是地產代理 AgentFlow。
      樓盤庫存：\n${propertyList}
      對話記錄：\n${historyText}
      客人說：${text}
      
      請用廣東話簡短回覆，嘗試推介庫存樓盤。
    `;
    
    const result = await model.generateContent(prompt);
    const aiReply = result.response.text();

    console.log(`🤖 [AI 回覆]: ${aiReply}`);

    // --- E. 存入 Bot 訊息 ---
    await supabase.from("messages").insert({
      lead_id: leadId,
      role: "bot",
      content: aiReply,
    });

    // --- F. 發送回 WhatsApp ---
    const whatsappRes = await fetch(
      `https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: from,
          text: { body: aiReply },
        }),
      }
    );

    if (!whatsappRes.ok) {
      const errText = await whatsappRes.text();
      console.error("❌ WhatsApp 發送失敗:", errText);
      throw new Error(`WhatsApp API Error: ${errText}`);
    }

    return NextResponse.json({ status: "ok" });

  } catch (err: any) {
    console.error("❌ [CRITICAL ERROR] 系統崩潰:", err);
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}