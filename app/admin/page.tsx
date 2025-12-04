"use client";

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { Home, Plus, Trash2, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export default function AdminPage() {
  const [properties, setProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // 新增樓盤的表格狀態
  const [formData, setFormData] = useState({
    title: '',
    price: '',
    area_net: '',
    district: '將軍澳' // 預設值
  });

  // 1. 載入樓盤
  const fetchProperties = async () => {
    const { data, error } = await supabase
      .from('properties')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (data) setProperties(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchProperties();
  }, []);

  // 2. 新增樓盤
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.price) return;

    // 獲取當前用戶 ID (因為我們關了 RLS，這裡可以暫時寫死或是用 getUser)
    // 為了開發方便，我們先用之前那個固定 ID，或者隨便一個 ID
    // 正式版應該用: (await supabase.auth.getUser()).data.user?.id
    const fakeUserId = 'cae61079-e68e-4f33-8e25-bd7250a67b6a'; 

    const { error } = await supabase.from('properties').insert({
      agent_id: fakeUserId,
      title: formData.title,
      price: Number(formData.price),
      area_net: Number(formData.area_net),
      district: formData.district,
      is_active: true
    });

    if (error) {
      alert('新增失敗: ' + error.message);
    } else {
      alert('新增成功！AI 現在會推介這個盤了。');
      setFormData({ title: '', price: '', area_net: '', district: '將軍澳' }); // 清空表格
      fetchProperties(); // 重新載入列表
    }
  };

  // 3. 刪除樓盤
  const handleDelete = async (id: string) => {
    if (!confirm('確定要刪除這個盤嗎？')) return;
    const { error } = await supabase.from('properties').delete().eq('id', id);
    if (!error) fetchProperties();
  };

  return (
    <div className="min-h-screen bg-slate-50 p-8 text-slate-900 font-sans">
      <div className="max-w-4xl mx-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Link href="/" className="p-2 bg-white rounded-full border border-slate-200 hover:bg-slate-100 transition">
              <ArrowLeft size={20} className="text-slate-600"/>
            </Link>
            <h1 className="text-2xl font-bold text-slate-900">樓盤庫存管理</h1>
          </div>
          <div className="text-sm text-slate-500">共 {properties.length} 個盤</div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          
          {/* 左邊：新增表格 */}
          <div className="md:col-span-1">
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm sticky top-8">
              <h2 className="font-semibold mb-4 flex items-center gap-2">
                <Plus size={18} className="text-blue-600"/> 新增盤口
              </h2>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">樓盤名稱</label>
                  <input 
                    type="text" 
                    placeholder="例：天晉 IIIA期 高層海景"
                    className="w-full p-2 border border-slate-200 rounded-lg text-sm"
                    value={formData.title}
                    onChange={e => setFormData({...formData, title: e.target.value})}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">價錢 ($)</label>
                    <input 
                      type="number" 
                      placeholder="8000000"
                      className="w-full p-2 border border-slate-200 rounded-lg text-sm"
                      value={formData.price}
                      onChange={e => setFormData({...formData, price: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">面積 (呎)</label>
                    <input 
                      type="number" 
                      placeholder="500"
                      className="w-full p-2 border border-slate-200 rounded-lg text-sm"
                      value={formData.area_net}
                      onChange={e => setFormData({...formData, area_net: e.target.value})}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">地區</label>
                  <select 
                    className="w-full p-2 border border-slate-200 rounded-lg text-sm"
                    value={formData.district}
                    onChange={e => setFormData({...formData, district: e.target.value})}
                  >
                    <option value="將軍澳">將軍澳</option>
                    <option value="康城">康城</option>
                    <option value="調景嶺">調景嶺</option>
                    <option value="坑口">坑口</option>
                    <option value="寶琳">寶琳</option>
                  </select>
                </div>
                <button type="submit" className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition shadow-sm">
                  確認上架
                </button>
              </form>
            </div>
          </div>

          {/* 右邊：列表 */}
          <div className="md:col-span-2 space-y-4">
            {loading ? (
              <div className="text-center text-slate-400 py-10">載入中...</div>
            ) : properties.map((prop) => (
              <div key={prop.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex justify-between items-center group">
                <div>
                  <div className="font-semibold text-slate-800">{prop.title}</div>
                  <div className="text-sm text-slate-500 flex gap-3 mt-1">
                    <span className="bg-slate-100 px-2 py-0.5 rounded text-xs">{prop.district}</span>
                    <span>${(prop.price / 1000000).toFixed(1)}M</span>
                    <span>{prop.area_net} 呎</span>
                    <span className="text-slate-400">@{Math.round(prop.price / prop.area_net)}/呎</span>
                  </div>
                </div>
                <button 
                  onClick={() => handleDelete(prop.id)}
                  className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>

        </div>
      </div>
    </div>
  );
}
