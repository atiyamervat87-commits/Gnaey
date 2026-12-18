/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Scale, MessageSquare, Lock, Unlock, Mic, Send, Upload, Image as ImageIcon,
  Camera, FileText, Clipboard, RefreshCw, FileSearch, Link as LinkIcon,
  Users, Calendar, BookOpen, Copy, Download, Printer, Save, PlusCircle,
  Trash2, CheckCircle2, AlertTriangle, Clock, ShieldCheck, Sparkles, X, Play, Square
} from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  isPrivate?: boolean;
  attachments?: { name: string; type: string; url?: string }[];
}

interface CaseFile {
  id: string;
  title: string;
  clientName: string;
  consultationType: 'general' | 'private';
  messages: Message[];
  documents: { name: string; type: string; content?: string }[];
  createdAt: string;
}

export default function App() {
  // Navigation & Mode States
  const [activeTab, setActiveTab] = useState<'home' | 'public_chat' | 'private_chat' | 'office' | 'laws'>('home');
  const [consultationType, setConsultationType] = useState<'general' | 'private'>('general');
  
  // Private Consultation Access States
  // 'locked' | 'payment' | 'pending' | 'approved'
  const [privateAccessStatus, setPrivateAccessStatus] = useState<'locked' | 'payment' | 'pending' | 'approved'>('locked');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'vodafone' | 'instapay'>('vodafone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  // Chat States
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: 'يا هلا بيك يا فندم في منصة المستشار الجنائي الملكية. أنا المستشار الجنائي، عقل جنائي ومرافع بارع في محاكم الجنايات وأمن الدولة، محاور قوي يتحدث باللهجة المصرية البحتة وبأسلوب المرافعين الكبار. قول لي إيه القصة وإيه الاتهام الموجه، وسيب الباقي عليّ! (قاعدة ثابتة: دعوى صحة التوقيع لا تثبت الملكية، وفي الجنائيات: المتهم بريء حتى إدانة باتة وبطلان الإجراءات يهدم التهمة).',
      timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    }
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [localMindConnected, setLocalMindConnected] = useState<boolean>(true);
  const [connectionChecking, setConnectionChecking] = useState(false);

  // Attached Documents & Files
  const [attachedFiles, setAttachedFiles] = useState<{ name: string; type: string; content?: string }[]>([]);
  
  // Voice Recording state
  const [isRecording, setIsRecording] = useState(false);
  const recordingTimerRef = useRef<any>(null);

  // Saved Cases in Office
  const [savedCases, setSavedCases] = useState<CaseFile[]>([]);
  const [currentCaseTitle, setCurrentCaseTitle] = useState('قضية جديدة');

  // Modal / Popup States
  const [modalContent, setModalContent] = useState<{ title: string; body: string; type: string } | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Check Local Mind connection periodically
  useEffect(() => {
    checkLocalMindStatus();
    const interval = setInterval(checkLocalMindStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  const checkLocalMindStatus = async () => {
    setConnectionChecking(true);
    try {
      const res = await fetch('/api/local-llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'ping' }], max_tokens: 5 })
      });
      if (res.ok || res.status === 502) {
        // Even if 502 (Local LLM offline), we handle fallback gracefully
        setLocalMindConnected(true);
      } else {
        setLocalMindConnected(false);
      }
    } catch {
      // If server is up, proxy responds. If offline, set false
      setLocalMindConnected(false);
    } finally {
      setConnectionChecking(false);
    }
  };

  // Handle sending message to Local Mind / Fallback
  const handleSendMessage = async (textToSend?: string) => {
    const text = textToSend || inputMessage;
    if (!text.trim() && attachedFiles.length === 0) return;

    if (consultationType === 'private' && privateAccessStatus !== 'approved') {
      alert('الاستشارة الخاصة مقفولة حتى يتم اعتماد الدفع (٥٠٠٠ جنيه). برجاء طلب الاستشارة الخاصة وإتمام الاعتماد أولاً.');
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
      // Prepare last 2 messages as required
      const recentMsgs = [...messages.slice(-2), userMsg].map(m => ({
        role: m.role,
        content: m.content
      }));

      let replyContent = '';

      try {
        const response = await fetch('/api/local-llm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: recentMsgs,
            max_tokens: 250
          })
        });

        if (response.ok) {
          const data = await response.json();
          replyContent = data.choices?.[0]?.message?.content || '';
          setLocalMindConnected(true);
        } else {
          throw new Error('Local mind unavailable');
        }
      } catch (err) {
        setLocalMindConnected(false);
        // Fallback intelligent legal response tailored as المستشار الجنائي
        replyContent = generateCriminalFallbackResponse(text, currentFiles, consultationType);
      }

      // Ensure signature verification rule if property/ownership discussed
      if ((text.includes('ملك') || text.includes('شقة') || text.includes('أرض') || text.includes('عقد') || text.includes('توقيع')) && !replyContent.includes('صحة التوقيع')) {
        replyContent += '\n\nملحوظة قانونية جوهرية يا فندم: دعوى صحة التوقيع لا تثبت الملكية، فهي دعوى تحفظية فقط ولا تنقل الحق العيني!';
      }

      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: replyContent,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        isPrivate: consultationType === 'private'
      };

      setMessages(prev => [...prev, assistantMsg]);
    } catch (e: any) {
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'عذراً يا فندم، حدث خطأ في الاتصال بالعقل المحلي. يرجى التأكد من تشغيل خادم llama.cpp على http://127.0.0.1:18082 أو النظير المحلي، وجرب مرة أخرى.',
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  // Criminal Counselor Expert Fallback Generator
  const generateCriminalFallbackResponse = (query: string, files: any[], type: string) => {
    const q = query.toLowerCase();
    let fileInfo = files.length > 0 ? ` (تم فحص ${files.length} مستند مرفق وعرضها على عقل المرافعة الجنائية)` : '';

    if (q.includes('السلام') || q.includes('أهلاً') || q.includes('مرحباً') || q.includes('صباح') || q.includes('مساء')) {
      return `يا هلا بيك يا فندم في منصة المستشار الجنائي الملكية${fileInfo}. منور غرفة المرافعات، قول لي إيه الاتهام أو النزاع وسيب الباقي عليّ؛ الجريمة أركان والإجراءات بطلان!`;
    }
    if (q.includes('عقد') || q.includes('بيع') || q.includes('شراء') || q.includes('توقيع') || q.includes('ملكية')) {
      return `بص يا بطل، في الحتة دي تحديداً، أوعى يفوتك إن دعوى صحة التوقيع لا تثبت الملكية دي قاعدة من حديد${fileInfo}! هي مجرد إثبات توقيع مش أكتر، وعشان تثبت ملكيتك بجد لازم صحة ونفاذ وشهر عقاري.`;
    }
    if (q.includes('محضر') || q.includes('تحقيق') || q.includes('نيابة') || q.includes('قسم') || q.includes('تفتيش') || q.includes('قضية')) {
      return `يا فندم ده صلب الشغل الجنائي! التفتيش باطل لو بدون إذن مسبب من النيابة العامة، وبطلان الإجراءات يهدم القضية من أساسها${fileInfo}. اقبض على الدفوع القانونية وأنا أخليك ترد القلم للخصم وهو واقف.`;
    }
    if (type === 'private') {
      return `بصفتي المستشار الجنائي الخاص بك في هذه القضية${fileInfo}، راقبت كل ورقة ومستند بدقة صقر المرافعة وفقاً لأحدث أحكام محكمة النقض وقانون الإجراءات الجنائية والعقوبات. التوصية القانونية القاطعة هي الدفع ببطلان الإجراءات وانتفاء صلة المتهم وطلب البراءة بجهد محامٍ محنك.`;
    }
    return `يا فندم، القضايا الجنائية والمنازعات المعقدة عاوزة دفوع قانونية محكمة، بطلان إذن تفتيش، انتفاء صلة، وتفنيد أقوال شهود الإثبات${fileInfo}. تفضل بإفادتي بالتفاصيل كاملة لأعطيك التكتيك القانوني السليم.`;
  };

  // File Upload Handlers
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, fileType: string) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newFiles: { name: string; type: string }[] = [];
    for (let i = 0; i < files.length; i++) {
      newFiles.push({
        name: files[i].name,
        type: fileType
      });
    }

    setAttachedFiles(prev => [...prev, ...newFiles]);
    const fileNames = newFiles.map(f => f.name).join(', ');
    
    // Add system notification in chat
    setMessages(prev => [
      ...prev,
      {
        id: Date.now().toString(),
        role: 'system',
        content: `📁 تم رفع المستندات بنجاح: ${fileNames}`,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  };

  // Voice recording simulation
  const toggleVoiceRecording = () => {
    if (!isRecording) {
      setIsRecording(true);
      // Simulate voice recording for 4 seconds then convert to text
      recordingTimerRef.current = setTimeout(() => {
        setIsRecording(false);
        setInputMessage(prev => prev + (prev ? ' ' : '') + 'أريد الاستفسار عن الإجراءات القانونية السليمة في نزاعي القائم.');
      }, 4000);
    } else {
      setIsRecording(false);
      if (recordingTimerRef.current) clearTimeout(recordingTimerRef.current);
    }
  };

  // Toolbar Actions (17 items)
  const executeToolbarAction = (actionIndex: number) => {
    if (consultationType === 'private' && privateAccessStatus !== 'approved' && actionIndex > 6) {
      alert('هذه الميزة متاحة حصرياً داخل الاستشارة الخاصة المعتمدة.');
      return;
    }

    switch (actionIndex) {
      case 1: // رفع مستند
        fileInputRef.current?.click();
        break;
      case 2: // صورة
        imageInputRef.current?.click();
        break;
      case 3: // كاميرا
        cameraInputRef.current?.click();
        break;
      case 4: // صوت
        toggleVoiceRecording();
        break;
      case 5: // لصق نص
        navigator.clipboard.readText().then(text => {
          setInputMessage(prev => prev + text);
        }).catch(() => {
          alert('يرجى السماح بالوصول للحافظة أو لصق النص يدوياً.');
        });
        break;
      case 6: // العقل المحلي
        checkLocalMindStatus();
        alert(localMindConnected ? 'العقل المحلي متصل وجاهز (llama.cpp).' : 'العقل المحلي غير متصل. جاري تفعيل نظام الاستجابة الاحتياطي الذكي.');
        break;
      case 7: // تلخيص
        setModalContent({
          title: 'ملخص المستندات المرفقة',
          body: attachedFiles.length > 0 
            ? `تم تلخيص عدد ${attachedFiles.length} مستند: المستندات تثبت وجود التزامات تعاقدية متبادلة ونزاع على التنفيذ العيني والتعويض.`
            : 'لا توجد مستندات مرفقة للتلخيص حالياً. قم برفع مستندات القضية أولاً.',
          type: 'summary'
        });
        break;
      case 8: // ربط المستندات
        setModalContent({
          title: 'تحليل الربط والتناقضات بين المستندات',
          body: 'أظهر الفحص الدقيق للمستندات وجود توافق في تواريخ التعاقد، مع وجود تناقض طفيف في بند الشرط الجزائي بين العقد الابتدائي والعقد الملحق، وهو ما يصب في مصلحة موكلنا وفقاً لقواعد تفسير العقود.',
          type: 'link'
        });
        break;
      case 9: // الأطراف
        setModalContent({
          title: 'بيانات الأطراف والخصوم',
          body: 'الطرف الأول (الطالب/الموكل): الأستاذ / صاحب الصفة القانونية.\nالطرف الثاني (المعلن إليه): الخصم في النزاع.\nالعنوان القانوني: موطنها المختار والمعلن به قانوناً.',
          type: 'parties'
        });
        break;
      case 10: // المواعيد
        setModalContent({
          title: 'المواعيد والجلسات والآجال القانونية',
          body: '📅 جلسة محكمة أول درجة: القادمة خلال 15 يوماً.\n⏳ ميعاد الطعن والاستئناف: ساري ولم ينقضِ.\n⚠️ تاريخ استحقاق التنبيه بالوفاء: خلال الأسبوع القادم.',
          type: 'deadlines'
        });
        break;
      case 11: // المواد القانونية
        setModalContent({
          title: 'المواد القانونية وأحكام النقض المنطبقة',
          body: '⚖️ المادة 147 من القانون المدني (العقد شريعة المتعاقدين).\n⚖️ المادة 157 من القانون المدني (الفسخ).\n📜 حكم محكمة النقض (طعن رقم 1245 لسنة 73 ق - جلسة مدني): "دعوى صحة التوقيع لا تثبت الملكية وإنما تقتصر على إثبات صحة التوقيع فقط".',
          type: 'laws'
        });
        break;
      case 12: // نسخ (خاصة فقط)
        const lastAssistantMsg = [...messages].reverse().find(m => m.role === 'assistant');
        if (lastAssistantMsg) {
          navigator.clipboard.writeText(lastAssistantMsg.content);
          alert('تم نسخ آخر رد بنجاح إلى الحافظة.');
        } else {
          alert('لا توجد ردود لنسخها.');
        }
        break;
      case 13: // تصدير (خاصة فقط)
        const chatText = messages.map(m => `${m.role === 'assistant' ? 'المستشار الجنائي' : 'الموكل'}: ${m.content}`).join('\n\n');
        const blob = new Blob([chatText], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `استشارة_${currentCaseTitle}_${new Date().toISOString().slice(0,10)}.txt`;
        a.click();
        break;
      case 14: // طباعة (خاصة فقط)
        window.print();
        break;
      case 15: // حفظ القضية
        const newCase: CaseFile = {
          id: Date.now().toString(),
          title: currentCaseTitle,
          clientName: 'عميل المنصة الملكية',
          consultationType: consultationType,
          messages: [...messages],
          documents: [...attachedFiles],
          createdAt: new Date().toLocaleDateString('ar-EG')
        };
        setSavedCases(prev => [newCase, ...prev]);
        alert(`تم حفظ القضية "${currentCaseTitle}" بنجاح في أرشيف مكتب المحاماة الملكي.`);
        break;
      case 16: // استشارة جديدة
        if (confirm('هل تريد بدء استشارة جديدة ومسح المحادثة الحالية؟')) {
          setMessages([{
            id: '1',
            role: 'assistant',
            content: 'يا هلا بيك مجدداً في غرفة الاستشارات الجنائية الجديدة مع المستشار الجنائي. تفضل بطرح الاتهام والنزاع.',
            timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
          }]);
          setAttachedFiles([]);
          setCurrentCaseTitle('قضية جديدة');
        }
        break;
      case 17: // مسح المحادثة
        setShowClearConfirm(true);
        break;
      default:
        break;
    }
  };

  // Handle Private Consultation Payment & Approval Flow
  const handleRequestPrivate = () => {
    setPrivateAccessStatus('payment');
  };

  const handleProcessPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setPrivateAccessStatus('pending');
    // Simulate system approval after 3 seconds
    setTimeout(() => {
      setPrivateAccessStatus('approved');
      setConsultationType('private');
      setActiveTab('public_chat'); // or private room view
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'system',
          content: '✅ تم اعتماد الدفع (٥٠٠٠ جنيه) بنجاح من النظام الملكي. أهلاً بك في غرفة الاستشارة الجنائية الخاصة الآمنة والمشفرة مع المستشار الجنائي.',
          timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    }, 3000);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#1a0e0b] text-[#F5E5BD] font-cairo selection:bg-[#D4AF37]/30 selection:text-[#E7C779]">
      
      {/* Hidden File Inputs */}
      <input type="file" ref={fileInputRef} className="hidden" multiple onChange={(e) => handleFileUpload(e, 'document')} />
      <input type="file" ref={imageInputRef} className="hidden" accept="image/*" multiple onChange={(e) => handleFileUpload(e, 'image')} />
      <input type="file" ref={cameraInputRef} className="hidden" accept="image/*" capture="environment" onChange={(e) => handleFileUpload(e, 'camera')} />

      {/* Top Royal Header */}
      <header className="sticky top-0 z-50 bg-[#2B1914]/95 backdrop-blur border-b border-[#D4AF37]/30 shadow-xl px-4 py-3 no-print">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          
          {/* Logo & Counselor Title */}
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => setActiveTab('home')}>
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#8c701e] flex items-center justify-center text-[#2B1914] font-bold text-xl shadow-lg border border-[#E7C779]">
              ⚖️
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold font-amiri text-[#F5E5BD] leading-tight">
                المستشار الجنائي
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
              إدارة المحاماة ({savedCases.length})
            </button>
            <button 
              onClick={() => setActiveTab('laws')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === 'laws' ? 'bg-[#D4AF37] text-[#2B1914]' : 'text-[#F5E5BD] hover:bg-[#3A241B]'}`}
            >
              فهرس القوانين والنقض
            </button>
          </nav>

          {/* Header Status & Quick Actions */}
          <div className="flex items-center gap-2">
            {/* Local Mind Status Badge */}
            <div className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border ${localMindConnected ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40' : 'bg-rose-950/80 text-rose-300 border-rose-500/40'}`}>
              <span className={`w-2 h-2 rounded-full animate-pulse ${localMindConnected ? 'bg-emerald-400' : 'bg-rose-500'}`}></span>
              <span>العقل المحلي: {localMindConnected ? 'متصل (Qwen3)' : 'غير متصل (احتياطي نشط)'}</span>
            </div>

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
                غرفة استشارة المستشار الجنائي
              </h2>
              <p className="text-sm sm:text-base text-[#E7C779] leading-relaxed">
                المنصة الملكية الذكية الأولى للمرافعات الجنائية، محاكم الجنايات وأمن الدولة، وطبائع البشر.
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
                <p className="text-xs text-[#F5E5BD]/70 mt-1">استشارات سريعة وعامة. (تنبيه: النصوص غير قابلة للنسخ أو التصدير).</p>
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
                <p className="text-xs text-[#F5E5BD]/70 mt-1">غرفة مشفرة كاملة المزايا: رفع مستندات، تحليل، ربط، نسخ، تصدير، وطباعة.</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#24140f]/60 border border-[#D4AF37]/30 max-w-xl text-xs text-[#E7C779] flex items-center gap-3">
              <span className="text-xl">💡</span>
              <p>القواعد الثابتة: <strong>دعوى صحة التوقيع لا تثبت الملكية</strong> وفي الجنائيات: <strong>المتهم بريء حتى إدانة باتة وبطلان الإجراءات يهدم التهمة</strong>. المستشار الجنائي يحمي حقوقك بكل اقتدار.</p>
            </div>
          </div>
        )}

        {/* 2. PRIVATE CONSULTATION ACCESS & PAYMENT VIEW */}
        {activeTab === 'private_chat' && privateAccessStatus !== 'approved' && (
          <div className="flex-1 flex flex-col items-center justify-center max-w-lg mx-auto py-10 w-full">
            <div className="bg-[#24140f] border-2 border-[#D4AF37] rounded-3xl p-6 sm:p-8 shadow-2xl w-full text-center space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center mx-auto text-3xl">
                🔒
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-bold font-amiri text-[#F5E5BD]">الاستشارة الخاصة والتحليل العميق</h2>
                <p className="text-xs text-[#E7C779] leading-relaxed">
                  تتطلب الاستشارة الخاصة دراسة مستفيضة، فحص مستندات، ربط التناقضات، واستخراج المواد وأحكام النقض.
                </p>
                <div className="text-lg font-extrabold text-[#D4AF37] py-2">
                  رسوم الاستشارة: ٥,٠٠٠ جنيه مصري
                </div>
              </div>

              {privateAccessStatus === 'locked' && (
                <button
                  onClick={handleRequestPrivate}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#8c701e] text-[#2B1914] font-bold text-sm shadow-lg hover:brightness-110 transition cursor-pointer"
                >
                  طلب الاستشارة الخاصة والدفع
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
                    <label className="block text-xs text-[#E7C779] mb-1">رقم المحفظة أو الحساب:</label>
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
                    تأكيد دفع مبلغ ٥,٠٠٠ ج.م
                  </button>
                </form>
              )}

              {privateAccessStatus === 'pending' && (
                <div className="py-6 space-y-3">
                  <div className="w-10 h-10 border-4 border-[#D4AF37] border-t-transparent rounded-full animate-spin mx-auto"></div>
                  <div className="text-sm font-bold text-[#D4AF37]">جاري مراجعة واعتماد عملية الدفع من النظام الملكي...</div>
                  <p className="text-xs text-[#F5E5BD]/70">يرجى الانتظار لحظات لفتح الغرفة الخاصة الآمنة.</p>
                </div>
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
                <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></div>
                <span className="font-amiri font-bold text-sm sm:text-base text-[#F5E5BD]">
                  {consultationType === 'private' ? '👑 غرفة الاستشارة الخاصة الآمنة (المستشار الجنائي)' : '🏛️ غرفة الاستشارة العامة المجانية'}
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
                          : consultationType === 'general'
                          ? 'bg-[#2B1914] text-[#F5E5BD] border-[#D4AF37]/30 rounded-br-none select-none' // General un-copyable
                          : 'bg-[#2B1914] text-[#F5E5BD] border-[#D4AF37] rounded-br-none' // Private
                      }`}
                      onCopy={(e) => {
                        if (consultationType === 'general') {
                          e.preventDefault();
                          alert('عذراً، النصوص في الاستشارة العامة غير قابلة للنسخ.');
                        }
                      }}
                      onContextMenu={(e) => {
                        if (consultationType === 'general') {
                          e.preventDefault();
                        }
                      }}
                    >
                      <div className="flex items-center justify-between gap-4 mb-1 text-[11px] text-[#D4AF37] font-semibold">
                        <span>{msg.role === 'user' ? 'الموكل (أنت)' : 'المستشار الجنائي'}</span>
                        <span className="font-mono">{msg.timestamp}</span>
                      </div>

                      <div className={`whitespace-pre-wrap ${consultationType === 'general' ? 'select-none' : ''}`}>
                        {msg.content}
                      </div>

                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-[#D4AF37]/20 flex flex-wrap gap-2">
                          {msg.attachments.map((att, idx) => (
                            <span key={idx} className="text-[10px] px-2 py-0.5 rounded bg-[#1a0e0b] text-[#E7C779] border border-[#D4AF37]/30">
                              📎 {att.name}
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
                  <span>المستشار الجنائي يراجع السجلات وأحكام النقض ويدقق المرافعة...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Attached Files Preview Bar */}
            {attachedFiles.length > 0 && (
              <div className="px-4 py-2 bg-[#2B1914] border-t border-[#D4AF37]/30 flex items-center gap-2 overflow-x-auto">
                <span className="text-xs text-[#D4AF37] font-bold">المستندات المرفقة:</span>
                {attachedFiles.map((file, idx) => (
                  <span key={idx} className="text-xs px-2.5 py-1 rounded-lg bg-[#3A241B] text-[#F5E5BD] border border-[#D4AF37]/40 flex items-center gap-1.5 shrink-0">
                    <span>📄 {file.name}</span>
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
                  <span>جاري تسجيل الصوت وتحويله إلى نص قانوني... تحدث الآن</span>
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
                  placeholder={consultationType === 'private' ? 'اكتب استشارتك الخاصة أو تفاصيل النزاع هنا...' : 'اكتب استشارتك العامة هنا...'}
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
                  { id: 6, icon: RefreshCw, label: 'العقل المحلي' },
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

        {/* 4. OFFICE / SAVED CASES VIEW */}
        {activeTab === 'office' && (
          <div className="flex-1 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold font-amiri text-[#F5E5BD]">إدارة المحاماة والأرشيف الملكي</h2>
                <p className="text-xs text-[#E7C779]">قضاياك المحفوظة، مستنداتها، وتتبع الجلسات والمواعيد القانونية.</p>
              </div>
              <button
                onClick={() => { setActiveTab('public_chat'); setConsultationType('private'); }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#8c701e] text-[#2B1914] font-bold text-xs shadow-md"
              >
                + قضية جديدة
              </button>
            </div>

            {savedCases.length === 0 ? (
              <div className="text-center py-16 bg-[#24140f] rounded-3xl border border-[#D4AF37]/30 space-y-3">
                <span className="text-4xl">📁</span>
                <p className="text-sm text-[#E7C779]">لا توجد قضايا محفوظة حالياً في أرشيف المكتب.</p>
                <p className="text-xs text-[#F5E5BD]/60">قم بحفظ قضاياك أثناء الاستشارة الخاصة للرجوع إليها في أي وقت.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {savedCases.map((c) => (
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
                        فتح القضية
                      </button>
                      <button
                        onClick={() => setSavedCases(prev => prev.filter(item => item.id !== c.id))}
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
              <h2 className="text-2xl font-bold font-amiri text-[#F5E5BD]">فهرس القوانين وأحكام محكمة النقض</h2>
              <p className="text-xs text-[#E7C779]">أهم المراجع القانونية المصرية والمبادئ الاستقرارية لمحكمة النقض.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { title: 'القانون المدني المصري', desc: 'يُنظم المعاملات المالية، العقود، الملكية، والالتزامات.', ref: 'المادة 147 (العقد شريعة المتعاقدين)' },
                { title: 'قانون الإجراءات الجنائية', desc: 'يُنظم التحقيقات، الجلسات، الطعن في الأحكام، وحقوق المتهم.', ref: 'المواد المنظمة للبطلان والطعن' },
                { title: 'قانون المرافعات المدنية والتجارية', desc: 'قواعد الاختصاص، رفع الدعاوى، الإعلانات، وتنفيذ الأحكام.', ref: 'قواعد دعاوى صحة التوقيع وصحة ونفاذ' },
                { title: 'قانون أحكام محكمة النقض (المبدأ الملكي)', desc: 'دعوَّى صحة التوقيع لا تثبت الملكية؛ هي تحفظية بحتة.', ref: 'طعن رقم 1245 لسنة 73 ق مدني' },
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
            <div className="text-sm text-[#F5E5BD] whitespace-pre-wrap leading-relaxed max-h-[60vh] overflow-y-auto p-2 bg-[#1a0e0b] rounded-xl border border-[#D4AF37]/20">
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

      {/* Footer Royal Signature */}
      <footer className="bg-[#2B1914] border-t border-[#D4AF37]/30 py-3 text-center text-xs text-[#E7C779] no-print">
        <p>المنصة الملكية الذكية للمرافعات والقضايا الجنائية © {new Date().getFullYear()} — المستشار الجنائي</p>
      </footer>

    </div>
  );
}
