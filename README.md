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
- Gmail: e-posta arama, okuma, özetleme ve taslak hazırlama. Google Takvim: etkinlikleri listeleme ve ekleme.
- Şifre koruması

## Ücretsiz kurulum
1. https://aistudio.google.com/apikey adresinden Google hesabınızla ücretsiz bir Gemini anahtarı alın (kart gerekmez).
2. Bilgisayarınıza Node.js LTS kurun (https://nodejs.org).
3. Bu klasörde `npm install` çalıştırın.
4. `.env.example` dosyasını `.env.local` olarak kopyalayın; `GEMINI_API_KEY` ve `JARVIS_PASSWORD` değerlerini girin.
5. **Jarvis-Baslat.bat** dosyasına çift tıklayın (hızlı mod). Geliştirme için `npm run dev`.

Tamamen çevrimdışı kullanım için: https://ollama.com kurun, `ollama pull qwen3:8b` çalıştırın ve `.env.local` içinde `AI_PROVIDER=ollama` yapın.

## Gmail ve Google Takvim bağlama (ücretsiz, bir kez yapılır)
1. https://console.cloud.google.com adresine Google hesabınızla girin, üstten **Yeni proje** oluşturun (ad: Jarvis).
2. **API'ler ve Hizmetler > Kitaplık** bölümünden **Gmail API** ve **Google Calendar API**'yi bulup **Etkinleştir**'e basın.
3. **OAuth izin ekranı**: kullanıcı türü **Harici**, uygulama adı Jarvis, kendi e-postanızı yazın. **Test kullanıcıları** kısmına kendi Gmail adresinizi ekleyin.
4. **Kimlik bilgileri > Kimlik bilgisi oluştur > OAuth istemci kimliği**: tür **Web uygulaması**, yetkili yönlendirme URI'si `http://localhost:3000/api/google/callback`.
5. Çıkan **İstemci kimliği** ve **İstemci gizli anahtarı**nı `.env.local` içindeki `GOOGLE_CLIENT_ID` ve `GOOGLE_CLIENT_SECRET` alanlarına yapıştırın, Jarvis'i yeniden başlatın.
6. Ana ekranda **✉️ Google'ı bağla**'ya basıp izin verin. ("Google bu uygulamayı doğrulamadı" uyarısında **Devam**'a basabilirsiniz; uygulama sizin kendi projenizdir.)

Jarvis e-postaları okuyabilir ve taslak hazırlayabilir ama **asla kendisi göndermez**; taslakları Gmail'den siz gönderirsiniz.

## Yeni yetenek eklemek
`lib/tools/` altına bir araç dosyası yazın ve `lib/tools/index.ts` listesine ekleyin.
