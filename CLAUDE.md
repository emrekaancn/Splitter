# TripSplitter — Claude Code Talimatları

Arkadaş gruplarının seyahat/etkinlik harcamalarını kategori bazlı takip edip kimin kime ne kadar borçlu olduğunu hesaplayan fintech odaklı mobil uygulama. **Hedef:** uygulamayı yayına (Railway + EAS Build → App Store / Google Play) hazırlamak.

Kullanıcıyla **Türkçe** konuş, kısa ve net ol. Uygulamadaki tüm kullanıcıya görünen metinler **Türkçe** olmalı.

## Durum (her aşama sonunda güncelle)
- Tamamlanan: Aşama 1 (yedek/temizlik), 2 (güvenlik), 3 (borç motoru), 4 (eksik ekranlar), 5 (tasarım geçişi + inceleme düzeltmeleri).
- **Sıradaki işler, bu sırayla:**
  1. Projeyi iCloud dışına taşıma adımlarını kullanıcıya hatırlat (bkz. "Ortam").
  2. Aşama 6 (yayına hazırlık), ardından Aşama 7 (test ve mağaza).

## Çalışma kuralları
- **Akış:** Her aşamanın başında 3–6 maddelik kısa bir plan yaz. Kodla. Derle ve test et. Aşama bitince `inceleyici` alt ajanıyla bağımsız inceleme yaptır (`/asama-incele <no>`), bulguları düzelt, **aşama başına bir commit** at. Ardından push için kullanıcıdan onay iste.
- **Dallar:** Çalışma dalı `gelistirme`. Push, `main`'e merge, force push ve geçmişi yeniden yazma (rebase/amend/reset --hard) her seferinde kullanıcının onayıyla.
- **Kullanıcıya sor:** veri kaybettirebilecek migration (önce `db-backups/` altına yedek al), dosya silme, ücretli hizmet/hesap, uygulama kimliği (bundle id, ad), mağaza ve hesap ayarları, birden fazla makul seçeneği olan tasarım/ürün kararları.
- **Doğrulama (commit'ten önce hepsi yeşil):** `dotnet build` (yeni uyarı ekleme), `dotnet test Split.Tests`, `cd Frontend && npx expo export --platform web`. Davranış değişikliği olan her backend kuralına test ekle.
- **Para:** backend'de her yerde `decimal`; yuvarlama yalnızca `Services/Money.cs`. Farklı para birimindeki tutarlar asla toplanmaz/karşılaştırılmaz. Frontend'de tutar gösterimi yalnızca `formatMoney(amount, currency)`.
- **Güvenlik:** kimlik her zaman token'dan (`CurrentUserId`); route/body'deki userId'ye güvenme. Her grup işleminde üyelik kontrolü. Hata yanıtlarında iç ayrıntı yok. Sırlar yalnızca user-secrets / ortam değişkeni. Mock veri ve mock endpoint yok.
- **Frontend:** istekler yalnızca `src/api/client.js` → `apiFetch`. Tasarım token'ları yalnızca `src/theme.js`: renk (`theme.accent`, `theme.palette.*`, `theme.gradients.*`), tipografi (`theme.type.*` ölçek 9·11·12·13·14·16·18·20·24·28·34, `theme.weight.regular|medium|bold`), boşluk (`theme.space.*`), köşe (`theme.radius.*`). Ekranlarda sabit hex/rgba, sayısal `fontSize` veya `fontWeight` yok. İkonlar yalnızca `src/components/PhosphorIcon.js`. Tekrarlanan sabit/yardımcıyı `src/constants` / `src/utils` altına taşı.
- **CLAUDE.md'yi güncel tut:** mimari, durum ve açık sorunlar değiştiğinde bu dosyayı aynı commit'te güncelle.

## Ortam
- Proje iCloud'lu `~/Documents/csharpprojects/Split` altında. iCloud `.git` ve `obj` dahil dosyaları cihazdan atabiliyor ("Resource deadlock avoided", `git log` çökmesi görüldü). **Kalıcı çözüm:** kullanıcı VS Code'u kapatıp klasörü Finder'da `~/Developer/Split` altına taşır ve oradan açar. Taşımayı sen yapma; kullanıcıya adımları söyle. Taşındıktan sonra bu maddeyi sil.
- Git'te tuhaf hata görürsen (`Bus error`, `cannot use .git/info/exclude`, bozuk ref) önce `git fsck` çalıştır ve kullanıcıya bildir.

## Mimari
**Backend** (`Backend/`, namespace `Split`): ASP.NET Core 8, EF Core 8 + PostgreSQL (Npgsql), JWT Bearer, BCrypt, Swagger. Port 5107, açılışta `Database.Migrate()`. Controller'lar DbContext'i doğrudan kullanıyor; servisler `Services/` altında (borç motoru, `GroupLedgerService`, `Iban`, `GroupPhotoSafetyService`). Grup fotoğrafları `wwwroot/uploads/groups` (gitignore'da).
- Modeller: User (Name, Username, Email, AvatarKey, PasswordHash, IBAN), Group (Name, Description, CreatedAt, DeadlineAt, PhotoUrl, Currency — grup başına tek para birimi), GroupMember (PK GroupId+UserId, JoinedAt; admin = en erken katılan), Expense (Amount, Category, Description, Date, PaidByUserId, CreatedByUserId?, SplitType: Equal/Exact/Percentage/Shares, GroupId), ExpenseShare (PK ExpenseId+UserId, ShareAmount, Value — payların toplamı = tutar), Settlement (GroupId, FromUserId, ToUserId, Amount, Status: Pending/Confirmed/Rejected, Note; harcamaya bağlı değil), Friendship (Pending/Accepted/Rejected/Blocked).
- Borç motoru (saf, birim testli): `Services/Money.cs` (tek yuvarlama noktası, kuruş dağıtımı), `ExpenseSplitCalculator.cs` (bölüşüm), `BalanceCalculator.cs` (bakiye + transfer minimizasyonu); `GroupLedgerService` bunları DB'ye bağlar. Bakiye = ödediği − payı + gönderdiği onaylı settlement − aldığı onaylı settlement.
- Controller'lar: `api/auth` (Auth; `me`, `me/iban`), `api/me` (Me: `balances` — tüm gruplar tek istekte), `api/Split` (Split: grup, üye, harcama CRUD, `balances`, rozetler), `api/Split/groups/{id}/settlements` (Settlements: ödedim → onay/ret/iptal), `api/expenses` (kullanıcı bazlı sorgular), `api/friends`, `api/transfers` (settlement geçmişi), `api/activity`.
- Grup ikonu `Group.Description` içinde `group-icon:<key>` önekiyle saklanıyor.

**Frontend** (`Frontend/`): Expo SDK 54, RN 0.81, React 19, React Navigation 7, AsyncStorage, `phosphor-react-native`, `expo-linear-gradient`. Stiller `StyleSheet` (Tailwind yok). Koyu tema + yeşil vurgu (`#00c17c`).
- `App.js` (koyu NavigationContainer teması) → `AuthProvider` → `navigation/AuthNavigator` (Login/Register ↔ Main) → `navigation/MainNavigator`. Sekmeler (route adı → etiket): Dashboard → Ana Sayfa, Groups → Gruplar, Transactions → Harcamalar (ödediğin harcamalar), Transfer → Ödemeler (geri ödeme geçmişi), Activity → Analiz. Stack: GroupDetail, AddExpense, Transfers (grup ödemeleri), Balances, Account, Settings, AddFriend.
- Login/Register ortak `components/AuthLayout.js` (AuthLayout, AuthField, AuthButton, AuthError, AuthFooterLink) kullanır.
- Koyu arayüz ayarının (`userInterfaceStyle`, kök `backgroundColor`) Android/iOS'ta uygulanması için `expo-system-ui` kurulu.
- Ortak sabit/yardımcılar: `src/constants/categories.js` (kategori grupları, `getCategoryVisual`, `formatCategoryLabel` — eski "Home"/"Other" kayıtlarını Türkçe gösterir), `src/constants/groupIcons.js`, `src/constants/currencies.js`, `src/constants/avatars.js`, `src/components/Avatar.js`, `src/utils/money.js` (`formatMoney`, `parseAmount`), `src/utils/clipboard.js` (`expo-clipboard`), `src/utils/iban.js`. Ekranlar `useFocusEffect` ile odakta yenilenir.
- Borç Özeti ekranı `screens/BalancesScreen.js` (Stack: `Balances`, Dashboard'daki alacak/borç kartından açılır). `api/me/balances` → `people[].amount` kişiyle net tutar (0 = gruplarda karşılıklı borç, "Karşılıklı borçlar" bölümünde), `groups[].amount` yönlü (− sen ödeyeceksin). Ödeme her zaman grup bazında; IBAN yalnızca en az bir grupta borçlu olunan kişide gelir. `totals` ve gruplar tutara göre değil (birimler karşılaştırılmaz) açık grup sayısı/ada göre sıralanır.
- Dashboard ve Borç Özeti'nde istek hatası "borcun yok" gibi boş durum değil, "yüklenemedi · Tekrar dene" olarak gösterilir.
- API adresi `src/api/config.js` (Expo host IP:5107, `EXPO_PUBLIC_API_HOST/PORT` ile ezilebilir).
- `contexts/AuthContext.js`: token ve user AsyncStorage'da; `login/register/logout/updateUser`; açılışta `/api/auth/me` ile doğrular.
- `src/api/client.js` → `apiFetch(path, { method, body, auth, errorMessage })`: token'ı ekler, hata mesajını çözer (`ApiError`), 401'de logout. Doğrudan `fetch` kullanma. Şifre/e-posta kuralları `src/utils/validation.js` (backend `Security/PasswordPolicy.cs` ile aynı).
- Uygulama kimliği (`app.json`): ad TripSplitter, slug/scheme `tripsplitter`, bundle id / package `com.emrekaancan.tripsplitter`, koyu tema. İkonlar `assets/` (icon, adaptive-icon, splash-icon, favicon).

## Açık sorunlar
- iCloud konumu (bkz. "Ortam").
- Bildirim tercihleri yalnızca cihazda ve hiçbir bildirim altyapısına bağlı değil (Aşama 6).
- Tasarım token'ları kısmen uygulandı: Dashboard, AuthLayout ve navigasyon dışındaki ekranlarda (Account, Groups, GroupDetail, AddExpense, Transfers…) ~180 sayısal `borderRadius` ve ~600 sayısal padding/margin/gap var → `theme.space.*` / `theme.radius.*`'a taşınmalı.
- Saydamlık `theme.accent + '33'` gibi hex ekiyle (66 yer); renk token'ı rgba'ya dönerse kırılır → `theme.js`'e `withAlpha(color, a)` yardımcısı.
- `theme.weight.regular = '500'`; `fontWeight` vermeyen metinler 400 ile çiziliyor (pratikte 4 ağırlık). Varsayılan metin stili ya da `regular = '400'` kararı verilmeli.
- `ExpenseController` en çok harcanan kategoriyi ham metne göre grupluyor; eski "Home - Other" ile yeni "Ev - Diğer" ayrı sayılıyor (gösterim artık Türkçe).
- `_to_delete/` kullanıcı tarafından silinmeyi bekliyor; içindeki bazı eski kopyaların " 2" eki düşmüş (`appsettings.json`, `App.js`, boş `AuthController.cs`) — içinden dosya geri alma.

## Aşama geçmişi (özet)
- **1 — Yedek ve temizlik:** tüm kod commit'lendi, `bin/obj` takipten çıktı, artıklar `_to_delete/` altında.
- **2 — Güvenlik:** `ApiControllerBase` (`[Authorize]`), kimlik token'dan, grup üyelik/yönetici kontrolleri, JWT config'ten, ProblemDetails, CORS ayarlanabilir, e-posta normalizasyonu, ortak şifre kuralı, frontend `apiFetch`.
- **3 — Borç motoru:** `ExpenseShare` (Equal/Exact/Percentage/Shares), seçilebilir ödeyen, grup bazında para birimi, harcamadan bağımsız `Settlement` (Pending→Confirmed/Rejected, kısmi ödeme), veri taşıyan migration, gruba yalnızca arkadaş eklenebilir.
- **4 — Eksik ekranlar:** `api/me/balances`, Borç Özeti, IBAN backend'de (mod-97, yalnızca borçluya gösterilir), avatar, grup fotoğrafı, süresi dolan gruplar listede, aktivite saat dilimi/para birimi, harcama düzenleme, entegrasyon testleri.
- **5 — Tasarım:** Türkçe metinler ve sekmeler, `theme.js` token sistemi, yeni Dashboard, ortak `AuthLayout`, `app.json` kimliği ve ikonlar. İnceleme düzeltmeleri: Dashboard net bakiye mesajı ve hata durumları, Borç Özeti'nde karşılıklı borçlu kişiler ve grup bazında yön, para birimleri arası karşılaştırmanın kaldırılması, Ödemeler sekmesinin odakta yenilenmesi, `expo-system-ui`, "Diğer" kategorisi eşleşmesi, ölü ikon kodu.

## Aşama 6 — Yayına hazırlık
Backend:
- **Dockerfile** (çok aşamalı, `dotnet/sdk:8.0` → `aspnet:8.0`) ve `.dockerignore`. `UseUrls("http://0.0.0.0:5107")` sabitini kaldır; `PORT` ortam değişkeni varsa onu dinle, yoksa 5107.
- **`GET /health`** (anonim; DB bağlantısını da kontrol eden health check).
- **Rate limiting** (.NET 8 `AddRateLimiter`): login/register için IP başına sıkı sınır (ör. 10/dk), genel API için makul sınır; 429'da Türkçe mesaj.
- **Prod ayarları:** Swagger yalnızca Development'ta; `ForwardedHeaders` (Railway proxy); log seviyesi config'ten. Kullanılmayan `Microsoft.EntityFrameworkCore.Sqlite` paketini API projesinden kaldır (testler kullanıyorsa yalnızca test projesinde kalsın).
- **Bağlantı:** prod connection string Railway'in `DATABASE_URL` biçiminden de okunabilsin (Npgsql bağlantı dizesine çevir). Açılışta `Migrate()` tek instance için kabul; bunu belgele.
- **Dosya yükleme:** Railway diski kalıcı değil. Grup fotoğrafları için Railway Volume (`wwwroot/uploads`) ya da S3 uyumlu depolama — kullanıcıya sor; varsayılan öneri Volume.
- **Hesap silme** (Apple ve Google mağaza şartı): `DELETE api/auth/me`, şifre doğrulamalı. Kişisel veri silinir/anonimleşir; grup geçmişi tutarlı kalsın diye harcama ve ödemelerde ad "Silinmiş kullanıcı" olur. Açık borç varsa uyar. Test yaz.
- **Gizlilik politikası ve kullanım koşulları:** mağazalar URL ister. Backend'den `/privacy` ve `/terms` (Türkçe, gerçekten toplanan veriye göre: ad, kullanıcı adı, e-posta, IBAN, harcama verisi, grup fotoğrafı). Metni kullanıcıya onaylat.

Frontend:
- `src/api/config.js`: `EXPO_PUBLIC_API_URL` (tam https adres) varsa onu kullan; yoksa mevcut geliştirme mantığı.
- **`eas.json`:** `development` (dev client), `preview` (internal, APK), `production` (store, `autoIncrement`); profil başına `env.EXPO_PUBLIC_API_URL`.
- `app.json`: `version`, iOS `buildNumber`, Android `versionCode`, Türkçe izin metinleri, yalnızca gereken Android izinleri.
- Profile **"Hesabımı sil"** (çift onay); Ayarlar'a gizlilik/koşullar bağlantıları.
- Bildirim tercihleri gerçek altyapıya bağlı değil: kaldır ya da "yakında" diye açıkça işaretle.

Kullanıcıya düşenler (sen yapma, adım adım anlat): Railway hesabı ve projesi, PostgreSQL eklentisi, ortam değişkenleri (`Jwt__Key`, `ConnectionStrings__DefaultConnection` veya `DATABASE_URL`, `Cors__AllowedOrigins__0`, `ASPNETCORE_ENVIRONMENT=Production`), Expo hesabı ve `eas login`, Apple Developer ve Google Play Console hesapları.

## Aşama 7 — Test ve mağaza
- Uçtan uca test listesi hazırla ve kullanıcıyla geç: kayıt/giriş, farklı para birimli grup, arkadaş ekleme ve gruba ekleme, dört bölüşüm türüyle harcama, düzenleme/silme, ödeme kaydet → karşı taraf onayla/reddet, Borç Özeti, IBAN kopyalama, süresi dolan grup, hesap silme, çıkış/giriş. İki ayrı hesapla test edilmeli.
- `preview` profiliyle iç dağıtım derlemesi; bulunan hataları düzelt.
- Mağaza hazırlığı: ekran görüntüsü listesi, Türkçe mağaza açıklaması taslağı, App Privacy / Veri güvenliği formu için toplanan verilerin listesi.
- `production` derlemesi ve `eas submit` yalnızca kullanıcının onayıyla. Google Play'de yeni kişisel hesaplar için kapalı test şartı olabilir; güncel kuralı kullanıcıya kontrol ettir.

## Komutlar
- JWT anahtarı (ilk kurulum, dev): `cd Backend && dotnet user-secrets set Jwt:Key "$(openssl rand -base64 48)"`. Canlıda `Jwt__Key` ortam değişkeni; CORS için `Cors__AllowedOrigins__0=...`.
- Backend: `cd Backend && dotnet build` · `dotnet run` (PostgreSQL localhost:5432 gerekli) · migration: `dotnet ef migrations add <Ad>`.
- Testler: `dotnet test Split.Tests` (kökte `Split.sln`).
- DB yedeği (sunucu 17, Homebrew pg_dump 14 uyumsuz): `/Library/PostgreSQL/17/bin/pg_dump -h localhost -U postgres -Fc -d split -f db-backups/split-<tarih>.dump`.
- Frontend: `cd Frontend && npm start` (Node 20–23; package.json script'leri `/opt/homebrew/opt/node@22` kullanıyor).
