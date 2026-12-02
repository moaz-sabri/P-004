# دفتر | Daftar

تطبيق Offline-First لإدارة المشاريع والمهام والمواعيد والعملاء. يعمل بدون حساب على الجهاز فقط، وبالحساب تُزامَن البيانات. ويستمر العمل دون اتصال.

**التقنيات:** Vanilla JS + Twig + CSS + Webpack، PHP 8.4 (PDO)، MySQL 8، Nginx، Docker.

## التشغيل

```bash
cp .env.example .env      # غيّر كلمات المرور و AUTH_SECRET
npm install
npm run build             # الناتج في dist/
docker compose up -d --build
```

التطبيق: http://localhost:8080 — أنشئ أول حساب من شاشة التسجيل.
phpMyAdmin اختياري: `docker compose --profile tools up -d`.

## البنية

```text
api/            REST API
  repositories/ قراءة وكتابة الكيانات المتزامنة
  services/     قواعد المزامنة
templates/      قوالب Twig (تُبنى إلى HTML)
js/  css/       مصادر الواجهة
docker/         Nginx و PHP و مخطط MySQL
tests/          اختبارات JS و PHP
```

## الاختبارات

```bash
npm test
npm run test:php
API_URL=http://localhost:8080/api npm run test:api   # على قاعدة تجريبية فقط
```

سير المشروع: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — فكرة المنتج: [docs/PRODUCT.md](docs/PRODUCT.md)

دليل المطوّر: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) — المساهمة: [CONTRIBUTING.md](CONTRIBUTING.md) — النشر: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — الخطة: [docs/IMPROVEMENTS.md](docs/IMPROVEMENTS.md) — الترجمة: [docs/I18N.md](docs/I18N.md)

## الرخصة

GPL-3.0 — انظر [LICENSE](LICENSE).
