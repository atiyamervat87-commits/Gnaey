# دليل تدريب LoRA لنموذج Qwen على Google Colab

هذا الدليل يشرح خطوة بخطوة كيفية تدريب نموذج Qwen مفتوح المصدر (مثل Qwen2.5-1.5B أو 7B) باستخدام تقنية LoRA على بيانات "الأستاذ الجنائي" القانونية وتحويل الناتج إلى ملف GGUF مضغوط.

---

## الخطوة الأولى: تجهيز البيئة على Colab
تأكد من اختيار بيئة تشغيل تعتمد على وحدة معالجة رسومية (GPU T4 أو A100).
```python
!pip install -q torch transformers datasets peft trl bitsandbytes accelerate
```

## الخطوة الثانية: تحميل النموذج ومجموعة البيانات
```python
import torch
from datasets import load_dataset
from transformers import AutoModelForCausalLM, AutoTokenizer, TrainingArguments
from peft import LoraConfig
from trl import SFTTrainer

model_id = "Qwen/Qwen2.5-1.5B-Instruct"
tokenizer = AutoTokenizer.from_pretrained(model_id)
model = AutoModelForCausalLM.from_pretrained(
    model_id,
    torch_dtype=torch.float16,
    device_map="auto"
)

dataset = load_dataset("json", data_files="brain/training_data.jsonl")
```

## الخطوة الثالثة: إعداد تدريب LoRA
```python
peft_config = LoraConfig(
    r=16,
    lora_alpha=32,
    target_modules=["q_proj", "v_proj", "k_proj", "out_proj"],
    lora_dropout=0.05,
    bias="none",
    task_type="CAUSAL_LM"
)

trainer = SFTTrainer(
    model=model,
    train_dataset=dataset["train"],
    peft_config=peft_config,
    max_seq_length=2048,
    tokenizer=tokenizer,
    args=TrainingArguments(
        output_dir="./gnaey_adapter",
        per_device_train_batch_size=2,
        gradient_accumulation_steps=4,
        learning_rate=2e-4,
        logging_steps=10,
        num_train_epochs=3,
        fp16=True,
    )
)

trainer.train()
```

## الخطوة الرابعة: دمج المحول (Adapter) وتحويله إلى GGUF
بعد انتهاء التدريب، نقوم بدمج الأوزان وتصديرها بصيغة GGUF (تحديداً `Q4_K_M`) لتشغيلها بسلاسة عبر `llama.cpp`.
```python
# دمج المحول
merged_model = model.merge_and_unload()
merged_model.save_pretrained("./gnaey_merged")
tokenizer.save_pretrained("./gnaey_merged")

# استخدام llama.cpp لعملية التحويل إلى GGUF
!git clone https://github.com/ggerganov/llama.cpp.git
!python llama.cpp/convert_hf_to_gguf.py ./gnaey_merged --outtype q4_k_m --outfile ./gnaey_qwen.gguf
```
الآن أصبح ملف `gnaey_qwen.gguf` جاهزاً للتشغيل المحلي عبر أمر واحد!
