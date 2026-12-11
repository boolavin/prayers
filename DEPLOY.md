# Развёртывание сайта "Утренние и вечерние молитвы"

## Локальная разработка

### Требования
- Современный браузер (Chrome 80+, Firefox 75+, Safari 13+)
- Для локального сервера: Python 3 или Node.js

### Запуск локального сервера

#### Вариант 1: Python
```bash
python3 -m http.server 8000
```
Откройте http://localhost:8000

#### Вариант 2: Node.js с serve
```bash
npx serve .
```
или
```bash
npm install -g serve
serve .
```

#### Вариант 3: PHP
```bash
php -S localhost:8000
```

## Деплой на хостинг

### Статический хостинг (рекомендуется)

Сайт полностью статический, подходит для:
- GitHub Pages
- Netlify
- Vercel
- Firebase Hosting
- Cloudflare Pages
- AWS S3 + CloudFront

### GitHub Pages

1. Создайте репозиторий на GitHub
2. Загрузите файлы:
```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/ваш-username/название-репозитория.git
git push -u origin main
```

3. В настройках репозитория включите GitHub Pages:
   - Settings → Pages
   - Source: Branch: main, folder: / (root)
   - Сохраните

### Netlify

1. Зарегистрируйтесь на [netlify.com](https://netlify.com)
2. Перетащите папку проекта в область деплоя
3. Или используйте:
```bash
npm install -g netlify-cli
netlify deploy --prod
```

## Оптимизация для продакшена

### Минификация (опционально)

Установите и запустите минификацию:

```bash
# HTML
npm install -g html-minifier
html-minifier --collapse-whitespace --remove-comments --remove-optional-tags --remove-redundant-attributes --remove-script-type-attributes --remove-tag-whitespace --use-short-doctype --minify-css true --minify-js true -o index.min.html index.html

# CSS
npm install -g clean-css-cli
cleancss -o styles.min.css styles.css

# JS
npm install -g terser
terser app.js -o app.min.js --compress --mangle
```

### Оптимизация изображений

```bash
# Оптимизация JPEG (требуется jpegoptim)
sudo apt install jpegoptim
jpegoptim --strip-all --size=50% src/jesus-christ.jpg

# Или используйте онлайн инструменты:
# - https://squoosh.app/
# - https://tinypng.com/
```

## Мониторинг и аналитика

### Google Analytics
Добавьте в `<head>` index.html:
```html
<!-- Global site tag (gtag.js) - Google Analytics -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-ВАШ_ID"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-ВАШ_ID');
</script>
```

### Мониторинг ошибок (Sentry)
```html
<script src="https://browser.sentry-cdn.com/7.0.0/bundle.min.js"></script>
<script>
  Sentry.init({ dsn: 'ВАШ_DSN' });
</script>
```

## Резервное копирование

Рекомендуется настроить автоматическое резервное копирование:

1. **Git**: Регулярные коммиты
2. **Облачное хранилище**: Google Drive, Dropbox
3. **Скрипт бэкапа**:
```bash
#!/bin/bash
BACKUP_DIR="/путь/к/бэкапам"
DATE=$(date +%Y%m%d_%H%M%S)
tar -czf "$BACKUP_DIR/prayers_backup_$DATE.tar.gz" /home/serhii/projects/prayers
```

## Обновление контента

### Добавление новых молитв
1. Создайте файл в папке `src/` (например, `new_prayer.txt`)
2. Обновите объект `prayers` в `app.js`:
```javascript
const prayers = {
  // ... существующие молитвы
  new: {
    file: 'new_prayer.txt',
    name: 'Новая молитва'
  }
};
```
3. Добавьте кнопку в HTML

### Обновление существующих текстов
Просто отредактируйте соответствующий `.txt` файл в папке `src/`

## Производительность

Целевые метрики:
- First Contentful Paint: < 1.5s
- Largest Contentful Paint: < 2.5s  
- Cumulative Layout Shift: < 0.1
- First Input Delay: < 100ms

Проверьте с помощью:
- Lighthouse (Chrome DevTools)
- PageSpeed Insights
- WebPageTest

## Безопасность

- Все файлы статические, нет серверной логики
- Используйте HTTPS (обязательно для PWA)
- Регулярно обновляйте зависимости (если есть)
- Мониторьте доступность с помощью UptimeRobot или аналогичных сервисов

## Поддержка

При возникновении проблем:
1. Проверьте консоль браузера (F12 → Console)
2. Проверьте сетевые запросы (F12 → Network)
3. Убедитесь, что файлы доступны по правильным путям
4. Проверьте CORS политики (если хостится на другом домене)