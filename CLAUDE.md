# TripSplitter — Claude Code Talimatları

Arkadaş gruplarının seyahat/etkinlik harcamalarını kategori bazlı takip edip kimin kime ne kadar borçlu olduğunu hesaplayan fintech odaklı mobil uygulama. Hedef: eksikleri tamamlayıp yayına (Railway + EAS Build) hazırlamak.

Kullanıcıyla **Türkçe** konuş. Uygulamadaki tüm kullanıcıya görünen metinler **Türkçe** olmalı.

## Çalışma kuralları
- Planı aşama aşama uygula (aşağıda). Her aşamanın başında kısa bir plan söyle, sonunda derle/test et ve **aşama başına bir commit** at. Ana dal `main`; çalışma dalı `gelistirme`.
- Backend değişikliğinden sonra `cd Backend && dotnet build` hatasız olmalı. Frontend değişikliğinden sonra en azından `npx expo export --platform web` veya import hatası olmadığını kontrol et.
- **Veri kaybettirebilecek** migration, toplu dosya silme, force push veya geçmişi yeniden yazma işlemlerinden önce kullanıcıya sor.
- Para tutarları her yerde `decimal` (backend) olsun; yuvarlama tek yerde ve 2 haneye. Frontend'de tutar gösterimi ortak bir `formatMoney` yardımcısıyla `tr-TR` biçiminde (`1.234,56 ₺`).
- Renkler `src/theme.js`'ten gelsin; yeni sabit hex kodu yazma. İkonlar sadece `src/components/PhosphorIcon.js` üzerinden (`@expo/vector-icons` kullanma).
- Tekrarlanan sabitleri/yardımcıları (`GROUP_ICON_OPTIONS`, `getGroupIconOption`, `readResponseMessage`, kategori ikonları) `src/constants` / `src/utils` altına taşı, kopyalama.
- Sırları koda yazma: JWT anahtarı, connection string vb. ortam değişkeni / user-secrets.
- Mock veri ve mock endpoint'leri canlı kodda bırakma.

## Mimari
**Backend** (`Backend/`, namespace `Split`): ASP.NET Core 8, EF Core 8 + PostgreSQL (Npgsql), JWT Bearer, BCrypt, Swagger. Port 5107, açılışta `Database.Migrate()`. Controller'lar şu an DbContext'i doğrudan kullanıyor; tek servis `Services/SplitSettlementService.cs` (borç hesabı) ve `GroupPhotoSafetyService`.
- Modeller: User (Name, Username, Email, AvatarKey, PasswordHash, IBAN), Group (Name, Description, CreatedAt, DeadlineAt, PhotoUrl, Currency — grup başına tek para birimi), GroupMember (PK GroupId+UserId, JoinedAt; admin = en erken katılan), Expense (Amount, Category, Description, Date, PaidByUserId, CreatedByUserId?, SplitType: Equal/Exact/Percentage/Shares, GroupId), ExpenseShare (PK ExpenseId+UserId, ShareAmount, Value — payların toplamı = tutar), Settlement (GroupId, FromUserId, ToUserId, Amount, Status: Pending/Confirmed/Rejected, Note; harcamaya bağlı değil), Friendship (Pending/Accepted/Rejected/Blocked).
- Borç motoru (saf, birim testli): `Services/Money.cs` (tek yuvarlama noktası, kuruş dağıtımı), `ExpenseSplitCalculator.cs` (bölüşüm), `BalanceCalculator.cs` (bakiye + transfer minimizasyonu); `GroupLedgerService` bunları DB'ye bağlar. Bakiye = ödediği − payı + gönderdiği onaylı settlement − aldığı onaylı settlement.
- Controller'lar: `api/auth` (Auth), `api/Split` (Split: grup, üye, harcama CRUD, `balances`, rozetler), `api/Split/groups/{id}/settlements` (Settlements: ödedim → onay/ret/iptal), `api/expenses` (kullanıcı bazlı sorgular), `api/friends`, `api/transfers` (settlement geçmişi), `api/activity`.
- Grup ikonu `Group.Description` içinde `group-icon:<key>` önekiyle saklanıyor.

**Frontend** (`Frontend/`): Expo SDK 54, RN 0.81, React 19, React Navigation 7, AsyncStorage, `phosphor-react-native`, `expo-linear-gradient`. Stiller `StyleSheet` (Tailwind yok). Koyu tema + yeşil vurgu (`#00c17c`).
- `App.js` → `AuthProvider` → `navigation/AuthNavigator` (Login/Register ↔ Main) → `navigation/MainNavigator` (Tab: Dashboard, Transfer, Activity, Transactions, Groups; Stack: GroupDetail, AddExpense, Transfers, Account, Settings, AddFriend).
- Ortak sabit/yardımcılar: `src/constants/groupIcons.js`, `src/constants/currencies.js`, `src/utils/money.js` (`formatMoney`, `parseAmount`).
- API adresi `src/api/config.js` (Expo host IP:5107, `EXPO_PUBLIC_API_HOST/PORT` ile ezilebilir).
- `contexts/AuthContext.js`: token ve user AsyncStorage'da; `login/register/logout/updateUser`; açılışta `/api/auth/me` ile doğrular.
- `src/api/client.js` → `apiFetch(path, { method, body, auth, errorMessage })`: token'ı ekler, hata mesajını çözer (`ApiError`), 401'de logout. Doğrudan `fetch` kullanma. Şifre/e-posta kuralları `src/utils/validation.js` (backend `Security/PasswordPolicy.cs` ile aynı).
- Ölü dosyalar: `screens/HomeScreen.js`, `FriendsScreen.js`, `CreateGroupScreen.js`, tüm `* 2.*` dosyaları.

## Bilinen sorunlar
1. **Güvenlik:** auth dışındaki endpoint'lerde `[Authorize]` yok; frontend (change-password hariç) token göndermiyor; istemci `userId`'yi kendisi yolluyor → herkes başkası adına işlem yapabilir. `GET api/Split/users` ve `POST api/Split/users` tüm kullanıcıları açığa çıkarıyor/şifresiz kullanıcı yaratıyor. JWT anahtarı kodda sabit, CORS AllowAnyOrigin, 500'ler `ex.Message` sızdırıyor.
2. **Ödeme kaybı:** ödemeler grubun ilk harcamasına (`ExpenseId`) bağlanıyor; o harcama silinince ödemeler de siliniyor, kapanan borçlar geri geliyor.
3. **Para birimi:** frontend `currency` gönderiyor, backend saklamıyor; her şey TL sayılıyor.
4. Harcamada katılımcı seçimi, eşit olmayan bölüşüm, ödeyen seçimi yok; sonradan katılan üye geçmiş harcamalara ortak sayılıyor.
5. Ödemeyi sadece borçlu işaretliyor (alacaklı onayı yok); `mark-paid` kısmi ödemeyi kabul etmiyor.
6. Deadline'ı geçen gruplar ve borçları listelerden kayboluyor.
7. `TransferScreen` hata durumunda sahte transfer listesi gösteriyor.
8. `ActivityController` "week" görünümü Pazar günü yanlış hafta başı hesaplıyor; UTC/yerel saat karışık.
9. Dashboard bakiyeleri sadece mount'ta yükleniyor (focus'ta yenilenmiyor), grup başına ayrı istek (N+1).
10. IBAN sadece cihazda (AsyncStorage); backend `User.IBAN` kullanılmıyor. AvatarKey ve grup fotoğrafı endpoint'leri UI'a bağlı değil.
11. Login e-postası büyük/küçük harfe duyarlı; şifre kuralları frontend/backend tutarsız.
12. UI'da Türkçe/İngilizce karışık metinler; `app.json` varsayılan (ad "Frontend", açık tema, beyaz splash, Expo yer tutucu ikon).
13. Repo: mobil uygulamanın çoğu ve 5 controller hiç commit'lenmemiş; `Backend/bin`, `obj` gitignore'a rağmen takipte; artık dosyalar (`node_modules.bad-*`, `expo-cache-backup-*`, `Backend/publish`, `Backend/eb-publish`, `Backend/deploy.zip`, `split.db`, `* 2.*`).
14. Proje iCloud'lu `~/Documents` altında; bazı dosyalar cihazdan atılabiliyor ("Resource deadlock avoided"). Kalıcı çözüm: projeyi iCloud dışı bir klasöre (ör. `~/Developer/Split`) taşımak.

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
