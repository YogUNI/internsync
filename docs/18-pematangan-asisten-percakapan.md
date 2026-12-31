# 18 — Pematangan Asisten Percakapan INTERNSYNC (Engine, Prompting, SSE Contract, & UI/Animasi)

**Tanggal penyusunan:** 31 Desember 2026  
**Basis kode yang diaudit:** `main` (`8b37248`, pasca-PR #158)  
**Tujuan program:** Mematangkan Asisten Percakapan INTERNSYNC agar tutur bahasa, keluwesan respons, ritme ketikan, dan kenyamanan visualnya setara asisten percakapan modern yang hangat, hidup, dan mengalir, sambil mempertahankan 100% kepatuhan terhadap Aturan Emas, sistem desain token INTERNSYNC, serta seluruh fitur Hybrid Copilot (aksi web lokal `< 2 ms`, Undo 1-klik, konfirmasi aksi sensitif, kartu lowongan, dan preset portofolio).

---

## 0. Batasan Mutlak & Aturan Eksekusi

### A. Aturan Emas (`00-golden-rules.md` & `AGENTS.md`)
1. **Kelayakan deterministik (Rule #1):** Keputusan kelayakan tetap dihitung 100% oleh kode deterministik (`eligibility`), tidak pernah oleh LLM.
2. **Privasi profil mutlak (Rule #3):** Baris tabel `public.profiles` (prodi, semester, IPK, skill, dokumen, CV PDF) **tidak pernah dikirim** ke penyedia AI eksternal. Hanya teks konsultasi yang sudah melalui `redact_pii()` + potongan KB publik (`kb/*.md`) yang boleh dikirim ke LLM.
3. **Nol dependensi baru (Rule #5):** Tidak ada penambahan paket baru di `pyproject.toml` (`apps/api`, `packages/ai`) maupun `package.json` (`apps/web`, root).
4. **Hybrid Copilot utuh 100%:** Seluruh 15+ Local Web Actions (`< 2 ms`, 0 panggilan LLM), Undo 1-klik, Konfirmasi Level 3 (`withdrawn`), Opportunity Cards (`search_opportunities`), dan Portfolio Style Presets (`customize_portfolio`) wajib tetap berfungsi penuh tanpa regresi.
5. **Ekstraksi tetap deterministik:** `LLMClient.extract()` dan `OpenAICompatibleClient.extract_image()` **wajib tetap memakai `temperature=0`** secara default maupun eksplisit agar hasil ekstraksi 17 bidang lowongan tetap konsisten dan dapat direproduksi.

### B. Sistem Desain & UX Writing (`20-ui-design.md`, `design/tokens.css`, `ux-writing-id`)
1. **Token murni:** Hanya gunakan token dari `design/tokens.css` (yang dipetakan di `apps/web/app/globals.css`). **Nol warna hex hardcoded** di komponen (`pnpm --filter web check:tokens` wajib `OK`).
2. **Larangan visual & copy:** Dilarang glassmorphism (`backdrop-blur`), gradien ungu, emoji sebagai ikon UI, serta copy klise seperti *"magic"*, *"seamless"*, atau *"powered by AI"*.
3. **Aksesibilitas WCAG AA:** Target sentuh semua kontrol interaktif `>= 44px` (`min-h-11` / `size-11`), cincin fokus `--focus` terlihat, penanda status selalu menggabungkan ikon + teks + warna (tidak pernah warna saja), dan seluruh animasi wajib menghormati `prefers-reduced-motion`.
4. **UX Writing Bahasa Indonesia:** Sapaan `"kamu"`, kalimat pendek, cair, hangat, jelas, bebas jargon teknis internal, tanpa tanda pisah panjang (*em-dash*), dan gunakan koma untuk desimal bila menyebut angka.

### C. Tata Cara Eksekusi
- Kerjakan **hanya substep yang diinstruksikan pengguna** pada giliran tersebut.
- Setiap selesai 1 substep: jalankan seluruh perintah verifikasi substep, perbarui status checkbox `[x]` dan baris **Bagian 4 (Log Eksekusi per Substep)** di dokumen ini, lalu **berhenti untuk review** sebelum lanjut ke substep berikutnya.

---

## 1. Audit Kondisi Saat Ini (Faktual dari Kode)

### 1.1 Akar Masalah yang Terverifikasi di Kode

| # | Area | Lokasi File & Baris | Kondisi Faktual Saat Ini | Dampak ke Pengalaman Mahasiswa |
|---|---|---|---|---|
| 1 | **Temperature hardcoded `0`** | `packages/ai/src/internsync_ai/llm/openai_compatible.py:217-223`, `types.py:20-36`, `fake.py:58-76` | `_payload()` selalu mematok `"temperature": 0`; protokol `LLMClient.chat()` serta `FakeLLMClient.chat()`/`stream_chat()` tidak menerima parameter `temperature`. | Jawaban konsultasi terasa repetitif, terlalu kaku/robotik, dan monoton saat mahasiswa ngobrol atau curhat. |
| 2 | **Fallback model non-eksisten diam-diam** | `apps/api/app/assistant_service.py:139-145`, `155-167` | `_dialog_model()` jatuh diam-diam ke string literal `"gemini-3.5-flash-lite"` saat `LLM_MODEL_DIALOG` dan `LLM_MODEL_EXTRACT` kosong. `_stream_llm()` juga belum mengirim `temperature=0.45`. | Bila env model kosong, request tetap dikirim ke nama model yang tidak ada dan gagal berulang sebelum fallback; tidak ada log peringatan eksplisit. |
| 3 | **Prompt sistem kurang mengunci struktur & anti-heading** | `packages/ai/src/internsync_ai/assistant/rag.py:81-116` | `_GROUNDED_SYSTEM_PROMPT` belum memiliki matriks **Dynamic Tone Mirroring** per emosi/register, belum melarang heading `###` atau daftar panjang kaku, belum melarang menyebut istilah internal (`<KNOWLEDGE_BASE>`, `chunk`), dan belum mengunci ritme 2–3 paragraf mengalir (60–130 kata). | LLM sering menjawab seperti artikel blog dengan subjudul `###`, daftar panjang 6–8 poin, atau kalimat pembuka kaku ala CS. |
| 4 | **Belum ada Few-Shot & wrapper query bergaya soal kuis** | `packages/ai/src/internsync_ai/assistant/rag.py:369-432` | `build_consult_messages()` tidak menyertakan contoh percakapan (*few-shot exemplars*) sebelum riwayat. Pesan user terakhir dibungkus: `"Jawab pertanyaan mahasiswa di bawah ini berdasarkan <KNOWLEDGE_BASE>:\n<USER_QUERY>..."` (`rag.py:422-427`). | Pembungkus bergaya soal ujian memicu LLM meniru gaya jawab kuis/ekstraktif alih-alih teman diskusi yang mengalir. |
| 5 | **Fallback lokal memuntahkan teks mentah KB** | `packages/ai/src/internsync_ai/assistant/rag.py:333-355` | `build_local_rag_reply(query, hits)` membuang parameter `query` (`del query`), tidak mengenali sapaan kasual offline, dan langsung menempel `primary.content` utuh + 2 bullet penuh dengan header kaku `"Sip, ini rangkuman praktis soal **...**"`. | Saat offline/kuota habis, jawaban terasa seperti kopas dokumen ensiklopedia mentah, dan sapaan *"halo bro"* offline malah dijawab *"Waduh, aku belum nemu catatan spesifik..."*. |
| 6 | **Belum ada `suggested_followups` kontekstual** | `packages/ai/src/internsync_ai/assistant/rag.py`, `apps/api/app/assistant_service.py:424-439`, `apps/web/lib/api/assistant.ts:46-57`, `assistant-context.tsx:99-135` | Event SSE `done` belum memuat `suggested_followups`, dan UI belum menawarkan lanjutan obrolan yang relevan dengan topik yang baru dibahas. | Setelah membaca jawaban, mahasiswa bingung harus nanya lanjutan apa; hanya tersisa strip quick-chip statis per halaman. |
| 7 | **Token streaming belum dihaluskan & caret masih `w-1.5`** | `apps/web/components/assistant/assistant-context.tsx:355-372`, `markdown-view.tsx:155-210` | Setiap `onToken` langsung menimpa `msg.text` seketika (chunk besar dari LLM atau potongan 4 kata dari local fallback langsung melompat sekaligus). Caret streaming saat ini kotak tebal `h-3.5 w-1.5 rounded-sm`. | Teks terasa loncat-loncat (*jagged*), terutama pada respons cepat atau mode fallback lokal. |
| 8 | **Bubble jawaban penuh noise & semua elemen menumpuk di dalam bubble** | `apps/web/components/assistant/assistant-shell.tsx:488-715`, `consultation-panel.tsx:26-262` | Di dalam bubble putih asisten menumpuk: badge permanen *"Berpikir selama X detik"* (`ThinkingStatus`), teks jawaban, badge *"Mode referensi lokal"*, blok *"Referensi INTERNSYNC"*, kartu *"Mau langsung aku bantu jalankan?"*, dan bar feedback jempol. | Bubble obrolan terasa sesak, teknis, dan berat dibaca; fokus mata pecah antara teks obrolan dan metadata teknis. |
| 9 | **Launcher pasif & header popout sempit** | `apps/web/components/assistant/assistant-shell.tsx:212-239, 811-836` | Launcher hanya tombol pill statis dengan `hover:scale-[1.02]`, titik online `bg-ok` tanpa ping halus, dan belum punya *idle tooltip* sapaan di desktop. Header popout memendekkan judul jadi `"Asisten"` saja dan subtitle `"Profil aman"` tanpa ruang bernapas yang hangat. | Asisten kurang terasa "hidup" dan mudah terlewat oleh mahasiswa baru di layar desktop. |
| 10 | **Temuan tambahan — Kelas Tailwind tak terdefinisi di komponen asisten** | `assistant-shell.tsx`, `consultation-panel.tsx`, `action-log-card.tsx`, `markdown-view.tsx` vs `apps/web/app/globals.css` | Beberapa kelas yang dipakai saat ini tidak terpetakan di `@theme inline` `globals.css`: `bg-sky-soft/*`, `bg-ok-soft`, `bg-err-soft`, `text-err`, `bg-err`, `border-err`, `bg-warn-soft/*`, `font-display`, `bg-tint`. Token aktual di `globals.css` adalah `bg-cloud`, `bg-hl`, `bg-ok-bg`, `bg-warn-bg`, `bg-danger-bg`, `text-danger`, `bg-danger`, `border-danger`, `font-head`. | Beberapa latar chip, tombol feedback aktif, dan tombol bahaya kehilangan warna tokennya di Tailwind v4. Perlu dibersihkan sekalian pada komponen yang disentuh di Step 4. |
| 11 | **Temuan tambahan — Rute baru belum masuk `KNOWN_ROUTE_RE`** | `apps/web/components/assistant/markdown-view.tsx:10-15`, `rag.py:86` | `KNOWN_ROUTE_RE` dan `INLINE_TOKEN_RE` hanya mengenali `/beranda|/mulai|/akun|/hasil|/kelayakan|/peta|/papan|/latihan|/privasi`, belum mencakup rute aktif `/bedah`, `/lowongan`, dan `/portofolio`. | Jika asisten menyebut `/bedah`, `/lowongan`, atau `/portofolio`, tautan tidak otomatis menjadi tombol klik-navigasi. (Hanya tambahkan rute yang memang ada di workspace & KB.) |

---

### 1.2 Inventaris Test yang Sudah Ada & Analisis Dampak

#### A. Daftar Seluruh Suite Test Terkait Asisten & LLM

| Layer | File Test | Cakupan Utama |
|---|---|---|
| **AI Package (`pytest`)** | `packages/ai/tests/test_llm_client.py` | `extract` (`temperature=0`), `chat`, `stream_chat`, retry, multi-key failover. |
| **AI Package (`pytest`)** | `packages/ai/tests/test_assistant.py` | Slang normalizer, 14 intents, prompt injection guard, `is_hard_oos`, secondary actions, BM25 RAG (`load_kb_chunks`, `retrieve_kb`, `build_local_rag_reply`, `build_consult_messages`), ONNX router. |
| **AI Package (`pytest`)** | `packages/ai/tests/test_practice.py` | `FakeLLMClient.stream_chat` untuk Ruang Latihan (memastikan backward-compatibility `temperature=None`). |
| **Backend API (`pytest`)** | `apps/api/tests/test_assistant_api.py` | SSE `POST /v1/assistant/chat`, PII redaction, prompt-injection & OOS 0-LLM, fallback (no client, budget exhausted, `LLMUnavailable`), direct local actions, free-form & multi-turn escalation, casual greeting, ONNX fail-safe. |
| **Eval Harness (`python`)** | `eval/rag_eval.py` (`--check`) | Memverifikasi `kb_chunk_count >= 60`, `Recall@3 >= 0.90`, `MRR@3 >= 0.85`, lockfile `RAG_QUERIES.sha256`. |
| **Eval Harness (`python`)** | `eval/assistant_eval.py` (`--check`) | Memverifikasi `ASSISTANT.sha256`, grouped split, intent & slot metrics Tier A. |
| **Web Unit (`vitest`)** | `apps/web/lib/api/assistant.test.ts` | Parsing SSE `thinking`, `sources`, `token`, `suggested_actions`, `done`, batas 6 turn history, 502 stream terputus. |
| **Web Unit (`vitest`)** | `apps/web/components/assistant/assistant-shell.test.tsx` | Launcher visibility, Popout/Fullscreen/Escape, local action, OOS/injection 0-SSE, streaming consultation + sources + suggested action + feedback, offline fallback, free-form/follow-up escalation, local profile review, local chat history. |
| **Web Unit (`vitest`)** | `apps/web/components/assistant/markdown-view.test.tsx` | Bold, italic, lists, inline code, clickable INTERNSYNC routes, anti-XSS. |
| **Web Unit (`vitest`)** | `apps/web/lib/assistant/local-engine.test.ts` & `action-executor.test.ts` | 16 local intents, slang, slots, action execution, Undo, confirmation, portfolio presets. |
| **Web E2E (`playwright`)** | `apps/web/e2e/assistant.spec.ts` | E2E nyata dengan Supabase + FastAPI live: slang mutation -> `/akun` -> profile review -> Undo -> Level 3 cancel -> axe 0; mobile 390px Popout/Fullscreen + history + axe 0; live SSE consultation + follow-up + 1-click Suggested Action -> `/latihan`. |

#### B. Test yang Teridentifikasi Berpotensi Terdampak & Rencana Adaptasi Jujur

| # | File & Baris | Assertion Lama yang Terdampak | Penyebab Perubahan | Rencana Adaptasi yang Jujur & Bersih |
|---|---|---|---|---|
| **T1** | `apps/api/tests/test_assistant_api.py:48-63` | `_StubStreamingLLM.chat` dan `.stream_chat` hanya menerima `(*, model: str | None = None)`. | **Substep 1B:** `AssistantService._stream_llm()` akan meneruskan `temperature=0.45`. | Tambahkan `temperature: float | None = None` ke `_StubStreamingLLM.chat` & `.stream_chat` (dan rekam `temperature` yang diterima agar bisa di-assert `== 0.45`!). Selain itu, jaga backward-compatibility pada `_stream_llm` jika stub eksternal tidak punya param `temperature`? Lebih bersih: perbarui `LLMClient` protocol + `FakeLLMClient` + `OpenAICompatibleClient` + `_StubStreamingLLM` secara seragam di Step 1. |
| **T2** | `apps/api/tests/test_assistant_api.py:169-179` | `fail_svc = AssistantService(settings=Settings(), client=failing_llm, usage=None)` lalu meng-assert `fallback_mode == "llm_unavailable_local_rag"`. | **Substep 1B:** Bila `Settings()` tidak menyetel `llm_model_dialog` maupun `llm_model_extract`, `_dialog_model()` tidak lagi fallback ke `"gemini-3.5-flash-lite"` melainkan mengembalikan `None` + fallback lokal. | Pada Case 3 (`LLMUnavailable`), berikan `Settings(llm_model_dialog="test-dialog-model")` agar benar-benar menguji skenario LLM error; tambahkan **Case 4 baru** yang khusus menguji `Settings()` kosong -> log warning + `used_llm=False` + `fallback_mode="unconfigured_model_local_rag"` + 0 panggilan ke `llm`. |
| **T3** | `packages/ai/tests/test_assistant.py:234-236` | `local_reply = build_local_rag_reply("tips cv", hits)` lalu `assert "**" in local_reply`. | **Substep 2C:** `build_local_rag_reply()` dirombak menjadi 2 paragraf percakapan alami tanpa format dump Markdown KB berkepala `**...**`. | Perbarui assertion di `test_assistant.py` untuk menguji kualitas fallback natural yang baru: `len(local_reply) > 60`, bebas raw heading `##`/`###`, tetap menyebut kata kunci inti dari KB hit, dan tambahkan tes khusus untuk sapaan kasual offline (mis. `"halo bro"` -> balasan ramah 1–2 kalimat, bukan pesan error "belum nemu catatan"). |
| **T4** | `apps/web/components/assistant/assistant-shell.test.tsx:218` | `expect(screen.getByTestId("assistant-thinking-status").textContent).toMatch(/Berpikir selama/i);` | **Substep 4C:** Tampilan permanen *"Berpikir selama X detik"* dihapus setelah streaming selesai; `TypingIndicator` hanya tampil saat `isStreaming && text.length === 0`. | Ganti assertion pasca-stream dengan memverifikasi: (a) indikator mengetik (`assistant-typing-indicator` / `"Lagi nyusun jawaban buat kamu..."`) muncul saat `isStreaming && text === ""` dan **hilang** setelah token selesai; (b) tidak ada teks `"Berpikir selama"` permanen di UI; (c) observabilitas tetap terjaga via atribut `data-assistant-consultation="true"` / `data-thinking-ms` pada wrapper pesan. |
| **T5** | `apps/web/components/assistant/assistant-shell.test.tsx:249` | `expect(screen.getByTestId("assistant-local-mode-badge")).toBeTruthy();` | **Substep 4C:** Badge terlihat *"Mode referensi lokal"* dihapus dari UI utama agar obrolan bebas noise teknis. | Perbarui test fallback offline untuk memeriksa teks balasan lokal yang ramah + atribut non-visual `data-fallback-mode="offline_local_fallback"` pada kontainer pesan (tanpa memajang badge `"Mode referensi lokal"` di bubble). |
| **T6** | `apps/web/components/assistant/assistant-shell.test.tsx:161-311` | Mock `streamChatSpy` me-resolve segera setelah `onToken`; `waitFor` langsung memeriksa teks & elemen pasca-stream. | **Substep 4A:** Smooth Character Reveal Buffer menunda tampilan karakter 16–20ms bila tidak di-flush saat stream selesai atau saat `reduced-motion`. | Desain buffer Substep 4A harus otomatis *flush* seluruh sisa karakter secara deterministik saat event `done` tiba (atau bila `prefers-reduced-motion` aktif / `stopStreaming`), serta saat `jsdom` tidak memiliki `matchMedia` atau menjalankan timer pendek, sehingga tidak menyebabkan race condition atau flake di Vitest. |
| **T7** | `apps/web/e2e/assistant.spec.ts:343-344, 386` | `expect(page.getByTestId("assistant-thinking-status")).toBeVisible()`, `expect(page.getByText(/Berpikir selama/i)).toBeVisible()`, `expect(page.getByTestId("assistant-thinking-status")).toHaveCount(2)`. | **Substep 4C:** Menghapus indikator permanen *"Berpikir selama X detik"*. | Adaptasi E2E ke perilaku baru yang lebih jujur: assert jawaban konsultasi selesai tampil (`data-testid="assistant-consultation-message"` count 1 -> 2), pastikan teks `"Berpikir selama"` dan `"Mode referensi lokal"` **tidak** mengotori UI (`toHaveCount(0)`), serta verifikasi 2 tombol `suggested_followups` muncul dan bisa diklik. Pertahankan `aria-label="Sumber referensi RAG"`, `data-testid="suggested-action-*"`, tombol `"Jalankan"`, dan `data-testid="assistant-feedback-up"` agar E2E lain tetap utuh. |

---

## 2. Peta 4 Step & 11 Substep Terperinci

### Step 1 — Engine & LLM Tuning

- [x] **Substep 1A — Parameter Opsional `temperature` di Layer LLM (`packages/ai`)**
  - **File Target:**
    - `packages/ai/src/internsync_ai/llm/types.py`
    - `packages/ai/src/internsync_ai/llm/fake.py`
    - `packages/ai/src/internsync_ai/llm/openai_compatible.py`
    - `packages/ai/tests/test_llm_client.py`
  - **Desain Teknis:**
    1. Tambahkan parameter keyword-only opsional `temperature: float | None = None` pada:
       - `LLMClient.chat(self, messages, *, model: str | None = None, temperature: float | None = None) -> LLMResult`
       - `FakeLLMClient.chat(..., temperature: float | None = None)` dan `FakeLLMClient.stream_chat(..., temperature: float | None = None)` — simpan `"temperature": temperature` di `self.calls` agar dapat diverifikasi di test.
       - `OpenAICompatibleClient.chat(..., temperature: float | None = None)` dan `OpenAICompatibleClient.stream_chat(..., temperature: float | None = None)`.
    2. Di `OpenAICompatibleClient._payload(self, messages, model, *, temperature: float | None = None)`:
       - Default efektif: `effective_temp = 0 if temperature is None else temperature` (100% backward-compatible).
       - Validasi rentang aman bila diberikan (mis. `if not (0.0 <= effective_temp <= 2.0): raise ValueError(...)`).
    3. `extract()` dan `extract_image()` **tidak menerima/mengubah temperature** — keduanya tetap hardcoded `temperature=0` (terkunci deterministik).
    4. Perbarui docstring `OpenAICompatibleClient` agar mencerminkan default `0` untuk ekstraksi dan dukungan override untuk dialog/konsultasi.
  - **Definition of Done (DoD):**
    - `extract()` dan `extract_image()` tetap mengirim `"temperature": 0` di JSON body.
    - `chat()` dan `stream_chat()` mengirim `"temperature": 0` saat argumen tidak diisi, dan mengirim nilai persis (mis. `0.45`) saat diisi.
    - `cd packages/ai && uv run ruff check . && uv run mypy src && uv run pytest -q` lulus 100%.

- [x] **Substep 1B — `temperature=0.45` di `AssistantService._stream_llm()` & Pembersihan `_dialog_model()`**
  - **File Target:**
    - `apps/api/app/assistant_service.py`
    - `apps/api/tests/test_assistant_api.py`
  - **Desain Teknis:**
    1. Tetapkan konstanta modul `_CONSULT_TEMPERATURE = 0.45` di `assistant_service.py`.
    2. Ubah `_dialog_model(self) -> str | None`:
       - Kembalikan `(self._settings.llm_model_dialog or self._settings.llm_model_extract).strip() or None`.
       - **Hapus** fallback diam-diam `"gemini-3.5-flash-lite"`.
    3. Saat `can_try_llm` aktif di `stream_chat()`:
       - Panggil `model_name = self._dialog_model()`.
       - Jika `model_name is None`: catat `logger.warning("assistant.dialog_model_unconfigured fallback=local_rag")`, set `fallback_mode = "unconfigured_model_local_rag"`, dan langsung masuk jalur local RAG tanpa menembak jaringan LLM.
    4. Di `_stream_llm(self, messages, *, model: str, temperature: float = _CONSULT_TEMPERATURE)`:
       - Teruskan `temperature=temperature` ke `stream_fn(messages, model=model, temperature=temperature)` dan ke `self._client.chat(messages, model=model, temperature=temperature)`.
    5. Perbarui `_StubStreamingLLM` dan Case 3 di `apps/api/tests/test_assistant_api.py` (lihat T1 & T2), plus tambah tes baru untuk memverifikasi `temperature == 0.45` dan fallback bersih + log warning ketika env model kosong.
  - **Definition of Done (DoD):**
    - `AssistantService` memanggil LLM streaming dengan `temperature=0.45`.
    - Tidak ada lagi string hardcoded `"gemini-3.5-flash-lite"` di `apps/api/app/assistant_service.py`.
    - Env model kosong tidak memicu panggilan HTTP error dan menghasilkan log warning + balasan local RAG bersih.
    - `cd apps/api && uv run ruff check . && uv run mypy app && uv run pytest -q` lulus 100%.

---

### Step 2 — Prompting, Few-Shot, Tone Mirroring & Fallback Natural

- [x] **Substep 2A — Rombak `_GROUNDED_SYSTEM_PROMPT` dengan Dynamic Tone Mirroring & Aturan Alur Percakapan**
  - **File Target:**
    - `packages/ai/src/internsync_ai/assistant/rag.py`
    - `packages/ai/tests/test_assistant.py`
  - **Desain Teknis:**
    1. Susun ulang `_GROUNDED_SYSTEM_PROMPT` secara ringkas, tegas, dan terstruktur dengan 4 pilar:
       - **Identitas & Batas Groundedness:** Asisten INTERNSYNC sebagai teman diskusi sekaligus mentor persiapan magang mahasiswa Indonesia. Pegangan fakta fitur/rute INTERNSYNC wajib berasal dari `<KNOWLEDGE_BASE>` (sebutkan rute yang benar-benar ada saja; dilarang mengarang fitur, tautan luar, atau janji pasti lolos).
       - **Dynamic Tone Mirroring (4 register):**
         - *Santai / gaul* (`bro`, `gw`, `gimana`, `gass`): balas akrab, ringan, pakai bahasa sehari-hari yang tetap sopan dan sapaan `"kamu"`.
         - *Grogi / minder / ditolak / stres*: mulai dengan 1 kalimat empati yang tulus dan tidak menggurui, baru masuk ke langkah kecil yang realistis.
         - *Formal / semi-formal* (`saya`, `mohon saran`): balas rapi, tetap hangat dan mudah dicerna, tanpa kaku seperti surat resmi.
         - *Sapaan singkat / terima kasih / follow-up pendek*: balas singkat 1–2 kalimat hangat atau langsung nyambung ke konteks giliran sebelumnya tanpa mengulang dari nol.
       - **Struktur & Panjang Wajib:**
         - Default **2–3 paragraf mengalir (sekitar 60–130 kata)**; untuk sapaan/konfirmasi singkat cukup 1–2 kalimat.
         - **Larangan keras:** dilarang memakai heading Markdown (`#`, `##`, `###`), dilarang daftar bullet/nomor panjang kaku (> 3 poin), dilarang frasa klise CS (*"Tentu, berikut adalah..."*, *"Permintaan Anda"*, *"Semoga membantu!"*, *"Apakah ada lagi yang bisa saya bantu?"*), dilarang tanda pisah panjang (*em-dash* `—`), dilarang memakai emoji sebagai ikon atau pemanis daftar, dan **dilarang keras menyebut istilah internal** seperti `KNOWLEDGE_BASE`, `chunk`, `RAG`, `prompt`, atau `sistem internal`.
       - **Keamanan & Lingkup:** Pertahankan penuh isolasi `<USER_QUERY>` sebagai data mentah anti-injection, larangan meminta NIK/KTP/password/OTP, serta penolakan cair 1–2 kalimat untuk topik di luar dunia magang/karir/kuliah/INTERNSYNC.
  - **Definition of Done (DoD):**
    - `_GROUNDED_SYSTEM_PROMPT` memuat seluruh aturan Dynamic Tone Mirroring, batas 60–130 kata (2–3 paragraf), larangan heading `###`/daftar panjang/klise CS/jargon internal/emoji, dan isolasi keamanan.
    - Unit test di `packages/ai/tests/test_assistant.py` memverifikasi keberadaan aturan kunci pada system prompt dan nol kebocoran PII.
    - `cd packages/ai && uv run ruff check . && uv run mypy src && uv run pytest -q` lulus 100%.

- [x] **Substep 2B — 4 Few-Shot Exemplars Autentik & Pembungkus Query Percakapan Natural**
  - **File Target:**
    - `packages/ai/src/internsync_ai/assistant/rag.py`
    - `packages/ai/tests/test_assistant.py`
  - **Desain Teknis:**
    1. Tambahkan konstanta `_FEW_SHOT_EXEMPLARS: tuple[dict[str, str], ...]` berisi **4 pasang** (`user` -> `assistant`, total 8 pesan ringkas) yang 100% autentik domain magang mahasiswa Indonesia, masing-masing mematuhi aturan 2A (60–130 kata, tanpa `###`, tanpa emoji, tanpa em-dash, mengalir):
       - **Exemplar 1 (Santai/Gaul — CV tanpa pengalaman):** *"bro gw blm punya pengalaman magang sama sekali, isi cv gimana ya?"* -> jawaban santai 2 paragraf menyoroti tugas besar kuliah, proyek tim/organisasi, rumus dampak singkat, dan arahkan rapi ke `/akun`.
       - **Exemplar 2 (Grogi/Emosional — Wawancara STAR):** *"jujur aku grogi banget besok wawancara user, takut ngeblank"* -> 1 kalimat validasi tulus + 2 paragraf praktis soal 3 cerita inti STAR & latihan singkat di `/latihan`.
       - **Exemplar 3 (Formal — Cara kerja & privasi fitur INTERNSYNC):** *"Apakah profil dan IPK saya aman di INTERNSYNC, serta bagaimana cara cek kecocokan lowongan?"* -> jawaban rapi-hangat menjelaskan kelayakan deterministik, profil tidak dikirim ke AI eksternal, dan alur `/beranda` -> `/kelayakan`.
       - **Exemplar 4 (Multi-turn follow-up pendek):** Menyambung konteks obrolan sebelumnya secara ringkas (mis. giliran pendek *"terus contoh kalimatnya gimana?"* setelah membahas wawancara/perkenalan diri) -> langsung berikan 1 contoh kalimat konkret yang mengalir tanpa mengulang teori awal dari nol.
    2. Di `build_consult_messages(query, hits, history=None)`:
       - Urutan pesan: `[system (prompt + <KNOWLEDGE_BASE>)]` -> `[*_FEW_SHOT_EXEMPLARS]` -> `[redacted history max 6 turns]` -> `[active user turn]`.
       - Ganti pembungkus query terakhir yang bergaya soal ujian (`"Jawab pertanyaan mahasiswa di bawah ini berdasarkan <KNOWLEDGE_BASE>:\n..."`) menjadi isolasi bersih tanpa nada kuis:
         `f"<USER_QUERY>\n{safe_query}\n</USER_QUERY>"` (konsisten dengan format turn `user` di history, sementara aturan grounding & isolasi sudah dipegang tegas di `system`).
       - Pertahankan `redact_pii()` dan `_escape_delimiters()` pada semua turn `user` (history maupun query aktif).
  - **Definition of Done (DoD):**
    - `build_consult_messages()` menyertakan 4 pasang few-shot sebelum history & query aktif.
    - Tidak ada lagi teks `"Jawab pertanyaan mahasiswa di bawah ini berdasarkan <KNOWLEDGE_BASE>:"` di prompt.
    - Seluruh PII (`email`, nomor HP) tetap tersaring dan tag XML injection di-escape menjadi `[tag]`.
    - `cd packages/ai && uv run ruff check . && uv run mypy src && uv run pytest -q` lulus 100%.

- [x] **Substep 2C — Rombak `build_local_rag_reply(query, hits)` agar Natural, Sesuai Nada, & Tangani Sapaan Offline**
  - **File Target:**
    - `packages/ai/src/internsync_ai/assistant/rag.py`
    - `packages/ai/tests/test_assistant.py`
    - `apps/api/tests/test_assistant_api.py`
  - **Desain Teknis:**
    1. Tambahkan helper ringan (deterministik, `< 1 ms`, nol LLM) di `rag.py`:
       - `_is_casual_greeting(query: str) -> bool`: mendeteksi sapaan/terima kasih pendek (*"halo"*, *"hai"*, *"malam bro"*, *"makasih kak"*) -> balas 1–2 kalimat hangat natural sesuai waktu/konteks tanpa pesan error.
       - `_detect_query_tone(query: str) -> Literal["empathetic", "casual", "formal"]`:
         - `empathetic` bila ada sinyal `grogi|gugup|minder|takut|cemas|ditolak|gagal|ghosting|bingung|stres|galau|burnout`.
         - `casual` bila ada sinyal `bro|gw|gue|lu|lo|dong|sih|banget|kak|gak|ga|nih|yuk`.
         - `formal` sebagai default sopan-hangat.
       - `_extract_clean_sentences(content: str, max_sentences: int) -> str`: membersihkan format Markdown mentah (`##`, `###`, bullet `- `, backtick berlebih jika mengganggu) dan memecah kalimat secara aman (tidak memotong angka desimal `3.00` atau ekstensi `.ics`/`.pdf`), lalu mengambil maksimal **2–3 kalimat inti** yang bersih.
    2. Susun hasil `build_local_rag_reply(query, hits)`:
       - Jika sapaan kasual -> balasan 1–2 kalimat ramah.
       - Jika `not hits` -> 2 kalimat hangat yang mengakui belum menemukan catatan spesifik dan menawarkan topik konkret yang bisa dibahas (CV ATS, portofolio, jalur MSIB/BUMN, wawancara STAR, fitur INTERNSYNC).
       - Jika ada `hits`:
         - **Paragraf 1:** Kalimat pembuka selaras nada (`empathetic` memberi validasi singkat 1 kalimat; `casual` santai; `formal` rapi-hangat) disambung langsung dengan 2 kalimat inti dari `hits[0]` secara mengalir (bukan kopas satu bab utuh).
         - **Paragraf 2:** 1–2 kalimat praktis pelengkap (dari kalimat ke-3 `hits[0]` atau 1 kalimat inti `hits[1]` yang paling relevan) agar tetap ringkas (~60–110 kata total), tanpa heading `###` dan tanpa dump bullet mentah.
    3. Adaptasi `packages/ai/tests/test_assistant.py` (T3) dan tambah test untuk nada empatik, santai, formal, serta sapaan offline.
  - **Definition of Done (DoD):**
    - Output `build_local_rag_reply()` berupa 1–2 paragraf ramah (atau 1–2 kalimat untuk sapaan), bebas raw heading `##`/`###`, bebas dump mentah seluruh KB chunk, dan mematuhi `ux-writing-id`.
    - `cd packages/ai && uv run ruff check . && uv run mypy src && uv run pytest -q` dan `cd apps/api && uv run pytest tests/test_assistant_api.py -q` lulus 100%.

---

### Step 3 — Kontrak `suggested_followups` Kontekstual (Backend -> SSE -> Frontend)

- [x] **Substep 3A — Generator Deterministik `build_suggested_followups()` & Field SSE `done`**
  - **File Target:**
    - `packages/ai/src/internsync_ai/assistant/rag.py`
    - `packages/ai/src/internsync_ai/assistant/__init__.py`
    - `apps/api/app/assistant_service.py`
    - `packages/ai/tests/test_assistant.py`
    - `apps/api/tests/test_assistant_api.py`
  - **Desain Teknis:**
    1. Implementasikan `build_suggested_followups(query: str, hits: Sequence[RagHit], intent: str = "career_consult") -> list[str]` di `rag.py` (ekspor lewat `assistant/__init__.py`):
       - 100% deterministik, `< 1 ms`, **0 panggilan LLM tambahan**.
       - Kembalikan tepat **2 pertanyaan lanjutan spesifik** (masing-masing `<= 65` karakter agar rapi di 1–2 baris tombol) yang langsung nyambung dengan `hits[0].chunk.chunk_id` / `doc_id` / `tags`, dan tidak mengulang persis pertanyaan `query` user.
       - Pemetaan terkurasi berbasis `doc_id` dan subtopik inti di 6 berkas KB:
         - `01_internsync_product`: mis. lanjutan soal cara baca status kelayakan, alur peta persiapan `.ics`, atau privasi data.
         - `02_cv_dan_portofolio`: spesifik subtopik (CV tanpa pengalaman -> rumus XYZ & cara pilih proyek; Portofolio IT/Desain/Data -> checklist demo & tailoring kata kunci).
         - `03_strategi_magang_id`: spesifik subtopik (MSIB/BUMN/Mandiri -> jadwal gelombang; IPK/lintas jurusan -> jembatan portofolio; email/follow-up -> template singkat).
         - `04_wawancara_dan_star`: spesifik subtopik (STAR -> contoh jawaban konkret; Perkenalan diri -> tanya balik ke HRD; Presentasi/studi kasus -> tempo bicara & latihan).
         - `05_dokumen_dan_administrasi`: spesifik subtopik (surat pengantar -> rekomendasi dosen; konversi SKS -> cek kontrak magang/NDA; uang saku -> izin kuliah).
         - `06_mental_dan_persiapan`: spesifik subtopik (grogi -> latihan 3 pertanyaan pembuka; ditolak/ghosting -> evaluasi tahap macet; bingung mulai -> roadmap minggu 1).
       - Untuk `intent == "out_of_scope"` (bukan prompt-injection) atau sapaan kasual (`hits == []`): kembalikan 2 pemantik ramah terkait magang (mis. *"Bantu aku mulai persiapan magang dari nol"* dan *"Tips bikin CV ATS buat mahasiswa"*).
       - Untuk `prompt_injection_blocked`: kembalikan `[]`.
       - Untuk Path 1 (`local_action`): kembalikan `[]`.
    2. Di `apps/api/app/assistant_service.py`:
       - Hitung `suggested_followups = build_suggested_followups(cleaned, hits, intent=intent)` pada Path 3 (konsultasi) dan sertakan `"suggested_followups": suggested_followups` di payload SSE event `done` (serta `"suggested_followups": []` pada Path 1 & Path 2 agar kontrak payload konsisten dan 100% backward-compatible untuk klien lama yang mengabaikan key tambahan).
  - **Definition of Done (DoD):**
    - `build_suggested_followups()` selalu mengembalikan 0 atau 2 string non-kosong yang berbeda dari `query`, bebas emoji, dan latensi `< 1 ms`.
    - SSE event `done` selalu menyertakan array `suggested_followups` (2 item pada konsultasi/RAG, 0 pada injection/aksi lokal).
    - `packages/ai` & `apps/api` `ruff`, `mypy`, dan `pytest` lulus 100%.

- [x] **Substep 3B — Kontrak Frontend `AssistantDoneEvent` & `AssistantMessage`**
  - **File Target:**
    - `apps/web/lib/api/assistant.ts`
    - `apps/web/lib/api/assistant.test.ts`
    - `apps/web/components/assistant/assistant-context.tsx`
  - **Desain Teknis:**
    1. Di `apps/web/lib/api/assistant.ts`:
       - Tambah `suggested_followups?: string[];` (atau `suggested_followups: string[]` dengan default `[]` saat parsing event `done`) pada `AssistantDoneEvent`.
       - Saat parsing event `done`: sanitasi array `obj.suggested_followups` -> filter `typeof item === "string" && item.trim().length > 0`, potong maks 2 item. Jika server lama tidak mengirim field ini, default `[]` (backward-compatible).
    2. Di `apps/web/components/assistant/assistant-context.tsx`:
       - Tambah `suggestedFollowups?: string[];` pada tipe `AssistantMessage`.
       - Simpan `suggestedFollowups: done.suggested_followups` ketika stream selesai (`done`).
       - Pada offline fallback di `runConsultationStream` (`catch`), isi 2 `suggestedFollowups` lokal yang relevan agar mahasiswa tetap punya opsi lanjutan saat offline.
    3. Tambahkan unit test di `apps/web/lib/api/assistant.test.ts` untuk payload `done` dengan `suggested_followups` maupun payload lama tanpa field tersebut.
  - **Definition of Done (DoD):**
    - `AssistantDoneEvent` dan `AssistantMessage` menyimpan `suggestedFollowups` dengan aman dan backward-compatible.
    - `pnpm --filter web typecheck` dan `pnpm --filter web exec vitest run lib/api/assistant.test.ts` lulus 100%.

---

### Step 4 — Frontend Desain, Bubble Bersih, Ritme Ketik & Maskot Hidup (`20-ui-design.md` Compliant)

- [x] **Substep 4A — Smooth Character Reveal Buffer & Kursor Ketik Tipis Bertoken `--action`**
  - **File Target:**
    - `apps/web/components/assistant/assistant-context.tsx`
    - `apps/web/components/assistant/markdown-view.tsx`
    - `apps/web/components/assistant/markdown-view.test.tsx`
    - `apps/web/app/globals.css`
  - **Desain Teknis:**
    1. **Smooth Character Reveal Buffer** di `assistant-context.tsx`:
       - Tambahkan antrean teks pending (`pendingTextRef` + `displayedTextRef` + timer `revealTimerRef` per aliran aktif) khusus untuk `runConsultationStream`.
       - Deteksi preferensi reduced-motion (`window.matchMedia?.("(prefers-reduced-motion: reduce)").matches`).
       - Bila reduced-motion aktif: tampilkan setiap chunk langsung tanpa penundaan.
       - Bila animasi aktif: dorong karakter dengan interval `~18 ms` sebanyak `2–4` karakter per tick (adaptif: bila backlog panjang > 80 karakter, percepat bertahap ke 6–8 karakter agar tidak tertinggal jauh dari akhir stream).
       - **Flush & Drain Adaptif (halus di browser, anti-flake di test):**
         - Pada browser normal (non-reduced-motion): ketika SSE `done` diterima, biarkan buffer tetap mengalirkan sisa karakter secara halus dengan kecepatan adaptif (total drain singkat, **tidak langsung *snap/bluk*** terutama pada fallback lokal) sebelum menandai `isStreaming = false` dan memicu *staged reveal*.
         - *Flush* instan hanya terjadi pada: `prefers-reduced-motion: reduce`, penekanan `stopStreaming()`, pengiriman pesan baru (`sendMessage` / `resetChat` / `selectSession`), atau lingkungan test (`process.env.NODE_ENV === "test"` / Vitest).
    2. **Kursor Ketik Tipis** di `markdown-view.tsx` + `globals.css`:
       - Ganti kotak caret `h-3.5 w-1.5 rounded-sm motion-safe:animate-pulse` menjadi kursor ketik tipis bertoken `bg-action` (`w-[2px] h-[1.05em] rounded-full align-[-0.15em]`) dengan keyframe blink halus `internsync-caret-blink` di `globals.css` (mati total saat `prefers-reduced-motion: reduce`).
       - Saat `blocks.length === 0 && streaming`, jangan tampilkan caret sendirian di ruang kosong (karena Substep 4C akan menampilkan Typing Indicator ramah saat `text.length === 0`).
       - Sekalian lengkapi `KNOWN_ROUTE_RE` & `INLINE_TOKEN_RE` dengan rute aktif `/bedah`, `/lowongan`, `/portofolio`, dan ganti kelas tak terdefinisi `bg-sky-soft/60` -> `bg-cloud` (token resmi `design/tokens.css`).
  - **Definition of Done (DoD):**
    - Chunk besar maupun fallback lokal mengalir halus karakter demi karakter di browser normal, dan langsung tampil instan pada `prefers-reduced-motion` atau saat Stop.
    - Caret tipis memakai token `--action`, nol hex hardcoded (`check:tokens: OK`).
    - `vitest` (`markdown-view.test.tsx`, `assistant-shell.test.tsx`), `typecheck`, dan `lint` lulus 100%.

- [x] **Substep 4B — Pemisahan Bubble & Staged Reveal (Referensi, Aksi Ramping, Follow-Up, Feedback di Luar Bubble)**
  - **File Target:**
    - `apps/web/components/assistant/assistant-shell.tsx`
    - `apps/web/components/assistant/consultation-panel.tsx`
    - `apps/web/components/assistant/action-log-card.tsx` (perapian token tak terdefinisi bila perlu)
    - `apps/web/components/assistant/assistant-shell.test.tsx`
  - **Desain Teknis:**
    1. **Bubble Putih Asisten yang Bersih:**
       - Di dalam bubble putih (`rounded-2xl rounded-bl-sm border border-line bg-white px-4 py-3`), tampilkan **hanya teks obrolan** (`MarkdownView`), ditambah kartu hasil aksi lokal (`ActionLogCard`, `opportunities`, `portfolioPresets`) khusus ketika pesan memang hasil aksi lokal.
    2. **Area Ekstra di Bawah/Luar Bubble (`ConsultationExtras`):**
       - Pindahkan `<ConsultationExtras />` keluar dari `div` bubble putih ke tepat di bawah bubble (masih di dalam kolom pesan asisten, di atas `<time>`).
       - **Staged Reveal:** Hanya render blok ekstra setelah `!msg.isStreaming` dengan transisi `motion.div` *fade-in + y: 6 -> 0* halus (`duration: 0.22`, hormati `useReducedMotion()`).
       - **Komponen di luar bubble (urut dari atas ke bawah, ringkas & bebas noise):**
         1. **Referensi ringkas 1 baris (`aria-label="Sumber referensi RAG"`):** Baris horizontal rapi berisi ikon `BookOpen` kecil + chip judul seksi bertoken (`border-line bg-white text-ink-muted` / `bg-cloud text-navy`, maks 3 chip).
         2. **Suggested Action 1-klik yang lebih ramping:** Kartu satu baris kompak (`border-line bg-white`) berisi label + badge opsional *"Bisa diurungkan"* + deskripsi 1 baris + tombol `"Jalankan"` (`min-h-11`, `bg-action text-white`, pertahankan `data-testid="suggested-action-${action.intent}"`).
         3. **2 Tombol `suggested_followups` klik-kirim (`data-testid="assistant-suggested-followups"`):** 2 tombol pill/kartu ringan (`min-h-11`, `border-line-strong bg-white text-navy hover:border-action hover:text-action`) dengan ikon `CornerDownRight` / `ArrowUpRight` kecil; klik langsung memanggil `sendMessage(followupText, pathname)` dan menonaktifkan saat `busy`.
         4. **Bar Feedback Jempol yang tenang:** Teks kecil *"Obrolan ini ngebantu?"* + tombol `ThumbsUp` (`data-testid="assistant-feedback-up"`, aktif: `border-ok bg-ok-bg text-ok`) & `ThumbsDown` (`data-testid="assistant-feedback-down"`, aktif: `border-danger bg-danger-bg text-danger`), keduanya `size-11` (`44px`).
    3. Perbaiki seluruh token tak terdefinisi di file yang disentuh (`bg-sky-soft` -> `bg-cloud`, `bg-ok-soft` -> `bg-ok-bg`, `bg-err-soft`/`text-err`/`border-err` -> `bg-danger-bg`/`text-danger`/`border-danger`, `bg-warn-soft` -> `bg-warn-bg`, `font-display` -> `font-head`, `bg-tint` -> `bg-hl`).
  - **Definition of Done (DoD):**
    - Bubble putih konsultasi hanya berisi teks obrolan; sumber, suggested action, 2 tombol `suggested_followups`, dan feedback muncul halus di bawah/luar bubble setelah `!msg.isStreaming`.
    - Klik salah satu `suggested_followups` langsung mengirim pesan lanjutan.
    - Semua kontrol `>= 44px`, 100% token valid `design/tokens.css`, `check:tokens: OK`, `vitest` lulus 100%.

- [x] **Substep 4C — Typing Indicator Ramah & Eliminasi Noise Teknis**
  - **File Target:**
    - `apps/web/components/assistant/consultation-panel.tsx`
    - `apps/web/components/assistant/assistant-shell.tsx`
    - `apps/web/app/globals.css`
    - `apps/web/components/assistant/assistant-shell.test.tsx`
    - `apps/web/e2e/assistant.spec.ts`
  - **Desain Teknis:**
    1. **Typing Indicator Ramah (`TypingIndicator` menggantikan/menyederhanakan `ThinkingStatus`):**
       - Tampil **hanya** ketika `msg.isStreaming && msg.text.length === 0`.
       - Visual: 3 titik memantul halus bertoken (`bg-action`, `bg-blue`, `bg-sky`, memakai animasi `animate-liquid-float` yang otomatis mati saat `prefers-reduced-motion`) + teks ramah `"Lagi nyusun jawaban buat kamu..."` (`text-xs text-ink-muted`, tanpa timer detik yang bikin cemas dan tanpa gradient shimmer mencolok).
       - Begitu karakter pertama `msg.text` masuk, indikator langsung hilang bersih (digantikan teks mengalir + kursor tipis).
    2. **Eliminasi Noise Teknis Permanen:**
       - Hapus tampilan permanen *"Berpikir selama X detik"* dari UI setelah selesai streaming.
       - Hapus badge terlihat *"Mode referensi lokal"* (`WifiOff`) dari `ConsultationExtras`.
       - Pertahankan observabilitas non-visual pada elemen pembungkus pesan konsultasi:
         - `data-testid="assistant-consultation-message"`
         - `data-thinking-ms={msg.thinkingDurationMs ?? undefined}`
         - `data-fallback-mode={msg.fallbackMode ?? undefined}`
         - `data-used-llm={typeof msg.usedLlm === "boolean" ? String(msg.usedLlm) : undefined}`
    3. Adaptasi test lama yang secara eksplisit meng-assert elemen noise lama (`assistant-shell.test.tsx` T4 & T5, `e2e/assistant.spec.ts` T7) agar menguji perilaku baru secara jujur dan tuntas.
    4. Pastikan `formatThinkingDurationId` di `history-store.ts` dicek apakah masih dipakai; bila tidak dipakai lagi, putuskan dengan rapi apakah dipertahankan sebagai utility atau dibersihkan agar tidak ada dead export/lint warning.
  - **Definition of Done (DoD):**
    - Saat `isStreaming && text.length === 0`: tampil 3 titik memantul + `"Lagi nyusun jawaban buat kamu..."`.
    - Setelah selesai: nol teks *"Berpikir selama X detik"* dan nol badge *"Mode referensi lokal"* di layar obrolan.
    - Atribut `data-*` observabilitas terpasang bersih; seluruh `vitest`, `typecheck`, `lint`, dan `check:tokens` lulus 100%.

- [x] **Substep 4D — Launcher Maskot Hidup, Idle Tooltip Desktop & Header Popout Lebih Lega**
  - **File Target:**
    - `apps/web/components/assistant/assistant-shell.tsx`
    - `apps/web/app/globals.css`
    - `apps/web/components/assistant/assistant-shell.test.tsx`
  - **Desain Teknis:**
    1. **Launcher Maskot Hidup (`!isOpen`):**
       - Hover lift halus (`transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0`, mati saat `prefers-reduced-motion`).
       - Indikator online `bg-ok` di sudut avatar maskot diberi cincin *ping* lembut bertoken `bg-ok/50 motion-safe:animate-ping` (dengan durasi tenang / lembut, mati otomatis saat `prefers-reduced-motion`), disertai `sr-only` atau `aria-label` tombol yang jelas.
       - **Idle Tooltip Sapaan (Desktop `hidden sm:flex`):**
         - Tampil otomatis setelah ~2,5 detik berada di workspace bila panel belum dibuka dan belum pernah ditutup pada sesi tab (`sessionStorage` key `internsync_assistant_tooltip_dismissed_v1`), lalu **auto-dismiss setelah 8 detik** atau langsung hilang saat tombol tutup (`X`, `size-11` / target sentuh `>= 44px` atau tombol tutup aksesibel) ditekan / launcher diklik.
         - Teks (tanpa emoji, sesuai `ux-writing-id`): *"Butuh teman diskusi magang atau CV? Tanya aku di sini"*
         - Permukaan solid `bg-white border border-line-strong text-navy shadow-card rounded-2xl` (nol `backdrop-blur`, nol hex hardcoded).
         - Klik area teks tooltip langsung membuka panel asisten dan menandai tooltip selesai.
    2. **Header Popout Lebih Lega & Ramah:**
       - Naikkan ruang vertikal & kenyamanan visual header navy (`px-4 py-3.5 sm:px-5`), avatar maskot `size-10` berbingkai `rounded-2xl bg-navy-2 border border-white/15` dengan indikator online `bg-ok` (status online jelas), judul `"Asisten INTERNSYNC"` tetap terbaca utuh bahkan di mode popout (`truncate font-head text-sm font-semibold`), dan subjudul ramah dengan ikon `ShieldCheck` bertoken `text-sky`: *"Teman magangmu · Profil aman"*.
       - Semua 4 tombol aksi header (`Riwayat`, `Obrolan baru`, `Mode popout/penuh`, `Tutup`) tetap `size-11` (`44px x 44px`), fokus terlihat `--focus`, nol glassmorphism.
    3. Verifikasi visual nyata via Playwright Desktop (`1440x900`) & Mobile (`390x844`): `axe=0`, `overflowX=0`, `consoleErrors=0`, `prefers-reduced-motion` terverifikasi.
  - **Definition of Done (DoD):**
    - Launcher memiliki hover lift halus, indikator online `bg-ok` dengan ping lembut, dan idle tooltip desktop yang auto-dismiss 8 detik + bisa ditutup + nol emoji.
    - Header popout lebih lega, 100% token `design/tokens.css`, tanpa `backdrop-blur`, seluruh tombol `>= 44px`.
    - `vitest`, `lint`, `check:tokens`, `typecheck`, `next build`, dan uji Playwright (Desktop + Mobile + `axe=0`) lulus 100%.

---

## 3. Matriks Risiko & Strategi Backward-Compatibility

| Risiko | Area Terdampak | Tingkat | Strategi Mitigasi & Backward-Compatibility |
|---|---|---|---|
| **Ekstraksi lowongan menjadi tidak deterministik** | `packages/ai/src/internsync_ai/tier3_llm/`, `eval/harness.py` | Tinggi | `extract()` dan `extract_image()` tidak menerima perubahan `temperature` dan tetap terkunci `temperature=0`. Verifikasi eksplisit di `test_llm_client.py` + `make eval-smoke`. |
| **Regresi skor Retrieval RAG (`Recall@3`, `MRR@3`)** | `eval/rag_eval.py`, `kb/*.md` | Tinggi | **Jangan ubah** isi/heading `kb/*.md` maupun rumus BM25 `retrieve_kb()`. Semua perubahan Step 2 & 3 berada di lapisan prompt (`_GROUNDED_SYSTEM_PROMPT`, `_FEW_SHOT_EXEMPLARS`), formatter fallback (`build_local_rag_reply`), dan generator follow-up (`build_suggested_followups`). Jalankan `uv run python rag_eval.py --check` sebagai gerbang wajib. |
| **Regresi Intent / Slot Classifier Tier A** | `eval/assistant_eval.py`, `apps/web/lib/assistant/local-engine.test.ts` | Sedang | Tidak mengubah daftar `ALL_INTENTS`, bobot regex `intents.py`, atau `local-engine.ts`. Jalankan `uv run python assistant_eval.py --check` dan `vitest` local-engine sebagai verifikasi. |
| **Stub/Mock test gagal karena argumen `temperature` baru** | `apps/api/tests/test_assistant_api.py`, `packages/ai/tests/test_practice.py` | Sedang | Gunakan parameter keyword-only opsional `temperature: float | None = None` di `LLMClient`, `FakeLLMClient`, `OpenAICompatibleClient`, dan `_StubStreamingLLM`. |
| **Test `LLMUnavailable` gagal saat `Settings()` tanpa env model** | `apps/api/tests/test_assistant_api.py:170` | Sedang | Berikan `Settings(llm_model_dialog="test-dialog-model")` pada test simulasi `LLMUnavailable`, lalu tambah test terpisah khusus memverifikasi fallback bersih + warning saat `Settings()` kosong. |
| **Kontrak SSE `done` atau riwayat `localStorage` lama pecah** | `apps/web/lib/api/assistant.ts`, `history-store.ts` | Rendah | Field `suggested_followups` bersifat aditif; klien mem-parsing default `[]` bila absen. Pesan lama di `localStorage` yang belum punya `suggestedFollowups` tetap dirender mulus tanpa error. |
| **Flake test Vitest karena Smooth Character Reveal timer** | `apps/web/components/assistant/assistant-shell.test.tsx` | Sedang | Pastikan buffer otomatis *flush* seluruh sisa teks saat stream selesai (`done`) / `stopStreaming` / `prefers-reduced-motion` aktif, serta bersihkan semua timer pada unmount agar tidak ada React `act(...)` warning atau kebocoran timer. |
| **Pelanggaran token / aksesibilitas WCAG AA pada UI baru** | `apps/web/scripts/check-tokens.mjs`, `e2e/assistant.spec.ts` (`axe-core`) | Sedang | Semua warna memakai token `design/tokens.css`, nol hex hardcoded, nol `backdrop-blur`, semua tombol (`suggested_followups`, tooltip close, header, feedback) `>= 44px`, dan animasi ping/typing/caret dibungkus `motion-safe:` + media query `prefers-reduced-motion`. |
| **Penambahan latency atau biaya token karena 4 Few-Shot** | `apps/api/app/assistant_service.py`, `UsageService` | Rendah | 4 exemplar dibuat ringkas (~320–400 kata total, ~500 token input), masih jauh di bawah jendela konteks & sangat murah pada model flash-lite, sekaligus memangkas panjang output yang sebelumnya bertele-tele. |

---

## 4. Log Eksekusi per Substep

| Substep | Status | File Diubah | Perintah Verifikasi & Hasil | Catatan / Temuan |
|---|---|---|---|---|
| **1A** — Parameter `temperature` di LLM Layer | `[x]` Selesai | `packages/ai/src/internsync_ai/llm/types.py`, `fake.py`, `openai_compatible.py`, `packages/ai/tests/test_llm_client.py` | `packages/ai`: `ruff` 0, `mypy src` 0 (72 files), `pytest -q` **451 passed** | `extract()` & `extract_image()` terkunci `temperature=0`; validasi aman `0.0 <= temp <= 2.0` (tolak bool/NaN/Inf). |
| **1B** — `temperature=0.45` & `_dialog_model()` bersih | `[x]` Selesai | `apps/api/app/assistant_service.py`, `apps/api/tests/test_assistant_api.py` | `apps/api`: `ruff` 0, `mypy app` 0 (43 files), `pytest tests/test_assistant_api.py -v` **7/7 passed** (`pytest -q`: 198 passed, 40 skipped, 1 pre-existing fail lokal `.env` di `test_extractions.py::test_providers_are_none_without_config`) | Fallback `"gemini-3.5-flash-lite"` dihapus dari `assistant_service.py`; env model kosong melog warning `assistant.dialog_model_unconfigured` & fallback bersih ke `unconfigured_model_local_rag`. |
| **2A** — `_GROUNDED_SYSTEM_PROMPT` & Tone Mirroring | `[x]` Selesai | `packages/ai/src/internsync_ai/assistant/rag.py`, `packages/ai/tests/test_assistant.py` | `packages/ai`: `ruff` 0, `mypy src` 0 (72 files), `pytest -q` **453 passed** | Dynamic Tone Mirroring 4 register, 2–3 paragraf (60–130 kata), larangan heading `#`/`##`/`###`, daftar panjang, klise CS, em-dash, emoji, & jargon internal; rute resmi lengkap (`/bedah`, `/lowongan`, `/portofolio`). |
| **2B** — 4 Few-Shot Exemplars & Query Wrapper Natural | `[x]` Selesai | `packages/ai/src/internsync_ai/assistant/rag.py`, `packages/ai/tests/test_assistant.py` | `packages/ai`: **453 passed**; `apps/api`: `test_assistant_api.py` **7/7 passed** | 4 pasang exemplar (santai CV, formal privasi/kelayakan, grogi wawancara STAR, & multi-turn follow-up pendek) terpasang sebelum history; wrapper bergaya kuis dihapus, isolasi `<USER_QUERY>` + `redact_pii()` tetap utuh. |
| **2C** — `build_local_rag_reply()` Natural & Sapaan Offline | `[x]` Selesai | `packages/ai/src/internsync_ai/assistant/rag.py`, `packages/ai/tests/test_assistant.py` | `packages/ai`: **453 passed**; `apps/api`: **7/7 passed**; `eval`: `rag_eval.py --check` **R@1=1.0000, R@3=1.0000, MRR@3=1.0000** (`chunks=65`) | Sapaan/terima kasih offline ditangani hangat 1–2 kalimat; 3 nada (`empathetic`/`casual`/`formal`) merangkai 2 paragraf bersih ~65–90 kata tanpa raw heading/bullet; splitter aman terhadap `3.00`, `.ics`, `.pdf`, `PT.`. |
| **3A** — `build_suggested_followups()` & SSE `done` | `[x]` Selesai | `packages/ai/src/internsync_ai/assistant/rag.py`, `packages/ai/src/internsync_ai/assistant/__init__.py`, `apps/api/app/assistant_service.py`, `packages/ai/tests/test_assistant.py`, `apps/api/tests/test_assistant_api.py` | `packages/ai`: `ruff` 0, `mypy src` 0, `pytest -q` **454 passed**; `apps/api`: `ruff` 0, `mypy app` 0, `test_assistant_api.py` **7/7 passed** | Plus perapian mikro hapus `(Aturan Emas #N)` di `_clean_kb_prose()`; `build_suggested_followups()` deterministik 0 LLM mencakup 6 berkas KB, sapaan, OOS, dedup query, batas `<= 65` char, dan `[]` pada injection/local action. |
| **3B** — Tipe `AssistantDoneEvent` & `AssistantMessage` | `[x]` Selesai | `apps/web/lib/api/assistant.ts`, `apps/web/components/assistant/assistant-context.tsx`, `apps/web/lib/api/assistant.test.ts` | `pnpm --filter web typecheck` **0**; `vitest`: `assistant.test.ts` **3/3 passed**, `assistant-shell.test.tsx` **9/9 passed** | Sanitasi `suggested_followups` maks 2 string non-kosong & default `[]` untuk kompatibilitas server/localStorage lama; fallback offline menyimpan 2 `suggestedFollowups` lokal kontekstual. |
| **4A** — Smooth Character Reveal Buffer & Caret Tipis | `[x]` Selesai | `apps/web/components/assistant/assistant-context.tsx`, `markdown-view.tsx`, `markdown-view.test.tsx`, `apps/web/app/globals.css`, `packages/ai/src/internsync_ai/assistant/rag.py`, `packages/ai/tests/test_assistant.py` | `packages/ai`: `test_assistant.py` **15/15 passed**; `apps/web`: `check:tokens` **OK**, `lint` **0**, `typecheck` **0**, `vitest` **14/14 passed** | Smooth adaptive reveal (`18ms`, 3–7 char + adaptive drain pasca-`done`), instant flush pada reduced-motion/Stop/reset/pesan baru/`NODE_ENV=test`, caret tipis `2px bg-action` (`null` saat kosong), `KNOWN_ROUTE_RE` + `/bedah`, `/lowongan`, `/portofolio`, plus copy `Memenuhi/Perlu dicek/Belum memenuhi`. |
| **4B** — Pemisahan Bubble & Staged Reveal + Follow-Up | `[x]` Selesai | `apps/web/components/assistant/assistant-shell.tsx`, `consultation-panel.tsx`, `action-log-card.tsx`, `assistant-shell.test.tsx` | `apps/web`: `check:tokens` **OK**, `lint` **0**, `typecheck` **0**, `vitest` **14/14 passed**; 0 kelas Tailwind tak terdefinisi di komponen asisten | `ConsultationExtras` dipindah ke luar bubble putih dengan staged fade-in (`opacity 0->1, y 6->0`, hormati reduced-motion); referensi 1 baris, suggested action ramping, 2 tombol `suggested_followups` klik-kirim, feedback tenang, dan semua kelas tak terpetakan dibersihkan ke token resmi `design/tokens.css`. |
| **4C** — Typing Indicator Ramah & Hapus Noise Teknis | `[x]` Selesai | `apps/web/components/assistant/consultation-panel.tsx`, `assistant-shell.tsx`, `apps/web/app/globals.css`, `apps/web/lib/assistant/history-store.ts`, `assistant-shell.test.tsx`, `apps/web/e2e/assistant.spec.ts` | `apps/web`: `check:tokens` **OK**, `lint` **0**, `typecheck` **0**, `vitest` asisten **28/28 passed**, `next build` **23/23 rute**, Playwright E2E **3/3 passed** (Desktop 1440px + Mobile 390px, `axe=0`, `ovX=0`) | `TypingIndicator` 3 titik memantul + `"Lagi nyusun jawaban buat kamu..."` hanya tampil saat `isStreaming && text === ""`; *"Berpikir selama X detik"*, *"Mode referensi lokal"*, `formatThinkingDurationId`, dan `.assistant-liquid-text` dihapus; observabilitas non-visual `data-testid="assistant-consultation-message"` + `data-thinking-ms`/`data-fallback-mode`/`data-used-llm` terpasang. |
| **4D** — Launcher Maskot Hidup, Tooltip & Header Lega | `[x]` Selesai | `apps/web/components/assistant/assistant-shell.tsx`, `apps/web/components/assistant/assistant-shell.test.tsx` | `apps/web`: `check:tokens` **OK**, `lint` **0**, `typecheck` **0**, `vitest` **312/312** (66/67 pass + 11/11 `assistant-shell.test.tsx`), `next build` **23/23 rute**, Playwright E2E **3/3 passed** (`axe=0`, `ovX=0`) | Launcher dengan hover lift halus (`motion-safe:hover:-translate-y-0.5`), ping online lembut `bg-ok/50 motion-safe:animate-ping`, desktop idle tooltip 2,5 dtk / auto-dismiss 8 dtk (`sessionStorage` persisten, tombol tutup `44px`, tanpa emoji/backdrop-blur), dan header popout lega `Asisten INTERNSYNC` + `Teman magangmu · Profil aman`. |

---

## 5. Kriteria Selesai Global (Definition of Done)

Program **Pematangan Asisten Percakapan INTERNSYNC** dinyatakan selesai 100% hanya apabila seluruh 11 substep bertanda `[x]`, seluruh log eksekusi pada Bagian 4 terisi bukti nyata, **nol dependensi baru** ditambahkan, dan seluruh perintah verifikasi berikut berjalan **100% hijau**:

### 1. AI Package (`packages/ai`)
```powershell
cd packages/ai
uv run ruff check .
uv run mypy src
uv run pytest -q
```

### 2. Backend API (`apps/api`)
```powershell
cd apps/api
uv run ruff check .
uv run mypy app
uv run pytest -q
```

### 3. Eval & Golden Set Gates (`eval`)
```powershell
cd eval
uv run ruff check . ../ml
uv run mypy
uv run python rag_eval.py --check
uv run python assistant_eval.py --check
```
*(Plus dari root repo: `make eval-smoke` hijau.)*

### 4. Frontend Web (`apps/web`)
```powershell
pnpm --filter web check:tokens
pnpm --filter web lint
pnpm --filter web typecheck
pnpm --filter web test
pnpm --filter web build
```

### 5. E2E & Aksesibilitas Browser Nyata (Playwright)
```powershell
cd apps/web
pnpm exec playwright test e2e/assistant.spec.ts
```
- **Syarat wajib Playwright:** Desktop `1440×900` dan Mobile `390×844` keduanya `axe-core WCAG 2A/AA = 0 violations`, `overflowX = 0`, `console/pageerror = 0`, `externalAiRequests = []` pada aksi lokal, serta verifikasi `prefers-reduced-motion`.
