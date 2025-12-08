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
    const body = await req.json();

    // 解析 WhatsApp 的複雜 JSON 結構
    const entry = body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;
    const message = value?.messages?.[0];

    // 如果不是訊息 (可能是已讀通知等)，直接忽略
    if (!message || message.type !== 'text') {
      return NextResponse.json({ status: "ignored" });
    }

    const from = message.from; // 客人電話 (例如 "85291234567")
    const text = message.text.body; // 客人說的話
    const userName = value?.contacts?.[0]?.profile?.name || "WhatsApp 客人";

    console.log(`收到 WhatsApp: ${from} 說: ${text}`);

    // --- A. 處理 Lead (找舊客 or 開新客) ---
    let leadId: string | null = null;
    let currentName = userName;

    const { data: existingLeads } = await supabase
      .from("leads")
      .select("id, name")
      .eq("phone", from)
      .limit(1);

    if (existingLeads && existingLeads.length > 0) {
      leadId = existingLeads[0].id;
      currentName = existingLeads[0].name; // 用回資料庫的名字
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

    // --- D. Gemini 思考 ---
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    const prompt = `
      你是地產代理 AgentFlow。
      樓盤庫存：\n${propertyList}
      對話記錄：\n${historyText}
      客人說：${text}
      
      請用廣東話簡短回覆，嘗試推介庫存樓盤。
    `;
    
    const result = await model.generateContent(prompt);
    const aiReply = result.response.text();

    // --- E. 存入 Bot 訊息 ---
    await supabase.from("messages").insert({
      lead_id: leadId,
      role: "bot",
      content: aiReply,
    });

    // --- F. 發送回 WhatsApp (最關鍵一步) ---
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
      console.error("WhatsApp 發送失敗:", await whatsappRes.text());
    }

    return NextResponse.json({ status: "ok" });

  } catch (err) {
    console.error("Webhook Error:", err);
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}