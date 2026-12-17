---
description: CLAUDE.md'deki bir aşamayı uygular (plan → kod → doğrulama → inceleme → commit)
argument-hint: <aşama no>
---
CLAUDE.md'deki Aşama $ARGUMENTS'i uygula.

1. CLAUDE.md'nin "Durum", "Çalışma kuralları" ve Aşama $ARGUMENTS bölümlerini oku; "Sıradaki işler"de bekleyen var mı kontrol et.
2. 3–6 maddelik plan yaz. CLAUDE.md'de sorulması gereken bir karar varsa en başta, tek seferde sor.
3. Uygula; her iş kuralına test ekle.
4. `dotnet build`, `dotnet test Split.Tests`, `cd Frontend && npx expo export --platform web` yeşil olsun.
5. `/asama-incele $ARGUMENTS` akışını çalıştır.
6. CLAUDE.md'de "Durum", "Açık sorunlar" ve "Aşama geçmişi"ni güncelle; commit at ("Aşama $ARGUMENTS: ...").
7. Bana: ne yapıldı, benim yapmam gerekenler (hesap, ortam değişkeni vb.), elle test listesi ve push onayı sorusu.
