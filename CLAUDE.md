# TripSplitter — Claude Code Talimatları

Arkadaş gruplarının seyahat/etkinlik harcamalarını kategori bazlı takip edip kimin kime ne kadar borçlu olduğunu hesaplayan fintech odaklı mobil uygulama. Hedef: eksikleri tamamlayıp yayına (Railway + EAS Build) hazırlamak.

Kullanıcıyla **Türkçe** konuş. Uygulamadaki tüm kullanıcıya görünen metinler **Türkçe** olmalı.

## Çalışma kuralları
- Planı aşama aşama uygula (aşağıda). Her aşamanın başında kısa bir plan söyle, sonunda derle/test et ve **aşama başına bir commit** at. Ana dal `main`; çalışma dalı `gelistirme`.
- Backend değişikliğinden sonra `cd Backend && dotnet build` hatasız olmalı. Frontend değişikliğinden sonra en azından `npx expo export --platform web` veya import hatası olmadığını kontrol et.
- **Veri kaybettirebilecek** migration, toplu dosya silme, force push veya geçmişi yeniden yazma işlemlerinden önce kullanıcıya sor.
- Para tutarları her yerde `decimal` (backend) olsun; yuvarlama tek yerde ve 2 haneye. Frontend'de tutar gösterimi ortak bir `formatMoney` yardımcısıyla `tr-TR` biçiminde (`1.234,56 ₺`).
- Tasarım token'ları yalnızca `src/theme.js`'ten: renk (`theme.accent`, `theme.palette.*`, `theme.gradients.*`), tipografi (`theme.type.*` ölçek 9·11·12·13·14·16·18·20·24·28·34, `theme.weight.regular|medium|bold`), boşluk (`theme.space.*`), köşe (`theme.radius.*`). Ekranlarda sabit hex/rgba, sayısal `fontSize` veya `fontWeight` yazma. İkonlar sadece `src/components/PhosphorIcon.js` üzerinden (`@expo/vector-icons` kullanma).
- Tekrarlanan sabitleri/yardımcıları (`GROUP_ICON_OPTIONS`, `getGroupIconOption`, `readResponseMessage`, kategori ikonları) `src/constants` / `src/utils` altına taşı, kopyalama.
- Sırları koda yazma: JWT anahtarı, connection string vb. ortam değişkeni / user-secrets.
- Mock veri ve mock endpoint'leri canlı kodda bırakma.

## Mimari
**Backend** (`Backend/`, namespace `Split`): ASP.NET Core 8, EF Core 8 + PostgreSQL (Npgsql), JWT Bearer, BCrypt, Swagger. Port 5107, açılışta `Database.Migrate()`. Controller'lar DbContext'i doğrudan kullanıyor; servisler `Services/` altında (borç motoru, `GroupLedgerService`, `Iban`, `GroupPhotoSafetyService`). Grup fotoğrafları `wwwroot/uploads/groups` (gitignore'da).
- Modeller: User (Name, Username, Email, AvatarKey, PasswordHash, IBAN), Group (Name, Description, CreatedAt, DeadlineAt, PhotoUrl, Currency — grup başına tek para birimi), GroupMember (PK GroupId+UserId, JoinedAt; admin = en erken katılan), Expense (Amount, Category, Description, Date, PaidByUserId, CreatedByUserId?, SplitType: Equal/Exact/Percentage/Shares, GroupId), ExpenseShare (PK ExpenseId+UserId, ShareAmount, Value — payların toplamı = tutar), Settlement (GroupId, FromUserId, ToUserId, Amount, Status: Pending/Confirmed/Rejected, Note; harcamaya bağlı değil), Friendship (Pending/Accepted/Rejected/Blocked).
- Borç motoru (saf, birim testli): `Services/Money.cs` (tek yuvarlama noktası, kuruş dağıtımı), `ExpenseSplitCalculator.cs` (bölüşüm), `BalanceCalculator.cs` (bakiye + transfer minimizasyonu); `GroupLedgerService` bunları DB'ye bağlar. Bakiye = ödediği − payı + gönderdiği onaylı settlement − aldığı onaylı settlement.
- Controller'lar: `api/auth` (Auth; `me`, `me/iban`), `api/me` (Me: `balances` — tüm gruplar tek istekte), `api/Split` (Split: grup, üye, harcama CRUD, `balances`, rozetler), `api/Split/groups/{id}/settlements` (Settlements: ödedim → onay/ret/iptal), `api/expenses` (kullanıcı bazlı sorgular), `api/friends`, `api/transfers` (settlement geçmişi), `api/activity`.
- Grup ikonu `Group.Description` içinde `group-icon:<key>` önekiyle saklanıyor.

**Frontend** (`Frontend/`): Expo SDK 54, RN 0.81, React 19, React Navigation 7, AsyncStorage, `phosphor-react-native`, `expo-linear-gradient`. Stiller `StyleSheet` (Tailwind yok). Koyu tema + yeşil vurgu (`#00c17c`).
- `App.js` (koyu NavigationContainer teması) → `AuthProvider` → `navigation/AuthNavigator` (Login/Register ↔ Main) → `navigation/MainNavigator`. Sekmeler (route adı → etiket): Dashboard → Ana Sayfa, Groups → Gruplar, Transactions → Harcamalar (ödediğin harcamalar), Transfer → Ödemeler (geri ödeme geçmişi), Activity → Analiz. Stack: GroupDetail, AddExpense, Transfers (grup ödemeleri), Balances, Account, Settings, AddFriend.
- Login/Register ortak `components/AuthLayout.js` (AuthLayout, AuthField, AuthButton, AuthError, AuthFooterLink) kullanır.
- Ortak sabit/yardımcılar: `src/constants/categories.js` (kategori grupları, `getCategoryVisual`, `formatCategoryLabel` — eski "Home"/"Other" kayıtlarını Türkçe gösterir), `src/constants/groupIcons.js`, `src/constants/currencies.js`, `src/constants/avatars.js`, `src/components/Avatar.js`, `src/utils/money.js` (`formatMoney`, `parseAmount`), `src/utils/clipboard.js` (`expo-clipboard`), `src/utils/iban.js`. Ekranlar `useFocusEffect` ile odakta yenilenir.
- Borç Özeti ekranı `screens/BalancesScreen.js` (Stack: `Balances`, Dashboard'daki alacak/borç kartından açılır).
- API adresi `src/api/config.js` (Expo host IP:5107, `EXPO_PUBLIC_API_HOST/PORT` ile ezilebilir).
- `contexts/AuthContext.js`: token ve user AsyncStorage'da; `login/register/logout/updateUser`; açılışta `/api/auth/me` ile doğrular.
- `src/api/client.js` → `apiFetch(path, { method, body, auth, errorMessage })`: token'ı ekler, hata mesajını çözer (`ApiError`), 401'de logout. Doğrudan `fetch` kullanma. Şifre/e-posta kuralları `src/utils/validation.js` (backend `Security/PasswordPolicy.cs` ile aynı).
- Uygulama kimliği (`app.json`): ad TripSplitter, slug/scheme `tripsplitter`, bundle id / package `com.emrekaancan.tripsplitter`, koyu tema. İkonlar `assets/` (icon, adaptive-icon, splash-icon, favicon).

## Bilinen sorunlar
Aşama 1–5'te çözülenler: 1 (güvenlik), 2 (ödeme kaybı), 3 (para birimi — grup bazında), 4 (katılımcı/bölüşüm/ödeyen), 5 (alacaklı onayı, kısmi ödeme), 6 (süresi dolan gruplar "süresi doldu" olarak listelenir, harcama eklenemez, ödemeler sürer), 7 (sahte transfer listesi), 8 (aktivite: pazartesi başlangıç, istemci saat dilimi), 9 (Dashboard odakta yenilenir, tek `api/me/balances`), 10 (IBAN backend'de; avatar ve grup fotoğrafı UI'a bağlı), 11 (e-posta normalizasyonu, ortak şifre kuralı), 12 (Türkçe metinler, app.json kimliği ve ikonlar), 13 (repo temizliği).

Açık kalanlar:
14. Proje iCloud'lu `~/Documents` altında; bazı dosyalar cihazdan atılabiliyor ("Resource deadlock avoided"). Kalıcı çözüm: projeyi iCloud dışı bir klasöre (ör. `~/Developer/Split`) taşımak.
15. Bildirim tercihleri yalnızca cihazda (AsyncStorage) tutuluyor ve henüz bir bildirim altyapısına bağlı değil. (Dashboard'daki cihaz-içi Favoriler/Sık kullanılanlar Aşama 5'te kaldırıldı.)

## Aşama planı
### Aşama 1 — Yedek ve temizlik
- `.gitignore`'a ekle: `node_modules.bad-*/`, `expo-cache-backup-*/`, `_to_delete/`, `**/wwwroot/uploads/`, `* 2.*`.
- `git rm -r --cached Backend/bin Backend/obj` ve takip edilen `.DS_Store`'lar.
- `gelistirme` dalını aç, tüm mevcut kodu commit'le ("Mevcut durumun yedeği").
- Artıkları silmek yerine `_to_delete/` altına taşı (kullanıcı sonra siler): `* 2.*` dosyaları, `node_modules.bad-*`, `expo-cache-backup-*`, `Backend/publish`, `Backend/eb-publish`, `Backend/deploy.zip`, kökteki `split.db`, ölü ekranlar. `Split.http`'yi gerçek endpoint'lerle güncelle. Commit.
- Kullanıcıya GitHub'a push etmeyi öner (kendisi onaylasın).

### Aşama 2 — Kimlik doğrulama ve güvenlik
- JWT ayarlarını config'e taşı (`Jwt:Key` zorunlu, issuer/audience doğrula); dev için user-secrets / `appsettings.Development.json`, prod için env.
- Tüm controller'lara `[Authorize]` (register/login hariç). Kullanıcı kimliğini **token'dan** al (`ClaimTypes.NameIdentifier`) — request body/route'taki userId'ye güvenme; route'taki userId token ile eşleşmezse 403.
- Grup işlemlerinde üyelik kontrolü (üye değilse 403/404); grup silme ve üye ekleme yalnızca admin.
- `GET/POST api/Split/users` kaldır veya güvenli hale getir. Arama sonuçlarında e-posta döndürme.
- Global exception handler (ProblemDetails), `ex.Message` sızdırma yok. CORS'u yapılandırılabilir yap.
- E-postayı kayıt/girişte normalize et (trim + lower). Şifre kuralını backend'de de uygula.
- Frontend: `src/api/client.js` — token'ı otomatik ekleyen, JSON/hata mesajını tek yerden çözen, 401'de logout yapan `apiFetch`. Tüm `fetch` çağrılarını buna geçir; body'den gereksiz `userId`'leri kaldır.

### Aşama 3 — Borç motoru
- Yeni yapı: `Expense` + `ExpenseShare(ExpenseId, UserId, ShareAmount)`; bölüşüm türü (eşit / tutar / yüzde / pay); `PaidByUserId` seçilebilir; `Currency` alanı (öneri: grup bazında tek para birimi `Group.Currency`, harcama farklıysa sonra ele alınır — kullanıcıya sor).
- `Settlement(GroupId, FromUserId, ToUserId, Amount, Status: Pending/Confirmed/Rejected, CreatedAt, ConfirmedAt)` — harcamaya bağlı değil. Borçlu "ödedim" der, alacaklı onaylar; kısmi ödeme serbest.
- Bakiye = ödediği − payına düşen + gönderdiği onaylı settlement − aldığı onaylı settlement. Transferleri minimize eden algoritma servis içinde, birim testli (xUnit projesi ekle).
- Mevcut veriyi taşıyan migration: eski harcamalar → tüm üyelere eşit `ExpenseShare`; eski `Payment(IsPaid)` → Confirmed `Settlement`. Çalıştırmadan önce kullanıcıya sor, DB yedeği önerisi ver.
- Frontend AddExpense: ödeyen seçimi, katılımcı seçimi, bölüşüm türü; GroupDetail: harcama düzenleme; Transfers: onay akışı.

### Aşama 4 — Eksik ekranlar ve düzeltmeler
- "Kime ne borçluyum" özet ekranı / Dashboard net bakiye (tek endpoint: `GET api/me/balances`).
- IBAN'ı backend'e taşı; alacaklının IBAN'ı ödeme ekranında görünsün, kopyalanabilsin (`expo-clipboard`).
- Avatar seçimi UI'ı; grup fotoğrafı yükleme (`expo-image-picker`).
- Sorunlar 6–9'u düzelt; ekranlar focus'ta yenilensin.

### Aşama 5 — Tasarım geçişi
- Tüm metinleri Türkçeleştir; sekme adları anlaşılır olsun (Transfer/Transactions karışıyor).
- `theme.js` tek kaynak (renk, tipografi ölçeği, boşluk, radius); font ağırlıklarını sadeleştir.
- Dashboard'u net bakiye + "kime ne borçlusun" odaklı yeniden düzenle; Login'i diğer ekranlarla uyumlu yap.
- `app.json`: ad "TripSplitter", `userInterfaceStyle: dark`, koyu splash, gerçek ikon, bundle id (`com.<kullanıcı>.tripsplitter` — kullanıcıya sor). `receivables-bg.png` sıkıştır.

### Aşama 6 — Yayın
- Backend: Dockerfile, `PORT` env'e uyum, `/health`, Railway + PostgreSQL, HTTPS. `UseUrls` sabitini kaldır.
- Frontend: `EXPO_PUBLIC_API_URL` ile prod adresi, `eas.json` (development/preview/production), EAS Build.
- Uçtan uca test listesi çıkar ve birlikte geç.

## Komutlar
- JWT anahtarı (ilk kurulum, dev): `cd Backend && dotnet user-secrets set Jwt:Key "$(openssl rand -base64 48)"`. Canlıda `Jwt__Key` ortam değişkeni; CORS için `Cors__AllowedOrigins__0=...`.
- Backend: `cd Backend && dotnet build` · `dotnet run` (PostgreSQL localhost:5432 gerekli) · migration: `dotnet ef migrations add <Ad>`.
- Testler: `dotnet test Split.Tests` (kökte `Split.sln`).
- DB yedeği (sunucu 17, Homebrew pg_dump 14 uyumsuz): `/Library/PostgreSQL/17/bin/pg_dump -h localhost -U postgres -Fc -d split -f db-backups/split-<tarih>.dump`.
- Frontend: `cd Frontend && npm start` (Node 20–23; package.json script'leri `/opt/homebrew/opt/node@22` kullanıyor).
