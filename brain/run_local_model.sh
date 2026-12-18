#!/usr/bin/env bash
# =====================================================================
# ملف تشغيل خادم llama.cpp المحلي لعقل "الأستاذ الجنائي"
# متوافق تماماً مع واجهة OpenAI في المنصة على المنفذ 18082 وبسياق 8192
# =====================================================================

PORT=18082
MODEL_PATH="./brain/gnaey_qwen.gguf"
CONTEXT_SIZE=8192

echo "==> جاري إقلاع خادم llama.cpp المحلي على المنفذ $PORT..."
echo "==> سياق التشغيل (Context): $CONTEXT_SIZE"
echo "==> مسار النموذج: $MODEL_PATH"

if [ ! -f "$MODEL_PATH" ]; then
    echo "[تنبيه]: لم يتم العثور على ملف النموذج في $MODEL_PATH."
    echo "يرجى وضع ملف GGUF المدرب في مجلد brain/ أو تعديل المسار."
    exit 1
fi

# تشغيل خادم llama.cpp بصيغة متوافقة مع /v1/chat/completions
./llama.cpp/build/bin/llama-server \
    -m "$MODEL_PATH" \
    --port "$PORT" \
    --ctx-size "$CONTEXT_SIZE" \
    --n-gpu-layers 33 \
    --threads 8 \
    --host 127.0.0.1
