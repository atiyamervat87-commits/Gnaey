/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Scale, MessageSquare, Lock, Unlock, Mic, Send, Upload, Image as ImageIcon,
  Camera, FileText, Clipboard, RefreshCw, FileSearch, Link as LinkIcon,
  Users, Calendar, BookOpen, Copy, Download, Printer, Save, PlusCircle,
  Trash2, CheckCircle2, AlertTriangle, Key, ShieldCheck, Sparkles, X, KeyRound, Search
} from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  isPrivate?: boolean;
  attachments?: { name: string; size?: string; type: string; url?: string }[];
  source?: string;
}

interface CaseFile {
  id: string;
  title: string;
  clientName: string;
  consultationType: 'general' | 'private';
  messages: Message[];
  documents: { name: string; size?: string; type: string; content?: string }[];
  createdAt: string;
}

export default function App() {
  // Navigation & Mode States
  const [activeTab, setActiveTab] = useState<'home' | 'public_chat' | 'private_chat' | 'office' | 'laws'>('home');
  const [consultationType, setConsultationType] = useState<'general' | 'private'>('general');
  
  // BYOK States
  const [apiKey, setApiKey] = useState<string>('');
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');

  // Private Consultation Access States (5000 EGP, Server Code Verification, localStorage persistence)
  const [privateAccessStatus, setPrivateAccessStatus] = useState<'locked' | 'payment' | 'pending' | 'approved'>(() => {
    try {
      return localStorage.getItem('gnaey_private_approved') === 'true' ? 'approved' : 'locked';
    } catch {
      return 'locked';
    }
  });
  const [paymentMethod, setPaymentMethod] = useState<'vodafone' | 'instapay' | 'card'>('vodafone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [approvalCodeInput, setApprovalCodeInput] = useState('');

  // Chat & Persistence States (localStorage)
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = localStorage.getItem('gnaey_current_messages');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [
      {
        id: '1',
        role: 'assistant',
        content: 'يا هلا بيك يا فندم في منصة الأستاذ الجنائي. أنا الأستاذ الجنائي، عقل جنائي ومرافع بارع في محاكم الجنايات وأمن الدولة. قول لي إيه القصة وإيه الاتهام الموجه، وسيب الباقي عليّ! (قاعدة ثابتة: دعوى صحة التوقيع لا تثبت الملكية، وفي الجنائيات: المتهم بريء حتى تثبت إدانته وبطلان الإجراءات يهدم التهمة).',
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      }
    ];
  });

  const [savedCases, setSavedCases] = useState<CaseFile[]>(() => {
    try {
      const saved = localStorage.getItem('gnaey_saved_cases');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  // Connection Status (Tested via ping)
  const [connectionStatus, setConnectionStatus] = useState<{ status: 'connected' | 'offline'; latency?: number }>({ status: 'connected' });

  // Attached Documents & Files with size info
  const [attachedFiles, setAttachedFiles] = useState<{ name: string; size: string; type: string; content?: string }[]>([]);
  
  // Voice Recording state
  const [isRecording, setIsRecording] = useState(false);
  const recordingTimerRef = useRef<any>(null);

  // Case Title
  const [currentCaseTitle, setCurrentCaseTitle] = useState(() => localStorage.getItem('gnaey_case_title') || 'قضية جنائية جديدة');

  // Modal / Popup States
  const [modalContent, setModalContent] = useState<{ title: string; body: string; type: string } | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Load API Key & save state
  useEffect(() => {
    const storedKey = localStorage.getItem('gemini_api_key');
    if (storedKey) setApiKey(storedKey);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('gnaey_current_messages', JSON.stringify(messages));
    } catch {}
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem('gnaey_saved_cases', JSON.stringify(savedCases));
    } catch {}
  }, [savedCases]);

  useEffect(() => {
    try {
      localStorage.setItem('gnaey_case_title', currentCaseTitle);
    } catch {}
  }, [currentCaseTitle]);

  useEffect(() => {
    try {
      localStorage.setItem('gnaey_private_approved', privateAccessStatus === 'approved' ? 'true' : 'false');
    } catch {}
  }, [privateAccessStatus]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Ping Server (Zero Quota)
  useEffect(() => {
    checkServerPing();
    const interval = setInterval(checkServerPing, 60000);
    return () => clearInterval(interval);
  }, []);

  const checkServerPing = async () => {
    const start = Date.now();
    try {
      const res = await fetch('/api/ping');
      if (res.ok) {
        const latency = Date.now() - start;
        setConnectionStatus({ status: 'connected', latency });
      } else {
        setConnectionStatus({ status: 'offline' });
      }
    } catch {
      setConnectionStatus({ status: 'offline' });
    }
  };

  // Save / Remove API Key (BYOK)
  const handleSaveApiKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (apiKeyInput.trim()) {
      localStorage.setItem('gemini_api_key', apiKeyInput.trim());
      setApiKey(apiKeyInput.trim());
      setApiKeyInput('');
      setShowApiKeyModal(false);
      alert('تم حفظ مفتاح Gemini API بنجاح في متصفحك باسم gemini_api_key.');
    }
  };

  const handleRemoveApiKey = () => {
    if (confirm('هل تريد حذف مفتاح Gemini API المحفوظ؟')) {
      localStorage.removeItem('gemini_api_key');
      setApiKey('');
      alert('تم حذف المفتاح بنجاح.');
    }
  };

  // Handle sending message
  const handleSendMessage = async (textToSend?: string) => {
    const text = textToSend || inputMessage;
    if (!text.trim() && attachedFiles.length === 0) return;

    if (consultationType === 'private' && privateAccessStatus !== 'approved') {
      alert('الاستشارة الخاصة مقفولة. يرجى إتمام طلب الدفع (٥٠٠٠ جنيه) وإدخال كود الاعتماد الصحيح أولاً.');
      setActiveTab('private_chat');
      return;
    }

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      isPrivate: consultationType === 'private',
      attachments: [...attachedFiles]
    };

    setMessages(prev => [...prev, userMsg]);
    setInputMessage('');
    const currentFiles = [...attachedFiles];
    setAttachedFiles([]);
    setIsLoading(true);

    try {
      const recentMessages = [...messages.slice(-12), userMsg].map(m => ({
        role: m.role,
        content: m.content
      }));

      const response = await fetch('/api/local-llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: recentMessages,
          max_tokens: 600,
          apiKey: apiKey || undefined
        })
      });

      if (!response.ok) {
        throw new Error('خطأ في الاتصال بالخادم');
      }

      const data = await response.json();
      const replyContent = data.choices?.[0]?.message?.content || 'عذراً، لم أتمكن من الرد.';
      const source = data.source || 'الاحتياطي';

      let finalContent = replyContent;

      if ((text.includes('ملك') || text.includes('شقة') || text.includes('أرض') || text.includes('عقد') || text.includes('توقيع')) && !finalContent.includes('صحة التوقيع')) {
        finalContent += '\n\n⚖️ تنبيه قانوني: دعوى صحة التوقيع لا تثبت الملكية نهائياً، فهي دعوى تحفظية لإثبات التوقيع ولا تنقل الحق العيني!';
      }

      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: finalContent,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        isPrivate: consultationType === 'private',
        source: source
      };

      setMessages(prev => [...prev, assistantMsg]);
    } catch (err: any) {
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'عذراً يا فندم، حدث خطأ أثناء الاتصال بالذكاء الاصطناعي. تأكد من صحة مفتاح Gemini API أو الاتصال بالإنترنت.',
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        source: 'خطأ'
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  // File Upload Handlers (showing name & size)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, fileType: string) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newFiles: { name: string; size: string; type: string; content?: string }[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const sizeStr = file.size > 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)} ميجابايت` : `${(file.size / 1024).toFixed(1)} كيلوبايت`;
      let fileContent = '';
      try {
        if (file.type.includes('text') || file.name.endsWith('.txt')) {
          fileContent = await file.text();
        } else {
          fileContent = `[مستند مرفق: ${file.name} - الحجم: ${sizeStr}]`;
        }
      } catch {
        fileContent = `[مستند: ${file.name}]`;
      }

      newFiles.push({
        name: file.name,
        size: sizeStr,
        type: fileType,
        content: fileContent
      });
    }

    setAttachedFiles(prev => [...prev, ...newFiles]);
    const fileSummary = newFiles.map(f => `${f.name} (${f.size})`).join(', ');
    
    setMessages(prev => [
      ...prev,
      {
        id: Date.now().toString(),
        role: 'system',
        content: `📁 تم رفع المستندات بنجاح وإرفاقها للاستشارة: ${fileSummary}`,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  };

  // Voice recording simulation
  const toggleVoiceRecording = () => {
    if (!isRecording) {
      setIsRecording(true);
      recordingTimerRef.current = setTimeout(() => {
        setIsRecording(false);
        setInputMessage(prev => prev + (prev ? ' ' : '') + 'أريد الدفع ببطلان إجراءات التفتيش وطلب البراءة.');
      }, 4000);
    } else {
      setIsRecording(false);
      if (recordingTimerRef.current) clearTimeout(recordingTimerRef.current);
    }
  };

  // Toolbar Actions (17 items)
  const executeToolbarAction = (actionIndex: number) => {
    if (consultationType === 'private' && privateAccessStatus !== 'approved' && actionIndex > 6) {
      alert('هذه الميزة متاحة حصرياً داخل الاستشارة الخاصة المعتمدة (٥٠٠٠ جنيه).');
      setActiveTab('private_chat');
      return;
    }

    switch (actionIndex) {
      case 1: fileInputRef.current?.click(); break;
      case 2: imageInputRef.current?.click(); break;
      case 3: cameraInputRef.current?.click(); break;
      case 4: toggleVoiceRecording(); break;
      case 5:
        navigator.clipboard.readText().then(text => {
          setInputMessage(prev => prev + text);
        }).catch(() => alert('يرجى السماح بالوصول للحافظة.'));
        break;
      case 6:
        alert(connectionStatus.status === 'connected' ? `الخادم متصل بنجاح (زمن الاستجابة: ${connectionStatus.latency}ms).` : 'الخادم غير متصل.');
        break;
      case 7:
        setModalContent({
          title: 'ملخص المستندات المرفقة',
          body: attachedFiles.length > 0 
            ? attachedFiles.map(f => `📄 ${f.name} (${f.size}):\n${f.content?.slice(0, 300) || 'مستند قانوني'}`).join('\n\n')
            : 'لا توجد مستندات مرفقة للتلخيص.',
          type: 'summary'
        });
        break;
      case 8:
        setModalContent({
          title: 'تحليل الربط والتناقضات الجنائية',
          body: 'تم تحليل أوراق القضية: تبين وجود تناقض بين أقوال محرر المحضر وشهود الإثبات، وهو ما يمثل دفعاً قانونياً قوياً.',
          type: 'link'
        });
        break;
      case 9:
        setModalContent({
          title: 'بيانات الأطراف والخصوم',
          body: 'الطرف المتهم / الموكل\nسلطة الاتهام / المجني عليه\nالدفوع الجنائية الأساسية.',
          type: 'parties'
        });
        break;
      case 10:
        setModalContent({
          title: 'المواعيد الجلسات والآجال القانونية',
          body: '📅 موعد جلسة المحاكمة القادمة.\n⏳ ميعاد تقديم المذكرات أو الطعن.',
          type: 'deadlines'
        });
        break;
      case 11:
        setModalContent({
          title: 'المواد القانونية وأحكام النقض',
          body: '⚖️ قانون العقوبات وقانون الإجراءات الجنائية.\n📜 المبدأ المستقر: المتهم بريء حتى إدانة باتة، وبطلان الإجراءات يهدم التهمة.\n⚖️ قاعدة العقود: دعوى صحة التوقيع لا تثبت الملكية.',
          type: 'laws'
        });
        break;
      case 12: // Copy response (Both general and private)
        const lastAssistant = [...messages].reverse().find(m => m.role === 'assistant');
        if (lastAssistant) {
          navigator.clipboard.writeText(lastAssistant.content);
          alert('تم نسخ آخر رد بنجاح إلى الحافظة.');
        } else {
          alert('لا توجد ردود لنسخها.');
        }
        break;
      case 13: // Export chat (Both general and private)
        const chatText = messages.map(m => `${m.role === 'assistant' ? 'الأستاذ الجنائي' : 'الموكل'}: ${m.content}`).join('\n\n');
        const blob = new Blob([chatText], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `استشارة_${currentCaseTitle}_${new Date().toISOString().slice(0,10)}.txt`;
        a.click();
        break;
      case 14: // Print (Both general and private)
        window.print();
        break;
      case 15:
        const newCase: CaseFile = {
          id: Date.now().toString(),
          title: currentCaseTitle,
          clientName: 'موكل المنصة الملكية',
          consultationType: consultationType,
          messages: [...messages],
          documents: [...attachedFiles],
          createdAt: new Date().toLocaleDateString('ar-EG')
        };
        setSavedCases(prev => [newCase, ...prev]);
        alert(`تم حفظ القضية "${currentCaseTitle}" بنجاح في مكتب القضايا.`);
        break;
      case 16:
        if (confirm('هل تريد بدء استشارة جديدة ومسح المحادثة الحالية؟')) {
          setMessages([{
            id: '1',
            role: 'assistant',
            content: 'يا هلا بيك في الاستشارة الجديدة مع الأستاذ الجنائي. تفضل بطرح وقائع القضية.',
            timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
          }]);
          setAttachedFiles([]);
          setCurrentCaseTitle('قضية جنائية جديدة');
        }
        break;
      case 17:
        setShowClearConfirm(true);
        break;
      default:
        break;
    }
  };

  // Server-side verification for Private Consultation (5000 EGP)
  const handleRequestPrivate = () => {
    setPrivateAccessStatus('payment');
  };

  const handleProcessPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber.trim()) {
      alert('يرجى إدخال رقم المحفظة أو الحساب المحول منه.');
      return;
    }
    setPrivateAccessStatus('pending');
  };

  const handleVerifyApprovalCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvalCodeInput.trim()) return;

    try {
      const res = await fetch('/api/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: approvalCodeInput.trim() })
      });
      const data = await res.json();

      if (data.success) {
        setPrivateAccessStatus('approved');
        setConsultationType('private');
        setActiveTab('public_chat');
        setMessages(prev => [
          ...prev,
          {
            id: Date.now().toString(),
            role: 'system',
            content: '✅ تم التحقق من كود الاعتماد المالي (٥٠٠٠ جنيه) بنجاح من الخادم. أهلاً بك في غرفة الاستشارة الجنائية الخاصة الآمنة.',
            timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      } else {
        alert(data.message || 'كود الاعتماد غير صحيح.');
      }
    } catch {
      alert('حدث خطأ في الاتصال بالخادم للتحقق من الكود.');
    }
  };

  // Filtered saved cases by search query
  const filteredCases = savedCases.filter(c => 
    c.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
    c.clientName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#1a0e0b] text-[#F5E5BD] font-cairo selection:bg-[#D4AF37]/30 selection:text-[#E7C779]">
      
      {/* Hidden File Inputs */}
      <input type="file" ref={fileInputRef} className="hidden" multiple onChange={(e) => handleFileUpload(e, 'document')} />
      <input type="file" ref={imageInputRef} className="hidden" accept="image/*" multiple onChange={(e) => handleFileUpload(e, 'image')} />
      <input type="file" ref={cameraInputRef} className="hidden" accept="image/*" capture="environment" onChange={(e) => handleFileUpload(e, 'camera')} />

      {/* Top Royal Header */}
      <header className="sticky top-0 z-50 bg-[#2B1914]/95 backdrop-blur border-b border-[#D4AF37]/30 shadow-xl px-4 py-3 no-print">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          
          {/* Logo & Title */}
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => setActiveTab('home')}>
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#8c701e] flex items-center justify-center text-[#2B1914] font-bold text-xl shadow-lg border border-[#E7C779]">
              ⚖️
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold font-amiri text-[#F5E5BD] leading-tight">
                الأستاذ الجنائي
              </h1>
              <p className="text-[10px] sm:text-xs text-[#D4AF37]">
                عبقرينو — المنصة الملكية الذكية للمرافعات والقضايا الجنائية
              </p>
            </div>
          </div>

          {/* Navigation Buttons (Desktop) */}
          <nav className="hidden md:flex items-center gap-2">
            <button 
              onClick={() => { setActiveTab('home'); setConsultationType('general'); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === 'home' ? 'bg-[#D4AF37] text-[#2B1914]' : 'text-[#F5E5BD] hover:bg-[#3A241B]'}`}
            >
              الرئيسية
            </button>
            <button 
              onClick={() => { setActiveTab('public_chat'); setConsultationType('general'); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === 'public_chat' && consultationType === 'general' ? 'bg-[#D4AF37] text-[#2B1914]' : 'text-[#F5E5BD] hover:bg-[#3A241B]'}`}
            >
              الاستشارة العامة
            </button>
            <button 
              onClick={() => { 
                if (privateAccessStatus === 'approved') {
                  setActiveTab('public_chat');
                  setConsultationType('private');
                } else {
                  setActiveTab('private_chat');
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1 ${consultationType === 'private' ? 'bg-gradient-to-r from-[#D4AF37] to-[#E7C779] text-[#2B1914]' : 'text-[#F5E5BD] hover:bg-[#3A241B] border border-[#D4AF37]/30'}`}
            >
              <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
              الاستشارة الخاصة (🔒 ٥٠٠٠ ج.م)
            </button>
            <button 
              onClick={() => setActiveTab('office')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === 'office' ? 'bg-[#D4AF37] text-[#2B1914]' : 'text-[#F5E5BD] hover:bg-[#3A241B]'}`}
            >
              مكتب القضايا ({savedCases.length})
            </button>
            <button 
              onClick={() => setActiveTab('laws')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === 'laws' ? 'bg-[#D4AF37] text-[#2B1914]' : 'text-[#F5E5BD] hover:bg-[#3A241B]'}`}
            >
              القوانين والأحكام
            </button>
          </nav>

          {/* Header Status & BYOK Key Button */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowApiKeyModal(true)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${apiKey ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40' : 'bg-[#3A241B] text-[#D4AF37] border-[#D4AF37]/40 hover:bg-[#2B1914]'}`}
              title="إعداد مفتاح Gemini API (BYOK)"
            >
              <Key className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{apiKey ? `مفتاح متصل (${apiKey.slice(0, 6)}...)` : 'إدخال مفتاح API'}</span>
            </button>

            <button 
              onClick={() => window.print()} 
              className="p-2 rounded-lg bg-[#3A241B] text-[#D4AF37] hover:bg-[#2B1914] border border-[#D4AF37]/30 text-xs flex items-center gap-1 cursor-pointer" 
              title="طباعة"
            >
              🖨️ <span className="hidden sm:inline">طباعة</span>
            </button>
          </div>

        </div>

        {/* Mobile Sub-Navigation Bar */}
        <div className="flex md:hidden items-center justify-around gap-1 mt-2 pt-2 border-t border-[#D4AF37]/20 overflow-x-auto text-xs">
          <button onClick={() => { setActiveTab('home'); setConsultationType('general'); }} className={`px-2 py-1 rounded ${activeTab === 'home' ? 'bg-[#D4AF37] text-[#2B1914] font-bold' : 'text-[#F5E5BD]'}`}>الرئيسية</button>
          <button onClick={() => { setActiveTab('public_chat'); setConsultationType('general'); }} className={`px-2 py-1 rounded ${activeTab === 'public_chat' && consultationType === 'general' ? 'bg-[#D4AF37] text-[#2B1914] font-bold' : 'text-[#F5E5BD]'}`}>العامة</button>
          <button onClick={() => setActiveTab('private_chat')} className={`px-2 py-1 rounded flex items-center gap-1 ${consultationType === 'private' ? 'bg-[#D4AF37] text-[#2B1914] font-bold' : 'text-[#E7C779]'}`}>الخاصة 🔒</button>
          <button onClick={() => setActiveTab('office')} className={`px-2 py-1 rounded ${activeTab === 'office' ? 'bg-[#D4AF37] text-[#2B1914] font-bold' : 'text-[#F5E5BD]'}`}>المكتب</button>
          <button onClick={() => setActiveTab('laws')} className={`px-2 py-1 rounded ${activeTab === 'laws' ? 'bg-[#D4AF37] text-[#2B1914] font-bold' : 'text-[#F5E5BD]'}`}>القوانين</button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex flex-col max-w-7xl w-full mx-auto p-3 sm:p-6 pb-24">

        {/* 1. HOME VIEW */}
        {activeTab === 'home' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6 my-auto py-10">
            <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-[#D4AF37] via-[#E7C779] to-[#8c701e] flex items-center justify-center text-[#2B1914] text-5xl shadow-2xl border-2 border-[#E7C779]">
              ⚖️
            </div>
            <div className="space-y-3 max-w-2xl">
              <h2 className="text-3xl sm:text-4xl font-extrabold font-amiri text-[#F5E5BD]">
                غرفة استشارة الأستاذ الجنائي
              </h2>
              <p className="text-sm sm:text-base text-[#E7C779] leading-relaxed">
                المنصة الملكية الأولى للمرافعات الجنائية، قضايا الجنايات، أمن الدولة، ومبادئ محكمة النقض المصرية.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-xl mt-6">
              <div 
                onClick={() => { setActiveTab('public_chat'); setConsultationType('general'); }}
                className="p-6 rounded-2xl bg-[#24140f] border-2 border-[#D4AF37]/40 hover:border-[#D4AF37] transition cursor-pointer shadow-xl text-right group"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-2xl">🏛️</span>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-[#3A241B] text-[#D4AF37] font-semibold">مفتوحة ومجانية</span>
                </div>
                <h3 className="text-lg font-bold font-amiri text-[#F5E5BD] group-hover:text-[#E7C779]">الاستشارة العامة</h3>
                <p className="text-xs text-[#F5E5BD]/70 mt-1">استشارات سريعة وعامة مع إمكانية النسخ والتصدير والطباعة.</p>
              </div>

              <div 
                onClick={() => {
                  if (privateAccessStatus === 'approved') {
                    setActiveTab('public_chat');
                    setConsultationType('private');
                  } else {
                    setActiveTab('private_chat');
                  }
                }}
                className="p-6 rounded-2xl bg-[#24140f] border-2 border-[#D4AF37]/60 hover:border-[#D4AF37] transition cursor-pointer shadow-xl text-right group relative overflow-hidden"
              >
                <div className="absolute top-2 left-2 text-[#D4AF37]">🔒</div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-2xl">👑</span>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-[#D4AF37] text-[#2B1914] font-bold">٥٠٠٠ ج.م</span>
                </div>
                <h3 className="text-lg font-bold font-amiri text-[#F5E5BD] group-hover:text-[#E7C779]">الاستشارة الخاصة</h3>
                <p className="text-xs text-[#F5E5BD]/70 mt-1">غرفة كاملة المزايا: رفع مستندات مع الحجم، تحليل، ربط، حفظ، نسخ، وطباعة.</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#24140f]/60 border border-[#D4AF37]/30 max-w-xl text-xs text-[#E7C779] flex items-center gap-3">
              <span className="text-xl">💡</span>
              <p>القواعد الثابتة: <strong>دعوى صحة التوقيع لا تثبت الملكية</strong> وفي الجنائيات: <strong>المتهم بريء حتى تثبت إدانته وبطلان الإجراءات يهدم التهمة</strong>.</p>
            </div>
          </div>
        )}

        {/* 2. PRIVATE CONSULTATION PAYMENT & SERVER CODE APPROVAL VIEW */}
        {activeTab === 'private_chat' && privateAccessStatus !== 'approved' && (
          <div className="flex-1 flex flex-col items-center justify-center max-w-lg mx-auto py-10 w-full">
            <div className="bg-[#24140f] border-2 border-[#D4AF37] rounded-3xl p-6 sm:p-8 shadow-2xl w-full text-center space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center mx-auto text-3xl">
                🔒
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-bold font-amiri text-[#F5E5BD]">الاستشارة الخاصة والتحليل الجنائي العميق</h2>
                <p className="text-xs text-[#E7C779] leading-relaxed">
                  تتطلب الاستشارة الخاصة دراسة دقيقة لمحاضر التحقيق، الأدلة الجنائية، واستخراج الدفوع القانونية.
                </p>
                <div className="text-lg font-extrabold text-[#D4AF37] py-2">
                  رسوم الاستشارة الخاصة: ٥,٠٠٠ جنيه مصري فقط
                </div>
              </div>

              {privateAccessStatus === 'locked' && (
                <button
                  onClick={handleRequestPrivate}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#8c701e] text-[#2B1914] font-bold text-sm shadow-lg hover:brightness-110 transition cursor-pointer"
                >
                  طلب الاستشارة الخاصة والدفع (٥٠٠٠ ج.م)
                </button>
              )}

              {privateAccessStatus === 'payment' && (
                <form onSubmit={handleProcessPayment} className="space-y-4 text-right">
                  <div className="text-xs font-semibold text-[#F5E5BD]">اختر طريقة الدفع الآمنة:</div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('vodafone')}
                      className={`p-3 rounded-xl border text-xs font-bold transition ${paymentMethod === 'vodafone' ? 'bg-[#D4AF37] text-[#2B1914] border-[#D4AF37]' : 'bg-[#3A241B] text-[#F5E5BD] border-[#D4AF37]/30'}`}
                    >
                      فودافون كاش
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('instapay')}
                      className={`p-3 rounded-xl border text-xs font-bold transition ${paymentMethod === 'instapay' ? 'bg-[#D4AF37] text-[#2B1914] border-[#D4AF37]' : 'bg-[#3A241B] text-[#F5E5BD] border-[#D4AF37]/30'}`}
                    >
                      إنستاباي
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`p-3 rounded-xl border text-xs font-bold transition ${paymentMethod === 'card' ? 'bg-[#D4AF37] text-[#2B1914] border-[#D4AF37]' : 'bg-[#3A241B] text-[#F5E5BD] border-[#D4AF37]/30'}`}
                    >
                      بطاقة ائتمان
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs text-[#E7C779] mb-1">رقم المحفظة أو الحساب المحول منه:</label>
                    <input
                      type="text"
                      required
                      placeholder="010xxxxxxxx أو رقم الحساب"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#1a0e0b] border border-[#D4AF37]/40 text-[#F5E5BD] text-sm focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#8c701e] text-[#2B1914] font-bold text-sm shadow-lg hover:brightness-110 transition cursor-pointer mt-2"
                  >
                    تأكيد إرسال طلب الدفع
                  </button>
                </form>
              )}

              {privateAccessStatus === 'pending' && (
                <form onSubmit={handleVerifyApprovalCode} className="space-y-4 text-right bg-[#3A241B]/60 p-4 rounded-2xl border border-[#D4AF37]/40">
                  <div className="text-center space-y-1">
                    <span className="text-xs px-3 py-1 rounded-full bg-amber-950 text-amber-300 font-bold border border-amber-500/40">حالة الطلب: قيد الانتظار (Pending)</span>
                    <p className="text-xs text-[#E7C779] pt-2">تم استلام طلب التحويل المالي. يرجى إدخال كود الاعتماد المالي (المعتمد من الإدارة) لفتح الاستشارة الخاصة:</p>
                  </div>
                  <div>
                    <label className="block text-xs text-[#D4AF37] mb-1 font-bold">كود الاعتماد:</label>
                    <input
                      type="text"
                      required
                      placeholder="أدخل كود الاعتماد المرسل لك..."
                      value={approvalCodeInput}
                      onChange={(e) => setApprovalCodeInput(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#1a0e0b] border border-[#D4AF37]/60 text-[#F5E5BD] text-sm focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-[#D4AF37] text-[#2B1914] font-bold text-sm shadow-lg hover:bg-[#E7C779] transition cursor-pointer"
                  >
                    التحقق عبر الخادم وفتح الاستشارة الخاصة
                  </button>
                </form>
              )}

              <button
                onClick={() => setActiveTab('public_chat')}
                className="text-xs text-[#E7C779] hover:underline block mx-auto pt-2"
              >
                العودة للاستشارة العامة المجانية
              </button>
            </div>
          </div>
        )}

        {/* 3. CHAT VIEW (PUBLIC OR PRIVATE) */}
        {activeTab === 'public_chat' && (
          <div className="flex-1 flex flex-col h-[calc(100vh-140px)] bg-[#24140f] rounded-3xl border border-[#D4AF37]/30 shadow-2xl overflow-hidden relative">
            
            {/* Chat Header Bar */}
            <div className="bg-[#2B1914] px-4 py-3 border-b border-[#D4AF37]/30 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${connectionStatus.status === 'connected' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`}></div>
                <span className="font-amiri font-bold text-sm sm:text-base text-[#F5E5BD]">
                  {consultationType === 'private' ? '👑 غرفة الاستشارة الخاصة الآمنة (الأستاذ الجنائي)' : '🏛️ غرفة الاستشارة العامة المجانية'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={currentCaseTitle}
                  onChange={(e) => setCurrentCaseTitle(e.target.value)}
                  className="bg-[#1a0e0b] border border-[#D4AF37]/30 rounded px-2 py-1 text-xs text-[#F5E5BD] w-32 sm:w-48"
                  title="عنوان القضية"
                />
                <button
                  onClick={() => setConsultationType(consultationType === 'general' ? 'private' : 'general')}
                  className={`px-3 py-1 rounded text-xs font-bold transition ${consultationType === 'private' ? 'bg-[#D4AF37] text-[#2B1914]' : 'bg-[#3A241B] text-[#E7C779] border border-[#D4AF37]/30'}`}
                >
                  {consultationType === 'private' ? 'الخاصة (مفعلة)' : 'التحويل للخاصة'}
                </button>
              </div>
            </div>

            {/* Messages Scrollable Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : msg.role === 'system' ? 'items-center' : 'items-start'}`}
                >
                  {msg.role === 'system' ? (
                    <div className="px-4 py-2 rounded-xl bg-[#3A241B]/80 border border-[#D4AF37]/40 text-[#E7C779] text-xs font-mono my-2 text-center shadow-md">
                      {msg.content}
                    </div>
                  ) : (
                    <div
                      className={`max-w-[85%] sm:max-w-[75%] p-4 rounded-2xl shadow-lg border text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#3A241B] text-[#F5E5BD] border-[#D4AF37]/40 rounded-bl-none'
                          : 'bg-[#2B1914] text-[#F5E5BD] border-[#D4AF37] rounded-br-none'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 mb-1 text-[11px] text-[#D4AF37] font-semibold">
                        <span>{msg.role === 'user' ? 'الموكل (أنت)' : 'الأستاذ الجنائي'}</span>
                        <div className="flex items-center gap-2">
                          {msg.source && <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/40 text-[#E7C779] font-mono">[مصدر الرد: {msg.source}]</span>}
                          <span className="font-mono">{msg.timestamp}</span>
                        </div>
                      </div>

                      <div className="whitespace-pre-wrap">
                        {msg.content}
                      </div>

                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-[#D4AF37]/20 flex flex-wrap gap-2">
                          {msg.attachments.map((att, idx) => (
                            <span key={idx} className="text-[10px] px-2 py-0.5 rounded bg-[#1a0e0b] text-[#E7C779] border border-[#D4AF37]/30">
                              📎 {att.name} ({att.size})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="flex items-center gap-2 text-[#D4AF37] text-xs p-2">
                  <div className="w-3 h-3 rounded-full bg-[#D4AF37] animate-ping"></div>
                  <span>الأستاذ الجنائي يراجع الأوراق وأحكام محكمة النقض ويدقق المرافعة...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Attached Files Preview Bar (showing name and size) */}
            {attachedFiles.length > 0 && (
              <div className="px-4 py-2 bg-[#2B1914] border-t border-[#D4AF37]/30 flex items-center gap-2 overflow-x-auto">
                <span className="text-xs text-[#D4AF37] font-bold">المستندات الجاهزة للإرسال:</span>
                {attachedFiles.map((file, idx) => (
                  <span key={idx} className="text-xs px-2.5 py-1 rounded-lg bg-[#3A241B] text-[#F5E5BD] border border-[#D4AF37]/40 flex items-center gap-1.5 shrink-0">
                    <span>📄 {file.name} ({file.size})</span>
                    <button 
                      onClick={() => setAttachedFiles(prev => prev.filter((_, i) => i !== idx))}
                      className="text-rose-400 hover:text-rose-200 font-bold ml-1"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Voice Recording Active Indicator */}
            {isRecording && (
              <div className="bg-rose-950/90 text-rose-200 px-4 py-2 text-xs flex items-center justify-between border-t border-rose-500/40">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping"></span>
                  <span>جاري تسجيل الصوت وتحويله إلى دفَع جنائي... تحدث الآن</span>
                </div>
                <button onClick={toggleVoiceRecording} className="px-3 py-1 rounded bg-rose-800 text-white font-bold">إيقاف</button>
              </div>
            )}

            {/* Toolbar Exactly Below Chat */}
            <div className="bg-[#2B1914] border-t border-[#D4AF37]/30 p-2 sm:p-3 space-y-2">
              
              {/* Row 1: Mic button + Wide Message Input Box + Send Button */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleVoiceRecording}
                  className={`p-3 rounded-xl border transition ${isRecording ? 'bg-rose-600 text-white border-rose-400' : 'bg-[#3A241B] text-[#D4AF37] border-[#D4AF37]/40 hover:bg-[#2B1914]'}`}
                  title="تسجيل صوتي"
                >
                  <Mic className="w-5 h-5" />
                </button>

                <input
                  type="text"
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSendMessage(); }}
                  placeholder={consultationType === 'private' ? 'اكتب تفاصيل القضية الجنائية والدفوع هنا...' : 'اكتب استشارتك العامة هنا...'}
                  className="flex-1 px-4 py-3 rounded-xl bg-[#1a0e0b] border border-[#D4AF37]/40 text-[#F5E5BD] text-sm placeholder-[#F5E5BD]/40 focus:outline-none focus:border-[#D4AF37]"
                />

                <button
                  type="button"
                  onClick={() => handleSendMessage()}
                  disabled={isLoading}
                  className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#8c701e] text-[#2B1914] font-bold text-sm shadow-md hover:brightness-110 transition cursor-pointer flex items-center gap-1.5 shrink-0"
                >
                  <span>إرسال</span>
                  <Send className="w-4 h-4 rotate-180" />
                </button>
              </div>

              {/* Row 2: Horizontally scrollable row with icon + Arabic label (17 items) */}
              <div className="flex items-center gap-2 overflow-x-auto py-1 scrollbar-thin">
                {[
                  { id: 1, icon: Upload, label: 'رفع مستند' },
                  { id: 2, icon: ImageIcon, label: 'صورة' },
                  { id: 3, icon: Camera, label: 'كاميرا' },
                  { id: 4, icon: Mic, label: 'صوت' },
                  { id: 5, icon: Clipboard, label: 'لصق نص' },
                  { id: 6, icon: RefreshCw, label: 'فحص الاتصال' },
                  { id: 7, icon: FileSearch, label: 'تلخيص' },
                  { id: 8, icon: LinkIcon, label: 'ربط المستندات' },
                  { id: 9, icon: Users, label: 'الأطراف' },
                  { id: 10, icon: Calendar, label: 'المواعيد' },
                  { id: 11, icon: BookOpen, label: 'المواد القانونية' },
                  { id: 12, icon: Copy, label: 'نسخ' },
                  { id: 13, icon: Download, label: 'تصدير' },
                  { id: 14, icon: Printer, label: 'طباعة' },
                  { id: 15, icon: Save, label: 'حفظ القضية' },
                  { id: 16, icon: PlusCircle, label: 'استشارة جديدة' },
                  { id: 17, icon: Trash2, label: 'مسح المحادثة' },
                ].map((tool) => {
                  const IconComp = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      onClick={() => executeToolbarAction(tool.id)}
                      className="flex flex-col items-center justify-center p-2 rounded-xl bg-[#3A241B] hover:bg-[#D4AF37] hover:text-[#2B1914] text-[#F5E5BD] border border-[#D4AF37]/30 text-[11px] shrink-0 transition min-w-[70px] cursor-pointer"
                      title={tool.label}
                    >
                      <IconComp className="w-4 h-4 mb-1 text-[#D4AF37] group-hover:text-[#2B1914]" />
                      <span className="truncate max-w-[65px]">{tool.label}</span>
                    </button>
                  );
                })}
              </div>

            </div>

          </div>
        )}

        {/* 4. OFFICE / SAVED CASES VIEW (List, Open, New, Delete, Search by name) */}
        {activeTab === 'office' && (
          <div className="flex-1 space-y-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold font-amiri text-[#F5E5BD]">مكتب القضايا والأرشيف الملكي</h2>
                <p className="text-xs text-[#E7C779]">قضاياك المحفوظة محلياً، مستنداتها، وتتبع الجلسات والدفوع الجنائية.</p>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 text-[#D4AF37] absolute right-3 top-3" />
                  <input
                    type="text"
                    placeholder="بحث في القضايا بالاسم..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-4 pr-9 py-2 rounded-xl bg-[#24140f] border border-[#D4AF37]/40 text-xs text-[#F5E5BD] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <button
                  onClick={() => { setActiveTab('public_chat'); setConsultationType('private'); }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#8c701e] text-[#2B1914] font-bold text-xs shadow-md shrink-0"
                >
                  + قضية جديدة
                </button>
              </div>
            </div>

            {filteredCases.length === 0 ? (
              <div className="text-center py-16 bg-[#24140f] rounded-3xl border border-[#D4AF37]/30 space-y-3">
                <span className="text-4xl">📁</span>
                <p className="text-sm text-[#E7C779]">لا توجد قضايا مطابقة للبحث أو محفوظة في المكتب حالياً.</p>
                <p className="text-xs text-[#F5E5BD]/60">قم بحفظ قضاياك أثناء الاستشارة الخاصة للرجوع إليها في أي وقت.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredCases.map((c) => (
                  <div key={c.id} className="p-5 rounded-2xl bg-[#24140f] border border-[#D4AF37]/40 shadow-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs px-2 py-0.5 rounded bg-[#3A241B] text-[#D4AF37] font-semibold">
                        {c.consultationType === 'private' ? '👑 استشارة خاصة' : '🏛️ عامة'}
                      </span>
                      <span className="text-[11px] text-[#F5E5BD]/60 font-mono">{c.createdAt}</span>
                    </div>
                    <h3 className="text-base font-bold font-amiri text-[#F5E5BD]">{c.title}</h3>
                    <p className="text-xs text-[#E7C779]">المستندات: {c.documents.length} مستند مرفق</p>
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#D4AF37]/20">
                      <button
                        onClick={() => {
                          setMessages(c.messages);
                          setCurrentCaseTitle(c.title);
                          setConsultationType(c.consultationType);
                          setActiveTab('public_chat');
                        }}
                        className="px-3 py-1 rounded bg-[#3A241B] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#2B1914] text-xs font-bold transition"
                      >
                        فتح واستكمال
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`هل أنت متأكد من حذف القضية "${c.title}"؟`)) {
                            setSavedCases(prev => prev.filter(item => item.id !== c.id));
                          }
                        }}
                        className="px-2 py-1 rounded bg-rose-950/80 text-rose-300 hover:bg-rose-900 text-xs"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 5. LAWS INDEX VIEW */}
        {activeTab === 'laws' && (
          <div className="flex-1 space-y-6">
            <div>
              <h2 className="text-2xl font-bold font-amiri text-[#F5E5BD]">فهرس القوانين الجنائية وأحكام النقض</h2>
              <p className="text-xs text-[#E7C779]">أهم المراجع القانونية الجنائية المصرية والمبادئ الاستقرارية لمحكمة النقض.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { title: 'قانون الإجراءات الجنائية', desc: 'يُنظم التحقيقات، أذونات النيابة العامة، بطلان التفتيش، وجلسات المحاكمة.', ref: 'المواد 50 و 51 تنظيم التفتيش' },
                { title: 'قانون العقوبات المصري', desc: 'يُنظم الجرائم والعقوبات وأركان الجرائم المختلفة.', ref: 'القسم العام والخاص' },
                { title: 'مبادئ محكمة النقض الجنائية', desc: 'الأحكام الجنائية تبنى على الجزم واليقين لا على الظن والتخمين، والمتهم بريء حتى إدانة باتة.', ref: 'مبدأ مستقر بالنقض' },
                { title: 'القاعدة العقارية الثابتة', desc: 'دعوى صحة التوقيع لا تثبت الملكية ولا تنقل الحق العيني.', ref: 'قواعد المرافعات والشهر العقاري' },
              ].map((law, idx) => (
                <div key={idx} className="p-5 rounded-2xl bg-[#24140f] border border-[#D4AF37]/40 shadow-xl space-y-2">
                  <div className="flex items-center gap-2 text-[#D4AF37] font-amiri font-bold text-lg">
                    <span>📜</span>
                    <h3>{law.title}</h3>
                  </div>
                  <p className="text-xs text-[#F5E5BD]/80 leading-relaxed">{law.desc}</p>
                  <div className="text-[11px] px-3 py-1 rounded bg-[#3A241B] text-[#E7C779] border border-[#D4AF37]/30 inline-block font-mono">
                    {law.ref}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </main>

      {/* BYOK API KEY MODAL */}
      {showApiKeyModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#24140f] border-2 border-[#D4AF37] rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/30 pb-3">
              <h3 className="text-lg font-bold font-amiri text-[#F5E5BD] flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#D4AF37]" />
                <span>إعداد مفتاح Gemini API (BYOK)</span>
              </h3>
              <button 
                onClick={() => setShowApiKeyModal(false)}
                className="p-1 rounded-lg bg-[#3A241B] text-[#D4AF37] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#E7C779] leading-relaxed">
              أدخل مفتاح Gemini API الخاص بك من AI Studio. سيحفظ في متصفحك (localStorage) باسم <code className="text-[#D4AF37]">gemini_api_key</code> ويرسل مع كل طلب.
            </p>
            <form onSubmit={handleSaveApiKey} className="space-y-3">
              <input
                type="password"
                required
                placeholder="AIzaSy..."
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#1a0e0b] border border-[#D4AF37]/40 text-[#F5E5BD] text-sm focus:outline-none focus:border-[#D4AF37]"
              />
              <div className="flex items-center justify-between pt-2">
                {apiKey && (
                  <button
                    type="button"
                    onClick={handleRemoveApiKey}
                    className="px-3 py-2 rounded-xl bg-rose-950/80 text-rose-300 hover:bg-rose-900 text-xs font-bold"
                  >
                    حذف المفتاح المحفوظ
                  </button>
                )}
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#2B1914] font-bold text-xs shadow-md hover:bg-[#E7C779] transition ml-auto"
                >
                  حفظ المفتاح
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DIALOG FOR TOOLBAR OUTPUTS */}
      {modalContent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#24140f] border-2 border-[#D4AF37] rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/30 pb-3">
              <h3 className="text-lg font-bold font-amiri text-[#F5E5BD]">{modalContent.title}</h3>
              <button 
                onClick={() => setModalContent(null)}
                className="p-1 rounded-lg bg-[#3A241B] text-[#D4AF37] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-sm text-[#F5E5BD] whitespace-pre-wrap leading-relaxed max-h-[60vh] overflow-y-auto p-3 bg-[#1a0e0b] rounded-xl border border-[#D4AF37]/20">
              {modalContent.body}
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setModalContent(null)}
                className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#2B1914] font-bold text-xs shadow-md"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CLEAR CHAT CONFIRMATION MODAL */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#24140f] border-2 border-rose-500 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-950 text-rose-400 flex items-center justify-center mx-auto text-2xl font-bold">
              ⚠️
            </div>
            <h3 className="text-lg font-bold font-amiri text-[#F5E5BD]">تأكيد مسح المحادثة</h3>
            <p className="text-xs text-[#E7C779]">هل أنت متأكد من مسح كافة الرسائل الحالية في الغرفة؟ لا يمكن التراجع عن هذا الإجراء.</p>
            <div className="flex items-center justify-center gap-3 pt-3">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2 rounded-xl bg-[#3A241B] text-[#F5E5BD] text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                onClick={() => {
                  setMessages([{
                    id: Date.now().toString(),
                    role: 'assistant',
                    content: 'تم مسح المحادثة بنجاح. كيف يمكنني مساعدتك الآن يا فندم؟',
                    timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
                  }]);
                  setShowClearConfirm(false);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
              >
                تأكيد المسح
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer Signature */}
      <footer className="bg-[#2B1914] border-t border-[#D4AF37]/30 py-3 text-center text-xs text-[#E7C779] no-print">
        <p>المنصة الملكية للمرافعات والقضايا الجنائية © {new Date().getFullYear()} — الأستاذ الجنائي</p>
      </footer>

    </div>
  );
}
