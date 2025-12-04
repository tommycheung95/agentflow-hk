import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { GoogleGenerativeAI } from "@google/generative-ai";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

const DEFAULT_AGENT_ID = 'cae61079-e68e-4f33-8e25-bd7250a67b6a'; // 你的 ID

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { leadId, content, name, phone } = body;

    let effectiveLeadId = leadId;
    let currentGuestName = name || "客人"; // 預設名稱

    // 1️⃣ 處理 Lead ID & 名字
    if (!effectiveLeadId) {
      // 新客：建立 Lead
      const { data: newLead, error } = await supabase
        .from("leads")
        .insert({
          agent_id: DEFAULT_AGENT_ID,
          name: name || "網站訪客",
          phone: phone || "未知號碼",
          status: 'new'
        })
        .select()
        .single();
      
      if (error) throw new Error(error.message);
      effectiveLeadId = newLead.id;
    } else {
      // 舊客：去資料庫查他的名字 (這是修正的關鍵！)
      const { data: existingLead } = await supabase
        .from("leads")
        .select("name")
        .eq("id", effectiveLeadId)
        .single();
      
      if (existingLead && existingLead.name) {
        currentGuestName = existingLead.name;
      }
    }

    // 2️⃣ 存客人訊息
    await supabase.from("messages").insert({
        lead_id: effectiveLeadId,
        role: "user",
        content,
    });

    // 3️⃣ 取 History
    const { data: history } = await supabase
      .from("messages")
      .select("role, content")
      .eq("lead_id", effectiveLeadId)
      .order("created_at", { ascending: true })
      .limit(10);

    // 4️⃣ 取樓盤 (RAG)
    const { data: properties } = await supabase
      .from("properties")
      .select("title, price, area_net, district")
      .eq("is_active", true)
      .limit(5);

    const propertyListText = properties?.map(
        (p) => `- ${p.title} | $${(p.price / 1_000_000).toFixed(1)}M | ${p.area_net}呎 | ${p.district}`
      ).join("\n") || "暫無樓盤";

    // 5️⃣ Call Gemini (放入名字！)
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    const conversationText = history?.map((m) => 
        `${m.role === "user" ? currentGuestName : "AI"}: ${m.content}`
    ).join("\n") || "";

    const prompt = `
      你是一位香港地產代理 AI 助理 (AgentFlow)。
      你正在與一位名叫【${currentGuestName}】的客人對話。請在適當時候稱呼他/她。
      
      【可推介樓盤清單】
      ${propertyListText}

      【規則】
      1. 必須基於以上樓盤回答。
      2. 語氣：廣東話、親切、專業。
      3. 不要自創樓盤。

      【對話記錄】
      ${conversationText}

      【${currentGuestName} 最新一句】
      ${content}
    `;

    const result = await model.generateContent(prompt);
    const botText = result.response.text();

    // 6️⃣ 存 Bot 回覆
    const { data: botInserted } = await supabase
      .from("messages")
      .insert({
        lead_id: effectiveLeadId,
        role: "bot",
        content: botText,
      })
      .select()
      .single();

    return NextResponse.json({
      leadId: effectiveLeadId,
      reply: botText,
      botMessage: botInserted 
    });

  } catch (error) {
    console.error("API error:", error);
    return NextResponse.json({ error: "系統錯誤" }, { status: 500 });
  }
}