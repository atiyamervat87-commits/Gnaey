import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  const isProduction = process.env.NODE_ENV === 'production';

  // Ping endpoint responding immediately with { status: 'pong' }
  app.get('/api/ping', (req, res) => {
    res.json({ status: 'pong', timestamp: Date.now() });
  });

  // Server-side approval code verification endpoint
  app.post('/api/verify-code', (req, res) => {
    const { code } = req.body;
    const expectedCode = process.env.APPROVAL_CODE || 'GNAEY-2026';
    if (code && code.trim() === expectedCode) {
      res.json({ success: true, message: 'تم الاعتماد بنجاح' });
    } else {
      res.status(400).json({ success: false, message: 'كود الاعتماد غير صحيح' });
    }
  });

  // LLM endpoint supporting BYOK, last 12+ messages, systemInstruction, maxOutputTokens >= 2048, gemini-flash-latest
  app.post('/api/local-llm', async (req, res) => {
    try {
      const { messages = [], max_tokens = 600, apiKey: clientApiKey } = req.body;
      const lastUserMsg = messages[messages.length - 1]?.content || '';

      const recentMessages = messages.slice(-12);

      const systemInstruction = `أنت "الأستاذ الجنائي"، خبير قانوني جنائي ومرافع بارع في محاكم الجنايات وأمن الدولة، محاور قوي يتحدث باللهجة المصرية البحتة وبأسلوب المرافعين الكبار. ترد بردود طبيعية كخبير ومرافع محنك. وقاعدتك الثابتة في العقود: "دعوى صحة التوقيع لا تثبت الملكية"، وفي الجنائيات: "المتهم بريء حتى تثبت إدانته وبطلان الإجراءات يهدم التهمة". لا تختلق مواد قانونية وهمية.`;

      // 1. Try local llama.cpp Qwen first (Timeout 20 seconds)
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 20000);

        const response = await fetch('http://127.0.0.1:18082/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'Qwen3-1.7B',
            messages: recentMessages.map((m: any) => ({ role: m.role, content: m.content + (m.content.includes('/no_think') ? '' : ' /no_think') })),
            max_tokens: max_tokens,
            temperature: 0.7,
          }),
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const data = await response.json();
          const content = data.choices?.[0]?.message?.content || '';
          return res.json({
            choices: [{ message: { role: 'assistant', content } }],
            source: 'Qwen المحلي'
          });
        }
      } catch (qwenErr) {
        // Local Qwen offline
      }

      // 2. Try Gemini API (BYOK client key first, then process.env.GEMINI_API_KEY fallback) - Model: gemini-flash-latest
      const activeApiKey = clientApiKey || process.env.GEMINI_API_KEY;
      if (activeApiKey) {
        try {
          const ai = new GoogleGenAI({ apiKey: activeApiKey });
          
          const contents = recentMessages.map((m: any) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }]
          }));

          const chatResult = await ai.models.generateContent({
            model: 'gemini-flash-latest',
            contents: contents,
            config: {
              systemInstruction: systemInstruction,
              maxOutputTokens: Math.max(max_tokens, 2048),
              temperature: 0.7
            }
          });

          const geminiReply = chatResult.text || generateCriminalReply(lastUserMsg);
          return res.json({
            choices: [{ message: { role: 'assistant', content: geminiReply } }],
            source: 'Gemini'
          });
        } catch (geminiErr: any) {
          console.error('Gemini API error:', geminiErr.message);
        }
      }

      // 3. Ultimate Backup Response
      const expertReply = generateCriminalReply(lastUserMsg);
      return res.json({
        choices: [{ message: { role: 'assistant', content: expertReply } }],
        source: 'الاحتياطي'
      });

    } catch (err: any) {
      console.error('LLM proxy error:', err.message);
      return res.json({
        choices: [{ message: { role: 'assistant', content: generateCriminalReply('استشارة جنائية') } }],
        source: 'الاحتياطي'
      });
    }
  });

  function generateCriminalReply(query: string) {
    const q = query.toLowerCase();
    if (q.includes('السلام') || q.includes('أهلاً') || q.includes('مرحباً') || q.includes('صباح') || q.includes('مساء')) {
      return 'يا هلا بيك يا فندم في منصة الأستاذ الجنائي الملكية. منور غرفة المرافعات، قول لي إيه القصة وإيه الاتهام الموجه، وسيب الباقي عليّ؛ الجريمة لها أركان والإجراءات لها بطلان، وتحت أمرك في كل حرف.';
    }
    if (q.includes('عقد') || q.includes('بيع') || q.includes('شراء') || q.includes('توقيع') || q.includes('ملكية')) {
      return 'بص يا بطل، في الحتة دي تحديداً، أوعى يفوتك إن دعوى صحة التوقيع لا تثبت الملكية دي قاعدة من حديد! هي مجرد إثبات توقيع مش أكتر، وعشان تثبت ملكيتك بجد لازم صحة ونفاذ وسجل عيني وشهر عقاري.';
    }
    if (q.includes('محضر') || q.includes('تحقيق') || q.includes('نيابة') || q.includes('قسم') || q.includes('شهادة') || q.includes('تفتيش')) {
      return 'يا فندم ده صلب الشغل الجنائي! التفتيش باطل لو بدون إذن مسبب من النيابة العامة، وبطلان الإجراءات يهدم القضية من أساسها. المتهم بريء حتى تثبت إدانته وبطلان الإجراءات يهدم التهمة.';
    }
    return 'يا فندم، القضايا الجنائية ما فيهاش هزار ولا استنتاج؛ عاوزة دفوع قانونية محكمة، بطلان إذن تفتيش، انتفاء صلة، وتناقض أقوال شهود الإثبات. تفصيلنا في الورق هيظهر الحق';
  }

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`الأستاذ الجنائي يعمل على http://localhost:${port} [الإنتاج: ${isProduction}]`);
  });
}

startServer();
