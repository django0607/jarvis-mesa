# Jarvis · Mesa Expo

Mesa Expo'nun sesli kişisel ve iş asistanı. Tarayıcıda ve telefonda (ana ekrana ekle) çalışır.

## Şu an neler var (Aşama 1 iskeleti)
- Sesli konuşma (Türkçe konuşma tanıma) ve sesli yanıt
- Claude (claude-opus-5-5) beyni, Mesa Expo kişiliği
- İnternette arama (güncel haber, hava, fuar bilgisi)
- Fuar teklifi hesaplama aracı (boş alan / hazır stand, köşe farkı, kayıt, sigorta, KDV)
- HUD ana ekran: saat, hava durumu, son dakika haberleri, durum çemberi
- Kamerayla el hareketi kontrolü (✋ dinle, ✊ dur, ☝️ imleç, 🤏 tıkla, ✌️ haber, 👋 kaydır) ve parçacık efektleri. Görüntü tarayıcıdan çıkmaz.
- 3D güneş sistemi gezgini (/uzay): gezegenler bugünkü yaklaşık konumlarında, zaman hızlandırma, gezegen bilgisi. "Jarvis güneş sistemini aç" ile de açılır.
- Kameraya kitap, kartvizit veya belge gösterip okutma
- Şifre koruması

## Çalıştırma
1. Node.js LTS kurun.
2. `npm install`
3. `.env.example` dosyasını `.env.local` olarak kopyalayın, API anahtarı ve şifre girin.
4. `npm run dev` ve tarayıcıda http://localhost:3000

## Yeni yetenek eklemek
`lib/tools/` altına bir araç dosyası yazın ve `lib/tools/index.ts` listesine ekleyin.
