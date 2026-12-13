# Jarvis · Mesa Expo

Mesa Expo'nun sesli kişisel ve iş asistanı. Tarayıcıda ve telefonda (ana ekrana ekle) çalışır.

## Şu an neler var (Aşama 1 iskeleti)
- Sesli konuşma (Türkçe konuşma tanıma) ve sesli yanıt
- Ücretsiz yapay zekâ beyni: Google Gemini (varsayılan), Groq veya bilgisayarda çevrimdışı Ollama. Claude isteğe bağlı.
- İnternette arama (güncel haber, hava, fuar bilgisi)
- Fuar teklifi hesaplama aracı (boş alan / hazır stand, köşe farkı, kayıt, sigorta, KDV)
- HUD ana ekran: saat, hava durumu, son dakika haberleri, durum çemberi
- Kamerayla el hareketi kontrolü (✋ dinle, ✊ dur, ☝️ imleç, 🤏 tıkla, ✌️ haber, 👋 kaydır) ve parçacık efektleri. Görüntü tarayıcıdan çıkmaz.
- 3D güneş sistemi gezgini (/uzay): gezegenler bugünkü yaklaşık konumlarında, zaman hızlandırma, gezegen bilgisi. "Jarvis güneş sistemini aç" ile de açılır.
- Kameraya kitap, kartvizit veya belge gösterip okutma
- Şifre koruması

## Ücretsiz kurulum
1. https://aistudio.google.com/apikey adresinden Google hesabınızla ücretsiz bir Gemini anahtarı alın (kart gerekmez).
2. Bilgisayarınıza Node.js LTS kurun (https://nodejs.org).
3. Bu klasörde `npm install` çalıştırın.
4. `.env.example` dosyasını `.env.local` olarak kopyalayın; `GEMINI_API_KEY` ve `JARVIS_PASSWORD` değerlerini girin.
5. `npm run dev` ve tarayıcıda http://localhost:3000

Tamamen çevrimdışı kullanım için: https://ollama.com kurun, `ollama pull qwen3:8b` çalıştırın ve `.env.local` içinde `AI_PROVIDER=ollama` yapın.

## Yeni yetenek eklemek
`lib/tools/` altına bir araç dosyası yazın ve `lib/tools/index.ts` listesine ekleyin.
