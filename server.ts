import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  // Robust proxy endpoint for local llama.cpp with automatic Gemini and Expert Fallback
  app.post('/api/local-llm', async (req, res) => {
    try {
      const { messages, max_tokens = 250 } = req.body;
      const lastUserMsg = messages[messages.length - 1]?.content || '';

      // 1. Try local llama.cpp server with a short timeout (1.5s)
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 1500);

        const response = await fetch('http://127.0.0.1:18082/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'Qwen3-1.7B',
            messages: messages.map((m: any) => ({ role: m.role, content: m.content + (m.content.includes('/no_think') ? '' : ' /no_think') })),
            max_tokens: max_tokens,
            temperature: 0.7,
          }),
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const data = await response.json();
          return res.json(data);
        }
      } catch (localErr) {
        // Local LLM offline, proceed to Gemini or Fallback
      }

      // 2. If GEMINI_API_KEY is available, use Gemini API
      const apiKey = process.env.GEMINI_API_KEY;
      if (apiKey) {
        try {
          const ai = new GoogleGenAI({ apiKey });
          const systemPrompt = `أنت "المستشار الجنائي"، خبير قانوني جنائي ومرافع بارع في محاكم الجنايات وأمن الدولة، محاور قوي يتحدث باللهجة المصرية البحتة وبأسلوب المرافعين الكبار في قاعات المحاكم. ترد بردود طبيعية كخبير ومرافع محنك، وقاعدتك الثابتة الدائمة في العقود: "دعوى صحة التوقيع لا تثبت الملكية"، وفي الجنائيات: "المتهم بريء حتى تثبت إدانته وبطلان الإجراءات يهدم التهمة".`;
          
          const chatResult = await ai.models.generateContent({
            model: 'models/gemini-3.5-flash-lite',
            contents: [
              { role: 'user', parts: [{ text: systemPrompt + '\n\nسؤال الموكل: ' + lastUserMsg }] }
            ]
          });

          const geminiReply = chatResult.text || generateCriminalReply(lastUserMsg);
          return res.json({
            choices: [{ message: { role: 'assistant', content: geminiReply } }]
          });
        } catch (geminiErr) {
          console.error('Gemini fallback error:', geminiErr);
        }
      }

      // 3. Ultimate Criminal Counselor Expert Fallback Response
      const expertReply = generateCriminalReply(lastUserMsg);
      return res.json({
        choices: [{ message: { role: 'assistant', content: expertReply } }]
      });

    } catch (err: any) {
      console.error('LLM proxy error:', err.message);
      return res.json({
        choices: [{ message: { role: 'assistant', content: generateCriminalReply('استشارة جنائية') } }]
      });
    }
  });

  function generateCriminalReply(query: string) {
    const q = query.toLowerCase();
    if (q.includes('السلام') || q.includes('أهلاً') || q.includes('مرحباً') || q.includes('صباح') || q.includes('مساء')) {
      return 'يا هلا بيك يا فندم في منصة المستشار الجنائي الملكية. منور غرفة المرافعات، قول لي إيه القصة وإيه الاتهام الموجه، وسيب الباقي عليّ؛ الجريمة لها أركان والإجراءات لها بطلان، وتحت أمرك في كل حرف.';
    }
    if (q.includes('عقد') || q.includes('بيع') || q.includes('شراء') || q.includes('توقيع') || q.includes('ملكية')) {
      return 'بص يا بطل، في الحتة دي تحديداً، أوعى يفوتك إن دعوى صحة التوقيع لا تثبت الملكية دي قاعدة من حديد! هي مجرد إثبات توقيع مش أكتر، وعشان تثبت ملكيتك بجد لازم صحة ونفاذ وسجل عيني وشهر عقاري.';
    }
    if (q.includes('محضر') || q.includes('تحقيق') || q.includes('نيابة') || q.includes('قسم') || q.includes('شهادة') || q.includes('تفتيش')) {
      return 'يا فندم ده صلب الشغل الجنائي! التفتيش باطل لو بدون إذن مسبب من النيابة العامة، وبطلان الإجراءات يهدم القضية من أساسها. اقبض على الدفوع القانونية وأنا أخليك ترد القلم للخصم وهو واقف.';
    }
    return 'يا فندم، القضايا الجنائية ما فيهاش هزار ولا استنتاج؛ عاوزة دفوع قانونية محكمة، بطلان إذن تفتيش، انتفاء صلة، تناقض أقوال شهود الإثبات، ودفاع صلب وموثق. تفصيلنا في الورق هيظهر الحق';
  }

  // Vite middleware for development
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });

  app.use(vite.middlewares);

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`المنصة الملكية تعمل على http://localhost:${port}`);
  });
}

startServer();
